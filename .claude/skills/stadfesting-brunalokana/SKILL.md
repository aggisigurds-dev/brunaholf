---
name: stadfesting-brunalokana
description: >
  Býr til „Staðfesting brunalokana" (áður „Yfirlýsing vegna brunalokana"; staðfesting Brunahólfs ehf. til verkkaupa um að
  brunahólfun, eldvarnarhurðir og brunalokanir standist kröfur HMS) í Eyðublöð-flipanum
  (eydublod.html): hvaða reitir eru fylltir, hvað er sjálfvirkt, hvað má aldrei skálda, hvernig
  PDF og útgáfur vistast. Notaðu þegar Agnar segir „staðfesting brunalokana", „yfirlýsing vegna
  brunalokana", „staðfesting til verkkaupa", „búa til yfirlýsingu fyrir <stað>", „Keldur/Kringlan staðfesting",
  „yfirlýsing fyrir byggingar 3-5-7", „ný staðfesting fyrir <verk>", „Heklureitur staðfesting", „Laugavegur 170", eða biður um að breyta, endurútgefa eða laga þetta skjal.
---

# Staðfesting brunalokana

Skjal sem **Brunahólf ehf.** sendir verkkaupa að verki loknu. Það er stafrétt eftirmynd af
Word-frumritinu `Staðfesting_Keldur31072026.docx`, smíðað sem eyðublað í **Eyðublöð** (📝).
Allt er þegar til — þessi skill er **verklagið**, ekki ný smíði. Dýpri saga: agent `skjol`,
kaflinn „Eyðublöð — skjalasmiðja með útgáfusögu".

| Hvað | Hvar |
|---|---|
| Síðan | `eydublod.html` (`/eydublod.html?form=yfirlysing-brunalokana`), innfelld í flipann `eydublod` |
| Skilgreining | `FORMS[0]` (`id:'yfirlysing-brunalokana'`) — `defaults`, `autos`, `doc()`, `pdf()` |
| Endapunktur | `netlify/functions/eydublod.js` (`/api/eydublod`) |
| Geymsla | tafla `eydublod_skjol` + public fata `eydublod` |
| Myndir | `img/yfirlysing-logo.jpg` (merkið), `img/undirskrift-annthor.png` |
| PDF | `js/jspdf.umd.min.js` + `fonts/carlito-*.ttf` (vistað í repo, ekki CDN) |

## Vinnuaðferð — ný staðfesting fyrir verk (Agnar 03.11.2026)

Þegar beðið er um staðfestingu fyrir verk (t.d. Heklureit) — í þessari röð, og **ekkert er vistað, sent eða svarað án Agnars**:

1. **Athuga póstinn (beiðnina).** Pósturinn úr brunaholf@brunaholf.is (Thunderbird → luna-bridge) er í Supabase `email_digest`.
   Leita að verkinu/heimilisfanginu og orðunum staðfest/yfirlýs/brunaþét/úttekt, t.d.
   `select received_at, sender_name, subject, body_preview from email_digest where account ilike 'brunaholf@brunaholf.is' and
   (subject ilike '%staðfest%' or body_preview ilike '%heklu%') order by received_at desc` (`execute_sql`, project `osfdzskyvisifcwyjkuk`).
   Lesa: **hvaða hús/heimilisfang og hvaða hluta** er beðið um — heimilisfangið í skjalinu fylgir beiðninni, ekki verkefnaheitinu
   (Heklureitur = Laugavegur 168 **og 170**). Athuga líka hvort fleiri slíkar beiðnir bíða (síðustu ~70 dagar) og fyrri samskipti í
   sama pósti (t.d. „sambærilegt skjal og fyrir 168"). Svara kúnnanum gerir Agnar, aldrei Claude.
2. **Skoða Ajour (hvað var raunverulega gert).** Sjá kaflann „Ajour-gögn" hér að neðan: verkefnið, fjöldi skráninga, tímabil, teikningar/hæðir
   (`blueprintName`: K-1, K-0, 1.hæð …) og flokkar. Ajour sýnir ekki stigahús og skiptir ekki milli húsa á sama verkefni — svæðið sem
   staðfestingin nefnir ákveður Agnar út frá pósti + Ajour. Ekki skálda svæði.
3. **Byggja upp eins og fyrri yfirlýsingar úr sama verki.** Finna þær í Drive (Brunahólf → <verk>) og í Skjalasafninu
   (`/api/eydublod?form_id=yfirlysing-brunalokana&all=1`, sía á `stadur`), bera saman uppsetninguna og nota sama snið: sömu línur í
   „Hvað var gert", sama orðalag á svæðislínunni, sömu fyrirsagnir. Heklureitur: einföld gerð án „Um ræðir"/niðurstöðu — sjá
   „Heklureitur" neðar. Svæðið í svæðislínunni er **feitletrað** (`**kjallara K0 og K-1.**` í reitnum; sjá „Feitletrun").
