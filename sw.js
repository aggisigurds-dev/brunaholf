// sw.js — PWA installability + cache bust v20261202sw1
//
// Chrome requires a service worker for "Add to Home Screen" to install a real
// app (otherwise it is a Chrome shortcut). This worker does NOT cache app
// code. Every request goes to the network.
//
// Without this SW, the installed PWA on Android (WebAPK) uses the browser's
// default HTTP cache — which can serve stale HTML indefinitely after install,
// with no programmatic way to bust it. That's exactly what happened: Agnar's
// Samsung showed an old version of the Brunakerfis page because the WebAPK
// was serving cached HTML from the install date.
//
// CACHE_NAME is bumped whenever phones/PCs must drop leftover Cache Storage.
// Changing this file's bytes is what makes browsers install a new worker
// (skipWaiting + clients.claim). On activate we delete EVERY Cache Storage
// bucket, including names we never created, so a device that once ran a
// caching worker cannot keep serving stale content forever.
//
// Same pattern as slokkvitaeki/sw.js (proven since 31.08.2026).
//
// 25.12.2026 (verk 11536bfc): ein undantekning frá gegnumstreyminu. Bregðist
// SÍÐUHLEÐSLA vegna netleysis birtist lítil síða sem segir það, í stað
// villusíðu vafrans. Hún er strengur í þessari skrá (NETLAUST). Áfram er EKKERT
// geymt: hvorki kóði, gögn né svör. Sama og í slokkvitaeki/sw.js.
const CACHE_NAME = 'bh-sw-v20261202sw1';

// Síðan sjálf. Engar skrár að utan: netið er farið þegar hún birtist. Hún reynir aftur þegar vafrinn segir netið komið og annars á
// 5–30 sek. fresti, en endurhleður aðeins þegar þjónninn svarar (/build.json), mest þrisvar á tveimur mínútum svo hún lendi aldrei í lykkju.
// Orðalagið er almennt því sw.js nær líka yfir vettvangsappið, vefinn og aðrar síður á léninu.
const NETLAUST = `<!doctype html><html lang="is"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ekkert netsamband</title><style>
html{height:100%;background:#0c0f16;color:#fff;font:17px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
body{margin:0;min-height:100%;display:grid;place-items:center;text-align:center}
main{padding:1.5em;max-width:24em}h1{margin:0 0 .4em;font-size:1.6em;line-height:1.2}p{margin:0 0 1.2em;color:#d5dbe6}
button{min-height:48px;padding:.7em 1.6em;border:0;border-radius:10px;background:#fff;color:#11141c;font:inherit;font-weight:700;cursor:pointer}
button:focus-visible{outline:3px solid #ffb066;outline-offset:3px}#stada{min-height:1.5em;margin:1em 0 0;font-size:.9em;color:#aeb8c8}
@media (pointer:coarse) and (min-width:700px){html{font-size:32px}}
</style></head><body><main><h1 id="titill">Ekkert netsamband</h1>
<p>Síðan náðist ekki. Hún opnast sjálf þegar sambandið kemur aftur.</p>
<button type="button" id="aftur">Reyna aftur</button><p id="stada" role="status"></p></main><script>
(function(){
var LYKILL='netlaust_endurhlod',bid=5000,timi=0,iGangi=false,stada=document.getElementById('stada');
if(navigator.onLine)document.getElementById('titill').textContent='Næ ekki sambandi';
function fyrri(){try{return JSON.parse(sessionStorage.getItem(LYKILL)||'[]').filter(function(t){return Date.now()-t<120000;});}catch(e){return null;}}
function sjalfvirkt(){var f=fyrri();if(!f||f.length>=3)return false;f.push(Date.now());try{sessionStorage.setItem(LYKILL,JSON.stringify(f));}catch(e){return false;}return true;}
function naesta(){clearTimeout(timi);timi=setTimeout(kanna,bid);bid=Math.min(bid*2,30000);}
function kanna(){if(iGangi)return;if(document.hidden){naesta();return;}iGangi=true;
fetch('/build.json?t='+Date.now(),{cache:'no-store'}).then(function(){iGangi=false;if(sjalfvirkt())location.reload();else stada.textContent='Sambandið er komið. Ýttu á Reyna aftur.';},function(){iGangi=false;naesta();});}
document.getElementById('aftur').addEventListener('click',function(){stada.textContent='Reyni aftur …';location.reload();});
addEventListener('online',function(){bid=5000;kanna();});
document.addEventListener('visibilitychange',function(){if(!document.hidden)kanna();});
naesta();
})();
</script></body></html>`;

// Aðeins síður sem fólk opnar: ekki iframe, ekki form (POST), ekki föll og ekki skrár (PDF, myndir, .js).
function erSida(request) {
  if (request.mode !== 'navigate' || request.method !== 'GET' || request.destination !== 'document') return false;
  const slod = new URL(request.url).pathname;
  return !/^\/(api|\.netlify)\//.test(slod) && (!/\.[a-z0-9]+$/i.test(slod) || /\.html$/i.test(slod));
}

self.addEventListener('install', (event) => {
  // Allt nema síðuhleðslur fer beint á netið án þess að vekja þennan þráð (sama og Chrome gerði við tóma hlustarann áður).
  // Vafrar sem þekkja ekki addRoutes fara gegnum hlustarann neðst, sem svarar engu og lætur vafrann um beiðnina.
  if (event.addRoutes) {
    try {
      event.waitUntil(Promise.resolve(event.addRoutes(['cors', 'no-cors', 'same-origin'].map((requestMode) => ({ condition: { requestMode }, source: 'network' })))).catch(() => {}));
    } catch (_) { /* eldri útgáfa af addRoutes */ }
  }
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (_) { /* Cache Storage unavailable */ }
    try { await self.clients.claim(); } catch (_) { /* ignore */ }
    // Keep CACHE_NAME referenced so the string cannot be tree-shaken out of
    // the file (browsers compare SW bytes; the version must stay in the body).
    void CACHE_NAME;
  })());
});

self.addEventListener('fetch', (event) => {
  // Network passthrough. respondWith is called ONLY for page loads, and then
  // with the network's own response untouched. Everything else uses the
  // browser's normal HTTP cache (the ?v= versioned JS/CSS). Cache Storage is
  // never written.
  // ALDREI kveikja á navigationPreload hér: vafrinn sækti þá föll, skrár og iframe TVISVAR (forsókn + venjuleg beiðni,
  // mælt 25.12.2026) og GET á fall getur keyrt verk.
  if (!erSida(event.request)) return;
  event.respondWith((async () => {
    try { return await fetch(event.request); } catch (_) {
      return new Response(NETLAUST, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
  })());
});
