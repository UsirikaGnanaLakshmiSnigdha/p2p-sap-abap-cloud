CLASS zbp_i_p2p_pr DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_p2p_pr.
ENDCLASS.

CLASS zbp_i_p2p_pr IMPLEMENTATION.
ENDCLASS.

CLASS lhc_pr DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR PurchaseRequisition RESULT result.

    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR PurchaseRequisition RESULT result.

    METHODS get_instance_features FOR INSTANCE FEATURES
      IMPORTING keys REQUEST requested_features FOR PurchaseRequisition RESULT result.

    METHODS setDefaults FOR DETERMINE ON SAVE
      IMPORTING keys FOR PurchaseRequisition~setDefaults.

    METHODS calculateEstimatedPrice FOR DETERMINE ON MODIFY
      IMPORTING keys FOR PurchaseRequisition~calculateEstimatedPrice.

    METHODS validateQuantityAndDates FOR VALIDATE ON SAVE
      IMPORTING keys FOR PurchaseRequisition~validateQuantityAndDates.

    METHODS SubmitRequisition FOR MODIFY
      IMPORTING keys FOR ACTION PurchaseRequisition~SubmitRequisition RESULT result.

    METHODS ApproveRequisition FOR MODIFY
      IMPORTING keys FOR ACTION PurchaseRequisition~ApproveRequisition RESULT result.

    METHODS RejectRequisition FOR MODIFY
      IMPORTING keys FOR ACTION PurchaseRequisition~RejectRequisition RESULT result.

    METHODS CreatePurchaseOrder FOR MODIFY
      IMPORTING keys FOR ACTION PurchaseRequisition~CreatePurchaseOrder RESULT result.
ENDCLASS.

