sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/m/MessageToast",
  "sap/m/MessageBox"
], function (Controller, MessageToast, MessageBox) {
  "use strict";

  return Controller.extend("p2p.procurement.fiori.controller.Main", {
    onSideNavButtonPress: function () {
      var oToolPage = this.byId("toolPage");
      oToolPage.setSideExpanded(!oToolPage.getSideExpanded());
    },

    onNavSelect: function (oEvent) {
      var sKey = oEvent.getParameter("item").getKey();
      var mPages = {
        pr: "pagePr",
        po: "pagePo",
        gr: "pageGr",
        inv: "pageInv",
        invoice: "pageInvoice",
        payment: "pagePayment"
      };
      this.byId("navContainer").to(this.byId(mPages[sKey]));
    },

    _invokeBoundAction: function (sTableId, sActionName, sSuccessMsg) {
      var oTable = this.byId(sTableId);
      var oSelectedItem = oTable.getSelectedItem();
      if (!oSelectedItem) {
        MessageToast.show("Please select a row first.");
        return;
      }
      var oContext = oSelectedItem.getBindingContext();
      var oModel = this.getView().getModel();
      var oAction = oModel.bindContext(sActionName + "(...)", oContext);
      oAction.execute().then(function () {
        MessageToast.show(sSuccessMsg);
        oModel.refresh();
      }).catch(function (oErr) {
        MessageBox.error(oErr.message || "RAP action failed.");
      });
    },

    onSubmitPr: function () {
      this._invokeBoundAction("prTable", "com.sap.gateway.srvd.zui_p2p_procurement_o4.v0001.SubmitRequisition", "Requisition submitted for approval.");
    },

    onApprovePr: function () {
      this._invokeBoundAction("prTable", "com.sap.gateway.srvd.zui_p2p_procurement_o4.v0001.ApproveRequisition", "Requisition approved.");
    },

    onApprovePo: function () {
      this._invokeBoundAction("poTable", "com.sap.gateway.srvd.zui_p2p_procurement_o4.v0001.ApprovePurchaseOrder", "Purchase Order approved.");
    },

    onVerifyInvoice: function () {
      this._invokeBoundAction("invoiceTable", "com.sap.gateway.srvd.zui_p2p_procurement_o4.v0001.VerifyInvoice", "3-Way Match completed.");
    }
  });
});
