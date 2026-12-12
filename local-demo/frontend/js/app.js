import { api, getSavedUser, getToken, saveSession, clearSession } from './api.js';
import { formatCurrency, renderBarChart, renderHorizontalProgress } from './charts.js';

const PAGES = [
  { id: 'dashboard', group: 'Overview', label: 'Main Dashboard', roles: ['ADMIN', 'PURCHASE_MANAGER', 'INVENTORY_MANAGER', 'ACCOUNTS_PAYABLE', 'EMPLOYEE'] },
  { id: 'vendors', group: 'Master Data', label: 'Vendor Management', roles: ['ADMIN', 'PURCHASE_MANAGER', 'ACCOUNTS_PAYABLE', 'EMPLOYEE'] },
  { id: 'materials', group: 'Master Data', label: 'Material Management', roles: ['ADMIN', 'PURCHASE_MANAGER', 'INVENTORY_MANAGER', 'EMPLOYEE'] },
  { id: 'requisitions', group: 'Procurement', label: 'Purchase Requisition', roles: ['ADMIN', 'EMPLOYEE', 'PURCHASE_MANAGER'] },
  { id: 'approvals', group: 'Procurement', label: 'Requisition Approval', roles: ['ADMIN', 'PURCHASE_MANAGER'] },
  { id: 'rfqs', group: 'Procurement', label: 'RFQ Management', roles: ['ADMIN', 'PURCHASE_MANAGER'] },
  { id: 'compare', group: 'Procurement', label: 'Quotation Comparison', roles: ['ADMIN', 'PURCHASE_MANAGER'] },
  { id: 'purchase-orders', group: 'Procurement', label: 'Purchase Order Mgmt', roles: ['ADMIN', 'PURCHASE_MANAGER', 'INVENTORY_MANAGER', 'ACCOUNTS_PAYABLE'] },
  { id: 'goods-receipts', group: 'Warehouse & Stock', label: 'Goods Receipt', roles: ['ADMIN', 'INVENTORY_MANAGER', 'PURCHASE_MANAGER'] },
  { id: 'inventory', group: 'Warehouse & Stock', label: 'Inventory Dashboard', roles: ['ADMIN', 'INVENTORY_MANAGER', 'PURCHASE_MANAGER'] },
  { id: 'stock-movements', group: 'Warehouse & Stock', label: 'Stock Movement History', roles: ['ADMIN', 'INVENTORY_MANAGER'] },
  { id: 'invoices', group: 'Finance & AP', label: 'Invoice Verification', roles: ['ADMIN', 'ACCOUNTS_PAYABLE', 'PURCHASE_MANAGER'] },
  { id: 'payments', group: 'Finance & AP', label: 'Payment Management', roles: ['ADMIN', 'ACCOUNTS_PAYABLE'] },
  { id: 'reports', group: 'Analytics & Admin', label: 'Procurement Reports', roles: ['ADMIN', 'PURCHASE_MANAGER', 'INVENTORY_MANAGER', 'ACCOUNTS_PAYABLE'] },
  { id: 'users', group: 'Analytics & Admin', label: 'User Management', roles: ['ADMIN'] }
];

const state = {
  user: null,
  currentPage: 'dashboard',
  badgeCounts: { pendingPr: 0, lowStock: 0, pendingInv: 0 }
};

const $ = (id) => document.getElementById(id);

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

function setLoading(flag) {
  $('page-loading').classList.toggle('hidden', !flag);
}

function openModal(title, html, onMount) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = html;
  $('modal-backdrop').classList.remove('hidden');
  if (onMount) onMount();
}

function closeModal() {
  $('modal-backdrop').classList.add('hidden');
  $('modal-body').innerHTML = '';
}

function confirmDialog(title, message, onConfirm) {
  openModal(
    title,
    `<p>${escapeHtml(message)}</p>
     <div class="actions-row" style="justify-content:flex-end;margin-top:16px">
       <button class="btn btn-secondary" id="cfm-cancel">Cancel</button>
       <button class="btn btn-primary" id="cfm-ok">Confirm</button>
     </div>`,
    () => {
      $('cfm-cancel').onclick = closeModal;
      $('cfm-ok').onclick = async () => {
        closeModal();
        await onConfirm();
      };
    }
  );
}

function statusBadge(status) {
  const s = String(status || '').toUpperCase();
  const map = {
    ACTIVE: 'success', APPROVED: 'success', PASSED: 'success', PAID: 'success',
    VERIFIED: 'success', SELECTED: 'success', CLEARED: 'success', FULLY_RECEIVED: 'success', ADEQUATE: 'success',
    PENDING_APPROVAL: 'warning', PENDING_VERIFICATION: 'warning', PARTIALLY_RECEIVED: 'warning',
    PARTIALLY_PAID: 'warning', PARTIAL_REJECT: 'warning', QUOTED: 'info', OPEN: 'info',
    PO_CREATED: 'info', RECORDED: 'info', DRAFT: 'neutral',
    REJECTED: 'danger', MISMATCH_REVIEW: 'danger', LOW_STOCK: 'danger', ON_HOLD: 'danger', FAILED: 'danger', INACTIVE: 'neutral'
  };
  const cls = map[s] || 'neutral';
  return `<span class="badge badge-${cls}">${escapeHtml(s)}</span>`;
}

function hasRole(...roles) {
  if (!state.user) return false;
  return state.user.role === 'ADMIN' || roles.includes(state.user.role);
}

