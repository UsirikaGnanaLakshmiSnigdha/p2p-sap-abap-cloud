@EndUserText.label: 'Action Parameter: Process Payment'
define abstract entity ZA_P2P_PAY_PARAM
{
  @EndUserText.label: 'Payment Amount'
  payment_amount        : abap.curr(15,2);
  @EndUserText.label: 'Payment Method'
  payment_method        : abap.char(20);
  @EndUserText.label: 'Transaction Reference'
  transaction_reference : abap.char(40);
  @EndUserText.label: 'Remarks'
  remarks               : abap.char(255);
}