4. **Drög → Agnar yfirfer → vista.** Smíða drögin í eyðublaðinu (staðbundinn þjónn, `passaEinaSidu()`, `buildPdf()`), skoða PDF-ið í vafra,
   senda Agnari skjalið (`SendUserFile`) og vista í Skjalasafnið þegar hann hefur samþykkt orðalagið. Skrá í skillið það sem er lært.

**Flokkun (Agnar 03.11.2026):** Heklureits-/Laugavegs-staðfestingar (168, 170) flokkast sem **almenn brunaþéttinga-yfirlýsing** — einföld gerð: „Farið var
yfir brunahólfun og lagt mat á verkefnið." · „Brunaþéttingar voru gerðar þar sem þörf var á, byggt á sjónrænu mati." · „Öll brunahólf voru brunaþétt í
**<svæði>**." Aðrar gerðir: með eldvarnarhurðum (Keldur), heildaryfirferð húsnæðis (Skerpluholt, Lyngbarð), stutt yfirlýsing skv. 38. gr. a (Hnjúkamói).
Flokka beiðnina FYRST — textagerðirnar eru í `docs/STADFESTING-TEXTAGERDIR.md`. Laugavegur 170 (kjallara K0 og K-1, 03.11.2026) er vistuð sem v1
(`skjal_id` d4f1ed8b-ec53-497f-9fc4-7d35640950a0).

**Pósthólfsleit að beiðnum (03.11.2026, 120 dagar, `email_digest`):** staðfestingar/yfirlýsingar sem sjást — Hildur/Heklureitur (Laugavegur 170, 02.11, ósvarað á þræði),
Reising (Stálhella 18 MHL03, 16.10, ósvarað á þræði, engin staðfesting til á Drive), Safír (Grensásvegur 6 stigahús 5, 05.08 — Orkureitur-staðfesting gerð sama dag),
Hagtak (Grandatröð 1C/1D, 14.10 — Hvaleyrarbraut 39 gerð 15.10; „lokaúttekt": staðfesting á viðurkenndum aðila + starfsleyfi, svarað 16.10),
Brafa (Höfðabakki 9, 29.07, tómt forskot), Gullslétta lokaúttekt (Ari Wendel, 23.07). „Svarað" mælist aðeins sem svar frá @brunaholf.is með sama efnislínu —
símtöl og aðrir þræðir sjást ekki (ómælt).

**Feitletrun (03.11.2026):** í reitum skjalsins er `**texti**` feitletraður á skjá og í PDF (`richPara` í `pdfTools`); Ctrl+B í ritlinum
fer aftur í `**…**`. „Hvað var gert" fær nú bil milli málsgreina (`gap:5`, `.doc p.hv`) eins og Word-frumritin. Útgáfumerki `2026-11-03.1`.

## Reglur sem mega aldrei brotna

1. **Claude sendir aldrei skjalið og skrifar aldrei undir fyrir neinn.** Yfirlýsingin segir „Brunahólf
   ehf. lýsir yfir…" með undirskrift Annþórs Kristjáns Karlssonar (ábyrgðarmaður, leyfisnúmer
   202209-0174). Claude útbýr **drög og PDF** og afhendir Agnari — hann sendir.
