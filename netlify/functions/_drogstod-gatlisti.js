// _drogstod-gatlisti.js — greiðandaathuganir Drög-stöðvarinnar (plan 006). Hrein föll, engin netköll.
// Sama regla og greidandaGat í _vk-nytt.js (netfang reiknings, Payday-skráning), en fyrir EIN drög í senn, svo
// „Tilbúið að senda" segi satt án þess að Claude-lota keyri tools/osent-upplysingar.cjs.
//   uppflettingar({ info, payday, cwmap }) → { netfangNafns:Set, paydayKt:Map(kt→netfang), netfangVerks:Set }
//     info  = customer_info-raðir { customer_name, invoice_email }
//     payday = payday_vidskiptavinir-raðir { ssn, netfang }   (ssn = kennitala, tölustafir)
//     cwmap = customer_worksite_map-raðir { worksite_name, netfang }
//   greidandaAthuganir({ customer, kt, ws }, u) → { netfang:boolean, payday:boolean }
'use strict';
const lc = (s) => String(s || '').trim().toLowerCase();
const digits = (s) => String(s || '').replace(/\D/g, '');
const hefur = (s) => !!String(s || '').trim();

function uppflettingar({ info = [], payday = [], cwmap = [] } = {}) {
  const netfangNafns = new Set(), paydayKt = new Map(), netfangVerks = new Set();
  for (const i of info || []) if (hefur(i && i.invoice_email)) netfangNafns.add(lc(i.customer_name));
  for (const p of payday || []) { const k = digits(p && p.ssn); if (k) paydayKt.set(k, String((p && p.netfang) || '').trim()); }
  for (const m of cwmap || []) if (hefur(m && m.netfang)) netfangVerks.add(lc(m.worksite_name));
  return { netfangNafns, paydayKt, netfangVerks };
}

function greidandaAthuganir({ customer, kt, ws } = {}, u) {
  const k = digits(kt);
  const iPayday = !!(k && u.paydayKt.has(k));
  return {
    netfang: !!((customer && u.netfangNafns.has(lc(customer))) || (iPayday && hefur(u.paydayKt.get(k))) || (ws && u.netfangVerks.has(lc(ws)))),
    payday: iPayday,
  };
}

module.exports = { uppflettingar, greidandaAthuganir };
