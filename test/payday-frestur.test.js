// Greiðslufrestur á kröfu í Payday (31.12.2026). Öll nöfn, númer og upphæðir eru tilbúin.
const test = require('node:test');
const assert = require('node:assert');
const F = require('../netlify/functions/_payday-frestur.js');

const IDAG = '2027-01-10';
const reikn = (o = {}) => ({
  id: 'aaaaaaaa-1111-2222-3333-444444444444', number: 9001, status: 'SENT', reference: 'R-009001',
  customer: { name: 'Prufufélagið ehf.', ssn: '000000-0000' }, amountIncludingVat: 12400,
  invoiceDate: '2026-12-20T00:00:00Z', dueDate: '2026-12-27T00:00:00Z', finalDueDate: '2027-01-05T00:00:00Z',
  claimCreated: '2026-12-20T10:00:00Z', createClaim: true, claimCancelled: false, claimFinalDueDate: null, paidDate: null, ...o,
});
const svar = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });

// Gervi-Payday: geymir einn reikning og skráir hvert kall.
function gervi(upphaf, opts = {}) {
  let inv = upphaf; const koll = [], skrad = [];
  const payday = async (slod, o = {}) => {
    koll.push({ slod, method: o.method || 'GET', body: o.body || null });
    if (o.method === 'PUT') {
      if (opts.putKastar) throw new Error('socket hang up');
      if (opts.putStatus) return svar(opts.putStatus, opts.putSvar || 'nei');
      if (!opts.putBreytirEngu) inv = { ...inv, claimFinalDueDate: o.body.claimFinalDueDate + 'T00:00:00Z' };
      return svar(200, inv);
    }
    if (slod.startsWith('/invoices?')) return svar(200, { invoices: opts.listi || [inv] });
    return inv ? svar(200, inv) : svar(404, {});
  };
  const k = F.smida({ felag: 'prufa', payday, skra: async (r) => { if (opts.skraBregst) throw new Error('agent_logs 500'); skrad.push(r); }, idag: () => IDAG });
  return { keyra: k.keyra, koll, skrad, put: () => koll.filter((c) => c.method === 'PUT') };
}

test('dómur: sendur reikningur með kröfu fær frest fram í tímann', () => {
  const d = F.daema(reikn(), '2027-01-25', IDAG);
  assert.strictEqual(d.ma, true);
  assert.deepStrictEqual(d.stoppar, []);
  assert.strictEqual(d.reikningur.eindagi, '2027-01-05');
  assert.strictEqual(d.reikningur.upphaed, 12400);
  assert.strictEqual(d.vidvaranir.length, 1);   // eindaginn er liðinn: vextir standa
});

test('dómur: greiddur, felldur, drög og kredit fá aldrei frest', () => {
  for (const s of ['PAID', 'CANCELLED', 'DRAFT', 'CREDIT', 'ANNAD']) assert.strictEqual(F.daema(reikn({ status: s }), '2027-01-25', IDAG).ma, false, s);
  assert.strictEqual(F.daema(reikn({ paidDate: '2027-01-02T00:00:00Z' }), '2027-01-25', IDAG).ma, false);
  assert.strictEqual(F.daema(reikn({ claimCancelled: true }), '2027-01-25', IDAG).ma, false);
  assert.strictEqual(F.daema(null, '2027-01-25', IDAG).ma, false);
});

test('dómur: dagurinn verður að vera gildur, ókominn, seinni en núverandi og innan 90 daga', () => {
  const ma = (e, o) => F.daema(reikn(o), e, IDAG).ma;
  assert.strictEqual(ma('25.01.2027'), false);
  assert.strictEqual(ma('2027-02-30'), false);
  assert.strictEqual(ma('2027-01-09'), false);                                   // liðinn
  assert.strictEqual(ma('2027-01-20', { finalDueDate: '2027-01-20T00:00:00Z' }), false);   // sami dagur
  assert.strictEqual(ma('2027-01-15', { finalDueDate: '2027-01-20T00:00:00Z' }), false);   // styttir
  assert.strictEqual(ma('2027-04-10'), true);                                    // dagur 90
  assert.strictEqual(ma('2027-04-11'), false);                                   // dagur 91
});

