'use strict';
const crypto = require('node:crypto');
const MODULES = Object.freeze(['kjarni','brunaholf','slokkvitaeki','heimdall','gatt']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PUBLIC = 'id,installation_id,label,modules,state,expires_at,revision,created_at,updated_at';
const HASH = /^[0-9a-f]{64}$/;
const hash = secret => crypto.createHash('sha256').update(secret).digest('hex');
const newKey = id => { const secret = crypto.randomBytes(32).toString('base64url'); return {key:'lc1.'+id+'.'+secret,credential_hash:hash(secret)}; };
const json = (statusCode,body) => ({statusCode,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'},body:JSON.stringify(body)});
const header = (event,name) => Object.entries(event.headers||{}).find(([k])=>k.toLowerCase()===name)?.[1] || '';
const envReady = env => env.LICENSE_REGISTRY_ENABLED==='true' && /^[1-9]\d{0,9}$/.test(env.LICENSE_REGISTRY_OWNER_UID||'');
const originFor = env => env.LICENSE_REGISTRY_ORIGIN || 'https://brunaholf.netlify.app';
function owner(event,identity,env) {
  if (!envReady(env)||!identity||identity.villa||identity.via!=='kaka'||!identity.stjornandi||String(identity.uid)!==env.LICENSE_REGISTRY_OWNER_UID) return false;
  try { return new URL(originFor(env)).host===header(event,'host') &&
    (event.httpMethod==='GET'||header(event,'origin')===originFor(env)); } catch (_) { return false; }
}
function payload(input, now=Date.now()) {
  if (!input||typeof input!=='object') return null;
  const label=typeof input.label==='string'?input.label.trim():'';
  const mods=Array.isArray(input.modules)?[...new Set(input.modules)]:[];
  const exp=typeof input.expires_at==='string'?Date.parse(input.expires_at):NaN;
  if (!label||label.length>100||!mods.length||mods.some(x=>!MODULES.includes(x))||
      !Number.isFinite(exp)||exp<now-366*86400000||exp>now+3660*86400000||
      !['active','paused'].includes(input.state)) return null;
  return {label,modules:mods,state:input.state,expires_at:new Date(exp).toISOString()};
}
function safeRow(row) {
  if (!row) return null;
  return Object.fromEntries(PUBLIC.split(',').map(k=>[k,row[k]]));
}
function parseKey(value) {
  if (typeof value!=='string'||value.length>100) return null;
  const [prefix,id,secret,extra]=value.split('.');
  if (extra!==undefined||prefix!=='lc1'||!UUID.test(id)||!/^[A-Za-z0-9_-]{43}$/.test(secret||'')) return null;
  return {id,secret};
}
function validLicense(row,credential,feature,now=Date.now()) {
  if (!row||!credential||row.id!==credential.id||!UUID.test(row.installation_id||'')||
      !HASH.test(row.credential_hash||'')||row.state!=='active'||!Array.isArray(row.modules)||
      row.modules.some(x=>!MODULES.includes(x))||!Number.isFinite(Date.parse(row.expires_at))||Date.parse(row.expires_at)<=now) return false;
  const a=Buffer.from(row.credential_hash,'hex'), b=Buffer.from(hash(credential.secret),'hex');
  return crypto.timingSafeEqual(a,b)&&(!feature||(MODULES.includes(feature)&&row.modules.includes(feature)));
}
async function authenticate(event,store,feature,env=process.env,now=Date.now()) {
  if(!envReady(env)) return null;
  const a=header(event,'authorization');
  if(!a.startsWith('Bearer ')) return null;
  const c=parseKey(a.slice(7));
  if(!c) return null;
  const row=await store.byId(c.id);
  if(!validLicense(row,c,feature,now)) return null;
  return {installation_id:row.installation_id,modules:[...row.modules],expires_at:row.expires_at,revision:row.revision};
}
async function handleAdmin(event,deps,env=process.env,now=Date.now()) {
  if(!envReady(env)) return json(503,{error:'Leyfisstýring er ekki virk.'});
  try {
    if(!owner(event,await deps.identity(event),env))return json(403,{error:'Aðgangur hafnað.'});
    if(event.httpMethod==='GET')return json(200,{licenses:(await deps.store.list()).map(safeRow),modules:MODULES});
    if(event.httpMethod!=='POST')return json(405,{error:'Aðferð ekki leyfð.'});
    if(typeof event.body!=='string'||event.body.length>8192)return json(400,{error:'Ógild beiðni.'});
    let b;try{b=JSON.parse(event.body)}catch(_){return json(400,{error:'Ógild beiðni.'})}
    if(!b||typeof b!=='object'||Array.isArray(b))return json(400,{error:'Ógild beiðni.'});
    const uid=Number(env.LICENSE_REGISTRY_OWNER_UID), at=new Date(now).toISOString();
    if(b.action==='create'){
      const p=payload(b,now);
      if(!p||Date.parse(p.expires_at)<=now)return json(400,{error:'Athugaðu heiti, einingar og gildistíma.'});
      const id=crypto.randomUUID(), c=newKey(id);
      const row=await deps.store.create({...p,id,installation_id:crypto.randomUUID(),credential_hash:c.credential_hash,created_by:uid,updated_by:uid,created_at:at,updated_at:at,revision:1});
      if(!row||row.id!==id)return json(502,{error:'Vistun tókst ekki.'});
      return json(201,{license:safeRow(row),key:c.key});
    }
    if(!UUID.test(b.id||'')||!Number.isSafeInteger(b.revision)||b.revision<1)return json(400,{error:'Ógilt kerfisleyfi.'});
    const current=await deps.store.byId(b.id);
    if(!current||current.revision!==b.revision)return json(409,{error:'Leyfið hefur breyst eða finnst ekki. Uppfærðu listann.'});
    let patch,c;
    if(b.action==='update'){
      patch=payload(b,now);if(!patch)return json(400,{error:'Ógildar leyfisstillingar.'});
    } else if(b.action==='rotate'){
      c=newKey(b.id);patch={credential_hash:c.credential_hash};
    }else return json(400,{error:'Óþekkt aðgerð.'});
    const row=await deps.store.update(b.id,b.revision,{...patch,updated_by:uid,updated_at:at,revision:b.revision+1});
    if(!row||row.revision!==b.revision+1)return json(409,{error:'Leyfið hefur breyst. Uppfærðu listann.'});
    return json(200,{license:safeRow(row),...(c?{key:c.key}:{})});
  }catch(_){return json(502,{error:'Ekki náðist að staðfesta eða vista leyfið.'})}
}
async function handleStatus(event,store,env=process.env,now=Date.now()) {
  if(event.httpMethod!=='POST')return json(405,{error:'Method not allowed'});
  try{
    const r=await authenticate(event,store,null,env,now);
    return r?json(200,{valid:true,...r}):json(403,{valid:false});
  }catch(_){return json(503,{valid:false})}
}
module.exports={MODULES,PUBLIC,UUID,newKey,parseKey,validLicense,authenticate,handleAdmin,handleStatus,envReady,safeRow};
