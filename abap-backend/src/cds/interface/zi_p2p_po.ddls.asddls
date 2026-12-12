@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Purchase Order - Interface Root View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_PO
  as select from zp2p_po
  association [0..1] to ZI_P2P_PR       as _Requisition  on $projection.PrUuid = _Requisition.PrUuid
  association [0..1] to ZI_P2P_RFQ      as _Rfq          on $projection.RfqUuid = _Rfq.RfqUuid
  association [1..1] to ZI_P2P_VENDOR   as _Vendor       on $projection.VendorUuid = _Vendor.VendorUuid
  association [1..1] to ZI_P2P_MATERIAL as _Material     on $projection.MaterialUuid = _Material.MaterialUuid
  association [0..*] to ZI_P2P_GR       as _GoodsReceipt on $projection.PoUuid = _GoodsReceipt.PoUuid
  association [0..*] to ZI_P2P_INVOICE  as _Invoice      on $projection.PoUuid = _Invoice.PoUuid
{
  key po_uuid                as PoUuid,
      po_id                  as PoId,
      pr_uuid                as PrUuid,
      pr_id                  as PrId,
      rfq_uuid               as RfqUuid,
      rfq_id                 as RfqId,
      vendor_uuid            as VendorUuid,
      vendor_id              as VendorId,
      order_date             as OrderDate,
      expected_delivery_date as ExpectedDeliveryDate,
      material_uuid          as MaterialUuid,
      material_id            as MaterialId,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      quantity               as Quantity,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      received_quantity      as ReceivedQuantity,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      quantity - received_quantity as OutstandingQuantity,
      uom                    as Uom,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      unit_price             as UnitPrice,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      total_amount           as TotalAmount,
      tax_rate               as TaxRate,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      tax_amount             as TaxAmount,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      grand_total            as GrandTotal,
      currency_code          as CurrencyCode,
      po_status              as PoStatus,
      rejection_reason       as RejectionReason,
      approved_by            as ApprovedBy,
      approved_at            as ApprovedAt,
      @Semantics.user.createdBy: true
      created_by             as CreatedBy,
      @Semantics.systemDateTime.createdAt: true
      created_at             as CreatedAt,
      @Semantics.user.lastChangedBy: true
      last_changed_by        as LastChangedBy,
      @Semantics.systemDateTime.lastChangedAt: true
      last_changed_at        as LastChangedAt,
      @Semantics.systemDateTime.localInstanceLastChangedAt: true
      local_last_changed_at  as LocalLastChangedAt,

      _Requisition,
      _Rfq,
      _Vendor,
      _Material,
      _GoodsReceipt,
      _Invoice
}
