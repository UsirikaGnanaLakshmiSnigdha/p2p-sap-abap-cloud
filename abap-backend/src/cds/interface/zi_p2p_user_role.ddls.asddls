@AccessControl.authorizationCheck: #CHECK
@EndUserText.label: 'P2P User Role Mapping - Interface View'
@Metadata.ignorePropagatedAnnotations: true
define root view entity ZI_P2P_USER_ROLE
  as select from zp2p_user_role
{
  key user_uuid             as UserUuid,
      user_id               as UserId,
      sap_username          as SapUsername,
      full_name             as FullName,
      email                 as Email,
      department            as Department,
      role_code             as RoleCode,
      status                as Status,
      @Semantics.systemDateTime.localInstanceLastChangedAt: true
      local_last_changed_at as LocalLastChangedAt
}