test('dómur: fyrri frestur (claimFinalDueDate) er núverandi eindagi', () => {
  const d = F.daema(reikn({ claimFinalDueDate: '2027-01-30T00:00:00Z' }), '2027-01-25', IDAG);
  assert.strictEqual(d.reikningur.eindagi, '2027-01-30');
  assert.strictEqual(d.ma, false);
});

test('athuga les aðeins: ekkert PUT og ekkert skráð', async () => {
  const g = gervi(reikn());
  const ut = await g.keyra({ action: 'athuga', id: reikn().id, eindagi: '2027-01-25' });
  assert.strictEqual(ut.breytt, false);
  assert.strictEqual(ut.ma, true);
  assert.strictEqual(g.put().length, 0);
  assert.strictEqual(g.skrad.length, 0);
});

test('veita án staðfestingar, eða með rangri, breytir engu', async () => {
  for (const auka of [{}, { stadfest_nr: '9002', stadfest_upphaed: 12400 }, { stadfest_nr: '9001', stadfest_upphaed: 12401 }, { stadfest_nr: '9001' }, { stadfest_nr: '9001', stadfest_upphaed: '12.400 kr' }]) {
    const g = gervi(reikn());
    await assert.rejects(g.keyra({ action: 'veita', id: reikn().id, eindagi: '2027-01-25', ...auka }), (e) => e.status === 409 && e.gate === 'stadfesting');
    assert.strictEqual(g.put().length, 0);
  }
});

test('veita á reikning sem má ekki fá frest breytir engu', async () => {
  const g = gervi(reikn({ status: 'PAID' }));
  await assert.rejects(g.keyra({ action: 'veita', id: reikn().id, eindagi: '2027-01-25', stadfest_nr: '9001', stadfest_upphaed: 12400 }), (e) => e.status === 409 && e.gate === 'stoppar');
  assert.strictEqual(g.put().length, 0);
});

test('veita: eitt PUT með claimFinalDueDate, lesið aftur og skráð fyrir og eftir', async () => {
  const g = gervi(reikn());
  const ut = await g.keyra({ action: 'veita', id: reikn().id, eindagi: '2027-01-25', stadfest_nr: '9001', stadfest_upphaed: 12400, astaeda: 'samið í síma' }, 'Prófari');
  assert.strictEqual(g.put().length, 1);
  assert.deepStrictEqual(g.put()[0].body, { status: 'SENT', claimFinalDueDate: '2027-01-25' });
  assert.strictEqual(ut.breytt, true);
  assert.strictEqual(ut.stadfest_i_payday, true);
  assert.strictEqual(ut.fyrir.eindagi, '2027-01-05');
  assert.strictEqual(ut.eftir.eindagi, '2027-01-25');
  assert.deepStrictEqual(g.skrad.map((r) => r.action + ':' + r.status), ['tilraun:ok', 'veita:ok']);
  assert.strictEqual(g.skrad[1].by_who, 'Prófari');
  assert.strictEqual(g.skrad[1].input.astaeda, 'samið í síma');
});

test('Payday hafnar (4xx): sagt að ekkert hafi breyst', async () => {
  const g = gervi(reikn(), { putStatus: 400, putSvar: 'No claim' });
  await assert.rejects(g.keyra({ action: 'veita', id: reikn().id, eindagi: '2027-01-25', stadfest_nr: '9001', stadfest_upphaed: 12400 }), (e) => e.gate === 'hafnad' && /Ekkert breyttist/.test(e.message));
  assert.strictEqual(g.skrad[1].status, 'hafnad');
});

test('5xx eða slitið samband: ÓVÍST, aldrei sagt að ekkert hafi breyst', async () => {
  for (const o of [{ putStatus: 502 }, { putKastar: true }]) {
    const g = gervi(reikn(), o);
    await assert.rejects(g.keyra({ action: 'veita', id: reikn().id, eindagi: '2027-01-25', stadfest_nr: '9001', stadfest_upphaed: 12400 }), (e) => e.gate === 'ovist' && /ÓVÍST/.test(e.message));
    assert.strictEqual(g.skrad[1].status, 'ovist');
  }
});

test('Payday segir 200 en eindaginn breyttist ekki: sagt frá því', async () => {
  const g = gervi(reikn(), { putBreytirEngu: true });
  const ut = await g.keyra({ action: 'veita', id: reikn().id, eindagi: '2027-01-25', stadfest_nr: '9001', stadfest_upphaed: 12400 });
  assert.strictEqual(ut.stadfest_i_payday, false);
  assert.strictEqual(ut.breytt, null);
  assert.ok(/ÓVÍST/.test(ut.ath));
  assert.strictEqual(g.skrad[1].status, 'ostadfest');
});

