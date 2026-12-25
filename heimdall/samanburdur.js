// Tekjusamanburður tveggja ára á Heimdalli (25.12.2026). Allar tölur eru sóttar þegar síðan opnast — engin tala er geymd í skránni.
// Slökkvitæki: /api/tekjulidir (tekjuliðir) og /api/tekju-talning (fjöldi). Brunahólf: /api/tekjulidir-bh.
const $ = (s) => document.querySelector(s);
const MAN = ['jan', 'feb', 'mar', 'apr', 'maí', 'jún', 'júl', 'ágú', 'sep', 'okt', 'nóv', 'des'];
const nu = new Date();
const LIDIR = [['Yfirferð', ['01']], ['Hleðsla og CO₂', ['02', '07']], ['Ný slökkvitæki', ['03', '04']], ['Brunakerfi og slökkvikerfi', ['05', '14', '16']],
  ['Akstur', ['08']], ['Skýrslugerð úttekta', ['06']], ['Reykskynjarar og rafhlöður', ['10']], ['Skilti, ljós og skoðunarmiðar', ['11']], ['Aðrar vörur og vinna', ['09', '12', '13', '15']]];
const GERDIR = [['uttekt', 'Úttektir slökkvitækja'], ['brunakerfi', 'Brunakerfisúttektir'], ['bud', 'Búðarsölur']];
let vsk = true, G = {}, hlada = 0;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const K = () => (vsk ? 1.24 : 1);
const nf = (n, d = 0) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('de-DE', { maximumFractionDigits: d });
const mkr = (n) => (n === 0 ? '0' : Math.abs(n) >= 1e6 ? nf(n / 1e6, 1) + ' m' : nf(n / 1e3) + ' þ');
const kr = (n) => nf(n) + ' kr.';
const sum = (a) => a.reduce((x, y) => x + y, 0);
const breyt = (a, b) => {
  if (!a) return b ? '<span class="upp">nýtt</span>' : '—';
  const p = ((b - a) / Math.abs(a)) * 100;
  return '<span class="' + (p >= 0 ? 'upp">▲ +' : 'nidur">▼ ') + nf(p) + '%</span>';
};
const skyr = (A, B) => '<div class="skyring"><span><i style="background:var(--a)"></i>' + A + '</span><span><i style="background:var(--b)"></i>' + B + '</span></div>';

