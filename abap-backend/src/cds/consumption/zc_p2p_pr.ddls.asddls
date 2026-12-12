@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Purchase Requisition - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_PR
  provider contract transactional_query
  as projection on ZI_P2P_PR
{
  key PrUuid,
      PrId,
      RequesterId,
      PrDate,
      MaterialUuid,
      MaterialId,
      _Material.MaterialName as MaterialName,
      Quantity,
      Uom,
      EstimatedPrice,
      CurrencyCode,
      Department,
      RequiredDate,
      Justification,
      ApprovalStatus,
      RejectionReason,
      ApprovedBy,
      ApprovedAt,
      CreatedBy,
      CreatedAt,
      LastChangedBy,
      LastChangedAt,
      LocalLastChangedAt,

      _Material
}
