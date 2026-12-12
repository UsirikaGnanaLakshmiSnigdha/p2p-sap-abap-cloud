"!@testing BDEF:ZI_P2P_GR
CLASS zcl_p2p_test_po_gr_inv DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC
  FOR TESTING
  RISK LEVEL HARMLESS
  DURATION SHORT.

  PRIVATE SECTION.
    CLASS-DATA go_osql_env TYPE REF TO if_osql_test_environment.
    CLASS-DATA gv_vnd_uuid TYPE sysuuid_x16.
    CLASS-DATA gv_mat_uuid TYPE sysuuid_x16.
    CLASS-DATA gv_po_uuid  TYPE sysuuid_x16.

    CLASS-METHODS class_setup.
    CLASS-METHODS class_teardown.
    METHODS setup.

    METHODS test_po_amount_calculation FOR TESTING.
    METHODS test_gr_updates_stock      FOR TESTING.
    METHODS test_excess_gr_rejected    FOR TESTING.
    METHODS test_rejected_qty_no_stock FOR TESTING.
ENDCLASS.

CLASS zcl_p2p_test_po_gr_inv IMPLEMENTATION.

  METHOD class_setup.
    go_osql_env = cl_osql_test_environment=>create(
      i_dependency_list = VALUE #( ( 'ZP2P_VENDOR' ) ( 'ZP2P_MATERIAL' ) ( 'ZP2P_PO' )
                                   ( 'ZP2P_GR' ) ( 'ZP2P_INVENTORY' ) ( 'ZP2P_STK_MOV' ) ( 'ZP2P_USER_ROLE' ) ) ).
  ENDMETHOD.

  METHOD class_teardown.
    go_osql_env->destroy( ).
  ENDMETHOD.

  METHOD setup.
    go_osql_env->clear_doubles( ).
    gv_vnd_uuid = cl_system_uuid=>create_uuid_x16_static( ).
    gv_mat_uuid = cl_system_uuid=>create_uuid_x16_static( ).
    gv_po_uuid  = cl_system_uuid=>create_uuid_x16_static( ).

    go_osql_env->insert_test_data( VALUE TABLE OF zp2p_vendor(
      ( vendor_uuid = gv_vnd_uuid vendor_id = 'VND-1001' vendor_name = 'Test Vendor'
        email = 'v@test.in' gst_number = '27AAACB1234F1Z5' payment_terms = 'NET30' vendor_status = 'ACTIVE' ) ) ).

    go_osql_env->insert_test_data( VALUE TABLE OF zp2p_material(
      ( material_uuid = gv_mat_uuid material_id = 'MAT-2002' material_name = '4K Monitor'
        uom = 'EA' unit_price = '30000.00' currency_code = 'INR' reorder_level = 10 current_stock = 5
        warehouse_id = 'WH-BLR-01' material_status = 'ACTIVE' ) ) ).

    go_osql_env->insert_test_data( VALUE TABLE OF zp2p_inventory(
      ( inventory_uuid = cl_system_uuid=>create_uuid_x16_static( ) inventory_id = 'INV-001'
        material_uuid = gv_mat_uuid material_id = 'MAT-2002' warehouse_id = 'WH-BLR-01'
        available_quantity = 5 reserved_quantity = 0 reorder_level = 10 uom = 'EA' last_updated_date = '20261201' ) ) ).

    go_osql_env->insert_test_data( VALUE TABLE OF zp2p_po(
      ( po_uuid = gv_po_uuid po_id = 'PO-TEST-001' vendor_uuid = gv_vnd_uuid vendor_id = 'VND-1001'
        order_date = '20261201' expected_delivery_date = '20261220'
        material_uuid = gv_mat_uuid material_id = 'MAT-2002'
        quantity = 10 received_quantity = 0 uom = 'EA' unit_price = '30000.00'
        total_amount = '300000.00' tax_rate = 18 tax_amount = '54000.00' grand_total = '354000.00'
        currency_code = 'INR' po_status = 'APPROVED' ) ) ).
  ENDMETHOD.

  METHOD test_po_amount_calculation.
    DATA: lv_total TYPE p LENGTH 8 DECIMALS 2,
          lv_tax   TYPE p LENGTH 8 DECIMALS 2,
          lv_grand TYPE p LENGTH 8 DECIMALS 2.

    zcl_p2p_util=>calculate_po_amounts(
      EXPORTING iv_quantity = 10 iv_unit_price = 1000 iv_tax_rate = 18
      IMPORTING ev_total_amount = lv_total ev_tax_amount = lv_tax ev_grand_total = lv_grand ).

    cl_abap_unit_assert=>assert_equals( exp = '10000.00' act = lv_total ).
    cl_abap_unit_assert=>assert_equals( exp = '1800.00'  act = lv_tax ).
    cl_abap_unit_assert=>assert_equals( exp = '11800.00' act = lv_grand ).
  ENDMETHOD.

  METHOD test_gr_updates_stock.
    MODIFY ENTITIES OF zi_p2p_gr
      ENTITY GoodsReceipt
        CREATE FIELDS ( PoUuid ReceivedQuantity RejectedQuantity WarehouseId Remarks )
        WITH VALUE #( ( %cid = 'GR1' PoUuid = gv_po_uuid ReceivedQuantity = 6 RejectedQuantity = 0 WarehouseId = 'WH-BLR-01' Remarks = 'Good' ) )
      FAILED DATA(ls_failed).

    COMMIT ENTITIES.
    cl_abap_unit_assert=>assert_initial( act = ls_failed ).

    SELECT SINGLE available_quantity FROM zp2p_inventory WHERE material_uuid = @gv_mat_uuid INTO @DATA(lv_avail).
    cl_abap_unit_assert=>assert_equals( exp = 11 act = lv_avail msg = 'Inventory must increase by 6 accepted units (5 + 6 = 11)' ).
  ENDMETHOD.

  METHOD test_excess_gr_rejected.
    MODIFY ENTITIES OF zi_p2p_gr
      ENTITY GoodsReceipt
        CREATE FIELDS ( PoUuid ReceivedQuantity RejectedQuantity WarehouseId Remarks )
        WITH VALUE #( ( %cid = 'GR_EXCESS' PoUuid = gv_po_uuid ReceivedQuantity = 15 RejectedQuantity = 0 WarehouseId = 'WH-BLR-01' Remarks = 'Over delivery' ) )
      FAILED DATA(ls_failed).

    COMMIT ENTITIES.
    cl_abap_unit_assert=>assert_not_initial( act = ls_failed msg = 'Receiving beyond PO outstanding quantity (15 > 10) must fail' ).
  ENDMETHOD.

  METHOD test_rejected_qty_no_stock.
    MODIFY ENTITIES OF zi_p2p_gr
      ENTITY GoodsReceipt
        CREATE FIELDS ( PoUuid ReceivedQuantity RejectedQuantity WarehouseId Remarks )
        WITH VALUE #( ( %cid = 'GR_PART' PoUuid = gv_po_uuid ReceivedQuantity = 5 RejectedQuantity = 2 WarehouseId = 'WH-BLR-01' Remarks = '2 damaged' ) )
      FAILED DATA(ls_failed).

    COMMIT ENTITIES.
    cl_abap_unit_assert=>assert_initial( act = ls_failed ).

    SELECT SINGLE available_quantity FROM zp2p_inventory WHERE material_uuid = @gv_mat_uuid INTO @DATA(lv_avail).
    cl_abap_unit_assert=>assert_equals( exp = 8 act = lv_avail msg = 'Only 3 accepted units should enter stock (5 + 3 = 8)' ).
  ENDMETHOD.

ENDCLASS.
