@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Vendor Master - Interface Root View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_VENDOR
  as select from zp2p_vendor
{
  key vendor_uuid           as VendorUuid,
      vendor_id             as VendorId,
      vendor_name           as VendorName,
      contact_person        as ContactPerson,
      email                 as Email,
      phone                 as Phone,
      address               as Address,
      city                  as City,
      gst_number            as GstNumber,
      payment_terms         as PaymentTerms,
      vendor_status         as VendorStatus,
      created_date          as CreatedDate,
      @Semantics.user.createdBy: true
      created_by            as CreatedBy,
      @Semantics.systemDateTime.createdAt: true
      created_at            as CreatedAt,
      @Semantics.user.lastChangedBy: true
      last_changed_by       as LastChangedBy,
      @Semantics.systemDateTime.lastChangedAt: true
      last_changed_at       as LastChangedAt,
      @Semantics.systemDateTime.localInstanceLastChangedAt: true
      local_last_changed_at as LocalLastChangedAt
}
