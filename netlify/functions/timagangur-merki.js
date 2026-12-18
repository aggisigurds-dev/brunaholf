// timagangur-merki.js — „Gangurinn“ (timagangur.html): merki á ábendingum um mögulega gleymd verk og kröfur.
// Agnar 18.12.2026: „sett filter með öllu svona mögulega gleymdum kröfum, sem ég get merkt yfirfarið eða fært yfir í kröfur“.
//
//   GET  /api/timagangur-merki                          → { merki:[{ lykill, stada, athugasemd, klst, punktur_id, af, updated_at }] }
//   POST { action:'yfirfarid', lykill, athugasemd?, klst? }                → { merki }
//   POST { action:'punktur',   lykill, klst, virdi_net?, athugasemd? }     → { merki, punktur:{ id, duplicate } }
//   POST { action:'afturkalla', lykill }                                   → { ok, punktur_eytt }
//
// lykill = '<verk>|<YYYY-MM>|<flokkur>', flokkur ∈ orukkad | athugun | drog | engin_drog. Staðan lifir á þjóninum (taflan
// timagangur_merki, sql/2026-12-18_timagangur_merki.sql; RLS á, aðeins þetta fall les og skrifar).
// „Færa yfir í kröfur“ = punktur í Drög-stöðina (reikningspunktar, status 'nytt'): Agnar býr kröfuna til þar. Hér er ALDREI
// búin til krafa eða drög og ekkert sent út. Sami lykill tvisvar býr ekki til annan punkt (client_id = 'gangurinn|<lykill>').
// Afturköllun eyðir punktinum aðeins ef enginn hefur snert hann (status enn 'nytt').
// Próf: test/timagangur-merki.test.js.

const P = require('./_portal');
const V = require('./_vord');

const FLOKKAR = { orukkad: 'órukkað', athugun: 'tímar vantar á drög, þarf að skoða', drog: 'ósend drög sem hafa legið lengi', engin_drog: 'í gangi, engin drög til enn' };
const MAN = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
const LYKILL = /^(.{1,160})\|(\d{4})-(0[1-9]|1[0-2])\|(orukkad|athugun|drog|engin_drog)$/;

const punktar = (s) => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const klstTxt = (n) => { const t = (Math.round(Number(n) * 10) / 10).toFixed(1); const [a, b] = t.split('.'); return punktar(a) + (b === '0' ? '' : ',' + b); };
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n < 100000 ? n : null; };
const upphaed = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n < 1e10 ? n : null; };   // kr án vsk (klst nota num() með þaki 100.000)
const texti = (v, max) => { const s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max); return s || null; };

function parsaLykil(l) {
  const m = LYKILL.exec(String(l || ''));
  return m ? { verk: m[1].trim(), manudur: m[2] + '-' + m[3], flokkur: m[4] } : null;
}

