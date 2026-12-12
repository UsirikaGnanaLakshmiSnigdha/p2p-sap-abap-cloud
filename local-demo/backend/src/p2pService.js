import { HttpError, ROLES, assertRole, hashPassword, verifyPassword, signToken } from './auth.js';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function nextId(db, table, col, prefix) {
  const year = todayIso().slice(0, 4);
  const rows = db.prepare(`SELECT ${col} AS id FROM ${table} WHERE ${col} LIKE ?`).all(`${prefix}-${year}-%`);
  let maxNum = 0;
  for (const r of rows) {
    const parts = String(r.id).split('-');
    const num = Number.parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(num) && num > maxNum) maxNum = num;
  }
  return `${prefix}-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

function logAudit(db, entityType, entityId, action, user, details = '') {
  db.prepare(`
    INSERT INTO audit_logs (entity_type, entity_id, action, actor_id, actor_role, details)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(entityType, entityId, action, user.user_id, user.role, details);
}

export function createP2PService(db) {
  return {
    // ------------------------------------------------------------------------
    // AUTHENTICATION & USER MANAGEMENT
    // ------------------------------------------------------------------------
    login(username, password) {
      if (!username || !password) {
        throw new HttpError(400, 'Username and password are required.');
      }
      const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username).trim());
      if (!user || !verifyPassword(password, user.password_hash)) {
        throw new HttpError(401, 'Invalid username or password.', 'INVALID_CREDENTIALS');
      }
      if (user.status !== 'ACTIVE') {
        throw new HttpError(403, 'User account is inactive.', 'USER_INACTIVE');
      }
      const safeUser = {
        user_id: user.user_id,
        username: user.username,
        full_name: user.full_name,
        email: user.email,
        department: user.department,
        role: user.role,
        status: user.status
      };
      const token = signToken(safeUser);
      return { token, user: safeUser };
    },

    listUsers(actor) {
      assertRole(actor, [ROLES.ADMIN]);
      return db.prepare(`
        SELECT user_id, username, full_name, email, department, role, status, created_at
        FROM users ORDER BY user_id
      `).all();
    },

    createUser(actor, payload) {
      assertRole(actor, [ROLES.ADMIN]);
      const { username, password, full_name, email, department, role } = payload;
      if (!username || !password || !full_name || !email || !department || !role) {
        throw new HttpError(400, 'All user fields are required.');
      }
      const existing = db.prepare('SELECT user_id FROM users WHERE username = ?').get(username);
      if (existing) throw new HttpError(409, `Username '${username}' already exists.`);
      const userId = `USR-${String(Date.now()).slice(-6)}`;
      db.prepare(`
        INSERT INTO users (user_id, username, password_hash, full_name, email, department, role, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
      `).run(userId, username, hashPassword(password), full_name, email, department, role);
      logAudit(db, 'USER', userId, 'CREATE', actor, `Created ${username} (${role})`);
      return db.prepare('SELECT user_id, username, full_name, email, department, role, status, created_at FROM users WHERE user_id = ?').get(userId);
    },

    updateUserStatus(actor, userId, payload) {
      assertRole(actor, [ROLES.ADMIN]);
      const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId);
      if (!user) throw new HttpError(404, 'User not found.');
      const nextStatus = payload.status || user.status;
      const nextRole = payload.role || user.role;
      db.prepare('UPDATE users SET status = ?, role = ? WHERE user_id = ?').run(nextStatus, nextRole, userId);
      logAudit(db, 'USER', userId, 'UPDATE', actor, `Role=${nextRole}, Status=${nextStatus}`);
      return db.prepare('SELECT user_id, username, full_name, email, department, role, status, created_at FROM users WHERE user_id = ?').get(userId);
    },

    // ------------------------------------------------------------------------
    // MASTER DATA: WAREHOUSES, VENDORS, MATERIALS
    // ------------------------------------------------------------------------
    listWarehouses() {
      return db.prepare('SELECT * FROM warehouses ORDER BY warehouse_id').all();
    },

    listVendors(filters = {}) {
      let sql = 'SELECT * FROM vendors WHERE 1=1';
      const params = [];
      if (filters.status) {
        sql += ' AND vendor_status = ?';
        params.push(filters.status);
      }
      if (filters.search) {
        sql += ' AND (LOWER(vendor_name) LIKE ? OR LOWER(vendor_id) LIKE ? OR LOWER(city) LIKE ?)';
        const q = `%${filters.search.toLowerCase()}%`;
        params.push(q, q, q);
      }
      sql += ' ORDER BY vendor_id';
      return db.prepare(sql).all(...params);
    },

    createVendor(actor, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER]);
      const { vendor_name, contact_person, email, phone, address, city, gst_number, payment_terms, vendor_status } = payload;
      if (!vendor_name || !email || !gst_number || !payment_terms) {
        throw new HttpError(400, 'Vendor name, email, GST number, and payment terms are mandatory.');
      }
      if (!String(email).includes('@')) {
        throw new HttpError(400, 'Invalid email format.');
      }
      const rows = db.prepare('SELECT vendor_id FROM vendors').all();
      let max = 1000;
      for (const r of rows) {
        const n = Number.parseInt(String(r.vendor_id).replace('VND-', ''), 10);
        if (!Number.isNaN(n) && n > max) max = n;
      }
      const vendorId = `VND-${max + 1}`;
      db.prepare(`
        INSERT INTO vendors (vendor_id, vendor_name, contact_person, email, phone, address, city, gst_number, payment_terms, vendor_status, created_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(vendorId, vendor_name, contact_person || '', email, phone || '', address || '', city || '', gst_number, payment_terms, vendor_status || 'ACTIVE', todayIso());
      logAudit(db, 'VENDOR', vendorId, 'CREATE', actor, vendor_name);
      return db.prepare('SELECT * FROM vendors WHERE vendor_id = ?').get(vendorId);
    },

    updateVendor(actor, vendorId, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER]);
      const cur = db.prepare('SELECT * FROM vendors WHERE vendor_id = ?').get(vendorId);
      if (!cur) throw new HttpError(404, 'Vendor not found.');
      db.prepare(`
        UPDATE vendors
        SET vendor_name = ?, contact_person = ?, email = ?, phone = ?, address = ?, city = ?, gst_number = ?, payment_terms = ?, vendor_status = ?
        WHERE vendor_id = ?
      `).run(
        payload.vendor_name ?? cur.vendor_name,
        payload.contact_person ?? cur.contact_person,
        payload.email ?? cur.email,
        payload.phone ?? cur.phone,
        payload.address ?? cur.address,
        payload.city ?? cur.city,
        payload.gst_number ?? cur.gst_number,
        payload.payment_terms ?? cur.payment_terms,
        payload.vendor_status ?? cur.vendor_status,
        vendorId
      );
      logAudit(db, 'VENDOR', vendorId, 'UPDATE', actor);
      return db.prepare('SELECT * FROM vendors WHERE vendor_id = ?').get(vendorId);
    },

    listMaterials(filters = {}) {
      let sql = `
        SELECT m.*, w.warehouse_name,
               CASE WHEN m.current_stock <= m.reorder_level THEN 1 ELSE 0 END AS is_low_stock
        FROM materials m
        LEFT JOIN warehouses w ON m.warehouse_id = w.warehouse_id
        WHERE 1=1
      `;
      const params = [];
      if (filters.category) {
        sql += ' AND m.material_category = ?';
        params.push(filters.category);
      }
      if (filters.warehouse_id) {
        sql += ' AND m.warehouse_id = ?';
        params.push(filters.warehouse_id);
      }
      if (filters.low_stock === 'true') {
        sql += ' AND m.current_stock <= m.reorder_level';
      }
      if (filters.search) {
        sql += ' AND (LOWER(m.material_name) LIKE ? OR LOWER(m.material_id) LIKE ?)';
        const q = `%${filters.search.toLowerCase()}%`;
        params.push(q, q);
      }
      sql += ' ORDER BY m.material_id';
      return db.prepare(sql).all(...params);
    },

    createMaterial(actor, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER, ROLES.INVENTORY_MANAGER]);
      const { material_name, material_category, description, uom, unit_price, reorder_level, current_stock, warehouse_id } = payload;
      if (!material_name || !material_category || !uom || unit_price == null || reorder_level == null || !warehouse_id) {
        throw new HttpError(400, 'Material name, category, UOM, unit price, reorder level, and warehouse are required.');
      }
      if (Number(unit_price) < 0 || Number(reorder_level) < 0 || Number(current_stock || 0) < 0) {
        throw new HttpError(400, 'Price, reorder level, and initial stock cannot be negative.');
      }
      const wh = db.prepare('SELECT warehouse_id FROM warehouses WHERE warehouse_id = ?').get(warehouse_id);
      if (!wh) throw new HttpError(400, `Invalid warehouse ID: ${warehouse_id}`);

      const rows = db.prepare('SELECT material_id FROM materials').all();
      let max = 2000;
      for (const r of rows) {
        const n = Number.parseInt(String(r.material_id).replace('MAT-', ''), 10);
        if (!Number.isNaN(n) && n > max) max = n;
      }
      const materialId = `MAT-${max + 1}`;
      const stock = Number(current_stock || 0);

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(`
          INSERT INTO materials (material_id, material_name, material_category, description, uom, unit_price, reorder_level, current_stock, warehouse_id, material_status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
        `).run(materialId, material_name, material_category, description || '', uom, Number(unit_price), Number(reorder_level), stock, warehouse_id);

        const invCount = db.prepare('SELECT COUNT(*) AS cnt FROM inventory').get().cnt;
        const invId = `INV-${String(invCount + 1).padStart(3, '0')}`;
        db.prepare(`
          INSERT INTO inventory (inventory_id, material_id, warehouse_id, available_quantity, reserved_quantity, reorder_level, last_updated_date)
          VALUES (?, ?, ?, ?, 0, ?, ?)
        `).run(invId, materialId, warehouse_id, stock, Number(reorder_level), todayIso());

        if (stock > 0) {
          const movId = nextId(db, 'stock_movements', 'movement_id', 'MOV');
          db.prepare(`
            INSERT INTO stock_movements (movement_id, material_id, warehouse_id, movement_type, quantity, reference_document, movement_date, remarks, created_by)
            VALUES (?, ?, ?, 'INITIAL', ?, 'OPENING_STOCK', ?, 'Opening balance on material creation', ?)
          `).run(movId, materialId, warehouse_id, stock, todayIso(), actor.user_id);
        }
        logAudit(db, 'MATERIAL', materialId, 'CREATE', actor, material_name);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      return db.prepare('SELECT * FROM materials WHERE material_id = ?').get(materialId);
    },

    updateMaterial(actor, materialId, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER, ROLES.INVENTORY_MANAGER]);
      const cur = db.prepare('SELECT * FROM materials WHERE material_id = ?').get(materialId);
      if (!cur) throw new HttpError(404, 'Material not found.');
      const nextPrice = payload.unit_price != null ? Number(payload.unit_price) : cur.unit_price;
      const nextReorder = payload.reorder_level != null ? Number(payload.reorder_level) : cur.reorder_level;
      if (nextPrice < 0 || nextReorder < 0) {
        throw new HttpError(400, 'Unit price and reorder level must be non-negative.');
      }
      db.prepare(`
        UPDATE materials
        SET material_name = ?, material_category = ?, description = ?, uom = ?, unit_price = ?, reorder_level = ?, warehouse_id = ?, material_status = ?
        WHERE material_id = ?
      `).run(
        payload.material_name ?? cur.material_name,
        payload.material_category ?? cur.material_category,
        payload.description ?? cur.description,
        payload.uom ?? cur.uom,
        nextPrice,
        nextReorder,
        payload.warehouse_id ?? cur.warehouse_id,
        payload.material_status ?? cur.material_status,
        materialId
      );
      db.prepare('UPDATE inventory SET reorder_level = ? WHERE material_id = ?').run(nextReorder, materialId);
      logAudit(db, 'MATERIAL', materialId, 'UPDATE', actor);
      return db.prepare('SELECT * FROM materials WHERE material_id = ?').get(materialId);
    },

    // ------------------------------------------------------------------------
    // STEP 1 & 2: PURCHASE REQUISITIONS & APPROVAL
    // ------------------------------------------------------------------------
    listRequisitions(actor, filters = {}) {
      let sql = `
        SELECT pr.*, m.material_name, m.uom, m.unit_price, u.full_name AS requester_name
        FROM purchase_requisitions pr
        JOIN materials m ON pr.material_id = m.material_id
        LEFT JOIN users u ON pr.requester_id = u.user_id
        WHERE 1=1
      `;
      const params = [];
      if (actor.role === ROLES.EMPLOYEE) {
        sql += ' AND pr.requester_id = ?';
        params.push(actor.user_id);
      }
      if (filters.status) {
        sql += ' AND pr.approval_status = ?';
        params.push(filters.status);
      }
      if (filters.from) {
        sql += ' AND pr.requisition_date >= ?';
        params.push(filters.from);
      }
      if (filters.to) {
        sql += ' AND pr.requisition_date <= ?';
        params.push(filters.to);
      }
      sql += ' ORDER BY pr.requisition_id DESC';
      return db.prepare(sql).all(...params);
    },

    createRequisition(actor, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.EMPLOYEE, ROLES.PURCHASE_MANAGER]);
      const { material_id, quantity, department, required_date, justification, submit_immediately } = payload;
      const qty = Number(quantity);
      if (!material_id || !qty || qty <= 0) {
        throw new HttpError(400, 'Requisition quantity must be greater than zero.');
      }
      if (!department || !required_date || !justification) {
        throw new HttpError(400, 'Department, required date, and justification are mandatory.');
      }
      const mat = db.prepare('SELECT * FROM materials WHERE material_id = ?').get(material_id);
      if (!mat || mat.material_status !== 'ACTIVE') {
        throw new HttpError(400, 'Selected material is invalid or discontinued.');
      }
      const prId = nextId(db, 'purchase_requisitions', 'requisition_id', 'PR');
      const estPrice = round2(qty * mat.unit_price);
      const initialStatus = submit_immediately === false ? 'DRAFT' : 'PENDING_APPROVAL';

      db.prepare(`
        INSERT INTO purchase_requisitions (requisition_id, requester_id, requisition_date, material_id, quantity, estimated_price, department, required_date, justification, approval_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(prId, actor.user_id, todayIso(), material_id, qty, estPrice, department, required_date, justification, initialStatus);

      logAudit(db, 'PR', prId, initialStatus === 'PENDING_APPROVAL' ? 'SUBMIT' : 'CREATE', actor, `${material_id} x ${qty}`);
      return db.prepare(`
        SELECT pr.*, m.material_name, m.uom FROM purchase_requisitions pr
        JOIN materials m ON pr.material_id = m.material_id
        WHERE pr.requisition_id = ?
      `).get(prId);
    },

    submitRequisition(actor, prId) {
      assertRole(actor, [ROLES.ADMIN, ROLES.EMPLOYEE, ROLES.PURCHASE_MANAGER]);
      const pr = db.prepare('SELECT * FROM purchase_requisitions WHERE requisition_id = ?').get(prId);
      if (!pr) throw new HttpError(404, 'Purchase requisition not found.');
      if (actor.role === ROLES.EMPLOYEE && pr.requester_id !== actor.user_id) {
        throw new HttpError(403, 'Employees can only submit their own requisitions.');
      }
      if (pr.approval_status !== 'DRAFT') {
        throw new HttpError(400, `Cannot submit requisition in status '${pr.approval_status}'.`);
      }
      if (pr.quantity <= 0) {
        throw new HttpError(400, 'Requisition quantity must be greater than zero.');
      }
      db.prepare("UPDATE purchase_requisitions SET approval_status = 'PENDING_APPROVAL' WHERE requisition_id = ?").run(prId);
      logAudit(db, 'PR', prId, 'SUBMIT', actor);
      return db.prepare('SELECT * FROM purchase_requisitions WHERE requisition_id = ?').get(prId);
    },

    approveRequisition(actor, prId) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER]);
      const pr = db.prepare('SELECT * FROM purchase_requisitions WHERE requisition_id = ?').get(prId);
      if (!pr) throw new HttpError(404, 'Purchase requisition not found.');
      if (pr.approval_status !== 'PENDING_APPROVAL') {
        throw new HttpError(400, `Invalid state transition: cannot approve requisition in status '${pr.approval_status}'.`);
      }
      db.prepare(`
        UPDATE purchase_requisitions
        SET approval_status = 'APPROVED', approved_by = ?, approved_at = ?
        WHERE requisition_id = ?
      `).run(actor.user_id, todayIso(), prId);
      logAudit(db, 'PR', prId, 'APPROVE', actor);
      return db.prepare('SELECT * FROM purchase_requisitions WHERE requisition_id = ?').get(prId);
    },

    rejectRequisition(actor, prId, reason) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER]);
      const pr = db.prepare('SELECT * FROM purchase_requisitions WHERE requisition_id = ?').get(prId);
      if (!pr) throw new HttpError(404, 'Purchase requisition not found.');
      if (pr.approval_status !== 'PENDING_APPROVAL') {
        throw new HttpError(400, `Invalid state transition: cannot reject requisition in status '${pr.approval_status}'.`);
      }
      if (!reason || !String(reason).trim()) {
        throw new HttpError(400, 'Rejection reason is mandatory.');
      }
      db.prepare(`
        UPDATE purchase_requisitions
        SET approval_status = 'REJECTED', rejection_reason = ?, approved_by = ?, approved_at = ?
        WHERE requisition_id = ?
      `).run(String(reason).trim(), actor.user_id, todayIso(), prId);
      logAudit(db, 'PR', prId, 'REJECT', actor, reason);
      return db.prepare('SELECT * FROM purchase_requisitions WHERE requisition_id = ?').get(prId);
    },

    // ------------------------------------------------------------------------
    // STEP 3: RFQ AND VENDOR QUOTATIONS
    // ------------------------------------------------------------------------
    listRfqs(filters = {}) {
      let sql = `
        SELECT r.*, v.vendor_name, v.city AS vendor_city, m.material_name, m.uom, m.unit_price AS catalog_price,
               ROUND(r.quantity * r.quoted_price, 2) AS total_quote_value
        FROM rfq_quotations r
        JOIN vendors v ON r.vendor_id = v.vendor_id
        JOIN materials m ON r.material_id = m.material_id
        WHERE 1=1
      `;
      const params = [];
      if (filters.requisition_id) {
        sql += ' AND r.requisition_id = ?';
        params.push(filters.requisition_id);
      }
      if (filters.material_id) {
        sql += ' AND r.material_id = ?';
        params.push(filters.material_id);
      }
      if (filters.status) {
        sql += ' AND r.quotation_status = ?';
        params.push(filters.status);
      }
      sql += ' ORDER BY r.rfq_id DESC';
      return db.prepare(sql).all(...params);
    },

    compareQuotations(requisitionId, materialId) {
      let sql = `
        SELECT r.*, v.vendor_name, v.payment_terms, m.material_name, m.uom, m.unit_price AS catalog_price,
               ROUND(r.quantity * r.quoted_price, 2) AS total_quote_value
        FROM rfq_quotations r
        JOIN vendors v ON r.vendor_id = v.vendor_id
        JOIN materials m ON r.material_id = m.material_id
        WHERE 1=1
      `;
      const params = [];
      if (requisitionId) {
        sql += ' AND r.requisition_id = ?';
        params.push(requisitionId);
      }
      if (materialId) {
        sql += ' AND r.material_id = ?';
        params.push(materialId);
      }
      sql += ' ORDER BY r.quoted_price ASC, r.delivery_time ASC';
      const rows = db.prepare(sql).all(...params);
      if (rows.length === 0) return [];
      const minPrice = Math.min(...rows.map((r) => r.quoted_price));
      const minLead = Math.min(...rows.map((r) => r.delivery_time));
      return rows.map((r) => ({
        ...r,
        is_lowest_price: r.quoted_price === minPrice,
        is_fastest_delivery: r.delivery_time === minLead,
        savings_vs_catalog: round2((r.catalog_price - r.quoted_price) * r.quantity)
      }));
    },

    createRfq(actor, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER]);
      const { requisition_id, vendor_id, material_id, quantity, quoted_price, validity_date, delivery_time, notes } = payload;
      const qty = Number(quantity);
      const price = Number(quoted_price);
      const lead = Number.parseInt(delivery_time, 10);
      if (!vendor_id || !material_id || !qty || qty <= 0 || !price || price <= 0 || !lead || lead <= 0 || !validity_date) {
        throw new HttpError(400, 'Vendor, material, positive quantity, quoted price, validity date, and delivery time are required.');
      }
      const v = db.prepare('SELECT * FROM vendors WHERE vendor_id = ?').get(vendor_id);
      if (!v || v.vendor_status !== 'ACTIVE') {
        throw new HttpError(400, 'Selected vendor does not exist or is not ACTIVE.');
      }
      if (requisition_id) {
        const pr = db.prepare('SELECT * FROM purchase_requisitions WHERE requisition_id = ?').get(requisition_id);
        if (!pr || (pr.approval_status !== 'APPROVED' && pr.approval_status !== 'PO_CREATED')) {
          throw new HttpError(400, 'RFQs can only be linked to APPROVED purchase requisitions.');
        }
      }
      const rfqId = nextId(db, 'rfq_quotations', 'rfq_id', 'RFQ');
      db.prepare(`
        INSERT INTO rfq_quotations (rfq_id, requisition_id, vendor_id, material_id, quantity, quoted_price, validity_date, delivery_time, quotation_status, notes, created_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'QUOTED', ?, ?)
      `).run(rfqId, requisition_id || null, vendor_id, material_id, qty, price, validity_date, lead, notes || '', todayIso());
      logAudit(db, 'RFQ', rfqId, 'CREATE', actor, `${vendor_id} @ ${price}`);
      return db.prepare('SELECT * FROM rfq_quotations WHERE rfq_id = ?').get(rfqId);
    },

    selectQuotation(actor, rfqId) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER]);
      const rfq = db.prepare('SELECT * FROM rfq_quotations WHERE rfq_id = ?').get(rfqId);
      if (!rfq) throw new HttpError(404, 'Quotation not found.');
      if (rfq.quotation_status !== 'OPEN' && rfq.quotation_status !== 'QUOTED') {
        throw new HttpError(400, `Cannot select quotation in status '${rfq.quotation_status}'.`);
      }
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare("UPDATE rfq_quotations SET quotation_status = 'SELECTED' WHERE rfq_id = ?").run(rfqId);
        if (rfq.requisition_id) {
          db.prepare("UPDATE rfq_quotations SET quotation_status = 'REJECTED' WHERE requisition_id = ? AND rfq_id <> ? AND quotation_status IN ('OPEN', 'QUOTED')")
            .run(rfq.requisition_id, rfqId);
        }
        logAudit(db, 'RFQ', rfqId, 'SELECT_BEST', actor);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      return db.prepare('SELECT * FROM rfq_quotations WHERE rfq_id = ?').get(rfqId);
    },

    // ------------------------------------------------------------------------
    // STEP 4: PURCHASE ORDER CREATION & APPROVAL
    // ------------------------------------------------------------------------
    listPurchaseOrders(filters = {}) {
      let sql = `
        SELECT po.*, v.vendor_name, v.city AS vendor_city, v.gst_number, v.payment_terms,
               m.material_name, m.uom, m.warehouse_id AS default_warehouse_id,
               (po.quantity - po.received_quantity) AS outstanding_quantity
        FROM purchase_orders po
        JOIN vendors v ON po.vendor_id = v.vendor_id
        JOIN materials m ON po.material_id = m.material_id
        WHERE 1=1
      `;
      const params = [];
      if (filters.status) {
        sql += ' AND po.po_status = ?';
        params.push(filters.status);
      }
      if (filters.vendor_id) {
        sql += ' AND po.vendor_id = ?';
        params.push(filters.vendor_id);
      }
      if (filters.material_id) {
        sql += ' AND po.material_id = ?';
        params.push(filters.material_id);
      }
      if (filters.from) {
        sql += ' AND po.order_date >= ?';
        params.push(filters.from);
      }
      if (filters.to) {
        sql += ' AND po.order_date <= ?';
        params.push(filters.to);
      }
      sql += ' ORDER BY po.po_id DESC';
      return db.prepare(sql).all(...params);
    },

    createPurchaseOrder(actor, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER]);
      const { requisition_id, rfq_id, vendor_id, material_id, quantity, unit_price, tax_rate = 18, expected_delivery_date } = payload;

      let resolvedVendor = vendor_id;
      let resolvedMaterial = material_id;
      let resolvedQty = Number(quantity);
      let resolvedPrice = Number(unit_price);

      db.exec('BEGIN IMMEDIATE');
      try {
        if (rfq_id) {
          const rfq = db.prepare('SELECT * FROM rfq_quotations WHERE rfq_id = ?').get(rfq_id);
          if (!rfq) throw new HttpError(404, 'Referenced RFQ not found.');
          resolvedVendor = resolvedVendor || rfq.vendor_id;
          resolvedMaterial = resolvedMaterial || rfq.material_id;
          resolvedQty = resolvedQty || rfq.quantity;
          resolvedPrice = resolvedPrice || rfq.quoted_price;
        }

        if (requisition_id) {
          const pr = db.prepare('SELECT * FROM purchase_requisitions WHERE requisition_id = ?').get(requisition_id);
          if (!pr) throw new HttpError(404, 'Referenced Purchase Requisition not found.');
          if (pr.approval_status !== 'APPROVED') {
            throw new HttpError(400, `Purchase Order can only be generated from an APPROVED requisition (current: ${pr.approval_status}).`);
          }
          resolvedMaterial = resolvedMaterial || pr.material_id;
          resolvedQty = resolvedQty || pr.quantity;
        }

        if (!resolvedVendor || !resolvedMaterial || !resolvedQty || resolvedQty <= 0 || !resolvedPrice || resolvedPrice <= 0 || !expected_delivery_date) {
          throw new HttpError(400, 'Valid vendor, material, positive quantity, unit price, and expected delivery date are required.');
        }

        const vendor = db.prepare('SELECT * FROM vendors WHERE vendor_id = ?').get(resolvedVendor);
        if (!vendor || vendor.vendor_status !== 'ACTIVE') {
          throw new HttpError(400, `Vendor '${resolvedVendor}' is invalid or not ACTIVE (status: ${vendor?.vendor_status || 'MISSING'}).`);
        }

        const mat = db.prepare('SELECT * FROM materials WHERE material_id = ?').get(resolvedMaterial);
        if (!mat || mat.material_status !== 'ACTIVE') {
          throw new HttpError(400, `Material '${resolvedMaterial}' is invalid or discontinued.`);
        }

        const rate = Number(tax_rate);
        const totalAmount = round2(resolvedQty * resolvedPrice);
        const taxAmount = round2(totalAmount * (rate / 100));
        const grandTotal = round2(totalAmount + taxAmount);
        const poId = nextId(db, 'purchase_orders', 'po_id', 'PO');

        db.prepare(`
          INSERT INTO purchase_orders (po_id, requisition_id, rfq_id, vendor_id, order_date, expected_delivery_date, material_id, quantity, received_quantity, unit_price, total_amount, tax_rate, tax_amount, grand_total, po_status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'PENDING_APPROVAL')
        `).run(poId, requisition_id || null, rfq_id || null, resolvedVendor, todayIso(), expected_delivery_date, resolvedMaterial, resolvedQty, resolvedPrice, totalAmount, rate, taxAmount, grandTotal);

        if (requisition_id) {
          db.prepare("UPDATE purchase_requisitions SET approval_status = 'PO_CREATED' WHERE requisition_id = ?").run(requisition_id);
        }
        if (rfq_id) {
          db.prepare("UPDATE rfq_quotations SET quotation_status = 'SELECTED' WHERE rfq_id = ?").run(rfq_id);
        }

        logAudit(db, 'PO', poId, 'CREATE', actor, `${resolvedVendor} / ${resolvedMaterial} x ${resolvedQty}`);
        db.exec('COMMIT');
        return db.prepare('SELECT * FROM purchase_orders WHERE po_id = ?').get(poId);
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },

    approvePurchaseOrder(actor, poId) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER]);
      const po = db.prepare('SELECT * FROM purchase_orders WHERE po_id = ?').get(poId);
      if (!po) throw new HttpError(404, 'Purchase order not found.');
      if (po.po_status !== 'PENDING_APPROVAL') {
        throw new HttpError(400, `Cannot approve PO in status '${po.po_status}'.`);
      }
      db.prepare("UPDATE purchase_orders SET po_status = 'APPROVED', approved_by = ?, approved_at = ? WHERE po_id = ?")
        .run(actor.user_id, todayIso(), poId);
      logAudit(db, 'PO', poId, 'APPROVE', actor);
      return db.prepare('SELECT * FROM purchase_orders WHERE po_id = ?').get(poId);
    },

    rejectPurchaseOrder(actor, poId, reason) {
      assertRole(actor, [ROLES.ADMIN, ROLES.PURCHASE_MANAGER]);
      const po = db.prepare('SELECT * FROM purchase_orders WHERE po_id = ?').get(poId);
      if (!po) throw new HttpError(404, 'Purchase order not found.');
      if (po.po_status !== 'PENDING_APPROVAL') {
        throw new HttpError(400, `Cannot reject PO in status '${po.po_status}'.`);
      }
      if (!reason || !String(reason).trim()) {
        throw new HttpError(400, 'Rejection reason is mandatory.');
      }
      db.prepare("UPDATE purchase_orders SET po_status = 'REJECTED', rejection_reason = ?, approved_by = ?, approved_at = ? WHERE po_id = ?")
        .run(String(reason).trim(), actor.user_id, todayIso(), poId);
      logAudit(db, 'PO', poId, 'REJECT', actor, reason);
      return db.prepare('SELECT * FROM purchase_orders WHERE po_id = ?').get(poId);
    },

    // ------------------------------------------------------------------------
    // STEP 5 & 6: GOODS RECEIPT & INVENTORY MANAGEMENT
    // ------------------------------------------------------------------------
    listGoodsReceipts(filters = {}) {
      let sql = `
        SELECT gr.*, po.vendor_id, v.vendor_name, m.material_name, m.uom, w.warehouse_name
        FROM goods_receipts gr
        JOIN purchase_orders po ON gr.po_id = po.po_id
        JOIN vendors v ON po.vendor_id = v.vendor_id
        JOIN materials m ON gr.material_id = m.material_id
        JOIN warehouses w ON gr.warehouse_id = w.warehouse_id
        WHERE 1=1
      `;
      const params = [];
      if (filters.po_id) {
        sql += ' AND gr.po_id = ?';
        params.push(filters.po_id);
      }
      if (filters.warehouse_id) {
        sql += ' AND gr.warehouse_id = ?';
        params.push(filters.warehouse_id);
      }
      if (filters.from) {
        sql += ' AND gr.receipt_date >= ?';
        params.push(filters.from);
      }
      if (filters.to) {
        sql += ' AND gr.receipt_date <= ?';
        params.push(filters.to);
      }
      sql += ' ORDER BY gr.gr_id DESC';
      return db.prepare(sql).all(...params);
    },

    recordGoodsReceipt(actor, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.INVENTORY_MANAGER]);
      const { po_id, received_quantity, rejected_quantity = 0, warehouse_id, remarks } = payload;
      const recQty = Number(received_quantity);
      const rejQty = Number(rejected_quantity || 0);

      if (!po_id || !recQty || recQty <= 0 || rejQty < 0 || rejQty > recQty || !warehouse_id) {
        throw new HttpError(400, 'Valid PO, positive received quantity, valid rejected quantity (<= received), and warehouse are required.');
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        const po = db.prepare('SELECT * FROM purchase_orders WHERE po_id = ?').get(po_id);
        if (!po) throw new HttpError(404, 'Purchase order not found.');
        if (po.po_status !== 'APPROVED' && po.po_status !== 'PARTIALLY_RECEIVED') {
          throw new HttpError(400, `Cannot receive goods against PO in status '${po.po_status}'.`);
        }

        const outstanding = round2(po.quantity - po.received_quantity);
        if (recQty > outstanding) {
          throw new HttpError(
            400,
            `Excess Goods Receipt rejected: received (${recQty}) exceeds outstanding PO quantity (${outstanding}).`
          );
        }

        const wh = db.prepare('SELECT warehouse_id FROM warehouses WHERE warehouse_id = ?').get(warehouse_id);
        if (!wh) throw new HttpError(400, `Invalid warehouse '${warehouse_id}'.`);

        const acceptedQty = round2(recQty - rejQty);
        const inspectionStatus = rejQty === 0 ? 'PASSED' : acceptedQty === 0 ? 'FAILED' : 'PARTIAL_REJECT';
        const grId = nextId(db, 'goods_receipts', 'gr_id', 'GR');
        const today = todayIso();

        db.prepare(`
          INSERT INTO goods_receipts (gr_id, po_id, material_id, received_quantity, rejected_quantity, accepted_quantity, receipt_date, warehouse_id, inspection_status, remarks, received_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(grId, po.po_id, po.material_id, recQty, rejQty, acceptedQty, today, warehouse_id, inspectionStatus, remarks || '', actor.user_id);

        const newPoRecv = round2(po.received_quantity + recQty);
        const newPoStatus = newPoRecv >= po.quantity ? 'FULLY_RECEIVED' : 'PARTIALLY_RECEIVED';
        db.prepare('UPDATE purchase_orders SET received_quantity = ?, po_status = ? WHERE po_id = ?')
          .run(newPoRecv, newPoStatus, po.po_id);

        // Update stock ONLY for accepted_quantity (rejected goods never enter inventory)
        if (acceptedQty > 0) {
          const inv = db.prepare('SELECT * FROM inventory WHERE material_id = ? AND warehouse_id = ?')
            .get(po.material_id, warehouse_id);

          if (inv) {
            db.prepare('UPDATE inventory SET available_quantity = available_quantity + ?, last_updated_date = ? WHERE inventory_id = ?')
              .run(acceptedQty, today, inv.inventory_id);
          } else {
            const mat = db.prepare('SELECT reorder_level FROM materials WHERE material_id = ?').get(po.material_id);
            const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM inventory').get().cnt;
            const invId = `INV-${String(cnt + 1).padStart(3, '0')}`;
            db.prepare(`
              INSERT INTO inventory (inventory_id, material_id, warehouse_id, available_quantity, reserved_quantity, reorder_level, last_updated_date)
              VALUES (?, ?, ?, ?, 0, ?, ?)
            `).run(invId, po.material_id, warehouse_id, acceptedQty, mat.reorder_level, today);
          }

          db.prepare('UPDATE materials SET current_stock = current_stock + ? WHERE material_id = ?')
            .run(acceptedQty, po.material_id);

          const movId = nextId(db, 'stock_movements', 'movement_id', 'MOV');
          db.prepare(`
            INSERT INTO stock_movements (movement_id, material_id, warehouse_id, movement_type, quantity, reference_document, movement_date, remarks, created_by)
            VALUES (?, ?, ?, 'GR_RECEIPT', ?, ?, ?, ?, ?)
          `).run(movId, po.material_id, warehouse_id, acceptedQty, grId, today, `Accepted ${acceptedQty} (Rejected ${rejQty}) from ${po.po_id}`, actor.user_id);
        }

        logAudit(db, 'GR', grId, 'CREATE', actor, `PO=${po.po_id}, Accepted=${acceptedQty}, Rejected=${rejQty}`);
        db.exec('COMMIT');
        return db.prepare('SELECT * FROM goods_receipts WHERE gr_id = ?').get(grId);
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },

    listInventory(filters = {}) {
      let sql = `
        SELECT i.*, m.material_name, m.material_category, m.uom, m.unit_price,
               ROUND(i.available_quantity * m.unit_price, 2) AS stock_value,
               w.warehouse_name,
               CASE WHEN i.available_quantity <= i.reorder_level THEN 'LOW_STOCK' ELSE 'ADEQUATE' END AS alert_status
        FROM inventory i
        JOIN materials m ON i.material_id = m.material_id
        JOIN warehouses w ON i.warehouse_id = w.warehouse_id
        WHERE 1=1
      `;
      const params = [];
      if (filters.warehouse_id) {
        sql += ' AND i.warehouse_id = ?';
        params.push(filters.warehouse_id);
      }
      if (filters.low_stock === 'true') {
        sql += ' AND i.available_quantity <= i.reorder_level';
      }
      sql += ' ORDER BY i.inventory_id';
      return db.prepare(sql).all(...params);
    },

    adjustInventory(actor, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.INVENTORY_MANAGER]);
      const { material_id, warehouse_id, movement_type, quantity, remarks } = payload;
      const qty = Number(quantity);
      if (!material_id || !warehouse_id || !['ISSUE', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT'].includes(movement_type) || !qty || qty <= 0) {
        throw new HttpError(400, 'Valid material, warehouse, movement type (ISSUE/ADJUSTMENT_IN/ADJUSTMENT_OUT), and positive quantity are required.');
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        const inv = db.prepare('SELECT * FROM inventory WHERE material_id = ? AND warehouse_id = ?').get(material_id, warehouse_id);
        const delta = movement_type === 'ADJUSTMENT_IN' ? qty : -qty;

        if (!inv && delta < 0) {
          throw new HttpError(400, 'Negative inventory is not allowed.');
        }

        if (inv) {
          const nextQty = round2(inv.available_quantity + delta);
          if (nextQty < 0) {
            throw new HttpError(400, `Negative inventory prevented: available (${inv.available_quantity}) is less than issue quantity (${qty}).`);
          }
          db.prepare('UPDATE inventory SET available_quantity = ?, last_updated_date = ? WHERE inventory_id = ?')
            .run(nextQty, todayIso(), inv.inventory_id);
        } else {
          const mat = db.prepare('SELECT reorder_level FROM materials WHERE material_id = ?').get(material_id);
          const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM inventory').get().cnt;
          const invId = `INV-${String(cnt + 1).padStart(3, '0')}`;
          db.prepare(`
            INSERT INTO inventory (inventory_id, material_id, warehouse_id, available_quantity, reserved_quantity, reorder_level, last_updated_date)
            VALUES (?, ?, ?, ?, 0, ?, ?)
          `).run(invId, material_id, warehouse_id, qty, mat?.reorder_level || 0, todayIso());
        }

        db.prepare('UPDATE materials SET current_stock = current_stock + ? WHERE material_id = ?').run(delta, material_id);
        const movId = nextId(db, 'stock_movements', 'movement_id', 'MOV');
        db.prepare(`
          INSERT INTO stock_movements (movement_id, material_id, warehouse_id, movement_type, quantity, reference_document, movement_date, remarks, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(movId, material_id, warehouse_id, movement_type, qty, `ADJ-${movId}`, todayIso(), remarks || '', actor.user_id);

        logAudit(db, 'INVENTORY', `${material_id}@${warehouse_id}`, movement_type, actor, `Qty=${qty}`);
        db.exec('COMMIT');
        return db.prepare('SELECT * FROM inventory WHERE material_id = ? AND warehouse_id = ?').get(material_id, warehouse_id);
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },

    listStockMovements(filters = {}) {
      let sql = `
        SELECT sm.*, m.material_name, m.uom, w.warehouse_name
        FROM stock_movements sm
        JOIN materials m ON sm.material_id = m.material_id
        JOIN warehouses w ON sm.warehouse_id = w.warehouse_id
        WHERE 1=1
      `;
      const params = [];
      if (filters.material_id) {
        sql += ' AND sm.material_id = ?';
        params.push(filters.material_id);
      }
      if (filters.warehouse_id) {
        sql += ' AND sm.warehouse_id = ?';
        params.push(filters.warehouse_id);
      }
      if (filters.movement_type) {
        sql += ' AND sm.movement_type = ?';
        params.push(filters.movement_type);
      }
      if (filters.from) {
        sql += ' AND sm.movement_date >= ?';
        params.push(filters.from);
      }
      if (filters.to) {
        sql += ' AND sm.movement_date <= ?';
        params.push(filters.to);
      }
      sql += ' ORDER BY sm.movement_id DESC';
      return db.prepare(sql).all(...params);
    },

    // ------------------------------------------------------------------------
    // STEP 7: SUPPLIER INVOICE VERIFICATION (THREE-WAY MATCH)
    // ------------------------------------------------------------------------
    listInvoices(filters = {}) {
      let sql = `
        SELECT inv.*, v.vendor_name, po.quantity AS po_quantity, po.unit_price AS po_unit_price,
               ROUND(inv.total_amount - inv.paid_amount, 2) AS outstanding_amount,
               COALESCE((SELECT SUM(accepted_quantity) FROM goods_receipts gr WHERE gr.po_id = inv.po_id), 0) AS accepted_gr_quantity
        FROM supplier_invoices inv
        JOIN vendors v ON inv.vendor_id = v.vendor_id
        JOIN purchase_orders po ON inv.po_id = po.po_id
        WHERE 1=1
      `;
      const params = [];
      if (filters.status) {
        sql += ' AND inv.verification_status = ?';
        params.push(filters.status);
      }
      if (filters.vendor_id) {
        sql += ' AND inv.vendor_id = ?';
        params.push(filters.vendor_id);
      }
      sql += ' ORDER BY inv.invoice_id DESC';
      return db.prepare(sql).all(...params);
    },

    createInvoice(actor, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.ACCOUNTS_PAYABLE]);
      const { vendor_invoice_no, po_id, gr_id, invoice_date, invoiced_quantity, invoice_amount, tax_amount } = payload;
      const qty = Number(invoiced_quantity);
      const netAmt = Number(invoice_amount);

      if (!vendor_invoice_no || !po_id || !qty || qty <= 0 || !netAmt || netAmt <= 0) {
        throw new HttpError(400, 'Vendor invoice number, PO ID, positive invoiced quantity, and invoice amount are required.');
      }

      const dup = db.prepare('SELECT invoice_id FROM supplier_invoices WHERE vendor_invoice_no = ?').get(String(vendor_invoice_no).trim());
      if (dup) {
        throw new HttpError(409, `Duplicate invoice number rejected: '${vendor_invoice_no}' already exists (${dup.invoice_id}).`);
      }

      const po = db.prepare('SELECT * FROM purchase_orders WHERE po_id = ?').get(po_id);
      if (!po) throw new HttpError(404, 'Purchase order not found.');

      const resolvedTax = tax_amount != null ? round2(Number(tax_amount)) : round2(netAmt * (po.tax_rate / 100));
      const totalAmount = round2(netAmt + resolvedTax);
      const invoiceId = nextId(db, 'supplier_invoices', 'invoice_id', 'INV');

      let resolvedGrId = gr_id || null;
      if (!resolvedGrId) {
        const latestGr = db.prepare('SELECT gr_id FROM goods_receipts WHERE po_id = ? ORDER BY gr_id DESC LIMIT 1').get(po_id);
        if (latestGr) resolvedGrId = latestGr.gr_id;
      }

      db.prepare(`
        INSERT INTO supplier_invoices (invoice_id, vendor_invoice_no, vendor_id, po_id, gr_id, invoice_date, invoiced_quantity, invoice_amount, tax_amount, total_amount, paid_amount, verification_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PENDING_VERIFICATION')
      `).run(invoiceId, String(vendor_invoice_no).trim(), po.vendor_id, po.po_id, resolvedGrId, invoice_date || todayIso(), qty, netAmt, resolvedTax, totalAmount);

      logAudit(db, 'INVOICE', invoiceId, 'CREATE', actor, `VendorInv=${vendor_invoice_no}`);
      return db.prepare('SELECT * FROM supplier_invoices WHERE invoice_id = ?').get(invoiceId);
    },

    verifyInvoice(actor, invoiceId, options = {}) {
      assertRole(actor, [ROLES.ADMIN, ROLES.ACCOUNTS_PAYABLE]);
      const inv = db.prepare('SELECT * FROM supplier_invoices WHERE invoice_id = ?').get(invoiceId);
      if (!inv) throw new HttpError(404, 'Supplier invoice not found.');
      if (!['PENDING_VERIFICATION', 'MISMATCH_REVIEW'].includes(inv.verification_status)) {
        throw new HttpError(400, `Cannot verify invoice in status '${inv.verification_status}'.`);
      }

      const po = db.prepare('SELECT * FROM purchase_orders WHERE po_id = ?').get(inv.po_id);
      const grAgg = db.prepare('SELECT COALESCE(SUM(accepted_quantity), 0) AS accepted_qty FROM goods_receipts WHERE po_id = ?').get(inv.po_id);
      const acceptedGrQty = Number(grAgg.accepted_qty || 0);
      const expectedNet = round2(inv.invoiced_quantity * po.unit_price);
      const amtDiff = Math.abs(inv.invoice_amount - expectedNet);

      let status = 'VERIFIED';
      let reason = null;

      if (options.force_approve_mismatch) {
        status = 'VERIFIED';
        reason = `Manual AP override: ${options.override_note || 'Approved after discrepancy review'}`;
      } else if (options.reject_invoice) {
        status = 'REJECTED';
        reason = options.override_note || 'Rejected during 3-way match verification';
      } else if (acceptedGrQty <= 0) {
        status = 'MISMATCH_REVIEW';
        reason = '3-Way Match Discrepancy: No accepted Goods Receipt exists for this PO';
      } else if (inv.invoiced_quantity > po.quantity) {
        status = 'MISMATCH_REVIEW';
        reason = `3-Way Match Discrepancy: Invoiced qty (${inv.invoiced_quantity}) exceeds PO qty (${po.quantity})`;
      } else if (inv.invoiced_quantity > acceptedGrQty) {
        status = 'MISMATCH_REVIEW';
        reason = `3-Way Match Discrepancy: Invoiced qty (${inv.invoiced_quantity}) exceeds accepted GR qty (${acceptedGrQty})`;
      } else if (amtDiff > 0.05) {
        status = 'MISMATCH_REVIEW';
        reason = `3-Way Match Discrepancy: Invoice net amount (${inv.invoice_amount}) differs from PO expected (${expectedNet})`;
      }

      db.prepare(`
        UPDATE supplier_invoices
        SET verification_status = ?, mismatch_reason = ?, verified_by = ?, verified_at = ?
        WHERE invoice_id = ?
      `).run(status, reason, actor.user_id, todayIso(), invoiceId);

      logAudit(db, 'INVOICE', invoiceId, 'THREE_WAY_MATCH', actor, `${status}: ${reason || 'Matched'}`);
      return db.prepare('SELECT * FROM supplier_invoices WHERE invoice_id = ?').get(invoiceId);
    },

    // ------------------------------------------------------------------------
    // STEP 8: PAYMENT PROCESSING
    // ------------------------------------------------------------------------
    listPayments(filters = {}) {
      let sql = `
        SELECT p.*, v.vendor_name, inv.vendor_invoice_no, inv.total_amount AS invoice_total
        FROM payment_records p
        JOIN vendors v ON p.vendor_id = v.vendor_id
        JOIN supplier_invoices inv ON p.invoice_id = inv.invoice_id
        WHERE 1=1
      `;
      const params = [];
      if (filters.vendor_id) {
        sql += ' AND p.vendor_id = ?';
        params.push(filters.vendor_id);
      }
      if (filters.invoice_id) {
        sql += ' AND p.invoice_id = ?';
        params.push(filters.invoice_id);
      }
      sql += ' ORDER BY p.payment_id DESC';
      return db.prepare(sql).all(...params);
    },

    processPayment(actor, payload) {
      assertRole(actor, [ROLES.ADMIN, ROLES.ACCOUNTS_PAYABLE]);
      const { invoice_id, payment_amount, payment_method, transaction_reference, remarks } = payload;
      const amt = round2(Number(payment_amount));

      if (!invoice_id || !amt || amt <= 0 || !payment_method || !transaction_reference) {
        throw new HttpError(400, 'Invoice ID, positive payment amount, method, and unique transaction reference are required.');
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        const inv = db.prepare('SELECT * FROM supplier_invoices WHERE invoice_id = ?').get(invoice_id);
        if (!inv) throw new HttpError(404, 'Supplier invoice not found.');
        if (!['VERIFIED', 'PARTIALLY_PAID'].includes(inv.verification_status)) {
          throw new HttpError(
            400,
            `Payment blocked: invoice must be VERIFIED or PARTIALLY_PAID (current: ${inv.verification_status}).`
          );
        }

        const outstanding = round2(inv.total_amount - inv.paid_amount);
        if (amt > outstanding) {
          throw new HttpError(400, `Payment amount (${amt}) exceeds outstanding invoice balance (${outstanding}).`);
        }

        const dupRef = db.prepare('SELECT payment_id FROM payment_records WHERE transaction_reference = ?').get(String(transaction_reference).trim());
        if (dupRef) {
          throw new HttpError(409, `Duplicate transaction reference '${transaction_reference}'.`);
        }

        const paymentId = nextId(db, 'payment_records', 'payment_id', 'PAY');
        const newPaid = round2(inv.paid_amount + amt);
        const nextInvStatus = newPaid >= inv.total_amount ? 'PAID' : 'PARTIALLY_PAID';
        const payStatus = nextInvStatus === 'PAID' ? 'CLEARED' : 'RECORDED';

        db.prepare(`
          INSERT INTO payment_records (payment_id, invoice_id, vendor_id, payment_date, payment_amount, payment_method, payment_status, transaction_reference, processed_by, remarks)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(paymentId, inv.invoice_id, inv.vendor_id, todayIso(), amt, payment_method, payStatus, String(transaction_reference).trim(), actor.user_id, remarks || '');

        db.prepare('UPDATE supplier_invoices SET paid_amount = ?, verification_status = ? WHERE invoice_id = ?')
          .run(newPaid, nextInvStatus, inv.invoice_id);

        logAudit(db, 'PAYMENT', paymentId, 'CREATE', actor, `Invoice=${inv.invoice_id}, Amount=${amt}`);
        db.exec('COMMIT');
        return db.prepare('SELECT * FROM payment_records WHERE payment_id = ?').get(paymentId);
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },

    // ------------------------------------------------------------------------
    // DASHBOARD KPIs & REPORTING ANALYTICS
    // ------------------------------------------------------------------------
    getDashboardAnalytics() {
      const kpis = {
        totalVendors: db.prepare("SELECT COUNT(*) AS c FROM vendors WHERE vendor_status = 'ACTIVE'").get().c,
        totalMaterials: db.prepare("SELECT COUNT(*) AS c FROM materials WHERE material_status = 'ACTIVE'").get().c,
        pendingRequisitions: db.prepare("SELECT COUNT(*) AS c FROM purchase_requisitions WHERE approval_status = 'PENDING_APPROVAL'").get().c,
        approvedPurchaseOrders: db.prepare("SELECT COUNT(*) AS c FROM purchase_orders WHERE po_status IN ('APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED')").get().c,
        totalPurchaseValue: round2(db.prepare("SELECT COALESCE(SUM(grand_total), 0) AS s FROM purchase_orders WHERE po_status <> 'REJECTED'").get().s),
        currentInventoryValue: round2(db.prepare('SELECT COALESCE(SUM(i.available_quantity * m.unit_price), 0) AS s FROM inventory i JOIN materials m ON i.material_id = m.material_id').get().s),
        lowStockItems: db.prepare('SELECT COUNT(*) AS c FROM inventory WHERE available_quantity <= reorder_level').get().c,
        pendingInvoices: db.prepare("SELECT COUNT(*) AS c FROM supplier_invoices WHERE verification_status IN ('PENDING_VERIFICATION', 'MISMATCH_REVIEW')").get().c,
        outstandingPayments: round2(db.prepare("SELECT COALESCE(SUM(total_amount - paid_amount), 0) AS s FROM supplier_invoices WHERE verification_status NOT IN ('REJECTED', 'PAID')").get().s)
      };

      const monthlySpend = db.prepare(`
        SELECT SUBSTR(order_date, 1, 7) AS month,
               ROUND(SUM(grand_total), 2) AS total_spend,
               COUNT(*) AS po_count
        FROM purchase_orders
        WHERE po_status <> 'REJECTED'
        GROUP BY SUBSTR(order_date, 1, 7)
        ORDER BY month ASC
      `).all();

      const poStatusDistribution = db.prepare(`
        SELECT po_status AS status, COUNT(*) AS count, ROUND(SUM(grand_total), 2) AS value
        FROM purchase_orders
        GROUP BY po_status
      `).all();

      const inventoryByWarehouse = db.prepare(`
        SELECT w.warehouse_id, w.warehouse_name,
               COUNT(i.inventory_id) AS sku_count,
               ROUND(COALESCE(SUM(i.available_quantity * m.unit_price), 0), 2) AS stock_value
        FROM warehouses w
        LEFT JOIN inventory i ON w.warehouse_id = i.warehouse_id
        LEFT JOIN materials m ON i.material_id = m.material_id
        GROUP BY w.warehouse_id, w.warehouse_name
      `).all();

      const vendorPerformance = db.prepare(`
        SELECT v.vendor_id, v.vendor_name,
               COUNT(DISTINCT po.po_id) AS po_count,
               ROUND(COALESCE(SUM(po.grand_total), 0), 2) AS total_spend,
               ROUND(COALESCE(SUM(gr.rejected_quantity), 0), 2) AS total_rejected_qty,
               ROUND(COALESCE(SUM(gr.received_quantity), 0), 2) AS total_received_qty
        FROM vendors v
        LEFT JOIN purchase_orders po ON v.vendor_id = po.vendor_id AND po.po_status <> 'REJECTED'
        LEFT JOIN goods_receipts gr ON po.po_id = gr.po_id
        GROUP BY v.vendor_id, v.vendor_name
        HAVING po_count > 0
        ORDER BY total_spend DESC
      `).all();

      const lowStockAlerts = db.prepare(`
        SELECT i.inventory_id, m.material_id, m.material_name, m.uom, i.warehouse_id,
               i.available_quantity, i.reorder_level, (i.reorder_level - i.available_quantity) AS deficit
        FROM inventory i
        JOIN materials m ON i.material_id = m.material_id
        WHERE i.available_quantity <= i.reorder_level
        ORDER BY deficit DESC
      `).all();

      const recentAudit = db.prepare('SELECT * FROM audit_logs ORDER BY audit_id DESC LIMIT 12').all();

      return {
        kpis,
        monthlySpend,
        poStatusDistribution,
        inventoryByWarehouse,
        vendorPerformance,
        lowStockAlerts,
        recentAudit
      };
    },

    getReport(type, filters = {}) {
      const dateCond = (col) => {
        let s = '';
        const p = [];
        if (filters.from) { s += ` AND ${col} >= ?`; p.push(filters.from); }
        if (filters.to) { s += ` AND ${col} <= ?`; p.push(filters.to); }
        return { s, p };
      };

      switch (type) {
        case 'vendor-purchasing': {
          const { s, p } = dateCond('po.order_date');
          return db.prepare(`
            SELECT v.vendor_id, v.vendor_name, v.city, COUNT(po.po_id) AS po_count,
                   ROUND(COALESCE(SUM(po.total_amount),0),2) AS net_amount,
                   ROUND(COALESCE(SUM(po.tax_amount),0),2) AS tax_amount,
                   ROUND(COALESCE(SUM(po.grand_total),0),2) AS grand_total
            FROM vendors v
            LEFT JOIN purchase_orders po ON v.vendor_id = po.vendor_id AND po.po_status <> 'REJECTED' ${s}
            WHERE (? = '' OR v.vendor_id = ?)
            GROUP BY v.vendor_id, v.vendor_name, v.city
            ORDER BY grand_total DESC
          `).all(...p, filters.vendor_id || '', filters.vendor_id || '');
        }
        case 'material-purchasing': {
          const { s, p } = dateCond('po.order_date');
          return db.prepare(`
            SELECT m.material_id, m.material_name, m.material_category, m.uom,
                   COALESCE(SUM(po.quantity),0) AS total_ordered_qty,
                   ROUND(COALESCE(SUM(po.grand_total),0),2) AS total_spend
            FROM materials m
            LEFT JOIN purchase_orders po ON m.material_id = po.material_id AND po.po_status <> 'REJECTED' ${s}
            WHERE (? = '' OR m.material_id = ?)
            GROUP BY m.material_id, m.material_name, m.material_category, m.uom
            ORDER BY total_spend DESC
          `).all(...p, filters.material_id || '', filters.material_id || '');
        }
        case 'monthly-expenditure':
          return db.prepare(`
            SELECT SUBSTR(order_date, 1, 7) AS month, COUNT(*) AS po_count,
                   ROUND(SUM(total_amount),2) AS net_amount,
                   ROUND(SUM(tax_amount),2) AS tax_amount,
                   ROUND(SUM(grand_total),2) AS grand_total
            FROM purchase_orders WHERE po_status <> 'REJECTED'
            GROUP BY SUBSTR(order_date, 1, 7) ORDER BY month ASC
          `).all();
        case 'pr-status':
          return this.listRequisitions({ role: ROLES.ADMIN }, filters);
        case 'po-status':
          return this.listPurchaseOrders(filters);
        case 'gr-history':
          return this.listGoodsReceipts(filters);
        case 'current-stock':
          return this.listInventory(filters);
        case 'low-stock':
          return this.listInventory({ ...filters, low_stock: 'true' });
        case 'inventory-valuation':
          return db.prepare(`
            SELECT i.warehouse_id, w.warehouse_name, m.material_category,
                   COUNT(*) AS sku_count,
                   ROUND(SUM(i.available_quantity),2) AS total_units,
                   ROUND(SUM(i.available_quantity * m.unit_price),2) AS valuation
            FROM inventory i
            JOIN materials m ON i.material_id = m.material_id
            JOIN warehouses w ON i.warehouse_id = w.warehouse_id
            WHERE (? = '' OR i.warehouse_id = ?)
            GROUP BY i.warehouse_id, w.warehouse_name, m.material_category
            ORDER BY valuation DESC
          `).all(filters.warehouse_id || '', filters.warehouse_id || '');
        case 'invoice-status':
          return this.listInvoices(filters);
        case 'outstanding-payments':
          return db.prepare(`
            SELECT inv.invoice_id, inv.vendor_invoice_no, inv.vendor_id, v.vendor_name, inv.po_id,
                   inv.invoice_date, inv.total_amount, inv.paid_amount,
                   ROUND(inv.total_amount - inv.paid_amount, 2) AS outstanding_balance,
                   inv.verification_status
            FROM supplier_invoices inv
            JOIN vendors v ON inv.vendor_id = v.vendor_id
            WHERE inv.total_amount > inv.paid_amount AND inv.verification_status <> 'REJECTED'
            ORDER BY outstanding_balance DESC
          `).all();
        case 'quotation-comparison':
          return this.compareQuotations(filters.requisition_id, filters.material_id);
        default:
          throw new HttpError(400, `Unknown report type '${type}'.`);
      }
    }
  };
}

export function toCsv(rows) {
  if (!rows || rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const esc = (v) => {
    const str = v == null ? '' : String(v);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
}
