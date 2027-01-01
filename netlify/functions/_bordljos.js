// _bordljos.js — ljósin á Skipanaborðinu: eitt ljós á hvert verk, reiknað úr tölum sem kerfið á þegar (01.01.2027).
//
// Agnar 01.01.2027: „tengt við eitthvað í kerfinu, svo það komi upp grænn, gulur, appelsínugulur, rauður, eftir alvarleika
// eða fjölda sem á eftir að gera“ og „error codes, beiðnir um skýrslur, … tengingar að rofna, … síður of hægar, tölvurnar
// ekki að syncast, agentar óvirkir, slökkt á innlestri á thunderbird, of margar lotur sem á eftir að uppfæra sig í minnið“.
//
// REGLAN: talan er fjöldinn sem bíður. Liturinn kemur af aldri þess elsta eða af alvarleika sem kerfið hefur þegar skráð,
// ekki af fjöldanum einum: annars stæði hálft borðið rautt alla daga og segði ekkert.
//   graenn = ekkert bíður · gulur = bíður · appelsinugulur = hefur beðið of lengi · raudur = brýnt · omaelt = náðist ekki
// ALDREI FALSKT GRÆNT: bregðist ein heimild ljóss, eða beri hún annað snið en búist er við, er það „omaelt“.
// Verk án raunverulegs mælis (t.d. „Halda áfram með eldra verk“) fá ekkert ljós.
//
// Skilgreiningarnar eru EKKI endurgerðar hér: reiknuðu tölurnar koma úr sama falli og síðan sem verkið opnar (_innra), svo
// borðið og síðan geti ekki sagt sitt hvað. Í svarinu eru aðeins tölur og stuttur texti, aldrei nöfn, kennitölur né upphæðir.
'use strict';

const LITIR = ['graenn', 'gulur', 'appelsinugulur', 'raudur'];
const DAGUR = 864e5, KLST = 36e5;
const MANUDIR = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];

// ── Hreinar reikniaðferðir ──────────────────────────────────────────────────────────────────────────────────────────────
const fylki = (x, hvad) => { if (!Array.isArray(x)) throw new Error(hvad + ' vantar'); return x; };
const tala = (x, hvad) => { const n = Number(x); if (x == null || x === '' || !Number.isFinite(n)) throw new Error(hvad + ' vantar'); return n; };
const eintala = (n) => n % 10 === 1 && n % 100 !== 11;
const ord = (n, et, ft) => n + ' ' + (eintala(n) ? et : ft);
const dagsnumer = (ms) => Math.floor(ms / DAGUR);   // almanaksdagur; Ísland er á UTC allt árið
const aldur = (ts, nu) => { const t = Date.parse(ts || ''); return Number.isFinite(t) ? Math.max(0, dagsnumer(nu) - dagsnumer(t)) : null; };
const elsti = (radir, svid, nu) => radir.reduce((m, r) => Math.max(m, aldur(r[svid], nu) || 0), 0);
const eftirAldri = (n, dagar, appelsina, raud) => (!n ? 0 : dagar >= raud ? 3 : dagar >= appelsina ? 2 : 1);
const manudur = (nu, fra) => { const d = new Date(nu); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + fra, 1)).toISOString().slice(0, 7); };
const heitiManadar = (wm) => MANUDIR[Number(String(wm).slice(5, 7)) - 1] || String(wm);
const lokManadar = (wm) => Date.parse(wm + '-01T00:00:00Z') && Date.UTC(Number(wm.slice(0, 4)), Number(wm.slice(5, 7)), 1);
const hastafur = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const tugabrot = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
const timi = (klst) => (klst < 1 ? Math.max(1, Math.round(klst * 60)) + ' mín.' : klst < 48 ? Math.round(klst) + ' klst.' : ord(Math.floor(klst / 24), 'degi', 'dögum'));

// Ósend drög Brunahólfs fyrir liðna mánuði. Mánuðurinn sem stendur yfir er enn í vinnslu og telst ekki.
const osend = (drog, nu) => fylki(drog.verk, 'verk').filter((v) => String(v.wm) <= manudur(nu, -1) && !v.sent && !v.hidden);

