# Procure to Pay (P2P) – Inventory and Purchasing Management System

An enterprise-grade, end-to-end **Procure to Pay (P2P) Inventory and Purchasing Management System** built with **SAP ABAP Cloud**, **RAP (RESTful ABAP Programming Model)**, **ABAP CDS Views**, **OData V4**, and **SAP Fiori / SAPUI5** — accompanied by a clearly separated **Optional Local Demonstration Runtime** (`local-demo/`) so the full 8-step procurement workflow, 16 interactive Fiori-styled screens, and automated tests can be demonstrated locally on any machine.

---

## Key Features

- **Complete 8-Step P2P Workflow**:
  1. **Purchase Requisition** (`DRAFT` -> `PENDING_APPROVAL`, auto-estimated cost)
  2. **Requisition Approval** (Manager approve or reject with mandatory reason)
  3. **RFQ & Vendor Quotations** (Side-by-side price, lead-time, and catalog savings comparison)
  4. **Purchase Order Management** (Auto tax/grand total, approval workflow, printable PO document)
  5. **Goods Receipt & Inspection** (Accepted vs. rejected quantities, over-receipt prevention, printable GR note)
  6. **Multi-Warehouse Inventory** (Auto stock increment on accepted qty only, stock movement ledger, low-stock reorder alerts, non-negative stock enforcement)
  7. **Invoice Verification (Three-Way Matching)** (PO vs. Accepted GR vs. Supplier Invoice, duplicate invoice rejection, mismatch review queue)
  8. **Payment Processing** (Partial & full payment tracking, overpayment prevention, settlement history)
- **Strict Backend RBAC (5 Roles)**: `ADMIN`, `PURCHASE_MANAGER`, `INVENTORY_MANAGER`, `ACCOUNTS_PAYABLE`, `EMPLOYEE`.
- **16 Enterprise Pages & Live Analytics**: Real-time KPIs, SVG procurement expenditure & warehouse charts, sortable/paginated tables, 12 analytical reports, CSV export, and Print/PDF generation.

---

## Technology Stack

| Layer | SAP BTP Target (`abap-backend/` & `fiori-ui/`) | Optional Local Demo (`local-demo/`) |
|---|---|---|
| **Backend** | SAP ABAP Cloud (`abap_cloud`), ABAP Objects, RAP Managed BDEFs, `ZCL_P2P_AUTH`, `ZCL_P2P_UTIL` | Node.js (v22+) ESM HTTP server, JWT/HMAC auth, RBAC middleware |
| **API** | OData V4 Service Definition & Binding (`ZUI_P2P_PROCUREMENT_O4`) | RESTful JSON & CSV Export API (`/api/*`) |
| **Database** | SAP HANA Cloud (`ZP2P_*` DDIC tables, CDS Interface/Projection views, DCLs) | SQLite (`node:sqlite`, `p2p_demo.db`) |
| **Frontend** | SAPUI5 / Fiori Elements (`fiori-ui/webapp`, `sap_horizon`) | Zero-dependency SAP Fiori Horizon-inspired SPA (`local-demo/frontend`) |
| **Testing** | ABAP Unit (`cl_abap_unit_assert`, `cl_osql_test_environment`) | `node --test` end-to-end HTTP + DB test suite |

---

## Project Structure

```text
p2p-sap-abap-cloud/
├── abap-backend/
│   ├── src/
│   │   ├── ddic/              # 12 SAP ABAP Dictionary tables (zp2p_*.tabl) + Auth Object (zp2p_auth.suso.xml)
│   │   ├── cds/
│   │   │   ├── interface/     # Root view entities (ZI_P2P_*), Analytics, Abstract action params (ZA_P2P_*)
│   │   │   ├── consumption/   # Projection views (ZC_P2P_*)
│   │   │   └── metadata/      # Fiori UI metadata extensions (.ddlx)
│   │   ├── dcl/               # CDS Access Controls (.dcls)
│   │   ├── bdef/              # Managed RAP Behavior Definitions & Projections (.bdef)
│   │   ├── clas/              # Behavior implementations (ZBP_*), ZCL_P2P_AUTH, ZCL_P2P_UTIL, ZCM_P2P_MESSAGES, Data Generator
│   │   ├── srvd/              # OData V4 Service Definition (ZUI_P2P_PROCUREMENT_O4)
│   │   └── srvb/              # OData V4 Service Binding metadata
│   └── tests/                 # ABAP Unit test classes (ZCL_P2P_TEST_*)
├── fiori-ui/                  # SAPUI5 / Fiori OData V4 application (manifest.json, views, controllers)
├── local-demo/                # Optional local Node.js + SQLite simulation for instant live demos
│   ├── backend/src/           # db.js, auth.js, p2pService.js, server.js
│   ├── backend/tests/         # End-to-end automated test suite (p2p.test.js)
│   └── frontend/              # 16-page Fiori-styled SPA (index.html, css/fiori.css, js/*.js)
├── sample-data/               # schema.sql & seed-data.json (10 vendors, 20 materials, 12 PRs, 12 POs, etc.)
├── tests/                     # TEST_CASES.md verification matrix
├── docs/                      # Architecture, RAP/API guide, Deployment guide (with Mermaid diagrams)
└── README.md
```

---

## Quick Start (Local Demonstration Mode)

> **Transparency Note:** Because a live SAP BTP ABAP Environment connection is not bundled locally, `local-demo/` runs a local Node.js + SQLite simulation of the ABAP RAP business logic. To deploy the real ABAP Cloud backend, follow [docs/INSTALLATION_AND_DEPLOYMENT.md](docs/INSTALLATION_AND_DEPLOYMENT.md).

1. **Start the local demo server** (requires Node.js v22+, zero `npm install` needed):
   ```powershell
   npm --prefix local-demo start
   ```
2. **Open in browser**: `http://localhost:3000`
3. **Sign in** using any role quick-fill chip (password: `Password@123`):
   - `admin` (Administrator)
   - `pmanager` (Purchase Manager)
   - `imanager` (Inventory Manager)
   - `apclerk` (Accounts Payable)
   - `employee` (Employee / Requester)
4. **Run automated tests**:
   ```powershell
   npm --prefix local-demo test
   ```

---

## Architecture Overview

```mermaid
flowchart LR
    UI["SAP Fiori / UI5 Frontend"] -->|"OData V4 (SAP BTP)"| SRV["ZUI_P2P_PROCUREMENT_O4"]
    SRV --> CDS["CDS Views + DCL Auth"]
    CDS --> RAP["RAP Behavior (ZBP_I_P2P_*)"]
    RAP --> HANA[("SAP HANA Cloud (ZP2P_*)")]
```

Detailed documentation:
- [Architecture, Requirements & ER Diagram](docs/ARCHITECTURE_AND_DESIGN.md)
- [ABAP Cloud, RAP & API Reference](docs/ABAP_RAP_AND_API_GUIDE.md)
- [ADT Import & Local Setup Guide](docs/INSTALLATION_AND_DEPLOYMENT.md)
- [Test Cases & Verification Matrix](tests/TEST_CASES.md)

---

## Disclaimer on Financial & SAP Integration
- This application manages procurement documents, three-way matching, and **payment records** (`RECORDED` / `CLEARED`). It does **not** perform real bank transfers or post live SAP S/4HANA FI accounting journal entries unless integrated with a real SAP FI API.
- ABAP Cloud source files in `abap-backend/` must be imported and activated inside an SAP BTP ABAP Environment using Eclipse ADT for live SAP execution.
