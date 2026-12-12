@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Material Master - Interface Root View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_MATERIAL
  as select from zp2p_material
  association [0..1] to ZI_P2P_WAREHOUSE as _Warehouse on $projection.WarehouseId = _Warehouse.WarehouseId
{
  key material_uuid         as MaterialUuid,
      material_id           as MaterialId,
      material_name         as MaterialName,
      material_category     as MaterialCategory,
      description           as Description,
      uom                   as Uom,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      unit_price            as UnitPrice,
      currency_code         as CurrencyCode,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      reorder_level         as ReorderLevel,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      current_stock         as CurrentStock,
      warehouse_id          as WarehouseId,
      material_status       as MaterialStatus,
      case
        when current_stock <= reorder_level then 'LOW_STOCK'
        else 'ADEQUATE'
      end                   as StockHealth,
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

      _Warehouse
}
