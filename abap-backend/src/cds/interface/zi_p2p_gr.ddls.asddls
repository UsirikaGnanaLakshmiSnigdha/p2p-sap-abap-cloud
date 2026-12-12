@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Goods Receipt - Interface Root View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_GR
  as select from zp2p_gr
  association [1..1] to ZI_P2P_PO        as _PurchaseOrder on $projection.PoUuid = _PurchaseOrder.PoUuid
  association [1..1] to ZI_P2P_MATERIAL  as _Material      on $projection.MaterialUuid = _Material.MaterialUuid
  association [1..1] to ZI_P2P_WAREHOUSE as _Warehouse     on $projection.WarehouseId = _Warehouse.WarehouseId
{
  key gr_uuid               as GrUuid,
      gr_id                 as GrId,
      po_uuid               as PoUuid,
      po_id                 as PoId,
      material_uuid         as MaterialUuid,
      material_id           as MaterialId,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      received_quantity     as ReceivedQuantity,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      rejected_quantity     as RejectedQuantity,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      accepted_quantity     as AcceptedQuantity,
      uom                   as Uom,
      receipt_date          as ReceiptDate,
      warehouse_id          as WarehouseId,
      inspection_status     as InspectionStatus,
      remarks               as Remarks,
      received_by           as ReceivedBy,
      @Semantics.user.createdBy: true
      created_by            as CreatedBy,
      @Semantics.systemDateTime.createdAt: true
      created_at            as CreatedAt,
      @Semantics.user.lastChangedBy: true
      last_changed_by       as LastChangedBy,
      @Semantics.systemDateTime.lastChangedAt: true
      last_changed_at       as LastChangedAt,
      @Semantics.systemDateTime.localInstanceLastChangedAt: true
      local_last_changed_at as LocalLastChangedAt,

      _PurchaseOrder,
      _Material,
      _Warehouse
}
