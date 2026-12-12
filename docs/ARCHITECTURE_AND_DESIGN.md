# System Architecture, Database Design & Requirements Specification

## 1. Project Overview
The **Procure to Pay (P2P) – Inventory and Purchasing Management System** is an enterprise procurement lifecycle solution engineered around **SAP ABAP Cloud**, **ABAP RESTful Application Programming Model (RAP)**, **Core Data Services (CDS)**, **OData V4**, and **SAP Fiori / SAPUI5**.

To ensure the project can also be demonstrated and verified locally without live SAP BTP ABAP credentials, the repository includes a clearly separated **Optional Local Demonstration Runtime** (`local-demo/`) built on Node.js + SQLite that faithfully mirrors the RAP business rules, role-based access control, three-way invoice matching, and Fiori Horizon user experience.

---

## 2. Problem Statement & Objectives

### Problem Statement
Manual or fragmented procurement processes using spreadsheets and disconnected email approvals lead to:
- Unauthorized purchases and lack of requisition audit trails
- Inability to compare multiple vendor quotations objectively
- Excess or unverified goods deliveries inflating inventory counts
- Duplicate supplier invoices and overpayments due to missing 3-way matching
- Delayed visibility into low-stock reorder thresholds

### Core Objectives
1. Automate the complete **8-step Procure to Pay lifecycle** from Requisition to Payment Settlement.
2. Maintain strict **transactional consistency** across PRs, RFQs, POs, Goods Receipts, Inventory, Stock Movements, Invoices, and Payments.
3. Enforce **backend Role-Based Access Control (RBAC)** across 5 enterprise roles (`ADMIN`, `PURCHASE_MANAGER`, `INVENTORY_MANAGER`, `ACCOUNTS_PAYABLE`, `EMPLOYEE`).
4. Provide real-time **KPI analytics, low-stock reorder alerts, and CSV/PDF reporting**.

---

## 3. Functional & Non-Functional Requirements

### Functional Requirements
- **FR-01 Master Data Management**: CRUD and lifecycle status management for Vendors (GSTIN, payment terms, `ACTIVE`/`ON_HOLD`/`INACTIVE`), Materials (UoM, reorder level, unit price, primary warehouse), and Warehouses.
- **FR-02 Purchase Requisition & Approval**: Employees create requisitions (`quantity > 0`), submit for approval, and Purchase Managers approve or reject (mandatory rejection reason).
- **FR-03 RFQ & Quotation Comparison**: Create RFQs linked to approved PRs, compare quoted prices and lead times side-by-side, and select the winning quotation.
- **FR-04 Purchase Order Processing**: Generate POs from approved PRs/selected RFQs with automatic subtotal, GST tax, and grand total calculation, approval workflow, and printable PO document.
- **FR-05 Goods Receipt & Quality Inspection**: Receive shipments against approved POs, record rejected vs. accepted quantities, prevent over-receipt beyond outstanding PO quantity, and update stock **only** for accepted quantities.
- **FR-06 Multi-Warehouse Inventory & Stock Movements**: Automatic stock updates on GR, manual stock issue/adjustments, non-negative stock enforcement, low-stock reorder alerts, and immutable movement ledger.
- **FR-07 Three-Way Invoice Matching**: Duplicate vendor invoice prevention and automated matching of **PO Quantity/Price vs. Accepted GR Quantity vs. Supplier Invoice**.
- **FR-08 Payment Records**: Partial and full payment tracking against verified invoices with overpayment prevention.
- **FR-09 Reporting & Analytics**: 12 procurement/inventory/AP reports with date/status filters and CSV/Print-PDF export.

### Non-Functional Requirements
- **ABAP Cloud Compliance**: Strict `abap_cloud` syntax using released SAP APIs (`cl_abap_context_info`, `cl_system_uuid`, `if_abap_behv`, `if_oo_adt_classrun`, `cl_abap_unit_assert`).
- **Backend Authorization**: Server-side enforcement via SAP Authorization Object `ZP2P_AUTH` / CDS DCLs in ABAP, and JWT + RBAC middleware in the local demo.
- **Data Integrity**: Atomic database transactions (`COMMIT ENTITIES` in RAP; `BEGIN IMMEDIATE` / `COMMIT` in SQLite).

---

## 4. System Architecture

