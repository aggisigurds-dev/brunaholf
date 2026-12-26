'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const G=require('../netlify/functions/_heimdall-google-login');
const cfg={id:'example.apps.googleusercontent.com',secret:'not-a-real-secret',email:'admin@gmail.com'};
const now=Date.now();
const {attempt,sealed}=G.makeAttempt('server-session-secret',now);
const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'k1',use:'sig',alg:'RS256'};
const t=Math.floor(now/1000);
const valid={iss:'https://accounts.google.com',aud:cfg.id,sub:'google-subject',email:cfg.email,email_verified:true,nonce:attempt.nonce,iat:t,exp:t+3600};
function signed(payload=valid,header={alg:'RS256',kid:'k1'}) {
  const a=Buffer.from(JSON.stringify(header)).toString('base64url')+'.'+Buffer.from(JSON.stringify(payload)).toString('base64url');
  return a+'.'+crypto.sign('RSA-SHA256',Buffer.from(a),privateKey).toString('base64url');
}
test('explicit config, production hostname, no fallback to Drive credentials',()=>{
  assert.equal(G.config({GOOGLE_OAUTH_CLIENT_ID:cfg.id,GOOGLE_OAUTH_CLIENT_SECRET:cfg.secret}),null);
  assert.equal(G.config({HEIMDALL_GOOGLE_LOGIN_ENABLED:'false'}),null);
  assert.deepEqual(G.config({HEIMDALL_GOOGLE_LOGIN_ENABLED:'true',HEIMDALL_GOOGLE_CLIENT_ID:cfg.id,HEIMDALL_GOOGLE_CLIENT_SECRET:cfg.secret,HEIMDALL_GOOGLE_ADMIN_EMAIL:cfg.email}),cfg);
  assert.equal(G.hostOK({headers:{host:'brunaholf.netlify.app'}}),true);
  assert.equal(G.hostOK({headers:{host:'preview.netlify.app'}}),false);
});
test('state sealed to browser, missing, tampered, wrong or expired state rejected',()=>{
  assert.deepEqual(G.readAttempt(sealed,attempt.state,'server-session-secret',now),attempt);
  for(const item of [null,'',sealed+'a',sealed.replace(/^[^.]+/,'wrong')])
    assert.equal(G.readAttempt(item,attempt.state,'server-session-secret',now),null);
  assert.equal(G.readAttempt(sealed,'hmg.wrong','server-session-secret',now),null);
  assert.equal(G.readAttempt(sealed,attempt.state,'rotated-secret',now),null);
  assert.equal(G.readAttempt(sealed,attempt.state,'server-session-secret',now+600000),null);
});
test('Google requests only authentication scope, no Drive or refresh token',()=>{
  const u=new URL(G.authUrl(cfg,attempt)),p=u.searchParams;
  assert.equal(u.origin,'https://accounts.google.com');
  assert.equal(p.get('scope'),'openid email');
  assert.equal(p.get('redirect_uri'),G.REDIRECT);
  assert.equal(p.get('nonce'),attempt.nonce);
  assert.equal(p.get('state'),attempt.state);
  assert.equal(p.get('code_challenge_method'),'S256');
  assert.equal(p.get('access_type'),'online');
  assert.equal(p.has('client_secret'),false);
});
test('verify signature and all identity claims, reject third-party unverified addresses',()=>{
  assert.deepEqual(G.verifyIdToken(signed(),[jwk],cfg,attempt,t),{email:cfg.email,sub:valid.sub});
  const variants=[{aud:'different'},{azp:'different'},{iss:'https://attacker.example'},{nonce:'wrong'},{exp:t-1},{iat:t-1000},
    {iat:t+200},{email_verified:false},{email_verified:'true'},{sub:''},{email:'other@gmail.com'}];
  for(const v of variants) assert.equal(G.verifyIdToken(signed({...valid,...v}),[jwk],cfg,attempt,t),null,JSON.stringify(v));
  assert.equal(G.verifyIdToken(signed(valid,{alg:'none',kid:'k1'}),[jwk],cfg,attempt,t),null);
  assert.equal(G.verifyIdToken(signed(),[],cfg,attempt,t),null);
  assert.equal(G.verifyIdToken(signed().replace(/.$/,'!'),[{...jwk,n:'wrong'}],cfg,attempt,t),null);
  const custom={...cfg,email:'admin@example.com'};
  assert.equal(G.verifyIdToken(signed({...valid,email:custom.email}),[jwk],custom,attempt,t),null);
  assert.deepEqual(G.verifyIdToken(signed({...valid,email:custom.email,hd:'example.com'}),[jwk],custom,attempt,t),{email:custom.email,sub:valid.sub});
});
test('account must already exist, unique, active admin and not locked',()=>{
  const u={id:1,virkur:true,rola:'Admin',postfang:cfg.email,notandanafn:'AS'};
  assert.equal(G.authorized([u],cfg.email,now),u);
  for (const rows of [null,[],[u,u],[{...u,virkur:false}],[{...u,rola:'Starfsmaður'}],[{...u,notandanafn:''}],[{...u,postfang:'other@gmail.com'}],[{...u,laest_til:new Date(now+1000).toISOString()}]]) assert.equal(G.authorized(rows,cfg.email,now),null);
});
test('server-side code exchange uses PKCE, verifies Google key and never accepts code as identity',async()=>{
  let calls=[];
  const mock=async (url,opt)=>{
    calls.push([url,opt]);
    if(url.includes('/token')) return {ok:true,json:async()=>({id_token:signed()})};
    return {ok:true,json:async()=>({keys:[jwk]})};
  };
  assert.deepEqual(await G.exchange('mock-code',cfg,attempt,mock),{email:cfg.email,sub:valid.sub});
  assert.equal(calls[0][1].body.get('code_verifier'),attempt.verifier);
  assert.equal(calls[0][1].body.get('client_secret'),cfg.secret);
  assert.equal(calls[1][0],'https://www.googleapis.com/oauth2/v3/certs');
  assert.equal(await G.exchange('',cfg,attempt,mock),null);
  assert.equal(await G.exchange('mock-code',cfg,attempt,async()=>({ok:false})),null);
});
test('disabled or wrong-host handler always redirects to fallback with state cookie cleared', async()=>{
  const deps={parseCookies:()=>{throw Error('must not reach');}};
  const r=await G.handle({headers:{host:'preview.netlify.app'}},{google:'start'},{pw_hash:'x',session_secret:'x'},deps);
  assert.equal(r.statusCode,303);
  assert.equal(r.headers.Location,'/adgangar.html?next=%2Fheimdall%2F&google_error=1');
  assert.match(r.multiValueHeaders['Set-Cookie'][0],/Max-Age=0/);
});

