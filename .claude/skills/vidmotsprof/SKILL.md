---
name: vidmotsprof
description: >
  Prófa breytingu í Brunahólfs-hubbnum Í GEGNUM VIÐMÓTIÐ án þess að skrifa í lifandi gögn —
  staðbundinn þjónn (5601) með GET-köllum vísað á lifandi API, Playwright-route sem grípur
  öll skrif, PDF-ið fangað á leiðinni í /api/pdf-store og opnað með pdf.js. Notaðu áður en þú
  segir „lagað" um glugga, takka, reikning, drög eða PDF í index.html, og eftir [deploy] til að
  staðfesta á lifandi síðu. Líka: óbirt breyting á grein prófuð í vafra án birtingar (kafli 5,
  `tools/local-proxy-serve.cjs`). Kveikjuorð: „prófa", „staðfesta", „virkar þetta", „sannreyna",
  „skjáskot af PDF", „opnast glugginn", „forskoðun", „prófa grein", „óbirt breyting".
---

# Viðmótspróf án skrifa (Brunahólf)

**Reglan:** UI er aðeins staðfest í gegnum viðmótið — beint API-kall sannar ekki að glugginn,
takkinn eða talan birtist (sjá minni `feedback-profa-i-gegnum-vidmotid`). Og próf má **aldrei**
skrifa í lifandi gögn: drög, `nlsh_manadarlok`, `krofur_yfirlit_meta`, PDF í Drive/Storage.

## 1 · Staðbundinn þjónn með lifandi gögnum

`.claude/launch.json` → `brunaholf-dev` (`npx serve -l 5601 .`). Ræstu með `preview_start`
eða keyrðu þjóninn í bakgrunni. Föllin (`/api/*`, `/.netlify/*`) eru EKKI til á 5601 —
route-reglan sækir GET af lifandi síðunni og grípur allt annað:

```js
async (page) => {
  const skrif = [];
  await page.context().unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
  await page.context().route('**/*', async (route) => {
    const req = route.request(); let url; try { url = new URL(req.url()); } catch { return route.continue(); }
    const m = req.method();
    // lifandi föll: skrif aldrei í gegn
    if (url.hostname === 'brunaholf.netlify.app' && m !== 'GET') { skrif.push('LIVE ' + m + ' ' + url.pathname); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    // Supabase beint úr vafranum: skrif gripin (rpc-lestur má fara í gegn ef nafnið er ekki skrif)
    if (/supabase\.co/.test(url.hostname) && !['GET', 'HEAD', 'OPTIONS'].includes(m)) {
      if (m === 'POST' && /\/rpc\//.test(url.pathname) && !/merge|save|set_|upsert|insert|update|delete|log|next_reikningur_num/i.test(url.pathname)) return route.continue();
      if (m === 'POST' && /\/storage\/v1\/object\/sign\//.test(url.pathname)) return route.continue();
      skrif.push(m + ' supabase ' + url.pathname); return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
    if (url.hostname !== 'localhost' || !/^\/(api|\.netlify)\//.test(url.pathname)) return route.continue();
    if (m !== 'GET') { skrif.push(m + ' ' + url.pathname); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    const r = await fetch('https://brunaholf.netlify.app' + url.pathname + url.search);
    return route.fulfill({ status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'application/json' }, body: Buffer.from(await r.arrayBuffer()) });
  });
  // … prófið …
  return { skrif };   // skilaðu ALLTAF skrif-listanum: hann sannar hvað HEFÐI verið vistað
}
```

Playwright MCP (`browser_run_code_unsafe`) keyrir þetta. Chrome-MCP-hópurinn hefur stundum
ekki hub-flipann — Playwright er þá leiðin.

### Innskráningarhliðið og engin laus tengi (02.11.2026)
- Hubbinn sendir óinnskráðan vafra á `adgangar.html` (viðmótshlið: `GET /api/hub-adgangar` → `{gate, authed}`).
  Ferskur prófunarvafri kemst ekki inn — **aldrei slá inn lykilorð**. Í staðbundnu eintaki svarar route-reglan
  `/api/hub-adgangar` með `{gate:false}`; á lifandi síðu skráir lotan sig inn SJÁLF sem uid 10 (`CLAUDE.md`, „Innskráning lotunnar“).
  (leiðrétt 24.12.2026: hér stóð „þarf vafra sem Agnar hefur skráð inn“)