// Mánaðaruppgjör eins verkstaðar: er síðasti liðni mánuður (og þeir eldri) sendur?
function manadarverk(drog, mynstur, nu) {
  const sidast = manudur(nu, -1), minar = fylki(drog.verk, 'verk').filter((v) => mynstur.test(String(v.ws)) && !v.hidden);
  const opnir = new Set(minar.filter((v) => !v.sent && String(v.wm) <= sidast).map((v) => v.wm));
  if (!minar.some((v) => v.wm === sidast)) opnir.add(sidast);   // engin drög fyrir mánuðinn: hann er líka ógerður
  const l = [...opnir].sort();
  if (!l.length) return { l: 0, n: 0, t: hastafur(heitiManadar(sidast)) + ' er sendur' };
  const dagur = new Date(nu).getUTCDate();
  return { l: l[0] < sidast ? 3 : dagur > 14 ? 3 : dagur > 7 ? 2 : 1, n: l.length,
    t: hastafur(heitiManadar(l[0])) + ' er ósendur' + (l.length > 1 ? ' og ' + (l.length - 1) + ' til' : '') };
}

const SKJOL = ['hreyfingarlisti', 'reikningur_afrit', 'reikningur_spurt', 'skyrsla_stadfesting'];   // sömu flokkar og skipanabord-postur.js
const SYNIR = { verkbord: 'Þjónustuborð', sala: 'Söluborð', afgreidsla: 'Afgreiðsla', verkstaedi: 'Verkstæði', vorur: 'Vörur', arsskodun: 'Fyrirtæki í þjónustu',
  brunakerfi: 'Brunakerfi', rekstrarfelog: 'Rekstrarfélög', allir: 'Allir viðskiptavinir', drog: 'Drög', thjonustuverkstaedi: 'ÞjónustuVerkstæði',
  krofuyfirlit: 'Kröfu yfirlit', hreyfingarlisti: 'Hreyfingarlisti', birgdir: 'Birgðir', geymsla: 'Geymsla' };
const VELAR = { 'DESKTOP-M5FO3I6': ['Heimatölvan', 'Heimatolva'], 'DESKTOP-509MN7M': ['Skrifstofutölvan', 'Skrifstofutolva'], 'SLÖKKVITÆKI': ['Afgreiðslutölvan', 'Afgreidslutolva'] };
// Lífsmarkið (luna-bridge/heartbeat.js) ber með sér hvenær hver tölva samstillti síðast: „MasterCenter: Heimatolva=<ISO> Skrifstofutolva=<ISO> …“.
// Fleiri en ein vél getur sagt frá; nýjasti tíminn á hverja vél gildir. Skilar null ef engin vél segir neitt.
function samstilling(athugasemdir) {
  const ut = {};
  for (const a of athugasemdir) {
    const m = /MasterCenter: ([^|]*)/.exec(String(a || ''));
    for (const x of m ? m[1].trim().split(/\s+/) : []) { const i = x.indexOf('='), t = Date.parse(x.slice(i + 1)); if (i > 0 && Number.isFinite(t)) ut[x.slice(0, i)] = Math.max(ut[x.slice(0, i)] || 0, t); }
  }
  return Object.keys(ut).length ? ut : null;
}

