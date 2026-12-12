@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Low Stock Alert Report - CDS View'
@Metadata.ignorePropagatedAnnotations: true
define view entity ZI_P2P_LOW_STOCK_ALERT
  as select from zp2p_inventory as Inv
  inner join zp2p_material  as Mat on Inv.material_uuid = Mat.material_uuid
  inner join zp2p_warehouse as Wh  on Inv.warehouse_id  = Wh.warehouse_id
{
  key Inv.inventory_uuid      as InventoryUuid,
      Inv.inventory_id        as InventoryId,
      Mat.material_id         as MaterialId,
      Mat.material_name       as MaterialName,
      Mat.material_category   as MaterialCategory,
      Wh.warehouse_id         as WarehouseId,
      Wh.warehouse_name       as WarehouseName,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      Inv.available_quantity  as AvailableQuantity,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      Inv.reorder_level       as ReorderLevel,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      Inv.reorder_level - Inv.available_quantity as DeficitQuantity,
      Inv.uom                 as Uom,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      Mat.unit_price          as UnitPrice,
      Mat.currency_code       as CurrencyCode,
      Inv.last_updated_date   as LastUpdatedDate
}
where Inv.available_quantity <= Inv.reorder_level
