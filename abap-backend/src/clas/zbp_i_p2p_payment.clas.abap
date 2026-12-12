CLASS zbp_i_p2p_payment DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_p2p_payment.
ENDCLASS.

CLASS zbp_i_p2p_payment IMPLEMENTATION.
ENDCLASS.

CLASS lhc_payment DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR PaymentRecord RESULT result.

    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR PaymentRecord RESULT result.

    METHODS validatePaymentBalance FOR VALIDATE ON SAVE
      IMPORTING keys FOR PaymentRecord~validatePaymentBalance.

    METHODS applyPaymentToInvoice FOR DETERMINE ON SAVE
      IMPORTING keys FOR PaymentRecord~applyPaymentToInvoice.
ENDCLASS.

CLASS lhc_payment IMPLEMENTATION.

  METHOD get_global_authorizations.
    DATA(lv_can_ap) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_accounts_payable ) ) ).
    IF requested_authorizations-%create = if_abap_behv=>mk-on.
      result-%create = COND #( WHEN lv_can_ap = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
  ENDMETHOD.

  METHOD get_instance_authorizations.
    DATA(lv_can_ap) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_accounts_payable ) ) ).
    LOOP AT keys INTO DATA(ls_key).
      APPEND VALUE #( %tky = ls_key-%tky ) TO result.
      ignore( lv_can_ap ).
    ENDLOOP.
  ENDMETHOD.

  METHOD validatePaymentBalance.
    READ ENTITIES OF zi_p2p_payment IN LOCAL MODE
      ENTITY PaymentRecord
        FIELDS ( InvoiceUuid PaymentAmount TransactionReference )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_payments).

    LOOP AT lt_payments INTO DATA(ls_pay).
      IF ls_pay-PaymentAmount <= 0.
        APPEND VALUE #( %tky = ls_pay-%tky ) TO failed-paymentrecord.
        APPEND VALUE #( %tky = ls_pay-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>invalid_quantity entity = 'Payment Amount' ) ) TO reported-paymentrecord.
        CONTINUE.
      ENDIF.

      SELECT SINGLE invoice_id, total_amount, paid_amount, verification_status
        FROM zp2p_invoice
        WHERE invoice_uuid = @ls_pay-InvoiceUuid
        INTO @DATA(ls_inv).

      IF sy-subrc <> 0 OR ( ls_inv-verification_status <> 'VERIFIED' AND ls_inv-verification_status <> 'PARTIALLY_PAID' ).
        APPEND VALUE #( %tky = ls_pay-%tky ) TO failed-paymentrecord.
        APPEND VALUE #( %tky = ls_pay-%tky
                        %msg = NEW zcm_p2p_messages( textid         = zcm_p2p_messages=>invalid_state_transition
                                                     current_status = CONV string( ls_inv-verification_status )
                                                     action         = 'ProcessPayment' ) ) TO reported-paymentrecord.
        CONTINUE.
      ENDIF.

      DATA(lv_outstanding) = ls_inv-total_amount - ls_inv-paid_amount.
      IF ls_pay-PaymentAmount > lv_outstanding.
        APPEND VALUE #( %tky = ls_pay-%tky ) TO failed-paymentrecord.
        APPEND VALUE #( %tky = ls_pay-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>overpayment_not_allowed
                                                     doc_no = CONV string( ls_inv-invoice_id ) ) ) TO reported-paymentrecord.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD applyPaymentToInvoice.
    READ ENTITIES OF zi_p2p_payment IN LOCAL MODE
      ENTITY PaymentRecord
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(lt_payments).

    LOOP AT lt_payments INTO DATA(ls_pay).
      CHECK ls_pay-PaymentId IS INITIAL.

      SELECT SINGLE invoice_id, vendor_uuid, vendor_id, total_amount, paid_amount, currency_code
        FROM zp2p_invoice
        WHERE invoice_uuid = @ls_pay-InvoiceUuid
        INTO @DATA(ls_inv).

      DATA(lv_today) = zcl_p2p_util=>get_today( ).
      DATA(lv_user)  = cl_abap_context_info=>get_user_technical_name( ).

      MODIFY ENTITIES OF zi_p2p_payment IN LOCAL MODE
        ENTITY PaymentRecord
          UPDATE FIELDS ( PaymentId InvoiceId VendorUuid VendorId CurrencyCode PaymentDate PaymentStatus ProcessedBy )
          WITH VALUE #( ( %tky          = ls_pay-%tky
                          PaymentId     = zcl_p2p_util=>generate_doc_id( iv_prefix = 'PAY' iv_table_name = 'ZP2P_PAYMENT' )
                          InvoiceId     = ls_inv-invoice_id
                          VendorUuid    = ls_inv-vendor_uuid
                          VendorId      = ls_inv-vendor_id
                          CurrencyCode  = ls_inv-currency_code
                          PaymentDate   = lv_today
                          PaymentStatus = 'RECORDED'
                          ProcessedBy   = lv_user ) ).

      DATA(lv_new_paid)   = ls_inv-paid_amount + ls_pay-PaymentAmount.
      DATA(lv_new_status) = COND string(
        WHEN lv_new_paid >= ls_inv-total_amount THEN 'PAID'
        ELSE 'PARTIALLY_PAID' ).

      UPDATE zp2p_invoice
        SET paid_amount         = @lv_new_paid,
            verification_status = @lv_new_status
        WHERE invoice_uuid      = @ls_pay-InvoiceUuid.
    ENDLOOP.
  ENDMETHOD.

ENDCLASS.
