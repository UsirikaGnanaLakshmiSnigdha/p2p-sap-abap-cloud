@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Payment Record - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_PAYMENT
  provider contract transactional_query
  as projection on ZI_P2P_PAYMENT
{
  key PaymentUuid,
      PaymentId,
      InvoiceUuid,
      InvoiceId,
      VendorUuid,
      VendorId,
      _Vendor.VendorName as VendorName,
      PaymentDate,
      PaymentAmount,
      CurrencyCode,
      PaymentMethod,
      PaymentStatus,
      TransactionReference,
      ProcessedBy,
      Remarks,
      CreatedBy,
      CreatedAt,
      LastChangedBy,
      LastChangedAt,
      LocalLastChangedAt,

      _Invoice,
      _Vendor
}
