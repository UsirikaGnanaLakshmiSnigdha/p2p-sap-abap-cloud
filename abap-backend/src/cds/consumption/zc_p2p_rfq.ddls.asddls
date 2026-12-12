@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P RFQ and Vendor Quotations - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_RFQ
  provider contract transactional_query
  as projection on ZI_P2P_RFQ
{
  key RfqUuid,
      RfqId,
      PrUuid,
      PrId,
      VendorUuid,
      VendorId,
      _Vendor.VendorName     as VendorName,
      MaterialUuid,
      MaterialId,
      _Material.MaterialName as MaterialName,
      Quantity,
      Uom,
      QuotedPrice,
      CurrencyCode,
      ValidityDate,
      DeliveryTime,
      QuotationStatus,
      Notes,
      CreatedDate,
      CreatedBy,
      CreatedAt,
      LastChangedBy,
      LastChangedAt,
      LocalLastChangedAt,

      _Requisition,
      _Vendor,
      _Material
}
