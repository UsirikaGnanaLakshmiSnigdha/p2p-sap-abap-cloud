import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../src/db.js';
import { createAppServer } from '../src/server.js';

describe('P2P End-to-End Business Workflow & RBAC Suite', () => {
  let server;
  let baseUrl;
  const tokens = {};

  async function req(path, { method = 'GET', token, body } = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* csv or plain */ }
    return { status: res.status, json, text };
  }

  before(async () => {
    const db = createDatabase(':memory:');
    ({ server } = createAppServer(db));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    for (const u of ['admin', 'pmanager', 'imanager', 'apclerk', 'employee']) {
      const login = await req('/api/auth/login', {
        method: 'POST',
        body: { username: u, password: 'Password@123' }
      });
      assert.equal(login.status, 200, `Login should succeed for ${u}`);
      tokens[u] = login.json.token;
    }
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('TC-01 & TC-02: Successful PR submission & invalid quantity rejection', async () => {
    const bad = await req('/api/requisitions', {
      method: 'POST',
      token: tokens.employee,
      body: {
        material_id: 'MAT-2001',
        quantity: 0,
        department: 'Engineering',
        required_date: '2026-12-30',
        justification: 'Invalid zero qty'
      }
    });
    assert.equal(bad.status, 400);

    const draft = await req('/api/requisitions', {
      method: 'POST',
      token: tokens.employee,
      body: {
        material_id: 'MAT-2001',
        quantity: 5,
        department: 'Engineering',
        required_date: '2026-12-30',
        justification: 'Lab expansion',
        submit_immediately: false
      }
    });
    assert.equal(draft.status, 201);
    assert.equal(draft.json.approval_status, 'DRAFT');

    const submitted = await req(`/api/requisitions/${draft.json.requisition_id}/submit`, {
      method: 'POST',
      token: tokens.employee
    });
    assert.equal(submitted.status, 200);
    assert.equal(submitted.json.approval_status, 'PENDING_APPROVAL');
  });

  it('TC-03 & TC-13: PR approval/rejection, mandatory reason, and unauthorized role rejection', async () => {
    const created = await req('/api/requisitions', {
      method: 'POST',
      token: tokens.employee,
      body: {
        material_id: 'MAT-2003',
        quantity: 2,
        department: 'IT',
        required_date: '2026-12-30',
        justification: 'Branch switch'
      }
    });
    const prId = created.json.requisition_id;

    // Unauthorized employee cannot approve PR
    const unauth = await req(`/api/requisitions/${prId}/approve`, {
      method: 'POST',
      token: tokens.employee
    });
    assert.equal(unauth.status, 403);

    // Rejection without reason fails
    const noReason = await req(`/api/requisitions/${prId}/reject`, {
      method: 'POST',
      token: tokens.pmanager,
      body: { reason: '' }
    });
    assert.equal(noReason.status, 400);

    // Reject with reason succeeds
    const rejected = await req(`/api/requisitions/${prId}/reject`, {
      method: 'POST',
      token: tokens.pmanager,
      body: { reason: 'Deferred to next quarter' }
    });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.json.approval_status, 'REJECTED');

    // Invalid state transition: cannot approve a REJECTED PR
    const reApprove = await req(`/api/requisitions/${prId}/approve`, {
      method: 'POST',
      token: tokens.pmanager
    });
    assert.equal(reApprove.status, 400);
  });

  it('TC-04 through TC-12 & TC-14: End-to-End PR -> RFQ -> PO -> GR -> Stock -> 3-Way Match -> Partial/Full Payment', async () => {
    // 1. Employee creates and submits PR
    const pr = await req('/api/requisitions', {
      method: 'POST',
      token: tokens.employee,
      body: {
        material_id: 'MAT-2002',
        quantity: 10,
        department: 'Engineering',
        required_date: '2026-12-30',
        justification: 'Replenish low-stock 4K monitors'
      }
    });
    const prId = pr.json.requisition_id;

    // 2. Purchase Manager approves PR
    const prApr = await req(`/api/requisitions/${prId}/approve`, { method: 'POST', token: tokens.pmanager });
    assert.equal(prApr.status, 200);

    // 3. Create 2 RFQs and compare & select lowest
    const q1 = await req('/api/rfqs', {
      method: 'POST',
      token: tokens.pmanager,
      body: {
        requisition_id: prId,
        vendor_id: 'VND-1002',
        material_id: 'MAT-2002',
        quantity: 10,
        quoted_price: 30000,
        validity_date: '2026-12-31',
        delivery_time: 5
      }
    });
    const q2 = await req('/api/rfqs', {
      method: 'POST',
      token: tokens.pmanager,
      body: {
        requisition_id: prId,
        vendor_id: 'VND-1009',
        material_id: 'MAT-2002',
        quantity: 10,
        quoted_price: 32000,
        validity_date: '2026-12-31',
        delivery_time: 8
      }
    });
    assert.equal(q1.status, 201);
    assert.equal(q2.status, 201);

    const cmp = await req(`/api/rfqs/compare?requisition_id=${prId}`, { token: tokens.pmanager });
    assert.equal(cmp.json.items[0].rfq_id, q1.json.rfq_id);
    assert.equal(cmp.json.items[0].is_lowest_price, true);

    await req(`/api/rfqs/${q1.json.rfq_id}/select`, { method: 'POST', token: tokens.pmanager });

    // 4. Reject PO creation with ON_HOLD vendor VND-1010
    const badVendorPo = await req('/api/purchase-orders', {
      method: 'POST',
      token: tokens.pmanager,
      body: {
        vendor_id: 'VND-1010',
        material_id: 'MAT-2002',
        quantity: 5,
        unit_price: 30000,
        expected_delivery_date: '2026-12-31'
      }
    });
    assert.equal(badVendorPo.status, 400);

    // Create PO from selected RFQ & approved PR
    const po = await req('/api/purchase-orders', {
      method: 'POST',
      token: tokens.pmanager,
      body: {
        requisition_id: prId,
        rfq_id: q1.json.rfq_id,
        expected_delivery_date: '2026-12-31',
        tax_rate: 18
      }
    });
    assert.equal(po.status, 201);
    assert.equal(po.json.total_amount, 300000);
    assert.equal(po.json.tax_amount, 54000);
    assert.equal(po.json.grand_total, 354000);
    const poId = po.json.po_id;

    // Cannot receive goods before PO approval
    const prematureGr = await req('/api/goods-receipts', {
      method: 'POST',
      token: tokens.imanager,
      body: { po_id: poId, received_quantity: 5, rejected_quantity: 0, warehouse_id: 'WH-BLR-01' }
    });
    assert.equal(prematureGr.status, 400);

    // Approve PO
    const poApr = await req(`/api/purchase-orders/${poId}/approve`, { method: 'POST', token: tokens.pmanager });
    assert.equal(poApr.status, 200);
    assert.equal(poApr.json.po_status, 'APPROVED');

    // Check baseline inventory for MAT-2002 (seed = 8)
    const invBefore = await req('/api/inventory?warehouse_id=WH-BLR-01', { token: tokens.imanager });
    const mat2002Before = invBefore.json.items.find((i) => i.material_id === 'MAT-2002').available_quantity;

    // 5. Post partial GR: received 6, rejected 1 -> accepted 5
    const gr1 = await req('/api/goods-receipts', {
      method: 'POST',
      token: tokens.imanager,
      body: { po_id: poId, received_quantity: 6, rejected_quantity: 1, warehouse_id: 'WH-BLR-01', remarks: '1 scratched panel' }
    });
    assert.equal(gr1.status, 201);
    assert.equal(gr1.json.accepted_quantity, 5);
    assert.equal(gr1.json.inspection_status, 'PARTIAL_REJECT');

    // Verify stock increased ONLY by accepted (5), NOT received (6)
    const invAfter = await req('/api/inventory?warehouse_id=WH-BLR-01', { token: tokens.imanager });
    const mat2002After = invAfter.json.items.find((i) => i.material_id === 'MAT-2002').available_quantity;
    assert.equal(mat2002After, mat2002Before + 5);

    // 6. Excess GR rejected (outstanding = 10 - 6 = 4, trying 5 must fail)
    const excessGr = await req('/api/goods-receipts', {
      method: 'POST',
      token: tokens.imanager,
      body: { po_id: poId, received_quantity: 5, rejected_quantity: 0, warehouse_id: 'WH-BLR-01' }
    });
    assert.equal(excessGr.status, 400);

    // 7. Three-way match mismatch test: invoice for 6 units when accepted GR = 5
    const invMismatch = await req('/api/invoices', {
      method: 'POST',
      token: tokens.apclerk,
      body: {
        vendor_invoice_no: 'VINV-TEST-001',
        po_id: poId,
        invoiced_quantity: 6,
        invoice_amount: 180000
      }
    });
    assert.equal(invMismatch.status, 201);

    // Duplicate invoice number rejected
    const invDup = await req('/api/invoices', {
      method: 'POST',
      token: tokens.apclerk,
      body: {
        vendor_invoice_no: 'VINV-TEST-001',
        po_id: poId,
        invoiced_quantity: 5,
        invoice_amount: 150000
      }
    });
    assert.equal(invDup.status, 409);

    // Verify mismatch invoice -> MISMATCH_REVIEW
    const vMismatch = await req(`/api/invoices/${invMismatch.json.invoice_id}/verify`, {
      method: 'POST',
      token: tokens.apclerk,
      body: {}
    });
    assert.equal(vMismatch.json.verification_status, 'MISMATCH_REVIEW');

    // Payment on MISMATCH_REVIEW invoice must be blocked
    const payBlocked = await req('/api/payments', {
      method: 'POST',
      token: tokens.apclerk,
      body: {
        invoice_id: invMismatch.json.invoice_id,
        payment_amount: 1000,
        payment_method: 'NEFT',
        transaction_reference: 'TXN-BLOCKED-1'
      }
    });
    assert.equal(payBlocked.status, 400);

    // Create matching invoice for accepted 5 units @ 30000 = 150000
    const invGood = await req('/api/invoices', {
      method: 'POST',
      token: tokens.apclerk,
      body: {
        vendor_invoice_no: 'VINV-TEST-002',
        po_id: poId,
        invoiced_quantity: 5,
        invoice_amount: 150000
      }
    });
    const vGood = await req(`/api/invoices/${invGood.json.invoice_id}/verify`, {
      method: 'POST',
      token: tokens.apclerk,
      body: {}
    });
    assert.equal(vGood.json.verification_status, 'VERIFIED');
    // Total with 18% GST = 177000
    assert.equal(vGood.json.total_amount, 177000);

    // Overpayment rejected
    const overPay = await req('/api/payments', {
      method: 'POST',
      token: tokens.apclerk,
      body: {
        invoice_id: invGood.json.invoice_id,
        payment_amount: 200000,
        payment_method: 'RTGS',
        transaction_reference: 'TXN-OVER-1'
      }
    });
    assert.equal(overPay.status, 400);

    // Partial payment (100000)
    const pay1 = await req('/api/payments', {
      method: 'POST',
      token: tokens.apclerk,
      body: {
        invoice_id: invGood.json.invoice_id,
        payment_amount: 100000,
        payment_method: 'NEFT',
        transaction_reference: 'TXN-PART-1'
      }
    });
    assert.equal(pay1.status, 201);

    // Remaining payment (77000)
    const pay2 = await req('/api/payments', {
      method: 'POST',
      token: tokens.apclerk,
      body: {
        invoice_id: invGood.json.invoice_id,
        payment_amount: 77000,
        payment_method: 'RTGS',
        transaction_reference: 'TXN-FULL-2'
      }
    });
    assert.equal(pay2.status, 201);

    const invList = await req('/api/invoices', { token: tokens.apclerk });
    const paidInv = invList.json.items.find((i) => i.invoice_id === invGood.json.invoice_id);
    assert.equal(paidInv.verification_status, 'PAID');
    assert.equal(paidInv.outstanding_amount, 0);
  });

  it('TC-08 & TC-15: Low-stock alert, negative inventory prevention, and CSV report export', async () => {
    const lowStock = await req('/api/reports/low-stock', { token: tokens.imanager });
    assert.equal(lowStock.status, 200);
    assert.ok(lowStock.json.items.length >= 2, 'Seed data must include low-stock items');

    // Attempt to issue more stock than available -> rejected
    const neg = await req('/api/inventory/adjust', {
      method: 'POST',
      token: tokens.imanager,
      body: {
        material_id: 'MAT-2002',
        warehouse_id: 'WH-BLR-01',
        movement_type: 'ISSUE',
        quantity: 99999,
        remarks: 'Negative test'
      }
    });
    assert.equal(neg.status, 400);

    // CSV export check
    const csvRes = await req('/api/reports/vendor-purchasing?format=csv', { token: tokens.pmanager });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.text.includes('vendor_id,vendor_name'));

    // Dashboard KPIs check
    const dash = await req('/api/dashboard', { token: tokens.admin });
    assert.equal(dash.status, 200);
    assert.ok(dash.json.kpis.totalVendors >= 9);
    assert.ok(dash.json.kpis.totalMaterials >= 20);
  });
});
