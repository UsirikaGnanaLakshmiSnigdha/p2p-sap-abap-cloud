@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P User Role Mapping - Consumption Projection'
@Metadata.allowExtensions: true
define root view entity ZC_P2P_USER_ROLE
  provider contract transactional_query
  as projection on ZI_P2P_USER_ROLE
{
  key UserUuid,
      UserId,
      SapUsername,
      FullName,
      Email,
      Department,
      RoleCode,
      Status,
      LocalLastChangedAt
}
