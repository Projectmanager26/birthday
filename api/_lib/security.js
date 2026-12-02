const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const ITERATIONS = 100000;
const KEYLEN = 32;
const DIGEST = 'sha256';

const DEFAULT_SUPER_ADMIN = {
  email: 'pranavpatel.pps@gmail.com',
  full_name: 'Pranav Patel',
  role: 'super_admin',
  password_hash: 'bb7a360bb46e064dbbb2ccca4f50be121a4251c78530b18cf3e7276ce734dcb3',
  password_salt: 'c3e2f0f723f7f2b5446a19a8243e584b'
};

function getSupabaseAdmin() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_KEY ||
    ''
  ).trim();

  if (!url || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in Vercel Environment Variables.');
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`
      }
    }
  });
}

async function ensureDefaultSuperAdmin(supabase) {
  try {
    const { count, error } = await supabase
      .from('app_users')
      .select('id', { count: 'exact', head: true });
    if (!error && (count === 0 || count === null)) {
      await supabase.from('app_users').upsert(DEFAULT_SUPER_ADMIN, { onConflict: 'email' });
    }
  } catch (_) {}
}

function getQueryParams(req) {
  const params = {};
  if (req.query && typeof req.query === 'object') {
    Object.assign(params, req.query);
  }
  try {
    const parsed = new URL(req.url || '/', 'https://localhost');
    for (const [k, v] of parsed.searchParams.entries()) {
      params[k] = v;
    }
  } catch (_) {}
  return params;
}

async function getJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body || '{}'); } catch (_) { return {}; }
  }
  if (Buffer.isBuffer(req.body)) {
    try { return JSON.parse(req.body.toString('utf8') || '{}'); } catch (_) { return {}; }
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch (_) { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function hashSecret(plainText) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(String(plainText), salt, ITERATIONS, KEYLEN, DIGEST).toString('hex');
  return { hash, salt };
}

function verifySecret(plainText, expectedHash, salt) {
  if (!plainText || !expectedHash || !salt) return false;
  try {
    const derived = crypto.pbkdf2Sync(String(plainText), String(salt), ITERATIONS, KEYLEN, DIGEST).toString('hex');
    const a = Buffer.from(derived, 'hex');
    const b = Buffer.from(String(expectedHash), 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch (_) {
    return false;
  }
}

function getSessionSecret() {
  return (process.env.SESSION_SECRET || 'celestial-wish-v6-session-secret-key').trim();
}

function signToken(payload) {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

function requireAuth(req, res) {
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const user = verifyToken(token);
  if (!user) {
    sendJson(res, 401, { error: 'Session expired or unauthorized. Please sign in.' });
    return null;
  }
  return user;
}

module.exports = {
  getSupabaseAdmin,
  ensureDefaultSuperAdmin,
  getQueryParams,
  getJsonBody,
  sendJson,
  hashSecret,
  verifySecret,
  signToken,
  verifyToken,
  requireAuth
};
