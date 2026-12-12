CLASS zbp_i_p2p_vendor DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_p2p_vendor.
ENDCLASS.

CLASS zbp_i_p2p_vendor IMPLEMENTATION.
ENDCLASS.

CLASS lhc_vendor DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR Vendor RESULT result.

    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR Vendor RESULT result.

    METHODS setVendorId FOR DETERMINE ON SAVE
      IMPORTING keys FOR Vendor~setVendorId.

    METHODS validateVendorData FOR VALIDATE ON SAVE
      IMPORTING keys FOR Vendor~validateVendorData.
ENDCLASS.

CLASS lhc_vendor IMPLEMENTATION.

  METHOD get_global_authorizations.
    DATA(lv_can_write) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_purchase_manager ) ) ).

    IF requested_authorizations-%create = if_abap_behv=>mk-on.
      result-%create = COND #( WHEN lv_can_write = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%update = if_abap_behv=>mk-on.
      result-%update = COND #( WHEN lv_can_write = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
    IF requested_authorizations-%delete = if_abap_behv=>mk-on.
      DATA(lv_is_admin) = zcl_p2p_auth=>is_authorized( iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin ) ) ).
      result-%delete = COND #( WHEN lv_is_admin = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).
    ENDIF.
  ENDMETHOD.

  METHOD get_instance_authorizations.
    DATA(lv_can_write) = zcl_p2p_auth=>is_authorized(
      iv_required_roles = VALUE #( ( zcl_p2p_auth=>c_role_admin )
                                   ( zcl_p2p_auth=>c_role_purchase_manager ) ) ).
    LOOP AT keys INTO DATA(ls_key).
      APPEND VALUE #( %tky    = ls_key-%tky
                      %update = COND #( WHEN lv_can_write = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized )
                      %delete = COND #( WHEN lv_can_write = abap_true THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ) ) TO result.
    ENDLOOP.
  ENDMETHOD.

  METHOD setVendorId.
    READ ENTITIES OF zi_p2p_vendor IN LOCAL MODE
      ENTITY Vendor
        FIELDS ( VendorId VendorStatus CreatedDate )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_vendors).

    DELETE lt_vendors WHERE VendorId IS NOT INITIAL.
    CHECK lt_vendors IS NOT INITIAL.

    MODIFY ENTITIES OF zi_p2p_vendor IN LOCAL MODE
      ENTITY Vendor
        UPDATE FIELDS ( VendorId VendorStatus CreatedDate )
        WITH VALUE #( FOR ls_vendor IN lt_vendors (
          %tky         = ls_vendor-%tky
          VendorId     = zcl_p2p_util=>generate_doc_id( iv_prefix = 'VND' iv_table_name = 'ZP2P_VENDOR' )
          VendorStatus = COND #( WHEN ls_vendor-VendorStatus IS INITIAL THEN 'ACTIVE' ELSE ls_vendor-VendorStatus )
          CreatedDate  = COND #( WHEN ls_vendor-CreatedDate IS INITIAL THEN zcl_p2p_util=>get_today( ) ELSE ls_vendor-CreatedDate )
        ) ).
  ENDMETHOD.

  METHOD validateVendorData.
    READ ENTITIES OF zi_p2p_vendor IN LOCAL MODE
      ENTITY Vendor
        FIELDS ( VendorName Email GstNumber VendorStatus )
        WITH CORRESPONDING #( keys )
      RESULT DATA(lt_vendors).

    LOOP AT lt_vendors INTO DATA(ls_vendor).
      IF ls_vendor-VendorName IS INITIAL OR ls_vendor-Email IS INITIAL OR ls_vendor-GstNumber IS INITIAL.
        APPEND VALUE #( %tky = ls_vendor-%tky ) TO failed-vendor.
        APPEND VALUE #( %tky = ls_vendor-%tky
                        %msg = new_message_with_text( severity = if_abap_behv_message=>severity-error
                                                      text     = 'Vendor Name, Email, and GST Number are mandatory.' ) ) TO reported-vendor.
      ELSEIF NOT contains( val = ls_vendor-Email sub = '@' ).
        APPEND VALUE #( %tky = ls_vendor-%tky ) TO failed-vendor.
        APPEND VALUE #( %tky = ls_vendor-%tky
                        %msg = new_message_with_text( severity = if_abap_behv_message=>severity-error
                                                      text     = 'Invalid vendor email address format.' ) ) TO reported-vendor.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

ENDCLASS.