2. **„Hvað var gert" má ekki skálda.** Þrjár sjálfgefnu línurnar (farið yfir brunahólfun, lagfæringar
   gerðar, eldvarnarhurðir yfirfarnar) eru staðlaður texti. Ef verkið var annað (t.d. aðeins göt
   þétt, engar hurðir) **spyrja Agnar eða strika línurnar út** — yfirlýsingin er skjal sem verkkaupi og
   yfirvöld lesa sem staðhæfingu. Sama gildir um niðurstöðusetninguna („…í samræmi við gildandi
   kröfur…"): hún á við **aðeins það sem Brunahólf náði til**.
3. **Útgáfur eru heilagar.** Vistun býr alltaf til NÝJA útgáfu (`skjal_id` helst, `utgafa` hækkar,
   hver útgáfa fær eigin storage-hlut). Eldri PDF er mögulega farinn til verkkaupa — **aldrei**
   skrifa yfir hann og aldrei `delete` útgáfu nema Agnar biðji um það.
4. **Prófa í gegnum viðmótið.** Staðfesta að skjalið sé rétt með því að opna eyðublaðið og skoða
   forskoðun/PDF — ekki með API-kalli (sjá minni *Prófa í gegnum viðmótið*).
5. **Dagsetningar:** birt `DD/MM/YYYY` (`fmtDate`), geymt `YYYY-MM-DD`. Skráarnafn má ekki innihalda `/`
   — `skra()` býr til `Stadfesting_<Staður>_<dd/mm/yyyy>`; ef nafnið á að fara á Drive eða disk, skipta
   `/` út (t.d. `-`) í því nafni.

## Skrefin

1. **Safna upplýsingum** (spyrja aðeins um það sem vantar):
   - **Staður / fyrirsögn** — t.d. „Rekstrarfélag Kringlunnar, Útisvæði – Kúmen 07-009-222". Gult svæði.
   - **Dagsetning** — sjálfgefið í dag.
   - **Byggingar** — t.d. „3-5-7" (aðeins ef verkið er númeraðar byggingar; annars tómt).
   - **Sveitarfélag** (eignarfall) fyrir „teikningar af vef …" — sjálfgefið Reykjavíkurborgar; listi í
     `SVEITARFELOG` (Kópavogsbæjar, Hafnarfjarðarbæjar, Garðabæjar, Mosfellsbæjar …).
   - **Frávik í texta** — hvað var raunverulega gert (regla 2).
2. **Opna eyðublaðið** í Browser-spjaldinu/Chrome á `brunaholf.netlify.app/eydublod.html?form=yfirlysing-brunalokana`
   (eða localhost). Hliðarstikan: *Verkið* (dagsetning, byggingar, sveitarfélag), *Útlit* (línubil),
   *Undirritun*. Allur annar texti er skrifaður **beint ofan í skjalið** (`contenteditable`).
3. **Fylla**: `stadur` (gula fyrirsögnin), dagsetning, byggingar, sveitarfélag. Tvær setningar skrifa sig
   sjálfar út frá byggingunum — **„Um ræðir…"** og **niðurstaðan** — og hætta því um leið og skrifað er
   ofan í þær. Vanti byggingarnúmer er efnið sótt í fyrirsögnina á eftir fyrsta kommunni.
4. **Útlit**: línubil sjálfgefið 1,5 (frumritið 1,15). „📄 Passa á eina síðu" finnur stærsta bilið sem
   heldur skjalinu á einni síðu. Gulu „breytileg svæði" eru aðeins á skjánum, prentast aldrei.
5. **Undirskrift**: undirskrift Annþórs úr frumritinu er sjálfgefin. Breyta aðeins ef Agnar segir að
   annar skrifi undir.
6. **Vista í skjalasafn** → vektor-PDF (A4, Carlito = Calibri-mál, leitanlegur texti) fer á
   `/api/eydublod` með reitagildunum (`gogn`). Nýtt skjal = útgáfa 1; opna vistað skjal og vista aftur =
   næsta útgáfa.
7. **Afhenda**: segja Agnari hvar PDF-inn er (`public_url`) og hvað var fyllt — hann sendir verkkaupa.

## Fastur texti (breytist ekki nema Agnar ákveði)

- Haus: **BRUNAHÓLF EHF.** · „Staðfesting brunalokana" (breytt úr „Yfirlýsing vegna Brunalokana" 20.10.2026; eldri vistuð skjöl bera gamla hausinn í `gogn`) · Leyfisnúmer 202209-0174 · Ábyrgðarmaður:
  Annþór Kristján Karlsson.
- Inngangur: „Brunahólf ehf. lýsir yfir að öll vinna og efni standist kröfur og reglugerðir samkvæmt
  leiðbeiningum Húsnæðis- og mannvirkjastofnunar (HMS)…".
- Kaflar: *Hvað var gert* · *Framkvæmd og gæðaviðmið* · *Lög og reglugerðir sem unnið er eftir*
  (75/2000, 160/2010, 1067/2011, 112/2012) · *Eftirlit og gæðaeftirlit*.
- Lokakveðja: „Með fyrirfram þökk…" · „Með kveðju," · „FH. Brunahólf ehf." · nafn · undirskrift.

Lagatilvísanir eða kröfur sem breytast (t.d. nýtt ákvæði í byggingarreglugerð) eru breyting á
`defaults` í `FORMS[0]` — **ekki** einstakt skjal. Spyrja Agnar áður.

## Ef þarf að breyta eyðublaðinu sjálfu

- Breytingar fara í `eydublod.html`. **Bumpa `UTGAFA`** við hverja breytingu —
  hún birtist í hausnum og er eina leiðin til að sjá strax hvort vafrinn situr á gömlu eintaki.
