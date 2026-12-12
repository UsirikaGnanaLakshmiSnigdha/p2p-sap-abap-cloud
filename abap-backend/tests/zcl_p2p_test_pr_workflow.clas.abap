"!@testing BDEF:ZI_P2P_PR
CLASS zcl_p2p_test_pr_workflow DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC
  FOR TESTING
  RISK LEVEL HARMLESS
  DURATION SHORT.

  PRIVATE SECTION.
    CLASS-DATA go_osql_env TYPE REF TO if_osql_test_environment.
    CLASS-DATA gv_mat_uuid TYPE sysuuid_x16.

    CLASS-METHODS class_setup.
    CLASS-METHODS class_teardown.
    METHODS setup.

    METHODS test_pr_submit_success     FOR TESTING.
    METHODS test_pr_invalid_quantity   FOR TESTING.
    METHODS test_pr_approve_and_reject FOR TESTING.
    METHODS test_pr_reject_no_reason   FOR TESTING.
ENDCLASS.

CLASS zcl_p2p_test_pr_workflow IMPLEMENTATION.

  METHOD class_setup.
    go_osql_env = cl_osql_test_environment=>create(
      i_dependency_list = VALUE #( ( 'ZP2P_PR' ) ( 'ZP2P_MATERIAL' ) ( 'ZP2P_USER_ROLE' ) ) ).
  ENDMETHOD.

  METHOD class_teardown.
    go_osql_env->destroy( ).
  ENDMETHOD.

  METHOD setup.
    go_osql_env->clear_doubles( ).
    gv_mat_uuid = cl_system_uuid=>create_uuid_x16_static( ).

    DATA(lt_mat) = VALUE TABLE OF zp2p_material(
      ( material_uuid = gv_mat_uuid material_id = 'MAT-2001' material_name = 'Test Laptop'
        uom = 'EA' unit_price = '50000.00' currency_code = 'INR' reorder_level = 5 current_stock = 10
        warehouse_id = 'WH-BLR-01' material_status = 'ACTIVE' ) ).
    go_osql_env->insert_test_data( lt_mat ).

    DATA(lt_user) = VALUE TABLE OF zp2p_user_role(
      ( user_uuid = cl_system_uuid=>create_uuid_x16_static( )
        user_id = 'USR-ADMIN01'
        sap_username = cl_abap_context_info=>get_user_technical_name( )
        full_name = 'Test Admin'
        email = 'test@p2p.in'
        department = 'IT'
        role_code = 'ADMIN'
        status = 'ACTIVE' ) ).
    go_osql_env->insert_test_data( lt_user ).
  ENDMETHOD.

  METHOD test_pr_submit_success.
    MODIFY ENTITIES OF zi_p2p_pr
      ENTITY PurchaseRequisition
        CREATE FIELDS ( MaterialUuid Quantity Department RequiredDate Justification )
        WITH VALUE #( ( %cid          = 'PR1'
                        MaterialUuid  = gv_mat_uuid
                        Quantity      = 4
                        Department    = 'Engineering'
                        RequiredDate  = '20261231'
                        Justification = 'Need laptops for interns' ) )
      MAPPED DATA(ls_mapped)
      FAILED DATA(ls_failed).

    cl_abap_unit_assert=>assert_initial( act = ls_failed msg = 'PR creation should succeed' ).

    DATA(lv_pr_uuid) = ls_mapped-purchaserequisition[ 1 ]-PrUuid.

    MODIFY ENTITIES OF zi_p2p_pr
      ENTITY PurchaseRequisition
        EXECUTE SubmitRequisition FROM VALUE #( ( PrUuid = lv_pr_uuid ) )
      RESULT DATA(lt_res)
      FAILED DATA(ls_sub_failed).

    cl_abap_unit_assert=>assert_initial( act = ls_sub_failed msg = 'PR submit should succeed' ).
    cl_abap_unit_assert=>assert_equals( exp = 'PENDING_APPROVAL'
                                         act = lt_res[ 1 ]-%param-ApprovalStatus ).
  ENDMETHOD.

  METHOD test_pr_invalid_quantity.
    MODIFY ENTITIES OF zi_p2p_pr
      ENTITY PurchaseRequisition
        CREATE FIELDS ( MaterialUuid Quantity Department RequiredDate Justification )
        WITH VALUE #( ( %cid          = 'PR_BAD'
                        MaterialUuid  = gv_mat_uuid
                        Quantity      = 0
                        Department    = 'Engineering'
                        RequiredDate  = '20261231'
                        Justification = 'Zero quantity test' ) )
      FAILED DATA(ls_failed).

    COMMIT ENTITIES.
    cl_abap_unit_assert=>assert_not_initial( act = ls_failed msg = 'Zero quantity PR must fail validation' ).
  ENDMETHOD.

  METHOD test_pr_approve_and_reject.
    MODIFY ENTITIES OF zi_p2p_pr
      ENTITY PurchaseRequisition
        CREATE FIELDS ( MaterialUuid Quantity Department RequiredDate Justification )
        WITH VALUE #( ( %cid          = 'PR2'
                        MaterialUuid  = gv_mat_uuid
                        Quantity      = 2
                        Department    = 'Operations'
                        RequiredDate  = '20261231'
                        Justification = 'Urgent replacement' ) )
      MAPPED DATA(ls_mapped).

    DATA(lv_pr_uuid) = ls_mapped-purchaserequisition[ 1 ]-PrUuid.

    MODIFY ENTITIES OF zi_p2p_pr
      ENTITY PurchaseRequisition
        EXECUTE SubmitRequisition FROM VALUE #( ( PrUuid = lv_pr_uuid ) )
        EXECUTE ApproveRequisition FROM VALUE #( ( PrUuid = lv_pr_uuid ) )
      RESULT DATA(lt_approved)
      FAILED DATA(ls_failed).

    cl_abap_unit_assert=>assert_initial( act = ls_failed ).
    cl_abap_unit_assert=>assert_equals( exp = 'APPROVED' act = lt_approved[ 1 ]-%param-ApprovalStatus ).
  ENDMETHOD.

  METHOD test_pr_reject_no_reason.
    MODIFY ENTITIES OF zi_p2p_pr
      ENTITY PurchaseRequisition
        CREATE FIELDS ( MaterialUuid Quantity Department RequiredDate Justification )
        WITH VALUE #( ( %cid          = 'PR3'
                        MaterialUuid  = gv_mat_uuid
                        Quantity      = 2
                        Department    = 'Operations'
                        RequiredDate  = '20261231'
                        Justification = 'Test reject' ) )
      MAPPED DATA(ls_mapped).

    DATA(lv_pr_uuid) = ls_mapped-purchaserequisition[ 1 ]-PrUuid.

    MODIFY ENTITIES OF zi_p2p_pr
      ENTITY PurchaseRequisition
        EXECUTE SubmitRequisition FROM VALUE #( ( PrUuid = lv_pr_uuid ) )
        EXECUTE RejectRequisition FROM VALUE #( ( PrUuid = lv_pr_uuid %param-rejection_reason = '' ) )
      FAILED DATA(ls_failed).

    cl_abap_unit_assert=>assert_not_initial( act = ls_failed msg = 'Rejection without reason must fail' ).
  ENDMETHOD.

ENDCLASS.
