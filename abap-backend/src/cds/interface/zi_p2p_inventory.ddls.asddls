@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Inventory Management - Interface Root View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_INVENTORY
  as select from zp2p_inventory
  association [1..1] to ZI_P2P_MATERIAL  as _Material  on $projection.MaterialUuid = _Material.MaterialUuid
  association [1..1] to ZI_P2P_WAREHOUSE as _Warehouse on $projection.WarehouseId = _Warehouse.WarehouseId
{
  key inventory_uuid        as InventoryUuid,
      inventory_id          as InventoryId,
      material_uuid         as MaterialUuid,
      material_id           as MaterialId,
      warehouse_id          as WarehouseId,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      available_quantity    as AvailableQuantity,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      reserved_quantity     as ReservedQuantity,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      reorder_level         as ReorderLevel,
      uom                   as Uom,
      case
        when available_quantity <= reorder_level then 'LOW_STOCK'
        else 'ADEQUATE'
      end                   as AlertStatus,
      last_updated_date     as LastUpdatedDate,
      @Semantics.user.lastChangedBy: true
      last_changed_by       as LastChangedBy,
      @Semantics.systemDateTime.lastChangedAt: true
      last_changed_at       as LastChangedAt,
      @Semantics.systemDateTime.localInstanceLastChangedAt: true
      local_last_changed_at as LocalLastChangedAt,

      _Material,
      _Warehouse
}
