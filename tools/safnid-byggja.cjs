'use strict';
/* Safnið (verk 6055937e, 18.12.2026): safnar öllu sem hefur verið smíðað í eina skrá og vistar hana í app_kv['safnid'].
 *
 *   node tools/safnid-byggja.cjs [--senda] [--ut=<skrá>] [--fetch=0] [--kj=<slóð>] [--sl=<slóð>] [--bh=<slóð>] [--env=<.env>]
 *
 * Les AÐEINS git (refs origin/*, ekki vinnutréð — vinnutré annarra lota skiptir því engu): síður Kjarna, HTML-síður
 * Brunahólfs og Slökkvitækis og allar greinar á GitHub. `git fetch` fyrst (sleppt með --fetch=0). Ekkert er eytt.
 *
 * GÖGNIN FARA ALDREI Í REPÓIÐ (repóin eru opin). Úttakið er skrifað í _vinnuskjol (við hlið repóanna) og, með --senda, í
 * app_kv['safnid'] með þjónustulyklinum úr luna-bridge/.env; síðan safnid.html les það gegnum /api/safnid (lokað án
 * innskráningar). Lykillinn er lesinn úr skrá og aldrei prentaður.
 *
 * Greinar: „komið inn" = sameining við aðalgreinina breytir engu (líka squash-sameinaðar); annars „hálfklárað", eða
 * „gamalt" ef ekkert hefur gerst í 30 daga. Sama heiti tvisvar innan sömu tegundar og málefnis → „tvítak". Þetta eru
 * tillögur til að ákveða út frá. */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const HEIMA = path.resolve(__dirname, '..');
const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };
const flagg = (n) => process.argv.includes('--' + n);

const REPO = {
  kjarni: { nafn: 'kjarni', dir: arg('kj', path.resolve(HEIMA, '..', 'kjarni')), ref: 'origin/main', efni: 'Kjarni' },
  slokkvitaeki: { nafn: 'slokkvitaeki', dir: arg('sl', path.resolve(HEIMA, '..', 'slokkvitaeki')), ref: 'origin/master', efni: 'Slökkvitæki', vefur: 'https://slokkvitaeki.netlify.app/' },
  brunaholf: { nafn: 'brunaholf', dir: arg('bh', HEIMA), ref: 'origin/main', efni: 'Brunahólf', vefur: 'https://brunaholf.netlify.app/' },
};
const KJARNI_WEB = 'https://kjarni.vercel.app';
const KJARNI_3D = 'https://kjarni-3dwork.vercel.app';
const PERSONULEGT = /^\/(ljos|bio|borgarferdir|coach)(\/|$)/;
const THRIVIDD = /^\/(3dwork|marks)(\/|$)/;
const PROF = /(^|[-_/])(test|prufa|prof|mockup|draft|gamalt|old)([-_./]|$)/i;

const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const skrar = (r) => git(r.dir, 'ls-tree', '-r', '--name-only', r.ref).split('\n').filter(Boolean);
const idag = () => new Date().toISOString().slice(0, 10);

/** Síðasta breytingardagsetning hverrar skrár (ein git log-keyrsla): fyrsta sem skráin birtist er sú nýjasta. */
function dagsKort(r, specs) {
  const ut = git(r.dir, 'log', '--format=%x01%cs', '--name-only', r.ref, '--', ...specs);
  const m = new Map();
  let d = '';
  for (const l of ut.split('\n')) {
    if (l.startsWith('\x01')) d = l.slice(1);
    else if (l && !m.has(l)) m.set(l, d);
  }
  return m;
}

/** Heiti tólanna úr Stjórnstöðinni (data.ts í Kjarna) eftir slóð. */
function heitiUrGalleri(r) {
  const m = new Map();
  try {
    const s = git(r.dir, 'show', r.ref + ':apps/slokkvitaeki/app/kjarni/data.ts');
    for (const l of s.split('\n')) {
      const h = l.match(/href: "(\/[^"]+)"/);
      const n = l.match(/(?:nafn|label): "([^"]+)"/);
      if (h && n && !m.has(h[1])) m.set(h[1], n[1]);
    }
  } catch (e) { /* data.ts ekki til á þessari grein: titill síðunnar dugar */ }
  return m;
}