```mermaid
flowchart TB
    subgraph Client["Presentation Tier"]
        FE["SAP Fiori Elements / SAPUI5 App<br/>(fiori-ui/webapp)"]
        LDUI["Fiori Horizon-Style Demo UI<br/>(local-demo/frontend)"]
    end

    subgraph SAPBTP["SAP BTP ABAP Environment (Production Target)"]
        SRVB["Service Binding: ZUI_P2P_PROCUREMENT_O4<br/>(OData V4 UI)"]
        SRVD["Service Definition: ZUI_P2P_PROCUREMENT_O4"]
        CDS["CDS Projection & Interface Views<br/>(ZC_P2P_* / ZI_P2P_*) + Metadata Ext"]
        DCL["Access Controls (.dcls) &<br/>Auth Object ZP2P_AUTH"]
        RAP["RAP Managed Behavior Definitions &<br/>Implementations (ZBP_I_P2P_*)"]
        HANA[("SAP HANA Cloud<br/>Custom Tables: ZP2P_*")]
    end

    subgraph LocalSim["Optional Local Demo Runtime (No Live SAP Required)"]
        NODE["Node.js HTTP API & RBAC<br/>(local-demo/backend/src/server.js)"]
        SQLITE[("SQLite DB<br/>p2p_demo.db")]
    end

    FE -->|"OData V4 / HTTPS"| SRVB
    SRVB --> SRVD --> CDS
    CDS --> DCL
    CDS --> RAP --> HANA

    LDUI -->|"REST JSON / Fetch"| NODE --> SQLITE
```

---

## 5. End-to-End P2P Business Workflow

```mermaid
flowchart LR
    S1["1. Purchase Requisition<br/>(Employee: DRAFT -> PENDING_APPROVAL)"] --> S2{"2. PR Approval<br/>(Purchase Manager)"}
    S2 -->|Reject + Reason| R1["PR REJECTED"]
    S2 -->|Approve| S3["3. RFQ & Vendor Quotes<br/>(Compare Price & Lead Time)"]
    S3 --> S4["4. Purchase Order<br/>(Calc Tax & Grand Total -> Approve)"]
    S4 --> S5["5. Goods Receipt<br/>(Accept / Reject Inspection)"]
    S5 --> S6["6. Inventory Update<br/>(+Accepted Qty & Stock Movement)"]
    S5 --> S7{"7. 3-Way Match<br/>(PO vs GR vs Invoice)"}
    S7 -->|Discrepancy| M1["MISMATCH_REVIEW"]
    S7 -->|Matched| S8["8. Payment Processing<br/>(Partial / Full -> PAID)"]
```

---

## 6. Database Schema & Entity-Relationship Diagram

```mermaid
erDiagram
    ZP2P_USER_ROLE ||--o{ ZP2P_PR : creates
    ZP2P_WAREHOUSE ||--o{ ZP2P_MATERIAL : stores
    ZP2P_WAREHOUSE ||--o{ ZP2P_INVENTORY : tracks
    ZP2P_MATERIAL ||--o{ ZP2P_PR : requested_in
    ZP2P_MATERIAL ||--o{ ZP2P_INVENTORY : stocked_in
    ZP2P_MATERIAL ||--o{ ZP2P_STK_MOV : moved_in
    ZP2P_PR ||--o{ ZP2P_RFQ : solicits
    ZP2P_VENDOR ||--o{ ZP2P_RFQ : quotes
    ZP2P_PR ||--o{ ZP2P_PO : converts_to
    ZP2P_RFQ ||--o{ ZP2P_PO : awarded_as
    ZP2P_VENDOR ||--o{ ZP2P_PO : fulfills
    ZP2P_MATERIAL ||--o{ ZP2P_PO : ordered_in
    ZP2P_PO ||--o{ ZP2P_GR : receives
    ZP2P_PO ||--o{ ZP2P_INVOICE : billed_by
    ZP2P_GR ||--o{ ZP2P_INVOICE : matched_with
    ZP2P_VENDOR ||--o{ ZP2P_INVOICE : issues
    ZP2P_INVOICE ||--o{ ZP2P_PAYMENT : settled_by
    ZP2P_VENDOR ||--o{ ZP2P_PAYMENT : paid_to
```

---

## 7. Limitations & Future Enhancements

### Current Scope & Limitations
1. **No Live Bank / SAP FI Posting**: Payment records track settlement status (`RECORDED` / `CLEARED`) and transaction references inside the procurement application; no real bank API calls or SAP S/4HANA FI accounting journal postings are executed.
2. **SAP BTP Deployment Verification**: The `abap-backend/` source artifacts follow SAP ABAP Cloud `strict ( 2 )` RAP and CDS conventions and must be imported, activated, and executed inside a live SAP BTP ABAP Environment via ADT for ABAP runtime compilation.
3. **Single-Line Document Structure**: For interview clarity and clean RAP modeling, PR/PO/GR/Invoice use a streamlined single-material-per-document header-item structure.

### Future Enhancements
1. **Multi-Item Line Composition**: Split `ZP2P_PO` and `ZP2P_PR` into Header + Child Item compositions (`composition [1..*] of ZI_P2P_PO_ITEM`).
2. **SAP FI / S/4HANA Integration**: Use released ABAP Cloud BAPI/SOAP/OData APIs (`API_SUPPLIERINVOICE_PROCESS_SRV`) to post real FI accounting documents.
3. **Automated Email & Fiori Notifications**: Trigger SAP Business Event Handling (`RAISE ENTITY EVENT`) for low-stock alerts and approval notifications.
4. **AI Vendor Scoring**: Rank suppliers automatically by historical defect rate, on-time delivery %, and price variance.
