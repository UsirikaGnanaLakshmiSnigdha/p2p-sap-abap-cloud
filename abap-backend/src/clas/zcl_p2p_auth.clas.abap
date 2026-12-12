CLASS zcl_p2p_auth DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    CONSTANTS:
      c_role_admin             TYPE string VALUE 'ADMIN',
      c_role_purchase_manager  TYPE string VALUE 'PURCHASE_MANAGER',
      c_role_inventory_manager TYPE string VALUE 'INVENTORY_MANAGER',
      c_role_accounts_payable  TYPE string VALUE 'ACCOUNTS_PAYABLE',
      c_role_employee          TYPE string VALUE 'EMPLOYEE'.

    CLASS-METHODS get_current_user_role
      RETURNING VALUE(rv_role) TYPE string.

    CLASS-METHODS is_authorized
      IMPORTING
        iv_required_roles TYPE string_table
        iv_activity       TYPE c DEFAULT '02'
      RETURNING VALUE(rv_allowed) TYPE abap_bool.

    CLASS-METHODS check_role_or_raise
      IMPORTING
        iv_required_roles TYPE string_table
        iv_activity       TYPE c DEFAULT '02'
      RAISING
        zcm_p2p_messages.
ENDCLASS.

CLASS zcl_p2p_auth IMPLEMENTATION.

  METHOD get_current_user_role.
    DATA(lv_user) = cl_abap_context_info=>get_user_technical_name( ).

    SELECT SINGLE role_code
      FROM zp2p_user_role
      WHERE sap_username = @lv_user
        AND status       = 'ACTIVE'
      INTO @rv_role.

    IF sy-subrc <> 0.
      " Fallback to PFCG authorization object check for SAP BTP IAM roles
      AUTHORITY-CHECK OBJECT 'ZP2P_AUTH'
        ID 'ZP2P_ROLE' FIELD 'ADMIN'
        ID 'ACTVT'     FIELD '02'.
      IF sy-subrc = 0.
        rv_role = c_role_admin.
      ENDIF.
    ENDIF.
  ENDMETHOD.

  METHOD is_authorized.
    rv_allowed = abap_false.
    DATA(lv_user_role) = get_current_user_role( ).

    " 1. Check SAP Authorization Object (IAM / PFCG)
    LOOP AT iv_required_roles INTO DATA(lv_req_role).
      AUTHORITY-CHECK OBJECT 'ZP2P_AUTH'
        ID 'ZP2P_ROLE' FIELD lv_req_role
        ID 'ACTVT'     FIELD iv_activity.
      IF sy-subrc = 0.
        rv_allowed = abap_true.
        RETURN.
      ENDIF.

      " 2. Also match application-level role mapping table when IAM matches
      IF lv_user_role = c_role_admin OR lv_user_role = lv_req_role.
        rv_allowed = abap_true.
        RETURN.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD check_role_or_raise.
    IF is_authorized( iv_required_roles = iv_required_roles iv_activity = iv_activity ) = abap_false.
      RAISE EXCEPTION TYPE zcm_p2p_messages
        EXPORTING
          textid = zcm_p2p_messages=>unauthorized_action
          role   = get_current_user_role( )
          action = CONV string( iv_activity ).
    ENDIF.
  ENDMETHOD.

ENDCLASS.
