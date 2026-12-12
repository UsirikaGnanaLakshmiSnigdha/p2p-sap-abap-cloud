@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Low Stock Alert - Consumption View'
@Metadata.allowExtensions: true
define view entity ZC_P2P_LOW_STOCK_ALERT
  as projection on ZI_P2P_LOW_STOCK_ALERT
{
  key InventoryUuid,
      InventoryId,
      MaterialId,
      MaterialName,
      MaterialCategory,
      WarehouseId,
      WarehouseName,
      AvailableQuantity,
      ReorderLevel,
      DeficitQuantity,
      Uom,
      UnitPrice,
      CurrencyCode,
      LastUpdatedDate
}