// id verks á borðinu → { tharf: heimildirnar, vaegi: hve ofarlega í „Mælt með“, f: (gögn, nú) → { l: 0–3, n, t, svar? } }
// svar = það sem fer í reit verksins (spurt) þegar það er opnað af ráðleggingunni.
const LJOS = {
  nlsh: { tharf: ['drog'], vaegi: 8, f: (g, nu) => manadarverk(g.drog, /land+s+p/i, nu) },
  heklureitur: { tharf: ['drog'], vaegi: 8, f: (g, nu) => manadarverk(g.drog, /heklu/i, nu) },
  reikningar: { tharf: ['drog', 'krafaSl'], vaegi: 10, f: (g, nu) => {
    const bh = osend(g.drog, nu), sl = fylki(g.krafaSl, 'krafaSl').filter((r) => !r.i_bid), n = bh.length + sl.length;
    const d = Math.max(0, ...bh.map((v) => dagsnumer(nu) - dagsnumer(lokManadar(v.wm))), ...sl.map((r) => Number(r.dagar) || 0));
    return { l: eftirAldri(n, d, 14, 45), n, t: n ? 'Ósent: Brunahólf ' + bh.length + ' · Slökkvitæki ' + sl.length : 'Allt sent' };
  } },
  krofur: { tharf: ['skuldir'], vaegi: 9, f: (g) => {
    const b = new Map(fylki(g.skuldir.aging, 'aging').map((x) => [x.bucket, tala(x.n, 'n')]));
    const [a30, a90, a365, eldra] = ['0–30 dagar', '31–90 dagar', '91–365 dagar', 'Eldri en ár'].map((k) => tala(b.get(k), k));
    const n = a30 + a90 + a365 + eldra, yfir = n - a30;
    return { l: a365 + eldra ? 3 : a90 ? 2 : a30 ? 1 : 0, n, t: n ? ord(n, 'gjaldfallin', 'gjaldfallnar') + (yfir ? ', ' + yfir + ' yfir 30 daga' : '') : 'Ekkert gjaldfallið' };
  } },
  orukkad: { tharf: ['rukkun'], vaegi: 9, f: (g, nu) => {
    const r = fylki(g.rukkun, 'rukkun'), rukka = r.filter((x) => (x.tags || []).includes('krofur:rukka')), kanna = r.length - rukka.length;
    return { l: rukka.length ? eftirAldri(rukka.length, elsti(rukka, 'created_at', nu), 21, 60) : eftirAldri(kanna, elsti(r, 'created_at', nu), 60, Infinity), n: r.length,
      t: r.length ? rukka.length + ' á að rukka · ' + kanna + ' þarf að kanna' : 'Ekkert á listanum' };
  } },
  kostnadur: { tharf: ['vasinn', 'olesid', 'innholf'], vaegi: 6, f: (g, nu) => {
    const v = fylki(g.vasinn, 'vasinn'), o = fylki(g.olesid, 'olesid'), i = fylki(g.innholf, 'innholf'), allt = [...v, ...o, ...i];
    return { l: eftirAldri(allt.length, elsti(allt, 'created_at', nu), 7, 21), n: allt.length,
      t: allt.length ? 'Ólesið: ' + [v.length && v.length + ' í Vasanum', i.length && i.length + ' í innhólfi', o.length && ord(o.length, 'reikningur', 'reikningar')].filter(Boolean).join(' · ') : 'Allt lesið' };
  } },
  teya: { tharf: ['teya'], vaegi: 4, f: (g, nu) => {
    const r = fylki(g.teya, 'teya');
    return { l: eftirAldri(r.length, elsti(r, 'faersludagur', nu), 45, Infinity), n: r.length, t: r.length ? ord(r.length, 'greiðsla', 'greiðslur') + ' án sölu, 90 dagar' : 'Allar greiðslur paraðar' };
  } },
  svorin: { tharf: ['svor', 'akvardanir'], vaegi: 8, f: (g, nu) => {
    const r = [...fylki(g.svor, 'svor'), ...fylki(g.akvardanir, 'akvardanir')];
    return { l: eftirAldri(r.length, elsti(r, 'updated_at', nu), 2, 7), n: r.length, t: r.length ? ord(r.length, 'svar', 'svör') + ' frá þér óunnin' : 'Engin óunnin svör' };
  } },
  postur: { tharf: ['postur'], vaegi: 7, f: (g, nu) => {
    const r = fylki(g.postur.postar, 'postar'), bida = r.filter((p) => p.svara !== false), d = elsti(bida, 'barst', nu);
    return { l: eftirAldri(bida.length, d, 5, 14), n: r.length, t: r.length ? ord(r.length, 'póstur bíður', 'póstar bíða') + (d > 1 ? ', elsti ' + d + ' daga' : '') : 'Engum pósti ósvarað' };
  } },
  svara: { tharf: ['postur'], vaegi: 8, f: (g, nu) => {
    const r = fylki(g.postur.postar, 'postar').filter((p) => SKJOL.includes(p.flokkur)), d = elsti(r, 'barst', nu), fyrst = r.slice().sort((a, b) => Date.parse(a.barst) - Date.parse(b.barst))[0];
    return { l: eftirAldri(r.length, d, 3, 7), n: r.length, t: r.length ? ord(r.length, 'beiðni', 'beiðnir') + ' um skjal' + (d > 1 ? ', elsta ' + d + ' daga' : '') : 'Engin beiðni um skjal', svar: fyrst && Number(fyrst.digest_id) > 0 ? String(Number(fyrst.digest_id)) : undefined };
  } },
  hreyfingarlisti: { tharf: ['postur'], vaegi: 0, f: (g, nu) => {
    const r = fylki(g.postur.postar, 'postar').filter((p) => p.flokkur === 'hreyfingarlisti');
    return { l: eftirAldri(r.length, elsti(r, 'barst', nu), 3, 7), n: r.length, t: r.length ? ord(r.length, 'beiðni', 'beiðnir') + ' í pósti' : 'Engin beiðni í pósti' };
  } },
  verkefni: { tharf: ['verkefni'], vaegi: 5, f: (g) => {
    const r = fylki(g.verkefni, 'verkefni'), opin = r.filter((x) => x.status === 'beidni'), lok = r.length - opin.length;
    const raud = opin.filter((x) => Number(x.flag) === 3).length, gul = opin.filter((x) => Number(x.flag) === 2).length;
    return { l: raud ? 3 : gul ? 2 : opin.length ? 1 : 0, n: opin.length, t: opin.length ? ord(opin.length, 'opið', 'opin') + (raud ? ' · ' + raud + ' rauðmerkt' : '') + (lok ? ' · ' + lok + ' til að loka' : '') : 'Listinn er tómur' };
  } },
  ajour: { tharf: ['ajour'], vaegi: 5, f: (g) => {
    const k = tala(g.ajour.age_hours, 'age_hours');
    return { l: k > 74 ? 3 : k > 50 || g.ajour.stale ? 2 : k > 26 ? 1 : 0, n: null, t: 'Sótt fyrir ' + timi(k) };
  } },
  bilad: { tharf: ['villur'], vaegi: 6, f: (g) => {
    const c = g.villur.counts || {}, opnar = tala(c.opnar, 'opnar'), nytt = tala(c.nytt, 'nytt');
    return { l: nytt >= 5 ? 3 : nytt ? 2 : opnar ? 1 : 0, n: opnar, t: opnar ? ord(opnar, 'opin villa', 'opnar villur') + ', ' + (nytt ? nytt + ' nýjar í dag' : 'engin ný í dag') : 'Engin opin villa', svar: 'opnu villurnar í villuskránni (/api/villur)' };
  } },
  haegt: { tharf: ['hradi'], vaegi: 4, f: (g) => {
    const s = Object.entries(g.hradi.sidur || {}).filter(([, x]) => Number(x.n) >= 3 && Number(x.ms) > 0).map(([k, x]) => ({ heiti: SYNIR[k] || k, ms: Number(x.ms) })).sort((a, b) => b.ms - a.ms);
    if (!s.length) throw new Error('engin hraðamæling');
    const haegar = s.filter((x) => x.ms >= 3000);
    return { l: s[0].ms >= 8000 ? 3 : s[0].ms >= 5000 ? 2 : haegar.length ? 1 : 0, n: haegar.length,
      t: haegar.length ? s[0].heiti + ': ' + tugabrot(s[0].ms / 1000) + ' sek.' : 'Allar undir 3 sek.', svar: haegar.length ? haegar.map((x) => x.heiti).join(', ') : undefined };
  } },
  agentar: { tharf: ['agentar', 'keyrslur'], vaegi: 3, f: (g, nu) => {
    const a = fylki(g.agentar.atridi, 'atridi'), raud = a.filter((x) => x.merki === '🔴').length, d = aldur((g.keyrslur['agenta-samstilling'] || {}).sidast, nu);
    if (!a.length) throw new Error('agentaskráin er tóm');
    return { l: raud >= 15 ? 3 : raud >= 5 || d > 30 ? 2 : raud || d > 14 ? 1 : 0, n: raud, t: raud ? raud + ' af ' + a.length + (eintala(raud) ? ' úreltur' : ' úreltir') + (d > 1 ? ', yfirferð ' + d + ' daga gömul' : '') : 'Enginn úreltur' };
  } },
  vikan: { tharf: ['lotur'], vaegi: 4, f: (g) => {
    const n = tala((g.lotur.tolur || {}).olokid, 'olokid');
    return { l: n >= 30 ? 3 : n >= 10 ? 2 : n ? 1 : 0, n, t: n ? ord(n, 'lota', 'lotur') + ' ekki í minninu, 7 dagar' : 'Allar lotur skráðar' };
  } },
  // ── Vaktin: kerfið sjálft ──
  vakt: { tharf: ['heilsa'], vaegi: 7, f: (g) => {
    const a = fylki(g.heilsa.alerts, 'alerts'), raud = a.filter((x) => String(x).startsWith('🔴')).length, gul = a.filter((x) => String(x).startsWith('🟠')).length;
    if (!raud && !gul && g.heilsa.ok !== true) throw new Error('heilsan svaraði ekki');
    return { l: raud ? 3 : gul >= 3 ? 2 : gul ? 1 : 0, n: raud + gul, t: raud || gul ? [raud && ord(raud, 'alvarleg ábending', 'alvarlegar ábendingar'), gul && gul + (raud ? ' minni' : eintala(gul) ? ' minni ábending' : ' minni ábendingar')].filter(Boolean).join(' og ') : 'Ekkert að' };
  } },
  innlestur: { tharf: ['thunderbird', 'eldklar'], vaegi: 10, f: (g, nu) => {
    const k = (r, hvad) => { const t = Date.parse((fylki(r, hvad)[0] || {}).finished_at || ''); return Number.isFinite(t) ? Math.max(0, nu - t) / KLST : Infinity; };
    const tb = k(g.thunderbird, 'thunderbird'), ek = k(g.eldklar, 'eldklar'), stig = (x, a, b, c) => (x > c ? 3 : x > b ? 2 : x > a ? 1 : 0);
    const l1 = stig(tb, 1.5, 6, 24), l2 = stig(ek, 5, 12, 24), sl = l1 >= l2, x = sl ? tb : ek;
    return { l: Math.max(l1, l2), n: null, t: Math.max(l1, l2) ? (sl ? 'Thunderbird' : 'eldklar-pósturinn') + ' ekki lesinn' + (x === Infinity ? '' : ' í ' + timi(x).replace('dögum', 'daga').replace('degi', 'dag')) : 'Lesið fyrir ' + timi(tb) };
  } },
  tengingar: { tharf: ['tengingar'], vaegi: 9, f: (g) => {
    const c = g.tengingar.counts; if (!c || !(Number(c.graent) > 0 || Number(c.gult) > 0 || Number(c.raudt) > 0)) throw new Error('counts vantar');
    const r = Number(c.raudt) || 0, gu = Number(c.gult) || 0;   // lykillinn vantar þegar enginn er í þeim lit
    return { l: r ? 3 : gu ? 1 : 0, n: r + gu, t: r ? ord(r, 'tenging rofin', 'tengingar rofnar') : gu ? ord(gu, 'tenging', 'tengingar') + ' þarf að skoða' : 'Allar lifandi' };
  } },
  velar: { tharf: ['velar'], vaegi: 6, f: (g, nu) => {
    const r = fylki(g.velar.velar, 'velar'), ss = samstilling(r.map((v) => v.athugasemd));
    const ut = Object.entries(VELAR).map(([vel, [heiti, mappa]]) => {
      const v = r.find((x) => x.vel === vel), lif = v && v.at ? (nu - Date.parse(v.at)) / KLST : Infinity, sam = ss ? (ss[mappa] ? (nu - ss[mappa]) / KLST : Infinity) : null;
      if (lif < 3 && /MasterCenter: fannst ekki/.test(String(v.athugasemd || ''))) return { heiti, l: 2, t: 'nær ekki í Drive-möppuna' };
      // Slökkt vél er ekki bilun fyrr en hún hefur þagað lengi. Vél sem er í gangi en samstillir ekki er það strax.
      if (sam != null && lif < 3 && sam > 6) return { heiti, l: 2, t: 'ekki samstillt' + (sam === Infinity ? '' : ' í ' + timi(sam).replace('dögum', 'daga').replace('degi', 'dag')) };
      if (lif > 72) return { heiti, l: 2, t: 'ekkert lífsmark' + (lif === Infinity ? '' : ' í ' + Math.floor(lif / 24) + ' daga') };
      return { heiti, l: lif > 24 ? 1 : 0, t: 'ekkert lífsmark í ' + timi(lif) };
    }).sort((a, b) => b.l - a.l);
    const n = ut.filter((x) => x.l).length;
    return { l: ut[0].l, n, t: n ? ut[0].heiti + ': ' + ut[0].t : ss ? 'Allar þrjár samstilltar' : 'Allar þrjár með lífsmark' };
  } },
};