CLASS lhc_pr IMPLEMENTATION.

  METHOD get_global_authorizations.
    DATA(lv_can_create) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_employee )
                                   ( zcl_p2p_auth=>c_role_purchase_manager ) ) ).

    IF requested_authorizations-%create = if_abap_behv=>mk-on.
      result-%create = COND #( WHEN lv_can_create = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%update = if_abap_behv=>mk-on.
      result-%update = COND #( WHEN lv_can_create = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%delete = if_abap_behv=>mk-on.
      result-%delete = COND #( WHEN lv_can_create = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
  ENDMETHOD.

  METHOD get_instance_authorizations.
    DATA(lv_is_mgr) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_purchase_manager ) ) ).
    DATA(lv_current_user) = cl_abap_context_info=>get_user_technical_name( ).

    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        FIELDS ( RequesterId )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_prs).

    LOOP AT lt_prs INTO DATA(ls_pr).
      DATA(lv_owner_or_mgr) = xsdbool( lv_is_mgr = abap_true OR ls_pr-RequesterId = lv_current_user ).
      APPEND VALUE #(
        %tky                        = ls_pr-%tky
        %update                     = COND #( WHEN lv_owner_or_mgr = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %delete                     = COND #( WHEN lv_owner_or_mgr = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-SubmitRequisition   = COND #( WHEN lv_owner_or_mgr = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-ApproveRequisition  = COND #( WHEN lv_is_mgr = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-RejectRequisition   = COND #( WHEN lv_is_mgr = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-CreatePurchaseOrder = COND #( WHEN lv_is_mgr = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
      ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD get_instance_features.
    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        FIELDS ( ApprovalStatus )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_prs).

    LOOP AT lt_prs INTO DATA(ls_pr).
      DATA(lv_is_draft)    = xsdbool( ls_pr-ApprovalStatus = 'DRAFT' ).
      DATA(lv_is_pending)  = xsdbool( ls_pr-ApprovalStatus = 'PENDING_APPROVAL' ).
      DATA(lv_is_approved) = xsdbool( ls_pr-ApprovalStatus = 'APPROVED' ).

      APPEND VALUE #(
        %tky                        = ls_pr-%tky
        %update                     = COND #( WHEN lv_is_draft = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %delete                     = COND #( WHEN lv_is_draft = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-SubmitRequisition   = COND #( WHEN lv_is_draft = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-ApproveRequisition  = COND #( WHEN lv_is_pending = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-RejectRequisition   = COND #( WHEN lv_is_pending = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-CreatePurchaseOrder = COND #( WHEN lv_is_approved = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
      ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD setDefaults.
    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        FIELDS ( PrId RequesterId PrDate ApprovalStatus )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_prs).

    DELETE lt_prs WHERE PrId IS NOT INITIAL.
    CHECK lt_prs IS NOT INITIAL.

    MODIFY ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        UPDATE FIELDS ( PrId RequesterId PrDate ApprovalStatus )
        WITH VALUE #( FOR ls_pr IN lt_prs (
          %tky           = ls_pr-%tky
          PrId           = zcl_p2p_util=>generate_doc_id( iv_prefix = 'PR' iv_table_name = 'ZP2P_PR' )
          RequesterId    = COND #( WHEN ls_pr-RequesterId IS INITIAL THEN cl_abap_context_info=>get_user_technical_name( ) ELSE ls_pr-RequesterId )
          PrDate         = COND #( WHEN ls_pr-PrDate IS INITIAL THEN zcl_p2p_util=>get_today( ) ELSE ls_pr-PrDate )
          ApprovalStatus = COND #( WHEN ls_pr-ApprovalStatus IS INITIAL THEN 'DRAFT' ELSE ls_pr-ApprovalStatus )
        ) ).
  ENDMETHOD.

  METHOD calculateEstimatedPrice.
    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        FIELDS ( MaterialUuid Quantity )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_prs).

    LOOP AT lt_prs INTO DATA(ls_pr).
      SELECT SINGLE material_id, uom, unit_price, currency_code
        FROM zp2p_material
        WHERE material_uuid = @ls_pr-MaterialUuid
        INTO @DATA(ls_mat).
      IF sy-subrc = 0.
        DATA(lv_est) = round( val = ls_pr-Quantity * ls_mat-unit_price dec = 2 ).
        MODIFY ENTITIES OF zi_p2p_pr IN LOCAL MODE
          ENTITY PurchaseRequisition
            UPDATE FIELDS ( MaterialId Uom EstimatedPrice CurrencyCode )
            WITH VALUE #( ( %tky           = ls_pr-%tky
                            MaterialId     = ls_mat-material_id
                            Uom            = ls_mat-uom
                            EstimatedPrice = lv_est
                            CurrencyCode   = ls_mat-currency_code ) ).
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD validateQuantityAndDates.
    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        FIELDS ( Quantity RequiredDate MaterialUuid )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_prs).

    LOOP AT lt_prs INTO DATA(ls_pr).
      IF ls_pr-Quantity <= 0.
        APPEND VALUE #( %tky = ls_pr-%tky ) TO failed-purchaserequisition.
        APPEND VALUE #( %tky = ls_pr-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>invalid_quantity
                                                     entity = 'Purchase Requisition' ) ) TO reported-purchaserequisition.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD SubmitRequisition.
    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_prs).

    LOOP AT lt_prs INTO DATA(ls_pr).
      IF ls_pr-ApprovalStatus <> 'DRAFT'.
        APPEND VALUE #( %tky = ls_pr-%tky ) TO failed-purchaserequisition.
        APPEND VALUE #( %tky = ls_pr-%tky
                        %msg = NEW zcm_p2p_messages( textid         = zcm_p2p_messages=>invalid_state_transition
                                                     current_status = CONV string( ls_pr-ApprovalStatus )
                                                     action         = 'SubmitRequisition' ) ) TO reported-purchaserequisition.
        CONTINUE.
      ENDIF.

      IF ls_pr-Quantity <= 0.
        APPEND VALUE #( %tky = ls_pr-%tky ) TO failed-purchaserequisition.
        APPEND VALUE #( %tky = ls_pr-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>invalid_quantity
                                                     entity = 'Purchase Requisition' ) ) TO reported-purchaserequisition.
        CONTINUE.
      ENDIF.

      MODIFY ENTITIES OF zi_p2p_pr IN LOCAL MODE
        ENTITY PurchaseRequisition
          UPDATE FIELDS ( ApprovalStatus )
          WITH VALUE #( ( %tky = ls_pr-%tky ApprovalStatus = 'PENDING_APPROVAL' ) ).
    ENDLOOP.

    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

  METHOD ApproveRequisition.
    IF zcl_p2p_auth=>is_authorized( iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                                                 ( zcl_p2p_auth=>c_role_purchase_manager ) ) ) = abap_false.
      LOOP AT keys INTO DATA(ls_k).
        APPEND VALUE #( %tky = ls_k-%tky ) TO failed-purchaserequisition.
        APPEND VALUE #( %tky = ls_k-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>unauthorized_action
                                                     action = 'ApproveRequisition' ) ) TO reported-purchaserequisition.
      ENDLOOP.
      RETURN.
    ENDIF.

    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_prs).

    LOOP AT lt_prs INTO DATA(ls_pr).
      IF ls_pr-ApprovalStatus <> 'PENDING_APPROVAL'.
        APPEND VALUE #( %tky = ls_pr-%tky ) TO failed-purchaserequisition.
        APPEND VALUE #( %tky = ls_pr-%tky
                        %msg = NEW zcm_p2p_messages( textid         = zcm_p2p_messages=>invalid_state_transition
                                                     current_status = CONV string( ls_pr-ApprovalStatus )
                                                     action         = 'ApproveRequisition' ) ) TO reported-purchaserequisition.
        CONTINUE.
      ENDIF.

      MODIFY ENTITIES OF zi_p2p_pr IN LOCAL MODE
        ENTITY PurchaseRequisition
          UPDATE FIELDS ( ApprovalStatus ApprovedBy ApprovedAt )
          WITH VALUE #( ( %tky           = ls_pr-%tky
                          ApprovalStatus = 'APPROVED'
                          ApprovedBy     = cl_abap_context_info=>get_user_technical_name( )
                          ApprovedAt     = zcl_p2p_util=>get_today( ) ) ).
    ENDLOOP.

    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

  METHOD RejectRequisition.
    IF zcl_p2p_auth=>is_authorized( iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                                                 ( zcl_p2p_auth=>c_role_purchase_manager ) ) ) = abap_false.
      LOOP AT keys INTO DATA(ls_k).
        APPEND VALUE #( %tky = ls_k-%tky ) TO failed-purchaserequisition.
        APPEND VALUE #( %tky = ls_k-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>unauthorized_action
                                                     action = 'RejectRequisition' ) ) TO reported-purchaserequisition.
      ENDLOOP.
      RETURN.
    ENDIF.

    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_prs).

    LOOP AT lt_prs INTO DATA(ls_pr).
      DATA(ls_param) = keys[ KEY entity %tky = ls_pr-%tky ]-%param.
      IF ls_param-rejection_reason IS INITIAL.
        APPEND VALUE #( %tky = ls_pr-%tky ) TO failed-purchaserequisition.
        APPEND VALUE #( %tky = ls_pr-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>rejection_reason_required ) ) TO reported-purchaserequisition.
        CONTINUE.
      ENDIF.

      IF ls_pr-ApprovalStatus <> 'PENDING_APPROVAL'.
        APPEND VALUE #( %tky = ls_pr-%tky ) TO failed-purchaserequisition.
        APPEND VALUE #( %tky = ls_pr-%tky
                        %msg = NEW zcm_p2p_messages( textid         = zcm_p2p_messages=>invalid_state_transition
                                                     current_status = CONV string( ls_pr-ApprovalStatus )
                                                     action         = 'RejectRequisition' ) ) TO reported-purchaserequisition.
        CONTINUE.
      ENDIF.

      MODIFY ENTITIES OF zi_p2p_pr IN LOCAL MODE
        ENTITY PurchaseRequisition
          UPDATE FIELDS ( ApprovalStatus RejectionReason ApprovedBy ApprovedAt )
          WITH VALUE #( ( %tky            = ls_pr-%tky
                          ApprovalStatus  = 'REJECTED'
                          RejectionReason = ls_param-rejection_reason
                          ApprovedBy      = cl_abap_context_info=>get_user_technical_name( )
                          ApprovedAt      = zcl_p2p_util=>get_today( ) ) ).
    ENDLOOP.

    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

  METHOD CreatePurchaseOrder.
    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_prs).

    LOOP AT lt_prs INTO DATA(ls_pr).
      IF ls_pr-ApprovalStatus <> 'APPROVED'.
        APPEND VALUE #( %tky = ls_pr-%tky ) TO failed-purchaserequisition.
        APPEND VALUE #( %tky = ls_pr-%tky
                        %msg = NEW zcm_p2p_messages( textid         = zcm_p2p_messages=>invalid_state_transition
                                                     current_status = CONV string( ls_pr-ApprovalStatus )
                                                     action         = 'CreatePurchaseOrder' ) ) TO reported-purchaserequisition.
        CONTINUE.
      ENDIF.

      DATA(ls_param) = keys[ KEY entity %tky = ls_pr-%tky ]-%param.
      SELECT SINGLE unit_price FROM zp2p_material WHERE material_uuid = @ls_pr-MaterialUuid INTO @DATA(lv_unit_price).
      IF ls_param-rfq_uuid IS NOT INITIAL.
        SELECT SINGLE quoted_price FROM zp2p_rfq WHERE rfq_uuid = @ls_param-rfq_uuid INTO @lv_unit_price.
      ENDIF.

      MODIFY ENTITIES OF zi_p2p_po
        ENTITY PurchaseOrder
          CREATE FIELDS ( PrUuid PrId RfqUuid VendorUuid MaterialUuid Quantity UnitPrice TaxRate ExpectedDeliveryDate )
          WITH VALUE #( ( %cid                 = 'PO_FROM_PR'
                          PrUuid               = ls_pr-PrUuid
                          PrId                 = ls_pr-PrId
                          RfqUuid              = ls_param-rfq_uuid
                          VendorUuid           = ls_param-vendor_uuid
                          MaterialUuid         = ls_pr-MaterialUuid
                          Quantity             = ls_pr-Quantity
                          UnitPrice            = lv_unit_price
                          TaxRate              = COND #( WHEN ls_param-tax_rate > 0 THEN ls_param-tax_rate ELSE 18 )
                          ExpectedDeliveryDate = ls_param-expected_delivery_date ) )
        FAILED DATA(lt_po_failed)
        REPORTED DATA(lt_po_reported).

      IF lt_po_failed IS INITIAL.
        MODIFY ENTITIES OF zi_p2p_pr IN LOCAL MODE
          ENTITY PurchaseRequisition
            UPDATE FIELDS ( ApprovalStatus )
            WITH VALUE #( ( %tky = ls_pr-%tky ApprovalStatus = 'PO_CREATED' ) ).
      ELSE.
        APPEND VALUE #( %tky = ls_pr-%tky ) TO failed-purchaserequisition.
      ENDIF.
    ENDLOOP.

    READ ENTITIES OF zi_p2p_pr IN LOCAL MODE
      ENTITY PurchaseRequisition
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

ENDCLASS.
