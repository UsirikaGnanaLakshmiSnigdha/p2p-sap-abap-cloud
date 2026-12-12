@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Purchase Requisition - Interface Root View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_PR
  as select from zp2p_pr
  association [1..1] to ZI_P2P_MATERIAL as _Material on $projection.MaterialUuid = _Material.MaterialUuid
{
  key pr_uuid               as PrUuid,
      pr_id                 as PrId,
      requester_id          as RequesterId,
      pr_date               as PrDate,
      material_uuid         as MaterialUuid,
      material_id           as MaterialId,
      @Semantics.quantity.unitOfMeasure: 'Uom'
      quantity              as Quantity,
      uom                   as Uom,
      @Semantics.amount.currencyCode: 'CurrencyCode'
      estimated_price       as EstimatedPrice,
      currency_code         as CurrencyCode,
      department            as Department,
      required_date         as RequiredDate,
      justification         as Justification,
      approval_status       as ApprovalStatus,
      rejection_reason      as RejectionReason,
      approved_by           as ApprovedBy,
      approved_at           as ApprovedAt,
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

      _Material
}
