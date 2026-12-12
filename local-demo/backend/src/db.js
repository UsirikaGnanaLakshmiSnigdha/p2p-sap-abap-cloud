import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..', '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'sample-data', 'schema.sql');
const SEED_PATH = path.join(ROOT_DIR, 'sample-data', 'seed-data.json');

export function createDatabase(dbPath = path.join(__dirname, '..', 'p2p_demo.db')) {
  const db = new DatabaseSync(dbPath);
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);

  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount === 0) {
    seedDatabase(db);
  }
  return db;
}

export function seedDatabase(db) {
  const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));

  db.exec('BEGIN IMMEDIATE');
  try {
    const insertUser = db.prepare(`
      INSERT INTO users (user_id, username, password_hash, full_name, email, department, role, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const u of seed.users) {
      insertUser.run(u.user_id, u.username, hashPassword(u.password), u.full_name, u.email, u.department, u.role, u.status);
    }

    const insertWh = db.prepare(`
      INSERT INTO warehouses (warehouse_id, warehouse_name, location, manager_name, status)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const w of seed.warehouses) {
      insertWh.run(w.warehouse_id, w.warehouse_name, w.location, w.manager_name, w.status);
    }

    const insertVendor = db.prepare(`
      INSERT INTO vendors (vendor_id, vendor_name, contact_person, email, phone, address, city, gst_number, payment_terms, vendor_status, created_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const v of seed.vendors) {
      insertVendor.run(v.vendor_id, v.vendor_name, v.contact_person, v.email, v.phone, v.address, v.city, v.gst_number, v.payment_terms, v.vendor_status, v.created_date);
    }

    const insertMat = db.prepare(`
      INSERT INTO materials (material_id, material_name, material_category, description, uom, unit_price, reorder_level, current_stock, warehouse_id, material_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertInv = db.prepare(`
      INSERT INTO inventory (inventory_id, material_id, warehouse_id, available_quantity, reserved_quantity, reorder_level, last_updated_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    let invIdx = 1;
    for (const m of seed.materials) {
      insertMat.run(m.material_id, m.material_name, m.material_category, m.description, m.uom, m.unit_price, m.reorder_level, m.current_stock, m.warehouse_id, m.material_status);
      const invId = `INV-${String(invIdx++).padStart(3, '0')}`;
      insertInv.run(invId, m.material_id, m.warehouse_id, m.current_stock, 0, m.reorder_level, '2026-12-10');
    }

    const insertPr = db.prepare(`
      INSERT INTO purchase_requisitions (requisition_id, requester_id, requisition_date, material_id, quantity, estimated_price, department, required_date, justification, approval_status, rejection_reason, approved_by, approved_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const pr of seed.purchase_requisitions) {
      insertPr.run(pr.requisition_id, pr.requester_id, pr.requisition_date, pr.material_id, pr.quantity, pr.estimated_price, pr.department, pr.required_date, pr.justification, pr.approval_status, pr.rejection_reason, pr.approved_by, pr.approved_at);
    }

    const insertRfq = db.prepare(`
      INSERT INTO rfq_quotations (rfq_id, requisition_id, vendor_id, material_id, quantity, quoted_price, validity_date, delivery_time, quotation_status, notes, created_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of seed.rfq_quotations) {
      insertRfq.run(r.rfq_id, r.requisition_id, r.vendor_id, r.material_id, r.quantity, r.quoted_price, r.validity_date, r.delivery_time, r.quotation_status, r.notes, r.created_date);
    }

    const insertPo = db.prepare(`
      INSERT INTO purchase_orders (po_id, requisition_id, rfq_id, vendor_id, order_date, expected_delivery_date, material_id, quantity, received_quantity, unit_price, total_amount, tax_rate, tax_amount, grand_total, po_status, rejection_reason, approved_by, approved_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const po of seed.purchase_orders) {
      insertPo.run(po.po_id, po.requisition_id, po.rfq_id, po.vendor_id, po.order_date, po.expected_delivery_date, po.material_id, po.quantity, po.received_quantity, po.unit_price, po.total_amount, po.tax_rate, po.tax_amount, po.grand_total, po.po_status, po.rejection_reason, po.approved_by, po.approved_at);
    }

    const insertGr = db.prepare(`
      INSERT INTO goods_receipts (gr_id, po_id, material_id, received_quantity, rejected_quantity, accepted_quantity, receipt_date, warehouse_id, inspection_status, remarks, received_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const gr of seed.goods_receipts) {
      insertGr.run(gr.gr_id, gr.po_id, gr.material_id, gr.received_quantity, gr.rejected_quantity, gr.accepted_quantity, gr.receipt_date, gr.warehouse_id, gr.inspection_status, gr.remarks, gr.received_by);
    }

    const insertMov = db.prepare(`
      INSERT INTO stock_movements (movement_id, material_id, warehouse_id, movement_type, quantity, reference_document, movement_date, remarks, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const mv of seed.stock_movements) {
      insertMov.run(mv.movement_id, mv.material_id, mv.warehouse_id, mv.movement_type, mv.quantity, mv.reference_document, mv.movement_date, mv.remarks, mv.created_by);
    }

    const insertInvDoc = db.prepare(`
      INSERT INTO supplier_invoices (invoice_id, vendor_invoice_no, vendor_id, po_id, gr_id, invoice_date, invoiced_quantity, invoice_amount, tax_amount, total_amount, paid_amount, verification_status, mismatch_reason, verified_by, verified_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const inv of seed.supplier_invoices) {
      insertInvDoc.run(inv.invoice_id, inv.vendor_invoice_no, inv.vendor_id, inv.po_id, inv.gr_id, inv.invoice_date, inv.invoiced_quantity, inv.invoice_amount, inv.tax_amount, inv.total_amount, inv.paid_amount, inv.verification_status, inv.mismatch_reason, inv.verified_by, inv.verified_at);
    }

    const insertPay = db.prepare(`
      INSERT INTO payment_records (payment_id, invoice_id, vendor_id, payment_date, payment_amount, payment_method, payment_status, transaction_reference, processed_by, remarks)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of seed.payment_records) {
      insertPay.run(p.payment_id, p.invoice_id, p.vendor_id, p.payment_date, p.payment_amount, p.payment_method, p.payment_status, p.transaction_reference, p.processed_by, p.remarks);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
