// Stærð PDF-skjalanna (30.12.2026): PDF-pakki Kröfu yfirlits rúmar 12 kröfur en Netlify-svar mest 4,3 MB af PDF. Síða úr flötum litum og texta
// er því geymd sem PNG með litaspjaldi (helmingur af JPEG, skarpari texti). Síða með ljósmynd fer áfram sem JPEG: þá skilar litaspjald null.
const test = require('node:test'), assert = require('node:assert'), zlib = require('node:zlib'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const KODI = fs.readFileSync(path.join(__dirname, '..', 'hub', 'skjalasnid.js'), 'utf8');
const hladaSnid = () => { const c = { window: {}, document: {}, console, setTimeout, Promise, CompressionStream, Blob, Response, Uint8Array, Uint8ClampedArray, Uint32Array, DataView }; vm.createContext(c); vm.runInContext(KODI, c); return { S: c.skjalasnid() }; };
const mynd = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f(x, y), i = (y * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } return { width: w, height: h, data: d }; };
function lesaPng(b) {
  b = Buffer.from(b); assert.deepStrictEqual([...b.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'PNG-haus');
  let i = 8, ih, pl; const id = [], heiti = [];
  while (i < b.length) { const n = b.readUInt32BE(i), t = b.toString('latin1', i + 4, i + 8), g = b.subarray(i + 8, i + 8 + n); assert.strictEqual(b.readUInt32BE(i + 8 + n), zlib.crc32(b.subarray(i + 4, i + 8 + n)), 'CRC ' + t); heiti.push(t); if (t === 'IHDR') ih = g; if (t === 'PLTE') pl = g; if (t === 'IDAT') id.push(g); i += 12 + n; }
  const w = ih.readUInt32BE(0), h = ih.readUInt32BE(4), r = zlib.inflateSync(Buffer.concat(id)); assert.deepStrictEqual([ih[8], ih[9]], [8, 3], '8 bita litaspjald'); assert.strictEqual(r.length, (w + 1) * h); assert.strictEqual(heiti[heiti.length - 1], 'IEND');
  return { w, h, litir: pl.length / 3, px: (x, y) => { assert.strictEqual(r[y * (w + 1)], 0); const k = r[y * (w + 1) + 1 + x] * 3; return [pl[k], pl[k + 1], pl[k + 2]]; } };
}
test('flatir litir: PNG með litaspjaldi, hver litur nákvæmur, líka sjaldgæfur rauður texti', async () => {
  const S = hladaSnid().S, HV = [255, 255, 255], BL = [11, 40, 81], AP = [255, 98, 0], RA = [196, 30, 30], f = (x, y) => y < 40 ? BL : y < 43 ? AP : (x > 100 && x < 108 && y > 60 && y < 66) ? RA : HV;
  const p = lesaPng(await S.pngLitir(mynd(300, 200, f)));
  assert.deepStrictEqual([p.w, p.h], [300, 200]); for (const [x, y] of [[5, 5], [5, 41], [104, 63], [200, 150]]) assert.deepStrictEqual(p.px(x, y), f(x, y));
});
test('stiglitur haus: enginn litur færist meira en 4 stig', async () => {
  const S = hladaSnid().S, f = (x, y) => y < 120 ? [Math.round(20 - y * .08), Math.round(58 - y * .15), Math.round(115 - y * .28)] : [233, 240, 250], p = lesaPng(await S.pngLitir(mynd(200, 300, f)));
  assert.ok(p.litir <= 128); for (let y = 0; y < 300; y += 7) { const a = p.px(50, y), b = f(50, y); a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= 4, y + ': ' + a + ' / ' + b)); }
});
test('ljósmynd: skilar null svo síðan fari sem JPEG', async () => {
  let s = 7; const r = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) >> 8 & 255; assert.strictEqual(await hladaSnid().S.pngLitir(mynd(300, 300, () => [r(), r(), r()])), null);
});
test('teiknarinn notar litaspjaldið og fellur á JPEG þegar það skilar engu', () => {
  const k = KODI;
  assert.match(k, /png = await pngLitir\(/); assert.match(k, /png \? doc\.addImage\(png, 'PNG'/); assert.match(k, /toDataURL\('image\/jpeg'/);
});