test('leit: númer, tilvísun, kredit sleppt og tveir sendir stöðva', async () => {
  const a = reikn(), b = reikn({ id: 'bbbbbbbb-1111-2222-3333-444444444444', number: 9002, reference: 'R-009002' });
  const k = reikn({ id: 'cccccccc-1111-2222-3333-444444444444', number: 9003, status: 'CREDIT', reference: 'R-009001' });
  const f = reikn({ id: 'dddddddd-1111-2222-3333-444444444444', number: 9004, status: 'CANCELLED', reference: 'R-009002' });
  const pd = async () => svar(200, { invoices: [a, b, k, f] });
  assert.strictEqual(await F.finnaIPayday(pd, { nr: '9002' }), b.id);
  assert.strictEqual(await F.finnaIPayday(pd, { num: 'r-009001' }), a.id);          // kreditið á sömu tilvísun er ekki valið
  assert.strictEqual(await F.finnaIPayday(pd, { num: 'R-009002' }), b.id);          // sendur gengur fyrir felldum
  assert.strictEqual(await F.finnaIPayday(pd, { nr: '7777' }), null);
  const tveir = async () => svar(200, { invoices: [a, { ...b, reference: 'R-009001' }] });
  await assert.rejects(F.finnaIPayday(tveir, { num: 'R-009001' }), (e) => e.status === 409 && e.gate === 'margir');
  await assert.rejects(F.finnaIPayday(pd, {}), (e) => e.status === 400);
  await assert.rejects(F.finnaIPayday(async () => svar(500, 'x'), { nr: '9001' }), (e) => e.status === 502);
});

test('óþekkt aðgerð og reikningur sem finnst ekki', async () => {
  const g = gervi(reikn(), { listi: [] });
  await assert.rejects(g.keyra({ action: 'eyda', nr: '9001' }), (e) => e.status === 400);
  await assert.rejects(g.keyra({ action: 'athuga', nr: '9001', eindagi: '2027-01-25' }), (e) => e.status === 404);
});

test('engin krafa í banka: stopp, ekki viðvörun', () => {
  const d = F.daema(reikn({ claimCreated: null, createClaim: false }), '2027-01-25', IDAG);
  assert.strictEqual(d.ma, false);
  assert.ok(/krafa/.test(d.stoppar.join(' ')));
});

test('0 kr reikningur: tóm, null eða false upphæð staðfestir ekki', () => {
  const r = F.lysa(reikn({ amountIncludingVat: 0 }));
  for (const u of [null, '', false, undefined, ' ']) assert.ok(F.stadfest(r, { stadfest_nr: '9001', stadfest_upphaed: u }), String(u));
  assert.strictEqual(F.stadfest(r, { stadfest_nr: '9001', stadfest_upphaed: 0 }), null);
  assert.strictEqual(F.stadfest(F.lysa(reikn()), { stadfest_nr: '9001', stadfest_upphaed: '12400' }), null);
});

test('náist ekki að skrá tilraunina fer ekkert í Payday', async () => {
  const g = gervi(reikn(), { skraBregst: true });
  await assert.rejects(g.keyra({ action: 'veita', id: reikn().id, eindagi: '2027-01-25', stadfest_nr: '9001', stadfest_upphaed: 12400 }), (e) => e.gate === 'skraning' && /EKKI sendur/.test(e.message));
  assert.strictEqual(g.put().length, 0);
});

test('reikningur sem Payday sýnir ekki lengur sendan eftir skrifin: ÓVÍST', async () => {
  let inv = reikn(); const koll = [];
  const payday = async (slod, o = {}) => {
    if (o.method === 'PUT') { koll.push(o.body); inv = { ...inv, status: 'PAID', claimFinalDueDate: '2027-01-25T00:00:00Z' }; return svar(200, inv); }
    return svar(200, inv);
  };
  const k = F.smida({ felag: 'prufa', payday, skra: async () => {}, idag: () => IDAG });
  const ut = await k.keyra({ action: 'veita', id: inv.id, eindagi: '2027-01-25', stadfest_nr: '9001', stadfest_upphaed: 12400 });
  assert.strictEqual(ut.breytt, null);
});