- Séu öll dev-tengi upptekin (`preview_start`: „Maximum 5 dev servers") eða Playwright-MCP vafrinn í notkun
  annars spjalls: keyra Playwright úr `luna-bridge/node_modules` og þjóna skránum af diski á gervilén
  (`http://bh.test/` → `fs.readFileSync(REPO + pathname)`, `/api` GET → lifandi síða, önnur köll gripin).
  Sýnidæmi: scratchpad `hk_stadf_test.cjs` (02.11.2026). PDF-ið má þá skrifa beint á disk úr route-reglunni.

## 2 · Gildrur sem kostuðu umferðir

- **Sama slóð með nýju `#` endurhleður ekki.** Gamall gluggi (`.gr-modal-bg`) stendur þá og
  gleypir smelli. Farðu ALLTAF `page.goto('about:blank')` á undan `goto(...#flipi)`.
- **Bíddu á stöðu, ekki á texta sem var þegar þarna.** `waitForTimeout` + lesa KPI gaf úrelta
  tölu úr fyrri mánuði. Notaðu `waitForFunction` á skilyrði sem aðeins nýja ástandið uppfyllir,
  t.d. `document.getElementById('nle-man')?.value === '2026-09' && /3.827.435/.test(...)`.
- **Mánuður síðunnar ≠ mánuður gluggans.** Prófaðu glugga með síðuna á ÖÐRUM mánuði
  (`state.ui.gr_month = '2026-08'; render()`) — þannig fundust læsti NLSH-glugginn og 0 kr
  Heklureits-drögin.
- **Opna glugga beint:** `window.__grPendingOpen = '<verkstaður>'` (+ `__grPendingMonth`) og
  `render()`, eða smella á `[data-gr-gata="Landsspitalinn"]` / `[data-gr-gata="Heklu reitur"]`.
- **Höfuðlaus vafri sýnir en-US kommur** (3,827,435) — berðu saman tölustafi, ekki snið.
- Safnaðu `pageerror` í lista og skilaðu honum með niðurstöðunni.
- **Falinn vafraspjald frýs** (rAF stoppar) — sjá minni `feedback-maeling-falid-spjald`.

## 3 · PDF: fanga, opna, skoða

PDF-smiðirnir (`buildAndSave*Pdf`) POSTa `{fileName, contentBase64}` á `/api/pdf-store`.
Gríptu það á leiðinni og sendu á staðbundinn móttakara (`sink.cjs` í þessari möppu,
127.0.0.1:8765). **Keyrðu hann ÚR scratchpad** (`cd <scratchpad> && node …/sink.cjs`, í bakgrunni) — hann
skrifar í cwd (eða `SINK_DIR`), aldrei í skill-möppuna. „Port 8765 er þegar í notkun" = móttakari keyrir
nú þegar og skrifar í SÍNA möppu; GET `?name=<skrá>` les skrána til baka hvar sem hún lenti:

```js
if (url.pathname === '/api/pdf-store') {
  const b = JSON.parse(req.postData() || '{}');
  await fetch('http://127.0.0.1:8765/x?name=prof.pdf.b64', { method: 'POST', body: b.contentBase64 });
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, webViewLink: 'https://example.invalid/v', downloadUrl: 'https://example.invalid/d' }) });
}
```

`pdftoppm` er ekki á vélunum. Opnaðu PDF-ið með **pdf.js í vafranum** (síða með
`<div id="out">` og `pdfjsLib` af cdnjs 3.11.174), teiknaðu hverja síðu á canvas og taktu
skjáskot af canvas-inu; `getTextContent()` gefur textann og `styles[].fontFamily` sannar letrið
(t.d. að Playfair hafi hlaðist). Lestu skjáskotin sjálfur áður en þú sendir Agnari.

## 4 · Lifandi staðfesting eftir [deploy]

1. Bíddu eftir birtingu (live `/build.json` = HEAD).
2. Sama próf á `https://brunaholf.netlify.app/#…` með sömu route-reglu (skrif gripin).
3. Aðeins þegar Agnar bað um raunvistun (t.d. „settu stöðuna í september") má vistunin fara í
   gegn — þá route sem **fangar en heldur áfram** (`route.continue()`) svo PDF-ið náist líka.
4. Lestu svo til baka **í viðmótinu** (t.d. Kröfu yfirlit sýnir drögin + PDF-hlekkinn).

## Sjá líka
`screenshot-verify` (fjarlotur: TLS-relay), `deploy`, minni `feedback-profunarsmellur-eydir`
(aldrei smella á takka sem fannst með mynstri — ✕ var Eyða).

## Skrif sem síðan sendir sjálf (uppgjör lota 16.10.2026)
Playwright-opnun á slokkvitaeki-síðu sendir óbeðin skrif sem route-reglan verður að grípa: `brunaholf.netlify.app/api/villur`, `year_factcheck` POST (félag 391 við HVERJA síðuhleðslu), `/api/husmynd`, `app_problems` — og TurboPaint-próf skrifa í `turbopaint_boards` + fötuna `turbopaint` (nota prófstað 1404). Höfuðlaust próf með ferskum prófíl sýnir ALDREI bilanir sem stafa af fullu localStorage í Chrome Agnars (mæla í „Browser 1").

## 5 · Prófunarþjónn með lifandi API án skrifa — `tools/local-proxy-serve.cjs` (16.10.2026)

`node tools/local-proxy-serve.cjs 8788` í brunaholf: static skrár úr repóinu, `/api/*` og `/.netlify/*` GET/HEAD
áframsent á brunaholf.netlify.app, POST/PATCH/PUT/DELETE fá 405 — prófun getur aldrei skrifað. Launch-nafn
`brunaholf-proxy` í `C:\Users\Slokkvitaeki\.claude\launch.json` (preview_start les ÞÁ skrá, ekki brunaholf/.claude).
Það sem sást: hub_state-save og aðrar vistanir svara 405 í console (eðlilegt); ERR_CONNECTION_REFUSED í console eftir
endurræsingu þjónsins er gamalt; tvær lotur deila ekki port 8788 — ef hann er upptekinn er það hin lotan, navigate bara.
Netlify-föll sem breytast í lotunni (verkkaupar.js) keyra EKKI staðbundið — framleiðslu-útgáfan svarar þar til deploy.
Eftir [deploy]: `build.json` getur komið úr CDN-skyndiminni; mæla með `?t=<tímastimpill>` og Cache-Control: no-cache.

### Óbirt breyting á grein prófuð í vafra án birtingar (mælt 30.12.2026, Verkefnalisti d42e33e6)

1. Netlify byggir ekki stakar greinar (`<grein>--brunaholf.netlify.app` svarar 404). Ræstu `node tools/local-proxy-serve.cjs 8788` Í VINNUTRÉ
   greinarinnar og opnaðu `http://localhost:8788/#flipi`. Þjónninn ber fram möppuna sem skriftan býr í (ekki cwd), beint af diski og án
   skyndiminnis, líka óvistaðar skrár; `/api/*` GET svarar lifandi síðan, POST/PATCH/PUT/DELETE fá 405.
2. Innskráning: formið er POST (405). Kakan er send áfram (curl: `/api/odin` 401 án köku, 200 með), svo settu köku lotunnar (uid 10) á localhost
   með `document.cookie`, eða svaraðu `/api/hub-adgangar` með `{gate:false}` í route-reglu (kafli 1). Kökuleiðin er aðeins mæld með curl.
3. Stöðvaðu þjóninn eftir PID: `netstat -ano | grep :8788`, svo `taskkill //PID <pid> //F` (`kill $!` á `cd … && node … &` drap skelina, ekki þjóninn).

Leiðin nær EKKI yfir: (a) **Netlify-föll sem breytast í sömu breytingu**: `/api` er birta útgáfan; prófaðu fallið með `node --test` gegn `handler`.
(b) **Vistun enda á milli**: skrif um `/api` fá 405, og síður sem skrifa BEINT í Supabase úr vafranum (`vidskiptavinir.html`, `verkkaupar.html`)
fara framhjá þjóninum í lifandi gögn: þar þarf route-regluna úr kafla 1. (c) **`netlify.toml` og byggingarskrefið**: `/rekstur` gefur hubbinn,
lokaðar slóðir (`/tools/…`) opnast, `/build.json` vantar og `check-inline-js`/`--merkja` keyra ekki (keyrðu `node tools/check-inline-js.cjs` sjálf).


## 6 · Innskráningarvarin föll og lifandi staðfesting (16.11.2026)

- **„Virkar fyrir innskráðan" sannar lotan sjálf á lifandi síðu** með eigin aðgangi (uid 10, `CLAUDE.md` „Innskráning lotunnar“) — þú slærð ALDREI inn lykilorð
  og biður Agnar aldrei að staðfesta fyrir þig. (leiðrétt 24.12.2026: hér stóð að það væri ekki hægt og að biðja ætti Agnar)
  Hin tvö þrepin standa: (1) `curl` sannar að lokað fall svarar **401 án köku** (`/api/verkkaupar?samningar=1`, `/api/odin`) og að opinn lestur skilar ekki
  viðkvæmum reitum (`postur_lokad:true`); (2) `node --test test/<fall>-laest.test.js` líkir eftir innskráningu með undirritaðri köku (sjá `test/odin.test.js`,
  `test/verkkaupar-laest.test.js` — ENGIN leyndarmál lesin) og keyrir án `HUB_STAFF_PASSWORD`, svo prófið treysti aldrei á lykilorðið.
- Viðmótspróf á lifandi síðu án innskráningar sýnir því „Næ ekki í samningsviðræðurnar: Innskráning vantar" og pósta án meginmáls — það er RÉTT
  hegðun, ekki villa. Til að prófa fulla virkni notarðu staðbundna síðu (`tools/local-proxy-serve.cjs`) með route-gervigögnum (sjá scratchpad `vk_prof.cjs`).
- **Playwright úr `luna-bridge/node_modules`** (`require('C:/Users/Slokkvitaeki/luna-bridge/node_modules/playwright')`) þegar Playwright-MCP vafrinn er í
  notkun annars spjalls. `ctx.unrouteAll({behavior:'ignoreErrors'})` á undan `browser.close()` svo lota endi ekki á `TargetClosedError`.
- Raðir/leit: veldu röðun með `page.selectOption('#vk-rod', …)` — hún skrifar `hub_state` (vidmot `vk_rod`) á lifandi síðu; route-reglan grípur það
  (`LIVE POST /api/app-state` í skrif-listanum er því EÐLILEGT, ekki leki). Leitarreitur Viðskiptavina er `#vk-search`, ekki `#vk-q`.
- Skrifaðu próf á **hverja síu sem `.filter()`-ar lista** með leit virka: leit utan síunnar fann ekkert (lifandi próf 16.11.2026 sýndi það, staðbundið próf ekki,
  því það byrjaði á röðuninni „Nafn").
