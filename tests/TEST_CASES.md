# Test Plan & Verification Matrix

## 1. Automated Test Suites
1. **Local Demo Integration Suite (`local-demo/backend/tests/p2p.test.js`)**: Executes real HTTP requests against an in-memory SQLite instance seeded with `sample-data/seed-data.json`.
2. **ABAP Unit Test Suite (`abap-backend/tests/`)**:
   - `ZCL_P2P_TEST_PR_WORKFLOW`: EML tests for PR creation, submission, invalid quantity, approval, and rejection without reason.
   - `ZCL_P2P_TEST_PO_GR_INV`: EML tests for PO calculation, GR stock update, excess GR rejection, and rejected-qty exclusion.
   - `ZCL_P2P_TEST_INVOICE_PAY`: EML tests for 3-way matching, duplicate invoice rejection, partial/full payment, and overpayment prevention.

---

## 2. Functional Test Case Matrix

| Test ID | Scenario | Input / Action | Expected Outcome | Automated Coverage |
|---|---|---|---|---|
| **TC-01** | Successful requisition submission | Employee creates PR (`qty=5`) & submits | PR created in `DRAFT`, transitions to `PENDING_APPROVAL`, unique `PR-YYYY-NNN` assigned | `p2p.test.js`, `ZCL_P2P_TEST_PR_WORKFLOW` |
| **TC-02** | Invalid requisition quantity | Create PR with `quantity=0` or `-5` | Rejected (`400 Bad Request` / RAP `failed`) | `p2p.test.js`, `ZCL_P2P_TEST_PR_WORKFLOW` |
| **TC-03** | PR approval & rejection | PM approves PR; PM rejects PR with/without reason | Approve -> `APPROVED`; Reject without reason fails (`400`); Reject with reason -> `REJECTED` | `p2p.test.js`, `ZCL_P2P_TEST_PR_WORKFLOW` |
| **TC-04** | Purchase Order creation | Create PO from approved PR/selected RFQ; attempt PO with `ON_HOLD` vendor | Tax (`18%`) & Grand Total computed; `ON_HOLD` vendor rejected (`400`) | `p2p.test.js`, `ZCL_P2P_TEST_PO_GR_INV` |
| **TC-05** | Goods Receipt posting | Post GR (`received=6, rejected=1`) against `APPROVED` PO (`qty=10`) | `accepted_quantity=5`, `inspection_status=PARTIAL_REJECT`, PO becomes `PARTIALLY_RECEIVED` | `p2p.test.js`, `ZCL_P2P_TEST_PO_GR_INV` |
| **TC-06** | Excess goods receipt rejection | Attempt GR for `5` when PO outstanding is `4` | Rejected (`400` / RAP `excess_goods_receipt`) | `p2p.test.js`, `ZCL_P2P_TEST_PO_GR_INV` |
| **TC-07** | Stock update accuracy | Compare inventory before and after `GR (recv=6, rej=1)` | Stock increases by `5` (accepted only); `GR_RECEIPT` movement logged | `p2p.test.js`, `ZCL_P2P_TEST_PO_GR_INV` |
| **TC-08** | Low-stock alert & non-negative stock | Query `low-stock` report; attempt stock `ISSUE` > available | Low-stock items flagged; negative stock issue rejected (`400`) | `p2p.test.js` |
| **TC-09** | Duplicate invoice rejection | Submit invoice with existing `vendor_invoice_no` | Rejected (`409 Conflict` / RAP `duplicate_invoice`) | `p2p.test.js`, `ZCL_P2P_TEST_INVOICE_PAY` |
| **TC-10** | Three-way matching | Verify invoice (`qty=6`) when accepted GR is `5`; verify invoice (`qty=5`) | First flagged `MISMATCH_REVIEW` with reason; second becomes `VERIFIED` | `p2p.test.js`, `ZCL_P2P_TEST_INVOICE_PAY` |
| **TC-11** | Partial payment | Pay `100,000` on `177,000` verified invoice | Payment `RECORDED`; invoice status becomes `PARTIALLY_PAID`, balance `77,000` | `p2p.test.js`, `ZCL_P2P_TEST_INVOICE_PAY` |
| **TC-12** | Full payment & overpayment block | Attempt `200,000` overpayment; then pay exact remaining `77,000` | Overpayment rejected (`400`); exact payment sets invoice to `PAID`, balance `0` | `p2p.test.js`, `ZCL_P2P_TEST_INVOICE_PAY` |
| **TC-13** | Unauthorized access | Employee calls `/api/requisitions/:id/approve` | Backend returns `403 Forbidden` | `p2p.test.js`, `ZCL_P2P_AUTH` |
| **TC-14** | Invalid transaction status | Approve `REJECTED` PR; GR on unapproved PO; pay `MISMATCH_REVIEW` invoice | All invalid state transitions blocked (`400`) | `p2p.test.js` |