function kjarniSidur() {
  const r = REPO.kjarni;
  const nofn = heitiUrGalleri(r);
  const dm = dagsKort(r, ['*page.tsx']);
  const ut = [];
  for (const f of skrar(r)) {
    const m = f.match(/^apps\/(slokkvitaeki\/app|web\/src\/app)\/(.*\/)?page\.tsx$/);
    if (!m) continue;
    const hlutar = (m[2] || '').split('/').filter((h) => h && !/^\(.*\)$/.test(h));
    if (hlutar.some((h) => h.startsWith('[')) || /\(auth-pages\)/.test(f)) continue;
    const leid = '/' + hlutar.join('/');
    const web = m[1].startsWith('web/');
    const efni = THRIVIDD.test(leid) ? '3dwork' : PERSONULEGT.test(leid) ? 'Persónulegt' : 'Kjarni';
    let titill = null;
    try { titill = git(r.dir, 'show', r.ref + ':' + f).match(/\btitle:\s*"([^"]+)"/); } catch (e) { /* skrá ólesanleg */ }
    ut.push({
      heiti: (!web && nofn.get(leid)) || (titill ? titill[1].replace(/\s*[—|·]\s*Kjarni.*$/, '') : leid === '/' ? (web ? 'Forsíða kjarni-3dwork' : 'Forsíða') : leid),
      slod: (web ? KJARNI_3D : KJARNI_WEB) + leid,
      tegund: 'síða',
      efni,
      dags: dm.get(f) || idag(),
      stada: PROF.test(leid) ? 'próf' : 'í notkun',
    });
  }
  return ut;
}

function htmlSidur(nafn) {
  const r = REPO[nafn];
  const dm = dagsKort(r, ['*.html']);
  return skrar(r)
    .filter((f) => /^([^/]+|vefur\/[^/]+)\.html$|^(img\/safn|spotify)\/index\.html$/.test(f) && f !== '404.html')
    .map((f) => {
      let titill = null;
      try { titill = git(r.dir, 'show', r.ref + ':' + f).match(/<title>([^<]+)<\/title>/i); } catch (e) { /* ólesanleg */ }
      return {
        heiti: titill ? titill[1].replace(/&amp;/g, '&').trim() : f,
        slod: r.vefur + f.replace(/(^|\/)index\.html$/, '$1'),
        tegund: 'síða',
        efni: r.efni,
        dags: dm.get(f) || idag(),
        stada: PROF.test(f) ? 'próf' : 'í notkun',
      };
    });
}

function greinar(nafn, nuna) {
  const r = REPO[nafn];
  const adalTre = git(r.dir, 'rev-parse', r.ref + '^{tree}');
  // Aðeins greinar sem eru enn til á GitHub (staðbundin refs geta vísað á greinar sem er búið að eyða).
  const lifandi = new Set(git(r.dir, 'ls-remote', '--heads', 'origin').split('\n').map((l) => l.split('refs/heads/')[1]).filter(Boolean));
  const sameinad = new Set(git(r.dir, 'for-each-ref', '--merged=' + r.ref, 'refs/remotes/origin', '--format=%(refname)').split('\n').filter(Boolean));
  return git(r.dir, 'for-each-ref', 'refs/remotes/origin', '--format=%(refname)|%(committerdate:short)')
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('|'))
    .filter(([ref]) => !/\/(HEAD|main|master)$/.test(ref) && lifandi.has(ref.replace('refs/remotes/origin/', '')))
    .map(([ref, d]) => {
      const grein = ref.replace('refs/remotes/origin/', '');
      let kominn = sameinad.has(ref);
      if (!kominn) {
        try { kominn = git(r.dir, 'merge-tree', '--write-tree', r.ref, ref).split('\n')[0] === adalTre; } catch (e) { /* árekstur: efnið er ekki allt komið inn */ }
      }
      const aldur = (nuna - new Date(d).getTime()) / 86400000;
      return {
        heiti: grein,
        slod: 'https://github.com/aggisigurds-dev/' + nafn + '/tree/' + grein.split('/').map(encodeURIComponent).join('/'),
        tegund: 'grein',
        efni: r.efni,
        dags: d,
        stada: kominn ? 'komið inn' : aldur > 30 ? 'gamalt' : 'hálfklárað',
      };
    });
}

