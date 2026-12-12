@EndUserText.label: 'Action Parameter: Record Goods Receipt'
define abstract entity ZA_P2P_GR_PARAM
{
  @EndUserText.label: 'Received Quantity'
  received_quantity : abap.quan(13,3);
  @EndUserText.label: 'Rejected Quantity'
  rejected_quantity : abap.quan(13,3);
  @EndUserText.label: 'Warehouse ID'
  warehouse_id      : abap.char(16);
  @EndUserText.label: 'Inspection Remarks'
  remarks           : abap.char(255);
}
