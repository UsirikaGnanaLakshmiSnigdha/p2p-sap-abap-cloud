# ABAP Technical Architecture, RAP Implementation & API Reference

## 1. ABAP Cloud Technical Architecture

Every ABAP artifact in `abap-backend/` is authored for **SAP BTP ABAP Environment (ABAP Language Version 5 — ABAP Cloud)**:
- Uses only released SAP APIs: `CL_ABAP_CONTEXT_INFO`, `CL_SYSTEM_UUID`, `IF_ABAP_BEHV`, `IF_OO_ADT_CLASSRUN`, `CL_ABAP_UNIT_ASSERT`, `CL_OSQL_TEST_ENVIRONMENT`.
- Avoids all classic/obsolete statements (`TABLES`, `MOVE-CORRESPONDING`, `CALL FUNCTION`, direct `SY-DATUM` where context API applies).
- Uses **strict( 2 )** RAP behavior contracts across all business objects.

### RAP Layer Breakdown

```mermaid
flowchart TB
    DB["ABAP Dictionary Tables<br/>(zp2p_vendor, zp2p_material, zp2p_pr, zp2p_rfq,<br/>zp2p_po, zp2p_gr, zp2p_inventory, zp2p_stk_mov,<br/>zp2p_invoice, zp2p_payment, zp2p_user_role)"]
    IF["Interface Root View Entities<br/>(ZI_P2P_*) + Associations + Computed Fields"]
    DCL["DCL Access Controls<br/>(zi_p2p_*.dcls.asdcls -> ZP2P_AUTH)"]
    BDEF["Managed Behavior Definitions<br/>(zi_p2p_*.bdef.asbdef)"]
    BIMP["Behavior Implementation Classes<br/>(zbp_i_p2p_*.clas.abap)"]
    PROJ["Consumption Projection Views<br/>(ZC_P2P_*) + Metadata Extensions (.ddlx)"]
    SRVD["Service Definition: ZUI_P2P_PROCUREMENT_O4"]
    SRVB["OData V4 Service Binding: ZUI_P2P_PROCUREMENT_O4"]

    DB --> IF
    IF --> DCL
    IF --> BDEF --> BIMP
    IF --> PROJ --> SRVD --> SRVB
```

---

## 2. RAP Implementation Details

| Business Object | Key Determinations | Key Validations | Custom RAP Actions |
|---|---|---|---|
| **Vendor (`ZI_P2P_VENDOR`)** | `setVendorId` | `validateVendorData` (email, GSTIN) | Standard CRUD |
| **Material (`ZI_P2P_MATERIAL`)** | `setMaterialDefaults` | `validateMaterial` (non-negative price/stock) | Standard CRUD |
| **Purchase Requisition (`ZI_P2P_PR`)** | `setDefaults`, `calculateEstimatedPrice` | `validateQuantityAndDates` (`qty > 0`) | `SubmitRequisition`, `ApproveRequisition`, `RejectRequisition`, `CreatePurchaseOrder` |
| **RFQ (`ZI_P2P_RFQ`)** | `setRfqDefaults` | `validateRfq` (positive qty/price/lead) | `SelectBestQuotation`, `RejectQuotation` |
| **Purchase Order (`ZI_P2P_PO`)** | `setPoDefaults`, `calculateTotals` | `validatePo` (active vendor, approved PR) | `ApprovePurchaseOrder`, `RejectPurchaseOrder`, `RecordGoodsReceipt` |
| **Goods Receipt (`ZI_P2P_GR`)** | `calculateAndPostStock` (updates PO, Inventory, `ZP2P_STK_MOV` only for accepted qty) | `validateReceiptQuantities` (blocks excess receipt) | Create-only transactional posting |
| **Inventory (`ZI_P2P_INVENTORY`)** | — | `validateNonNegativeStock` | Stock update via GR / adjustments |
| **Supplier Invoice (`ZI_P2P_INVOICE`)** | `setInvoiceDefaults` | `validateInvoiceNoDuplicate` | `VerifyInvoice` (3-Way Match), `ProcessPayment` |
| **Payment (`ZI_P2P_PAYMENT`)** | `applyPaymentToInvoice` | `validatePaymentBalance` (prevents overpayment) | Create-only payment ledger |

---

