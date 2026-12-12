@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Procurement Analytics - Consumption View'
@Metadata.allowExtensions: true
define view entity ZC_P2P_PROC_ANALYTICS
  as projection on ZI_P2P_PROC_ANALYTICS
{
  key PoUuid,
      PoId,
      VendorId,
      VendorName,
      VendorCity,
      MaterialId,
      MaterialName,
      MaterialCategory,
      OrderDate,
      OrderYearMonth,
      Quantity,
      ReceivedQuantity,
      Uom,
      NetAmount,
      TaxAmount,
      GrandTotal,
      CurrencyCode,
      PoStatus
}
