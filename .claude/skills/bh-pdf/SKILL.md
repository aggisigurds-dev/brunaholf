---
name: bh-pdf
description: >
  Útlit og smíði PDF-skjala Brunahólfs í vafranum (jsPDF + autoTable) — Efnislisti, Tímaskýrsla,
  Efnislisti · göt (Heklureitur), Efnislisti · NLSH. Sameiginlegi hausinn, Playfair-titillinn,
  spássíur, töflustílar, vistun á Supabase og hvernig á að sannreyna PDF. Notaðu þegar á að
  breyta eða búa til PDF í index.html, þegar Agnar sendir hönnun af skjali („láta PDF-ið líta
  svona út", „font í Verkstaður", „lógóið eins og í Efnislistanum"), eða þegar PDF lítur rangt út.
---

# PDF-skjöl Brunahólfs (jsPDF)

Hönnunin er Agnars „Report redesign with summary" (06.10.2026, d87db13). Gömlu teiknararnir eru í
`hub/sameiginlegt.js` (grep — aldrei lesa skrána í heild; fyrir 25.12.2026 voru þeir í `index.html`), nema forsíða PDF-pakkans úr Kröfu yfirliti: `netlify/functions/krofu-pakki.js`
(pdf-lib, 19.12.2026; leiðrétt 24.12.2026: hér stóð „öll" án undantekningar). Minni: `project-efnislisti-pdf-utlit`.

## Nýja skjalaútlitið („Skjalasnið", 30.12.2026) fer FYRST

Agnar bað um eitt útlit á öll skjöl: útlit Heildarsamningsins (dökkblár haus með merki og pillu, appelsínugul lína, yfirskrift og
titill, hvít kort með appelsínugulri brún, Poppins, dökkbláir töfluhausar). Sniðið býr í `hub/skjalasnid.js` (eitt fall,
`const S = skjalasnid()`), flutt úr Slökkvitæki-appinu (604) og stendur eitt hér. Hver smiður reynir nýja útlitið fyrst og
**gamli jsPDF-teiknarinn hér að neðan stendur óbreyttur sem varaleið** (snið vantar, neyðarrofinn `skjalasnid_gamalt` er á, eða
teikningin brást: skráð í Villuvakt sem `skjalasnid_pdf_brast: <skjal>`). Vistun og prentun stoppa aldrei á útlitinu.

| Skjal | Nýja síðan | Leið |
|---|---|---|
| Efnislisti · Efnislisti göt · Tímaskýrsla · samsett skjal · Efnislisti NLSH (liggjandi) | `snidEfnislistiSida`, `snidGatEfnislistiSida`, `snidTimabokSida`, `snidNlshSida` | `snidPdfVista` → `S.pdf` (mynd af síðu + ósýnilegt textalag) → sama `/api/pdf-store` |
| Tímaskýrsla til prentunar · Vinnuskjal · Verðskrá-uppgjör gataverka | `snidTimabokPrentSida`, `snidVinnuskjalSida`, `snidGataUppgjorSida` | `snidPrenta` → `S.prenta` (prentgluggi) |
| Innsend brunakerfisskoðun (flipinn Skoðanir) | `snidSkodunSida` | `snidPrenta(…, true)`: lokaður sprettigluggi → `window.print()` eins og áður |
| Rýmismæling (`maelingar.html`) | `prentSkjal` í síðunni | síðan sækir sniðið sjálf og kallar `S.prenta` |
| Staðfesting brunalokana (`eydublod.html`) | `snid()` á eyðublaðinu í `FORMS` | síðan sækir sniðið sjálf: `S.pdf` fyrir „Sækja PDF“ og „Vista í skjalasafn“ (sama kall á `/api/eydublod`), `S.prenta` fyrir „Prenta“ |
| Tilboð sameignar, bæði skjölin (`public/tilbod/index.html`, „Prenta“) | `snidTilbod` í síðunni | LESIÐ úr forskoðuninni (`#preview`) og kastar ef hún ber eitthvað óþekkt; síðan sækir sniðið sjálf og kallar `S.prenta`. Breytist `renderUppsetning` / `renderSamningur` (nýtt stak, nýr stíll) verður `snidTilbod` að þekkja það, annars prentast síðan eins og áður |

Reglur sem próf gæta (`test/skjalasnid-*.test.js`):

- **Efnið kemur úr sömu gögnum og sömu segðum og gamla skjalið.** Breytist gamli teiknarinn verður nýja síðan að fylgja; prófin bera
  hvern reit saman. Engin tala er reiknuð upp á nýtt.
- **Lesarar:** `netlify/functions/_efnislisti-lestur.js` og `efnislisti-amount.js` lesa textalag efnislista-PDF. Prófin keyra þá á
  textalagi nýja skjalsins. Breyttu ekki röð eða orðalagi dálka án þess að keyra þau.
- Sérstílar skjala Brunahólfs eru í `snidBhCss()` (forskeyti `.bh-`), ekki í sniðinu sjálfu. Frávik frá 604 eru merkt „FRÁVIK" í
  `hub/skjalasnid.js`.
- Enn í gamla útlitinu: Word-skjal tilboðsvélarinnar („Sækja .docx“ í `public/tilbod/index.html`), forsíða PDF-pakkans (`netlify/functions/krofu-pakki.js`) og
  ritill Staðfestingar brunalokana á skjánum (skjalið sem fer út er í nýja útlitinu).

## Hvar hvað býr

| Skjal | Smiður → teiknari | Snið |
|---|---|---|
| Tímaskýrsla | `buildAndSaveTimabokPdf` → `drawTimabokPage` | A4 standandi |
| Efnislisti (Tímaveru-verk) | `buildAndSaveEfnislistiPdf` → `drawEfnislistiPage` | A4 standandi |
| Efnislisti · göt (Heklureitur) | `buildAndSaveGatEfnislistiPdf` → `drawGatEfnislistiPage` | A4 standandi |
| Efnislisti · NLSH | `buildAndSaveNlshEfnislistiPdf` → `drawNlshEfnislistiPage` | A4 **liggjandi** |
| Samsett (Efnislisti + Tímaskýrsla) | `buildAndSaveCombinedPdf` | teiknararnir á sömu síðu-röð |

Teiknararnir teikna á NÚVERANDI síðu svo samsetta PDF-ið endurnýtir þá. Vistun:
`bhSavePdfToSupabase(doc, {fileName, worksite_name, work_month, doc_type, overwrite})`,
nafn úr `bhPdfName('<Tegund>', {ws, month})` (ekkert `/` í skráarnafni).

## Sameiginlegu hjálparföllin (nota þau — ekki teikna haus upp á nýtt)

- `bhPdfHaus(doc, logo, lina1, lina2)` — lógó (`bhLogoDataUrl()`) vinstra megin · „Brunahólf ehf"
  (times bold) + tvær gráar línur hægra megin · svört 1,4 pt lína á y=107.
- `bhPdfMerki(doc, 'VERKSTAÐUR', x, y, align)` — lítill grár hástafa-merkimiði með stafabili.
- `bhPdfTitill(doc, heiti, y, maxW)` — heiti verkstaðar í **Playfair Display Bold** 21 pt;
  skilar grunnlínu síðustu línu (löng heiti brotna).
- `BH_PDF_L = 54` spássíur · `BH_PDF_HEAD` / `BH_PDF_BODY` = autoTable-stílar (hástafa-haus
  6,5 pt með svartri undirlínu, línur 9 pt með ljósgrárri undirlínu, engar fyllingar).
- Dálkaheiti: LIÐUR · EIN.VERÐ ÁN VSK · MAGN · SAMTALS ÁN VSK. VERKKAUPI hægra megin við
  VERKSTAÐ. „Vegna"-línan undir heiti verkstaðar.

## Playfair í jsPDF

`doc.__playfair = await bhPdfPlayfair(doc)` í hverjum smið, ÁÐUR en teiknað er. Fallið sækir TTF
einu sinni af fonts.gstatic.com (CORS `*`, ~120 KB), `addFileToVFS` + `addFont('…','Playfair','bold')`;
bregðist það → Times. **woff2 virkar ekki í jsPDF** — TTF-slóðina færðu úr Google Fonts CSS með
gömlum User-Agent (curl). Íslenskir stafir: Helvetica jsPDF ræður við þá í WinAnsi; nýtt letur
verður að vera TTF með þeim stöfum.

## Gildrur sem kostuðu umferðir

- **Teiknararnir eru nær eins.** Edit með stuttu samhengi lenti í `drawGatEfnislistiPage` í stað
  `drawEfnislistiPage` („Vegna"-línan, 06.10). Láttu fallheitið fylgja `old_string` eða staðfestu
  með grep á eftir.
- **Mánaðarheiti í þröngum dálkum brotna í miðju orði** → stutt heiti (`manStutt`: „Sep 25",
  „Ágú 26").
- **Tímaskýrslan flæddi á síðu 3** → minna padding, neðri spássía 28; teldu síður eftir breytingu.
- **Nöfn starfsmanna** eru lágstafir í gögnunum („lukasz") → `nafn()` setur stóran upphafsstaf.
- Breið tafla (NLSH: 12 fyrri mánuðir + st./heil.) → liggjandi og valkvætt „aðeins heilar"
  (`o.baraHeilar`) frekar en minna letur.
- HTML-forskoðunin í ritlunum (`.gr-doc`, `#nle-doc`) er SÉR teikning — breyting á PDF breytir
  henni ekki, og öfugt. Þema appsins lekur inn í forskoðun: yfirskrifað með forskeyttum
  `!important`-reglum (`.gr-modal-bg.boss.nl-ef .nle-doc …`), sbr. minni `project-css-override-specificity`.

## Sannreyna

Skill `vidmotsprof` §3: grípa `/api/pdf-store` → `sink.cjs`, opna með pdf.js, skjáskot af hverri
síðu, `getTextContent().styles` sýnir hvort Playfair hlóðst. Skoðaðu myndirnar sjálfur og sendu
Agnari PDF-ið (SendUserFile) — ekki lýsingu af því.
