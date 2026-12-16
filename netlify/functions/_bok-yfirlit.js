// _bok-yfirlit.js — hrein samantekt: árið í mánuðum og VSK-tímabilum, hvort félag fyrir sig (02.12.2026).
//
// Agnar: „þarf örugglega að leiðrétta fyrir allt árið · þarf líka að sjá allt árið, alla mánuðina, comparison“.
// Fallið tekur hráar raðir og skilar 12 mánuðum + 6 tvímánaðatímabilum per félag. Fyrir hvert tímabil:
// REIKNAÐ (úr kerfinu), SKILAÐ (það sem bókari skilaði til Skattsins, skráð í bok_timabil.tolur) og
// MISMUNUR = reiknað − skilað → það sem leiðréttingarskýrsla þyrfti að bera. Skilað = null → enginn mismunur
// sýndur (aldrei giskað á hvað var skilað). Félögunum er aldrei blandað og engin samtala beggja er til.
'use strict';

const FELOG = ['brunaholf', 'slokkvitaeki'];
const MAN = ['jan', 'feb', 'mar', 'apr', 'maí', 'jún', 'júl', 'ágú', 'sep', 'okt', 'nóv', 'des'];
const tala = (v) => (v == null || v === '' || isNaN(+v) ? 0 : +v);
const manIx = (d, ar) => { const m = /^(\d{4})-(\d{2})/.exec(String(d || '')); return m && +m[1] === ar ? +m[2] - 1 : -1; };
const nrLykill = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, '');
/* VSK-þrep einnar færslu af hlutfallinu VSK / án VSK. Annað = blandaður reikningur, 0 % eða rúnun sem passar hvorugt. */
const threp = (an, vsk) => {
  const a = tala(an), v = tala(vsk), bil = Math.max(2, Math.abs(a) * 0.002);
  return Math.abs(v - a * 0.24) <= bil ? '24' : Math.abs(v - a * 0.11) <= bil ? '11' : 'annad';
};
const THREP = ['utsk_24', 'utsk_11', 'utsk_annad', 'innsk_24', 'innsk_11', 'innsk_annad'];

function tomtFelag(ar) {
  return {
    manudir: MAN.map((heiti, i) => ({ man: ar + '-' + String(i + 1).padStart(2, '0'), heiti, sala: 0, utskattur: 0, solufjoldi: 0, sala_ur_stolpa: 0,
      innkaup: 0, innskattur: 0, innskattur_hafnad: 0, skjol: 0, skjol_an_vsk: 0, flokkar: {},
      utsk_24: 0, utsk_11: 0, utsk_annad: 0, innsk_24: 0, innsk_11: 0, innsk_annad: 0 })),
    timabil: [0, 2, 4, 6, 8, 10].map((i) => ({ timabil: ar + '-' + String(i + 1).padStart(2, '0'), heiti: MAN[i] + '–' + MAN[i + 1], utskattur: 0, innskattur: 0, til_greidslu: 0, skilad: null, mismunur: null, stada: 'opid' })),
  };
}

/* g = { sl:[{d,an_vsk,vsk}], stolpi:[{d,upphaed}], bh:[{d,an_vsk,vsk}], innkaup:[{felag,d,flokkur,an_vsk,vsk,seljandi,reikningsnr}],
 *       redder:[{d,nr,an_vsk,vsk}], timabil:[{felag,timabil,stada,tolur}] } */
