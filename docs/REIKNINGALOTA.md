# Reikningalota — kynning sem hver ný lota les FYRST

> Fyrir Cowork, Claude Code og hvern þann sem sest niður með Agnari til að klára
> reikninga. Agnar (05.09.2026): „í hvert sinn sem ég loksins ætla að gera þetta þarf ég að
> útskýra allt — hvernig allt virkar, hvernig félögin tengjast, hvort hann sé með nýjustu
> póstana, hvort póst-tengingin hafi dottið út, afslættirnir … svo kemur truflun og ég
> byrja upp á nýtt viku síðar." **Þetta skjal er svarið: lestu það, spurðu ekki um það.**
>
> Reglan um staðreyndir gildir: tölur og kúnna-staðreyndir búa í `docs/STADREYNDIR.md`
> og gagnagrunninum — hér er kortið og rútínan, ekki afrit af tölum.
>
> **Agentinn sem á þetta skjal: `rukkari` 🦆** (`.claude/agents/rukkari.md`, spegill í
> slokkvitaeki) — kallaðu á hann og hann gerir kafla 1 sjálfur, kallar á bokari /
> sala-reikningar (póstvörðurinn er kafli í rukkari.md) og heldur utan um lotuna.

---

## 1 · Byrjunarrútína lotu (gerðu þetta ÁN þess að spyrja)

1. **Opnaðu Drög-stöðina** — `brunaholf.netlify.app/#drogstod` (eða `GET /api/reikningspunktar?op=stada`
   + `GET /api/reikningspunktar?status=nytt,flokkad`). Þar er allt sem Agnar hefur hent inn:
   punktar, vísbendingar, ákvarðanir sem bíða. Miðarnir út um allt eru þarna núna, ekki á borðinu.
2. **Athugaðu tengingarnar** — `GET /api/data-sources-status` (sama og strimillinn efst í
   Drög-stöðinni). Segðu í EINNI línu hvað er ferskt, hvað er að eldast og hvað er ótengt:
   fimm póstreikningar (`email_accounts`), Tímavera, Payday, Redder, Ajour, og (frá 09.12.2026, úr
   `bok_bankafaerslur`/`bok_posafaerslur`) Landsbankinn · Brunahólf, Íslandsbanki · Slökkvitæki og Teya.
   Sé póstreikningur `not_connected` eða `aging` → segja það strax; ekki fullyrða að þú
   „sjáir nýjustu póstana" fyrr en `newest` á reikningnum er frá deginum.
3. **Segðu stöðuna í fjórum línum:** (a) tilbúið að senda (`ready:true`), (b) bíður punkta
   eða upplýsinga, (c) **bíður ákvörðunar Agnars** (punktar með `tegund:'spurning'` eða
   ósvöruðum `spurningar[]`), (d) tengingar sem eru dottnar út.
