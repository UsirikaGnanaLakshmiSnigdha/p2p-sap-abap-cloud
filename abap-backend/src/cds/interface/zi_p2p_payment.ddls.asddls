@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Payment Record - Interface Root View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_PAYMENT
  as select from zp2p_payment
  association [1..1] to ZI_P2P_INVOICE as _Invoice on $projection.InvoiceUuid = _Invoice.InvoiceUuid
  association [1..1] to ZI_P2P_VENDOR  as _Vendor  on $projection.VendorUuid = _Vendor.VendorUuid
{
  key payment_uuid          as PaymentUuid,
      payment_id            as PaymentId,
      invoice_uuid          as InvoiceUuid,
      invoice_id            as InvoiceId,
      vendor_uuid           as VendorUuid,
      vendor_id             as VendorId,
      payment_date          as PaymentDate,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      payment_amount        as PaymentAmount,
      currency_code         as CurrencyCode,
      payment_method        as PaymentMethod,
      payment_status        as PaymentStatus,
      transaction_reference as TransactionReference,
      processed_by          as ProcessedBy,
      remarks               as Remarks,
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

      _Invoice,
      _Vendor
}