// Mál á Samþykkja hjá Agnari, sama regla og hamurinn á borðinu (368: bidurSvars + á borði hans, án vinnublaða, snooze dregið frá).
function bord(g, nu) {
  const r = fylki(g.bord, 'bord').filter((x) => !(x.tags || []).includes('ham:vinnublod') && !(Date.parse(x.snooze_til || '') > nu)), n = r.length;
  const runnid = r.filter((x) => Date.parse(x.due_at || '') < nu).length, mikilvaeg = r.filter((x) => x.important).length, ny = r.filter((x) => aldur(x.created_at, nu) === 0).length;
  return { l: runnid ? 3 : mikilvaeg ? 2 : n ? 1 : 0, n, t: n ? [runnid && runnid + ' á tíma', mikilvaeg && mikilvaeg + ' áríðandi', ny && ny + (eintala(ny) ? ' nýtt í dag' : ' ný í dag')].filter(Boolean).join(' · ') || 'Bíða þín, ekkert áríðandi' : 'Ekkert bíður þín' };
}

const OMAELT = { litur: 'omaelt', n: null, texti: 'Náðist ekki núna' };
function ljos(f, tharf, gogn, nu) {
  if (tharf.some((h) => gogn[h] == null)) return { ...OMAELT };
  try {
    const s = f(gogn, nu);
    if (!s || !LITIR[s.l]) return { ...OMAELT };
    return Object.assign({ litur: LITIR[s.l], n: s.n == null ? null : Number(s.n), texti: String(s.t) }, s.svar ? { svar: String(s.svar) } : {});
  } catch (_) { return { ...OMAELT }; }
}
function reikna(gogn, nu) {
  const verk = {};
  for (const [id, x] of Object.entries(LJOS)) verk[id] = ljos(x.f, x.tharf, gogn, nu);
  return { verk, bord: ljos(bord, ['bord'], gogn, nu) };
}
// „Mælt með“: alvarlegast fyrst, og innan sama litar það sem snertir peninga og það sem annað hvílir á. Gult fyllir aðeins upp í þrjú.
function radlagt(verk, mest = 5) {
  const l = Object.keys(LJOS).filter((id) => LJOS[id].vaegi && verk[id]).map((id) => ({ id, s: LITIR.indexOf(verk[id].litur), v: LJOS[id].vaegi })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.v - a.v);
  const brynt = l.filter((x) => x.s >= 2);
  return (brynt.length >= 3 ? brynt : l.slice(0, 3)).slice(0, mest).map((x) => x.id);
}
// Ljós sem hafa versnað frá síðustu vakt og eru nú appelsínugul eða rauð.
function versnad(adur, nuna) {
  return Object.keys(nuna).filter((id) => { const a = LITIR.indexOf(((adur || {})[id] || {}).litur), b = LITIR.indexOf(nuna[id].litur); return b >= 2 && a >= 0 && b > a; });
}

