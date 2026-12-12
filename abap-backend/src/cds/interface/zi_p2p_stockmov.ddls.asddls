@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Stock Movement - Interface Root View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_STOCKMOV
  as select from zp2p_stk_mov
  association [1..1] to ZI_P2P_MATERIAL  as _Material  on $projection.MaterialUuid = _Material.MaterialUuid
  association [1..1] to ZI_P2P_WAREHOUSE as _Warehouse on $projection.WarehouseId = _Warehouse.WarehouseId
{
  key movement_uuid         as MovementUuid,
      movement_id           as MovementId,
      material_uuid         as MaterialUuid,
      material_id           as MaterialId,
      warehouse_id          as WarehouseId,
      movement_type         as MovementType,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      quantity              as Quantity,
      uom                   as Uom,
      reference_document    as ReferenceDocument,
      movement_date         as MovementDate,
      remarks               as Remarks,
      @Semantics.user.createdBy: true
      created_by            as CreatedBy,
      @Semantics.systemDateTime.createdAt: true
      created_at            as CreatedAt,
      @Semantics.systemDateTime.localInstanceLastChangedAt: true
      local_last_changed_at as LocalLastChangedAt,

      _Material,
      _Warehouse
}
