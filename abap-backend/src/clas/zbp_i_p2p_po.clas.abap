CLASS zbp_i_p2p_po DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_p2p_po.
ENDCLASS.

CLASS zbp_i_p2p_po IMPLEMENTATION.
ENDCLASS.

CLASS lhc_po DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR PurchaseOrder RESULT result.

    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR PurchaseOrder RESULT result.

    METHODS get_instance_features FOR INSTANCE FEATURES
      IMPORTING keys REQUEST requested_features FOR PurchaseOrder RESULT result.

    METHODS setPoDefaults FOR DETERMINE ON SAVE
      IMPORTING keys FOR PurchaseOrder~setPoDefaults.

    METHODS calculateTotals FOR DETERMINE ON MODIFY
      IMPORTING keys FOR PurchaseOrder~calculateTotals.

    METHODS validatePo FOR VALIDATE ON SAVE
      IMPORTING keys FOR PurchaseOrder~validatePo.

    METHODS ApprovePurchaseOrder FOR MODIFY
      IMPORTING keys FOR ACTION PurchaseOrder~ApprovePurchaseOrder RESULT result.

    METHODS RejectPurchaseOrder FOR MODIFY
      IMPORTING keys FOR ACTION PurchaseOrder~RejectPurchaseOrder RESULT result.

    METHODS RecordGoodsReceipt FOR MODIFY
      IMPORTING keys FOR ACTION PurchaseOrder~RecordGoodsReceipt RESULT result.
ENDCLASS.

