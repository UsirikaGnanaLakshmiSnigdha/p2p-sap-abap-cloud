@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Stock Movement - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_STOCKMOV
  provider contract transactional_query
  as projection on ZI_P2P_STOCKMOV
{
  key MovementUuid,
      MovementId,
      MaterialUuid,
      MaterialId,
      _Material.MaterialName   as MaterialName,
      WarehouseId,
      _Warehouse.WarehouseName as WarehouseName,
      MovementType,
      Quantity,
      Uom,
      ReferenceDocument,
      MovementDate,
      Remarks,
      CreatedBy,
      CreatedAt,
      LocalLastChangedAt,

      _Material,
      _Warehouse
}
