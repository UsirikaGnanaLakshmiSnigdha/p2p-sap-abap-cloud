CLASS zbp_i_p2p_material DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_p2p_material.
ENDCLASS.

CLASS zbp_i_p2p_material IMPLEMENTATION.
ENDCLASS.

CLASS lhc_material DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR Material RESULT result.

    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR Material RESULT result.

    METHODS setMaterialDefaults FOR DETERMINE ON SAVE
      IMPORTING keys FOR Material~setMaterialDefaults.

    METHODS validateMaterial FOR VALIDATE ON SAVE
      IMPORTING keys FOR Material~validateMaterial.
ENDCLASS.

CLASS lhc_material IMPLEMENTATION.

  METHOD get_global_authorizations.
    DATA(lv_allowed) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_inventory_manager )
                                   ( zcl_p2p_auth=>c_role_purchase_manager ) ) ).

    IF requested_authorizations-%create = if_abap_behv=>mk-on.
      result-%create = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%update = if_abap_behv=>mk-on.
      result-%update = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%delete = if_abap_behv=>mk-on.
      DATA(lv_admin) = zcl_p2p_auth=>is_authorized( iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin ) ) ).
      result-%delete = COND #( WHEN lv_admin = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
  ENDMETHOD.

  METHOD get_instance_authorizations.
    DATA(lv_allowed) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_inventory_manager ) ) ).
    LOOP AT keys INTO DATA(ls_key).
      APPEND VALUE #( %tky    = ls_key-%tky
                      %update = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
                      %delete = COND #( WHEN lv_allowed = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ) ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD setMaterialDefaults.
    READ ENTITIES OF zi_p2p_material IN LOCAL MODE
      ENTITY Material
        FIELDS ( MaterialId MaterialStatus CurrencyCode )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_materials).

    DELETE lt_materials WHERE MaterialId IS NOT INITIAL.
    CHECK lt_materials IS NOT INITIAL.

    MODIFY ENTITIES OF zi_p2p_material IN LOCAL MODE
      ENTITY Material
        UPDATE FIELDS ( MaterialId MaterialStatus CurrencyCode )
        WITH VALUE #( FOR ls_mat IN lt_materials (
          %tky           = ls_mat-%tky
          MaterialId     = zcl_p2p_util=>generate_doc_id( iv_prefix = 'MAT' iv_table_name = 'ZP2P_MATERIAL' )
          MaterialStatus = COND #( WHEN ls_mat-MaterialStatus IS INITIAL THEN 'ACTIVE' ELSE ls_mat-MaterialStatus )
          CurrencyCode   = COND #( WHEN ls_mat-CurrencyCode IS INITIAL THEN 'INR' ELSE ls_mat-CurrencyCode )
        ) ).
  ENDMETHOD.

  METHOD validateMaterial.
    READ ENTITIES OF zi_p2p_material IN LOCAL MODE
      ENTITY Material
        FIELDS ( UnitPrice ReorderLevel CurrentStock WarehouseId )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_materials).

    LOOP AT lt_materials INTO DATA(ls_mat).
      IF ls_mat-UnitPrice < 0 OR ls_mat-ReorderLevel < 0 OR ls_mat-CurrentStock < 0.
        APPEND VALUE #( %tky = ls_mat-%tky ) TO failed-material.
        APPEND VALUE #( %tky = ls_mat-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>negative_stock_forbidden
                                                     entity = 'Material' ) ) TO reported-material.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

ENDCLASS.