CLASS lhc_po IMPLEMENTATION.

  METHOD get_global_authorizations.
    DATA(lv_can_po) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_purchase_manager ) ) ).
    IF requested_authorizations-%create = if_abap_behv=>mk-on.
      result-%create = COND #( WHEN lv_can_po = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%update = if_abap_behv=>mk-on.
      result-%update = COND #( WHEN lv_can_po = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%delete = if_abap_behv=>mk-on.
      result-%delete = COND #( WHEN lv_can_po = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
  ENDMETHOD.

  METHOD get_instance_authorizations.
    DATA(lv_can_po) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_purchase_manager ) ) ).
    DATA(lv_can_gr) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_inventory_manager ) ) ).

    LOOP AT keys INTO DATA(ls_key).
      APPEND VALUE #(
        %tky                         = ls_key-%tky
        %update                      = COND #( WHEN lv_can_po = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %delete                      = COND #( WHEN lv_can_po = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-ApprovePurchaseOrder = COND #( WHEN lv_can_po = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-RejectPurchaseOrder  = COND #( WHEN lv_can_po = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-RecordGoodsReceipt   = COND #( WHEN lv_can_gr = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
      ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD get_instance_features.
    READ ENTITIES OF zi_p2p_po IN LOCAL MODE
      ENTITY PurchaseOrder
        FIELDS ( PoStatus )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_pos).

    LOOP AT lt_pos INTO DATA(ls_po).
      DATA(lv_pending)    = xsdbool( ls_po-PoStatus = 'PENDING_APPROVAL' ).
      DATA(lv_receivable) = xsdbool( ls_po-PoStatus = 'APPROVED' OR ls_po-PoStatus = 'PARTIALLY_RECEIVED' ).
      APPEND VALUE #(
        %tky                         = ls_po-%tky
        %update                      = COND #( WHEN lv_pending = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %delete                      = COND #( WHEN lv_pending = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-ApprovePurchaseOrder = COND #( WHEN lv_pending = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-RejectPurchaseOrder  = COND #( WHEN lv_pending = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-RecordGoodsReceipt   = COND #( WHEN lv_receivable = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
      ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD setPoDefaults.
    READ ENTITIES OF zi_p2p_po IN LOCAL MODE
      ENTITY PurchaseOrder
        FIELDS ( PoId VendorUuid MaterialUuid OrderDate PoStatus TaxRate )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_pos).

    DELETE lt_pos WHERE PoId IS NOT INITIAL.
    CHECK lt_pos IS NOT INITIAL.

    LOOP AT lt_pos INTO DATA(ls_po).
      SELECT SINGLE vendor_id FROM zp2p_vendor WHERE vendor_uuid = @ls_po-VendorUuid INTO @DATA(lv_vendor_id).
      SELECT SINGLE material_id, uom, currency_code FROM zp2p_material WHERE material_uuid = @ls_po-MaterialUuid INTO @DATA(ls_mat).

      MODIFY ENTITIES OF zi_p2p_po IN LOCAL MODE
        ENTITY PurchaseOrder
          UPDATE FIELDS ( PoId VendorId MaterialId Uom CurrencyCode OrderDate PoStatus TaxRate ReceivedQuantity )
          WITH VALUE #( ( %tky             = ls_po-%tky
                          PoId             = zcl_p2p_util=>generate_doc_id( iv_prefix = 'PO' iv_table_name = 'ZP2P_PO' )
                          VendorId         = lv_vendor_id
                          MaterialId       = ls_mat-material_id
                          Uom              = ls_mat-uom
                          CurrencyCode     = ls_mat-currency_code
                          OrderDate        = COND #( WHEN ls_po-OrderDate IS INITIAL THEN zcl_p2p_util=>get_today( ) ELSE ls_po-OrderDate )
                          PoStatus         = COND #( WHEN ls_po-PoStatus IS INITIAL THEN 'PENDING_APPROVAL' ELSE ls_po-PoStatus )
                          TaxRate          = COND #( WHEN ls_po-TaxRate IS INITIAL THEN 18 ELSE ls_po-TaxRate )
                          ReceivedQuantity = 0 ) ).
    ENDLOOP.
  ENDMETHOD.

  METHOD calculateTotals.
    READ ENTITIES OF zi_p2p_po IN LOCAL MODE
      ENTITY PurchaseOrder
        FIELDS ( Quantity UnitPrice TaxRate )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_pos).

    LOOP AT lt_pos INTO DATA(ls_po).
      DATA(lv_tax_rate) = COND decfloat34( WHEN ls_po-TaxRate > 0 THEN ls_po-TaxRate ELSE 18 ).
      DATA: lv_total TYPE p LENGTH 8 DECIMALS 2,
            lv_tax   TYPE p LENGTH 8 DECIMALS 2,
            lv_grand TYPE p LENGTH 8 DECIMALS 2.

      zcl_p2p_util=>calculate_po_amounts(
        EXPORTING
          iv_quantity     = ls_po-Quantity
          iv_unit_price   = ls_po-UnitPrice
          iv_tax_rate     = lv_tax_rate
        IMPORTING
          ev_total_amount = lv_total
          ev_tax_amount   = lv_tax
          ev_grand_total  = lv_grand ).

      MODIFY ENTITIES OF zi_p2p_po IN LOCAL MODE
        ENTITY PurchaseOrder
          UPDATE FIELDS ( TotalAmount TaxAmount GrandTotal )
          WITH VALUE #( ( %tky        = ls_po-%tky
                          TotalAmount = lv_total
                          TaxAmount   = lv_tax
                          GrandTotal  = lv_grand ) ).
    ENDLOOP.
  ENDMETHOD.

  METHOD validatePo.
    READ ENTITIES OF zi_p2p_po IN LOCAL MODE
      ENTITY PurchaseOrder
        FIELDS ( Quantity UnitPrice VendorUuid MaterialUuid PrUuid )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_pos).

    LOOP AT lt_pos INTO DATA(ls_po).
      IF ls_po-Quantity <= 0 OR ls_po-UnitPrice <= 0.
        APPEND VALUE #( %tky = ls_po-%tky ) TO failed-purchaseorder.
        APPEND VALUE #( %tky = ls_po-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>invalid_quantity entity = 'Purchase Order' ) ) TO reported-purchaseorder.
        CONTINUE.
      ENDIF.

      SELECT SINGLE vendor_status, vendor_id FROM zp2p_vendor WHERE vendor_uuid = @ls_po-VendorUuid INTO @DATA(ls_vnd).
      IF sy-subrc <> 0 OR ls_vnd-vendor_status <> 'ACTIVE'.
        APPEND VALUE #( %tky = ls_po-%tky ) TO failed-purchaseorder.
        APPEND VALUE #( %tky = ls_po-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>vendor_inactive
                                                     doc_no = CONV string( ls_vnd-vendor_id ) ) ) TO reported-purchaseorder.
      ENDIF.

      IF ls_po-PrUuid IS NOT INITIAL.
        SELECT SINGLE approval_status FROM zp2p_pr WHERE pr_uuid = @ls_po-PrUuid INTO @DATA(lv_pr_status).
        IF sy-subrc = 0 AND lv_pr_status <> 'APPROVED' AND lv_pr_status <> 'PO_CREATED'.
          APPEND VALUE #( %tky = ls_po-%tky ) TO failed-purchaseorder.
          APPEND VALUE #( %tky = ls_po-%tky
                          %msg = NEW zcm_p2p_messages( textid         = zcm_p2p_messages=>invalid_state_transition
                                                       current_status = CONV string( lv_pr_status )
                                                       action         = 'CreatePOFromPR' ) ) TO reported-purchaseorder.
        ENDIF.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD ApprovePurchaseOrder.
    IF zcl_p2p_auth=>is_authorized( iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                                                 ( zcl_p2p_auth=>c_role_purchase_manager ) ) ) = abap_false.
      LOOP AT keys INTO DATA(ls_k).
        APPEND VALUE #( %tky = ls_k-%tky ) TO failed-purchaseorder.
        APPEND VALUE #( %tky = ls_k-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>unauthorized_action action = 'ApprovePurchaseOrder' ) ) TO reported-purchaseorder.
      ENDLOOP.
      RETURN.
    ENDIF.

    READ ENTITIES OF zi_p2p_po IN LOCAL MODE
      ENTITY PurchaseOrder
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_pos).

    LOOP AT lt_pos INTO DATA(ls_po).
      IF ls_po-PoStatus <> 'PENDING_APPROVAL'.
        APPEND VALUE #( %tky = ls_po-%tky ) TO failed-purchaseorder.
        APPEND VALUE #( %tky = ls_po-%tky
                        %msg = NEW zcm_p2p_messages( textid         = zcm_p2p_messages=>invalid_state_transition
                                                     current_status = CONV string( ls_po-PoStatus )
                                                     action         = 'ApprovePurchaseOrder' ) ) TO reported-purchaseorder.
        CONTINUE.
      ENDIF.

      MODIFY ENTITIES OF zi_p2p_po IN LOCAL MODE
        ENTITY PurchaseOrder
          UPDATE FIELDS ( PoStatus ApprovedBy ApprovedAt )
          WITH VALUE #( ( %tky       = ls_po-%tky
                          PoStatus   = 'APPROVED'
                          ApprovedBy = cl_abap_context_info=>get_user_technical_name( )
                          ApprovedAt = zcl_p2p_util=>get_today( ) ) ).
    ENDLOOP.

    READ ENTITIES OF zi_p2p_po IN LOCAL MODE
      ENTITY PurchaseOrder
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

  METHOD RejectPurchaseOrder.
    READ ENTITIES OF zi_p2p_po IN LOCAL MODE
      ENTITY PurchaseOrder
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_pos).

    LOOP AT lt_pos INTO DATA(ls_po).
      DATA(ls_param) = keys[ KEY entity %tky = ls_po-%tky ]-%param.
      IF ls_param-rejection_reason IS INITIAL.
        APPEND VALUE #( %tky = ls_po-%tky ) TO failed-purchaseorder.
        APPEND VALUE #( %tky = ls_po-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>rejection_reason_required ) ) TO reported-purchaseorder.
        CONTINUE.
      ENDIF.

      IF ls_po-PoStatus <> 'PENDING_APPROVAL'.
        APPEND VALUE #( %tky = ls_po-%tky ) TO failed-purchaseorder.
        APPEND VALUE #( %tky = ls_po-%tky
                        %msg = NEW zcm_p2p_messages( textid         = zcm_p2p_messages=>invalid_state_transition
                                                     current_status = CONV string( ls_po-PoStatus )
                                                     action         = 'RejectPurchaseOrder' ) ) TO reported-purchaseorder.
        CONTINUE.
      ENDIF.

      MODIFY ENTITIES OF zi_p2p_po IN LOCAL MODE
        ENTITY PurchaseOrder
          UPDATE FIELDS ( PoStatus RejectionReason ApprovedBy ApprovedAt )
          WITH VALUE #( ( %tky            = ls_po-%tky
                          PoStatus        = 'REJECTED'
                          RejectionReason = ls_param-rejection_reason
                          ApprovedBy      = cl_abap_context_info=>get_user_technical_name( )
                          ApprovedAt      = zcl_p2p_util=>get_today( ) ) ).
    ENDLOOP.

    READ ENTITIES OF zi_p2p_po IN LOCAL MODE
      ENTITY PurchaseOrder
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

  METHOD RecordGoodsReceipt.
    READ ENTITIES OF zi_p2p_po IN LOCAL MODE
      ENTITY PurchaseOrder
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_pos).

    LOOP AT lt_pos INTO DATA(ls_po).
      DATA(ls_param) = keys[ KEY entity %tky = ls_po-%tky ]-%param.
      MODIFY ENTITIES OF zi_p2p_gr
        ENTITY GoodsReceipt
          CREATE FIELDS ( PoUuid PoId MaterialUuid MaterialId ReceivedQuantity RejectedQuantity WarehouseId Remarks )
          WITH VALUE #( ( %cid             = 'GR_FROM_PO'
                          PoUuid           = ls_po-PoUuid
                          PoId             = ls_po-PoId
                          MaterialUuid     = ls_po-MaterialUuid
                          MaterialId       = ls_po-MaterialId
                          ReceivedQuantity = ls_param-received_quantity
                          RejectedQuantity = ls_param-rejected_quantity
                          WarehouseId      = ls_param-warehouse_id
                          Remarks          = ls_param-remarks ) )
        FAILED DATA(lt_gr_failed)
        REPORTED DATA(lt_gr_reported).

      IF lt_gr_failed IS NOT INITIAL.
        APPEND VALUE #( %tky = ls_po-%tky ) TO failed-purchaseorder.
      ENDIF.
    ENDLOOP.

    READ ENTITIES OF zi_p2p_po IN LOCAL MODE
      ENTITY PurchaseOrder
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

ENDCLASS.
