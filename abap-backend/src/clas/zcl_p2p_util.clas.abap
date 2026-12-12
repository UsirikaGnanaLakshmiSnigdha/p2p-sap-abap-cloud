CLASS zcl_p2p_util DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES:
      BEGIN OF ty_three_way_match_result,
        is_matched      TYPE abap_bool,
        status          TYPE string,
        mismatch_reason TYPE string,
      END OF ty_three_way_match_result.

    CLASS-METHODS generate_doc_id
      IMPORTING
        iv_prefix     TYPE string
        iv_table_name TYPE string
      RETURNING VALUE(rv_doc_id) TYPE string.

    CLASS-METHODS calculate_po_amounts
      IMPORTING
        iv_quantity     TYPE decfloat34
        iv_unit_price   TYPE decfloat34
        iv_tax_rate     TYPE decfloat34
      EXPORTING
        ev_total_amount TYPE p
        ev_tax_amount   TYPE p
        ev_grand_total  TYPE p.

    CLASS-METHODS evaluate_three_way_match
      IMPORTING
        iv_po_qty          TYPE decfloat34
        iv_po_unit_price   TYPE decfloat34
        iv_gr_accepted_qty TYPE decfloat34
        iv_invoiced_qty    TYPE decfloat34
        iv_invoice_amount  TYPE decfloat34
      RETURNING VALUE(rs_result) TYPE ty_three_way_match_result.

    CLASS-METHODS get_today
      RETURNING VALUE(rv_date) TYPE d.
ENDCLASS.

CLASS zcl_p2p_util IMPLEMENTATION.

  METHOD generate_doc_id.
    DATA(lv_year) = get_today( )(4).
    DATA(lv_uuid) = cl_system_uuid=>create_uuid_c22_static( ).
    DATA(lv_short) = lv_uuid+0(6).
    rv_doc_id = |{ iv_prefix }-{ lv_year }-{ lv_short }|.
  ENDMETHOD.

  METHOD calculate_po_amounts.
    DATA(lv_net) = iv_quantity * iv_unit_price.
    DATA(lv_tax) = lv_net * ( iv_tax_rate / 100 ).
    ev_total_amount = round( val = lv_net dec = 2 ).
    ev_tax_amount   = round( val = lv_tax dec = 2 ).
    ev_grand_total  = ev_total_amount + ev_tax_amount.
  ENDMETHOD.

  METHOD evaluate_three_way_match.
    DATA(lv_expected_amt) = round( val = iv_invoiced_qty * iv_po_unit_price dec = 2 ).
    DATA(lv_amt_diff)     = abs( iv_invoice_amount - lv_expected_amt ).

    IF iv_gr_accepted_qty <= 0.
      rs_result-is_matched      = abap_false.
      rs_result-status          = 'MISMATCH_REVIEW'.
      rs_result-mismatch_reason = '3-Way Match Failed: No accepted Goods Receipt quantity found for PO'.
      RETURN.
    ENDIF.

    IF iv_invoiced_qty > iv_po_qty.
      rs_result-is_matched      = abap_false.
      rs_result-status          = 'MISMATCH_REVIEW'.
      rs_result-mismatch_reason = |3-Way Match Discrepancy: Invoiced qty ({ iv_invoiced_qty }) exceeds PO qty ({ iv_po_qty })|.
      RETURN.
    ENDIF.

    IF iv_invoiced_qty > iv_gr_accepted_qty.
      rs_result-is_matched      = abap_false.
      rs_result-status          = 'MISMATCH_REVIEW'.
      rs_result-mismatch_reason = |3-Way Match Discrepancy: Invoiced qty ({ iv_invoiced_qty }) exceeds accepted GR qty ({ iv_gr_accepted_qty })|.
      RETURN.
    ENDIF.

    IF lv_amt_diff > '0.05'.
      rs_result-is_matched      = abap_false.
      rs_result-status          = 'MISMATCH_REVIEW'.
      rs_result-mismatch_reason = |3-Way Match Discrepancy: Invoice net amount ({ iv_invoice_amount }) differs from PO expected ({ lv_expected_amt })|.
      RETURN.
    ENDIF.

    rs_result-is_matched      = abap_true.
    rs_result-status          = 'VERIFIED'.
    rs_result-mismatch_reason = ''.
  ENDMETHOD.

  METHOD get_today.
    rv_date = cl_abap_context_info=>get_system_date( ).
  ENDMETHOD.

ENDCLASS.