// Reusable Sortable & Paginated Table Renderer
function renderDataTable(container, { columns, rows, pageSize = 8, emptyText = 'No records found.', rowClass }) {
  let sortKey = null;
  let sortAsc = true;
  let page = 1;

  function draw() {
    let sorted = [...rows];
    if (sortKey) {
      sorted.sort((a, b) => {
        const av = a[sortKey] ?? '';
        const bv = b[sortKey] ?? '';
        const cmp = typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv), undefined, { numeric: true });
        return sortAsc ? cmp : -cmp;
      });
    }
    const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
    if (page > totalPages) page = totalPages;
    const slice = sorted.slice((page - 1) * pageSize, page * pageSize);

    if (sorted.length === 0) {
      container.innerHTML = `<p class="muted" style="padding:14px 0">${escapeHtml(emptyText)}</p>`;
      return;
    }

    container.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              ${columns.map((c) => `<th data-sort="${c.key || ''}">${escapeHtml(c.label)}${sortKey === c.key ? (sortAsc ? ' ▲' : ' ▼') : ''}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${slice.map((r, idx) => `
              <tr class="${rowClass ? rowClass(r) : ''}">
                ${columns.map((c) => `<td>${c.render ? c.render(r, idx) : escapeHtml(r[c.key])}</td>`).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="pagination">
        <span>Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, sorted.length)} of ${sorted.length} records</span>
        <div class="actions-row">
          <button class="btn btn-secondary btn-sm" id="pg-prev" ${page <= 1 ? 'disabled' : ''}>Prev</button>
          <span>Page ${page} / ${totalPages}</span>
          <button class="btn btn-secondary btn-sm" id="pg-next" ${page >= totalPages ? 'disabled' : ''}>Next</button>
        </div>
      </div>
    `;

    container.querySelectorAll('th[data-sort]').forEach((th) => {
      const k = th.dataset.sort;
      if (!k) return;
      th.onclick = () => {
        if (sortKey === k) sortAsc = !sortAsc;
        else { sortKey = k; sortAsc = true; }
        draw();
      };
    });
    const prev = container.querySelector('#pg-prev');
    const next = container.querySelector('#pg-next');
    if (prev) prev.onclick = () => { page--; draw(); };
    if (next) next.onclick = () => { page++; draw(); };
  }

  draw();
}

function renderSidebar() {
  const nav = $('sidebar-nav');
  const visible = PAGES.filter((p) => p.roles.includes(state.user.role));
  const groups = [...new Set(visible.map((p) => p.group))];

  nav.innerHTML = groups.map((g) => `
    <div class="nav-group-label">${escapeHtml(g)}</div>
    ${visible.filter((p) => p.group === g).map((p) => {
      let badge = '';
      if (p.id === 'approvals' && state.badgeCounts.pendingPr > 0) badge = `<span class="nav-badge">${state.badgeCounts.pendingPr}</span>`;
      if (p.id === 'inventory' && state.badgeCounts.lowStock > 0) badge = `<span class="nav-badge">${state.badgeCounts.lowStock}</span>`;
      if (p.id === 'invoices' && state.badgeCounts.pendingInv > 0) badge = `<span class="nav-badge">${state.badgeCounts.pendingInv}</span>`;
      return `<button class="nav-item ${state.currentPage === p.id ? 'active' : ''}" data-page="${p.id}">
        <span>${escapeHtml(p.label)}</span>${badge}
      </button>`;
    }).join('')}
  `).join('');

  nav.querySelectorAll('.nav-item').forEach((btn) => {
    btn.onclick = () => navigate(btn.dataset.page);
  });
}

async function refreshBadges() {
  try {
    const dash = await api('/api/dashboard');
    state.badgeCounts = {
      pendingPr: dash.kpis.pendingRequisitions,
      lowStock: dash.kpis.lowStockItems,
      pendingInv: dash.kpis.pendingInvoices
    };
    renderSidebar();
  } catch { /* ignore */ }
}

async function navigate(pageId) {
  const allowed = PAGES.find((p) => p.id === pageId && p.roles.includes(state.user.role));
  state.currentPage = allowed ? pageId : 'dashboard';
  renderSidebar();
  const container = $('page-container');
  setLoading(true);
  try {
    await PAGE_RENDERERS[state.currentPage](container);
  } catch (err) {
    container.innerHTML = `<div class="alert-error">${escapeHtml(err.message)}</div>`;
    toast(err.message, 'error');
  } finally {
    setLoading(false);
  }
}

function triggerPrint(html) {
  const printArea = $('print-area');
  printArea.innerHTML = html;
  printArea.classList.remove('hidden');
  window.print();
  printArea.classList.add('hidden');
}

// ============================================================================
// PAGE 2: MAIN DASHBOARD
// ============================================================================
async function renderDashboard(el) {
  const data = await api('/api/dashboard');
  const k = data.kpis;
  state.badgeCounts = { pendingPr: k.pendingRequisitions, lowStock: k.lowStockItems, pendingInv: k.pendingInvoices };
  renderSidebar();

  el.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Enterprise Procurement Overview</h2>
        <p>Live metrics aggregated from SQLite operational tables (local simulation of SAP CDS Analytical Views)</p>
      </div>
      <div class="actions-row">
        <button class="btn btn-secondary" id="dash-refresh">Refresh KPIs</button>
      </div>
    </div>

    ${data.lowStockAlerts.length > 0 ? `
      <div class="alert-warn">
        <strong>Reorder Alert:</strong> ${data.lowStockAlerts.length} material(s) at or below reorder threshold:
        ${data.lowStockAlerts.map((a) => `<code>${escapeHtml(a.material_id)} (${a.available_quantity}/${a.reorder_level} ${a.uom})</code>`).join(' ')}
      </div>
    ` : ''}

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Active Vendors</div><div class="kpi-value">${k.totalVendors}</div><div class="kpi-sub">Approved supplier master</div></div>
      <div class="kpi-card"><div class="kpi-label">Active Materials</div><div class="kpi-value">${k.totalMaterials}</div><div class="kpi-sub">Catalog SKUs</div></div>
      <div class="kpi-card warn"><div class="kpi-label">Pending Requisitions</div><div class="kpi-value">${k.pendingRequisitions}</div><div class="kpi-sub">Awaiting manager approval</div></div>
      <div class="kpi-card success"><div class="kpi-label">Approved / Active POs</div><div class="kpi-value">${k.approvedPurchaseOrders}</div><div class="kpi-sub">Procurement commitments</div></div>
      <div class="kpi-card"><div class="kpi-label">Total Purchase Value</div><div class="kpi-value">${formatCurrency(k.totalPurchaseValue)}</div><div class="kpi-sub">Gross PO value incl. GST</div></div>
      <div class="kpi-card success"><div class="kpi-label">Current Inventory Value</div><div class="kpi-value">${formatCurrency(k.currentInventoryValue)}</div><div class="kpi-sub">Across 4 warehouses</div></div>
      <div class="kpi-card danger"><div class="kpi-label">Low Stock Items</div><div class="kpi-value">${k.lowStockItems}</div><div class="kpi-sub">Reorder alerts triggered</div></div>
      <div class="kpi-card warn"><div class="kpi-label">Pending / Flagged Invoices</div><div class="kpi-value">${k.pendingInvoices}</div><div class="kpi-sub">3-Way Match queue</div></div>
      <div class="kpi-card danger"><div class="kpi-label">Outstanding Payments</div><div class="kpi-value">${formatCurrency(k.outstandingPayments)}</div><div class="kpi-sub">Unsettled AP balance</div></div>
    </div>

    <div class="charts-grid">
      <div class="card">
        <div class="card-title">Monthly Procurement Expenditure</div>
        <div id="chart-monthly"></div>
      </div>
      <div class="card">
        <div class="card-title">Inventory Valuation by Warehouse</div>
        <div id="chart-warehouse"></div>
      </div>
      <div class="card">
        <div class="card-title">Top Vendor Spend &amp; Performance</div>
        <div id="chart-vendor"></div>
      </div>
      <div class="card">
        <div class="card-title">Purchase Order Status Distribution</div>
        <div id="chart-po-status"></div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">Recent Transactional Audit Log</div>
      <div id="dash-audit"></div>
    </div>
  `;

  $('dash-refresh').onclick = () => navigate('dashboard');

  renderBarChart($('chart-monthly'), data.monthlySpend, {
    labelKey: 'month',
    valueKey: 'total_spend',
    formatVal: (v) => '₹' + Math.round(v / 1000) + 'k'
  });
  renderBarChart($('chart-warehouse'), data.inventoryByWarehouse, {
    labelKey: 'warehouse_id',
    valueKey: 'stock_value',
    color: '#188918',
    formatVal: (v) => '₹' + Math.round(v / 1000) + 'k'
  });
  renderHorizontalProgress($('chart-vendor'), data.vendorPerformance.slice(0, 6), {
    labelKey: 'vendor_name',
    valueKey: 'total_spend',
    subKey: 'po_count',
    formatVal: formatCurrency
  });
  renderHorizontalProgress($('chart-po-status'), data.poStatusDistribution, {
    labelKey: 'status',
    valueKey: 'value',
    subKey: 'count',
    formatVal: formatCurrency
  });

  renderDataTable($('dash-audit'), {
    columns: [
      { key: 'created_at', label: 'Timestamp' },
      { key: 'entity_type', label: 'Entity' },
      { key: 'entity_id', label: 'Document ID' },
      { key: 'action', label: 'Action', render: (r) => statusBadge(r.action) },
      { key: 'actor_id', label: 'User' },
      { key: 'actor_role', label: 'Role' },
      { key: 'details', label: 'Details' }
    ],
    rows: data.recentAudit,
    pageSize: 6,
    emptyText: 'No new transactions logged in this session yet.'
  });
}

