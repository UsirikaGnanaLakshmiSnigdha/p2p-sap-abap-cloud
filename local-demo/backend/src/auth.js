import crypto from 'node:crypto';

const TOKEN_SECRET = process.env.P2P_TOKEN_SECRET || 'p2p-abap-cloud-demo-secret-key-2026';

export const ROLES = {
  ADMIN: 'ADMIN',
  PURCHASE_MANAGER: 'PURCHASE_MANAGER',
  INVENTORY_MANAGER: 'INVENTORY_MANAGER',
  ACCOUNTS_PAYABLE: 'ACCOUNTS_PAYABLE',
  EMPLOYEE: 'EMPLOYEE'
};

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash).split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function signToken(payload, expiresInSeconds = 60 * 60 * 12) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + expiresInSeconds
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(`${header}.${body}`).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return decoded;
}

export class HttpError extends Error {
  constructor(status, message, code = 'BUSINESS_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function assertRole(user, allowedRoles) {
  if (!user) {
    throw new HttpError(401, 'Authentication required.', 'UNAUTHORIZED');
  }
  if (user.role === ROLES.ADMIN) return;
  if (!allowedRoles.includes(user.role)) {
    throw new HttpError(
      403,
      `Access denied for role '${user.role}'. Required role: ${allowedRoles.join(' or ')}.`,
      'FORBIDDEN'
    );
  }
}