function safna(ar, g) {
  const ut = { ar, felog: { brunaholf: tomtFelag(ar), slokkvitaeki: tomtFelag(ar) }, athugasemdir: [] };
  const sala = (felag, d, an, vsk) => { const i = manIx(d, ar); if (i < 0) return null; const m = ut.felog[felag].manudir[i]; m.sala += tala(an); m.utskattur += tala(vsk); m['utsk_' + threp(an, vsk)] += tala(vsk); m.solufjoldi++; return m; };
  (g.sl || []).forEach((r) => sala('slokkvitaeki', r.d, r.an_vsk, r.vsk));
  (g.bh || []).forEach((r) => sala('brunaholf', r.d, r.an_vsk, r.vsk));
  // Stólpi (eldra sölukerfi Slökkvitækja, til maí 2026) geymir aðeins heildarupphæð. VSK er ÁÆTLAÐUR 24/124 og
  // upphæðin merkt sérstaklega svo enginn lesi hana sem staðfesta tölu.
  // Upphæðin er EKKI rúnnuð per reikning: mánuðurinn er rúnnaður í lokin, svo talan er sú sama og í Rekstrarskýrslunni
  // (áður munaði 11 kr. 2026 og 60 kr. 2025 á rúnun hverrar raðar). Mánaðabilið í athugasemdinni er lesið úr gögnunum.
  let stolpi = 0, stFyrst = 12, stSidast = -1;
  (g.stolpi || []).forEach((r) => { const u = tala(r.upphaed), an = u / 1.24; const m = sala('slokkvitaeki', r.d, an, u - an); if (m) { m.sala_ur_stolpa += an; stolpi++; const i = manIx(r.d, ar); stFyrst = Math.min(stFyrst, i); stSidast = Math.max(stSidast, i); } });
  if (stolpi) ut.athugasemdir.push('Slökkvitæki ' + (stFyrst === stSidast ? MAN[stFyrst] : MAN[stFyrst] + '–' + MAN[stSidast]) + ': ' + stolpi + ' reikningar úr Stólpa (eldra kerfi) bera aðeins heildarupphæð; VSK er áætlaður sem 24/124 og þarf staðfestingu bókara.');

  // fradrattur === false: bókari/Agnar hefur úrskurðað að innskattur fáist ekki (einkaúttekt, fólksbíll, risna …).
  // Kostnaðurinn telst áfram, VSK-inn ekki — hann er sýndur sér sem „innskattur_hafnad“.
  const kaup = (felag, d, flokkur, an, vsk, vskVantar, fradrattur, vsk24, vsk11) => {
    const i = manIx(d, ar); if (i < 0 || !ut.felog[felag]) return;
    const m = ut.felog[felag].manudir[i]; m.innkaup += tala(an); if (fradrattur === false) m.innskattur_hafnad += tala(vsk); else {
      m.innskattur += tala(vsk); m.innsk_24 += tala(vsk24); m.innsk_11 += tala(vsk11); m.innsk_annad += tala(vsk) - tala(vsk24) - tala(vsk11);   // annað = ósundurliðað á skjalinu
    }
    m.skjol++; if (vskVantar) m.skjol_an_vsk++;
    const f = (m.flokkar[flokkur || 'annad'] = m.flokkar[flokkur || 'annad'] || { an_vsk: 0, vsk: 0, n: 0 }); f.an_vsk += tala(an); f.vsk += tala(vsk); f.n++;
  };
  const redderLesid = new Set();
  let ovist = 0;
  (g.innkaup || []).forEach((r) => {
    if (!FELOG.includes(r.felag)) { ovist++; return; }
    if (/redder/i.test(String(r.seljandi || ''))) redderLesid.add(nrLykill(r.reikningsnr));
    kaup(r.felag, r.d, r.flokkur, r.an_vsk, r.vsk, r.vsk == null, r.fradrattur, r.vsk_24, r.vsk_11);
  });
  if (ovist) ut.athugasemdir.push(ovist + ' innkaupaskjöl eru án félags (kaupandi óþekktur) og teljast hvergi fyrr en þau eru flokkuð.');
  // Redder-reikningar Brunahólfs eru til í sér töflu. Sami reikningur lesinn úr pósti/Drive telst aðeins einu sinni.
  (g.redder || []).forEach((r) => { if (!redderLesid.has(nrLykill(r.nr))) { const t = threp(r.an_vsk, r.vsk); kaup('brunaholf', r.d, r.flokkur || 'efni', r.an_vsk, r.vsk, false, undefined, t === '24' ? r.vsk : 0, t === '11' ? r.vsk : 0); } });
  ut.an_felags = ovist;

  const skil = {}; (g.timabil || []).forEach((t) => { skil[t.felag + '|' + t.timabil] = t; });
  FELOG.forEach((felag) => {
    const f = ut.felog[felag];
    f.manudir.forEach((m) => {
      ['sala', 'utskattur', 'sala_ur_stolpa', 'innkaup', 'innskattur', 'innskattur_hafnad', ...THREP].forEach((k) => { m[k] = Math.round(m[k]); });
      // Rúnunarafgangur (mest 2 kr.) fer á 24 % svo þrepin leggist alltaf saman í heildartöluna.
      [['utsk', 'utskattur'], ['innsk', 'innskattur']].forEach(([k, h]) => { const d = m[h] - m[k + '_24'] - m[k + '_11'] - m[k + '_annad']; if (d && Math.abs(d) <= 2) m[k + '_24'] += d; });
      m.til_greidslu = m.utskattur - m.innskattur;
    });
    f.timabil.forEach((t, i) => {
      const a = f.manudir[i * 2], b = f.manudir[i * 2 + 1];
      t.utskattur = a.utskattur + b.utskattur; t.innskattur = a.innskattur + b.innskattur; t.til_greidslu = t.utskattur - t.innskattur;
      THREP.forEach((k) => { t[k] = a[k] + b[k]; });
      const s = skil[felag + '|' + t.timabil];
      if (s) {
        t.stada = s.stada || 'opid';
        const tl = s.tolur || {};
        if (tl.utskattur != null && tl.innskattur != null) {
          t.skilad = { utskattur: Math.round(tala(tl.utskattur)), innskattur: Math.round(tala(tl.innskattur)) };
          t.skilad.til_greidslu = t.skilad.utskattur - t.skilad.innskattur;
          t.mismunur = { utskattur: t.utskattur - t.skilad.utskattur, innskattur: t.innskattur - t.skilad.innskattur, til_greidslu: t.til_greidslu - t.skilad.til_greidslu };
        }
      }
    });
    f.samtals = ['sala', 'utskattur', 'innkaup', 'innskattur', 'innskattur_hafnad', 'til_greidslu', 'skjol', 'skjol_an_vsk', 'solufjoldi', ...THREP].reduce((o, k) => { o[k] = f.manudir.reduce((s, m) => s + m[k], 0); return o; }, {});
  });
  return ut;
}

