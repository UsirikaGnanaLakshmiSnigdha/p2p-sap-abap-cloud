@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Goods Receipt - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_GR
  provider contract transactional_query
  as projection on ZI_P2P_GR
{
  key GrUuid,
      GrId,
      PoUuid,
      PoId,
      MaterialUuid,
      MaterialId,
      _Material.MaterialName     as MaterialName,
      ReceivedQuantity,
      RejectedQuantity,
      AcceptedQuantity,
      Uom,
      ReceiptDate,
      WarehouseId,
      _Warehouse.WarehouseName   as WarehouseName,
      InspectionStatus,
      Remarks,
      ReceivedBy,
      CreatedBy,
      CreatedAt,
      LastChangedBy,
      LastChangedAt,
      LocalLastChangedAt,

      _PurchaseOrder,
      _Material,
      _Warehouse
}