## 3. OData V4 Service Endpoints (SAP BTP)
Service Binding: `ZUI_P2P_PROCUREMENT_O4`
Base URL: `/sap/opu/odata4/sap/zui_p2p_procurement_o4/srvd/sap/zui_p2p_procurement_o4/0001/`

| Entity Set | Capabilities | Bound Actions |
|---|---|---|
| `/Vendors` | `GET`, `POST`, `PATCH`, `DELETE` | — |
| `/Materials` | `GET`, `POST`, `PATCH`, `DELETE` | — |
| `/PurchaseRequisitions` | `GET`, `POST`, `PATCH`, `DELETE` | `SubmitRequisition`, `ApproveRequisition`, `RejectRequisition`, `CreatePurchaseOrder` |
| `/RfqQuotations` | `GET`, `POST`, `PATCH`, `DELETE` | `SelectBestQuotation`, `RejectQuotation` |
| `/PurchaseOrders` | `GET`, `POST`, `PATCH`, `DELETE` | `ApprovePurchaseOrder`, `RejectPurchaseOrder`, `RecordGoodsReceipt` |
| `/GoodsReceipts` | `GET`, `POST` | — |
| `/Inventory` | `GET`, `POST`, `PATCH` | — |
| `/StockMovements` | `GET` | — |
| `/SupplierInvoices` | `GET`, `POST`, `PATCH` | `VerifyInvoice`, `ProcessPayment` |
| `/PaymentRecords` | `GET`, `POST` | — |
| `/ProcurementAnalytics` | `GET` (Read-only analytical) | — |
| `/LowStockAlerts` | `GET` (Read-only filtered) | — |

---

## 4. Local Demonstration REST API (`local-demo/backend`)
All endpoints (except `/api/health` and `/api/auth/login`) require `Authorization: Bearer <token>` and enforce backend RBAC (`403 Forbidden` if unauthorized).

| Method & Path | Roles Allowed | Purpose |
|---|---|---|
| `POST /api/auth/login` | Public | Authenticate user & issue signed JWT |
| `GET /api/dashboard` | All authenticated | Live KPIs, monthly spend, warehouse valuation, vendor metrics |
| `GET/POST/PUT /api/vendors` | Read: All / Write: `ADMIN`, `PURCHASE_MANAGER` | Vendor master management |
| `GET/POST/PUT /api/materials` | Read: All / Write: `ADMIN`, `PURCHASE_MANAGER`, `INVENTORY_MANAGER` | Material master management |
| `GET/POST /api/requisitions` | `ADMIN`, `EMPLOYEE`, `PURCHASE_MANAGER` | List (employees see own PRs) & create PR |
| `POST /api/requisitions/:id/submit` | `ADMIN`, `EMPLOYEE` (owner), `PURCHASE_MANAGER` | `DRAFT` -> `PENDING_APPROVAL` |
| `POST /api/requisitions/:id/approve` | `ADMIN`, `PURCHASE_MANAGER` | `PENDING_APPROVAL` -> `APPROVED` |
| `POST /api/requisitions/:id/reject` | `ADMIN`, `PURCHASE_MANAGER` | `PENDING_APPROVAL` -> `REJECTED` (reason required) |
| `GET/POST /api/rfqs`, `GET /api/rfqs/compare`, `POST /api/rfqs/:id/select` | `ADMIN`, `PURCHASE_MANAGER` | RFQ quotations & side-by-side comparison |
| `GET/POST /api/purchase-orders`, `POST .../approve`, `POST .../reject` | Write/Approve: `ADMIN`, `PURCHASE_MANAGER` | Purchase Order lifecycle |
| `GET/POST /api/goods-receipts` | Write: `ADMIN`, `INVENTORY_MANAGER` | Goods receipt & atomic accepted-qty stock update |
| `GET /api/inventory`, `POST /api/inventory/adjust`, `GET /api/stock-movements` | Write: `ADMIN`, `INVENTORY_MANAGER` | Multi-warehouse stock & movement history |
| `GET/POST /api/invoices`, `POST /api/invoices/:id/verify` | Write/Verify: `ADMIN`, `ACCOUNTS_PAYABLE` | Duplicate check & 3-Way Match engine |
| `GET/POST /api/payments` | `ADMIN`, `ACCOUNTS_PAYABLE` | Partial/full payment recording |
| `GET /api/reports/:type?format=csv` | All except `EMPLOYEE` | 12 analytical reports + CSV export |
| `GET/POST/PATCH /api/users` | `ADMIN` | User & role administration |
