@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Supplier Invoice - Interface Root View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_INVOICE
  as select from zp2p_invoice
  association [1..1] to ZI_P2P_VENDOR  as _Vendor        on $projection.VendorUuid = _Vendor.VendorUuid
  association [1..1] to ZI_P2P_PO      as _PurchaseOrder on $projection.PoUuid = _PurchaseOrder.PoUuid
  association [0..1] to ZI_P2P_GR      as _GoodsReceipt  on $projection.GrUuid = _GoodsReceipt.GrUuid
  association [0..*] to ZI_P2P_PAYMENT as _Payment       on $projection.InvoiceUuid = _Payment.InvoiceUuid
{
  key invoice_uuid          as InvoiceUuid,
      invoice_id            as InvoiceId,
      vendor_invoice_no     as VendorInvoiceNo,
      vendor_uuid           as VendorUuid,
      vendor_id             as VendorId,
      po_uuid               as PoUuid,
      po_id                 as PoId,
      gr_uuid               as GrUuid,
      gr_id                 as GrId,
      invoice_date          as InvoiceDate,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      invoiced_quantity     as InvoicedQuantity,
      uom                   as Uom,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      invoice_amount        as InvoiceAmount,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      tax_amount            as TaxAmount,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      total_amount          as TotalAmount,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      paid_amount           as PaidAmount,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      total_amount - paid_amount as OutstandingAmount,
      currency_code         as CurrencyCode,
      verification_status   as VerificationStatus,
      mismatch_reason       as MismatchReason,
      verified_by           as VerifiedBy,
      verified_at           as VerifiedAt,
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

      _Vendor,
      _PurchaseOrder,
      _GoodsReceipt,
      _Payment
}