// ── Gagnasöfnun ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const SL = () => (process.env.SLOKKVITAEKI_URL || 'https://slokkvitaeki.netlify.app').replace(/\/$/, '');
async function innra(fall, qs) {
  const m = fall(), r = await (m._innra || m.handler)({ httpMethod: 'GET', queryStringParameters: qs || {}, headers: {} }, {});
  if (!r || r.statusCode !== 200) throw new Error('svaraði ' + (r && r.statusCode));
  return JSON.parse(r.body);
}
const sb = (path, opt) => require('./_bok').sb(path, opt);
const opin = 'status=neq.lokad&deleted_at=is.null';
const sidastILagi = (starf) => () => sb('automation_runs?select=finished_at&job_name=eq.' + starf + '&status=in.(success,ok,done)&order=finished_at.desc.nullslast&limit=1');

// Þyngstu fyrst: þau ráða því hvenær svarið er tilbúið.
const HEIMILDIR = {
  heilsa: () => innra(() => require('./daily-health'), { dry: '1' }),
  postur: async (c) => {
    if (!c.kaka) return null;   // vaktin keyrir án innskráningar og sér ekki póstinn
    const r = await fetch(SL() + '/api/anastasia', { headers: { cookie: 'hub_user=' + c.kaka, accept: 'application/json' }, signal: AbortSignal.timeout(7000) });
    if (!r.ok) throw new Error('póstur ' + r.status); return r.json();
  },
  drog: () => innra(() => require('./reikningspunktar'), { op: 'stada' }),
  skuldir: () => innra(() => require('./debtors')),
  tengingar: () => innra(() => require('./kerfisheilsa')),
  lotur: () => innra(() => require('./lotur'), { days: '7', limit: '1' }),
  hradi: () => innra(() => require('./velarrymi')),
  velar: () => innra(() => require('./vel-heartbeat')),
  villur: () => innra(() => require('./villur'), { dagar: '7' }),
  ajour: () => innra(() => require('./ajour-yfirlit')),
  krafaSl: () => sb('v_krafa_ekki_send_adgerd?select=dagar,i_bid'),
  rukkun: () => sb('thjonustubeidni?select=created_at,tags&or=(tags.cs.%5B%22krofur:rukka%22%5D,tags.cs.%5B%22krofur:kanna%22%5D)&' + opin),
  svor: () => sb('thjonustubeidni?select=updated_at&or=(tags.cs.%5B%22svar:samthykkt%22%5D,tags.cs.%5B%22svar:vinnsla%22%5D,tags.cs.%5B%22svar:endurmeta%22%5D)&' + opin),
  akvardanir: () => sb('afgreidsla?select=updated_at&tegund=eq.adalmal&nidurstada-%3E%3Esvar=eq.ja&framkvaemt_af=is.null'),
  bord: () => sb('thjonustubeidni?select=created_at,due_at,important,snooze_til,tags&assigned_to=eq.Agnar&tags=cs.%5B%22samthykki%22%5D&' + opin),
  verkefni: () => sb('verkefnalisti?select=status,flag&status=in.(beidni,i_yfirferd)'),
  vasinn: () => sb('vasinn?select=created_at&lesid_at=is.null&deleted_at=is.null'),
  olesid: () => sb('kostnadur?select=created_at&stada=eq.nytt&or=(ai.is.null,ai_villa.not.is.null)'),
  innholf: () => sb('bok_innholf?select=created_at&stada=eq.bidur&deleted_at=is.null'),
  teya: (c) => sb('bok_posafaerslur?select=faersludagur&stada=eq.nytt&tegund=eq.PAYMENT&faersludagur=gte.' + new Date(c.nu - 90 * DAGUR).toISOString().slice(0, 10)),
  keyrslur: async () => ((await sb('app_settings?select=k:settings-%3Everkferli_keyrslur&id=eq.1'))[0] || {}).k || {},
  thunderbird: sidastILagi('luna-bridge'),
  eldklar: sidastILagi('gmail-ingest'),
  agentar: async () => require('../../data/agentar-stada.json'),
};

