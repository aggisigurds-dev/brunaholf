'use strict';
// Dedicated Google OIDC login for Heimdall. Never reads or stores Drive/Gmail OAuth tokens.
const crypto = require('node:crypto');
const HOST = 'brunaholf.netlify.app';
const REDIRECT = 'https://' + HOST + '/api/hub-adgangar';
const COOKIE = '__Host-heimdall_google';
const LOGIN = '/adgangar.html?next=%2Fheimdall%2F';
const MAX_AGE = 600;
const random = () => crypto.randomBytes(32).toString('base64url');
const sha = s => crypto.createHash('sha256').update(s).digest('base64url');
const mac = (s, secret) => crypto.createHmac('sha256', secret).update(s).digest('base64url');
const equal = (a,b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
const cookie = value => COOKIE + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + (value ? MAX_AGE : 0);
const hostOK = event => String(event.headers?.host || event.headers?.Host || '').toLowerCase() === HOST;
const config = (env=process.env) => {
  if (env.HEIMDALL_GOOGLE_LOGIN_ENABLED !== 'true') return null;
  const id = env.HEIMDALL_GOOGLE_CLIENT_ID, secret = env.HEIMDALL_GOOGLE_CLIENT_SECRET;
  const email = String(env.HEIMDALL_GOOGLE_ADMIN_EMAIL || '').trim().toLowerCase();
  if (!id || !id.endsWith('.apps.googleusercontent.com') || !secret || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return {id, secret, email};
};
function makeAttempt(secret, now=Date.now()) {
  const attempt = { state:'hmg.'+random(), nonce:random(), verifier:random(), exp:now+MAX_AGE*1000 };
  const data = Buffer.from(JSON.stringify(attempt)).toString('base64url');
  return {attempt, sealed:data+'.'+mac(data,secret)};
}
function readAttempt(sealed, state, secret, now=Date.now()) {
  try {
    if (typeof sealed !== 'string' || sealed.length > 2048) return null;
    const [data,sig,extra] = sealed.split('.');
    if (extra || !equal(sig,mac(data,secret))) return null;
    const a = JSON.parse(Buffer.from(data,'base64url').toString('utf8'));
    if (!equal(a.state,state) || !Number.isFinite(a.exp) || a.exp <= now || a.exp > now+MAX_AGE*1000 ||
        !/^[A-Za-z0-9_-]{43}$/.test(a.nonce) || !/^[A-Za-z0-9_-]{43}$/.test(a.verifier)) return null;
    return a;
  } catch (_) { return null; }
}
function authUrl(c,a) {
  const p = new URLSearchParams({client_id:c.id,redirect_uri:REDIRECT,response_type:'code',scope:'openid email',
    state:a.state,nonce:a.nonce,code_challenge:sha(a.verifier),code_challenge_method:'S256',prompt:'select_account',access_type:'online'});
  return 'https://accounts.google.com/o/oauth2/v2/auth?'+p;
}
// Google OIDC: verify signature against fixed Google JWKS, issuer, audience, age and nonce.
function verifyIdToken(token, keys, c, attempt, now=Math.floor(Date.now()/1000)) {
  try {
    if (typeof token !== 'string' || token.length > 12000) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const h=JSON.parse(Buffer.from(parts[0],'base64url')), p=JSON.parse(Buffer.from(parts[1],'base64url'));
    if (h.alg !== 'RS256' || typeof h.kid !== 'string') return null;
    const k=keys.find(k=>k.kid===h.kid && k.kty==='RSA' && (!k.use || k.use==='sig') && (!k.alg || k.alg==='RS256'));
    if (!k || !crypto.verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),crypto.createPublicKey({key:k,format:'jwk'}),Buffer.from(parts[2],'base64url'))) return null;
    if (!['https://accounts.google.com','accounts.google.com'].includes(p.iss) || p.aud!==c.id ||
        (p.azp && p.azp!==c.id) || !Number.isFinite(p.exp) || p.exp<=now ||
        !Number.isFinite(p.iat) || p.iat>now+60 || p.iat<now-MAX_AGE-60 || !equal(p.nonce,attempt.nonce) ||
        typeof p.sub!=='string' || !p.sub || p.email_verified!==true || typeof p.email!=='string') return null;
    const email=p.email.toLowerCase();
    // Google is authoritative only for Gmail and managed Workspace addresses.
    if (email!==c.email || (!email.endsWith('@gmail.com') && (typeof p.hd!=='string' || email.split('@')[1]!==p.hd.toLowerCase()))) return null;
    return {email,sub:p.sub};
  } catch (_) { return null; }
}
async function exchange(code,c,a,fetcher=fetch) {
  if (typeof code!=='string' || !code || code.length>4096) return null;
  const res=await fetcher('https://oauth2.googleapis.com/token',{
    method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({code,client_id:c.id,client_secret:c.secret,redirect_uri:REDIRECT,grant_type:'authorization_code',code_verifier:a.verifier}),
    signal:AbortSignal.timeout(8000)
  });
  if (!res.ok) return null;
  const token=await res.json();
  const jwks=await fetcher('https://www.googleapis.com/oauth2/v3/certs',{signal:AbortSignal.timeout(8000)});
  if (!jwks.ok) return null;
  const keys=(await jwks.json()).keys;
  return Array.isArray(keys) ? verifyIdToken(token.id_token,keys,c,a) : null;
}
function authorized(rows,email,now=Date.now()) {
  if (!Array.isArray(rows) || rows.length!==1) return null;
  const u=rows[0];
  return u && u.virkur===true && u.rola==='Admin' && u.notandanafn && String(u.postfang).toLowerCase()===email &&
    (!u.laest_til || Date.parse(u.laest_til)<=now) ? u : null;
}
function redirect(location, cookies) {
  return {statusCode:303,headers:{Location:location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'},
    multiValueHeaders:{'Set-Cookie':cookies},body:''};
}
async function handle(event,qs,st,deps,fetcher=fetch) {
  const c=config();
  const fail=()=>redirect(LOGIN+'&google_error=1',[cookie('')]);
  if (!c || !hostOK(event) || !st?.pw_hash || !st.session_secret) return fail();
  try {
    if (qs.google==='start') {
      const {attempt,sealed}=makeAttempt(st.session_secret);
      return redirect(authUrl(c,attempt),[cookie(sealed)]);
    }
    const a=readAttempt(deps.parseCookies(event)[COOKIE],qs.state,st.session_secret);
    if (!a || qs.error) return fail();
    const identity=await exchange(qs.code,c,a,fetcher);
    if (!identity) return fail();
    const user=authorized(await deps.findUsers(identity.email),identity.email);
    if (!user) return fail();
    if (!await deps.markLogin(user.id)) return fail();
    // Same server-signed session and existing role checks as the normal login.
    return redirect('/heimdall/',[cookie(''),deps.sessionCookie(st,user)]);
  } catch (_) { return fail(); }
}
module.exports={config,hostOK,makeAttempt,readAttempt,authUrl,verifyIdToken,exchange,authorized,handle,COOKIE,REDIRECT};
