CLASS zbp_i_p2p_gr DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_p2p_gr.
ENDCLASS.

CLASS zbp_i_p2p_gr IMPLEMENTATION.
ENDCLASS.

CLASS lhc_gr DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR GoodsReceipt RESULT result.

    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR GoodsReceipt RESULT result.

    METHODS validateReceiptQuantities FOR VALIDATE ON SAVE
      IMPORTING keys FOR GoodsReceipt~validateReceiptQuantities.

    METHODS calculateAndPostStock FOR DETERMINE ON SAVE
      IMPORTING keys FOR GoodsReceipt~calculateAndPostStock.
ENDCLASS.

CLASS lhc_gr IMPLEMENTATION.

  METHOD get_global_authorizations.
    DATA(lv_can_gr) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_inventory_manager ) ) ).
    IF requested_authorizations-%create = if_abap_behv=>mk-on.
      result-%create = COND #( WHEN lv_can_gr = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
  ENDMETHOD.

  METHOD get_instance_authorizations.
    DATA(lv_can_gr) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_inventory_manager ) ) ).
    LOOP AT keys INTO DATA(ls_key).
      APPEND VALUE #( %tky = ls_key-%tky ) TO result.
      " Create-only transactional log document
      ignore( lv_can_gr ).
    ENDLOOP.
  ENDMETHOD.

  METHOD validateReceiptQuantities.
    READ ENTITIES OF zi_p2p_gr IN LOCAL MODE
      ENTITY GoodsReceipt
        FIELDS ( PoUuid ReceivedQuantity RejectedQuantity WarehouseId )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_grs).

    LOOP AT lt_grs INTO DATA(ls_gr).
      IF ls_gr-ReceivedQuantity <= 0 OR ls_gr-RejectedQuantity < 0 OR ls_gr-RejectedQuantity > ls_gr-ReceivedQuantity.
        APPEND VALUE #( %tky = ls_gr-%tky ) TO failed-goodsreceipt.
        APPEND VALUE #( %tky = ls_gr-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>invalid_quantity entity = 'Goods Receipt' ) ) TO reported-goodsreceipt.
        CONTINUE.
      ENDIF.

      SELECT SINGLE po_id, quantity, received_quantity, po_status
        FROM zp2p_po
        WHERE po_uuid = @ls_gr-PoUuid
        INTO @DATA(ls_po).

      IF sy-subrc <> 0 OR ( ls_po-po_status <> 'APPROVED' AND ls_po-po_status <> 'PARTIALLY_RECEIVED' ).
        APPEND VALUE #( %tky = ls_gr-%tky ) TO failed-goodsreceipt.
        APPEND VALUE #( %tky = ls_gr-%tky
                        %msg = NEW zcm_p2p_messages( textid         = zcm_p2p_messages=>invalid_state_transition
                                                     current_status = CONV string( ls_po-po_status )
                                                     action         = 'RecordGoodsReceipt' ) ) TO reported-goodsreceipt.
        CONTINUE.
      ENDIF.

      DATA(lv_outstanding) = ls_po-quantity - ls_po-received_quantity.
      IF ls_gr-ReceivedQuantity > lv_outstanding.
        APPEND VALUE #( %tky = ls_gr-%tky ) TO failed-goodsreceipt.
        APPEND VALUE #( %tky = ls_gr-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>excess_goods_receipt
                                                     po_id  = CONV string( ls_po-po_id ) ) ) TO reported-goodsreceipt.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD calculateAndPostStock.
    READ ENTITIES OF zi_p2p_gr IN LOCAL MODE
      ENTITY GoodsReceipt
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_grs).

    LOOP AT lt_grs INTO DATA(ls_gr).
      CHECK ls_gr-GrId IS INITIAL.

      SELECT SINGLE po_id, material_uuid, material_id, uom, quantity, received_quantity
        FROM zp2p_po
        WHERE po_uuid = @ls_gr-PoUuid
        INTO @DATA(ls_po).

      DATA(lv_gr_id)    = zcl_p2p_util=>generate_doc_id( iv_prefix = 'GR' iv_table_name = 'ZP2P_GR' ).
      DATA(lv_accepted) = ls_gr-ReceivedQuantity - ls_gr-RejectedQuantity.
      DATA(lv_insp)     = COND string(
        WHEN ls_gr-RejectedQuantity = 0 THEN 'PASSED'
        WHEN lv_accepted = 0            THEN 'FAILED'
        ELSE 'PARTIAL_REJECT' ).
      DATA(lv_today)    = zcl_p2p_util=>get_today( ).
      DATA(lv_user)     = cl_abap_context_info=>get_user_technical_name( ).

      " 1. Update Goods Receipt fields
      MODIFY ENTITIES OF zi_p2p_gr IN LOCAL MODE
        ENTITY GoodsReceipt
          UPDATE FIELDS ( GrId PoId MaterialUuid MaterialId AcceptedQuantity Uom ReceiptDate InspectionStatus ReceivedBy )
          WITH VALUE #( ( %tky             = ls_gr-%tky
                          GrId             = lv_gr_id
                          PoId             = ls_po-po_id
                          MaterialUuid     = ls_po-material_uuid
                          MaterialId       = ls_po-material_id
                          AcceptedQuantity = lv_accepted
                          Uom              = ls_po-uom
                          ReceiptDate      = lv_today
                          InspectionStatus = lv_insp
                          ReceivedBy       = lv_user ) ).

      " 2. Update Purchase Order received_quantity & po_status (based on accepted + received)
      DATA(lv_new_po_recv) = ls_po-received_quantity + ls_gr-ReceivedQuantity.
      DATA(lv_new_po_stat) = COND string(
        WHEN lv_new_po_recv >= ls_po-quantity THEN 'FULLY_RECEIVED'
        ELSE 'PARTIALLY_RECEIVED' ).

      UPDATE zp2p_po
        SET received_quantity = @lv_new_po_recv,
            po_status         = @lv_new_po_stat
        WHERE po_uuid         = @ls_gr-PoUuid.

      " 3. Update Inventory & Material stock ONLY for AcceptedQuantity (never rejected!)
      IF lv_accepted > 0.
        SELECT SINGLE inventory_uuid, available_quantity
          FROM zp2p_inventory
          WHERE material_uuid = @ls_po-material_uuid
            AND warehouse_id  = @ls_gr-WarehouseId
          INTO @DATA(ls_inv).

        IF sy-subrc = 0.
          DATA(lv_new_avail) = ls_inv-available_quantity + lv_accepted.
          MODIFY ENTITIES OF zi_p2p_inventory IN LOCAL MODE
            ENTITY Inventory
              UPDATE FIELDS ( AvailableQuantity LastUpdatedDate )
              WITH VALUE #( ( InventoryUuid     = ls_inv-inventory_uuid
                              AvailableQuantity = lv_new_avail
                              LastUpdatedDate   = lv_today ) ).
        ELSE.
          SELECT SINGLE reorder_level FROM zp2p_material WHERE material_uuid = @ls_po-material_uuid INTO @DATA(lv_reorder).
          MODIFY ENTITIES OF zi_p2p_inventory IN LOCAL MODE
            ENTITY Inventory
              CREATE FIELDS ( InventoryId MaterialUuid MaterialId WarehouseId AvailableQuantity ReservedQuantity ReorderLevel Uom LastUpdatedDate )
              WITH VALUE #( ( %cid              = 'NEW_INV'
                              InventoryId       = zcl_p2p_util=>generate_doc_id( iv_prefix = 'INV' iv_table_name = 'ZP2P_INVENTORY' )
                              MaterialUuid      = ls_po-material_uuid
                              MaterialId        = ls_po-material_id
                              WarehouseId       = ls_gr-WarehouseId
                              AvailableQuantity = lv_accepted
                              ReservedQuantity  = 0
                              ReorderLevel      = lv_reorder
                              Uom               = ls_po-uom
                              LastUpdatedDate   = lv_today ) ).
        ENDIF.

        UPDATE zp2p_material
          SET current_stock = current_stock + @lv_accepted
          WHERE material_uuid = @ls_po-material_uuid.

        " 4. Record immutable Stock Movement history
        DATA(ls_mov) = VALUE zp2p_stk_mov(
          movement_uuid      = cl_system_uuid=>create_uuid_x16_static( )
          movement_id        = zcl_p2p_util=>generate_doc_id( iv_prefix = 'MOV' iv_table_name = 'ZP2P_STK_MOV' )
          material_uuid      = ls_po-material_uuid
          material_id        = ls_po-material_id
          warehouse_id       = ls_gr-WarehouseId
          movement_type      = 'GR_RECEIPT'
          quantity           = lv_accepted
          uom                = ls_po-uom
          reference_document = lv_gr_id
          movement_date      = lv_today
          remarks            = |Accepted { lv_accepted } { ls_po-uom } from PO { ls_po-po_id }|
          created_by         = lv_user ).
        INSERT zp2p_stk_mov FROM @ls_mov.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

ENDCLASS.