4. **Vinnið eftir Drög-stöðinni**, eitt verk í einu: staðfesta punkta („✓ Setja á drögin"),
   klára gátlistann, senda. Hver punktur sem er skrifaður í drögin merkist `notad` með
   `applied`-afriti — ekkert tapast þótt lotan slitni.
5. **Þegar Agnar nefnir eitthvað nýtt** („muna að …", „spyrja X um …") — skráðu það sem
   punkt í Drög-stöðina (`POST /api/reikningspunktar {action:'add', felag, raw}`), ekki í
   svarið þitt. Næsta lota, þótt hún sé viku síðar, byrjar þá nákvæmlega hér.

**Ef lotan slitnar** (truflun, vika líður): ekkert þarf að endurtaka. Innhólfið, gátlistarnir
og `applied`-sagan eru sannleikurinn. Byrjaðu aftur á skrefi 1.

---

## 2 · Félögin og kerfin — kortið

| | Brunahólf ehf | Slökkvitæki ehf |
|---|---|---|
| Hvað | Brunaþéttingar / brunavarnir í sameign. **Móðurfélagið**; keypti Slökkvitæki fyrir nokkrum mánuðum. | Þjónusta og sala slökkvitækja, brunavarnaúttektir, búð. kt 600508-0400. |
| Appið | Hubbinn `brunaholf.netlify.app` (`index.html`, ein skrá) | `slokkvitaeki.netlify.app` (POS, úttektir, kröfu-yfirlit) |
| Reikningurinn verður til | Efnislisti í Gerð Reikninga → `invoice_drafts` | Sala í POS → `solur` |
| Krafan fer í banka | „Krafa send" í Kröfu yfirliti → glugginn stofnar drög eða sendir kröfu beint í Payday (`payday-senda.js`, 30.12.2026). Bókarinn getur enn gert reikninginn eftir „Senda í bókun", aldrei bæði | `payday-push.js` beint úr kröfu-yfirliti appsins |
| Sérfræðingur (agent) | `brunaholf/.claude/agents/bokari.md` | `slokkvitaeki/.claude/agents/sala-reikningar.md` |

- **Sami Supabase-grunnur** (`osfdzskyvisifcwyjkuk`) undir báðum — `fyrirtaeki` (kúnnar
  Slökkvitækis), `solur`, `invoice_drafts`, `invoices` (Payday), `email_digest`, `reikningspunktar`.
- Eignarhaldið á kúnnum/rekstrarfélögum er enn í tiltekt — **aldrei finna upp tengingu milli
  félaga**; sjá `docs/STADREYNDIR.md` og `kunnaskra`-agentinn.
- Eitt sameiginlegt innhólf (Drög-stöð) þjónar báðum; `felag`-reiturinn á punktinum segir hvor.

---

## 3 · Reikningsflæði Slökkvitækis (það sem Agnar er aðallega að klára)

```
POS (js/pos.js) → solur: status 'drog' (greitt síðar) eða 'final'
  → drög lyftast í final við „✅ Klára sölu" / „Sótt ✓" / kröfusendingu
  → kröfu-yfirlit appsins (#krofu-yfirlit) → payday-push.js → Payday reikningur + krafa (SENT)
  → banki. Úttektarskýrsla + reikningur (R-xxxxxx) vistast SJÁLFKRAFA sem PDF á fyrirtækið.
```
- Allt ferlið, gáttirnar og það sem hefur farið úrskeiðis (tvírukkun, rangt félag, skjal
  barst ekki): **`slokkvitaeki/docs/RUKKUNARKEDJAN.md`** — lestu kafla 1 og 3 áður en þú
  sendir kröfu.
- „Reikningur" og „greitt síðar" eru **ekki** það sama: greitt_sidar → reikningur er
  einstefna, aldrei til baka (regla Agnars 20.05.2026).
- **Draft-karfa (05.09.2026):** Slökkvitækis-punktur í Drög-stöðinni á „🛒 Karfa" — krassblað með vörum
  úr vörulistanum, magni, verði, afslætti og samtölu (`reikningspunktar.karfa`, EKKI sala, EKKI drög í
  `solur`). Línurnar lesast sjálfkrafa úr texta punktsins („7 × 5 kg CO2-tæki", „10 klst × 12.500 kr").
  „Senda í körfu" opnar söluborðið með `?karfa=<id>` (patch 352) — reikningurinn verður til ÞAR, eftir
  reglum söluborðsins. Opnast úr skráningarstikunni (🛒 Karfa), á punktinum og í Valið („🛒 Ný karfa").
- **Krassblaðið:** textinn á hverjum punkti er ritanlegur á staðnum (vistast sjálfkrafa), krass-reitur á
  kúnnann (→ `fyrirtaeki.athugasemdir`) og verkið (→ `invoice_drafts.notes`) í Valið, „+ punktur" á spjöldunum.
- Úttekt sem á eftir að klára = fyrirtæki í þjónustu, á vinnublaði, án úttektarsölu ársins.
  Listinn sem gilti 04.09.2026 er kominn í Drög-stöðina sem punktar.

## 4 · Reikningsflæði Brunahólfs

```
Tímavera (klst per verkstað) → Gerð Reikninga / Efnislisti → invoice_drafts (verkstaður|mánuður)
  → Kröfu yfirlit þrep 2 „Ósendar" → „Senda í bókun" (skjöl á bokhald@brunaholf.is)
  → bókarinn gerir Payday-reikning → payday-pull → þrep 1 „Ógreiddar".
```
- Tvö verðlíkön sem má **aldrei** rugla: Tímavera-verkstaðir (klst × taxti + efni) og
  **gata-verkefnin þrjú** (Landspítalinn/NLSH, Heklureitur, Dalvegur 30 — fjöldi gata úr Ajour).
  Allt í `bokari.md`. Taxtar eru **per verkstað** (`pricing_guide`) — fletta upp, ekki muna.
- **Heklureitur telur sjálfur** (04.12.2026): ósend drög fylgja kláruðum götum í Ajour (`_gata-drog.js`, á 2 tíma
  fresti) þar til þau eru send. Göt sem klárast eftir að mánuður var reikningsfærður þarf enn að mæla (4b).
- **Fast verð** (`fixed_total` í Efnislistanum) ræður upphæðinni þegar það er sett —
  Landspítala-uppgjörið er dæmið; þá á klst-áætlunin ekki við.
- Greiðandi ≠ verkstaður: `customer_worksite_map` → `pricing_guide` leysa verkstað í greiðanda.

### 4b · Lokaferli Brunahólfs-reiknings: frá drögum að „Senda" (04.11.2026)

Eitt ferli, sömu skref í hvert sinn. Rukkari fer í gegnum 1–4 og skilar skýrslu; Agnar tekur 5–6.
Reynslan 04.11 (Heklureitur/Landspítali/Skúlagata): tölur stóðust, en PDF vantaði á öll þrjú
og 34 septembergöt voru ótalin þótt athugasemd drögunum segði annað.

1. **Staða** — `/api/krofu-yfirlit-bru` (ekki `invoices`): ósend drög, `skjol`, ✓ (hver staðfesti), greiðandi/kt.
2. **Mæla við heimild** — gata-verk: Ajour (GetReportData m. projectIds) á móti drögum, líka göt fyrri
   mánaða sem fyrri reikningur náði ekki (Ajour mánuður − drög/Payday-reikningur þess mánaðar,
   per verðflokk). Tímavera-verkstaðir: Tímavera klst × taxti (`pricing_guide`, ekki muna) + efni.
   Hver tala mæld með heimild eða merkt ÓMÆLT.
3. **Tvítalning** — Payday-krafa/`payday_invoice_id` á sama kt+mánuð; fyrri mánaðardrög sem eru þegar greidd.
4. **Ákvarðanir til Agnars** — eitt mál per atriði (staðfestingargjald 20.000, ókláruð göt, haldið eftir 5%,
   raufar). Rukkari bætir ekki við því sem Agnar hefur ekki samþykkt; samþykki í spjalli nægir fyrir drögin.
5. **Drög uppfærð** með viðurkenndri skrifleið (`POST /api/invoice-drafts` m. `expected_updated_at`,
   afrit af upprunalegri röð fyrst, lesið aftur úr grunni á eftir; athugasemdin verður að vera sönn).
6. **PDF** — Efnislisti-glugginn í Gerð reikninga með réttum mánuði (staðfesta fjölda lína/göt og samtölu
   í glugganum FYRST; aldrei „Magn úr Ajour" á meðan ósamþykktar viðbætur eru inni) → „Vista PDF" →
   sækja skjalið úr Storage (`efnislisti-pdf/…`) og lesa textann: samtala í PDF = `fixed_total`.
   Innskráningu þarf Chrome-viðbót (Browser-glugginn er oft óinnskráður; lykilorð slær Claude aldrei inn).
7. **Senda** — aðeins Agnar: Kröfu yfirlit → „Senda í bókun". Landspítali: Payday-upphæðin er 95 %
   (5 % haldið eftir), ekki drögin. Á eftir: athuga að drögin hverfi úr Ósendum og að gömul
   drög sem Payday sýnir greidd (t.d. #340) séu falin.

---

## 5 · Afslættir — hvar þeir búa (ekki muna, fletta upp)

**Slökkvitæki — þrír afsláttarhættir, forgangur sannreyndur 2026-08-18**
(`slokkvitaeki/docs/AFSLATTA-YFIRFERD.md`):
1. Tilboðsverð per vöru (`app_settings.company_pricing`) — endanlegt verð, hæstur forgangur
2. Afsláttarhópur (`discount_tiers`, t.d. Center Hotels) — fast hópsverð > hóps-% > fastur
3. Fastur afsláttur (`fyrirtaeki.afslattur_pct`) — nær aðeins á línur án sérverðs/hóps

Vélin: `slokkvitaeki/js/discount-engine.js`. **Konvensjónin sem klúðrar mest:**
`solur.afslattur` er geymdur **MEÐ vsk** en línur og haus **ÁN vsk** (`docs/STADREYNDIR.md`,
„afsláttar-konvensjónin" í `bokari.md`). Reiknaðu aldrei afslátt út frá minni.

**Brunahólf:** afsláttur er handvirk leiðrétting á Efnislistanum (`invoice_drafts.discount_pct`),
vistuð á drögunum svo endurprentun stemmi á öllum tækjum. Sértaxtar (t.d. Fjallaböðin
9.300/13.950) í `pricing_guide`.

---

## 6 · Pósturinn — hvað „ertu með nýjustu póstana?" þýðir

- Allur póstur er sóttur í **`email_digest`** af `gmail-ingest-background` **á tveggja klst
  fresti** (`netlify.toml`), auk luna-bridge fyrir @brunaholf.is. Ekkert AI þar.
- Reikningarnir sem eru sóttir (staða 04.09.2026): `eldklar@eldklar.is`, `Brunaholf@brunaholf.is`,
  `bokhald@brunaholf.is` (fersk) · `brunaholfehf@gmail.com`, `bokhald@eldklar.is` (að eldast) ·
  **`aggi@brunaholf.is` — ekki tengt.**
  **09.12.2026:** `email_accounts` telur nú fimm hólf: `eldklar@eldklar.is`, `Brunaholf@brunaholf.is`,
  `bokhald@brunaholf.is`, `slokkvitaeki@brunaholf.is`, `bokhald@eldklar.is`. Agnar tók `brunaholfehf@gmail.com`
  (ekkert sótt síðan 18.11) og `aggi@brunaholf.is` af listanum í bili; pósturinn sem þegar er í `email_digest` er óhreyfður.
- „Nýjustu póstar" = `newest` per reikningi í `GET /api/data-sources-status` → `email_accounts`.
  Sé `age_days` > 0 á reikningi sem skiptir máli, segðu það og lestu póstinn beint (Chrome/Outlook)
  í stað þess að treysta samantektinni. brunaholf-pósturinn býr í **Outlook**, ekki Gmail.
- Tengingastrimillinn efst í Drög-stöðinni sýnir þetta sama — rautt = ótengt/gamalt.
- **Póstvörður Eldklárs** („✉ Sækja úr pósti" í Drög-stöðinni = `POST /api/postur-punktar {action:'skra'}`,
  kafli „Póstur → punktar“ í rukkari.md, áður agent `eldklar-postur`): les AÐEINS eldklar@eldklar.is, síðustu 14 daga, INBOX; lykilorð + kt-mátun
  við `fyrirtaeki`, ekkert AI; sami póstur verður aldrei tvisvar að punkti (`client_id = mail:<message_id>`).

---

## 7 · Reglur sem lotan má aldrei brjóta

1. **ALLTAF LEYFA VISTUN** — engin vörn má stoppa „Vista"; kröfur um réttleika eru yfirferðar-megin.
2. **Gervigreindin leggur til, skrifar aldrei** — aðeins „✓ Setja á drögin" (Agnar) skrifar í drögin.
3. **Giskaðu aldrei á tölu sem endar á reikningi** — fletta upp í `pricing_guide`, `solur`, samningum.
4. **Einn sannleikur** — staðreyndir í `docs/STADREYNDIR.md`, kúnnar hjá `kunnaskra`; ekki afrita hingað.
5. **Skráðu í Drög-stöðina, ekki á miða** — það sem Agnar segir í lotunni fer í innhólfið.

---

## 8 · Fljótleiðir

| Þarf | Slóð / skipun |
|---|---|
| Drög-stöð | `brunaholf.netlify.app/#drogstod` · úr Slökkvitæki-appinu: `brunaholf.netlify.app/?embed=1#drogstod` |
| Gátlisti + kúnnar með punkta | `GET /api/reikningspunktar?op=stada` |
| Tengingar | `GET /api/data-sources-status` |
| Kröfu yfirlit Brunahólfs | `brunaholf.netlify.app/#krofuyfirlit` |
| Kröfu-yfirlit Slökkvitækis | `slokkvitaeki.netlify.app/#krofu-yfirlit` |
| Óklárað hjá Slökkvitækjum (04.09.2026) | Artifact „Óklárað hjá Slökkvitækjum" — innihaldið er komið í Drög-stöðina |
| Hvað gerðist síðast | `slokkvitaeki/docs/MINNISBOK.md` (efst = nýjast) |

## Orðalag pósta og reikningstexta → Svar-stöð (08.10.2026)

Þetta skjal fjallar um flæðin, ekki orðalagið. **Allur texti sem fer út** — reikningspóstar, skýrslupóstar, „vegna"-lína,
lýsing kröfu í Payday, kreditnótutexti, svör við póstum, tilboð, SMS — er kortlagður á
**slokkvitaeki.netlify.app/#svarstod**: 27 sendileiðir með textanum orðrétt, hvar hann er skráður og reglunum.
Hver gluggi sem sendir ber smátt númer **SV-01 … SV-27** í hausnum („Senda í bókun" hér í hubbinu er SV-13).
Regla Agnars á spjaldinu (`app_settings.svarstod.reglur`) gengur framar þessu skjali og skillunum.
Flipinn **Ósamræmi** listar 20 staði þar sem textinn segir sitt hvað (gjalddagi 7+3 / 10 / 14, þrjú félagsnöfn,
„Bankaupplýsingar koma hér", bókunarpóstur sem fyllist með netfangi kúnnans …) — bíða ákvörðunar Agnars.

**Tvö ólík „kostnaðar"-kerfi:** (a) **Kostnaðarreikningar (endurrukkun)** hér að neðan — birgjareikningar sem eru
rukkaðir áfram á kúnna, droppað á Efniskostnað → Drög-stöð. (b) **Kostnaður** í Slökkvitæki-appinu (`#kostnadur`) —
viðhengi úr pósti eldklar@ lesin sjálfkrafa sem kostnaður fyrirtækisins (sjá `gagnaleidslur`). Ekki rugla saman.

## Kröfu yfirlit: öll ósend drög, óháð aldri — 11.10.2026 (mál #1143)

Agnar samþykkti 09.10.: *„Kröfu yfirlit sýnir öll ósend drög með upphæð, líka eldri en
3 mánaða (merkt með aldri)."* Það er gert — en **lestu þetta áður en þú leggur þrep 2
saman.**

### Girðingin sem fór, og gildran sem hún hafði falið

Þrep 2 var bundið við síðustu 3 mánuði. Lykkjan sem byggir það úr `invoice_drafts`
sleppti aðeins `skipped` og `merged` — **ekki `invoiced`, ekki `void`, og ekki drögum
sem bera `payday_invoice_id`**. Aldurs-girðingin var því eina vörnin gegn því að þegar
reikningsfærð drög birtust sem ósend.

Mælt 11.10.2026 á 131 röð: utan gluggans lágu **184.427.672 kr**, en **110.603.143 kr**
af þeim voru þegar farin út (`invoiced` 105.534.189 · `invoiced`+payday 4.062.823 ·
`draft`+payday 1.006.129). Hefði girðingin verið tekin af án annars hefði yfirlitið
sagt ~190 m kr útistandandi.

### Hvernig ÓSENT er skilgreint núna

```
EKKI_OSENT = { invoiced, void, skipped, merged }
ósent  =  staðan er ekki í EKKI_OSENT   OG   payday_invoice_id er null
```

Payday-röð á drögunum þýðir að reikningurinn er farinn, **hvað sem staðan segir**.
Aldurinn er ekki lengur sía: `monthsAgo(3)` er aðeins viðmiðun fyrir aldurspilluna
(4+ mán gul · 6+ appelsínugul · 12+ rauð), sem ber vinnumánuðinn í titlinum.

Drög á `overdue` fá nú líka nýja tíma reiknaða eins og `draft` — `overdue` er ÓRUKKAÐ,
svo þau eru ekki frágengin. Fast verð (`fixed_total`) stöðvar viðbótina áfram.

### Talan sem kom inn — og hvað hún er EKKI

Þrep 2 fór úr **19 röðum (29.656.734 kr)** í **76 raðir (108.550.218 kr)**. Nýju
raðirnar eru **57, samtals 78.893.483 kr**.

> **Þetta er ekki 108 m kr útistandandi.** Mælingin segir að raðirnar séu *ekki merktar
> sendar* — ekki að vinnan sé ógreidd. Sumt kann að hafa farið út um aðra leið
> (Slökkvitæki-appið, Payday beint, samreikningur milli mánaða). Þær koma inn til að
> Agnar **sjái** þær og feli það sem ekki á við, eins og hann bað um 05.10.:
> *„gæti þá bara falið ef þess þarf"*. Lotan á aldrei að leggja þrep 2 saman og kalla
> það skuld.

Stærstu nýju raðirnar: Dalvegur 30 feb 6.480.762 · Landsspítalinn jún 7.096.000 ·
Slökkvitæki ehf jún 6.000.000 · Grímsbær nóv 4.959.866 · Reykjarfell jan 3.496.150.

---
## Kostnaðarreikningar (endurrukkun) — 06.09.2026

Birgjareikningar sem eru endurrukkaðir á kúnna (t.d. Securitas-efni fyrir brunakerfi Borealis):
1. Droppa PDF/mynd á **Efniskostnaður → 📥 Droppa kostnaðarreikningi**, velja fyrirtækið til endurrukkunar
   (og afslátt okkar %). Skjalið vistast á Supabase, punktur verður til í Drög-stöð með 🧾-færslu og
   AI les birgi, nr., dags., afhendingarstað, afslátt og línur.
2. Á punktinum (Drög-stöð → 🛒): yfirfara línurnar — listaverð = innkaup ÷ (1 − afsl.); söluverð má breyta;
   „🛒 Setja í körfu" → línurnar í draft-körfuna á söluverði → „Senda í körfu" → Sala → reikningur.
3. Listinn á Efniskostnaði er innkaupabók með hook á endurrukkunaraðilann; „📚 Í bókhald" þegar
   reikningurinn er kominn til bókara. Regla: afsláttur birgja kemur ALDREI á reikning kúnna (Charlize #410).

## Nýir tímar fara sjálfir inn í drög mánaðarins — 14.10.2026

Agnar (Skùlagata 26, okt '26 sýndi „＋ 16,1 klst nýir síðan vistað 12/10"): *„Ég var að láta
endurreikna en fór aftur í að vantaði tíma inn — ég vil bara að þetta fari sjálft inn innan
þess mánaðar."*

`netlify/functions/drog-timar.js` (+ `-background` tvíburi á áætlun `25 */2 * * *`, 10 mín eftir
Tímaveru-sókn) gerir fyrir hvert **ósent Tímaveru-drag í mánuði sem enn stendur** (þessi mánuður,
og sá fyrri fyrstu 3 daga næsta mánaðar) nákvæmlega það sem „📥 Fylla úr tímabók" + „💾 Vista"
gera í Gerð Reikninga: dv/ev úr `/api/timabok`, smáhlutagjald endurreiknað (ef það var á), akstur/
staðfesting/efni/afsláttur óbreytt, net/vsk/samtals með sömu formúlu, `timavera_klst_vid_vistun`
sett á Tímaveru-klst núna. Lækki tímar í Tímaveru fylgir dragið líka niður.

**Snertir aldrei:** fast verð (`fixed_total`), Ajour/gata-drög, send drög (`payday_invoice_id`),
samreiknuð drög, né drög með **„🔒tímar"** í athugasemd — það er rofinn ef Agnar vill handstýra
tímunum á drögum í líðandi mánuði. Eldri mánuðir eru ósnertir: þar gildir „＋ nýir tímar"-merkið
og handvirk sókn eins og áður. `GET /api/drog-timar?dry=1` sýnir áætlunina án þess að vista;
keyrslur skráast í `automation_runs` (`drog-timar`).

## …og drög líðandi mánaðar STOFNAST sjálf — 15.11.2026

Agnar: *„Fjallaböðin tímar og uppsafnað er ekki að koma sjálfkrafa inn í kröfuyfirlit. Mátt laga það
varanlega."* Mælt: starfið að ofan UPPFÆRÐI aðeins drög sem voru til — 1. nóvember voru engin drög
til á neinu verki, svo það gerði ekkert (dry-run: skoðuð 0), og 97,73 klst á Fjallaböðum sátu aðeins
sem áætlun í „Tími eftir" (þrep 3): án yfirvinnu, án Tímaskýrslu og Efnislista, og birtist 4–6 sek. seint.

Nú **stofnar** sama starf (áfangi 0, á undan uppfærslunni) drög **líðandi mánaðar** — aldrei eldri
mánaðar — fyrir verk sem uppfylla ÖLL skilyrðin (`stofnaDrog()` í `drog-timar.js`):
röð í **Verðskrá** (`pricing_guide`) með dagvinnutaxta og `source` timavera eða tóm (ekki ajour, ekki fixed),
≥ 1 klst í mánuðinum, ekki gata (`K.GATA` = `isGata` hubbsins — Dalvegur 30 ber `source timavera` og taxta, svo
nafnið verður að grípa það), ekki fast verð, engin drög fyrir verk+mánuð í neinni stöðu, ekki merkt/falið í Kröfu
yfirliti, greiðandi finnst, samtala > 0. `K.ORUKKANLEGT` (veikindi, frí, jól, innri …) er aðeins lesin fyrir verk
*utan* Verðskrár til að skýra ástæðuna — víð regla hennar getur aldrei lokað raunverulegu verki.
Reitirnir eins og „📥 Fylla úr tímabók" + „💾 Vista": taxtar og heimilisfang úr Verðskrá, greiðandi/kt/
tilvísun eins og þrep 2 hópar, smáhlutagjald á (taxti Verðskrár), staðfesting 20.000 kr nema `stadfesting_default`
sé af (sama regla og ritillinn, `rateFor()`; `stadfesting_amount` skrifar ekkert viðmót), efni tómt (Efnislistinn
forfyllir Redder við opnun). Heildin í heilum krónum eins og `compute()`.

**Yfirvinna = hakið „Yfirvinna samkvæmt samningi" í Verðreglum** (`pricing_guide.yfirvinna_samningur`, sjálfgefið
af, `sql/2026-11-15_pricing_guide_yfirvinna_samningur.sql`). Með hakinu skipta drögin eftir tímabók (yfir 8 klst/dag á
mann og helgar = yfirvinna), líka drög sem byrjuðu mánuðinn án yfirvinnu; án þess fer allt í dagvinnu (regla 15.10) nema
drögin beri þegar yfirvinnu. Í dag aðeins Fjallaböðin (öll drög þess með tímum, jan–júl 2026, báru yfirvinnu).
**EKKI** `eftirvinna_threshold_per_day` / `eftirvinna_leyfid`: Viðskiptavinir-glugginn skrifar 8/true við hverja vistun
(yfirferð Lisbeth 15.11 — yfirvinna hefði laumast á hvert verk sem þar væri vistað). Vilt þú ekki yfirvinnu á einum
mánuði verks með hakinu: „🔒tímar" í athugasemd dragsins.

- **Verk utan Verðskrár fá EKKI sjálfvirk drög** (Tindasel The farm 112,8 klst, Sidumuli 21 99,5 klst í nóv.):
  taxtinn er verðákvörðun Agnars. Röð í Verðskrá = sjálfvirkni á það verk.
- **Eydd drög lifna ekki við:** hvert stofnað verk+mánuður fer í `app_kv['drog_timar_stofnud']` (skrifað Á UNDAN
  drögunum) og er aldrei stofnað aftur. Bregðist innsetningin er lykillinn tekinn úr minninu aftur svo næsta keyrsla
  reyni á ný. Innsetning er `INSERT … on_conflict (worksite_name, work_month) ignore-duplicates` — drög sem manneskja
  vistaði á sömu mínútu eru aldrei yfirskrifuð (uppfærslan fer svo með þau eins og öll drög líðandi mánaðar).
- **Uppfærslan snertir nú ekki heldur** drög sem eru „📤 Send í bókun" / „📨 Krafa send" (meta `sent`/`done`) eða
  sjálfvirkt tengd Payday-reikningi (`K.sjalfvirkTenging`) — sein færsla breytir ekki upphæð eftir að skjölin fóru.
- Stofnuð drög og villur sjást í Sjálfvirkni-spjaldinu (`automation_runs` `drog-timar`: „＋ verk mán klst → kr (greiðandi)",
  „✗ verk mán: villa") og `GET /api/drog-timar` sýnir hvað yrði stofnað og af hverju hin eru sleppt. Próf:
  `test/drog-timar-stofnun.test.js` (20 próf; 33 stökkbreytingar á vörðunum allar gripnar 15.11). Bregðist lestur
  minnisins er stofnun sleppt í þeirri keyrslu (tómt minni lífgaði eydd drög) en uppfærslan heldur áfram.
- **Röng færsla í Tímaveru fer beint í drögin** (þau spegla Tímaveru): lagaðu hana í Tímaveru og dragið fylgir
  niður í næstu keyrslu. Dæmi 15.11: færsla 13.11 (08:02–12:02, 4 klst) stendur sem 28,011 klst.
- `GET /api/drog-timar` er nú ALLTAF áætlun (líka án `?dry=1`); keyrsla er `POST` eða áætlunin sjálf. Hvort tveggja er
  bak við starfsmanna-hliðið (`requireStaff`): áætlunin sýnir greiðendur, kt, upphæðir og tíma á veikindum.
- Nóvember 2026: drög Fjallaböðanna (id 345, 1.327.046 kr) voru sett inn handvirkt að beiðni Agnars 15.11, sömu röð og
  starfið myndi stofna (`updated_by` „claude (stofnað úr Tímaveru að beiðni Agnars 15.11.2026)"), og minnið fékk lykilinn.
