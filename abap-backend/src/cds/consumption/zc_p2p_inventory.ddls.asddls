@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Inventory Management - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_INVENTORY
  provider contract transactional_query
  as projection on ZI_P2P_INVENTORY
{
  key InventoryUuid,
      InventoryId,
      MaterialUuid,
      MaterialId,
      _Material.MaterialName   as MaterialName,
      _Material.UnitPrice      as UnitPrice,
      _Material.CurrencyCode   as CurrencyCode,
      WarehouseId,
      _Warehouse.WarehouseName as WarehouseName,
      AvailableQuantity,
      ReservedQuantity,
      ReorderLevel,
      Uom,
      AlertStatus,
      LastUpdatedDate,
      LastChangedBy,
      LastChangedAt,
      LocalLastChangedAt,

      _Material,
      _Warehouse
}
