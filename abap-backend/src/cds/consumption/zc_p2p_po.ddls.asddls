@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Purchase Order - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_PO
  provider contract transactional_query
  as projection on ZI_P2P_PO
{
  key PoUuid,
      PoId,
      PrUuid,
      PrId,
      RfqUuid,
      RfqId,
      VendorUuid,
      VendorId,
      _Vendor.VendorName     as VendorName,
      OrderDate,
      ExpectedDeliveryDate,
      MaterialUuid,
      MaterialId,
      _Material.MaterialName as MaterialName,
      Quantity,
      ReceivedQuantity,
      OutstandingQuantity,
      Uom,
      UnitPrice,
      TotalAmount,
      TaxRate,
      TaxAmount,
      GrandTotal,
      CurrencyCode,
      PoStatus,
      RejectionReason,
      ApprovedBy,
      ApprovedAt,
      CreatedBy,
      CreatedAt,
      LastChangedBy,
      LastChangedAt,
      LocalLastChangedAt,

      _Requisition,
      _Rfq,
      _Vendor,
      _Material,
      _GoodsReceipt,
      _Invoice
}