/* Kreditnóta á ÓGILDA sölu fellur út: ógilda salan (status void) er hvergi talin, svo nótan ein drægi frá sölu sem er ekki til og
 * vantaldi útskattinn (13.12.2026: 4 nótur, 119.560 kr. án vsk og 28.694 kr. í útskatti 2026). ogild = Set af id ógildra sala. */
function anNotuAOgilda(radir, ogild) {
  return (radir || []).filter((r) => !(r.credit_of != null && ogild && ogild.has(Number(r.credit_of))));
}

/* Yfirfer skráningu á því sem var skilað. Skilar { rad } eða { villa }. Báðar tölur tómar = hreinsa skráninguna. */
function yfirfaraSkil(b, ar) {
  const felag = String((b && b.felag) || '');
  if (!FELOG.includes(felag)) return { villa: 'Félag vantar (brunaholf eða slokkvitaeki)' };
  const timabil = String((b && b.timabil) || '');
  if (!/^\d{4}-(01|03|05|07|09|11)$/.test(timabil)) return { villa: 'Tímabil á að vera fyrri mánuður tvímánaðatímabils, t.d. 2026-09' };
  if (ar && +timabil.slice(0, 4) !== ar) return { villa: 'Tímabil er utan ársins ' + ar };
  const tomt = (v) => v == null || String(v).trim() === '';
  if (tomt(b.utskattur) && tomt(b.innskattur)) return { rad: { felag, timabil, tolur: null, stada: 'opid' } };
  const lesa = (v) => { const s = String(v).replace(/\s|kr\.?/gi, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(s) ? Math.round(+s) : NaN; };
  const u = lesa(b.utskattur), i = lesa(b.innskattur);
  if (isNaN(u) || isNaN(i)) return { villa: 'Bæði útskattur og innskattur þurfa að vera tölur (eða báðir tómir)' };
  return { rad: { felag, timabil, tolur: { utskattur: u, innskattur: i }, stada: 'skilad' } };
}

/* Færslurnar á bak við útskatt eins mánaðar, sama val og í safna(). g eins og safna() nema raðirnar bera auk þess
 * { nr, nafn, slod }. Skilar { radir, an_vsk, vsk } raðað eftir dagsetningu. */
function utskattsfaerslur(g, felag, man) {
  const i = /^(\d{4})-(\d{2})$/.exec(String(man || ''));
  if (!i || !FELOG.includes(felag)) return { radir: [], an_vsk: 0, vsk: 0 };
  const i1 = (r, an, vsk, uppruni) => ({ dags: String(r.d).slice(0, 10), nr: r.nr || '', nafn: r.nafn || '', an_vsk: tala(an), vsk: tala(vsk), threp: threp(an, vsk), uppruni, slod: r.slod || null });
  const radir = felag === 'brunaholf' ? (g.bh || []).map((r) => i1(r, r.an_vsk, r.vsk, 'Payday'))
    : [...(g.sl || []).map((r) => i1(r, r.an_vsk, r.vsk, 'Sala')), ...(g.stolpi || []).map((r) => { const u = tala(r.upphaed); return i1(r, u / 1.24, u - u / 1.24, 'Stólpi (VSK áætlaður)'); })];
  const ut = radir.filter((r) => r.dags.slice(0, 7) === man).sort((a, b) => a.dags.localeCompare(b.dags) || String(a.nr).localeCompare(String(b.nr)));
  return { radir: ut, an_vsk: Math.round(ut.reduce((s, r) => s + r.an_vsk, 0)), vsk: Math.round(ut.reduce((s, r) => s + r.vsk, 0)) };
}

/* ── VSK-greiðslur úr bankanum (16.12.2026, verk e75441a1) ─────────────────────────────────────────────────────────
 * Skiluðu skýrslurnar eru ekki allar skráðar, en greiðslan til Ríkissjóðs sýnir hvað var borgað. Gjalddagi tímabils er
 * 5. dagur annars mánaðar eftir lok þess (jan–feb → 5. apríl). Greiðsla fer á það tímabil ársins sem á gjalddaga næst
 * færsludegi, mest 30 daga frá. Endurgreiðslur bera ekki tímabil og eru taldar sér. Lesaðeins. */
const dagar = (a, b) => (Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000;
function gjalddagi(timabil) {
  const [y, m] = String(timabil).split('-').map(Number);
  const man = m + 3;
  return (y + (man > 12 ? 1 : 0)) + '-' + String(((man - 1) % 12) + 1).padStart(2, '0') + '-05';
}
/* bank = [{ felag, d, upphaed }] (aðeins VSK-færslur) · bankTil = { felag: nýjasti dagur bankagagnanna } */
function bankagreidslur(yfirlit, bank, bankTil) {
  FELOG.forEach((felag) => {
    const f = yfirlit.felog[felag];
    f.timabil.forEach((t) => { t.gjalddagi = gjalddagi(t.timabil); t.greitt = null; t.greitt_dags = []; });
    f.endurgreidslur = [];
    (bank || []).filter((r) => r.felag === felag).forEach((r) => {
      if (+r.upphaed > 0) { if (String(r.d).slice(0, 4) === String(yfirlit.ar)) f.endurgreidslur.push({ dags: r.d, upphaed: Math.round(+r.upphaed) }); return; }
      const t = f.timabil.slice().sort((a, b) => Math.abs(dagar(r.d, a.gjalddagi)) - Math.abs(dagar(r.d, b.gjalddagi)))[0];
      if (Math.abs(dagar(r.d, t.gjalddagi)) > 30) return;
      t.greitt = (t.greitt || 0) + Math.round(-r.upphaed); t.greitt_dags.push(r.d);
    });
    const til = (bankTil || {})[felag];
    f.timabil.forEach((t) => {
      if (t.greitt == null && til && dagar(til, t.gjalddagi) >= 10) t.greitt = 0;     // gjalddaginn liðinn í gögnunum: engin greiðsla fannst
      t.mismunur_greitt = t.greitt == null ? null : t.til_greidslu - t.greitt;
    });
  });
  return yfirlit;
}

module.exports = { FELOG, MAN, safna, yfirfaraSkil, nrLykill, anNotuAOgilda, utskattsfaerslur, threp, gjalddagi, bankagreidslur };
