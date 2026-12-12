CLASS zcl_p2p_data_generator DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES if_oo_adt_classrun.
ENDCLASS.

CLASS zcl_p2p_data_generator IMPLEMENTATION.

  METHOD if_oo_adt_classrun~main.
    DATA(lv_today) = cl_abap_context_info=>get_system_date( ).

    " Clear existing demo records before reseeding
    DELETE FROM zp2p_payment.
    DELETE FROM zp2p_invoice.
    DELETE FROM zp2p_stk_mov.
    DELETE FROM zp2p_inventory.
    DELETE FROM zp2p_gr.
    DELETE FROM zp2p_po.
    DELETE FROM zp2p_rfq.
    DELETE FROM zp2p_pr.
    DELETE FROM zp2p_material.
    DELETE FROM zp2p_vendor.
    DELETE FROM zp2p_warehouse.
    DELETE FROM zp2p_user_role.

    " 1. Seed Warehouses
    DATA lt_warehouses TYPE TABLE OF zp2p_warehouse.
    lt_warehouses = VALUE #(
      ( warehouse_uuid = cl_system_uuid=>create_uuid_x16_static( ) warehouse_id = 'WH-MUM-01' warehouse_name = 'Mumbai Central Logistics Hub' location = 'Navi Mumbai' manager_name = 'Vikram Patel' status = 'ACTIVE' )
      ( warehouse_uuid = cl_system_uuid=>create_uuid_x16_static( ) warehouse_id = 'WH-BLR-01' warehouse_name = 'Bengaluru Tech & Electronics Depot' location = 'Whitefield' manager_name = 'Karthik Rao' status = 'ACTIVE' )
      ( warehouse_uuid = cl_system_uuid=>create_uuid_x16_static( ) warehouse_id = 'WH-DEL-01' warehouse_name = 'Delhi NCR Distribution Center' location = 'Gurugram' manager_name = 'Neha Verma' status = 'ACTIVE' )
      ( warehouse_uuid = cl_system_uuid=>create_uuid_x16_static( ) warehouse_id = 'WH-CHE-01' warehouse_name = 'Chennai Industrial & Port Store' location = 'Sriperumbudur' manager_name = 'Suresh Babu' status = 'ACTIVE' )
    ).
    INSERT zp2p_warehouse FROM TABLE @lt_warehouses.

    " 2. Seed Users / Role Mapping
    DATA lt_users TYPE TABLE OF zp2p_user_role.
    lt_users = VALUE #(
      ( user_uuid = cl_system_uuid=>create_uuid_x16_static( ) user_id = 'USR-ADMIN01' sap_username = 'ADMIN'    full_name = 'Rajesh Sharma' email = 'rajesh.sharma@enterprise-p2p.in' department = 'IT & Governance'        role_code = 'ADMIN'             status = 'ACTIVE' )
      ( user_uuid = cl_system_uuid=>create_uuid_x16_static( ) user_id = 'USR-PMGR01'  sap_username = 'PMANAGER' full_name = 'Priya Nair'    email = 'priya.nair@enterprise-p2p.in'    department = 'Strategic Procurement'  role_code = 'PURCHASE_MANAGER'  status = 'ACTIVE' )
      ( user_uuid = cl_system_uuid=>create_uuid_x16_static( ) user_id = 'USR-IMGR01'  sap_username = 'IMANAGER' full_name = 'Vikram Patel'  email = 'vikram.patel@enterprise-p2p.in'  department = 'Warehouse & Logistics'  role_code = 'INVENTORY_MANAGER' status = 'ACTIVE' )
      ( user_uuid = cl_system_uuid=>create_uuid_x16_static( ) user_id = 'USR-AP01'    sap_username = 'APCLERK'  full_name = 'Ananya Iyer'   email = 'ananya.iyer@enterprise-p2p.in'   department = 'Accounts Payable'       role_code = 'ACCOUNTS_PAYABLE'  status = 'ACTIVE' )
      ( user_uuid = cl_system_uuid=>create_uuid_x16_static( ) user_id = 'USR-EMP01'   sap_username = 'EMPLOYEE' full_name = 'Arjun Mehta'   email = 'arjun.mehta@enterprise-p2p.in'   department = 'Engineering Operations' role_code = 'EMPLOYEE'          status = 'ACTIVE' )
    ).
    INSERT zp2p_user_role FROM TABLE @lt_users.

    " 3. Seed 10 Vendors
    DATA(lv_v1) = cl_system_uuid=>create_uuid_x16_static( ).
    DATA(lv_v2) = cl_system_uuid=>create_uuid_x16_static( ).
    DATA(lv_v3) = cl_system_uuid=>create_uuid_x16_static( ).
    DATA(lv_v4) = cl_system_uuid=>create_uuid_x16_static( ).
    DATA(lv_v5) = cl_system_uuid=>create_uuid_x16_static( ).
    DATA lt_vendors TYPE TABLE OF zp2p_vendor.
    lt_vendors = VALUE #(
      ( vendor_uuid = lv_v1 vendor_id = 'VND-1001' vendor_name = 'Bharat Precision Components Pvt Ltd' contact_person = 'Rohan Deshmukh' email = 'sales@bharatprecision.in' phone = '+91-22-40128900' city = 'Mumbai' gst_number = '27AAACB1234F1Z5' payment_terms = 'NET30' vendor_status = 'ACTIVE' created_date = lv_today )
      ( vendor_uuid = lv_v2 vendor_id = 'VND-1002' vendor_name = 'Apex Enterprise IT Solutions Ltd'    contact_person = 'Meera Krishnan' email = 'orders@apexenterprise.in' phone = '+91-80-41567822' city = 'Bengaluru' gst_number = '29AABCA5678G1Z2' payment_terms = 'NET45' vendor_status = 'ACTIVE' created_date = lv_today )
      ( vendor_uuid = lv_v3 vendor_id = 'VND-1003' vendor_name = 'Deccan Steel & Alloys Corp'          contact_person = 'Sanjay Reddy'   email = 'supply@deccansteel.com'   phone = '+91-40-23456711' city = 'Hyderabad' gst_number = '36AAACD9012H1Z8' payment_terms = 'NET30' vendor_status = 'ACTIVE' created_date = lv_today )
      ( vendor_uuid = lv_v4 vendor_id = 'VND-1004' vendor_name = 'Narmada Industrial Automation'       contact_person = 'Kiran Joshi'    email = 'kiran@narmadaauto.in'     phone = '+91-20-66789012' city = 'Pune' gst_number = '27AAACN3456K1Z1' payment_terms = 'NET30' vendor_status = 'ACTIVE' created_date = lv_today )
      ( vendor_uuid = lv_v5 vendor_id = 'VND-1005' vendor_name = 'Kaveri Packaging & Logistics'        contact_person = 'Lakshmi N.'     email = 'dispatch@kaveripack.in'   phone = '+91-44-28154300' city = 'Chennai' gst_number = '33AAACK7890L1Z4' payment_terms = 'NET15' vendor_status = 'ACTIVE' created_date = lv_today )
      ( vendor_uuid = cl_system_uuid=>create_uuid_x16_static( ) vendor_id = 'VND-1006' vendor_name = 'Vindhya Safety & PPE Systems' contact_person = 'Amitabh Tiwari' email = 'b2b@vindhyasafety.in' phone = '+91-124-4567123' city = 'Gurugram' gst_number = '06AAACV2345M1Z7' payment_terms = 'NET30' vendor_status = 'ACTIVE' created_date = lv_today )
      ( vendor_uuid = cl_system_uuid=>create_uuid_x16_static( ) vendor_id = 'VND-1007' vendor_name = 'Zenith Chemicals & Lubricants' contact_person = 'Farhan S.' email = 'accounts@zenithchem.in' phone = '+91-265-2348901' city = 'Vadodara' gst_number = '24AAACZ6789N1Z3' payment_terms = 'NET45' vendor_status = 'ACTIVE' created_date = lv_today )
      ( vendor_uuid = cl_system_uuid=>create_uuid_x16_static( ) vendor_id = 'VND-1008' vendor_name = 'Sahyadri Electricals & Switchgear' contact_person = 'Prakash Sawant' email = 'quotes@sahyadrielec.in' phone = '+91-22-28904567' city = 'Thane' gst_number = '27AAACS1122P1Z9' payment_terms = 'NET30' vendor_status = 'ACTIVE' created_date = lv_today )
      ( vendor_uuid = cl_system_uuid=>create_uuid_x16_static( ) vendor_id = 'VND-1009' vendor_name = 'Indus Cloud & Server Hardware' contact_person = 'Divya Kapoor' email = 'enterprise@indushardware.in' phone = '+91-11-49008765' city = 'New Delhi' gst_number = '07AAACI4455Q1Z6' payment_terms = 'NET60' vendor_status = 'ACTIVE' created_date = lv_today )
      ( vendor_uuid = cl_system_uuid=>create_uuid_x16_static( ) vendor_id = 'VND-1010' vendor_name = 'Omega Office Traders (On Hold)' contact_person = 'Vinod Bansal' email = 'orders@omegaoffice.in' phone = '+91-141-2378901' city = 'Jaipur' gst_number = '08AAACO9988R1Z0' payment_terms = 'IMMEDIATE' vendor_status = 'ON_HOLD' created_date = lv_today )
    ).
    INSERT zp2p_vendor FROM TABLE @lt_vendors.

    " 4. Seed Materials & Inventory
    DATA(lv_m1) = cl_system_uuid=>create_uuid_x16_static( ).
    DATA(lv_m2) = cl_system_uuid=>create_uuid_x16_static( ).
    DATA(lv_m3) = cl_system_uuid=>create_uuid_x16_static( ).
    DATA lt_materials TYPE TABLE OF zp2p_material.
    lt_materials = VALUE #(
      ( material_uuid = lv_m1 material_id = 'MAT-2001' material_name = 'Enterprise Workstation Laptop' material_category = 'IT Hardware' uom = 'EA' unit_price = '78000.00' currency_code = 'INR' reorder_level = 10 current_stock = 24 warehouse_id = 'WH-BLR-01' material_status = 'ACTIVE' )
      ( material_uuid = lv_m2 material_id = 'MAT-2002' material_name = '27-inch 4K USB-C IPS Monitor' material_category = 'IT Hardware' uom = 'EA' unit_price = '32500.00' currency_code = 'INR' reorder_level = 12 current_stock = 8  warehouse_id = 'WH-BLR-01' material_status = 'ACTIVE' )
      ( material_uuid = lv_m3 material_id = 'MAT-2005' material_name = 'Cold Rolled Steel Sheet 2mm' material_category = 'Raw Materials' uom = 'KG' unit_price = '240.00' currency_code = 'INR' reorder_level = 500 current_stock = 1450 warehouse_id = 'WH-MUM-01' material_status = 'ACTIVE' )
    ).
    INSERT zp2p_material FROM TABLE @lt_materials.

    DATA lt_inventory TYPE TABLE OF zp2p_inventory.
    lt_inventory = VALUE #(
      ( inventory_uuid = cl_system_uuid=>create_uuid_x16_static( ) inventory_id = 'INV-001' material_uuid = lv_m1 material_id = 'MAT-2001' warehouse_id = 'WH-BLR-01' available_quantity = 24   reserved_quantity = 0 reorder_level = 10  uom = 'EA' last_updated_date = lv_today )
      ( inventory_uuid = cl_system_uuid=>create_uuid_x16_static( ) inventory_id = 'INV-002' material_uuid = lv_m2 material_id = 'MAT-2002' warehouse_id = 'WH-BLR-01' available_quantity = 8    reserved_quantity = 0 reorder_level = 12  uom = 'EA' last_updated_date = lv_today )
      ( inventory_uuid = cl_system_uuid=>create_uuid_x16_static( ) inventory_id = 'INV-003' material_uuid = lv_m3 material_id = 'MAT-2005' warehouse_id = 'WH-MUM-01' available_quantity = 1450 reserved_quantity = 0 reorder_level = 500 uom = 'KG' last_updated_date = lv_today )
    ).
    INSERT zp2p_inventory FROM TABLE @lt_inventory.

    out->write( 'P2P ABAP Cloud sample master data generated successfully.' ).
  ENDMETHOD.

ENDCLASS.