/** Sama heiti tvisvar innan sömu tegundar og málefnis → bæði merkt „tvítak" (Agnar ákveður hvort má fara). */
function merkjaTvitok(faerslur) {
  const lykill = (f) => f.tegund + '|' + f.efni + '|' + f.heiti.toLowerCase().replace(/\s+/g, ' ');
  const fjoldi = new Map();
  for (const f of faerslur) fjoldi.set(lykill(f), (fjoldi.get(lykill(f)) || 0) + 1);
  return faerslur.map((f) => (f.tegund !== 'grein' && fjoldi.get(lykill(f)) > 1 ? Object.assign({}, f, { stada: 'tvítak' }) : f));
}

const HANDVIRKT = [
  { heiti: 'Artifacts-galleríið á claude.ai', slod: 'https://claude.ai/artifacts', tegund: 'artifact', efni: 'Kjarni', dags: idag(), stada: 'í notkun' },
  { heiti: 'Lotur Claude Code (claude.ai/code)', slod: 'https://claude.ai/code', tegund: 'listi', efni: 'Kjarni', dags: idag(), stada: 'í notkun' },
];

function lesaEnv(skra) {
  const ut = {};
  for (const l of fs.readFileSync(skra, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) ut[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return ut;
}

async function senda(ut) {
  const env = lesaEnv(arg('env', path.resolve(HEIMA, '..', 'luna-bridge', '.env')));
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY vantar í .env');
  const r = await fetch(env.SUPABASE_URL + '/rest/v1/app_kv?on_conflict=key', {
    method: 'POST',
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([{ key: 'safnid', value: ut, updated_at: new Date().toISOString() }]),
  });
  console.log('app_kv[safnid] → HTTP ' + r.status);
  if (!r.ok) throw new Error((await r.text()).slice(0, 300));
}

async function adal() {
  if (arg('fetch', '1') !== '0') {
    for (const r of Object.values(REPO)) {
      try { git(r.dir, 'fetch', 'origin', '--prune'); } catch (e) { console.warn('git fetch brást í ' + r.nafn + ' — held áfram með síðustu refs'); }
    }
  }
  const nuna = Date.now();
  const faerslur = merkjaTvitok([
    ...HANDVIRKT,
    ...kjarniSidur(),
    ...htmlSidur('slokkvitaeki'),
    ...htmlSidur('brunaholf'),
    ...greinar('kjarni', nuna),
    ...greinar('slokkvitaeki', nuna),
    ...greinar('brunaholf', nuna),
  ]).sort((a, b) => b.dags.localeCompare(a.dags) || a.heiti.localeCompare(b.heiti, 'is'));
  const ut = { byggt: new Date(nuna).toISOString().slice(0, 10), faerslur };
  const skra = arg('ut', path.resolve(HEIMA, '..', '_vinnuskjol', 'safnid.json'));
  fs.mkdirSync(path.dirname(skra), { recursive: true });
  fs.writeFileSync(skra, JSON.stringify(ut));
  const telja = (k) => faerslur.reduce((m, f) => ((m[f[k]] = (m[f[k]] || 0) + 1), m), {});
  console.log(faerslur.length + ' færslur → ' + skra, telja('tegund'), telja('stada'));
  if (flagg('senda')) await senda(ut);
}

if (require.main === module) adal().catch((e) => { console.error(e.message || e); process.exit(1); });
module.exports = { merkjaTvitok };