// Mest sex heimildir í einu, svo borðið þyngi ekki lifandi grunninn (16.12.2026 fór hann niður undir álagi). Hver heimild fær
// sinn tíma og safnið í heild líka: það sem ekki næst er „omaelt“, hitt birtist.
async function safna(c, { heimildir = HEIMILDIR, samtimis = 6, hver = 7000, heild = 8600 } = {}) {
  const gogn = {}, brast = [], rod = Object.keys(heimildir), t0 = Date.now(); let i = 0;
  const medTima = (p, ms) => { let t; return Promise.race([p, new Promise((_, nei) => { t = setTimeout(() => nei(new Error('tími')), Math.max(1, ms)); })]).finally(() => clearTimeout(t)); };
  const vinna = async () => {
    while (i < rod.length) {
      const h = rod[i++], eftir = heild - (Date.now() - t0);
      if (eftir < 100) { brast.push(h); continue; }
      try { gogn[h] = await medTima(Promise.resolve().then(() => heimildir[h](c)), Math.min(hver, eftir)); } catch (e) { gogn[h] = null; brast.push(h); console.warn('[bordljos]', h, String((e && e.message) || e).slice(0, 160)); }
    }
  };
  await Promise.all(Array.from({ length: samtimis }, vinna));
  return { gogn, brast, ms: Date.now() - t0 };
}

const LOG = 'skipanabord_vakt';   // app_kv: { keyrslur: [{ timi, ljos: {id: {litur, n, texti}}, versnad: [id], abendingar: [] }] }, nýjasta fyrst
async function lesaLog() {
  const r = (await sb('app_kv?select=value&key=eq.' + LOG))[0], v = r && (typeof r.value === 'string' ? JSON.parse(r.value) : r.value);
  return v && Array.isArray(v.keyrslur) ? v.keyrslur : [];
}

module.exports = { LITIR, LJOS, HEIMILDIR, LOG, reikna, radlagt, versnad, safna, lesaLog, samstilling, timi, ord, sb };
