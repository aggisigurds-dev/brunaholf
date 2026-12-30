// bok-faerslur.js — færslulisti bókhaldsins: hvert fylgiskjal fyrir sig (02.12.2026, Agnar: „ég þarf að sjá
// færslulistann líka, um hvert skjal fyrir sig“).
//
//   GET  /api/bok-faerslur?ar=2026          → { ar, faerslur:[…], lyklar:[{numer,heiti}] }   öll skjöl ársins, bæði félög
//   GET  /api/bok-faerslur?id=<kostnadur.id> → { faersla:{… linur}, url, frumrod }             eitt skjal + undirrituð slóð (1 klst)
//   POST /api/bok-faerslur { action:'breyta', id, felag?, stada?, flokkur?, lykill?, innskattur_fradrattarbaer?, nota?, vegna? }
//   POST /api/bok-faerslur { action:'regla', seljandi_kt?, seljandi?, texti?, undirflokkur }     → ný innlestrarregla
//   POST /api/bok-faerslur { action:'regla_breyta', id, undirflokkur?, rod?, heiti? }             → breyta reglu, beitt strax
//   POST /api/bok-faerslur { action:'regla_virk', id, virk }                                      → virkja/afvirkja reglu
//   POST /api/bok-faerslur { action:'regla_eyda', id }                                            → eyða reglu, beitt strax
//
// Listinn sýnir ALLT sem var lesið — líka tvítök, yfirlit og skjöl sem teljast ekki með — með merki um hvers vegna,
// svo ekkert hverfi þegjandi. Breyta snertir aðeins flokkun og úrskurð; það sem stendur á skjalinu (seljandi, númer,
// dagsetning, upphæðir) er aldrei breytt hér og engu er eytt. Aðeins stjórnandi (sjá _bok.krefjastStjornanda).
'use strict';
const B = require('./_bok');

const SUPABASE_URL = process.env.SUPABASE_URL;
const REITIR = 'id,felag,uppruni,uppruna_id,account,efni,tegund,flokkur,undirflokkur,lykill,seljandi,seljandi_kt,seljandi_vsknr,kaupandi,reikningsnr,dags,gjalddagi,'
  + 'upphaed,upphaed_an_vsk,vsk,vsk_24,vsk_11,gjaldmidill,stada,ai_vissa,ai_villa,innskattur_fradrattarbaer,tvitak_af,samantekt,tilvisun,vegna,nota,skra_nafn,mime,mottekid_at,breytt_af';

const GILD_TEGUND = new Set(['reikningur', 'kreditreikningur', 'kvittun', 'tollskjal']);
const telstMed = (f) => GILD_TEGUND.has(f.tegund) && f.stada !== 'hunsad' && !f.tvitak_af;
const dagsXl = (d) => (d ? new Date(String(d).slice(0, 10) + 'T00:00:00Z') : null);
// [haus, gildi(f), breidd]
const FAERSLU_DALKAR = [
  ['Nr.', (f) => f.id, 7], ['Dags.', (f) => dagsXl(f.dags), 11], ['Seljandi', (f) => f.seljandi || '', 30], ['Kt. seljanda', (f) => f.seljandi_kt || '', 12],
  ['Reikn.nr.', (f) => f.reikningsnr || '', 16], ['Hvað er þetta', (f) => f.samantekt || '', 50], ['Vegna', (f) => f.vegna || f.tilvisun || '', 34], ['Vörur', (f) => f.vorur || '', 60], ['Tegund', (f) => f.tegund || '', 16], ['Flokkur', (f) => f._yfirflokkur || '', 22], ['Undirflokkur', (f) => f._undirflokkur || '', 38], ['Lykill', (f) => f.lykill || '', 8],
  ['Án VSK', (f) => f.upphaed_an_vsk, 12], ['VSK', (f) => f.vsk, 11], ['VSK 24 %', (f) => f.vsk_24, 11], ['VSK 11 %', (f) => f.vsk_11, 11], ['Með VSK', (f) => f.upphaed, 12],
  ['Gjaldmiðill', (f) => f.gjaldmidill || 'ISK', 6], ['Gjalddagi', (f) => dagsXl(f.gjalddagi), 11],
  ['Telst með', (f) => (telstMed(f) ? 'já' : 'nei'), 9], ['Innskattur frádráttarbær', (f) => (f.innskattur_fradrattarbaer === true ? 'já' : f.innskattur_fradrattarbaer === false ? 'nei' : ''), 12],
  ['Staða', (f) => f.stada || '', 10], ['Tvítak af nr.', (f) => f.tvitak_af || '', 9], ['Stílað á', (f) => f.kaupandi || '', 26],
  ['Athugasemd', (f) => f.nota || '', 30], ['Pósthólf', (f) => f.account || '', 24], ['Mappa', (f) => f.efni || '', 24], ['Skrá', (f) => f.skra_nafn || '', 34], ['Barst', (f) => dagsXl(f.mottekid_at), 11],
];

