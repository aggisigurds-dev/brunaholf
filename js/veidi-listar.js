/* veidi-listar.js — raðirnar á bak við skotmarkakortin á Jarvis (17.12.2026).
   Agnar (úr síma): „opnaðu þau svo ég sjái hvað er verið að tala um" — fimm kort á „Meginmarkmið — Skýrsluþekja 2026"
   sýndu bara tölu: Skoðuð en engin skýrsla, Rukkuð 2026 án skýrslu, Gleymd félög, Skýrsla 2026 án reiknings og
   Reikningur 2026 án skýrslu. Þessi skrá býr til læsilegu raðirnar (nafn, kennitala, ástæða á íslensku, tengill á prófíl)
   úr svarinu frá /api/veidin og ákveður hvaða ástand er sýnt (listi · innskráning þarf · villa) — aldrei tómur listi sem „0".

   Lesendur (UMD eins og js/tima-flokkar.js):
     · jarvis.html (window.VeidiListar)        — yfirlagið sem opnast við smell á kort
     · netlify/functions/veidin.js             — gleymd(rows) býr til `listar.gleymd` fyrir INNSKRÁÐA starfsmenn
     · test/veidi-listar.test.js               — prófað með tilbúnum gögnum

   Engin kúnnagögn eru í þessari skrá. Sýnin sem raðirnar koma úr:
     amber                v_veidin_amber               {base_id, nafn, kennitala, taeki_skodud, sidasta_skodun}
     rukkud_an_skyrslu    v_veidin_rukkud_an_skyrslu   {site_id, nafn, heimilisfang, felag}
     bundle_gloppur       v_bundle_coverage (leiðrétt í _thekja.js)  {base_id, felag, kt, kind, yr, stada, invoice_num, n_invoice, n_report, …}
     gleymd               v_service_gaps               {base_id, nafn, kennitala, rekstrarfelag, skyrslur, samningar, nyjasta_ar, lifandi_stadir}
   Hækka ?v= á <script src="/js/veidi-listar.js"> í jarvis.html við breytingu. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VeidiListar = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // v_veidin_amber og v_veidin_rukkud_an_skyrslu eru harðkóðaðar á árið 2026 (sql/2026-08-31_v_veidin_views.sql);
  // bundle-pörin bera sitt eigið ár (yr). Ástæðutextinn fylgir því sem sýnin mæla í raun.
  const VIEW_AR = 2026;
  const PROFIL_APP = 'https://slokkvitaeki.netlify.app';

  // Kortin fimm. Lykillinn er `k` á skotmarkakortinu í jarvis.html. `listi` er lykillinn í svari.listar.
  const KORT = {
    amber_felog: {
      listi: 'amber', eining: 'félög', einingEt: 'félag',
      skyring: 'Félög þar sem tæki voru skoðuð 2026 en engin úttektarskýrsla 2026 er á skrá. Talan telur líka skoðanir fyrir yfirtökuna 04.05.2026 (þær tilheyra fyrri eigendum), félög með aðeins ónýt tæki og skoðanir í nóvember–desember þar sem skýrslan er ekki komin enn.',
    },
    rukkud_an_skyrslu: {
      listi: 'rukkud_an_skyrslu', eining: 'staðir', einingEt: 'staður',
      skyring: 'Þjónustustaðir sem eiga reikning 2026 á skrá en enga skýrslu 2026. Talan telur líka reikninga fyrri eigenda (Stólpi fyrir yfirtöku), búðarsölu og brunakerfisreikninga sem hafa sína eigin skýrslu; raunveruleg gloppa er aðeins lítill hluti.',
    },
    gleymd_felog: {
      listi: 'gleymd', eining: 'félög', einingEt: 'félag', krefstInnskraningar: true,
      skyring: 'Félög sem eiga skýrslur eða samninga á skrá en enginn staður þeirra er í þjónustu og enginn hefur skráð að þau séu hætt. Félög sem voru tekin úr þjónustu með dagsetningu teljast ekki með. Flest á listanum eiga aðeins gamlan samning.',
    },
    bundle_reikn_vantar: {
      listi: 'bundle_gloppur', filt: 'vantar_reikning', eining: 'pör', einingEt: 'par',
      skyring: 'Skýrsla 2026 er til en enginn reikningur — órukkuð vinna, nema þegar búið er að ákveða að rukka ekki (skoðun fyrir yfirtöku, kreditfærður reikningur).',
    },
    bundle_skyrsla_vantar: {
      listi: 'bundle_gloppur', filt: 'vantar_skyrslu', eining: 'pör', einingEt: 'par',
      skyring: 'Reikningur 2026 er til en engin skýrsla er á skrá.',
    },
  };

  // ── smáföll ──────────────────────────────────────────────────────────────────────────────────────────────
  const tolur = (s) => String(s == null ? '' : s).replace(/\D/g, '');
  const tala = (v) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) ? n : null; };
  const texti = (v) => (v == null ? '' : String(v).trim());

  // 1234567890 → 123456-7890; annað en 10 tölustafir birtist eins og það er skráð.
  function snidKt(kt) {
    const t = tolur(kt);
    return t.length === 10 ? t.slice(0, 6) + '-' + t.slice(6) : texti(kt);
  }

  // '2026-03-14' → '14.3.2026'. Aðeins strengjameðhöndlun — engin Date (tímabelti breyta degi).
  function dagsetning(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(texti(iso));
    return m ? Number(m[3]) + '.' + Number(m[2]) + '.' + m[1] : texti(iso);
  }
  const arUr = (iso) => { const m = /^(\d{4})-/.exec(texti(iso)); return m ? Number(m[1]) : null; };

  // Íslensk fleirtala: 1, 21, 31 … (nema 11) taka eintölu. fjoldi(2,'skýrsla','skýrslur') → '2 skýrslur'.
  function fjoldi(n, et, ft) {
    const x = Math.abs(Number(n) || 0);
    return (Number(n) || 0) + ' ' + ((x % 10 === 1 && x % 100 !== 11) ? et : ft);
  }

  // Heiti einingarinnar í réttri tölu fyrir fyrirsögn yfirlagsins (1 par, 2 pör, 21 par).
  const einingTexti = (n, k) => { const x = Math.abs(Number(n) || 0); return (x % 10 === 1 && x % 100 !== 11) ? k.einingEt : k.eining; };

  const TEGUND = { uttekt: 'Úttekt', brunakerfi: 'Brunakerfi' };
  const tegundHeiti = (k) => TEGUND[k] || (texti(k) ? texti(k) : 'Skýrsla');

  // ── ástæðurnar (ein setning, venjulegt mál; aldrei „líklega") ─────────────────────────────────────────────
  function astaedaAmber(r, nuAr) {
    const n = tala(r.taeki_skodud);
    const hluti = ['Skoðuð ' + VIEW_AR + ': ' + (n == null ? 'tæki' : fjoldi(n, 'tæki', 'tæki'))];
    const d = texti(r.sidasta_skodun);
    if (d) {
      const ar = arUr(d);
      hluti[0] += ', síðast ' + dagsetning(d);
      if (ar != null && ar > (nuAr || VIEW_AR)) hluti.push('Dagsetningin ber árið ' + ar + ' og getur ekki staðist');
    }
    hluti.push('Engin úttektarskýrsla ' + VIEW_AR + ' er á skrá');
    return hluti.join('. ') + '.';
  }

  function astaedaRukkud() {
    return 'Reikningur ' + VIEW_AR + ' er á skrá fyrir þennan stað en engin úttektarskýrsla ' + VIEW_AR + '.';
  }

  function astaedaPar(r) {
    const tg = tegundHeiti(r.kind), ar = r.yr != null ? r.yr : VIEW_AR, hd = tg + ' ' + ar + ': ';
    const nr = texti(r.invoice_num), nInv = tala(r.n_invoice) || 0, nRep = tala(r.n_report) || 0;
    if (r.stada === 'vantar_skyrslu') {
      if (nInv > 1) return hd + fjoldi(nInv, 'reikningur', 'reikningar') + ' eru til' + (nr ? ' (nýjastur nr. ' + nr + ')' : '') + ' en engin skýrsla er á skrá.';
      return hd + 'reikningur' + (nr ? ' nr. ' + nr : '') + ' er til en engin skýrsla er á skrá' + (nr ? '' : ' (reikningsnúmer vantar á skrána)') + '.';
    }
    if (r.stada === 'vantar_reikning') {
      const skyrsla = 'skýrsla er til' + (nRep > 1 ? ' (' + fjoldi(nRep, 'skjal', 'skjöl') + ')' : '');
      if (nInv > 1) return hd + skyrsla + ' en reikningarnir (' + nInv + (nr ? ', nýjastur nr. ' + nr : '') + ') eru kreditfærðir og enginn nýr er kominn í staðinn.';
      if (nInv > 0) return hd + skyrsla + ' en reikningurinn' + (nr ? ' nr. ' + nr : '') + ' er kreditfærður og enginn nýr er kominn í staðinn.';
      return hd + skyrsla + ' en enginn reikningur — hvorki í appinu, í Payday né á skrá.';
    }
    if (r.stada === 'reikn_payday') return hd + 'skýrsla er til og reikningur er í Payday en ekki paraður í appinu.';
    return hd + 'skýrsla og reikningur eru bæði til.';
  }

  function astaedaGleymd(r) {
    const sk = tala(r.skyrslur) || 0, sa = tala(r.samningar) || 0, ar = tala(r.nyjasta_ar), st = tala(r.lifandi_stadir) || 0;
    const skjol = [];
    if (sk > 0) skjol.push(fjoldi(sk, 'skýrsla', 'skýrslur'));
    if (sa > 0) skjol.push(fjoldi(sa, 'samningur', 'samningar'));
    let s = 'Skjöl á skrá: ' + (skjol.length ? skjol.join(' og ') : 'engin') + (ar ? ', nýjast frá ' + ar : '') + '. ';
    s += st > 0
      ? 'Enginn af ' + fjoldi(st, 'stað', 'stöðum') + ' félagsins er merktur „í þjónustu“.'
      : 'Enginn staður er skráður hjá félaginu.';
    return s;
  }

  // ── netþjónn: listar.gleymd (aðeins fyrir innskráða starfsmenn — sjá netlify/functions/veidin.js) ─────────
  // Nýjasta skjalaárið fyrst (þau félög eru líklegust til að vera raunverulega gleymd í dag), svo flest skjöl, svo nafn.
  function gleymd(rows) {
    return (Array.isArray(rows) ? rows : []).map((r) => ({
      base_id: tala(r.base_id),
      nafn: texti(r.nafn) || null,
      kennitala: texti(r.kennitala) || null,
      rekstrarfelag: texti(r.rekstrarfelag) || null,
      skyrslur: tala(r.skyrslur) || 0,
      samningar: tala(r.samningar) || 0,
      nyjasta_ar: tala(r.nyjasta_ar),
      lifandi_stadir: tala(r.lifandi_stadir) || 0,
      astaeda: astaedaGleymd(r),
    })).sort((a, b) =>
      ((b.nyjasta_ar || 0) - (a.nyjasta_ar || 0))
      || (b.skyrslur - a.skyrslur)
      || String(a.nafn || '').localeCompare(String(b.nafn || ''), 'is'));
  }

  // ── viðmót: ein röð á skjánum ─────────────────────────────────────────────────────────────────────────────
  // tengill: félagsröð (base_id) → Kúnna-yfirlit í hubbinum; staðarröð (site_id) → fyrirtækjaprófíll í Slökkvitæki-appinu.
  function tengillBase(id) {
    const n = tala(id);
    return n > 0 ? { tegund: 'base', id: n, texti: 'Opna', lysing: 'Opna Kúnna-yfirlit félagsins', url: 'customer.html?base=' + n } : null;
  }
  function tengillStadur(id) {
    const n = tala(id);
    return n > 0 ? { tegund: 'stadur', id: n, texti: 'Opna', lysing: 'Opna fyrirtækjaprófíl staðarins í Slökkvitæki', url: PROFIL_APP + '/#company/' + n } : null;
  }
  const nafnEdaMerki = (nafn, id) => texti(nafn) || ('(nafn vantar · nr. ' + (id == null ? '?' : id) + ')');

  function radAmber(r, nuAr) {
    return { nafn: nafnEdaMerki(r.nafn, r.base_id), kt: snidKt(r.kennitala), astaeda: astaedaAmber(r, nuAr), auka: '', tengill: tengillBase(r.base_id) };
  }
  function radRukkud(r) {
    const auka = [texti(r.heimilisfang), texti(r.felag) ? 'Félag: ' + texti(r.felag) : ''].filter(Boolean).join(' · ');
    return { nafn: nafnEdaMerki(r.nafn, r.site_id), kt: '', astaeda: astaedaRukkud(r), auka, tengill: tengillStadur(r.site_id) };
  }
  function radPar(r) {
    return {
      nafn: nafnEdaMerki(r.felag, r.base_id), kt: snidKt(r.kt), astaeda: astaedaPar(r),
      auka: texti(r.rekstrarfelag) ? 'Rekstrarfélag: ' + texti(r.rekstrarfelag) : '', tengill: tengillBase(r.base_id),
    };
  }
  function radGleymd(r) {
    return {
      nafn: nafnEdaMerki(r.nafn, r.base_id), kt: snidKt(r.kennitala), astaeda: texti(r.astaeda) || astaedaGleymd(r),
      auka: texti(r.rekstrarfelag) ? 'Rekstrarfélag: ' + texti(r.rekstrarfelag) : '', tengill: tengillBase(r.base_id),
    };
  }

  // Ein lína undir fyrirsögn: samtölur sem hjálpa að lesa listann.
  function samantekt(lykill, raunradir) {
    const rows = raunradir || [];
    if (lykill === 'amber_felog') {
      const t = rows.reduce((s, r) => s + (tala(r.taeki_skodud) || 0), 0);
      return fjoldi(t, 'tæki', 'tæki') + ' skoðuð alls';
    }
    if (lykill === 'gleymd_felog') {
      const nyleg = rows.filter((r) => (tala(r.nyjasta_ar) || 0) >= VIEW_AR).length;
      const medSk = rows.filter((r) => (tala(r.skyrslur) || 0) > 0).length;
      const barSamn = rows.filter((r) => !(tala(r.skyrslur) > 0) && (tala(r.samningar) || 0) > 0).length;
      const anStadar = rows.filter((r) => !(tala(r.lifandi_stadir) > 0)).length;
      return [nyleg + ' með skjal frá ' + VIEW_AR, medSk + ' með skýrslur', barSamn + ' aðeins samningar', anStadar + ' án nokkurs staðar'].join(' · ');
    }
    if (lykill === 'bundle_reikn_vantar' || lykill === 'bundle_skyrsla_vantar') {
      const u = rows.filter((r) => r.kind === 'uttekt').length, b = rows.filter((r) => r.kind === 'brunakerfi').length;
      return [u ? u + ' úttekt' : '', b ? b + ' brunakerfi' : ''].filter(Boolean).join(' · ');
    }
    return '';
  }

  /* Allt sem yfirlagið þarf: ástand + raðir. Aldrei tómur listi sem „0":
       stada 'ok'          → radir (má vera tómt, með `tomt` sem segir hvers vegna), samantekt, athugasemd
       stada 'innskraning' → listinn er aðeins fyrir innskráða (svarið sleppti honum)
       stada 'villa'       → texti segir hvað brást
     lykill = `k` á kortinu · svar = JSON úr /api/veidin · kortaTala = talan sem kortið sýnir (úr ?tolur=1). */
  function uppgjor(lykill, svar, kortaTala) {
    const k = KORT[lykill];
    if (!k) return { stada: 'villa', texti: 'Þetta kort á engan lista.' };
    if (!svar || typeof svar !== 'object') return { stada: 'villa', texti: 'Ekkert svar fékkst frá /api/veidin.' };
    const L = svar.listar && typeof svar.listar === 'object' ? svar.listar : {};
    let rows = L[k.listi];
    if (!Array.isArray(rows)) {
      const ad = svar.adgangur && typeof svar.adgangur === 'object' ? svar.adgangur : null;
      const villa = svar.villur && svar.villur[k.listi];
      if (villa) return { stada: 'villa', texti: 'Þjónninn gat ekki lesið listann: ' + villa };
      if (k.krefstInnskraningar && ad && ad.starfsmadur === false) {
        if (ad.villa === 502 || ad.villa === 503) return { stada: 'villa', texti: 'Náði ekki að staðfesta innskráninguna (innskráningarþjónustan svaraði ekki). Reyndu aftur.' };
        return { stada: 'innskraning' };
      }
      return { stada: 'villa', texti: 'Listinn kom ekki með svarinu frá þjóninum.' };
    }
    rows = rows.filter((r) => r && typeof r === 'object');
    if (k.filt) rows = rows.filter((r) => r.stada === k.filt);
    const nuAr = svar.nuna && /^\d{4}/.test(String(svar.nuna.dags || '')) ? Number(String(svar.nuna.dags).slice(0, 4)) : VIEW_AR;
    const mk = { amber: (r) => radAmber(r, nuAr), rukkud_an_skyrslu: radRukkud, bundle_gloppur: radPar, gleymd: radGleymd }[k.listi];
    const radir = rows.map(mk);
    const kt = tala(kortaTala);
    const ut = { stada: 'ok', radir, eining: einingTexti(radir.length, k), skyring: k.skyring, samantekt: radir.length ? samantekt(lykill, rows) : '', athugasemd: '', tomt: '' };
    if (kt != null && kt !== radir.length) {
      ut.athugasemd = 'Talan á kortinu er ' + kt + ' en listinn sýnir ' + radir.length + ' — tölurnar eru lesnar sitt í hvoru lagi og stemma ekki núna.';
    }
    if (!radir.length) {
      ut.tomt = (kt === 0)
        ? 'Ekkert eftir á þessu skotmarki.'
        : 'Listinn kom tómur þótt kortið sýni ' + (kt == null ? 'tölu' : kt) + ' — ekki treysta honum, reyndu aftur.';
    }
    return ut;
  }

  return {
    KORT, VIEW_AR, PROFIL_APP,
    snidKt, dagsetning, fjoldi, einingTexti, tegundHeiti,
    astaedaAmber, astaedaRukkud, astaedaPar, astaedaGleymd,
    gleymd, samantekt, uppgjor,
    tengillBase, tengillStadur,
  };
});
