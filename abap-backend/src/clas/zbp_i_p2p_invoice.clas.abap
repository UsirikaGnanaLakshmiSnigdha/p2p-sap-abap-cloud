CLASS zbp_i_p2p_invoice DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_p2p_invoice.
ENDCLASS.

CLASS zbp_i_p2p_invoice IMPLEMENTATION.
ENDCLASS.

CLASS lhc_invoice DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR SupplierInvoice RESULT result.

    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR SupplierInvoice RESULT result.

    METHODS get_instance_features FOR INSTANCE FEATURES
      IMPORTING keys REQUEST requested_features FOR SupplierInvoice RESULT result.

    METHODS setInvoiceDefaults FOR DETERMINE ON SAVE
      IMPORTING keys FOR SupplierInvoice~setInvoiceDefaults.

    METHODS validateInvoiceNoDuplicate FOR VALIDATE ON SAVE
      IMPORTING keys FOR SupplierInvoice~validateInvoiceNoDuplicate.

    METHODS VerifyInvoice FOR MODIFY
      IMPORTING keys FOR ACTION SupplierInvoice~VerifyInvoice RESULT result.

    METHODS ProcessPayment FOR MODIFY
      IMPORTING keys FOR ACTION SupplierInvoice~ProcessPayment RESULT result.
ENDCLASS.