async function allt(path) {
  const ut = [];
  for (let fra = 0; ; fra += 1000) {
    const h = await B.sb(path + '&limit=1000&offset=' + fra);
    ut.push(...(h || []));
    if (!h || h.length < 1000) return ut;
  }
}
async function undirrita(bucket, slod) {
  const r = await fetch(SUPABASE_URL + '/storage/v1/object/sign/' + bucket + '/' + String(slod).split('/').map(encodeURIComponent).join('/'), {
    method: 'POST', headers: B.sbH({ 'content-type': 'application/json' }), body: JSON.stringify({ expiresIn: 3600 }),
  });
  const j = await r.json().catch(() => ({}));
  const s = j.signedURL || j.signedUrl;
  return r.ok && s ? SUPABASE_URL + '/storage/v1' + s : null;
}

exports.handler = async (event) => {
  const hl = await B.krefjastStjornanda(event);
  if (hl.svar) return hl.svar;
  try {
    const p = event.queryStringParameters || {};
    if (event.httpMethod === 'POST') {
      let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (_) { return B.json(400, { error: 'Ógilt JSON' }); }
      const undirfl = new Set(((await B.sb('bok_undirflokkar?select=id&limit=500')) || []).map((x) => x.id));
      const beita = async () => { try { return await B.sb('rpc/bok_beita_reglum', { method: 'POST', body: '{}' }); } catch (e) { return null; } };
      if (b.action === 'regla') {
        // Ný regla (Agnar 02.12.2026: „vörufilter, nafn filter — bæði universal og á söluaðila + vörunafn“). Reglunni er
        // beitt strax á öll skjöl sem voru ekki flokkuð handvirkt.
        const y = B.yfirfaraReglu(b, undirfl);
        if (y.villa) return B.json(400, { error: y.villa });
        const ny = await B.sb('bok_reglur', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(Object.assign({}, y.regla, { buin_til_af: hl.nafn })) });
        return B.json(200, { ok: true, regla: ny && ny[0], breytt: await beita() });
      }
      if (b.action === 'regla_virk') {
        const id = parseInt(b.id, 10);
        if (!id) return B.json(400, { error: 'id vantar' });
        const ut = await B.sb('bok_reglur?id=eq.' + id, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ virk: !!b.virk, updated_at: new Date().toISOString() }) });
        if (!ut || !ut.length) return B.json(404, { error: 'Regla fannst ekki' });
        return B.json(200, { ok: true, regla: ut[0], breytt: await beita() });
      }
      if (b.action === 'regla_breyta') {
        // Breyta reglu sem er til: undirflokkinn sem hún setur, röðun (forgang) og/eða heiti. Seljandi/vörutexti standa óbreytt
        // (ný skilyrði = ný regla). Beitt strax svo handvirkt flokkuð skjöl haldast en regluflokkuð færast í nýja undirflokkinn.
        const id = parseInt(b.id, 10);
        if (!id) return B.json(400, { error: 'id vantar' });
        const bt = {};
        if (Object.prototype.hasOwnProperty.call(b, 'undirflokkur')) {
          const uf = String(b.undirflokkur || '');
          if (!/^[a-z0-9_]{2,40}$/.test(uf) || !undirfl.has(uf)) return B.json(400, { error: 'Veldu gildan undirflokk' });
          bt.undirflokkur = uf;
        }
        if (Object.prototype.hasOwnProperty.call(b, 'rod')) {
          const rod = parseInt(b.rod, 10);
          if (!Number.isFinite(rod) || rod < 0 || rod > 999) return B.json(400, { error: 'Röð á að vera 0–999' });
          bt.rod = rod;
        }
        if (Object.prototype.hasOwnProperty.call(b, 'heiti')) {
          const h = String(b.heiti || '').replace(/\s+/g, ' ').trim().slice(0, 100);
          if (h) bt.heiti = h;
        }
        if (!Object.keys(bt).length) return B.json(400, { error: 'Ekkert til að breyta' });
        bt.updated_at = new Date().toISOString();
        const ut = await B.sb('bok_reglur?id=eq.' + id, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(bt) });
        if (!ut || !ut.length) return B.json(404, { error: 'Regla fannst ekki' });
        return B.json(200, { ok: true, regla: ut[0], breytt: await beita() });
      }
      if (b.action === 'regla_eyda') {
        const id = parseInt(b.id, 10);
        if (!id) return B.json(400, { error: 'id vantar' });
        const ut = await B.sb('bok_reglur?id=eq.' + id, { method: 'DELETE', headers: { Prefer: 'return=representation' } });
        if (!ut || !ut.length) return B.json(404, { error: 'Regla fannst ekki' });
        // Beitt aftur svo skjöl sem þessi regla flokkaði losni eða fái næstu reglu sem á við.
        return B.json(200, { ok: true, eytt: id, breytt: await beita() });
      }
      if (b.action !== 'breyta') return B.json(400, { error: 'action óþekkt' });
      const lyklar = new Set(((await B.sb('bok_lyklar?select=numer&limit=5000')) || []).map((x) => x.numer));
      const y = B.yfirfaraBreytingu(b, lyklar, undirfl);
      if (y.villa) return B.json(400, { error: y.villa });
      const ut = await B.sb('kostnadur?id=eq.' + y.id + '&select=' + REITIR, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(Object.assign({}, y.breyting, { breytt_af: hl.nafn }, Object.prototype.hasOwnProperty.call(y.breyting, 'undirflokkur') ? { undirflokkur_ur: 'handvirkt' } : {})) });
      if (!ut || !ut.length) return B.json(404, { error: 'Færsla ' + y.id + ' fannst ekki' });
      return B.json(200, { ok: true, faersla: ut[0] });
    }
    if (event.httpMethod !== 'GET') return B.json(405, { error: 'Aðferð ekki leyfð' });

    if (p.reglur) {
      const reglur = await B.sb('bok_reglur?select=id,heiti,seljandi_kt,seljandi_nafn,texti,undirflokkur,rod,virk,buin_til_af,created_at&undirflokkur=not.is.null&order=rod,heiti&limit=2000');
      return B.json(200, { reglur: reglur || [] });
    }
    if (p.id) {
      const id = parseInt(p.id, 10);
      if (!id) return B.json(400, { error: 'id vantar' });
      const [f] = (await B.sb('kostnadur?id=eq.' + id + '&select=' + REITIR + ',linur,storage_path,mynd_path')) || [];
      if (!f) return B.json(404, { error: 'Færsla fannst ekki' });
      // Skráin: lesin beint úr pósti (uppruni 'pv') liggur áfram í fötunni postur-vidhengi; annað í fötunni kostnadur.
      let url = null;
      try {
        if (f.storage_path) url = await undirrita('kostnadur', f.storage_path);
        if (!url && f.uppruni === 'pv' && /^\d+$/.test(String(f.uppruna_id || ''))) {
          const [pv] = (await B.sb('postur_vidhengi?id=eq.' + f.uppruna_id + '&select=storage_path')) || [];
          if (pv && pv.storage_path) url = await undirrita('postur-vidhengi', pv.storage_path);
        }
      } catch (_) { url = null; }
      let frumrod = null;
      if (f.tvitak_af) frumrod = ((await B.sb('kostnadur?id=eq.' + f.tvitak_af + '&select=id,seljandi,reikningsnr,dags,upphaed,uppruni,account')) || [])[0] || null;
      delete f.storage_path; delete f.mynd_path;
      return B.json(200, { faersla: f, url, frumrod });
    }

    const ar = Math.min(Math.max(parseInt(p.ar || String(new Date().getUTCFullYear()), 10) || 2026, 2020), 2100);
    const fra = ar + '-01-01', til = (ar + 1) + '-01-01';
    // Ár skjalsins = útgáfudagur; skjal án dagsetningar fylgir móttökudegi svo það týnist ekki úr listanum.
    const [faerslur, lyklar, undirflokkar] = await Promise.all([
      allt('kostnadur?select=' + REITIR + ',undirflokkur_ur,linur&or=(and(dags.gte.' + fra + ',dags.lt.' + til + '),and(dags.is.null,mottekid_at.gte.' + fra + ',mottekid_at.lt.' + til + '))&order=dags.desc.nullslast,id.desc'),
      B.sb('bok_lyklar?select=numer,heiti,flokkur&virkur=is.true&order=numer&limit=5000'),
      B.sb('bok_undirflokkar?select=id,heiti,yfirflokkur,framtalslykill,lykill,rod&virkur=is.true&order=rod&limit=500'),
    ]);
    // Vörutexti hvers skjals (lýsing og vörunúmer vörulína) í einum streng, svo listinn geti síað eftir vöru án þess að bera allar línurnar.
    faerslur.forEach((f) => {
      f.vorur = (Array.isArray(f.linur) ? f.linur : []).map((l) => [l && l.vorunr, l && l.lysing].filter(Boolean).join(' ')).filter(Boolean).join(' · ').slice(0, 1500);
      delete f.linur;
    });
    if (p.snid === 'xlsx') {
      // Excel-skjal: eitt blað á félag (félögunum er aldrei blandað) + „Án félags“. Allt sem var lesið er með og
      // dálkurinn „Telst með“ segir hvað fer í samtölur (ekki tvítak, ekki hunsað, reikningur/kredit/kvittun/tollskjal).
      const XLSX = require('xlsx');
      const wb = XLSX.utils.book_new();
      for (const [felag, heiti] of [['slokkvitaeki', 'Slökkvitæki'], ['brunaholf', 'Brunahólf'], [null, 'Án félags']]) {
        const uf = {}; (undirflokkar || []).forEach((u) => { uf[u.id] = u; });
        faerslur.forEach((f) => { const u = uf[f.undirflokkur]; f._yfirflokkur = u ? u.yfirflokkur : ''; f._undirflokkur = u ? u.heiti : ''; });
        const radir = faerslur.filter((f) => (felag ? f.felag === felag : !f.felag)).sort((a, b) => String(a.dags || '9').localeCompare(String(b.dags || '9')) || a.id - b.id);
        const ws = XLSX.utils.aoa_to_sheet([FAERSLU_DALKAR.map((d) => d[0])].concat(radir.map((f) => FAERSLU_DALKAR.map((d) => d[1](f)))));
        ws['!cols'] = FAERSLU_DALKAR.map((d) => ({ wch: d[2] }));
        ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(radir.length, 1), c: FAERSLU_DALKAR.length - 1 } }) };
        XLSX.utils.book_append_sheet(wb, ws, heiti);
      }
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      return { statusCode: 200, isBase64Encoded: true, body: buf.toString('base64'), headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'cache-control': 'no-store',
        'content-disposition': 'attachment; filename="Faerslur_' + ar + '_' + new Date().toISOString().slice(0, 10) + '.xlsx"' } };
    }
    // Drive-mappan með bókhaldsreikningunum (Agnar 02.12.2026: „mátt setja hlekk inn á drive frá þessari síðu“) — úr stillingum, ekki föst í kóða.
    let drive = null;
    try { const st = ((await B.sb('app_kv?select=value&key=eq.bok_stillingar')) || [])[0]; drive = (st && st.value && st.value.drive_mappa) || null; } catch (_) { drive = null; }
    return B.json(200, { ar, faerslur, lyklar: lyklar || [], flokkar: B.KOSTN_FLOKKAR, undirflokkar: undirflokkar || [], drive_mappa: drive, sott: new Date().toISOString() });
  } catch (e) {
    return B.json(500, { error: String(e.message || e).slice(0, 300) });
  }
};

// ── Vörður: skráning/tóki — sjá _vord.js. Aðgangsstýringin sjálf er í krefjastStjornanda hér að ofan. ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'bok-faerslur', stjornandi: true }); }
