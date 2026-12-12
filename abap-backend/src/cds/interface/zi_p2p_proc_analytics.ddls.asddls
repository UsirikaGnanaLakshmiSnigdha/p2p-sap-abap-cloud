@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Procurement Expenditure Analytics - CDS View'
@Metadata.ignorePropagatedAnnotations: true
define view entity ZI_P2P_PROC_ANALYTICS
  as select from zp2p_po as PO
  inner join zp2p_vendor   as Vendor   on PO.vendor_uuid   = Vendor.vendor_uuid
  inner join zp2p_material as Material on PO.material_uuid = Material.material_uuid
{
  key PO.po_uuid                  as PoUuid,
      PO.po_id                    as PoId,
      PO.vendor_id                as VendorId,
      Vendor.vendor_name          as VendorName,
      Vendor.city                 as VendorCity,
      PO.material_id              as MaterialId,
      Material.material_name      as MaterialName,
      Material.material_category  as MaterialCategory,
      PO.order_date               as OrderDate,
      substring(PO.order_date,1,6) as OrderYearMonth,
      PO.quantity                 as Quantity,
      PO.received_quantity        as ReceivedQuantity,
      PO.uom                      as Uom,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      PO.total_amount             as NetAmount,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      PO.tax_amount               as TaxAmount,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      PO.grand_total              as GrandTotal,
      PO.currency_code            as CurrencyCode,
      PO.po_status                as PoStatus
}