// ── gröf ──
const skref = (max) => { const g = 10 ** Math.floor(Math.log10(max || 1)); return [1, 2, 2.5, 5, 10].map((x) => x * g).find((x) => max / x <= 4) || g * 10; };
function ramma(max, merki, fmt, yfirtaka) {
  const W = 420, H = 210, L = 44, R = 6, T = 10, Bn = 22, st = skref(max), top = Math.max(st, Math.ceil(max / st) * st), bw = (W - L - R) / merki.length;
  const y = (v) => T + (H - T - Bn) * (1 - v / top);
  let s = '';
  for (let v = 0; v <= top + st / 2; v += st) s += '<line class="' + (v ? 'net' : 'grunn') + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 5) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + fmt(v) + '</text>';
  merki.forEach((m, i) => { s += '<text x="' + (L + bw * (i + 0.5)) + '" y="' + (H - 6) + '" text-anchor="middle">' + m + '</text>'; });
  if (yfirtaka) s += '<line class="yfirtaka" x1="' + (L + bw * 3) + '" x2="' + (L + bw * 3) + '" y1="' + T + '" y2="' + (H - Bn) + '"/><text x="' + (L + bw * 3 + 3) + '" y="' + (T + 8) + '">við tökum við</text>';
  return { W, H, L, bw, y, s };
}
const svg = (g, inn, nafn) => '<svg class="graf" viewBox="0 0 ' + g.W + ' ' + g.H + '" role="img" aria-label="' + esc(nafn) + '">' + g.s + inn + '</svg>';
function sulur(nafn, merki, a, b, A, B, fmt, yfirtaka) {
  const g = ramma(Math.max(1, ...a, ...b), merki, fmt, yfirtaka), w = Math.min(34, (g.bw - 6) / 2);
  let s = '';
  merki.forEach((m, i) => [[a[i], A, 'var(--a)', -w - 1], [b[i], B, 'var(--b)', 1]].forEach(([v, ar, lit, dx]) => {
    const x = g.L + g.bw * (i + 0.5) + dx, y0 = g.y(0), y1 = g.y(Math.max(0, v)), r = Math.min(4, (y0 - y1) / 2, w / 2);
    if (y0 - y1 > 0.3) s += '<path fill="' + lit + '" d="M' + x + ' ' + y0 + 'V' + (y1 + r) + 'Q' + x + ' ' + y1 + ' ' + (x + r) + ' ' + y1 + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y1 + ' ' + (x + w) + ' ' + (y1 + r) + 'V' + y0 + 'Z"/>';
    s += '<rect class="fl" fill="transparent" x="' + x + '" y="10" width="' + w + '" height="' + (y0 - 10) + '" data-tip="' + esc(m + ' ' + ar + '\n' + fmt(v)) + '"/>';
  }));
  return svg(g, s, nafn);
}
function linur(nafn, a, b, A, B, fmt, fjoldiB, yfirtaka) {
  const g = ramma(Math.max(1, ...a, ...b.slice(0, fjoldiB)), MAN, fmt, yfirtaka), x = (i) => g.L + g.bw * (i + 0.5);
  let s = '';
  [[a, 'var(--a)', 12, A], [b, 'var(--b)', fjoldiB, B]].forEach(([v, lit, n, ar]) => {
    const p = v.slice(0, n);
    s += '<polyline fill="none" stroke="' + lit + '" stroke-width="2" points="' + p.map((q, i) => x(i) + ',' + g.y(q)).join(' ') + '"/>';
    p.forEach((q, i) => { s += '<circle cx="' + x(i) + '" cy="' + g.y(q) + '" r="3.5" fill="' + lit + '" stroke="#fff" stroke-width="1.5"/><circle class="fl" cx="' + x(i) + '" cy="' + g.y(q) + '" r="10" fill="transparent" data-tip="' + esc('Uppsafnað ' + MAN[i] + ' ' + ar + '\n' + fmt(q)) + '"/>'; });
  });
  return svg(g, s, nafn);
}
const uppsafn = (a) => a.reduce((o, v) => (o.push((o.at(-1) || 0) + v), o), []);
function strik(radir, A, B, fmt) {
  const max = Math.max(1, ...radir.flatMap((r) => [r.a, r.b]));
  return radir.map((r) => '<div class="strik"><div class="haus"><b>' + esc(r.n) + '</b><span>' + breyt(r.a, r.b) + '</span></div>' +
    [[r.a, A, 'var(--a)'], [r.b, B, 'var(--b)']].map(([v, ar, lit]) => '<div class="rond"><span style="width:' + Math.max(0, (v / max) * 68) + '%;background:' + lit + '"></span>' + ar + ' · ' + fmt(v) + '</div>').join('') + '</div>').join('');
}
function tafla(hausar, radir) {
  return '<div class="skrun"><table><thead><tr>' + hausar.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
    radir.map((r) => '<tr' + (r[0] === 'Samtals' ? ' class="alls"' : '') + '>' + r.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}
const nanar = (titill, innihald) => '<details class="kort"><summary>' + titill + '</summary>' + innihald + '</details>';

// ── gögn ──
async function saekja(slod) {
  const r = await fetch(slod, { cache: 'no-store', credentials: 'same-origin' });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(r.status === 401 || r.status === 403 ? 'Innskráning stjórnanda vantar — skráðu þig inn á Brunahólfi' : (j && (j.error || j.villa)) || 'Svar ' + r.status);
  return j;
}
const manadar = (obj, ar) => MAN.map((_, i) => Number((obj || {})[ar + '-' + String(i + 1).padStart(2, '0')]) || 0);
const leggja = (listar) => MAN.map((_, i) => sum(listar.map((l) => l[i])));
function slTekjur(d, ar) {
  const lidir = LIDIR.map(([n, ids]) => ({ n, man: leggja(d.flokkar.filter((f) => ids.includes(f.id)).map((f) => manadar(f.man, ar))) }));
  const stk = (ids) => { const v = d.flokkar.filter((f) => ids.includes(f.id)).map((f) => f.stk_ar && f.stk_ar[ar]); return v.some((x) => x != null) ? Math.round(sum(v.map((x) => x || 0))) : null; };
  // óflokkaður mánuður má aldrei hverfa: allir flokkar gagnanna eru lagðir saman, ekki aðeins liðirnir hér að ofan
  return { man: leggja(d.flokkar.map((f) => manadar(f.man, ar))), lidir, stkYf: stk(['01']), stkNy: stk(['03', '04']), utan: (d.i_vinnslu || 0) + (d.fyrir_yfirtoku || 0) };
}
function bhTekjur(d, ar) {
  const t = d.samtals;
  const verk = d.verkstadir.map((v) => ({ n: v.verk, unnid: manadar(v.unnid, ar), tima: manadar(v.hlutir.tima, ar), got: manadar(v.hlutir.got, ar) }));
  return { man: manadar(t.reikningsfaert, ar), unnid: manadar(t.unnid, ar), greitt: manadar(t.greitt, ar), klst: sum(manadar(d.klst, ar)), got: sum(manadar(d.got, ar)),
    tima: sum(verk.map((v) => sum(v.tima))), gotkr: sum(verk.map((v) => sum(v.got))), verk };
}

// ── kaflar ──
const bid = (id, texti) => { $(id).innerHTML = '<div class="kort"><p>' + texti + '</p></div>'; };
function teikna() {
  const B = +$('#ar').value, A = B - 1, k = K(), f = (v) => mkr(v), s = G.sl, h = G.bh, t = G.talning;
  const idagAr = B === nu.getFullYear(), man = idagAr ? nu.getMonth() + 1 : 12;
  $('#titill').textContent = 'Tekjur ' + A + ' og ' + B;
  const sl = s && { a: s[0].man.map((v) => v * k), b: s[1].man.map((v) => v * k) };
  const bh = h && { a: h[0].man.map((v) => v * k), b: h[1].man.map((v) => v * k) };
  const flis = (n, a, b) => '<div class="kort flis"><h3>' + n + '</h3><b>' + f(b) + ' kr.</b><div class="fyrra">' + A + ': ' + f(a) + ' kr. · ' + breyt(a, b) + ' · ' + (b >= a ? '+' : '') + f(b - a) + '</div></div>';
  if (sl && bh) {
    const a = leggja([sl.a, bh.a]), b = leggja([sl.b, bh.b]);
    $('#heild').innerHTML = '<div class="flisar">' + flis('Bæði félög', sum(a), sum(b)) + flis('Slökkvitæki', sum(sl.a), sum(sl.b)) + flis('Brunahólf (reikningsfært)', sum(bh.a), sum(bh.b)) + '</div>';
    const hl = (v) => [sum(v.slice(0, 3)), sum(v.slice(3))];
    const kassi = (n, x, y) => '<div class="kort"><h3>' + n + '</h3>' + skyr(A, B) + sulur(n + ' fyrir og eftir 1. apríl', ['jan–mar', 'apr–des'], hl(x), hl(y), A, B, f, false) +
      tafla(['Tímabil', A, B, 'Breyting'], [['jan–mar', f(hl(x)[0]), f(hl(y)[0]), breyt(hl(x)[0], hl(y)[0])], ['apr–des', f(hl(x)[1]), f(hl(y)[1]), breyt(hl(x)[1], hl(y)[1])], ['Samtals', f(sum(x)), f(sum(y)), breyt(sum(x), sum(y))]]) + '</div>';
    $('#yfirtaka').innerHTML = '<h2>Fyrir og eftir 1. apríl</h2><p>Sömu mánuðir bornir saman milli ára. Slökkvitæki tókum við 1. apríl 2026; hjá Brunahólfi er þetta aðeins tímaskipting.</p><div class="tveir">' +
      kassi('Slökkvitæki', sl.a, sl.b) + kassi('Brunahólf', bh.a, bh.b) + kassi('Bæði félög', a, b) + '</div>';
  }
  const mk = (n, x, sl1) => '<div class="kort"><h3>' + n + ' eftir mánuðum</h3>' + skyr(A, B) + sulur(n + ' eftir mánuðum', MAN, x.a, x.b, A, B, f, sl1) +
    '<h3>Uppsafnað frá áramótum</h3>' + linur(n + ' uppsafnað', uppsafn(x.a), uppsafn(x.b), A, B, f, man, sl1) + '</div>';
  if (sl || bh) {
    const radir = MAN.map((m, i) => [m].concat(sl ? [f(sl.a[i]), f(sl.b[i])] : ['—', '—'], bh ? [f(bh.a[i]), f(bh.b[i])] : ['—', '—']));
    radir.push(['Samtals'].concat(sl ? [f(sum(sl.a)), f(sum(sl.b))] : ['—', '—'], bh ? [f(sum(bh.a)), f(sum(bh.b))] : ['—', '—']));
    $('#manudir').innerHTML = '<h2>Mánuðir</h2><div class="tveir">' + (sl ? mk('Slökkvitæki', sl, true) : '') + (bh ? mk('Brunahólf', bh, false) : '') + '</div>' +
      nanar('Tafla: allir mánuðir', tafla(['Mánuður', 'Slökkv. ' + A, 'Slökkv. ' + B, 'Brunah. ' + A, 'Brunah. ' + B], radir));
  }
  if (t) {
    const r = t.radir, val = (ar, g, lykill) => MAN.map((_, i) => sum(r.filter((x) => x.ar === ar && x.manudur === i + 1 && (g === 'bud' ? x.gerd.startsWith('bud') : x.gerd === g)).map((x) => Number(x[lykill]))));
    const kort = GERDIR.map(([g, n]) => '<div class="kort"><h3>' + n + ' — fjöldi reikninga</h3>' + skyr(A, B) + sulur(n, MAN, val(A, g, 'fjoldi'), val(B, g, 'fjoldi'), A, B, (v) => nf(v), true) + '</div>').join('');
    const rad = [];
    for (const [g, n] of GERDIR) {
      for (const [lykill, ein] of [['fjoldi', 'fjöldi'], ['kr', 'upphæð']]) {
        const x = val(A, g, lykill).map((v) => (lykill === 'kr' ? (v * k) / 1.24 : v)), y = val(B, g, lykill).map((v) => (lykill === 'kr' ? (v * k) / 1.24 : v));
        const fm = lykill === 'kr' ? f : (v) => nf(v);
        rad.push([n + ' · ' + ein, fm(sum(x.slice(0, 3))), fm(sum(y.slice(0, 3))), fm(sum(x.slice(3))), fm(sum(y.slice(3))), fm(sum(x)), fm(sum(y)), breyt(sum(x), sum(y))]);
      }
    }
    const stk = s ? [['Yfirfarin tæki', s[0].stkYf, s[1].stkYf], ['Ný slökkvitæki seld', s[0].stkNy, s[1].stkNy]] : [];
    $('#talning').innerHTML = '<h2>Úttektir, brunakerfi og búðarsölur</h2>' +
      (stk.length ? '<div class="flisar">' + stk.map(([n, a, b]) => '<div class="kort flis"><h3>' + n + '</h3><b>' + (b == null ? '—' : nf(b)) + '</b><div class="fyrra">' + A + ': ' + (a == null ? '—' : nf(a)) + (a != null && b != null ? ' · ' + breyt(a, b) : '') + '</div></div>').join('') + '</div>' : '') +
      '<div class="tveir">' + kort + '</div><div class="kort">' + tafla(['Liður', 'jan–mar ' + A, 'jan–mar ' + B, 'apr–des ' + A, 'apr–des ' + B, 'allt ' + A, 'allt ' + B, 'Breyting'], rad) + '</div>';
  }
  if (s) {
    const radir = LIDIR.map(([n], i) => ({ n, x: s[0].lidir[i].man.map((v) => v * k), y: s[1].lidir[i].man.map((v) => v * k) }));
    const tr = radir.map((r) => ({ n: r.n, a: sum(r.x), b: sum(r.y) })).sort((p, q) => q.b - p.b);
    $('#lidir').innerHTML = '<h2>Slökkvitæki eftir tekjuliðum</h2><div class="kort">' + skyr(A, B) + strik(tr, A, B, (v) => f(v) + ' kr.') + '</div><div class="kort">' +
      tafla(['Tekjuliður', 'jan–mar ' + A, 'jan–mar ' + B, 'apr–des ' + A, 'apr–des ' + B, 'allt ' + A, 'allt ' + B, 'Breyting'],
        radir.map((r) => [r.n, f(sum(r.x.slice(0, 3))), f(sum(r.y.slice(0, 3))), f(sum(r.x.slice(3))), f(sum(r.y.slice(3))), f(sum(r.x)), f(sum(r.y)), breyt(sum(r.x), sum(r.y))])
          .concat([['Samtals', f(sum(sl.a.slice(0, 3))), f(sum(sl.b.slice(0, 3))), f(sum(sl.a.slice(3))), f(sum(sl.b.slice(3))), f(sum(sl.a)), f(sum(sl.b)), breyt(sum(sl.a), sum(sl.b))]])) + '</div>' +
      radir.map((r) => nanar(esc(r.n) + ' eftir mánuðum', skyr(A, B) + sulur(r.n, MAN, r.x, r.y, A, B, f, true))).join('');
  }
  if (h) {
    const nofn = new Map();
    [0, 1].forEach((i) => h[i].verk.forEach((v) => { const e = nofn.get(v.n) || { n: v.n, a: 0, b: 0 }; e[i ? 'b' : 'a'] += sum(v.unnid) * k; nofn.set(v.n, e); }));
    const allir = [...nofn.values()].filter((v) => v.a || v.b).sort((p, q) => Math.max(q.a, q.b) - Math.max(p.a, p.b));
    const topp = allir.slice(0, 9), rest = allir.slice(9);
    if (rest.length) topp.push({ n: 'Aðrir verkstaðir (' + rest.length + ')', a: sum(rest.map((v) => v.a)), b: sum(rest.map((v) => v.b)) });
    const tl = (n, a, b, fm) => [n, fm(a), fm(b), breyt(a, b)];
    $('#bh').innerHTML = '<h2>Brunahólf: unnið, reikningsfært og greitt</h2><div class="kort">' + tafla(['Liður', A, B, 'Breyting'], [
      tl('Unnið (virði vinnu)', sum(h[0].unnid) * k, sum(h[1].unnid) * k, f), tl('Reikningsfært', sum(h[0].man) * k, sum(h[1].man) * k, f), tl('Greitt', sum(h[0].greitt) * k, sum(h[1].greitt) * k, f),
      tl('Tímavinna (virði)', h[0].tima * k, h[1].tima * k, f), tl('Göt (virði)', h[0].gotkr * k, h[1].gotkr * k, f),
      tl('Tímar', h[0].klst, h[1].klst, (v) => nf(v)), tl('Skráð göt', h[0].got, h[1].got, (v) => nf(v))]) + '</div>' +
      '<div class="tveir"><div class="kort"><h3>Unnið eftir mánuðum</h3>' + skyr(A, B) + sulur('Unnið eftir mánuðum', MAN, h[0].unnid.map((v) => v * k), h[1].unnid.map((v) => v * k), A, B, f, false) + '</div>' +
      '<div class="kort"><h3>Unnið eftir verkstöðum</h3>' + skyr(A, B) + strik(topp, A, B, (v) => f(v) + ' kr.') + '</div></div>';
  }
  $('#skyringar').innerHTML = '<h2>Hvernig á að lesa</h2><div class="kort">' +
    '<p>Upphæðir eru ' + (vsk ? 'með' : 'án') + ' VSK. „m“ = milljónir króna, „þ“ = þúsund.' + (idagAr ? ' ' + B + ' nær til dagsins í dag, ' + A + ' er heilt ár.' : '') + '</p>' +
    '<p>Brotalínan í gröfum Slökkvitækja sýnir 1. apríl, þegar við tókum við; reikningar eru skráðir í appið frá 4. maí 2026. Fyrir þann tíma koma tölur Slökkvitækis úr Stólpa.</p>' +
    '<p>Úttektir í appinu teljast í skoðunarmánuðinum í tekjuliðum, en í fjöldatalningunni á söludegi. Úttekt = reikningur með akstri eða skýrslugerð.</p>' +
    '<p>Brunahólf skráði ekki göt fyrr en í september 2025, svo vöxtur í götum og unnu virði er ofmetinn.</p>' +
    (s && s[1].utan ? '<p>Utan mánaða hjá Slökkvitækjum (á verkstæði eða skoðun fyrir yfirtöku): ' + kr(s[1].utan * k) + '</p>' : '') + '</div>';
}

async function hladaAllt() {
  const nr = ++hlada, B = +$('#ar').value, A = B - 1, villur = [];
  G = {};
  for (const id of ['#heild', '#yfirtaka', '#manudir', '#lidir', '#bh', '#skyringar']) $(id).innerHTML = '';
  bid('#heild', 'Sæki tölur… Brunahólf ' + A + ' getur tekið um 10 sekúndur.'); bid('#talning', 'Sæki fjölda…');
  $('#stada').textContent = 'Sæki tölur…'; $('#uppfaera').disabled = true;
  const hluti = async (nafn, fall) => {
    try { const v = await fall(); if (nr === hlada) { G[nafn] = v; teikna(); } }
    catch (e) { if (nr !== hlada) return; villur.push({ sl: 'Slökkvitæki', bh: 'Brunahólf', talning: 'Fjöldatalningin' }[nafn] + ': ' + e.message); if (nafn === 'talning') $('#talning').innerHTML = ''; }
  };
  await Promise.all([
    hluti('sl', async () => (await Promise.all([A, B].map((ar) => saekja('/api/tekjulidir?ar=' + ar)))).map((d, i) => slTekjur(d, [A, B][i]))),
    hluti('bh', async () => (await Promise.all([A, B].map((ar) => saekja('/api/tekjulidir-bh?ar=' + ar)))).map((d, i) => bhTekjur(d, [A, B][i]))),
    hluti('talning', () => saekja('/api/tekju-talning?ar=' + B)),
  ]);
  if (nr !== hlada) return;
  $('#uppfaera').disabled = false;
  if (!G.sl || !G.bh) $('#heild').innerHTML = '';
  $('#stada').innerHTML = villur.length ? '<span class="villa">Vantar hluta: ' + esc(villur.join(' · ')) + '. Ýttu á Uppfæra.</span>' : 'Sótt ' + new Date().toLocaleString('is-IS') + '. Ýttu á Uppfæra eftir að nýir reikningar eru komnir inn.';
}

// fyrstu þrjá mánuði ársins er enn verið að ljúka árinu á undan
const sjalfgefid = Math.max(2026, nu.getMonth() < 3 ? nu.getFullYear() - 1 : nu.getFullYear());
for (let y = Math.max(2026, nu.getFullYear()); y >= 2026; y--) $('#ar').add(new Option(y, y, y === sjalfgefid, y === sjalfgefid));
$('#ar').addEventListener('change', hladaAllt);
$('#uppfaera').addEventListener('click', hladaAllt);
$('#vsk').addEventListener('click', () => { vsk = !vsk; $('#vsk').textContent = vsk ? 'Með VSK' : 'Án VSK'; $('#vsk').setAttribute('aria-pressed', vsk); teikna(); });
const tip = $('#tip');
const syna = (e) => {
  const t = e.target.closest && e.target.closest('[data-tip]');
  if (!t) { tip.hidden = true; return; }
  tip.textContent = t.dataset.tip; tip.hidden = false;
  tip.style.left = Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8) + 'px';
  tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 10) + 'px';
};
document.addEventListener('pointermove', syna);
document.addEventListener('pointerdown', syna);
addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
hladaAllt();