test('end-to-end mocked login: state cookie, callback, existing account, session; mismatches fail closed', async()=>{
  const names=['HEIMDALL_GOOGLE_LOGIN_ENABLED','HEIMDALL_GOOGLE_CLIENT_ID','HEIMDALL_GOOGLE_CLIENT_SECRET','HEIMDALL_GOOGLE_ADMIN_EMAIL'];
  const saved=names.map(n=>process.env[n]);
  Object.assign(process.env,{[names[0]]:'true',[names[1]]:cfg.id,[names[2]]:cfg.secret,[names[3]]:cfg.email});
  try {
    const event={headers:{host:'brunaholf.netlify.app'}}, st={pw_hash:'existing',session_secret:'server'};
    const user={id:1,rola:'Admin',virkur:true,notandanafn:'AS',postfang:cfg.email};
    let browserCookie='', rows=[user], writes=0,sessions=0, nonce='';
    const deps={parseCookies:()=>({[G.COOKIE]:browserCookie}),findUsers:async()=>rows,markLogin:async()=>{writes++;return user},sessionCookie:()=>{sessions++;return 'hub_user=fake; HttpOnly'}};
    const start=await G.handle(event,{google:'start'},st,deps);
    assert.equal(start.statusCode,303);
    const u=new URL(start.headers.Location);nonce=u.searchParams.get('nonce');
    browserCookie=start.multiValueHeaders['Set-Cookie'][0].split(';')[0].split('=')[1];
    assert.match(start.multiValueHeaders['Set-Cookie'][0],/HttpOnly; Secure; SameSite=Lax/);
    const qs={state:u.searchParams.get('state'),code:'mock-code'};
    const fetcher=async url=>({ok:true,json:async()=>url.includes('/token')?{id_token:signed({...valid,nonce,iat:Math.floor(Date.now()/1000)})}:{keys:[jwk]}});
    const good=await G.handle(event,qs,st,deps,fetcher);
    assert.equal(good.headers.Location,'/heimdall/');
    assert.equal(writes,1);assert.equal(sessions,1);
    assert.match(good.multiValueHeaders['Set-Cookie'][1],/^hub_user=/);
    for(const bad of [{...qs,state:'hmg.bad'},{...qs,error:'access_denied'}]) {
      const r=await G.handle(event,bad,st,deps,fetcher);
      assert.match(r.headers.Location,/google_error/);assert.equal(r.multiValueHeaders['Set-Cookie'].length,1);
    }
    rows=[{...user,virkur:false}];
    const blocked=await G.handle(event,qs,st,deps,fetcher);
    assert.match(blocked.headers.Location,/google_error/);
    assert.equal(writes,1);assert.equal(sessions,1);
  } finally {names.forEach((n,i)=>saved[i]===undefined?delete process.env[n]:process.env[n]=saved[i]);}
});
