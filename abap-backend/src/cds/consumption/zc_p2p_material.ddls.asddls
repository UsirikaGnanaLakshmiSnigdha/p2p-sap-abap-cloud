@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Material Master - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_MATERIAL
  provider contract transactional_query
  as projection on ZI_P2P_MATERIAL
{
  key MaterialUuid,
      MaterialId,
      MaterialName,
      MaterialCategory,
      Description,
      Uom,
      UnitPrice,
      CurrencyCode,
      ReorderLevel,
      CurrentStock,
      WarehouseId,
      _Warehouse.WarehouseName as WarehouseName,
      MaterialStatus,
      StockHealth,
      CreatedBy,
      CreatedAt,
      LastChangedBy,
      LastChangedAt,
      LocalLastChangedAt,

      _Warehouse
}
