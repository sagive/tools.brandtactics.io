// Local auth-flow test. Usage: node scripts/local-auth-test.mjs <baseUrl> <email>
// Mints a magic-link JWT with the LOCAL AUTH_SECRET, follows /api/auth/verify,
// then checks the cookie works against /api/auth/session (the login-loop scenario).
import { SignJWT } from 'jose';

const base = process.argv[2] || 'http://localhost:3100';
const email = (process.argv[3] || '').toLowerCase();
const secret = new TextEncoder().encode(process.env.AUTH_SECRET || 'local_test_secret');

const token = await new SignJWT({ email, type: 'magiclink' })
  .setProtectedHeader({ alg: 'HS256' })
  .setIssuedAt()
  .setExpirationTime('15m')
  .sign(secret);

const out = [];
const log = (k, v) => out.push(`${k}: ${v}`);

// 1) verify -> expect 307 to /dashboard + Set-Cookie  (needs a DB; SKIP_VERIFY=1 mints the session cookie directly)
let loc = '';
let cookie = '';
let verifyOk = true;
if (process.env.SKIP_VERIFY === '1') {
  const session = await new SignJWT({
    userId: 'local-test', email, role: 'admin', name: 'Local Test', avatar_url: '', accessible_clients: ['all'], status: 'active',
  }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('30d').sign(secret);
  cookie = `bt_session_token=${session}`;
  log('verify', 'SKIPPED (no DB) - session cookie minted directly');
} else {
  const v = await fetch(`${base}/api/auth/verify?token=${token}`, { redirect: 'manual' });
  loc = v.headers.get('location') || '';
  const setCookie = v.headers.get('set-cookie') || '';
  log('verify status', v.status);
  log('verify location', loc);
  log('verify cache-control', v.headers.get('cache-control'));
  log('cookie set', /bt_session_token=/.test(setCookie));
  cookie = (setCookie.match(/bt_session_token=[^;]+/) || [''])[0];
  verifyOk = v.status >= 300 && v.status < 400 && /\/dashboard$/.test(loc);
}

// 2) session with cookie (cache-busted like the client now does)
const s = await fetch(`${base}/api/auth/session?_=${Date.now()}`, { headers: { cookie }, cache: 'no-store' });
const sj = await s.json();
log('session status', s.status);
log('session authenticated', sj.authenticated);
log('session user', sj.user ? `${sj.user.email} (${sj.user.role})` : 'null');
log('session cache-control', s.headers.get('cache-control'));

// 3) session WITHOUT cookie must be unauthenticated and still not cacheable
const n = await fetch(`${base}/api/auth/session?_=${Date.now()}`, { cache: 'no-store' });
const nj = await n.json();
log('no-cookie authenticated', nj.authenticated);

console.log(out.join('\n'));
const ok = verifyOk && sj.authenticated === true && nj.authenticated === false;
console.log(ok ? '\nRESULT: PASS' : '\nRESULT: FAIL');
process.exit(ok ? 0 : 1);
