@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Supplier Invoice - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_INVOICE
  provider contract transactional_query
  as projection on ZI_P2P_INVOICE
{
  key InvoiceUuid,
      InvoiceId,
      VendorInvoiceNo,
      VendorUuid,
      VendorId,
      _Vendor.VendorName as VendorName,
      PoUuid,
      PoId,
      GrUuid,
      GrId,
      InvoiceDate,
      InvoicedQuantity,
      Uom,
      InvoiceAmount,
      TaxAmount,
      TotalAmount,
      PaidAmount,
      OutstandingAmount,
      CurrencyCode,
      VerificationStatus,
      MismatchReason,
      VerifiedBy,
      VerifiedAt,
      CreatedBy,
      CreatedAt,
      LastChangedBy,
      LastChangedAt,
      LocalLastChangedAt,

      _Vendor,
      _PurchaseOrder,
      _GoodsReceipt,
      _Payment
}
