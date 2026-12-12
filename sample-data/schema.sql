-- ============================================================================
-- Procure to Pay (P2P) - Inventory and Purchasing Management System
-- Relational Database Schema (ANSI SQL / SQLite / SAP HANA Cloud Reference)
-- Note: SAP HANA Cloud production tables are defined in abap-backend/src/ddic/
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    user_id         TEXT PRIMARY KEY,
    username        TEXT UNIQUE NOT NULL,
    password_hash   TEXT NOT NULL,
    full_name       TEXT NOT NULL,
    email           TEXT NOT NULL,
    department      TEXT NOT NULL,
    role            TEXT NOT NULL CHECK (role IN ('ADMIN', 'PURCHASE_MANAGER', 'INVENTORY_MANAGER', 'ACCOUNTS_PAYABLE', 'EMPLOYEE')),
    status          TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS warehouses (
    warehouse_id    TEXT PRIMARY KEY,
    warehouse_name  TEXT NOT NULL,
    location        TEXT NOT NULL,
    manager_name    TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE'))
);

CREATE TABLE IF NOT EXISTS vendors (
    vendor_id       TEXT PRIMARY KEY,
    vendor_name     TEXT NOT NULL,
    contact_person  TEXT NOT NULL,
    email           TEXT NOT NULL,
    phone           TEXT NOT NULL,
    address         TEXT NOT NULL,
    city            TEXT NOT NULL,
    gst_number      TEXT NOT NULL,
    payment_terms   TEXT NOT NULL CHECK (payment_terms IN ('IMMEDIATE', 'NET15', 'NET30', 'NET45', 'NET60')),
    vendor_status   TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (vendor_status IN ('ACTIVE', 'ON_HOLD', 'INACTIVE')),
    created_date    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS materials (
    material_id       TEXT PRIMARY KEY,
    material_name     TEXT NOT NULL,
    material_category TEXT NOT NULL,
    description       TEXT NOT NULL,
    uom               TEXT NOT NULL,
    unit_price        REAL NOT NULL CHECK (unit_price >= 0),
    reorder_level     REAL NOT NULL CHECK (reorder_level >= 0),
    current_stock     REAL NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
    warehouse_id      TEXT NOT NULL REFERENCES warehouses(warehouse_id),
    material_status   TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (material_status IN ('ACTIVE', 'DISCONTINUED'))
);

CREATE TABLE IF NOT EXISTS purchase_requisitions (
    requisition_id    TEXT PRIMARY KEY,
    requester_id      TEXT NOT NULL REFERENCES users(user_id),
    requisition_date  TEXT NOT NULL,
    material_id       TEXT NOT NULL REFERENCES materials(material_id),
    quantity          REAL NOT NULL CHECK (quantity > 0),
    estimated_price   REAL NOT NULL CHECK (estimated_price >= 0),
    department        TEXT NOT NULL,
    required_date     TEXT NOT NULL,
    justification     TEXT NOT NULL,
    approval_status   TEXT NOT NULL DEFAULT 'DRAFT' CHECK (
        approval_status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PO_CREATED')
    ),
    rejection_reason  TEXT,
    approved_by       TEXT,
    approved_at       TEXT
);

CREATE TABLE IF NOT EXISTS rfq_quotations (
    rfq_id            TEXT PRIMARY KEY,
    requisition_id    TEXT REFERENCES purchase_requisitions(requisition_id),
    vendor_id         TEXT NOT NULL REFERENCES vendors(vendor_id),
    material_id       TEXT NOT NULL REFERENCES materials(material_id),
    quantity          REAL NOT NULL CHECK (quantity > 0),
    quoted_price      REAL NOT NULL CHECK (quoted_price > 0),
    validity_date     TEXT NOT NULL,
    delivery_time     INTEGER NOT NULL CHECK (delivery_time > 0),
    quotation_status  TEXT NOT NULL DEFAULT 'OPEN' CHECK (
        quotation_status IN ('OPEN', 'QUOTED', 'SELECTED', 'REJECTED', 'EXPIRED')
    ),
    notes             TEXT,
    created_date      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    po_id                  TEXT PRIMARY KEY,
    requisition_id         TEXT REFERENCES purchase_requisitions(requisition_id),
    rfq_id                 TEXT REFERENCES rfq_quotations(rfq_id),
    vendor_id              TEXT NOT NULL REFERENCES vendors(vendor_id),
    order_date             TEXT NOT NULL,
    expected_delivery_date TEXT NOT NULL,
    material_id            TEXT NOT NULL REFERENCES materials(material_id),
    quantity               REAL NOT NULL CHECK (quantity > 0),
    received_quantity      REAL NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
    unit_price             REAL NOT NULL CHECK (unit_price > 0),
    total_amount           REAL NOT NULL CHECK (total_amount >= 0),
    tax_rate               REAL NOT NULL DEFAULT 18.0 CHECK (tax_rate >= 0),
    tax_amount             REAL NOT NULL CHECK (tax_amount >= 0),
    grand_total            REAL NOT NULL CHECK (grand_total >= 0),
    po_status              TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (
        po_status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED')
    ),
    rejection_reason       TEXT,
    approved_by            TEXT,
    approved_at            TEXT
);

CREATE TABLE IF NOT EXISTS goods_receipts (
    gr_id              TEXT PRIMARY KEY,
    po_id              TEXT NOT NULL REFERENCES purchase_orders(po_id),
    material_id        TEXT NOT NULL REFERENCES materials(material_id),
    received_quantity  REAL NOT NULL CHECK (received_quantity > 0),
    rejected_quantity  REAL NOT NULL DEFAULT 0 CHECK (rejected_quantity >= 0),
    accepted_quantity  REAL NOT NULL CHECK (accepted_quantity >= 0),
    receipt_date       TEXT NOT NULL,
    warehouse_id       TEXT NOT NULL REFERENCES warehouses(warehouse_id),
    inspection_status  TEXT NOT NULL DEFAULT 'PASSED' CHECK (
        inspection_status IN ('PENDING', 'PASSED', 'PARTIAL_REJECT', 'FAILED')
    ),
    remarks            TEXT,
    received_by        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory (
    inventory_id       TEXT PRIMARY KEY,
    material_id        TEXT NOT NULL REFERENCES materials(material_id),
    warehouse_id       TEXT NOT NULL REFERENCES warehouses(warehouse_id),
    available_quantity REAL NOT NULL DEFAULT 0 CHECK (available_quantity >= 0),
    reserved_quantity  REAL NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
    reorder_level      REAL NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
    last_updated_date  TEXT NOT NULL,
    UNIQUE(material_id, warehouse_id)
);

CREATE TABLE IF NOT EXISTS stock_movements (
    movement_id        TEXT PRIMARY KEY,
    material_id        TEXT NOT NULL REFERENCES materials(material_id),
    warehouse_id       TEXT NOT NULL REFERENCES warehouses(warehouse_id),
    movement_type      TEXT NOT NULL CHECK (movement_type IN ('GR_RECEIPT', 'ISSUE', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'INITIAL')),
    quantity           REAL NOT NULL CHECK (quantity > 0),
    reference_document TEXT NOT NULL,
    movement_date      TEXT NOT NULL,
    remarks            TEXT,
    created_by         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS supplier_invoices (
    invoice_id          TEXT PRIMARY KEY,
    vendor_invoice_no   TEXT NOT NULL UNIQUE,
    vendor_id           TEXT NOT NULL REFERENCES vendors(vendor_id),
    po_id               TEXT NOT NULL REFERENCES purchase_orders(po_id),
    gr_id               TEXT REFERENCES goods_receipts(gr_id),
    invoice_date        TEXT NOT NULL,
    invoiced_quantity   REAL NOT NULL CHECK (invoiced_quantity > 0),
    invoice_amount      REAL NOT NULL CHECK (invoice_amount > 0),
    tax_amount          REAL NOT NULL CHECK (tax_amount >= 0),
    total_amount        REAL NOT NULL CHECK (total_amount > 0),
    paid_amount         REAL NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    verification_status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION' CHECK (
        verification_status IN ('PENDING_VERIFICATION', 'VERIFIED', 'MISMATCH_REVIEW', 'PARTIALLY_PAID', 'PAID', 'REJECTED')
    ),
    mismatch_reason     TEXT,
    verified_by         TEXT,
    verified_at         TEXT
);

CREATE TABLE IF NOT EXISTS payment_records (
    payment_id            TEXT PRIMARY KEY,
    invoice_id            TEXT NOT NULL REFERENCES supplier_invoices(invoice_id),
    vendor_id             TEXT NOT NULL REFERENCES vendors(vendor_id),
    payment_date          TEXT NOT NULL,
    payment_amount        REAL NOT NULL CHECK (payment_amount > 0),
    payment_method        TEXT NOT NULL CHECK (payment_method IN ('NEFT', 'RTGS', 'WIRE', 'CHEQUE', 'UPI_CORP')),
    payment_status        TEXT NOT NULL DEFAULT 'RECORDED' CHECK (payment_status IN ('RECORDED', 'CLEARED', 'FAILED', 'REVERSED')),
    transaction_reference TEXT NOT NULL UNIQUE,
    processed_by          TEXT NOT NULL,
    remarks               TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
    audit_id     INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type  TEXT NOT NULL,
    entity_id    TEXT NOT NULL,
    action       TEXT NOT NULL,
    actor_id     TEXT NOT NULL,
    actor_role   TEXT NOT NULL,
    details      TEXT,
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
