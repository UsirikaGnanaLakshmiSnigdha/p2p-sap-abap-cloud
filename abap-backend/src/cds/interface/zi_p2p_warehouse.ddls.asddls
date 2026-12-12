@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Warehouse Master - Interface View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_WAREHOUSE
  as select from zp2p_warehouse
{
  key warehouse_uuid        as WarehouseUuid,
      warehouse_id          as WarehouseId,
      warehouse_name        as WarehouseName,
      location              as Location,
      manager_name          as ManagerName,
      status                as Status,
      @Semantics.systemDateTime.localInstanceLastChangedAt: true
      local_last_changed_at as LocalLastChangedAt
}