CLASS lhc_invoice IMPLEMENTATION.

  METHOD get_global_authorizations.
    DATA(lv_can_ap) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_accounts_payable ) ) ).
    IF requested_authorizations-%create = if_abap_behv=>mk-on.
      result-%create = COND #( WHEN lv_can_ap = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%update = if_abap_behv=>mk-on.
      result-%update = COND #( WHEN lv_can_ap = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
  ENDMETHOD.

  METHOD get_instance_authorizations.
    DATA(lv_can_ap) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_accounts_payable ) ) ).
    LOOP AT keys INTO DATA(ls_key).
      APPEND VALUE #(
        %tky                   = ls_key-%tky
        %update                = COND #( WHEN lv_can_ap = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-VerifyInvoice  = COND #( WHEN lv_can_ap = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
        %action-ProcessPayment = COND #( WHEN lv_can_ap = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
      ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD get_instance_features.
    READ ENTITIES OF zi_p2p_invoice IN LOCAL MODE
      ENTITY SupplierInvoice
        FIELDS ( VerificationStatus TotalAmount PaidAmount )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_invoices).

    LOOP AT lt_invoices INTO DATA(ls_inv).
      DATA(lv_can_verify) = xsdbool( ls_inv-VerificationStatus = 'PENDING_VERIFICATION' OR ls_inv-VerificationStatus = 'MISMATCH_REVIEW' ).
      DATA(lv_can_pay)    = xsdbool( ( ls_inv-VerificationStatus = 'VERIFIED' OR ls_inv-VerificationStatus = 'PARTIALLY_PAID' )
                                     AND ls_inv-PaidAmount < ls_inv-TotalAmount ).

      APPEND VALUE #(
        %tky                   = ls_inv-%tky
        %update                = COND #( WHEN ls_inv-VerificationStatus = 'PENDING_VERIFICATION' THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-VerifyInvoice  = COND #( WHEN lv_can_verify = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        %action-ProcessPayment = COND #( WHEN lv_can_pay = abap_true THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
      ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD setInvoiceDefaults.
    READ ENTITIES OF zi_p2p_invoice IN LOCAL MODE
      ENTITY SupplierInvoice
        FIELDS ( InvoiceId PoUuid InvoiceAmount TaxAmount InvoiceDate )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_invoices).

    DELETE lt_invoices WHERE InvoiceId IS NOT INITIAL.
    CHECK lt_invoices IS NOT INITIAL.

    LOOP AT lt_invoices INTO DATA(ls_inv).
      SELECT SINGLE po_id, vendor_uuid, vendor_id, uom, tax_rate, currency_code
        FROM zp2p_po
        WHERE po_uuid = @ls_inv-PoUuid
        INTO @DATA(ls_po).

      DATA(lv_tax)   = COND decfloat34( WHEN ls_inv-TaxAmount > 0 THEN ls_inv-TaxAmount ELSE round( val = ls_inv-InvoiceAmount * ( ls_po-tax_rate / 100 ) dec = 2 ) ).
      DATA(lv_total) = ls_inv-InvoiceAmount + lv_tax.

      MODIFY ENTITIES OF zi_p2p_invoice IN LOCAL MODE
        ENTITY SupplierInvoice
          UPDATE FIELDS ( InvoiceId PoId VendorUuid VendorId Uom TaxAmount TotalAmount PaidAmount CurrencyCode InvoiceDate VerificationStatus )
          WITH VALUE #( ( %tky               = ls_inv-%tky
                          InvoiceId          = zcl_p2p_util=>generate_doc_id( iv_prefix = 'INV' iv_table_name = 'ZP2P_INVOICE' )
                          PoId               = ls_po-po_id
                          VendorUuid         = ls_po-vendor_uuid
                          VendorId           = ls_po-vendor_id
                          Uom                = ls_po-uom
                          TaxAmount          = lv_tax
                          TotalAmount        = lv_total
                          PaidAmount         = 0
                          CurrencyCode       = ls_po-currency_code
                          InvoiceDate        = COND #( WHEN ls_inv-InvoiceDate IS INITIAL THEN zcl_p2p_util=>get_today( ) ELSE ls_inv-InvoiceDate )
                          VerificationStatus = 'PENDING_VERIFICATION' ) ).
    ENDLOOP.
  ENDMETHOD.

  METHOD validateInvoiceNoDuplicate.
    READ ENTITIES OF zi_p2p_invoice IN LOCAL MODE
      ENTITY SupplierInvoice
        FIELDS ( InvoiceUuid VendorInvoiceNo PoUuid InvoicedQuantity InvoiceAmount )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_invoices).

    LOOP AT lt_invoices INTO DATA(ls_inv).
      IF ls_inv-InvoicedQuantity <= 0 OR ls_inv-InvoiceAmount <= 0.
        APPEND VALUE #( %tky = ls_inv-%tky ) TO failed-supplierinvoice.
        APPEND VALUE #( %tky = ls_inv-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>invalid_quantity entity = 'Supplier Invoice' ) ) TO reported-supplierinvoice.
        CONTINUE.
      ENDIF.

      SELECT SINGLE invoice_uuid
        FROM zp2p_invoice
        WHERE vendor_invoice_no = @ls_inv-VendorInvoiceNo
          AND invoice_uuid     <> @ls_inv-InvoiceUuid
        INTO @DATA(lv_dup).

      IF sy-subrc = 0.
        APPEND VALUE #( %tky = ls_inv-%tky ) TO failed-supplierinvoice.
        APPEND VALUE #( %tky = ls_inv-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>duplicate_invoice
                                                     doc_no = CONV string( ls_inv-VendorInvoiceNo ) ) ) TO reported-supplierinvoice.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD VerifyInvoice.
    READ ENTITIES OF zi_p2p_invoice IN LOCAL MODE
      ENTITY SupplierInvoice
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_invoices).

    LOOP AT lt_invoices INTO DATA(ls_inv).
      " Three-Way Match: PO <-> Accepted GR <-> Supplier Invoice
      SELECT SINGLE quantity, unit_price FROM zp2p_po WHERE po_uuid = @ls_inv-PoUuid INTO @DATA(ls_po).
      SELECT SUM( accepted_quantity ) FROM zp2p_gr WHERE po_uuid = @ls_inv-PoUuid INTO @DATA(lv_accepted_gr_qty).

      DATA(ls_match) = zcl_p2p_util=>evaluate_three_way_match(
        iv_po_qty          = ls_po-quantity
        iv_po_unit_price   = ls_po-unit_price
        iv_gr_accepted_qty = lv_accepted_gr_qty
        iv_invoiced_qty    = ls_inv-InvoicedQuantity
        iv_invoice_amount  = ls_inv-InvoiceAmount ).

      MODIFY ENTITIES OF zi_p2p_invoice IN LOCAL MODE
        ENTITY SupplierInvoice
          UPDATE FIELDS ( VerificationStatus MismatchReason VerifiedBy VerifiedAt )
          WITH VALUE #( ( %tky               = ls_inv-%tky
                          VerificationStatus = ls_match-status
                          MismatchReason     = ls_match-mismatch_reason
                          VerifiedBy         = cl_abap_context_info=>get_user_technical_name( )
                          VerifiedAt         = zcl_p2p_util=>get_today( ) ) ).
    ENDLOOP.

    READ ENTITIES OF zi_p2p_invoice IN LOCAL MODE
      ENTITY SupplierInvoice
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

  METHOD ProcessPayment.
    READ ENTITIES OF zi_p2p_invoice IN LOCAL MODE
      ENTITY SupplierInvoice
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_invoices).

    LOOP AT lt_invoices INTO DATA(ls_inv).
      DATA(ls_param) = keys[ KEY entity %tky = ls_inv-%tky ]-%param.
      MODIFY ENTITIES OF zi_p2p_payment
        ENTITY PaymentRecord
          CREATE FIELDS ( InvoiceUuid InvoiceId VendorUuid VendorId PaymentAmount PaymentMethod TransactionReference Remarks )
          WITH VALUE #( ( %cid                 = 'PAY_FROM_INV'
                          InvoiceUuid          = ls_inv-InvoiceUuid
                          InvoiceId            = ls_inv-InvoiceId
                          VendorUuid           = ls_inv-VendorUuid
                          VendorId             = ls_inv-VendorId
                          PaymentAmount        = ls_param-payment_amount
                          PaymentMethod        = ls_param-payment_method
                          TransactionReference = ls_param-transaction_reference
                          Remarks              = ls_param-remarks ) )
        FAILED DATA(lt_pay_failed).

      IF lt_pay_failed IS NOT INITIAL.
        APPEND VALUE #( %tky = ls_inv-%tky ) TO failed-supplierinvoice.
      ENDIF.
    ENDLOOP.

    READ ENTITIES OF zi_p2p_invoice IN LOCAL MODE
      ENTITY SupplierInvoice
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_updated).
    result = VALUE #( FOR ls_u IN lt_updated ( %tky = ls_u-%tky %param = ls_u ) ).
  ENDMETHOD.

ENDCLASS.
