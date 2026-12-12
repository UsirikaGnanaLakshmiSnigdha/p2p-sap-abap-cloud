CLASS zbp_i_p2p_inventory DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_p2p_inventory.
ENDCLASS.

CLASS zbp_i_p2p_inventory IMPLEMENTATION.
ENDCLASS.

CLASS lhc_inventory DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR Inventory RESULT result.

    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR Inventory RESULT result.

    METHODS validateNonNegativeStock FOR VALIDATE ON SAVE
      IMPORTING keys FOR Inventory~validateNonNegativeStock.
ENDCLASS.

CLASS lhc_inventory IMPLEMENTATION.

  METHOD get_global_authorizations.
    DATA(lv_can_inv) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_inventory_manager ) ) ).
    IF requested_authorizations-%create = if_abap_behv=>mk-on.
      result-%create = COND #( WHEN lv_can_inv = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%update = if_abap_behv=>mk-on.
      result-%update = COND #( WHEN lv_can_inv = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
  ENDMETHOD.

  METHOD get_instance_authorizations.
    DATA(lv_can_inv) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_inventory_manager ) ) ).
    LOOP AT keys INTO DATA(ls_key).
      APPEND VALUE #(
        %tky    = ls_key-%tky
        %update = COND #( WHEN lv_can_inv = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
      ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD validateNonNegativeStock.
    READ ENTITIES OF zi_p2p_inventory IN LOCAL MODE
      ENTITY Inventory
        FIELDS ( AvailableQuantity ReservedQuantity ReorderLevel MaterialId )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_inv).

    LOOP AT lt_inv INTO DATA(ls_inv).
      IF ls_inv-AvailableQuantity < 0 OR ls_inv-ReservedQuantity < 0 OR ls_inv-ReorderLevel < 0.
        APPEND VALUE #( %tky = ls_inv-%tky ) TO failed-inventory.
        APPEND VALUE #( %tky = ls_inv-%tky
                        %msg = NEW zcm_p2p_messages( textid = zcm_p2p_messages=>negative_stock_forbidden
                                                     entity = CONV string( ls_inv-MaterialId ) ) ) TO reported-inventory.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

ENDCLASS.
