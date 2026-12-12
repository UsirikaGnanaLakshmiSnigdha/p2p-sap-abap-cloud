@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P Vendor Master - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_VENDOR
  provider contract transactional_query
  as projection on ZI_P2P_VENDOR
{
  key VendorUuid,
      VendorId,
      VendorName,
      ContactPerson,
      Email,
      Phone,
      Address,
      City,
      GstNumber,
      PaymentTerms,
      VendorStatus,
      CreatedDate,
      CreatedBy,
      CreatedAt,
      LastChangedBy,
      LastChangedAt,
      LocalLastChangedAt
}