- `doc()` (skjár) og `pdf()` (PDF) verða að breytast **saman** — annars víkur PDF-ið frá forskoðun.
- **Nýja skjalaútlitið (30.12.2026):** „Sækja PDF“, „Vista í skjalasafn“ og „Prenta“ skila skjalinu í nýja útlitinu (`snid()` á eyðublaðinu í
  `FORMS`, teiknað með `hub/skjalasnid.js`): blár haus með merki, dagsetning í pillu, kaflarnir sem kort, teikningin á eigin síðu. Ritillinn á
  skjánum er enn í Word-útlitinu, og `pdf()` + prentun síðunnar eru varaleiðin (snið berst ekki, neyðarrofinn `skjalasnid_gamalt`, eða
  teikningin bilar). **`snid()` verður að breytast með `doc()` og `pdf()`**: `test/skjalasnid-stadfesting.test.js` ber hvern texta saman.
  Línubil og „Passa á eina síðu“ eiga aðeins við ritilinn og gamla PDF-ið; nýja útlitið raðar sér sjálft og er mynd af síðu með
  leitanlegu textalagi (um 280–350 KB á síðu), ekki vektor-PDF.
- Línubil á einum stað (`--lh` í CSS og `LH` í PDF lesa sama gildi) — ekki hardkóða.
- Kveðjublokkin er ein heild (`P.need`) svo undirskrift slitni ekki frá nafni yfir á næstu síðu.
- Skipti á leturskrám: staðfesta bold/italic með `TTFont(p)['name'].getDebugName(4)` — Google Fonts
  skilar þeim í röðinni *italic, bold-italic, regular, bold*.
- Myndirnar tvær eru sóttanlegar opinberlega (`publish = "."`) — sjá Eyðublöð-kaflann í agent `skjol`. (leiðrétt 24.12.2026: hér stóð „Open work“, sá kafli er ekki til)
- Útlit/hönnun PDF: skill `bh-pdf` á við um Efnislista/Tímaskýrslu í index.html; þetta skjal er
  sjálfstætt (Carlito, ekki Playfair) og **á að líkja eftir Word-frumritinu**.
- Birting: `[deploy]` í FYRIRSÖGN commit-skilaboðanna (15 krítur/deploy), annars birtist ekkert. (leiðrétt 24.12.2026: hér stóð „í commit-skilaboðum“)

## Ajour-gögn og myndayfirlit fyrir verkið (20.10.2026, Sunnukriki 3)

Staðfestingin sjálf er mestmegnis staðlaður texti. Það sem Ajour bætir við er **hvað var gert** (fjöldi
og tegund) og **myndayfirlit** sem fylgir oft með til verkkaupa.

1. **Finna verkið:** `GET /api/reporting/legacy/GetAllProjects` með kökunum úr `luna-bridge/ajour-state.json`
   (venjulegt Node-fetch, enginn vafri). Verkefnaheiti geta verið misrituð — „Sunnukriki 3 Morfellsbær".
   Talning og flokkar: `POST …/GetReportData` með `model[projectIds][]=<pid>` (sjá minni `project-ajour-api`).