// ============================================================================
// PAGE 3: VENDOR MANAGEMENT
// ============================================================================
async function renderVendors(el) {
  const canEdit = hasRole('PURCHASE_MANAGER');
  el.innerHTML = `
    <div class="page-header">
      <div><h2>Vendor Master Management</h2><p>Manage supplier profiles, GST registrations, payment terms, and procurement eligibility</p></div>
      ${canEdit ? `<button class="btn btn-primary" id="add-vendor-btn">+ New Vendor</button>` : ''}
    </div>
    <div class="card">
      <div class="toolbar">
        <input id="vnd-search" type="search" placeholder="Search vendor ID, name, or city..." />
        <select id="vnd-status">
          <option value="">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="ON_HOLD">ON_HOLD</option>
          <option value="INACTIVE">INACTIVE</option>
        </select>
      </div>
      <div id="vnd-table"></div>
    </div>
  `;

  async function load() {
    const search = $('vnd-search').value.trim();
    const status = $('vnd-status').value;
    const qs = new URLSearchParams({ ...(search && { search }), ...(status && { status }) });
    const { items } = await api(`/api/vendors?${qs}`);
    renderDataTable($('vnd-table'), {
      columns: [
        { key: 'vendor_id', label: 'Vendor ID' },
        { key: 'vendor_name', label: 'Vendor Name' },
        { key: 'contact_person', label: 'Contact' },
        { key: 'city', label: 'City' },
        { key: 'gst_number', label: 'GSTIN' },
        { key: 'payment_terms', label: 'Terms' },
        { key: 'vendor_status', label: 'Status', render: (r) => statusBadge(r.vendor_status) },
        ...(canEdit ? [{
          key: '',
          label: 'Actions',
          render: (r) => `<button class="btn btn-secondary btn-sm" data-edit="${r.vendor_id}">Edit</button>`
        }] : [])
      ],
      rows: items
    });
    el.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.onclick = () => showVendorModal(items.find((v) => v.vendor_id === btn.dataset.edit));
    });
  }

  function showVendorModal(vendor = null) {
    openModal(vendor ? `Edit Vendor ${vendor.vendor_id}` : 'Create New Vendor', `
      <form id="vnd-form" class="form-stack">
        <div class="form-grid">
          <div class="field"><label>Vendor Name *</label><input name="vendor_name" required value="${escapeHtml(vendor?.vendor_name || '')}" /></div>
          <div class="field"><label>Contact Person</label><input name="contact_person" value="${escapeHtml(vendor?.contact_person || '')}" /></div>
          <div class="field"><label>Email *</label><input name="email" type="email" required value="${escapeHtml(vendor?.email || '')}" /></div>
          <div class="field"><label>Phone</label><input name="phone" value="${escapeHtml(vendor?.phone || '')}" /></div>
          <div class="field"><label>City</label><input name="city" value="${escapeHtml(vendor?.city || '')}" /></div>
          <div class="field"><label>GST Number *</label><input name="gst_number" required value="${escapeHtml(vendor?.gst_number || '')}" /></div>
          <div class="field"><label>Payment Terms *</label>
            <select name="payment_terms">
              ${['NET15', 'NET30', 'NET45', 'NET60', 'IMMEDIATE'].map((t) => `<option ${vendor?.payment_terms === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Status</label>
            <select name="vendor_status">
              ${['ACTIVE', 'ON_HOLD', 'INACTIVE'].map((s) => `<option ${vendor?.vendor_status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field"><label>Address</label><input name="address" value="${escapeHtml(vendor?.address || '')}" /></div>
        <div class="actions-row" style="justify-content:flex-end">
          <button type="button" class="btn btn-secondary" id="vnd-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">${vendor ? 'Save Changes' : 'Create Vendor'}</button>
        </div>
      </form>
    `, () => {
      $('vnd-cancel').onclick = closeModal;
      $('vnd-form').onsubmit = async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (vendor) await api(`/api/vendors/${vendor.vendor_id}`, { method: 'PUT', body });
          else await api('/api/vendors', { method: 'POST', body });
          toast(`Vendor ${vendor ? 'updated' : 'created'} successfully.`, 'success');
          closeModal();
          load();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  $('vnd-search').oninput = load;
  $('vnd-status').onchange = load;
  if ($('add-vendor-btn')) $('add-vendor-btn').onclick = () => showVendorModal();
  await load();
}

// ============================================================================
// PAGE 4: MATERIAL MANAGEMENT
// ============================================================================
async function renderMaterials(el) {
  const canEdit = hasRole('PURCHASE_MANAGER', 'INVENTORY_MANAGER');
  const { items: warehouses } = await api('/api/warehouses');

  el.innerHTML = `
    <div class="page-header">
      <div><h2>Material &amp; Product Master</h2><p>Manage catalog materials, reorder thresholds, unit prices, and primary warehouses</p></div>
      ${canEdit ? `<button class="btn btn-primary" id="add-mat-btn">+ New Material</button>` : ''}
    </div>
    <div class="card">
      <div class="toolbar">
        <input id="mat-search" type="search" placeholder="Search material ID or name..." />
        <select id="mat-wh">
          <option value="">All Warehouses</option>
          ${warehouses.map((w) => `<option value="${w.warehouse_id}">${w.warehouse_id} - ${escapeHtml(w.warehouse_name)}</option>`).join('')}
        </select>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px"><input type="checkbox" id="mat-low" /> Low Stock Only</label>
      </div>
      <div id="mat-table"></div>
    </div>
  `;

  async function load() {
    const qs = new URLSearchParams();
    if ($('mat-search').value.trim()) qs.set('search', $('mat-search').value.trim());
    if ($('mat-wh').value) qs.set('warehouse_id', $('mat-wh').value);
    if ($('mat-low').checked) qs.set('low_stock', 'true');
    const { items } = await api(`/api/materials?${qs}`);

    renderDataTable($('mat-table'), {
      columns: [
        { key: 'material_id', label: 'Material ID' },
        { key: 'material_name', label: 'Name' },
        { key: 'material_category', label: 'Category' },
        { key: 'unit_price', label: 'Unit Price', render: (r) => `${formatCurrency(r.unit_price)} / ${r.uom}` },
        { key: 'current_stock', label: 'Stock', render: (r) => `${r.current_stock} ${r.uom}` },
        { key: 'reorder_level', label: 'Reorder Lvl', render: (r) => `${r.reorder_level} ${r.uom}` },
        { key: 'warehouse_id', label: 'Warehouse' },
        { key: 'is_low_stock', label: 'Health', render: (r) => r.is_low_stock ? statusBadge('LOW_STOCK') : statusBadge('ADEQUATE') },
        ...(canEdit ? [{ key: '', label: 'Action', render: (r) => `<button class="btn btn-secondary btn-sm" data-edit="${r.material_id}">Edit</button>` }] : [])
      ],
      rows: items,
      rowClass: (r) => (r.is_low_stock ? 'row-alert' : '')
    });
    el.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.onclick = () => showMatModal(items.find((m) => m.material_id === btn.dataset.edit));
    });
  }

  function showMatModal(mat = null) {
    openModal(mat ? `Edit Material ${mat.material_id}` : 'Add Material', `
      <form id="mat-form" class="form-stack">
        <div class="form-grid">
          <div class="field"><label>Material Name *</label><input name="material_name" required value="${escapeHtml(mat?.material_name || '')}" /></div>
          <div class="field"><label>Category *</label><input name="material_category" required value="${escapeHtml(mat?.material_category || 'IT Hardware')}" /></div>
          <div class="field"><label>UOM *</label><input name="uom" required value="${escapeHtml(mat?.uom || 'EA')}" /></div>
          <div class="field"><label>Unit Price (INR) *</label><input name="unit_price" type="number" step="0.01" min="0" required value="${mat?.unit_price ?? ''}" /></div>
          <div class="field"><label>Reorder Level *</label><input name="reorder_level" type="number" min="0" required value="${mat?.reorder_level ?? 10}" /></div>
          ${!mat ? `<div class="field"><label>Initial Stock</label><input name="current_stock" type="number" min="0" value="0" /></div>` : ''}
          <div class="field"><label>Warehouse *</label>
            <select name="warehouse_id">
              ${warehouses.map((w) => `<option value="${w.warehouse_id}" ${mat?.warehouse_id === w.warehouse_id ? 'selected' : ''}>${w.warehouse_id} - ${escapeHtml(w.warehouse_name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field"><label>Description</label><textarea name="description" rows="2">${escapeHtml(mat?.description || '')}</textarea></div>
        <div class="actions-row" style="justify-content:flex-end">
          <button type="button" class="btn btn-secondary" id="mat-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">${mat ? 'Update Material' : 'Create Material'}</button>
        </div>
      </form>
    `, () => {
      $('mat-cancel').onclick = closeModal;
      $('mat-form').onsubmit = async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (mat) await api(`/api/materials/${mat.material_id}`, { method: 'PUT', body });
          else await api('/api/materials', { method: 'POST', body });
          toast(`Material ${mat ? 'updated' : 'created'} successfully.`, 'success');
          closeModal();
          load();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  $('mat-search').oninput = load;
  $('mat-wh').onchange = load;
  $('mat-low').onchange = load;
  if ($('add-mat-btn')) $('add-mat-btn').onclick = () => showMatModal();
  await load();
}

// ============================================================================
// PAGE 5: PURCHASE REQUISITION
// ============================================================================
async function renderRequisitions(el) {
  const { items: materials } = await api('/api/materials');
  el.innerHTML = `
    <div class="page-header">
      <div><h2>Purchase Requisitions</h2><p>Create material purchase requests, track approval workflow, and submit drafts</p></div>
      <button class="btn btn-primary" id="new-pr-btn">+ Create Requisition</button>
    </div>
    <div class="card">
      <div class="toolbar">
        <select id="pr-status-filter">
          <option value="">All Statuses</option>
          <option value="DRAFT">DRAFT</option>
          <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
          <option value="PO_CREATED">PO_CREATED</option>
        </select>
      </div>
      <div id="pr-table"></div>
    </div>
  `;

  async function load() {
    const status = $('pr-status-filter').value;
    const { items } = await api(`/api/requisitions${status ? `?status=${status}` : ''}`);
    renderDataTable($('pr-table'), {
      columns: [
        { key: 'requisition_id', label: 'PR ID' },
        { key: 'requester_name', label: 'Requester' },
        { key: 'material_name', label: 'Material' },
        { key: 'quantity', label: 'Qty', render: (r) => `${r.quantity} ${r.uom}` },
        { key: 'estimated_price', label: 'Est. Value', render: (r) => formatCurrency(r.estimated_price) },
        { key: 'department', label: 'Department' },
        { key: 'required_date', label: 'Required By' },
        { key: 'approval_status', label: 'Status', render: (r) => statusBadge(r.approval_status) },
        { key: 'rejection_reason', label: 'Remarks / Reason', render: (r) => escapeHtml(r.rejection_reason || r.justification) },
        {
          key: '',
          label: 'Actions',
          render: (r) => r.approval_status === 'DRAFT'
            ? `<button class="btn btn-primary btn-sm" data-submit="${r.requisition_id}">Submit</button>`
            : '-'
        }
      ],
      rows: items
    });

    el.querySelectorAll('[data-submit]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await api(`/api/requisitions/${btn.dataset.submit}/submit`, { method: 'POST' });
          toast('Requisition submitted for approval.', 'success');
          load();
          refreshBadges();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  $('new-pr-btn').onclick = () => {
    openModal('Create Purchase Requisition', `
      <form id="pr-form" class="form-stack">
        <div class="field"><label>Material *</label>
          <select name="material_id" id="pr-mat" required>
            ${materials.map((m) => `<option value="${m.material_id}" data-price="${m.unit_price}">${m.material_id} - ${escapeHtml(m.material_name)} (${formatCurrency(m.unit_price)}/${m.uom})</option>`).join('')}
          </select>
        </div>
        <div class="form-grid">
          <div class="field"><label>Quantity *</label><input name="quantity" id="pr-qty" type="number" min="1" required value="5" /></div>
          <div class="field"><label>Estimated Price</label><input id="pr-est" readonly /></div>
          <div class="field"><label>Department *</label><input name="department" required value="${escapeHtml(state.user.department)}" /></div>
          <div class="field"><label>Required Date *</label><input name="required_date" type="date" required value="2026-12-30" /></div>
        </div>
        <div class="field"><label>Business Justification *</label><textarea name="justification" rows="2" required placeholder="Explain operational need..."></textarea></div>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px"><input type="checkbox" id="pr-submit-now" checked /> Submit immediately for Manager Approval</label>
        <div class="actions-row" style="justify-content:flex-end">
          <button type="button" class="btn btn-secondary" id="pr-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Create Requisition</button>
        </div>
      </form>
    `, () => {
      const updateEst = () => {
        const opt = $('pr-mat').selectedOptions[0];
        const price = Number(opt?.dataset.price || 0);
        const qty = Number($('pr-qty').value || 0);
        $('pr-est').value = formatCurrency(price * qty);
      };
      $('pr-mat').onchange = updateEst;
      $('pr-qty').oninput = updateEst;
      updateEst();
      $('pr-cancel').onclick = closeModal;
      $('pr-form').onsubmit = async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target).entries());
        body.submit_immediately = $('pr-submit-now').checked;
        try {
          await api('/api/requisitions', { method: 'POST', body });
          toast('Purchase Requisition created.', 'success');
          closeModal();
          load();
          refreshBadges();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  };

  $('pr-status-filter').onchange = load;
  await load();
}

// ============================================================================
// PAGE 6: REQUISITION APPROVAL
// ============================================================================
async function renderApprovals(el) {
  el.innerHTML = `
    <div class="page-header">
      <div><h2>Requisition Approval Queue</h2><p>Approve or reject pending requisitions; convert approved requisitions into Purchase Orders</p></div>
    </div>
    <div class="card">
      <div class="card-title">Pending Approval Queue</div>
      <div id="apr-pending-table"></div>
    </div>
    <div class="card">
      <div class="card-title">Approved Requisitions Ready for PO / RFQ</div>
      <div id="apr-approved-table"></div>
    </div>
  `;

  async function load() {
    const [pendingRes, approvedRes, vndRes] = await Promise.all([
      api('/api/requisitions?status=PENDING_APPROVAL'),
      api('/api/requisitions?status=APPROVED'),
      api('/api/vendors?status=ACTIVE')
    ]);

    renderDataTable($('apr-pending-table'), {
      columns: [
        { key: 'requisition_id', label: 'PR ID' },
        { key: 'requester_name', label: 'Requester' },
        { key: 'material_name', label: 'Material' },
        { key: 'quantity', label: 'Qty', render: (r) => `${r.quantity} ${r.uom}` },
        { key: 'estimated_price', label: 'Est. Value', render: (r) => formatCurrency(r.estimated_price) },
        { key: 'justification', label: 'Justification' },
        {
          key: '',
          label: 'Decision',
          render: (r) => `
            <div class="actions-row">
              <button class="btn btn-success btn-sm" data-apr="${r.requisition_id}">Approve</button>
              <button class="btn btn-danger btn-sm" data-rej="${r.requisition_id}">Reject</button>
            </div>`
        }
      ],
      rows: pendingRes.items,
      emptyText: 'No pending requisitions.'
    });

    renderDataTable($('apr-approved-table'), {
      columns: [
        { key: 'requisition_id', label: 'PR ID' },
        { key: 'material_name', label: 'Material' },
        { key: 'quantity', label: 'Qty', render: (r) => `${r.quantity} ${r.uom}` },
        { key: 'estimated_price', label: 'Est. Value', render: (r) => formatCurrency(r.estimated_price) },
        { key: 'approved_at', label: 'Approved Date' },
        {
          key: '',
          label: 'Next Step',
          render: (r) => `<button class="btn btn-primary btn-sm" data-mkpo="${r.requisition_id}">Create PO</button>`
        }
      ],
      rows: approvedRes.items,
      emptyText: 'No approved requisitions waiting for PO.'
    });

    el.querySelectorAll('[data-apr]').forEach((btn) => {
      btn.onclick = () => confirmDialog('Approve Requisition', `Approve ${btn.dataset.apr} for procurement?`, async () => {
        try {
          await api(`/api/requisitions/${btn.dataset.apr}/approve`, { method: 'POST' });
          toast(`${btn.dataset.apr} approved.`, 'success');
          load();
          refreshBadges();
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    el.querySelectorAll('[data-rej]').forEach((btn) => {
      btn.onclick = () => openModal(`Reject ${btn.dataset.rej}`, `
        <form id="rej-form" class="form-stack">
          <div class="field"><label>Rejection Reason (Mandatory) *</label><textarea name="reason" required rows="3"></textarea></div>
          <div class="actions-row" style="justify-content:flex-end">
            <button type="button" class="btn btn-secondary" id="rej-cancel">Cancel</button>
            <button type="submit" class="btn btn-danger">Confirm Rejection</button>
          </div>
        </form>
      `, () => {
        $('rej-cancel').onclick = closeModal;
        $('rej-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api(`/api/requisitions/${btn.dataset.rej}/reject`, {
              method: 'POST',
              body: { reason: new FormData(e.target).get('reason') }
            });
            toast(`${btn.dataset.rej} rejected.`, 'success');
            closeModal();
            load();
            refreshBadges();
          } catch (err) { toast(err.message, 'error'); }
        };
      });
    });

    el.querySelectorAll('[data-mkpo]').forEach((btn) => {
      const pr = approvedRes.items.find((x) => x.requisition_id === btn.dataset.mkpo);
      btn.onclick = () => openModal(`Convert ${pr.requisition_id} to Purchase Order`, `
        <form id="mkpo-form" class="form-stack">
          <p class="muted">Material: <strong>${escapeHtml(pr.material_name)}</strong> (${pr.quantity} ${pr.uom})</p>
          <div class="field"><label>Select Active Vendor *</label>
            <select name="vendor_id" required>
              ${vndRes.items.map((v) => `<option value="${v.vendor_id}">${v.vendor_id} - ${escapeHtml(v.vendor_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-grid">
            <div class="field"><label>Unit Price *</label><input name="unit_price" type="number" step="0.01" required value="${pr.unit_price}" /></div>
            <div class="field"><label>Tax Rate (%)</label><input name="tax_rate" type="number" step="0.1" value="18" /></div>
            <div class="field"><label>Expected Delivery *</label><input name="expected_delivery_date" type="date" required value="2026-12-31" /></div>
          </div>
          <div class="actions-row" style="justify-content:flex-end">
            <button type="button" class="btn btn-secondary" id="mkpo-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">Generate Purchase Order</button>
          </div>
        </form>
      `, () => {
        $('mkpo-cancel').onclick = closeModal;
        $('mkpo-form').onsubmit = async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.target).entries());
          try {
            const po = await api('/api/purchase-orders', {
              method: 'POST',
              body: { requisition_id: pr.requisition_id, material_id: pr.material_id, quantity: pr.quantity, ...f }
            });
            toast(`Purchase Order ${po.po_id} created.`, 'success');
            closeModal();
            load();
          } catch (err) { toast(err.message, 'error'); }
        };
      });
    });
  }

  await load();
}

// ============================================================================
// PAGE 7: RFQ MANAGEMENT
// ============================================================================
async function renderRfqs(el) {
  const [prs, vendors, materials] = await Promise.all([
    api('/api/requisitions?status=APPROVED'),
    api('/api/vendors?status=ACTIVE'),
    api('/api/materials')
  ]);

  el.innerHTML = `
    <div class="page-header">
      <div><h2>Request for Quotation (RFQ) Management</h2><p>Record vendor quotes against approved requisitions or direct procurement needs</p></div>
      <button class="btn btn-primary" id="new-rfq-btn">+ Record Vendor Quotation</button>
    </div>
    <div class="card">
      <div id="rfq-table"></div>
    </div>
  `;

  async function load() {
    const { items } = await api('/api/rfqs');
    renderDataTable($('rfq-table'), {
      columns: [
        { key: 'rfq_id', label: 'RFQ ID' },
        { key: 'requisition_id', label: 'PR Ref', render: (r) => escapeHtml(r.requisition_id || 'Direct') },
        { key: 'vendor_name', label: 'Vendor' },
        { key: 'material_name', label: 'Material' },
        { key: 'quantity', label: 'Qty', render: (r) => `${r.quantity} ${r.uom}` },
        { key: 'quoted_price', label: 'Quoted Price', render: (r) => formatCurrency(r.quoted_price) },
        { key: 'delivery_time', label: 'Lead Time', render: (r) => `${r.delivery_time} days` },
        { key: 'validity_date', label: 'Valid Until' },
        { key: 'quotation_status', label: 'Status', render: (r) => statusBadge(r.quotation_status) }
      ],
      rows: items
    });
  }

  $('new-rfq-btn').onclick = () => {
    openModal('Record RFQ / Vendor Quotation', `
      <form id="rfq-form" class="form-stack">
        <div class="form-grid">
          <div class="field"><label>Approved PR (Optional)</label>
            <select name="requisition_id" id="rfq-pr">
              <option value="">-- Direct RFQ --</option>
              ${prs.items.map((p) => `<option value="${p.requisition_id}" data-mat="${p.material_id}" data-qty="${p.quantity}">${p.requisition_id} (${escapeHtml(p.material_name)})</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Vendor *</label>
            <select name="vendor_id" required>
              ${vendors.items.map((v) => `<option value="${v.vendor_id}">${v.vendor_id} - ${escapeHtml(v.vendor_name)}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Material *</label>
            <select name="material_id" id="rfq-mat" required>
              ${materials.items.map((m) => `<option value="${m.material_id}">${m.material_id} - ${escapeHtml(m.material_name)}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Quantity *</label><input name="quantity" id="rfq-qty" type="number" min="1" required value="10" /></div>
          <div class="field"><label>Quoted Unit Price *</label><input name="quoted_price" type="number" step="0.01" min="0.01" required /></div>
          <div class="field"><label>Delivery Lead Time (Days) *</label><input name="delivery_time" type="number" min="1" required value="7" /></div>
          <div class="field"><label>Validity Date *</label><input name="validity_date" type="date" required value="2026-12-31" /></div>
        </div>
        <div class="field"><label>Notes / Warranty Terms</label><input name="notes" /></div>
        <div class="actions-row" style="justify-content:flex-end">
          <button type="button" class="btn btn-secondary" id="rfq-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Quotation</button>
        </div>
      </form>
    `, () => {
      $('rfq-pr').onchange = () => {
        const opt = $('rfq-pr').selectedOptions[0];
        if (opt?.dataset.mat) $('rfq-mat').value = opt.dataset.mat;
        if (opt?.dataset.qty) $('rfq-qty').value = opt.dataset.qty;
      };
      $('rfq-cancel').onclick = closeModal;
      $('rfq-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api('/api/rfqs', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) });
          toast('Vendor quotation recorded.', 'success');
          closeModal();
          load();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  };

  await load();
}

// ============================================================================
// PAGE 8: QUOTATION COMPARISON
// ============================================================================
async function renderCompare(el) {
  const { items: materials } = await api('/api/materials');
  el.innerHTML = `
    <div class="page-header">
      <div><h2>Vendor Quotation Comparison Matrix</h2><p>Compare quoted unit price, total value, delivery lead time, and catalog savings side-by-side</p></div>
    </div>
    <div class="card">
      <div class="toolbar">
        <select id="cmp-mat">
          <option value="">All Materials</option>
          ${materials.map((m) => `<option value="${m.material_id}">${m.material_id} - ${escapeHtml(m.material_name)}</option>`).join('')}
        </select>
        <input id="cmp-pr" placeholder="Filter by PR ID (e.g. PR-2026-009)" />
        <button class="btn btn-secondary" id="cmp-go">Compare</button>
      </div>
      <div id="cmp-table"></div>
    </div>
  `;

  async function load() {
    const qs = new URLSearchParams();
    if ($('cmp-mat').value) qs.set('material_id', $('cmp-mat').value);
    if ($('cmp-pr').value.trim()) qs.set('requisition_id', $('cmp-pr').value.trim());
    const { items } = await api(`/api/rfqs/compare?${qs}`);

    renderDataTable($('cmp-table'), {
      columns: [
        { key: 'rfq_id', label: 'RFQ ID' },
        { key: 'requisition_id', label: 'PR Ref', render: (r) => escapeHtml(r.requisition_id || '-') },
        { key: 'vendor_name', label: 'Vendor' },
        { key: 'material_name', label: 'Material' },
        { key: 'quoted_price', label: 'Quoted Unit Price', render: (r) => `${formatCurrency(r.quoted_price)} ${r.is_lowest_price ? '<span class="badge badge-success">LOWEST</span>' : ''}` },
        { key: 'total_quote_value', label: 'Total Quote', render: (r) => formatCurrency(r.total_quote_value) },
        { key: 'delivery_time', label: 'Lead Time', render: (r) => `${r.delivery_time}d ${r.is_fastest_delivery ? '<span class="badge badge-info">FASTEST</span>' : ''}` },
        { key: 'savings_vs_catalog', label: 'Catalog Savings', render: (r) => formatCurrency(r.savings_vs_catalog) },
        { key: 'quotation_status', label: 'Status', render: (r) => statusBadge(r.quotation_status) },
        {
          key: '',
          label: 'Actions',
          render: (r) => ['OPEN', 'QUOTED'].includes(r.quotation_status)
            ? `<button class="btn btn-success btn-sm" data-sel="${r.rfq_id}">Select &amp; Create PO</button>`
            : '-'
        }
      ],
      rows: items
    });

    el.querySelectorAll('[data-sel]').forEach((btn) => {
      const q = items.find((x) => x.rfq_id === btn.dataset.sel);
      btn.onclick = () => confirmDialog(
        'Select Best Quotation & Create PO',
        `Select ${q.rfq_id} from ${q.vendor_name} at ${formatCurrency(q.quoted_price)}/${q.uom} and create a Purchase Order?`,
        async () => {
          try {
            await api(`/api/rfqs/${q.rfq_id}/select`, { method: 'POST' });
            const po = await api('/api/purchase-orders', {
              method: 'POST',
              body: {
                rfq_id: q.rfq_id,
                requisition_id: q.requisition_id,
                vendor_id: q.vendor_id,
                material_id: q.material_id,
                quantity: q.quantity,
                unit_price: q.quoted_price,
                tax_rate: 18,
                expected_delivery_date: '2026-12-31'
              }
            });
            toast(`Quotation selected & PO ${po.po_id} created!`, 'success');
            load();
          } catch (err) { toast(err.message, 'error'); }
        }
      );
    });
  }

  $('cmp-go').onclick = load;
  $('cmp-mat').onchange = load;
  await load();
}

// ============================================================================
// PAGE 9: PURCHASE ORDER MANAGEMENT
// ============================================================================
async function renderPurchaseOrders(el) {
  const canManage = hasRole('PURCHASE_MANAGER');
  const [vendors, materials] = await Promise.all([api('/api/vendors?status=ACTIVE'), api('/api/materials')]);

  el.innerHTML = `
    <div class="page-header">
      <div><h2>Purchase Order Management</h2><p>Create, approve, reject, and print official Purchase Orders with GST calculations</p></div>
      ${canManage ? `<button class="btn btn-primary" id="new-po-btn">+ Create Direct PO</button>` : ''}
    </div>
    <div class="card">
      <div class="toolbar">
        <select id="po-status-f">
          <option value="">All Statuses</option>
          ${['PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'REJECTED'].map((s) => `<option>${s}</option>`).join('')}
        </select>
      </div>
      <div id="po-table"></div>
    </div>
  `;

  async function load() {
    const status = $('po-status-f').value;
    const { items } = await api(`/api/purchase-orders${status ? `?status=${status}` : ''}`);
    renderDataTable($('po-table'), {
      columns: [
        { key: 'po_id', label: 'PO ID' },
        { key: 'vendor_name', label: 'Vendor' },
        { key: 'material_name', label: 'Material' },
        { key: 'quantity', label: 'Ordered / Recv', render: (r) => `${r.quantity} / ${r.received_quantity} ${r.uom}` },
        { key: 'grand_total', label: 'Grand Total', render: (r) => formatCurrency(r.grand_total) },
        { key: 'expected_delivery_date', label: 'Expected Delivery' },
        { key: 'po_status', label: 'Status', render: (r) => statusBadge(r.po_status) },
        {
          key: '',
          label: 'Actions',
          render: (r) => `
            <div class="actions-row">
              <button class="btn btn-secondary btn-sm" data-print="${r.po_id}">Print PO</button>
              ${canManage && r.po_status === 'PENDING_APPROVAL' ? `
                <button class="btn btn-success btn-sm" data-apr="${r.po_id}">Approve</button>
                <button class="btn btn-danger btn-sm" data-rej="${r.po_id}">Reject</button>
              ` : ''}
            </div>`
        }
      ],
      rows: items
    });

    el.querySelectorAll('[data-apr]').forEach((b) => {
      b.onclick = () => confirmDialog('Approve PO', `Approve ${b.dataset.apr}?`, async () => {
        try {
          await api(`/api/purchase-orders/${b.dataset.apr}/approve`, { method: 'POST' });
          toast(`${b.dataset.apr} approved.`, 'success');
          load();
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    el.querySelectorAll('[data-rej]').forEach((b) => {
      b.onclick = () => openModal(`Reject ${b.dataset.rej}`, `
        <form id="po-rej-form" class="form-stack">
          <div class="field"><label>Rejection Reason *</label><textarea name="reason" required rows="2"></textarea></div>
          <div class="actions-row" style="justify-content:flex-end">
            <button type="button" class="btn btn-secondary" id="po-rej-cancel">Cancel</button>
            <button type="submit" class="btn btn-danger">Reject PO</button>
          </div>
        </form>
      `, () => {
        $('po-rej-cancel').onclick = closeModal;
        $('po-rej-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api(`/api/purchase-orders/${b.dataset.rej}/reject`, {
              method: 'POST',
              body: { reason: new FormData(e.target).get('reason') }
            });
            toast(`${b.dataset.rej} rejected.`, 'success');
            closeModal();
            load();
          } catch (err) { toast(err.message, 'error'); }
        };
      });
    });

    el.querySelectorAll('[data-print]').forEach((b) => {
      const po = items.find((x) => x.po_id === b.dataset.print);
      b.onclick = () => {
        const docHtml = `
          <div class="doc-preview">
            <div class="doc-header">
              <div><h2 style="margin:0;color:#0070f2">PURCHASE ORDER</h2><small>Enterprise P2P Procurement System</small></div>
              <div style="text-align:right"><strong>${po.po_id}</strong><br><small>Order Date: ${po.order_date}</small><br>${statusBadge(po.po_status)}</div>
            </div>
            <div class="doc-grid">
              <div><strong>Supplier:</strong><br>${escapeHtml(po.vendor_name)} (${po.vendor_id})<br>GSTIN: ${escapeHtml(po.gst_number)}<br>Terms: ${po.payment_terms}</div>
              <div><strong>Delivery Details:</strong><br>Expected Delivery: ${po.expected_delivery_date}<br>Linked PR: ${escapeHtml(po.pr_id || po.requisition_id || 'Direct')}<br>Approved By: ${escapeHtml(po.approved_by || 'Pending')}</div>
            </div>
            <table>
              <thead><tr><th>Material ID</th><th>Description</th><th>Qty</th><th>Unit Price</th><th>Net</th><th>Tax (${po.tax_rate}%)</th><th>Grand Total</th></tr></thead>
              <tbody><tr>
                <td>${po.material_id}</td><td>${escapeHtml(po.material_name)}</td><td>${po.quantity} ${po.uom}</td>
                <td>${formatCurrency(po.unit_price)}</td><td>${formatCurrency(po.total_amount)}</td><td>${formatCurrency(po.tax_amount)}</td><td><strong>${formatCurrency(po.grand_total)}</strong></td>
              </tr></tbody>
            </table>
          </div>
        `;
        openModal(`Printable Purchase Order — ${po.po_id}`, `${docHtml}<div class="actions-row" style="justify-content:flex-end;margin-top:14px"><button class="btn btn-primary" id="do-print-po">Print / Save PDF</button></div>`, () => {
          $('do-print-po').onclick = () => triggerPrint(docHtml);
        });
      };
    });
  }

  if ($('new-po-btn')) {
    $('new-po-btn').onclick = () => openModal('Create Direct Purchase Order', `
      <form id="po-form" class="form-stack">
        <div class="form-grid">
          <div class="field"><label>Vendor *</label>
            <select name="vendor_id" required>${vendors.items.map((v) => `<option value="${v.vendor_id}">${v.vendor_id} - ${escapeHtml(v.vendor_name)}</option>`).join('')}</select>
          </div>
          <div class="field"><label>Material *</label>
            <select name="material_id" id="po-mat" required>${materials.items.map((m) => `<option value="${m.material_id}" data-price="${m.unit_price}">${m.material_id} - ${escapeHtml(m.material_name)}</option>`).join('')}</select>
          </div>
          <div class="field"><label>Quantity *</label><input name="quantity" type="number" min="1" required value="5" /></div>
          <div class="field"><label>Unit Price *</label><input name="unit_price" id="po-price" type="number" step="0.01" required /></div>
          <div class="field"><label>Tax Rate (%) *</label><input name="tax_rate" type="number" step="0.1" required value="18" /></div>
          <div class="field"><label>Expected Delivery *</label><input name="expected_delivery_date" type="date" required value="2026-12-31" /></div>
        </div>
        <div class="actions-row" style="justify-content:flex-end">
          <button type="button" class="btn btn-secondary" id="po-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Create PO</button>
        </div>
      </form>
    `, () => {
      const syncPrice = () => { $('po-price').value = $('po-mat').selectedOptions[0]?.dataset.price || 0; };
      $('po-mat').onchange = syncPrice;
      syncPrice();
      $('po-cancel').onclick = closeModal;
      $('po-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api('/api/purchase-orders', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) });
          toast('Purchase Order created.', 'success');
          closeModal();
          load();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  $('po-status-f').onchange = load;
  await load();
}

// ============================================================================
// PAGE 10: GOODS RECEIPT
// ============================================================================
async function renderGoodsReceipts(el) {
  const canGr = hasRole('INVENTORY_MANAGER');
  const [posRes, whRes] = await Promise.all([api('/api/purchase-orders'), api('/api/warehouses')]);
  const openPos = posRes.items.filter((p) => ['APPROVED', 'PARTIALLY_RECEIVED'].includes(p.po_status));

  el.innerHTML = `
    <div class="page-header">
      <div><h2>Goods Receipt &amp; Quality Inspection</h2><p>Receive deliveries against approved POs; only accepted quantities update warehouse inventory</p></div>
      ${canGr ? `<button class="btn btn-primary" id="new-gr-btn">+ Record Goods Receipt</button>` : ''}
    </div>
    <div class="card">
      <div id="gr-table"></div>
    </div>
  `;

  async function load() {
    const { items } = await api('/api/goods-receipts');
    renderDataTable($('gr-table'), {
      columns: [
        { key: 'gr_id', label: 'GR ID' },
        { key: 'po_id', label: 'PO ID' },
        { key: 'material_name', label: 'Material' },
        { key: 'received_quantity', label: 'Received', render: (r) => `${r.received_quantity} ${r.uom}` },
        { key: 'accepted_quantity', label: 'Accepted', render: (r) => `<strong>${r.accepted_quantity}</strong> ${r.uom}` },
        { key: 'rejected_quantity', label: 'Rejected', render: (r) => `${r.rejected_quantity} ${r.uom}` },
        { key: 'warehouse_id', label: 'Warehouse' },
        { key: 'receipt_date', label: 'Date' },
        { key: 'inspection_status', label: 'Inspection', render: (r) => statusBadge(r.inspection_status) },
        { key: '', label: 'Doc', render: (r) => `<button class="btn btn-secondary btn-sm" data-print="${r.gr_id}">Print GR</button>` }
      ],
      rows: items
    });

    el.querySelectorAll('[data-print]').forEach((b) => {
      const gr = items.find((x) => x.gr_id === b.dataset.print);
      b.onclick = () => {
        const html = `
          <div class="doc-preview">
            <div class="doc-header">
              <div><h2 style="margin:0;color:#0070f2">GOODS RECEIPT NOTE</h2><small>Warehouse Quality &amp; Stock Posting</small></div>
              <div style="text-align:right"><strong>${gr.gr_id}</strong><br><small>Date: ${gr.receipt_date}</small><br>${statusBadge(gr.inspection_status)}</div>
            </div>
            <div class="doc-grid">
              <div><strong>PO Reference:</strong> ${gr.po_id}<br><strong>Vendor:</strong> ${escapeHtml(gr.vendor_name)}</div>
              <div><strong>Warehouse:</strong> ${gr.warehouse_id} (${escapeHtml(gr.warehouse_name)})<br><strong>Received By:</strong> ${gr.received_by}</div>
            </div>
            <table>
              <thead><tr><th>Material</th><th>Received Qty</th><th>Rejected Qty</th><th>Accepted to Stock</th><th>Remarks</th></tr></thead>
              <tbody><tr><td>${gr.material_id} - ${escapeHtml(gr.material_name)}</td><td>${gr.received_quantity} ${gr.uom}</td><td>${gr.rejected_quantity} ${gr.uom}</td><td><strong>${gr.accepted_quantity} ${gr.uom}</strong></td><td>${escapeHtml(gr.remarks || '-')}</td></tr></tbody>
            </table>
          </div>
        `;
        openModal(`Goods Receipt Document — ${gr.gr_id}`, `${html}<div class="actions-row" style="justify-content:flex-end;margin-top:14px"><button class="btn btn-primary" id="do-print-gr">Print / Save PDF</button></div>`, () => {
          $('do-print-gr').onclick = () => triggerPrint(html);
        });
      };
    });
  }

  if ($('new-gr-btn')) {
    $('new-gr-btn').onclick = () => {
      if (openPos.length === 0) {
        toast('No APPROVED or PARTIALLY_RECEIVED purchase orders available to receive.', 'error');
        return;
      }
      openModal('Record Goods Receipt', `
        <form id="gr-form" class="form-stack">
          <div class="field"><label>Approved Purchase Order *</label>
            <select name="po_id" id="gr-po" required>
              ${openPos.map((p) => `<option value="${p.po_id}" data-rem="${p.outstanding_quantity}" data-wh="${p.default_warehouse_id}">${p.po_id} — ${escapeHtml(p.material_name)} (Remaining: ${p.outstanding_quantity} ${p.uom})</option>`).join('')}
            </select>
          </div>
          <div class="form-grid">
            <div class="field"><label>Received Quantity *</label><input name="received_quantity" id="gr-rec" type="number" step="0.01" min="0.01" required /></div>
            <div class="field"><label>Rejected Quantity</label><input name="rejected_quantity" type="number" step="0.01" min="0" value="0" /></div>
            <div class="field"><label>Warehouse *</label>
              <select name="warehouse_id" id="gr-wh">
                ${whRes.items.map((w) => `<option value="${w.warehouse_id}">${w.warehouse_id} - ${escapeHtml(w.warehouse_name)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field"><label>Inspection Remarks</label><input name="remarks" placeholder="Quality check notes..." /></div>
          <div class="actions-row" style="justify-content:flex-end">
            <button type="button" class="btn btn-secondary" id="gr-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">Post Goods Receipt</button>
          </div>
        </form>
      `, () => {
        const syncPo = () => {
          const opt = $('gr-po').selectedOptions[0];
          $('gr-rec').value = opt?.dataset.rem || 1;
          if (opt?.dataset.wh) $('gr-wh').value = opt.dataset.wh;
        };
        $('gr-po').onchange = syncPo;
        syncPo();
        $('gr-cancel').onclick = closeModal;
        $('gr-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            const gr = await api('/api/goods-receipts', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) });
            toast(`Goods Receipt ${gr.gr_id} posted. Accepted ${gr.accepted_quantity} to inventory.`, 'success');
            closeModal();
            load();
            refreshBadges();
          } catch (err) { toast(err.message, 'error'); }
        };
      });
    };
  }

  await load();
}

// ============================================================================
// PAGE 11: INVENTORY DASHBOARD
// ============================================================================
async function renderInventory(el) {
  const canAdjust = hasRole('INVENTORY_MANAGER');
  const [whRes, matRes] = await Promise.all([api('/api/warehouses'), api('/api/materials')]);

  el.innerHTML = `
    <div class="page-header">
      <div><h2>Inventory &amp; Warehouse Stock Dashboard</h2><p>Multi-warehouse stock balances, low-stock reorder alerts, and stock issue controls (non-negative enforced)</p></div>
      ${canAdjust ? `<button class="btn btn-primary" id="adj-stock-btn">Issue / Adjust Stock</button>` : ''}
    </div>
    <div class="card">
      <div class="toolbar">
        <select id="inv-wh-f">
          <option value="">All Warehouses</option>
          ${whRes.items.map((w) => `<option value="${w.warehouse_id}">${w.warehouse_id} - ${escapeHtml(w.warehouse_name)}</option>`).join('')}
        </select>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px"><input type="checkbox" id="inv-low-f" /> Highlight Low-Stock Alerts</label>
      </div>
      <div id="inv-table"></div>
    </div>
  `;

  async function load() {
    const qs = new URLSearchParams();
    if ($('inv-wh-f').value) qs.set('warehouse_id', $('inv-wh-f').value);
    if ($('inv-low-f').checked) qs.set('low_stock', 'true');
    const { items } = await api(`/api/inventory?${qs}`);

    renderDataTable($('inv-table'), {
      columns: [
        { key: 'inventory_id', label: 'Inv ID' },
        { key: 'material_id', label: 'Material ID' },
        { key: 'material_name', label: 'Material Name' },
        { key: 'warehouse_id', label: 'Warehouse' },
        { key: 'available_quantity', label: 'Available', render: (r) => `<strong>${r.available_quantity}</strong> ${r.uom}` },
        { key: 'reorder_level', label: 'Reorder Level', render: (r) => `${r.reorder_level} ${r.uom}` },
        { key: 'stock_value', label: 'Valuation', render: (r) => formatCurrency(r.stock_value) },
        { key: 'alert_status', label: 'Alert', render: (r) => statusBadge(r.alert_status) },
        { key: 'last_updated_date', label: 'Updated' }
      ],
      rows: items,
      rowClass: (r) => (r.alert_status === 'LOW_STOCK' ? 'row-alert' : '')
    });
  }

  if ($('adj-stock-btn')) {
    $('adj-stock-btn').onclick = () => openModal('Stock Issue / Adjustment', `
      <form id="adj-form" class="form-stack">
        <div class="form-grid">
          <div class="field"><label>Material *</label>
            <select name="material_id">${matRes.items.map((m) => `<option value="${m.material_id}">${m.material_id} - ${escapeHtml(m.material_name)}</option>`).join('')}</select>
          </div>
          <div class="field"><label>Warehouse *</label>
            <select name="warehouse_id">${whRes.items.map((w) => `<option value="${w.warehouse_id}">${w.warehouse_id} - ${escapeHtml(w.warehouse_name)}</option>`).join('')}</select>
          </div>
          <div class="field"><label>Movement Type *</label>
            <select name="movement_type">
              <option value="ISSUE">ISSUE (Consume Stock)</option>
              <option value="ADJUSTMENT_OUT">ADJUSTMENT_OUT (Shrinkage)</option>
              <option value="ADJUSTMENT_IN">ADJUSTMENT_IN (Stock Count Gain)</option>
            </select>
          </div>
          <div class="field"><label>Quantity *</label><input name="quantity" type="number" step="0.01" min="0.01" required /></div>
        </div>
        <div class="field"><label>Remarks *</label><input name="remarks" required placeholder="Department issue or cycle count reference" /></div>
        <div class="actions-row" style="justify-content:flex-end">
          <button type="button" class="btn btn-secondary" id="adj-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Post Stock Movement</button>
        </div>
      </form>
    `, () => {
      $('adj-cancel').onclick = closeModal;
      $('adj-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api('/api/inventory/adjust', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) });
          toast('Inventory updated & movement logged.', 'success');
          closeModal();
          load();
          refreshBadges();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  $('inv-wh-f').onchange = load;
  $('inv-low-f').onchange = load;
  await load();
}

// ============================================================================
// PAGE 12: STOCK MOVEMENT HISTORY
// ============================================================================
async function renderStockMovements(el) {
  const { items: whs } = await api('/api/warehouses');
  el.innerHTML = `
    <div class="page-header">
      <div><h2>Stock Movement History</h2><p>Immutable audit ledger of all Goods Receipts, Issues, and Adjustments</p></div>
    </div>
    <div class="card">
      <div class="toolbar">
        <select id="mov-wh"><option value="">All Warehouses</option>${whs.map((w) => `<option value="${w.warehouse_id}">${w.warehouse_id}</option>`).join('')}</select>
        <select id="mov-type">
          <option value="">All Movement Types</option>
          ${['GR_RECEIPT', 'ISSUE', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'INITIAL'].map((t) => `<option>${t}</option>`).join('')}
        </select>
      </div>
      <div id="mov-table"></div>
    </div>
  `;

  async function load() {
    const qs = new URLSearchParams();
    if ($('mov-wh').value) qs.set('warehouse_id', $('mov-wh').value);
    if ($('mov-type').value) qs.set('movement_type', $('mov-type').value);
    const { items } = await api(`/api/stock-movements?${qs}`);
    renderDataTable($('mov-table'), {
      columns: [
        { key: 'movement_id', label: 'Movement ID' },
        { key: 'movement_date', label: 'Date' },
        { key: 'material_id', label: 'Material ID' },
        { key: 'material_name', label: 'Material' },
        { key: 'warehouse_id', label: 'Warehouse' },
        { key: 'movement_type', label: 'Type', render: (r) => statusBadge(r.movement_type) },
        { key: 'quantity', label: 'Qty', render: (r) => `${r.quantity} ${r.uom}` },
        { key: 'reference_document', label: 'Ref Doc' },
        { key: 'remarks', label: 'Remarks' }
      ],
      rows: items
    });
  }

  $('mov-wh').onchange = load;
  $('mov-type').onchange = load;
  await load();
}

// ============================================================================
// PAGE 13: INVOICE VERIFICATION (THREE-WAY MATCH)
// ============================================================================
async function renderInvoices(el) {
  const canAp = hasRole('ACCOUNTS_PAYABLE');
  const { items: pos } = await api('/api/purchase-orders');

  el.innerHTML = `
    <div class="page-header">
      <div><h2>Supplier Invoice Verification (3-Way Matching)</h2><p>Match Vendor Invoice against Purchase Order &amp; Accepted Goods Receipt; prevent duplicates and flag discrepancies</p></div>
      ${canAp ? `<button class="btn btn-primary" id="new-inv-btn">+ Enter Supplier Invoice</button>` : ''}
    </div>
    <div class="card">
      <div class="toolbar">
        <select id="inv-st-f">
          <option value="">All Statuses</option>
          ${['PENDING_VERIFICATION', 'VERIFIED', 'MISMATCH_REVIEW', 'PARTIALLY_PAID', 'PAID', 'REJECTED'].map((s) => `<option>${s}</option>`).join('')}
        </select>
      </div>
      <div id="inv-list-table"></div>
    </div>
  `;

  async function load() {
    const status = $('inv-st-f').value;
    const { items } = await api(`/api/invoices${status ? `?status=${status}` : ''}`);
    renderDataTable($('inv-list-table'), {
      columns: [
        { key: 'invoice_id', label: 'Invoice ID' },
        { key: 'vendor_invoice_no', label: 'Vendor Inv #' },
        { key: 'po_id', label: 'PO ID' },
        { key: 'invoiced_quantity', label: '3-Way Qty (Inv / PO / GR)', render: (r) => `${r.invoiced_quantity} / ${r.po_quantity} / ${r.accepted_gr_quantity}` },
        { key: 'total_amount', label: 'Total', render: (r) => formatCurrency(r.total_amount) },
        { key: 'outstanding_amount', label: 'Balance', render: (r) => formatCurrency(r.outstanding_amount) },
        { key: 'verification_status', label: 'Status', render: (r) => statusBadge(r.verification_status) },
        { key: 'mismatch_reason', label: 'Mismatch / Notes', render: (r) => escapeHtml(r.mismatch_reason || '-') },
        ...(canAp ? [{
          key: '',
          label: 'Actions',
          render: (r) => `
            <div class="actions-row">
              ${r.verification_status === 'PENDING_VERIFICATION' ? `<button class="btn btn-primary btn-sm" data-verify="${r.invoice_id}">Run 3-Way Match</button>` : ''}
              ${r.verification_status === 'MISMATCH_REVIEW' ? `<button class="btn btn-secondary btn-sm" data-review="${r.invoice_id}">Review Mismatch</button>` : ''}
            </div>`
        }] : [])
      ],
      rows: items,
      rowClass: (r) => (r.verification_status === 'MISMATCH_REVIEW' ? 'row-alert' : '')
    });

    el.querySelectorAll('[data-verify]').forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await api(`/api/invoices/${b.dataset.verify}/verify`, { method: 'POST', body: {} });
          toast(`3-Way Match Result: ${res.verification_status}`, res.verification_status === 'VERIFIED' ? 'success' : 'error');
          load();
          refreshBadges();
        } catch (err) { toast(err.message, 'error'); }
      };
    });

    el.querySelectorAll('[data-review]').forEach((b) => {
      const inv = items.find((x) => x.invoice_id === b.dataset.review);
      b.onclick = () => openModal(`Review 3-Way Match Discrepancy — ${inv.invoice_id}`, `
        <div class="alert-warn">${escapeHtml(inv.mismatch_reason)}</div>
        <p><strong>PO Qty:</strong> ${inv.po_quantity} | <strong>Accepted GR Qty:</strong> ${inv.accepted_gr_quantity} | <strong>Invoiced Qty:</strong> ${inv.invoiced_quantity}</p>
        <div class="field"><label>Resolution Note</label><input id="rev-note" value="Reviewed with supplier credit note / variance approval" /></div>
        <div class="actions-row" style="justify-content:flex-end;margin-top:14px">
          <button class="btn btn-danger" id="rev-reject">Reject Invoice</button>
          <button class="btn btn-success" id="rev-approve">Approve Override</button>
        </div>
      `, () => {
        $('rev-reject').onclick = async () => {
          await api(`/api/invoices/${inv.invoice_id}/verify`, { method: 'POST', body: { reject_invoice: true, override_note: $('rev-note').value } });
          toast('Invoice rejected.', 'success');
          closeModal();
          load();
          refreshBadges();
        };
        $('rev-approve').onclick = async () => {
          await api(`/api/invoices/${inv.invoice_id}/verify`, { method: 'POST', body: { force_approve_mismatch: true, override_note: $('rev-note').value } });
          toast('Invoice approved for payment.', 'success');
          closeModal();
          load();
          refreshBadges();
        };
      });
    });
  }

  if ($('new-inv-btn')) {
    $('new-inv-btn').onclick = () => openModal('Enter Supplier Invoice', `
      <form id="inv-form" class="form-stack">
        <div class="form-grid">
          <div class="field"><label>Vendor Invoice Number *</label><input name="vendor_invoice_no" required placeholder="e.g. SUP-2026-901" /></div>
          <div class="field"><label>Purchase Order *</label>
            <select name="po_id" id="inv-po" required>
              ${pos.filter((p) => p.po_status !== 'REJECTED').map((p) => `<option value="${p.po_id}" data-qty="${p.quantity}" data-amt="${p.total_amount}">${p.po_id} (${escapeHtml(p.vendor_name)} - ${p.quantity} ${p.uom})</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Invoiced Quantity *</label><input name="invoiced_quantity" id="inv-qty" type="number" step="0.01" min="0.01" required /></div>
          <div class="field"><label>Net Invoice Amount *</label><input name="invoice_amount" id="inv-amt" type="number" step="0.01" min="0.01" required /></div>
          <div class="field"><label>Invoice Date *</label><input name="invoice_date" type="date" required value="2026-12-12" /></div>
        </div>
        <div class="actions-row" style="justify-content:flex-end">
          <button type="button" class="btn btn-secondary" id="inv-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Invoice</button>
        </div>
      </form>
    `, () => {
      const syncPo = () => {
        const opt = $('inv-po').selectedOptions[0];
        $('inv-qty').value = opt?.dataset.qty || '';
        $('inv-amt').value = opt?.dataset.amt || '';
      };
      $('inv-po').onchange = syncPo;
      syncPo();
      $('inv-cancel').onclick = closeModal;
      $('inv-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          const inv = await api('/api/invoices', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) });
          toast(`Invoice ${inv.invoice_id} created. Click 'Run 3-Way Match' to verify.`, 'success');
          closeModal();
          load();
          refreshBadges();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  $('inv-st-f').onchange = load;
  await load();
}

// ============================================================================
// PAGE 14: PAYMENT MANAGEMENT
// ============================================================================
async function renderPayments(el) {
  el.innerHTML = `
    <div class="page-header">
      <div><h2>Payment Processing &amp; Settlement History</h2><p>Record partial or full vendor payments against verified invoices (no real bank/SAP FI posting in local demo)</p></div>
      <button class="btn btn-primary" id="new-pay-btn">+ Record Payment</button>
    </div>
    <div class="card">
      <div id="pay-table"></div>
    </div>
  `;

  async function load() {
    const [payRes, invRes] = await Promise.all([api('/api/payments'), api('/api/invoices')]);
    const payable = invRes.items.filter((i) => ['VERIFIED', 'PARTIALLY_PAID'].includes(i.verification_status) && i.outstanding_amount > 0);

    renderDataTable($('pay-table'), {
      columns: [
        { key: 'payment_id', label: 'Payment ID' },
        { key: 'invoice_id', label: 'Invoice ID' },
        { key: 'vendor_invoice_no', label: 'Vendor Inv #' },
        { key: 'vendor_name', label: 'Vendor' },
        { key: 'payment_amount', label: 'Paid Amount', render: (r) => `<strong>${formatCurrency(r.payment_amount)}</strong>` },
        { key: 'payment_method', label: 'Method' },
        { key: 'payment_date', label: 'Date' },
        { key: 'transaction_reference', label: 'Transaction Ref' },
        { key: 'payment_status', label: 'Status', render: (r) => statusBadge(r.payment_status) }
      ],
      rows: payRes.items
    });

    $('new-pay-btn').onclick = () => {
      if (payable.length === 0) {
        toast('No VERIFIED or PARTIALLY_PAID invoices with outstanding balance.', 'error');
        return;
      }
      openModal('Record Vendor Payment', `
        <form id="pay-form" class="form-stack">
          <div class="field"><label>Payable Invoice *</label>
            <select name="invoice_id" id="pay-inv" required>
              ${payable.map((i) => `<option value="${i.invoice_id}" data-bal="${i.outstanding_amount}">${i.invoice_id} (${escapeHtml(i.vendor_name)}) — Outstanding: ${formatCurrency(i.outstanding_amount)}</option>`).join('')}
            </select>
          </div>
          <div class="form-grid">
            <div class="field"><label>Payment Amount *</label><input name="payment_amount" id="pay-amt" type="number" step="0.01" min="0.01" required /></div>
            <div class="field"><label>Method *</label>
              <select name="payment_method"><option>NEFT</option><option>RTGS</option><option>WIRE</option><option>CHEQUE</option><option>UPI_CORP</option></select>
            </div>
            <div class="field"><label>Transaction Reference *</label><input name="transaction_reference" required value="TXN${Date.now().toString().slice(-8)}" /></div>
          </div>
          <div class="field"><label>Remarks</label><input name="remarks" placeholder="Full or partial installment details" /></div>
          <div class="actions-row" style="justify-content:flex-end">
            <button type="button" class="btn btn-secondary" id="pay-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">Record Payment</button>
          </div>
        </form>
      `, () => {
        const syncBal = () => { $('pay-amt').value = $('pay-inv').selectedOptions[0]?.dataset.bal || ''; };
        $('pay-inv').onchange = syncBal;
        syncBal();
        $('pay-cancel').onclick = closeModal;
        $('pay-form').onsubmit = async (e) => {
          e.preventDefault();
          try {
            const p = await api('/api/payments', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) });
            toast(`Payment ${p.payment_id} recorded.`, 'success');
            closeModal();
            load();
            refreshBadges();
          } catch (err) { toast(err.message, 'error'); }
        };
      });
    };
  }

  await load();
}

// ============================================================================
// PAGE 15: PROCUREMENT REPORTS & ANALYTICS
// ============================================================================
async function renderReports(el) {
  const reports = [
    ['vendor-purchasing', 'Vendor-wise Purchasing'],
    ['material-purchasing', 'Material-wise Purchasing'],
    ['monthly-expenditure', 'Monthly Procurement Expenditure'],
    ['pr-status', 'Purchase Requisition Status'],
    ['po-status', 'Purchase Order Status'],
    ['gr-history', 'Goods Receipt History'],
    ['current-stock', 'Current Stock Report'],
    ['low-stock', 'Low-Stock Reorder Report'],
    ['inventory-valuation', 'Inventory Valuation Report'],
    ['invoice-status', 'Invoice Verification Status'],
    ['outstanding-payments', 'Outstanding Payments Report'],
    ['quotation-comparison', 'Vendor Quotation Comparison']
  ];

  el.innerHTML = `
    <div class="page-header">
      <div><h2>Procurement Reports &amp; Exports</h2><p>Filter analytical procurement, inventory, and AP reports with CSV &amp; Print/PDF export</p></div>
      <div class="actions-row">
        <button class="btn btn-secondary" id="rep-csv">Export CSV</button>
        <button class="btn btn-primary" id="rep-pdf">Print / Export PDF</button>
      </div>
    </div>
    <div class="card">
      <div class="toolbar">
        <select id="rep-type">
          ${reports.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}
        </select>
        <input id="rep-from" type="date" title="From Date" />
        <input id="rep-to" type="date" title="To Date" />
        <button class="btn btn-primary" id="rep-run">Run Report</button>
      </div>
      <div id="rep-table"></div>
    </div>
  `;

  let currentRows = [];

  async function run() {
    const type = $('rep-type').value;
    const qs = new URLSearchParams();
    if ($('rep-from').value) qs.set('from', $('rep-from').value);
    if ($('rep-to').value) qs.set('to', $('rep-to').value);
    const { items } = await api(`/api/reports/${type}?${qs}`);
    currentRows = items;
    if (items.length === 0) {
      $('rep-table').innerHTML = '<p class="muted">No matching records for selected filters.</p>';
      return;
    }
    const cols = Object.keys(items[0]).slice(0, 9).map((k) => ({ key: k, label: k.replace(/_/g, ' ') }));
    renderDataTable($('rep-table'), { columns: cols, rows: items, pageSize: 15 });
  }

  $('rep-run').onclick = run;
  $('rep-type').onchange = run;
  $('rep-csv').onclick = async () => {
    const type = $('rep-type').value;
    const qs = new URLSearchParams({ format: 'csv' });
    if ($('rep-from').value) qs.set('from', $('rep-from').value);
    if ($('rep-to').value) qs.set('to', $('rep-to').value);
    const csv = await api(`/api/reports/${type}?${qs}`);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${type}.csv`;
    a.click();
    toast(`Exported ${type}.csv`, 'success');
  };

  $('rep-pdf').onclick = () => {
    if (currentRows.length === 0) return toast('No data to print.', 'error');
    const cols = Object.keys(currentRows[0]).slice(0, 8);
    const html = `
      <div class="doc-preview">
        <div class="doc-header">
          <div><h2 style="margin:0;color:#0070f2">${escapeHtml($('rep-type').selectedOptions[0].text)}</h2><small>Generated on ${new Date().toLocaleString()}</small></div>
        </div>
        <table>
          <thead><tr>${cols.map((c) => `<th>${escapeHtml(c.replace(/_/g, ' '))}</th>`).join('')}</tr></thead>
          <tbody>${currentRows.map((r) => `<tr>${cols.map((c) => `<td>${escapeHtml(r[c])}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
    `;
    triggerPrint(html);
  };

  await run();
}

// ============================================================================
// PAGE 16: USER MANAGEMENT (ADMIN)
// ============================================================================
async function renderUsers(el) {
  el.innerHTML = `
    <div class="page-header">
      <div><h2>User &amp; Role Access Management</h2><p>Manage RBAC user accounts (Administrator, Purchase Manager, Inventory Manager, Accounts Payable, Employee)</p></div>
      <button class="btn btn-primary" id="new-user-btn">+ Add User</button>
    </div>
    <div class="card"><div id="usr-table"></div></div>
  `;

  async function load() {
    const { items } = await api('/api/users');
    renderDataTable($('usr-table'), {
      columns: [
        { key: 'user_id', label: 'User ID' },
        { key: 'username', label: 'Username' },
        { key: 'full_name', label: 'Full Name' },
        { key: 'email', label: 'Email' },
        { key: 'department', label: 'Department' },
        { key: 'role', label: 'Role', render: (r) => statusBadge(r.role) },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        {
          key: '',
          label: 'Actions',
          render: (r) => `<button class="btn btn-secondary btn-sm" data-toggle="${r.user_id}">${r.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button>`
        }
      ],
      rows: items
    });

    el.querySelectorAll('[data-toggle]').forEach((b) => {
      const u = items.find((x) => x.user_id === b.dataset.toggle);
      b.onclick = async () => {
        try {
          await api(`/api/users/${u.user_id}`, {
            method: 'PATCH',
            body: { status: u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }
          });
          toast('User status updated.', 'success');
          load();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  $('new-user-btn').onclick = () => openModal('Create User Account', `
    <form id="usr-form" class="form-stack">
      <div class="form-grid">
        <div class="field"><label>Username *</label><input name="username" required /></div>
        <div class="field"><label>Password *</label><input name="password" type="password" required value="Password@123" /></div>
        <div class="field"><label>Full Name *</label><input name="full_name" required /></div>
        <div class="field"><label>Email *</label><input name="email" type="email" required /></div>
        <div class="field"><label>Department *</label><input name="department" required /></div>
        <div class="field"><label>Role *</label>
          <select name="role">
            <option value="EMPLOYEE">EMPLOYEE</option>
            <option value="PURCHASE_MANAGER">PURCHASE_MANAGER</option>
            <option value="INVENTORY_MANAGER">INVENTORY_MANAGER</option>
            <option value="ACCOUNTS_PAYABLE">ACCOUNTS_PAYABLE</option>
            <option value="ADMIN">ADMIN</option>
          </select>
        </div>
      </div>
      <div class="actions-row" style="justify-content:flex-end">
        <button type="button" class="btn btn-secondary" id="usr-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Create User</button>
      </div>
    </form>
  `, () => {
    $('usr-cancel').onclick = closeModal;
    $('usr-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api('/api/users', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) });
        toast('User created.', 'success');
        closeModal();
        load();
      } catch (err) { toast(err.message, 'error'); }
    };
  });

  await load();
}

const PAGE_RENDERERS = {
  dashboard: renderDashboard,
  vendors: renderVendors,
  materials: renderMaterials,
  requisitions: renderRequisitions,
  approvals: renderApprovals,
  rfqs: renderRfqs,
  compare: renderCompare,
  'purchase-orders': renderPurchaseOrders,
  'goods-receipts': renderGoodsReceipts,
  inventory: renderInventory,
  'stock-movements': renderStockMovements,
  invoices: renderInvoices,
  payments: renderPayments,
  reports: renderReports,
  users: renderUsers
};

// ============================================================================
// BOOTSTRAP & LOGIN FLOW
// ============================================================================
function enterApp(user) {
  state.user = user;
  $('login-view').classList.add('hidden');
  $('app-shell').classList.remove('hidden');
  $('header-user-name').textContent = user.full_name;
  $('header-user-role').textContent = user.role;
  $('header-avatar').textContent = user.full_name.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase();
  navigate('dashboard');
}

function exitApp() {
  clearSession();
  state.user = null;
  $('app-shell').classList.add('hidden');
  $('login-view').classList.remove('hidden');
}

document.querySelectorAll('.role-chip').forEach((chip) => {
  chip.onclick = () => {
    $('login-username').value = chip.dataset.user;
    $('login-password').value = 'Password@123';
  };
});

$('login-form').onsubmit = async (e) => {
  e.preventDefault();
  $('login-error').classList.add('hidden');
  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: {
        username: $('login-username').value.trim(),
        password: $('login-password').value
      }
    });
    saveSession(res.token, res.user);
    toast(`Welcome, ${res.user.full_name} (${res.user.role})`, 'success');
    enterApp(res.user);
  } catch (err) {
    $('login-error').textContent = err.message;
    $('login-error').classList.remove('hidden');
  }
};

$('logout-btn').onclick = exitApp;
$('sidebar-toggle').onclick = () => $('sidebar').classList.toggle('collapsed');
$('modal-close').onclick = closeModal;

(async function init() {
  const token = getToken();
  const saved = getSavedUser();
  if (token && saved) {
    try {
      const me = await api('/api/auth/me');
      enterApp(me.user);
      return;
    } catch {
      clearSession();
    }
  }
  exitApp();
})();
