@EndUserText.label: 'Action Parameter: Create Purchase Order'
define abstract entity ZA_P2P_CREATE_PO_PARAM
{
  @EndUserText.label: 'Vendor UUID'
  vendor_uuid            : sysuuid_x16;
  @EndUserText.label: 'RFQ UUID (Optional)'
  rfq_uuid               : sysuuid_x16;
  @EndUserText.label: 'Expected Delivery Date'
  expected_delivery_date : abap.dats;
  @EndUserText.label: 'Tax Rate (%)'
  tax_rate               : abap.dec(5,2);
}
