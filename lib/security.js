// Password hashing (scrypt), opaque server-side sessions, input validation.
import crypto from 'crypto';

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(pw, salt, SCRYPT.keylen, SCRYPT).toString('hex');
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt}$${h}`;
}
// Supports new format and legacy "salt:hash" (scrypt 32-byte, default params).
export function verifyPassword(pw, stored) {
  try {
    if (!stored) return false;
    if (stored.startsWith('scrypt$')) {
      const [, N, r, p, salt, h] = stored.split('$');
      const calc = crypto.scryptSync(pw, salt, Buffer.from(h, 'hex').length,
        { N: +N, r: +r, p: +p, maxmem: 128 * 1024 * 1024 });
      return crypto.timingSafeEqual(Buffer.from(h, 'hex'), calc);
    }
    const [salt, h] = stored.split(':');
    if (!salt || !h) return false;
    const calc = crypto.scryptSync(pw, salt, Buffer.from(h, 'hex').length);
    return crypto.timingSafeEqual(Buffer.from(h, 'hex'), calc);
  } catch { return false; }
}
export const needsRehash = (stored) => !String(stored || '').startsWith('scrypt$16384$');
// Burn equivalent time for unknown emails (no user-enumeration timing oracle).
const DUMMY = hashPassword(crypto.randomBytes(16).toString('hex'));
export const dummyVerify = (pw) => verifyPassword(pw || '', DUMMY);

export const newSessionToken = () => crypto.randomBytes(32).toString('base64url');
export const tokenHash = (t) => crypto.createHash('sha256').update(t).digest('hex');
export const ipHash = (ip) => ip
  ? crypto.createHash('sha256').update(String(ip) + (process.env.SESSION_SECRET || '')).digest('hex')
  : null;

export function clientIp(req) {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

// ---- validation helpers (throw {status,error} via fail()) ----
export const fail = (status, error) => { throw Object.assign(new Error(error), { status, expose: true }); };
export function str(v, { field, max = 120, min = 0, required = false } = {}) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && s.length < Math.max(1, min)) fail(400, `${field} required hai`);
  if (s.length > max) fail(400, `${field} bohat lamba hai`);
  if (min && s && s.length < min) fail(400, `${field} bohat chota hai`);
  return s;
}
export function email(v) {
  const s = str(v, { field: 'Email', max: 190, required: true }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) fail(400, 'Sahi email likho');
  return s;
}
export function phone(v, required = false) {
  const s = str(v, { field: 'Phone', max: 32, required });
  if (s && !/^[+0-9][0-9\s-]{6,30}$/.test(s)) fail(400, 'Sahi phone number likho');
  return s;
}
export function intIn(v, { field, min = 0, max = 10000000, required = false, def = null } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) fail(400, `${field} required hai`);
    return def;
  }
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < min || n > max) fail(400, `${field} sahi number likho (${min}–${max})`);
  return n;
}
export function idStr(v, field = 'ID') {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > 64 || !/^[A-Za-z0-9-]+$/.test(s)) fail(400, `${field} ghalat hai`);
  return s;
}