2. **Sækja skráningar + ljósmyndir (aðeins lestur):**
   `AJOUR_EXPORT_DIR=<mappa> node luna-bridge/ajour-export-allt.js --project <heiti> --no-pdf`
   → `<mappa>/<verk>/skraningar.json` + `myndir/*.jpg` (841×1496, `scaled/print`). Sunnukriki 3: 9 skráningar,
   18 myndir (7 göt, 2 línuþéttingar, allt „Done" 19.10.2026).
3. **Ajour-skýrslan sjálf** (Print í AjourInspect & QA, flipinn *Detailed*): **8 Images per page**, **Show
   comments af**, *Show only checked* eða *Show all* eftir því hvað Agnar vill. Búin til með Claude in
   Chrome á `…/construction` (innskráður Chrome): Print → stilla → Print → tilkynning „Your report is ready" →
   `GET /api/reporting/download/<id>` (kökurnar duga). ⚠️ Ajour-skýrslan er ein síða á hverja **skráningu**
   (18–19 síður fyrir 9 skráningar) — „8 myndir á síðu" þéttir aðeins innan skráningar með margar myndir.
4. **Eigið yfirlit, 8 myndir á síðu án athugasemda:** `node ajour-myndayfirlit.cjs <exportMappa-verks> "<titill>" <út.pdf>`
   (skriptan er í þessari skill-möppu; jsPDF + Carlito úr brunaholf-repóinu). A4 langsnið, 4×2, aðeins
   `#nr` + flokkur undir hverri mynd, engin komment. Sunnukriki 3 = 3 síður. Staðfest sjónrænt í vafra.
5. **Staðfestingin sjálf** án vistunar: ræsa `brunaholf-proxy` (skrif hafnað), setja gildi í eyðublaðið
   (`values.stadur`, `values.sveitarfelag`, `autoOn.umraedir=false` + eigin setning þegar verkið er eitt
   heimilisfang, ekki númeraðar byggingar), `passaEinaSidu()`, `buildPdf()` og senda blobbið á
   staðbundinn móttakara. Vistun í lifandi skjalasafn aðeins þegar Agnar biður um það.

**Verk sem eru aðeins brunaþéttingar (göt/línuþéttingar), engar hurðir** (Agnar 20.10, Sunnukriki 3):
staðlaða textinn talar mest um eldvarnarhurðir. Taka út þriðju „Hvað var gert"-línuna („Farið var yfir allar
eldvarnarhurðir…", `values.hvadVarGert` = fyrstu tvær línurnar) og orðið „eldvarnarhurðir" úr niðurstöðunni
(„brunahólfun í <stað> sé í samræmi…"). Aðeins í því skjali, ekki í `defaults`.
Sunnukriki 3 (Agnar 20.10: „brunaþéttingar meðfram leiðslum og lögnum og brunahólfun") fékk í staðinn línuna
„Brunaþéttingar voru gerðar meðfram leiðslum og lögnum þar sem þær fara í gegnum brunahólfandi byggingarhluta."
og niðurstöðuna „…að brunahólfun og brunaþéttingar meðfram leiðslum og lögnum í <stað> séu í samræmi…".
Orðalagið er mitt, byggt á lýsingu Agnars — hann yfirfer það áður en skjalið fer út.

Dæmi um „eitt heimilisfang": `Sunnukriki 3, Mosfellsbær` · sveitarfélag `Mosfellsbæjar` · „Um ræðir húsnæðið
í Sunnukrika 3 samkvæmt teikningum af vef Mosfellsbæjar." (þágufall: Sunnukriki → Sunnukrika).

## Gildrur

- Gulu svæðin eru nákvæmlega þau sem Agnar strikaði á fyrirmyndinni — bæta ekki við fleiri án þess að spyrja.
- Þrjár „Hvað var gert"-línurnar eru á 11 pt (grunnletrið) í frumritinu, ekki 12 pt. Það er viljandi.
- A4, ekki US Letter (frumritið var Letter). Spássía áfram 1 in.
- Orðið er **brunalokun** (þétting gats/brunahólfunar), ekki „brunaloka" (damper) — fyrirsögn skjalsins
  er „Staðfesting brunalokana". Sama orð og í Heklureits- og Gata-verðskránni (`Brunalokanir á stærðum Ø…`).

## Skjalasafn: forskoðun, 📎 viðhengi, teikning, Drive-innflutningur (20.10.2026)

- **Forskoðun:** nafn skjals í Skjalasafninu opnar PDF-inn í glugga (`forskoda()`), með viðhengjum og „Opna / sækja".
- **📎 Hengja við:** viðhengi tilheyra **skjalinu** (`gogn._vidhengi` á ÖLLUM útgáfum). Skráin fer BEINT í Storage um
  undirritaða slóð (`attach_url` → PUT → `attach_done` í `netlify/functions/eydublod.js`) — Ajour-skýrslur eru ~9 MB,
  of stórar fyrir Netlify-fall. `attach_done` bætir við allar útgáfur, `detach` fjarlægir af öllum og eyðir skránni,
  `save` heldur viðhengjalista þjónsins (ritill með gamla stöðu týnir engu), og eyðing einnar útgáfu tekur aldrei skrá
  sem önnur útgáfa vísar í. Saga: viðhengi var fyrst per útgáfa → Agnar festi skýrslu á v3 meðan listinn sýndi v4 og
  gat ekki fjarlægt gamla. Hnappar: „⬇︎" (sækir á þessa tölvu — skráin er á þjóninum) og „✕ Fjarlægja", líka í forskoðun.
- **Teikning í skjalinu:** hliðarstikan „Teikning" — velja mynd eða líma skjáskot (Ctrl+V), minnkað í ≤1600 px JPEG,
  birtist sem síða 2 með sama haus (`values.teikning`, `teikningTexti`). Vektor-útgáfan með Ajour-punktum:
  `ajour-hnitasida.cjs` (sjá kaflann hér að ofan).
- **Undirskrift** 15% minni og með gegnsæjum bakgrunni (`img/undirskrift-annthor-hrein.png`; frumritið er óhreyft).
  Eldri skjöl sem vísa í frumritið fá hreina útgáfu við opnun.
- **Drive-innflutningur:** `drive-innflutningur/parse.cjs` (les niðurhalaðar Drive-PDF, dregur út texta með pdfjs-dist)
  og `import.cjs` (`--dry` fyrst; endurkeyranlegt, merkir `gogn._innflutt.drive_id`). Flutti inn 38 upprunalegar
  PDF-staðfestingar 20.10. 12 docx-skjöl án PDF voru **endurgerð** úr Word-textanum (`parse2.cjs`-aðferðin: JSZip →
  `word/document.xml` + `word/header*.xml`; aðeins `<w:t>`-texti, annars slæðast tölur úr XML-inu inn) og smíðuð í
  eyðublaðinu með `gogn._endurgert`. Ekki innflutt: Straumhella 5 (annað skjal: brunavörn burðarstála) og stutta
  yfirlýsingin skv. 38. gr. a. Fastir hlutar innfluttra skjala koma úr núverandi sniðmáti við Breyta, nema endurgerðu
  skjölin sem geyma eigin kafla úr frumritinu. Drive-niðurhal: `download_file_content` skilar base64 í skrá í
  `tool-results` (ekki í samhengið) — lesa með node, aldrei með Read.
- **Flipinn** heitir „Staðf. Brunalokana" (`tabNafn()` í index.html, aðeins birting; samstillt staða getur borið gamla heitið).
- **Hliðarstika (útg. .8):** reitirnir „Staður, heimilisfang, byggingar", „Hvað var gert", „Um ræðir" og „Niðurstaða" fylgjast að við gulu/ritanlegu
  svæðin í skjalinu í báðar áttir (`syncSidebar()`). Að skrifa í „Um ræðir"/„Niðurstaða" tekur sjálfvirku setninguna yfir; „↻ Sjálfvirkt" tekur hana upp aftur.
- **Endurgerð skjöl:** `gogn._endurgert` + merkið „↻ Endurgerð" í safninu = PDF smíðað úr docx því frumrit fannst ekki.

## Lærdómur 20.10.2026 (seinni hluti dagsins)

- **Teikning má ALDREI skeyta aftan við PDF utan eyðublaðsins.** Sunnukriki 3 v2 var PDF + skeytt Ajour-síða; þegar Agnar opnaði
  skjalið og vistaði v3 smíðaði eyðublaðið nýtt PDF án síðunnar og hún „fór úr". Rétt leið: mynd með punktum á canvas →
  `values.teikning` (sjá `teikning-med-punktum.js`) → `buildPdf()` → vista sem nýja útgáfu. Þá fylgir teikningin gogn.
- **Ajour-skýrsla á íslensku:** Agnar skiptir Ajour-viðmótinu sjálfur (fáni efst til hægri, vistast á notanda). Prentgluggi
  („Útprentun skráninga") → flipinn *Ítarleg*: „Sýna athugasemdir" **af**, „8 Myndir pr. síða", „Sýna aðeins afmerkt",
  skráningarteikning og hnit á. Tilkynning með niðurhalshlekk er í bjöllunni (`/api/reporting/download/<id>`).
  Skýrslan er ein síða á skráningu (9 skráningar = 18 síður). Agnar bjó oft til sína eigin á meðan ég prentaði — hans nýjasta ræður.
- **Aldrei fjarlægja viðhengi sem Agnar festi nema hann biðji um það** — bjóða það frekar (✕ Fjarlægja er í viðmótinu).
- **Landnúmer/fastanúmer:** staðfangaskrá HMS (opið WFS, `geo.fasteignaskra.is/ws/geoserver/wfs`, typename
  `fasteignaskra:VSTADF_ALLT`, `CQL_FILTER=HEITI_NF='Sunnukriki' AND HUSNR=3`) gefur LANDNR og HEINUM. **Sérnúmer/fastanúmer
  eigna fást ekki** án HMS-áskriftar (api.hms.is → 403). Sunnukriki 3 = landnr 205123 (sama fyrir 3, 3A, 3B). Engin kennitala
  eða landnúmer er í neinni af ~50 Drive-staðfestingum; Agnar bætti 205123 við staðarlínuna sjálfur.
- **Forsíða Skjalasafns:** nýjasta skjal (dagsetning skjals) efst, breitt svæði (`.wrap` allt að 1560 px), „🔗 Opna Ajour" efst til
  hægri, nafn opnar forskoðun, enginn skjalalisti inni í ritlinum og **dragbær skiptilína** milli hliðarstiku og skjals
  (`bh_eydublad_ew` í Vidmot = sameiginlegt val, tvísmellur núllstillir).
- **Birting stoppar ef auto-sync nær skránum á undan þér:** sjá skill `deploy` („nothing to commit"-gildran).

## Heklureitur = Laugavegur 168 (lært 03.11.2026)

- **Heimilisfang:** „Laugavegur 168" (myndin á Heklu reit-spjaldinu sýnir „168" á horninu; fyrri staðfestingar í Drive →
  Brunahólf → Heklureitur heita „Staðfesting. Laugavegur 168"). Greiðandi: Framkvæmdafélagið Laugavegur ehf. (Katrínartún 2);
  verkstaðarheimilisfang er EKKI skráð í grunni (`verkstadur_info.heimilisfang` null, `invoice_drafts.heimilisfang` null).
- **Mynstur (2 fyrri skjöl):** einföld gerð — engin „Um ræðir"/niðurstöðulína. „Hvað var gert": „Farið var yfir brunahólfun og lagt mat á
  verkefnið." · „Brunaþéttingar voru gerðar þar sem þörf var á, byggt á sjónrænu mati." · **„Öll brunahólf voru brunaþétt í <svæði>."**
  Svæðið er þáttur sem er KLÁRAÐUR: 03.10.2025 „kjallara K0 og K-1, stigahúsi C og D"; 27.01.2026 „stigahúsi A og B".
  Hver staðfesting nær yfir áfanga — Agnar segir hvaða svæði er klárt; ég skálda það ekki.
- **Ajour (verkefnið „Heklureitur ", `projectId` c2335722-6c76-4ef3-8dc0-f4a3f4467ab1; `/api/construction/projects` gefur `id`=18 en
  skráningar þurfa `projectId` GUID):** 2.219 skráningar 01.10.2025–29.10.2026, nær allar „Gat Ø …" (6 línuþéttingar, 2 „Annað"); teikningar:
  K-1 (flestar), K-0/0 Kjallari, 1.hæð, 6.hæð. Engin hæðaskipting (projectLevel1-3 tómt) og engin stigahúsaheiti — stigahús (A–D) sjást
  ekki í gögnunum, aðeins á hnitum. Frá 28.09.2026: 614 göt á K-1/K0. Engin staðfesting í Drive eftir 27.01.2026 (þótt ~1.500 göt hafi
  bæst við) — spyrja Agnar hvort svæði sé klárt áður en ný er gerð.
- **Drög 03.11.2026** (aðeins staðbundin, ekki í safni): `Heklureitur_stadfesting/…_DROG.pdf` með línunni „Öll brunahólf voru brunaþétt í
  kjallara K-1 og K0." — til staðfestingar Agnars.
- **Beiðni 02.11.2026 (póstur, `email_digest`, brunaholf@brunaholf.is):** Hildur M. Nielsen (verkefnastjóri Heklureits)
  bað um „staðfestingu á brunaþéttingum í kjallara á **Laugavegi 170**, til að senda inn fyrir öryggisúttekt — sambærilegt skjal og var gefið út
  fyrir Laugaveg 168". Heklureitur er því fleiri hús (168 og 170): heimilisfangið í staðfestingunni fylgir beiðninni, ekki verkefnaheitinu.
  Svæðislínan fyrir 170: „Öll brunahólf voru brunaþétt í kjallara K-1 og K0." (Agnar: ekki nefna stigahús A/B — þau voru fyrir 168.)
  Drög: `Heklureitur_stadfesting/Stadfesting_Laugavegur_170_kjallari_03-11-2026_DROG.pdf`. Svara Hildi gerir Agnar, aldrei Claude.
- **Aðrar beiðnir í pósti síðustu 70 daga:** Reising (16.10) vantar „svona vottorð" fyrir Stálhellu 18 – MHL03 (til er
  Stálhella 22/18 mhl. 02); Hagtak (14.–16.10) vildi yfirlýsingu og skýrslu fyrir Grandatröð 1C og 1D (Hvaleyrarbraut 39,
  staðfesting gerð 15.10) og ræddi lokaúttekt. Hvort þeim er svarað er ómælt — lesa `to_addresses` áður en sagt er „ósvarað".

**Stálhella 18 mhl. 03 og Gullslétta 18 (03.11.2026):** Reising bað 16.10 um „svona vottorð" og vísaði í mhl. 02 (01.06.2026, heildaryfirferð-gerð) — drög
smíðuð með sama sniði, en með nýja bundna niðurstöðuorðalaginu (Reising þéttu sjálfir milliveggi; Ajour hefur ekkert Stálhellu-verkefni, svo „hvað var gert" er ósannreynt
og Agnar staðfestir). Krókur 77 ehf. = Gullslétta 18; staðfesting 28.10.2026 var aðeins í Drive/pósti og flutt í Skjalasafn með `drive-innflutningur/einn.cjs`
(`skjal_id` 15207ab6-5ee8-4f2a-b88d-528b0955b727). Drög eru smíðuð í staðbundnu eyðublaði (`go()`, `paintForm()`, `passaEinaSidu()`, `buildPdf()` → móttakari á porti 8799), aldrei vistuð án Agnars.

**⚡ Sjálfvirk smíði (03.11.2026, `UTGAFA` 2026-11-03.2):** á forsíðu Eyðublaða, við hlið spjaldsins — nafn/heimilisfang, dagsetning (í dag), flokkur, hluti hússins
(listi eða frjáls texti). „Smíða drög" skrifar drögin í localStorage og opnar formið (passar á eina síðu); **ekkert vistast** fyrr en Vista. Kóði: `GEN_BRUNALOKUR` /
`GEN_SVAEDI` / `genSvaedi()` / `genStart()` í `eydublod.html`. Sjö flokkar úr 58 skjölum: almenn brunaþétting (Heklureitur-snið, svæðið feitletrað) · yfirferð og lagfæringar ·
brunaþéttingar framkvæmdar · heildaryfirferð (Stálhella-snið) · með eldvarnarhurðum · meðfram lögnum (Sunnukriki) · hluti unninn áður (fyrirvari). Niðurstaða alltaf bundna orðalagið.
Engin „Byggingar"/„teikningar af vef" — það orðalag er aðeins í 3 verkum af 56 (Sunnukriki 3, Keldur, eitt nafnlaust); teikningasíða (mynd) aðeins í Sunnukriki 3; bætt við í forminu eftir þörfum.
Svæðisreglur: frjáls texti án forsetningar fær „í" (eða „á" ef „hæð" kemur fyrir) og þágufallsleiðréttingu á stigahús/kjallari/álma/bygging; annað skrifar Agnar eins og það á að standa.
**Með staðfestingu í pósti (úr sendum póstum 15.10–28.10.2026):** Dalvegur 30A fékk staðfestingu + Ajour-útprentun (rekjanleiki) + afrit af starfsleyfi þjónustuaðila + skilaskýrslu;
Hvaleyrarbraut 39 og Gullslétta 18: staðfesting + starfsleyfi + „001 Brunahólf Skýrsla NN.pdf"; Sunnukriki 3: staðfesting + „Ajour Skýrsla". Stálhella 22/18 mhl. 02 (01.06): aðeins staðfestingin.
Ályktun (ósannreynt, Agnar ræður): Ajour-skýrsla fylgir þegar Brunahólf skráði verkið í Ajour og verkkaupi þarf rekjanleika fyrir lokaúttekt/öryggisúttekt; ekkert Ajour-verk = engin skýrsla.

**Regla (Agnar 03.11.2026): Ajour-skýrsla fylgir ALLTAF staðfestingunni þegar verkið er skráð í Ajour.** Ekki lengur ályktun. Fylgir líka starfsleyfi þjónustuaðila (eins og í Dalvegi 30A, Hvaleyrarbraut 39, Gullsléttu 18).
Ekkert Ajour-verk (t.d. Stálhella) = engin skýrsla. Skýrslan er sótt/prentuð skv. kaflanum „Ajour-gögn" (8 myndir á síðu, án athugasemda). Claude sendir hana ekki — Agnar sendir pósta.

**Leiðrétting (Agnar 04.11.2026): „oftast þarf ég að senda skýrslu með, var bara ekki akkurat núna".** Þegar Agnar sagði „þarf víst ekki fyrir Heklureitinn" og „það þarf
ekki að gera skýrslur" átti það við **beiðnina þá stundina** (Laugavegur 170), ekki almenna reglu. Reglan hér að ofan stendur: Ajour-skýrsla fylgir oftast (alltaf þegar verkið er í Ajour);
Heklureitur er EKKI undanskilinn til frambúðar. Claude býr samt ekki til Ajour-skýrslu/myndayfirlit nema Agnar biðji um það þá stundina — hann sendir hana sjálfur; sjálfvirka
smíðin sýnir aðeins fylgiskjalaminningu. Stórt verk (Heklureitur: 2.219 skráningar, 5.918 myndir, ekki skipt milli húsa) þarf umfang frá honum áður en skýrsla er smíðuð.
