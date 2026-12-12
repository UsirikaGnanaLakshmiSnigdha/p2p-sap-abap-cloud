@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Warehouse Master - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_WAREHOUSE
  provider contract transactional_query
  as projection on ZI_P2P_WAREHOUSE
{
  key WarehouseUuid,
      WarehouseId,
      WarehouseName,
      Location,
      ManagerName,
      Status,
      LocalLastChangedAt
}
