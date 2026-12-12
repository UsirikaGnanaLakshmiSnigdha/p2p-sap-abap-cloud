# Installation, Configuration & Deployment Guide

## Option A: Deploying the SAP ABAP Cloud Backend in SAP BTP (ADT)

### Prerequisites
- SAP BTP Trial or Enterprise account with **ABAP Environment** service instance
- **Eclipse IDE** with **ABAP Development Tools (ADT)** plugin installed
- Optional: **abapGit** plugin in Eclipse ADT for automated import

### Step-by-Step ADT Activation Order
1. **Create Package**: Create a software component / development package `Z_P2P_CLOUD` (Language Version: `ABAP for Cloud Development`).
2. **Import & Activate DDIC Objects (`abap-backend/src/ddic/`)**:
   - Create and activate all 12 transparent tables (`zp2p_warehouse`, `zp2p_vendor`, `zp2p_material`, `zp2p_pr`, `zp2p_rfq`, `zp2p_po`, `zp2p_gr`, `zp2p_inventory`, `zp2p_stk_mov`, `zp2p_invoice`, `zp2p_payment`, `zp2p_user_role`).
   - Create Authorization Object `ZP2P_AUTH` (`zp2p_auth.suso.xml`) and assign IAM Business Catalog roles (`ADMIN`, `PURCHASE_MANAGER`, `INVENTORY_MANAGER`, `ACCOUNTS_PAYABLE`, `EMPLOYEE`).
3. **Activate Message/Utility Classes (`abap-backend/src/clas/`)**:
   - Create and activate `ZCM_P2P_MESSAGES`, `ZCL_P2P_AUTH`, and `ZCL_P2P_UTIL`.
4. **Activate CDS Interface Views & Abstract Action Parameters (`abap-backend/src/cds/interface/`)**:
   - Activate `ZA_P2P_*` abstract entities first, then `ZI_P2P_WAREHOUSE`, `ZI_P2P_VENDOR`, `ZI_P2P_MATERIAL`, `ZI_P2P_PR`, `ZI_P2P_RFQ`, `ZI_P2P_PO`, `ZI_P2P_GR`, `ZI_P2P_INVENTORY`, `ZI_P2P_STOCKMOV`, `ZI_P2P_INVOICE`, `ZI_P2P_PAYMENT`, `ZI_P2P_USER_ROLE`, `ZI_P2P_PROC_ANALYTICS`, and `ZI_P2P_LOW_STOCK_ALERT`.
5. **Activate Access Controls (`abap-backend/src/dcl/`)**:
   - Activate `ZI_P2P_PR.dcls`, `ZI_P2P_PO.dcls`, `ZI_P2P_INVOICE.dcls`, `ZI_P2P_INVENTORY.dcls`.
6. **Activate RAP Behavior Definitions & Implementations (`abap-backend/src/bdef/` & `src/clas/zbp_*.clas.abap`)**:
   - Activate each `ZI_P2P_*.bdef` and generate/paste its `ZBP_I_P2P_*.clas.abap` implementation.
7. **Activate Projection Views & Metadata Extensions (`src/cds/consumption/`, `src/cds/metadata/`, `src/bdef/zc_*.bdef`)**:
   - Activate all `ZC_P2P_*` projections, `.ddlx` UI metadata extensions, and projection BDEFs.
8. **Publish OData V4 Service (`src/srvd/` & `src/srvb/`)**:
   - Activate Service Definition `ZUI_P2P_PROCUREMENT_O4`.
   - Create Service Binding `ZUI_P2P_PROCUREMENT_O4` (Binding Type: **OData V4 - UI**), activate, and click **Publish**.
9. **Seed Sample Data & Run ABAP Unit Tests**:
   - Right-click `ZCL_P2P_DATA_GENERATOR` -> **Run As > ABAP Application (Console)** (`F9`).
   - Right-click `abap-backend/tests/` classes -> **Run As > ABAP Unit Test** (`Ctrl+Shift+F10`).
10. **Connect Fiori UI (`fiori-ui/`)**:
    - Open `fiori-ui/` in SAP Business Application Studio or VS Code with Fiori Tools, configure destination `abap-cloud-default` in `ui5.yaml`, and run `npm start` or deploy to SAP BTP HTML5 Application Repository.

---

## Option B: Running the Optional Local Demonstration System (Windows / macOS / Linux)

> **Important Note:** The local demo (`local-demo/`) runs on Node.js + SQLite and **simulates** the SAP ABAP Cloud backend locally for portfolio demos and interviews when SAP BTP access is unavailable.

### Prerequisites
- **Node.js v22+** (tested on Node v24.16.0; uses built-in `node:sqlite`, so **no `npm install` is required**).

### Commands
1. Start the local server:
   ```powershell
   npm --prefix local-demo start
   ```
2. Open **http://localhost:3000** in your browser.
3. Run the automated end-to-end test suite:
   ```powershell
   npm --prefix local-demo test
   ```

### Demo Credentials (Password for all accounts: `Password@123`)
| Role | Username | Permissions |
|---|---|---|
| Administrator | `admin` | Full system access, User Management, all modules & reports |
| Purchase Manager | `pmanager` | Vendors, PR Approvals, RFQs, Quotation Comparison, PO Create/Approve |
| Inventory Manager | `imanager` | Goods Receipts, Inventory Adjustments, Stock Movements, Low-Stock Alerts |
| Accounts Payable | `apclerk` | Supplier Invoices, 3-Way Matching, Payment Processing |
| Employee | `employee` | Create & track own Purchase Requisitions |
