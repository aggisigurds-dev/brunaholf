'use strict';
/* Prentun efnislista í nýja skjalaútlitinu (30.12.2026): vistuð drög (printSavedInvoice) og prenttakkarnir í Efnislista, Efnislista · göt og
   Efnislista · NLSH. Nýja skjalið ber hverja línu og tölu gamla skjalsins í sömu röð; bregðist það prentast gamla skjalið. Tilbúin gögn. */
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const H = require('./_skjalasnid-hjalp.js');

async function keyra(d, o) {
  o = o || {};
  const { c, villur } = H.samhengi({ foll: ['snidBhCss', 'snidPrenta', 'snidDrogSida', 'printSavedInvoice'], gamalt: o.gamalt, snid: o.snid });
  const gluggar = [];
  c.window.open = () => { const g = { skrifad: [] }; g.document = { write: (t) => g.skrifad.push(t), close() {} }; gluggar.push(g); return g; };
  c.alert = (t) => { throw new Error(t); };
  if (o.ui) Object.assign(c.state.ui, o.ui);
  if (o.kastar) c.snidDrogSida = () => { throw new Error('smíðin brást (próf)'); };
  await vm.runInContext('printSavedInvoice', c)(d);
  return { html: gluggar.map((g) => g.skrifad.join('')).join(''), gluggar, villur };
}
const titill = (h) => H.afkoda((/<title>([\s\S]*?)<\/title>/.exec(h) || [])[1] || '');
const nytt = (h) => /class="sida/.test(h) && !/Times New Roman/.test(h), gamalt = (h) => /Times New Roman/.test(h) && !/class="sida/.test(h);
// Hver lína: reitirnir án auðra. Samtölulínurnar eru <tr> í gamla skjalinu en samtölur sniðsins í því nýja.
const linur = (h) => [...H.trRadir(h).map((r) => r.reitir), ...H.saRadir(h)].map((r) => r.filter(Boolean)).filter((r) => r.length > 0);

const D = {
  venjulegt: { worksite_name: 'Dæmihús 1', work_month: '2026-11', customer_name: 'Dæmi ehf.', kennitala: '000000-0000', heimilisfang: 'Dæmigata 1', hours_dagvinna: 12.5, rate_dagvinna: 12000, hours_eftirvinna: 2, rate_eftirvinna: 18000,
    akstur_km: 40, akstur_ferdir: 2, akstur_gjald: 1500, smahlutagjald: 3987.5, stadfesting: 25000, net_an_vsk: 250000, vsk_amount: 60000, total_m_vsk: 310000,
    materials_jsonb: [{ label: 'Kítti & „grátt"', qty: 3, price: 2500, total: 7500 }, { label: 'Ull', qty: 1.5, price: 1000, total: 0 }, { label: 'Sleppt', qty: 0, price: 900, total: 0 }] },
  afslattur: { worksite_name: 'Dæmihús 2', work_month: '2026-10', hours_dagvinna: 10, rate_dagvinna: 10000, discount_pct: 20, net_an_vsk: 80000, vsk_amount: 19200, total_m_vsk: 99200 },
  got: { worksite_name: 'Dæmihús 3', work_month: '2026-11', customer_name: 'Dæmi ehf.', net_an_vsk: 50000, vsk_amount: 12000, total_m_vsk: 62000, materials_jsonb: [{ label: 'Ø 50', qty: 5, price: 10000, total: 50000, gat: true }] },
  timabil: { worksite_name: 'Dæmihús 4', work_month: '2026-11', period_from: '2026-10-29', period_to: '2026-11-09', hours_dagvinna: 1, rate_dagvinna: 10000, net_an_vsk: 10000, vsk_amount: 2400, total_m_vsk: 12400 },
};
for (const [n, d] of Object.entries(D)) {
  test('Vistuð drög · ' + n + ': sömu línur, tölur, tímabil og verkkaupi og í gamla skjalinu', async () => {
    const g = await keyra(d, { gamalt: true }), y = await keyra(d);
    assert.ok(gamalt(g.html), 'neyðarrofinn gefur gamla skjalið'); assert.ok(nytt(y.html), 'nýja skjalið er í skjalasniðinu');
    assert.strictEqual(titill(y.html), titill(g.html), 'gluggatitillinn er óbreyttur');
    assert.strictEqual(y.gluggar.length, 1);
    const lg = linur(g.html).slice(1), ly = linur(y.html).slice(1);   // fyrsta línan er töfluhausinn
    assert.deepStrictEqual(ly, lg);
    const t = H.an(y.html);
    for (const x of [d.worksite_name, d.customer_name, d.kennitala, d.heimilisfang].filter(Boolean)) assert.ok(t.includes(x), x + ' vantar');
    const bil = /(\d\d\/\d\d\/\d{4} til \d\d\/\d\d\/\d{4})/.exec(H.an(g.html))[1]; assert.ok(t.includes(bil), 'tímabilið ' + bil + ' vantar');
    assert.deepStrictEqual(y.villur, []);
  });
}
test('Vistuð drög: handskrifað tímabil og afsláttur úr viðmótinu fylgja með', async () => {
  const lykill = 'Dæmihús 4|2026-11', ui = { gr_date_text: { [lykill]: '1.–9. nóvember' }, gr_discount: { [lykill]: 50 } };
  const g = await keyra(D.timabil, { gamalt: true, ui }), y = await keyra(D.timabil, { ui });
  assert.ok(H.an(y.html).includes('1.–9. nóvember')); assert.deepStrictEqual(linur(y.html).slice(1), linur(g.html).slice(1));
  assert.ok(linur(y.html).some((r) => /Afsláttur/.test(r[0])), 'afsláttarlínan sést');
});
test('Vistuð drög: bregðist nýja útlitið eða vanti sniðið prentast gamla skjalið, einu sinni', async () => {
  const k = await keyra(D.venjulegt, { kastar: true }), v = await keyra(D.venjulegt, { snid: false });
  assert.ok(gamalt(k.html)); assert.strictEqual(k.gluggar.length, 1); assert.strictEqual(k.villur.length, 1, 'bilunin fer í Villuvakt');
  assert.ok(gamalt(v.html)); assert.strictEqual(v.gluggar.length, 1);
});
test('Prenttakkar efnislistanna nota sömu síðu og sömu gögn og PDF-takkinn, áður en gamli glugginn opnast', () => {
  for (const [takki, sida] of [["document.getElementById('gr-print').onclick", 'snidEfnislistiSida(S, grPdfData())'], ["document.getElementById('hk-print').onclick", 'snidGatEfnislistiSida(S, pdfData())'],
    ["$('nle-print').onclick", 'snidNlshSida(S, month, model(), { manNafn, manLang, baraHeilar: baraHeilar() })']]) {
    const a = H.src.indexOf(takki); assert.ok(a > 0, takki); const bl = H.src.slice(a, a + 1500), i = bl.indexOf(sida), j = bl.indexOf("window.open('', '_blank')");
    assert.ok(i > 0, takki + ' notar ekki ' + sida); assert.ok(i < j, 'nýja útlitið kemur á undan gamla glugganum'); assert.match(bl.slice(0, j), /if\(snidPrenta\(/);
  }
});
