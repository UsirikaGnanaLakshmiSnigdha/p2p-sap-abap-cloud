CLASS zbp_i_p2p_rfq DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_p2p_rfq.
ENDCLASS.

CLASS zbp_i_p2p_rfq IMPLEMENTATION.
ENDCLASS.

CLASS lhc_rfq DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR RfqQuotation RESULT result.

    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR RfqQuotation RESULT result.

    METHODS get_instance_features FOR INSTANCE FEATURES
      IMPORTING keys REQUEST requested_features FOR RfqQuotation RESULT result.

    METHODS setRfqDefaults FOR DETERMINE ON SAVE
      IMPORTING keys FOR RfqQuotation~setRfqDefaults.

    METHODS validateRfq FOR VALIDATE ON SAVE
      IMPORTING keys FOR RfqQuotation~validateRfq.

    METHODS SelectBestQuotation FOR MODIFY
      IMPORTING keys FOR ACTION RfqQuotation~SelectBestQuotation RESULT result.

    METHODS RejectQuotation FOR MODIFY
      IMPORTING keys FOR ACTION RfqQuotation~RejectQuotation RESULT result.
ENDCLASS.

CLASS lhc_rfq IMPLEMENTATION.

  METHOD get_global_authorizations.
    DATA(lv_allowed) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_purchase_manager ) ) ).

    IF requested_authorizations-%create = if_abap_behv=>mk-on.
      result-%create = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%update = if_abap_behv=>mk-on.
      result-%update = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%delete = if_abap_behv=>mk-on.
      result-%delete = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
  ENDMETHOD.

  METHOD get_instance_authorizations.
    DATA(lv_allowed) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_purchase_manager ) ) ).
    LOOP AT keys INTO DATA(ls_key).
      APPEND VALUE #(
        %tky                        = ls_key-%tky
        %update                     = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %delete                     = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-SelectBestQuotation = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-RejectQuotation     = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
      ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD get_instance_features.
    READ ENTITIES OF zi_p2p_rfq IN LOCAL MODE
      ENTITY RfqQuotation
        FIELDS ( QuotationStatus )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_rfqs).

    LOOP AT lt_rfqs INTO DATA(ls_rfq).
      DATA(lv_open) = xsdbool( ls_rfq-QuotationStatus = 'OPEN' OR ls_rfq-QuotationStatus = 'QUOTED' ).
      APPEND VALUE #(
        %tky                        = ls_rfq-%tky
        %update                     = COND #( WHEN lv_open = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %delete                     = COND #( WHEN lv_open = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-SelectBestQuotation = COND #( WHEN lv_open = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-RejectQuotation     = COND #( WHEN lv_open = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
      ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD setRfqDefaults.
    READ ENTITIES OF zi_p2p_rfq IN LOCAL MODE
      ENTITY RfqQuotation
        FIELDS ( RfqId VendorUuid MaterialUuid QuotationStatus CreatedDate )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_rfqs).

    DELETE lt_rfqs WHERE RfqId IS NOT INITIAL.
    CHECK lt_rfqs IS NOT INITIAL.

    LOOP AT lt_rfqs INTO DATA(ls_rfq).
      SELECT SINGLE vendor_id FROM zp2p_vendor WHERE vendor_uuid = @ls_rfq-VendorUuid INTO @DATA(lv_vendor_id).
      SELECT SINGLE material_id, uom, currency_code FROM zp2p_material WHERE material_uuid = @ls_rfq-MaterialUuid INTO @DATA(ls_mat).

      MODIFY ENTITIES OF zi_p2p_rfq IN LOCAL MODE
        ENTITY RfqQuotation
          UPDATE FIELDS ( RfqId VendorId MaterialId Uom CurrencyCode QuotationStatus CreatedDate )
          WITH VALUE #( ( %tky            = ls_rfq-%tky
                          RfqId           = zcl_p2p_util=>generate_doc_id( iv_prefix = 'RFQ' iv_table_name = 'ZP2P_RFQ' )
                          VendorId        = lv_vendor_id
                          MaterialId      = ls_mat-material_id
                          Uom             = ls_mat-uom
                          CurrencyCode    = ls_mat-currency_code
                          QuotationStatus = COND #( WHEN ls_rfq-QuotationStatus IS INITIAL THEN 'QUOTED' ELSE ls_rfq-QuotationStatus )
                          CreatedDate     = zcl_p2p_util=>get_today( ) ) ).
    ENDLOOP.
  ENDMETHOD.

  METHOD validateRfq.
    READ ENTITIES OF zi_p2p_rfq IN LOCAL MODE
      ENTITY RfqQuotation
        FIELDS ( Quantity QuotedPrice DeliveryTime VendorUuid )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_rfqs).

    LOOP AT lt_rfqs INTO DATA(ls_rfq).
      IF ls_rfq-Quantity <= 0 OR ls_rfq-QuotedPrice <= 0 OR ls_rfq-DeliveryTime <= 0.
        APPEND VALUE #( %tky = ls_rfq-%tky ) TO failed-rfqquotation.
        APPEND VALUE #( %tky = ls_rfq-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>invalid_quantity entity = 'RFQ' ) ) TO reported-rfqquotation.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD SelectBestQuotation.
    READ ENTITIES OF zi_p2p_rfq IN LOCAL MODE
      ENTITY RfqQuotation
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_rfqs).

    LOOP AT lt_rfqs INTO DATA(ls_rfq).
      " Mark this quotation as SELECTED and sibling quotes for same PR as REJECTED
      MODIFY ENTITIES OF zi_p2p_rfq IN LOCAL MODE
        ENTITY RfqQuotation
          UPDATE FIELDS ( QuotationStatus )
          WITH VALUE #( ( %tky = ls_rfq-%tky QuotationStatus = 'SELECTED' ) ).

      IF ls_rfq-PrUuid IS NOT INITIAL.
        SELECT rfq_uuid FROM zp2p_rfq
          WHERE pr_uuid = @ls_rfq-PrUuid AND rfq_uuid <> @ls_rfq-RfqUuid
          INTO TABLE @DATA(lt_siblings).
        LOOP AT lt_siblings INTO DATA(ls_sib).
          MODIFY ENTITIES OF zi_p2p_rfq IN LOCAL MODE
            ENTITY RfqQuotation
              UPDATE FIELDS ( QuotationStatus )
              WITH VALUE #( ( RfqUuid = ls_sib-rfq_uuid QuotationStatus = 'REJECTED' ) ).
        ENDLOOP.
      ENDIF.
    ENDLOOP.

    READ ENTITIES OF zi_p2p_rfq IN LOCAL MODE
      ENTITY RfqQuotation
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

  METHOD RejectQuotation.
    MODIFY ENTITIES OF zi_p2p_rfq IN LOCAL MODE
      ENTITY RfqQuotation
        UPDATE FIELDS ( QuotationStatus )
        WITH VALUE #( FOR ls_k IN keys ( %tky = ls_k-%tky QuotationStatus = 'REJECTED' ) ).

    READ ENTITIES OF zi_p2p_rfq IN LOCAL MODE
      ENTITY RfqQuotation
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

ENDCLASS.
