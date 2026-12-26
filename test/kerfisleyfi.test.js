'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const L=require('../netlify/functions/_kerfisleyfi');
const env={LICENSE_REGISTRY_ENABLED:'true',LICENSE_REGISTRY_OWNER_UID:'11'},now=Date.parse('2026-12-23T20:45:00Z');
const uid={via:'kaka',uid:11,stjornandi:true};
function fixture(){
  const rows=new Map();
  const store={list:async()=>[...rows.values()],byId:async id=>rows.get(id)||null,create:async r=>{rows.set(r.id,{...r});return rows.get(r.id)},update:async(id,rev,patch)=>{const r=rows.get(id);if(!r||r.revision!==rev)return null;const out={...r,...patch};rows.set(id,out);return out}};
  const event=(body,origin='https://brunaholf.netlify.app')=>({httpMethod:body?'POST':'GET',headers:{host:'brunaholf.netlify.app',origin},body:body&&JSON.stringify(body)});
  const admin=(body,identity=uid,e=env,origin)=>L.handleAdmin(event(body,origin),{identity:async()=>identity,store},e,now);
  const status=(key,e=env,time=now)=>L.handleStatus({httpMethod:'POST',headers:{authorization:'Bearer '+key}},store,e,time);
  const create={action:'create',label:'Test',modules:['kjarni','gatt'],state:'active',expires_at:'2027-12-23T00:00:00Z'};
  return {rows,store,admin,status,create};
}
const data=r=>JSON.parse(r.body);
test('disabled/invalid configuration does not expose registry or license decisions',async()=>{
  const f=fixture();assert.equal((await f.admin(null,uid,{})).statusCode,503);
  assert.equal((await f.status('invalid',{})).statusCode,403);
});
test('owner user with correct cookie only; nonowner, staff or cross-origin mutations denied',async()=>{
  const f=fixture();
  for(const i of [{...uid,uid:12},{...uid,via:'toki'},{...uid,stjornandi:false},{villa:401},null])
    assert.equal((await f.admin(f.create,i)).statusCode,403);
  assert.equal((await f.admin(f.create,uid,env,'https://other.invalid')).statusCode,403);
  assert.equal(f.rows.size,0);
});
test('new license generated with high entropy; plaintext returned only once',async()=>{
  const f=fixture();const r=await f.admin(f.create);assert.equal(r.statusCode,201);
  const {key,license}=data(r);assert.equal(L.parseKey(key).id,license.id);assert.ok(!('credential_hash'in license));
  assert.equal(f.rows.get(license.id).credential_hash.length,64);
  assert.ok(!JSON.stringify([...f.rows.values()]).includes(key));
  const list=data(await f.admin(null)).licenses;
  assert.equal(list.length,1);assert.ok(!JSON.stringify(list).includes('credential_hash'));assert.ok(!JSON.stringify(list).includes(key));
});
test('valid licensed modules, wrong key rejects, requested scope enforced on server',async()=>{
  const f=fixture(),out=data(await f.admin(f.create));
  assert.equal(data(await f.status(out.key)).valid,true);
  assert.equal((await f.status('lc1.'+out.license.id+'.'+crypto.randomBytes(32).toString('base64url'))).statusCode,403);
  const e={headers:{authorization:'Bearer '+out.key}};
  assert.equal((await L.authenticate(e,f.store,'gatt',env,now)).installation_id,out.license.installation_id);
  assert.equal(await L.authenticate(e,f.store,'heimdall',env,now),null);
  assert.equal(await L.authenticate(e,f.store,'unregistered',env,now),null);
});
test('pause, unpause, expiry and key rotation enforce immediately; stale updates rejected',async()=>{
  const f=fixture();const a=data(await f.admin(f.create));
  const p={...f.create,action:'update',id:a.license.id,revision:1,state:'paused'};
  assert.equal((await f.admin(p)).statusCode,200);
  assert.equal((await f.status(a.key)).statusCode,403);
  assert.equal((await f.admin(p)).statusCode,409);
  assert.equal((await f.admin({...p,state:'active',revision:2})).statusCode,200);
  assert.equal((await f.status(a.key)).statusCode,200);
  assert.equal((await f.status(a.key,env,Date.parse('2028-01-01'))).statusCode,403);
  const rotated=data(await f.admin({action:'rotate',id:a.license.id,revision:3}));
  assert.notEqual(rotated.key,a.key);assert.equal((await f.status(a.key)).statusCode,403);assert.equal((await f.status(rotated.key)).statusCode,200);
});
test('unapproved modules, expiry, row id and malformed credential rejected without mutation',async()=>{
  const f=fixture();
  for(const b of [{...f.create,modules:['*']},{...f.create,modules:[]},{...f.create,label:''},{...f.create,expires_at:'oops'},{...f.create,expires_at:'2025-01-01'},{...f.create,state:'other'}])
    assert.equal((await f.admin(b)).statusCode,400);
  assert.equal((await f.admin({action:'rotate',id:'id=gt.0',revision:1})).statusCode,400);
  for(const key of ['x','lc1.abc.secret','lc1.'+crypto.randomUUID()+'.'+crypto.randomBytes(32).toString('base64url')+'.more'])
    assert.equal((await f.status(key)).statusCode,403);
  assert.equal(f.rows.size,0);
});
test('database failure does not grant access',async()=>{
 const f=fixture(); const a=data(await f.admin(f.create));const store={...f.store,byId:async()=>{throw Error('database offline')}};
 assert.equal((await L.handleStatus({httpMethod:'POST',headers:{authorization:'Bearer '+a.key}},store,env,now)).statusCode,503);
 assert.equal((await L.handleAdmin({httpMethod:'GET',headers:{host:'brunaholf.netlify.app'}},{store:{list:async()=>{throw Error('db')}},identity:async()=>uid},env,now)).statusCode,502);
});
test('no browser CORS or cache and no credential hash in status',async()=>{
 const f=fixture(),a=data(await f.admin(f.create)),r=await f.status(a.key);
 assert.equal(r.headers['Cache-Control'],'no-store');assert.equal(r.headers['Access-Control-Allow-Origin'],undefined);assert.ok(!r.body.includes('credential_hash'));assert.ok(!r.body.includes(a.key));
});
