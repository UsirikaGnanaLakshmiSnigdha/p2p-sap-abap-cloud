"!@testing BDEF:ZI_P2P_INVOICE
CLASS zcl_p2p_test_invoice_pay DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC
  FOR TESTING
  RISK LEVEL HARMLESS
  DURATION SHORT.

  PRIVATE SECTION.
    CLASS-DATA go_osql_env TYPE REF TO if_osql_test_environment.
    CLASS-DATA gv_inv_uuid TYPE sysuuid_x16.

    CLASS-METHODS class_setup.
    CLASS-METHODS class_teardown.
    METHODS setup.

    METHODS test_three_way_match_pass     FOR TESTING.
    METHODS test_three_way_match_mismatch FOR TESTING.
    METHODS test_duplicate_invoice_reject FOR TESTING.
    METHODS test_partial_and_full_payment FOR TESTING.
    METHODS test_overpayment_rejected     FOR TESTING.
ENDCLASS.

CLASS zcl_p2p_test_invoice_pay IMPLEMENTATION.

  METHOD class_setup.
    go_osql_env = cl_osql_test_environment=>create(
      i_dependency_list = VALUE #( ( 'ZP2P_PO' ) ( 'ZP2P_GR' ) ( 'ZP2P_INVOICE' ) ( 'ZP2P_PAYMENT' ) ( 'ZP2P_USER_ROLE' ) ) ).
  ENDMETHOD.

  METHOD class_teardown.
    go_osql_env->destroy( ).
  ENDMETHOD.

  METHOD setup.
    go_osql_env->clear_doubles( ).
    gv_inv_uuid = cl_system_uuid=>create_uuid_x16_static( ).
    DATA(lv_po_uuid) = cl_system_uuid=>create_uuid_x16_static( ).
    DATA(lv_vnd_uuid) = cl_system_uuid=>create_uuid_x16_static( ).

    go_osql_env->insert_test_data( VALUE TABLE OF zp2p_po(
      ( po_uuid = lv_po_uuid po_id = 'PO-900' vendor_uuid = lv_vnd_uuid vendor_id = 'VND-1001'
        quantity = 10 received_quantity = 10 unit_price = '1000.00' total_amount = '10000.00'
        tax_rate = 18 tax_amount = '1800.00' grand_total = '11800.00' currency_code = 'INR' po_status = 'FULLY_RECEIVED' ) ) ).

    go_osql_env->insert_test_data( VALUE TABLE OF zp2p_invoice(
      ( invoice_uuid = gv_inv_uuid invoice_id = 'INV-900' vendor_invoice_no = 'VINV-001'
        vendor_uuid = lv_vnd_uuid vendor_id = 'VND-1001' po_uuid = lv_po_uuid po_id = 'PO-900'
        invoiced_quantity = 10 uom = 'EA' invoice_amount = '10000.00' tax_amount = '1800.00'
        total_amount = '11800.00' paid_amount = 0 currency_code = 'INR' verification_status = 'VERIFIED' ) ) ).
  ENDMETHOD.

  METHOD test_three_way_match_pass.
    DATA(ls_res) = zcl_p2p_util=>evaluate_three_way_match(
      iv_po_qty          = 10
      iv_po_unit_price   = 1000
      iv_gr_accepted_qty = 10
      iv_invoiced_qty    = 10
      iv_invoice_amount  = 10000 ).

    cl_abap_unit_assert=>assert_equals( exp = abap_true act = ls_res-is_matched ).
    cl_abap_unit_assert=>assert_equals( exp = 'VERIFIED' act = ls_res-status ).
  ENDMETHOD.

  METHOD test_three_way_match_mismatch.
    DATA(ls_res) = zcl_p2p_util=>evaluate_three_way_match(
      iv_po_qty          = 10
      iv_po_unit_price   = 1000
      iv_gr_accepted_qty = 8
      iv_invoiced_qty    = 10
      iv_invoice_amount  = 10000 ).

    cl_abap_unit_assert=>assert_equals( exp = abap_false act = ls_res-is_matched ).
    cl_abap_unit_assert=>assert_equals( exp = 'MISMATCH_REVIEW' act = ls_res-status ).
  ENDMETHOD.

  METHOD test_duplicate_invoice_reject.
    SELECT SINGLE po_uuid FROM zp2p_po INTO @DATA(lv_po_uuid).
    MODIFY ENTITIES OF zi_p2p_invoice
      ENTITY SupplierInvoice
        CREATE FIELDS ( VendorInvoiceNo PoUuid InvoicedQuantity InvoiceAmount )
        WITH VALUE #( ( %cid = 'DUP' VendorInvoiceNo = 'VINV-001' PoUuid = lv_po_uuid InvoicedQuantity = 10 InvoiceAmount = 10000 ) )
      FAILED DATA(ls_failed).

    COMMIT ENTITIES.
    cl_abap_unit_assert=>assert_not_initial( act = ls_failed msg = 'Duplicate vendor invoice number must be rejected' ).
  ENDMETHOD.

  METHOD test_partial_and_full_payment.
    " Partial payment 5000 of 11800
    MODIFY ENTITIES OF zi_p2p_payment
      ENTITY PaymentRecord
        CREATE FIELDS ( InvoiceUuid PaymentAmount PaymentMethod TransactionReference )
        WITH VALUE #( ( %cid = 'P1' InvoiceUuid = gv_inv_uuid PaymentAmount = 5000 PaymentMethod = 'NEFT' TransactionReference = 'TXN-001' ) )
      FAILED DATA(ls_fail1).
    COMMIT ENTITIES.
    cl_abap_unit_assert=>assert_initial( act = ls_fail1 ).

    SELECT SINGLE verification_status, paid_amount FROM zp2p_invoice WHERE invoice_uuid = @gv_inv_uuid INTO @DATA(ls_inv1).
    cl_abap_unit_assert=>assert_equals( exp = 'PARTIALLY_PAID' act = ls_inv1-verification_status ).

    " Remaining payment 6800
    MODIFY ENTITIES OF zi_p2p_payment
      ENTITY PaymentRecord
        CREATE FIELDS ( InvoiceUuid PaymentAmount PaymentMethod TransactionReference )
        WITH VALUE #( ( %cid = 'P2' InvoiceUuid = gv_inv_uuid PaymentAmount = 6800 PaymentMethod = 'RTGS' TransactionReference = 'TXN-002' ) )
      FAILED DATA(ls_fail2).
    COMMIT ENTITIES.
    cl_abap_unit_assert=>assert_initial( act = ls_fail2 ).

    SELECT SINGLE verification_status FROM zp2p_invoice WHERE invoice_uuid = @gv_inv_uuid INTO @DATA(lv_stat2).
    cl_abap_unit_assert=>assert_equals( exp = 'PAID' act = lv_stat2 ).
  ENDMETHOD.

  METHOD test_overpayment_rejected.
    MODIFY ENTITIES OF zi_p2p_payment
      ENTITY PaymentRecord
        CREATE FIELDS ( InvoiceUuid PaymentAmount PaymentMethod TransactionReference )
        WITH VALUE #( ( %cid = 'OVER' InvoiceUuid = gv_inv_uuid PaymentAmount = 15000 PaymentMethod = 'NEFT' TransactionReference = 'TXN-OVER' ) )
      FAILED DATA(ls_failed).
    COMMIT ENTITIES.
    cl_abap_unit_assert=>assert_not_initial( act = ls_failed msg = 'Payment exceeding outstanding balance must fail' ).
  ENDMETHOD.

ENDCLASS.