// Textinn sem lendir í Drög-stöðinni. Aðeins tölur sem kallandinn sendi (mældar á síðunni), engin ágiskun um ástæðu.
function punktTexti(p, klst, virdiNet, athugasemd) {
  const man = MAN[Number(p.manudur.slice(5, 7)) - 1] + ' ' + p.manudur.slice(0, 4);
  let s = '🧾 Gangurinn ' + man + ': ' + p.verk + ' — ' + klstTxt(klst) + ' klst ' + FLOKKAR[p.flokkur];
  if (virdiNet > 0) s += ' (um ' + punktar(Math.round(virdiNet)) + ' kr án vsk á taxta)';
  s += '. Athuga hvort á að rukka.';
  if (athugasemd) s += '\n' + athugasemd;
  return s;
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, x-hub-toki', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
const svar = (code, body) => P.json(code, body, CORS);
const SEL = 'lykill,stada,athugasemd,klst,punktur_id,af,updated_at';

async function lesa(qs) {
  const r = await P.sbGet(qs);
  if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return r.json();
}
async function upsert(row) {
  const r = await fetch(`${P.SUPABASE_URL}/rest/v1/timagangur_merki?on_conflict=lykill`, {
    method: 'POST',
    headers: { apikey: P.SUPABASE_KEY, Authorization: 'Bearer ' + P.SUPABASE_KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row),
  });
  if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return (await r.json())[0];
}
async function eyda(path) {
  return fetch(`${P.SUPABASE_URL}/rest/v1/${path}`, { method: 'DELETE', headers: { apikey: P.SUPABASE_KEY, Authorization: 'Bearer ' + P.SUPABASE_KEY } });
}
const sia = (l) => 'lykill=eq.' + encodeURIComponent(l);

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (!P.dbReady()) return svar(500, { error: 'Supabase env vantar' });
  try {
    if (event.httpMethod === 'GET') return svar(200, { merki: await lesa(`timagangur_merki?select=${SEL}&order=updated_at.desc&limit=3000`) });
    if (event.httpMethod !== 'POST') return svar(405, { error: 'Aðeins GET og POST' });
    let b;
    try { b = JSON.parse(event.body || '{}'); } catch (e) { return svar(400, { error: 'Ógilt JSON' }); }
    const lykill = String(b.lykill || '').trim();
    const p = parsaLykil(lykill);
    if (!p) return svar(400, { error: 'Ógildur lykill (verk|ÁÁÁÁ-MM|flokkur)' });
    const hv = await V.hver(event).catch(() => null);
    const af = (hv && hv.nafn && hv.nafn !== 'þjónn' ? hv.nafn : 'Appið').slice(0, 40);
    const nu = new Date().toISOString();
    const [til] = await lesa(`timagangur_merki?select=${SEL}&${sia(lykill)}`);

    if (b.action === 'yfirfarid') {
      if (til && til.stada === 'punktur') return svar(409, { error: 'Þegar sent í Drög-stöð — afturkallaðu það fyrst.' });
      const m = await upsert({ lykill, stada: 'yfirfarid', athugasemd: texti(b.athugasemd, 300), klst: num(b.klst), punktur_id: null, af, updated_at: nu });
      return svar(200, { merki: m });
    }

    if (b.action === 'punktur') {
      const klst = num(b.klst);
      if (!(klst > 0)) return svar(400, { error: 'klst vantar eða er ógilt' });
      const clientId = ('gangurinn|' + lykill).slice(0, 200);
      let id = til && til.stada === 'punktur' && til.punktur_id ? Number(til.punktur_id) : null;
      let duplicate = !!id;
      if (!id) {
        const ex = await lesa(`reikningspunktar?select=id&client_id=eq.${encodeURIComponent(clientId)}`);
        if (ex.length) { id = Number(ex[0].id); duplicate = true; }
      }
      if (!id) {
        const r = await P.sbPost('reikningspunktar', {
          raw: punktTexti(p, klst, upphaed(b.virdi_net) || 0, texti(b.athugasemd, 300)),
          felag: 'brunaholf', source: 'hub', author: 'Gangurinn', client_id: clientId, attachments: [],
          status: 'nytt', worksite_name: p.verk.slice(0, 200), work_month: p.manudur,
        });
        if (!r.ok) return svar(r.status, { error: 'Punktur varð ekki til: ' + (await r.text()).slice(0, 200) });
        id = Number((await r.json())[0].id);
      }
      const m = await upsert({ lykill, stada: 'punktur', athugasemd: texti(b.athugasemd, 300), klst, punktur_id: id, af, updated_at: nu });
      return svar(200, { merki: m, punktur: { id, duplicate } });
    }

    if (b.action === 'afturkalla') {
      let eytt = false;
      if (til && til.stada === 'punktur' && til.punktur_id) {
        // Punkturinn fer aðeins ef hann er óhreyfður í Drög-stöðinni (status 'nytt'); annars stendur hann og er ekki snertur.
        const [pk] = await lesa(`reikningspunktar?select=id,status&id=eq.${Number(til.punktur_id)}`);
        if (pk && pk.status === 'nytt') eytt = (await eyda(`reikningspunktar?id=eq.${Number(pk.id)}&status=eq.nytt`)).ok;
      }
      const r = await eyda(`timagangur_merki?${sia(lykill)}`);
      if (!r.ok) return svar(r.status, { error: 'Afturköllun mistókst: ' + (await r.text()).slice(0, 200) });
      return svar(200, { ok: true, punktur_eytt: eytt });
    }

    return svar(400, { error: 'Óþekkt aðgerð' });
  } catch (e) {
    return svar(500, { error: e.message || String(e) });
  }
};

exports._parsaLykil = parsaLykil;
exports._punktTexti = punktTexti;

{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'timagangur-merki' }); }
