import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './db.js';
import { HttpError, verifyToken } from './auth.js';
import { createP2PService, toCsv } from './p2pService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, '..', '..', 'frontend');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1e6) reject(new HttpError(413, 'Payload too large.'));
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new HttpError(400, 'Invalid JSON body.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

function getAuthUser(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  return verifyToken(authHeader.slice(7));
}

export function createAppServer(db = createDatabase()) {
  const service = createP2PService(db);

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;
    const method = req.method.toUpperCase();
    const query = Object.fromEntries(urlObj.searchParams.entries());

    try {
      // API Routes
      if (pathname.startsWith('/api/')) {
        if (pathname === '/api/health' && method === 'GET') {
          return sendJson(res, 200, {
            status: 'OK',
            mode: 'LOCAL_DEMO_SIMULATION',
            note: 'Local SQLite + Node.js demonstration simulating SAP ABAP Cloud RAP OData V4 behavior.'
          });
        }

        if (pathname === '/api/auth/login' && method === 'POST') {
          const body = await parseBody(req);
          return sendJson(res, 200, service.login(body.username, body.password));
        }

        const user = getAuthUser(req);
        if (!user) {
          throw new HttpError(401, 'Authentication token missing or expired.', 'UNAUTHORIZED');
        }

        if (pathname === '/api/auth/me' && method === 'GET') {
          return sendJson(res, 200, { user });
        }

        // Users
        if (pathname === '/api/users' && method === 'GET') {
          return sendJson(res, 200, { items: service.listUsers(user) });
        }
        if (pathname === '/api/users' && method === 'POST') {
          return sendJson(res, 201, service.createUser(user, await parseBody(req)));
        }
        const userPatch = pathname.match(/^\/api\/users\/([^/]+)$/);
        if (userPatch && method === 'PATCH') {
          return sendJson(res, 200, service.updateUserStatus(user, decodeURIComponent(userPatch[1]), await parseBody(req)));
        }

        // Warehouses
        if (pathname === '/api/warehouses' && method === 'GET') {
          return sendJson(res, 200, { items: service.listWarehouses() });
        }

        // Vendors
        if (pathname === '/api/vendors' && method === 'GET') {
          return sendJson(res, 200, { items: service.listVendors(query) });
        }
        if (pathname === '/api/vendors' && method === 'POST') {
          return sendJson(res, 201, service.createVendor(user, await parseBody(req)));
        }
        const vendorMatch = pathname.match(/^\/api\/vendors\/([^/]+)$/);
        if (vendorMatch && method === 'PUT') {
          return sendJson(res, 200, service.updateVendor(user, decodeURIComponent(vendorMatch[1]), await parseBody(req)));
        }

        // Materials
        if (pathname === '/api/materials' && method === 'GET') {
          return sendJson(res, 200, { items: service.listMaterials(query) });
        }
        if (pathname === '/api/materials' && method === 'POST') {
          return sendJson(res, 201, service.createMaterial(user, await parseBody(req)));
        }
        const matMatch = pathname.match(/^\/api\/materials\/([^/]+)$/);
        if (matMatch && method === 'PUT') {
          return sendJson(res, 200, service.updateMaterial(user, decodeURIComponent(matMatch[1]), await parseBody(req)));
        }

        // Purchase Requisitions
        if (pathname === '/api/requisitions' && method === 'GET') {
          return sendJson(res, 200, { items: service.listRequisitions(user, query) });
        }
        if (pathname === '/api/requisitions' && method === 'POST') {
          return sendJson(res, 201, service.createRequisition(user, await parseBody(req)));
        }
        const prSubmit = pathname.match(/^\/api\/requisitions\/([^/]+)\/submit$/);
        if (prSubmit && method === 'POST') {
          return sendJson(res, 200, service.submitRequisition(user, decodeURIComponent(prSubmit[1])));
        }
        const prApprove = pathname.match(/^\/api\/requisitions\/([^/]+)\/approve$/);
        if (prApprove && method === 'POST') {
          return sendJson(res, 200, service.approveRequisition(user, decodeURIComponent(prApprove[1])));
        }
        const prReject = pathname.match(/^\/api\/requisitions\/([^/]+)\/reject$/);
        if (prReject && method === 'POST') {
          const body = await parseBody(req);
          return sendJson(res, 200, service.rejectRequisition(user, decodeURIComponent(prReject[1]), body.reason));
        }

        // RFQs & Quotations
        if (pathname === '/api/rfqs' && method === 'GET') {
          return sendJson(res, 200, { items: service.listRfqs(query) });
        }
        if (pathname === '/api/rfqs/compare' && method === 'GET') {
          return sendJson(res, 200, { items: service.compareQuotations(query.requisition_id, query.material_id) });
        }
        if (pathname === '/api/rfqs' && method === 'POST') {
          return sendJson(res, 201, service.createRfq(user, await parseBody(req)));
        }
        const rfqSelect = pathname.match(/^\/api\/rfqs\/([^/]+)\/select$/);
        if (rfqSelect && method === 'POST') {
          return sendJson(res, 200, service.selectQuotation(user, decodeURIComponent(rfqSelect[1])));
        }

        // Purchase Orders
        if (pathname === '/api/purchase-orders' && method === 'GET') {
          return sendJson(res, 200, { items: service.listPurchaseOrders(query) });
        }
        if (pathname === '/api/purchase-orders' && method === 'POST') {
          return sendJson(res, 201, service.createPurchaseOrder(user, await parseBody(req)));
        }
        const poApprove = pathname.match(/^\/api\/purchase-orders\/([^/]+)\/approve$/);
        if (poApprove && method === 'POST') {
          return sendJson(res, 200, service.approvePurchaseOrder(user, decodeURIComponent(poApprove[1])));
        }
        const poReject = pathname.match(/^\/api\/purchase-orders\/([^/]+)\/reject$/);
        if (poReject && method === 'POST') {
          const body = await parseBody(req);
          return sendJson(res, 200, service.rejectPurchaseOrder(user, decodeURIComponent(poReject[1]), body.reason));
        }

        // Goods Receipts
        if (pathname === '/api/goods-receipts' && method === 'GET') {
          return sendJson(res, 200, { items: service.listGoodsReceipts(query) });
        }
        if (pathname === '/api/goods-receipts' && method === 'POST') {
          return sendJson(res, 201, service.recordGoodsReceipt(user, await parseBody(req)));
        }

        // Inventory & Stock Movements
        if (pathname === '/api/inventory' && method === 'GET') {
          return sendJson(res, 200, { items: service.listInventory(query) });
        }
        if (pathname === '/api/inventory/adjust' && method === 'POST') {
          return sendJson(res, 200, service.adjustInventory(user, await parseBody(req)));
        }
        if (pathname === '/api/stock-movements' && method === 'GET') {
          return sendJson(res, 200, { items: service.listStockMovements(query) });
        }

        // Supplier Invoices
        if (pathname === '/api/invoices' && method === 'GET') {
          return sendJson(res, 200, { items: service.listInvoices(query) });
        }
        if (pathname === '/api/invoices' && method === 'POST') {
          return sendJson(res, 201, service.createInvoice(user, await parseBody(req)));
        }
        const invVerify = pathname.match(/^\/api\/invoices\/([^/]+)\/verify$/);
        if (invVerify && method === 'POST') {
          return sendJson(res, 200, service.verifyInvoice(user, decodeURIComponent(invVerify[1]), await parseBody(req)));
        }

        // Payments
        if (pathname === '/api/payments' && method === 'GET') {
          return sendJson(res, 200, { items: service.listPayments(query) });
        }
        if (pathname === '/api/payments' && method === 'POST') {
          return sendJson(res, 201, service.processPayment(user, await parseBody(req)));
        }

        // Dashboard & Reports
        if (pathname === '/api/dashboard' && method === 'GET') {
          return sendJson(res, 200, service.getDashboardAnalytics());
        }
        const repMatch = pathname.match(/^\/api\/reports\/([^/]+)$/);
        if (repMatch && method === 'GET') {
          const rows = service.getReport(decodeURIComponent(repMatch[1]), query);
          if (query.format === 'csv') {
            const csv = toCsv(rows);
            res.writeHead(200, {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': `attachment; filename="${repMatch[1]}.csv"`
            });
            return res.end(csv);
          }
          return sendJson(res, 200, { items: rows });
        }

        throw new HttpError(404, `Endpoint ${method} ${pathname} not found.`, 'NOT_FOUND');
      }

      // Static Frontend Serving
      const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      let filePath = path.resolve(FRONTEND_DIR, safeRel);
      if (!filePath.startsWith(FRONTEND_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(FRONTEND_DIR, 'index.html');
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const message = err.message || 'Internal Server Error';
      if (status >= 500) console.error(err);
      sendJson(res, status, { error: message, code: err.code || 'INTERNAL_ERROR' });
    }
  });

  return { server, db, service };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createAppServer();
  server.listen(port, () => {
    console.log(`[P2P Local Demo] Server listening at http://localhost:${port}`);
    console.log(`[P2P Local Demo] Note: Local simulation of SAP ABAP Cloud RAP backend.`);
  });
}
