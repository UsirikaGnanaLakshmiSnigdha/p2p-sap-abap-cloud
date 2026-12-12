CLASS zcm_p2p_messages DEFINITION
  PUBLIC
  INHERITING FROM cx_static_check
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES if_t100_message.
    INTERFACES if_abap_behv_message.

    CONSTANTS:
      BEGIN OF unauthorized_action,
        msgid TYPE symsgid VALUE 'ZP2P_MSG',
        msgno TYPE symsgno VALUE '001',
        attr1 TYPE scx_attrname VALUE 'MV_ROLE',
        attr2 TYPE scx_attrname VALUE 'MV_ACTION',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF unauthorized_action,

      BEGIN OF invalid_quantity,
        msgid TYPE symsgid VALUE 'ZP2P_MSG',
        msgno TYPE symsgno VALUE '002',
        attr1 TYPE scx_attrname VALUE 'MV_ENTITY',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF invalid_quantity,

      BEGIN OF invalid_state_transition,
        msgid TYPE symsgid VALUE 'ZP2P_MSG',
        msgno TYPE symsgno VALUE '003',
        attr1 TYPE scx_attrname VALUE 'MV_CURRENT_STATUS',
        attr2 TYPE scx_attrname VALUE 'MV_ACTION',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF invalid_state_transition,

      BEGIN OF rejection_reason_required,
        msgid TYPE symsgid VALUE 'ZP2P_MSG',
        msgno TYPE symsgno VALUE '004',
        attr1 TYPE scx_attrname VALUE '',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF rejection_reason_required,

      BEGIN OF excess_goods_receipt,
        msgid TYPE symsgid VALUE 'ZP2P_MSG',
        msgno TYPE symsgno VALUE '005',
        attr1 TYPE scx_attrname VALUE 'MV_PO_ID',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF excess_goods_receipt,

      BEGIN OF duplicate_invoice,
        msgid TYPE symsgid VALUE 'ZP2P_MSG',
        msgno TYPE symsgno VALUE '006',
        attr1 TYPE scx_attrname VALUE 'MV_DOC_NO',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF duplicate_invoice,

      BEGIN OF overpayment_not_allowed,
        msgid TYPE symsgid VALUE 'ZP2P_MSG',
        msgno TYPE symsgno VALUE '007',
        attr1 TYPE scx_attrname VALUE 'MV_DOC_NO',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF overpayment_not_allowed,

      BEGIN OF negative_stock_forbidden,
        msgid TYPE symsgid VALUE 'ZP2P_MSG',
        msgno TYPE symsgno VALUE '008',
        attr1 TYPE scx_attrname VALUE 'MV_ENTITY',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF negative_stock_forbidden,

      BEGIN OF vendor_inactive,
        msgid TYPE symsgid VALUE 'ZP2P_MSG',
        msgno TYPE symsgno VALUE '009',
        attr1 TYPE scx_attrname VALUE 'MV_DOC_NO',
        attr2 TYPE scx_attrname VALUE '',
        attr3 TYPE scx_attrname VALUE '',
        attr4 TYPE scx_attrname VALUE '',
      END OF vendor_inactive.

    DATA: mv_role           TYPE string READ-ONLY,
          mv_action         TYPE string READ-ONLY,
          mv_entity         TYPE string READ-ONLY,
          mv_current_status TYPE string READ-ONLY,
          mv_po_id          TYPE string READ-ONLY,
          mv_doc_no         TYPE string READ-ONLY.

    METHODS constructor
      IMPORTING
        severity       TYPE if_abap_behv_message=>t_severity DEFAULT if_abap_behv_message=>severity-error
        textid         LIKE if_t100_message=>t100key OPTIONAL
        previous       TYPE REF TO cx_root OPTIONAL
        role           TYPE string OPTIONAL
        action         TYPE string OPTIONAL
        entity         TYPE string OPTIONAL
        current_status TYPE string OPTIONAL
        po_id          TYPE string OPTIONAL
        doc_no         TYPE string OPTIONAL.
ENDCLASS.

CLASS zcm_p2p_messages IMPLEMENTATION.
  METHOD constructor ##ADT_SUPPRESS_GENERATION.
    super->constructor( previous = previous ).
    if_t100_message~t100key = COND #( WHEN textid IS INITIAL
                                      THEN if_t100_message=>default_textid
                                      ELSE textid ).
    if_abap_behv_message~m_severity = severity.
    mv_role           = role.
    mv_action         = action.
    mv_entity         = entity.
    mv_current_status = current_status.
    mv_po_id          = po_id.
    mv_doc_no         = doc_no.
  ENDMETHOD.
ENDCLASS.
