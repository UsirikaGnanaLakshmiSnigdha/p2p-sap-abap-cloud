@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P RFQ and Vendor Quotations - Interface Root View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_RFQ
  as select from zp2p_rfq
  association [0..1] to ZI_P2P_PR       as _Requisition on $projection.PrUuid = _Requisition.PrUuid
  association [1..1] to ZI_P2P_VENDOR   as _Vendor      on $projection.VendorUuid = _Vendor.VendorUuid
  association [1..1] to ZI_P2P_MATERIAL as _Material    on $projection.MaterialUuid = _Material.MaterialUuid
{
  key rfq_uuid              as RfqUuid,
      rfq_id                as RfqId,
      pr_uuid               as PrUuid,
      pr_id                 as PrId,
      vendor_uuid           as VendorUuid,
      vendor_id             as VendorId,
      material_uuid         as MaterialUuid,
      material_id           as MaterialId,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      quantity              as Quantity,
      uom                   as Uom,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      quoted_price          as QuotedPrice,
      currency_code         as CurrencyCode,
      validity_date         as ValidityDate,
      delivery_time         as DeliveryTime,
      quotation_status      as QuotationStatus,
      notes                 as Notes,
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
      local_last_changed_at as LocalLastChangedAt,

      _Requisition,
      _Vendor,
      _Material
}
