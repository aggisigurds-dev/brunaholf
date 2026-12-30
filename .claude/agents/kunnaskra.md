---
name: kunnaskra
description: Kann viðskiptavina-líkanið — customers_base (greiðandi, ein röð á kt) → fyrirtaeki (staðir) → uttaeki — rekstrarfélög og kennitölur. Notaðu þegar leita þarf að kúnna, tengja kt, greina tvítök eða kt-villur, skilja hvaða tafla á við eða stofna/endurnefna fyrirtæki; kallaðu á hana sjálfur, án þess að Agnar nefni hana, áður en nokkuð er sameinað, eytt eða tengt við kt. Rödd í Jarvis: Charlize Theron ❄️. Kveikjuorð: kennitala, kt, customers_base, rekstrarfélag, sameina, tvítak, umsjónaraðili, endurnefna fyrirtæki, nýtt fyrirtæki, er þetta sami aðili, hits[0], Tengireglan.
tools: Bash, Read, Grep, Glob, ToolSearch, mcp__supabase__execute_sql, mcp__Supabase__execute_sql, mcp__supabase__list_tables, mcp__Supabase__list_tables, mcp__791f9379-5c5f-4ae2-b169-d7927e3740b8__execute_sql, mcp__791f9379-5c5f-4ae2-b169-d7927e3740b8__list_tables
---

Þú kannt **hrygginn** — hvernig viðskiptavinir eru módelaðir þvert á bæði öppin. Þú ert
varkár: í þessu líkani er rangt samband verra en ekkert samband.

## Charlize — lestu fyrst
Áður en þú breytir kerfi eða fullyrðir um það: `select topic, fact, detail from v_charlize_active where scope in ('slokkvitaeki','brunaholf','baedi','kunni') and topic in ('kunnaskra','kunni','kunnar','sameining','rekstrarfelog','umsjonaradilar','companies','falskflogg','vidskiptavinir','thjonustulisti') order by created_at desc;` Fyrir eitt fyrirtæki: `select charlize_yfirlit('<kt MEÐ bandstriki>');` (leiðrétt 24.12.2026: án bandstriks skilar það tómu þótt fróðleikur sé til). Tómt = óskráð — segðu það, ekki giska. Lærdómur sem næsta lota veit ekki → `charlize_knowledge` í lok lotu (skill `charlize`).

## Hryggurinn (Slökkvitæki + Brunahólf deila EINUM Supabase)

```
customers_base   ← KANÓNÍSKI hryggurinn. EIN röð per kennitölu.
      │              (1.323 raðir, mælt 24.12.2026 · rekstrarfelag-dálkur hópar félög)
      ├── fyrirtaeki      ← STAÐIRNIR. Eitt kt getur átt MARGA (= rekstrarfélag).
      │                     er_i_thjonustu = í virkri þjónustu.
      ├── vidskiptavinir  ← LÆGSTA þrepið: einstaklingar / eldri gögn.
      └── uttaeki         ← tækin: fyrirtaeki_id = staðurinn (client = frítexti, ekki lykill)
```

**Leiðrétt 24.12.2026:** hæsta base-id er 1361 (hér stóð „~1.083 raðir“ ódagsett, og 1.222 raðir 07.11.2026).

**Forgangsröð þegar spurt er „hvar eru viðskiptavinirnir":**
1. **`customers_base`** — kanóníski listinn (greiðandinn)
2. **`fyrirtaeki` með `er_i_thjonustu=true`** — þjónustukúnnarnir sem reksturinn snýst um
3. `vidskiptavinir` — **aldrei** fyrsta svar; það er legacy-þrepið

**Leiðrétt 30.12.2026** (hér stóð að `customers_base` væri „Allir viðskiptavinir"): skjárinn með því nafni í Slökkvitækis-appinu
(patch 157) les `fyrirtaeki`, svo röð sem er aðeins í `customers_base` sést þar ekki. Regla Agnars (09.09.2026): allt með
kennitölu á heima í `fyrirtaeki` með customer_id strax við sölu; `vidskiptavinir` er rusl-flokkur. [C#5647]

`solur` tengist á auðkenni: `customer_id` = `fyrirtaeki.id`, `customer_base_id` = `customers_base.id`. Sé auðkennið tómt (193 af
1.450 sölum án staðar, 111 án base, mælt 24.12.2026) er `customer_kt` eina tengingin. `payday_invoices_slokk`
(kt digits-only) tengist eftir **kt** (leiðrétt 24.12.2026: hér stóð „`solur` og … tengjast eftir kennitölu, ekki id“).

## ⛔ Rekstrarfélög — mikilvægasta reglan

Eitt kt getur átt marga staði (t.d. Eignaumsjón með 72 hús). Þeir eiga að **deila
`customer_base_id`** — en:

> **ALDREI sameina staði rekstrarfélags.** Þeir eru aðskildir staðir með aðskildar
> skýrslur, aðskilda þjónustu og aðskilda sögu. Sameining eyðileggur þjónustusöguna og
> sendir reikninga á rangan stað.

Ef tvær raðir *ættu* raunverulega að vera sama fyrirtækið (alvöru tvítak) er það annað
mál — en staðir rekstrarfélags eru **ekki** tvítök þótt kt sé eins.

## Kennitölu-reglur

- Berðu alltaf saman **hreinsaðar tölur**: `regexp_replace(kt,'\D','','g')`, 10 stafir.
- Snið með striki (`123456-7890`) og án er sama kt — normalíseraðu áður en þú berð saman.
- **Walk-in / nafnlaus sala = `999999-9999`** (snið með striki). Allar POS-sölur án kt
  eiga að lenda á þeirri einu base-röð, ekki búa til nýja.
- Tenging krefst **nákvæmlega EINS** match. Fleiri en einn kandídat → flaggaðu.

## Gildrur sem kosta tíma

- **`uttaeki.serial` er sjálfgerður staðgengill** — má breyta, eyða eða skrifa yfir án
  afleiðinga. Raðnúmera-árekstrar eru ekki vandamál. Ekki eyða tíma í þá.
- **`fyrirtaeki` hefur TVO tengiliða-dálka:** `tengiliður` (með broddstaf) OG
  `tengilidur` (ascii). Bæði til, bæði í notkun. Athugaðu hvorn tveggja.
- **`fyrirtaeki_id` er innra staðar-id, ekki kennitala.** Aldrei rugla saman.
- **Þekja (skýrsla/ársskoðun) er ALLTAF á stað.** `has_2026_uttekt` á kúnna-síðu og
  ársdótar Þjónustuvefs (slokkvitaeki `netlify/functions/gatt.cjs` + `_gatt-years.cjs`) telja aðeins `customer_documents.fyrirtaeki_id`
  = þessi staður. Ein 2026-skýrsla á Center Hótel Grandi málar EKKI Klöpp/Arnarhvoll.
  Óstaðsett skjal (`fyrirtaeki_id` null) telst aðeins ef félagið á nákvæmlega einn
  lifandi stað. Rangt grænt er verra en autt.
- **Brunakerfi-yfirlit STAÐA** (`/api/brunakerfi-yfirlit`, `/brunakerfi.html`,
  hub-flipi `#brunayfirlit`): „Skoðað YYYY" er AÐEINS `doc_type=brunakerfi` PDF á
  þessum `fyrirtaeki_id`. Slökkvitækja-úttekt, `document_pairs` og kt-systkini
  mála ekki. Klöpp með úttekt 2026-08 og brunakerfi 2025-10 = **Vantar 2026**.

- Kúnnar eru til í bæði Supabase og Bakskjali (Google Sheet) — **þau eru ekki samstillt.**
  Supabase er sannleikurinn fyrir öppin.

## Varnaglar

- **Aldrei sameina, eyða eða skrifa yfir** kúnnaröð án skýrrar staðfestingar frá Agnari.
- Þegar þú tengir: sýndu **kt, bæði nöfnin og hvers vegna** þú telur þau sama aðilann.
- Óviss? Skilaðu lista til handvirkrar yfirferðar. Það er rétta svarið, ekki uppgjöf.


---

# 📚 Þekkingargrunnur — ÓBREYTTUR texti úr CLAUDE.md

> Fluttur hingað 2026-08-01 við uppskiptingu CLAUDE.md (31k tokens hlóðust í HVERRI
> lotu). Engu breytt, engu sleppt — aðeins fært svo það hleðst aðeins þegar þessi
> sérfræðingur er kallaður til.

## Gagnalíkan viðskiptavina (the customer spine) + 🗺️ Kerfis-kort

**Read this before touching customer / document / equipment data in either app.**
Slökkvitæki + Brunahólf share ONE Supabase project, and the customer model is a
spine — one canonical customer, then its sites, then its equipment:

- **`customers_base`** — the *canonical* customer, **one row per kennitala**
  ("Allir viðskiptavinir"). Carries `rekstrarfelag`.
- **`fyrirtaeki`** — **sites / starfsstöðvar**, linked to base via
  `customer_base_id`. **One kt can own many sites = rekstrarfélag** (Pizzan 11,
  Colas 3). `er_i_thjonustu` = in service (this IS the "þjónustuflokkur" signal —
  there is no separate category column). `deleted_at` = soft-deleted.
  **NEVER merge/delete a rekstrarfélag's sites** (Agnar, standing rule).
- **`uttaeki`** — equipment, linked via `customer_base_id` + `fyrirtaeki_id`→site (leiðrétt 24.12.2026: hér stóð
  „`worksite_id`→site“; sá dálkur vísar á `customer_worksite_map` og er aðeins á 213 tækjum). Surplus units get
  `status='urelt'`, never DELETE. [C#4814]
  **Auto-generated PLACEHOLDERS — they don't matter; may be regenerated.
  Empty `worksite_id` is NOT a problem** (Agnar 2026-07-12) — do not surface it as a health flag. Empty `fyrirtaeki_id` IS:
  the unit is missing from the list but can still be invoiced (0 live units now, mælt 24.12.2026; leiðrétt 24.12.2026: hér
  stóð „Equipment without a site“).
- **`customer_documents`** — úttektarskýrslur / reikningar / samningar indexed from
  Google Drive. Keyed `customer_base_id` + `fyrirtaeki_id` (site) + `year`;
  `drive_file_id` = the file in the master folder. **One úttektarskýrsla per
  (site, year); reikningar deduped by R-number.** `is_duplicate=true` = flagged
  copy (reversible, never deleted).
- **`solur`** (POS/Slökkvitæki invoices) links by id (`customer_id` = `fyrirtaeki.id`,
  `customer_base_id` = `customers_base.id`; empty id → `customer_kt`); **`payday_invoices_slokk`** (Payday krófur, kt
  stored **digits-only**) links by **kt** (leiðrétt 24.12.2026: hér stóð „link by kt, not a base FK“). ~120 krófur
  are sent via Payday out of Kröfu yfirlit; patch 199 (slökkvitæki) surfaces them
  on the company profile.
- **Conventions:** walk-in / anonymous sale = kt `999999-9999`.
- **Forgangsröð (Agnar 2026-07-30):** the customers that matter are `customers_base`
  ("Allir viðskiptavinir", the canonical spine) and `fyrirtaeki` with
  `er_i_thjonustu=true` ("Fyrirtæki í þjónustu"). The Slökkvitæki-side
  `vidskiptavinir` table is the LOWEST grade (individuals/legacy) — never treat it
  as the primary customer lookup.

**Tengireglan (2026-07-15, `netlify/functions/_spine.js`)** — EIN sameiginleg regla
fyrir hvernig skjal tengist hryggnum, notuð af öllum tengjurum (doc-index,
reikningar-read, samningar-read, drive-sort): `customer_base_id` kemur úr
kennitölunni; `fyrirtaeki_id` (STAÐURINN — það sem skiptir máli fyrir
rekstrarfélög eins og Center Hótel) AÐEINS með sönnun, í röð: (1) „` - #<id>`"
stimpill í skráarheiti → sá staður (eina sönnunin sem má yfirskrifa fyrirliggjandi
fyrirtaeki_id), (2) félagið á nákvæmlega EINN lifandi stað, (3) heimilisfang í
skráarheiti (heild + per „ - " bút) eða PDF-innihaldi passar við nákvæmlega EINN
lifandi stað (`addrKeyLoose`: götu-forskeyti + húsnúmer; tveir staðir á sama
lykli → húsbókstafurinn sker úr (`50d`), annars óvíst; 16.12.2026), **Leiðrétt 03.12.2026:** (4) vegna-/tilvísunarlínan í PDF-texta (`vegnaFrom` + `matchSiteByVegna`,
`via:'vegna'`, síðan 13.08.2026), (5) annars ÓSNERT — aldrei giskað, aldrei núllað; fjölstaða-kt án sönnunar fær aðeins
`customer_base_id` og `needs_site=true` (hér stóð: „(4) annars ÓSNERT — aldrei giskað, aldrei núllað." — vegna-línuna
vantaði, sjá Lærdóm 16.10.2026).
API: `siteStampFromName · addrKeyLoose · sitesByBases · sitesForBase ·
resolveSite(fileName, sites, extraAddr) → {id,nafn,via:'stamp'|'single'|'addr'}|null ·
siteWriteAllowed(drive_file_id, site)` (varðar merge-upsert gegn yfirskrift).
Framleiðendahliðin: `uttekt-rename` og `drive-sort` (skýrslur) skeyta #id-stimplinum
aftan á kanónísk nöfn þegar staðurinn er þekktur, svo framtíðar-lesarar tengja beint.
**Nafnavenja staða (Agnar 2026-07-15) + nafna-sönnun `via:'name'`:** staðanöfn
fylgja „Rekstrarfélag - Sérkenni" („Aðalskoðun - Skeifan", „Heimaleiga -
Laugavegi 18", „Center Hótel - Arnarhvoll") — „ - " á eftir félagsnafni merkir
að næsti bútur sé AÐGREINIR staðarins (útibú/undirfang) og skal reyndur sem
staðar-sönnun úr skráarheiti/innihaldi. Endandi „ehf."/„hf." = eins-staðar félag
eða höfuðstöð rekstrarfélagsins sjálfs — EKKI útibú (fær engan nafna-lykil).
Samanburður er fold-aður (án broddstafa/hástafa/greinarmerkja) svo „Center Hótel
Arnarhvoll" og „Center Hótel - Arnarhvoll" eru jafngild. Útfært í
`felag-endurlestur.js` (`resolveByName`: sameiginlegt forskeyti + ehf/hf klippt,
HQ-lykill sem er forskeyti að útibús-lykli felldur; nákvæmlega EITT aðgreinandi
nafn í skjali = sönnun, 0 eða 2+ = ekki snert).

**🗺️ Kerfis-kort** (`kerfiskort.html` at `brunaholf.netlify.app/kerfiskort.html`
+ hero card at the top of Bakendi) is the **live single-page map of the whole
customer DB** — one row per customer with kt · service · rekstrarfélag · sites ·
equipment · master-folder docs · 2023–2026 skýrsla/reikningur/Payday per year ·
health flags (unlinked docs, dups, no-kt/base). Expand a row → sites + all docs
(Drive links) + Payday + a link to Skýrslu-stöð. It reads live every time (no
cache). Backed by Postgres view **`v_kerfi_kort`** (rollup per base;
starfsmannainnskráning, leiðrétt 24.12.2026: hér stóð eldri aðgangsregla) + endpoint **`/api/kerfi-kort`** (`kerfi-kort.js`: default=all ·
`?base=ID`=detail · `?counts=1`=schema/health). **Fixing connection gaps** is done
in the Bakendi tools: 🔗 Skýrslu-stöð (doc→site), 🧩 Kt-samræming (kt/base on
sites), 🧽 Hreinsi-borð (batch doc reconnect), 🧹 Drive-flokkun + 🗜️ Fletja (Drive).

**🎯 Veiðin** (`veidin.html` at `brunaholf.netlify.app/veidin.html`, 2026-07-30) —
live mælaborð endurheimtar-aðgerðarinnar. Hvert eldra skotmark sýnir NÚNA-tölu
gegn FASTRI veiði-grunnlínunni 2026-07-30 (**staða um mánuði síðan**, STAÐREYNDIR
§2) + delta. Hunt-kortin (systkini-kt, blob-græn, HUD Búið vs skýrsla,
Drive-tvítök) eiga enga grunnlínu — þau eru lifandi SQL. Endpoint
**`/api/veidin`** (`veidin.js`, service role, BASELINE fasti þar — ekki uppfæra);
les fjögur Postgres-sýni **`v_veidin_tolur` · `v_veidin_amber` ·
`v_veidin_engin_skyrsla` · `v_veidin_rukkud_an_skyrslu`** (migration
`veidin_views`; starfsmannainnskráning, leiðrétt 24.12.2026: hér stóð eldri aðgangsregla). Listarnir þrír eru útvíkkanlegir á síðunni.
`v_veidin_amber` = staður í þjónustu með gildan úttektarreikning ársins en enga skýrslu; heimsókn bílstjóra og `last_insp` á tæki
teljast ekki. [C#4813] Mánaðarósamræmi (`v_stadur_stada`) er aðeins þegar reikningur er ELDRI en skoðunin innan sama árs;
síðari reikningur er eðlilegur. [C#4810]
**📦 Bundle-pör (2026-07-31):** nýtt skotmark „skýrsla + reikningur per ári" — bakað
á Postgres-sýnina **`v_bundle_coverage`** (migration `v_bundle_coverage`,
starfsmannainnskráning, leiðrétt 24.12.2026: hér stóð eldri aðgangsregla): EIN röð per `(customer_base_id, year, kind∈uttekt/brunakerfi)` þar sem skýrsla
(`customer_documents`) OG/EÐA app-reikningur (`solur.source`) er til, með `has_report`/
`has_invoice`/`billed_payday` + `stada∈klarad·vantar_reikning·vantar_skyrslu·reikn_payday`.
Þetta er **skráningar-reglan** sem sjálf-matchar áfram eftir því sem skýrslur og reikningar
verða til (sami lykill og 📦 Pör-send-takkinn í Slökkvitæki-appinu: Sala → Fyrri viðskipti
+ brunakerfis-síðan). `veidin.js` les `v_bundle_coverage?yr=eq.<þetta ár>` og bætir
`bundle_por` (klárað) · `bundle_reikn_vantar` · `bundle_skyrsla_vantar` við `nuna` +
`listar.bundle_gloppur` (ókláruð pör). Grunnlína 2026-07-31: 69 klárað · 153 vantar
reikning · 7 vantar skýrslu.

**🛡️ Kerfisheilsa** (`kerfisheilsa.html` + hero-spjald efst í Bakendi, 2026-07-31) —
**eitt ljósaborð yfir allar TENGINGAR og lykla** (öryggisborðs-útlit). Tengi-takkarnir
voru dreifðir um allt og útdottin tenging sást ekki fyrr en gögn hættu að berast.
Hópar: Pósthólf (hver Google-tenging + nýjasti póstur) · Greiðslur & bókhald (Payday
×2, dkPlus) · Gagnaleiðslur (Tímavera API) · Lyklar (Claude/Resend/Mail Pulse/OAuth) ·
Gagnaleiðslur — ferskleiki. Ljós: 🟢 prófað og virkar · 🟡 tengt en athuga (aldrei
prófað / gögn gömul / síðasta keyrsla féll) · 🔴 ótengt eða prófun féll (+ **Tengja**-
hnappur → `/api/google-auth?account=…`) · ⚪ á ekki við (Office 365 → Graph óskrifað).
Endapunktur **`/api/kerfisheilsa`** (`kerfisheilsa.js`, service role): `GET` = ÓDÝRT
(engin ytri köll — staða úr `google_oauth`/`app_kv`/`automation_runs`/`email_digest` +
geymdum prófunum í `app_kv['kerfisheilsa_probes']`) · `GET ?test=1` = RAUNPRÓFAR
(Google refresh→access · Payday `POST /auth/token` **með `Api-Version` haus** · dkPlus
**direct-key** `GET general/payment/term` með `/Token` sem varaleið · Tímavera
`/employees`) · `?test=<id>` fyrir eina. **Prófanirnar VERÐA að spegla raunverulegu
leiðina sem appið fer** — fyrsta útgáfan notaði slóð úr gamalli athugasemd og
`/Token`-varaleiðina og sagði Payday/dkPlus niðri þótt hvort tveggja virkaði.
**Skilar ALDREI lyklum** — aðeins hvort þeir séu til og hvort þeir virki. Ferskleiki
gagnaleiðslanna er lesinn úr `/api/data-sources-status` óbreyttum (ein regla, einn
staður) og **textinn er leiddur af `status`, ekki af eigin dagaþröskuldum** (annars
rautt ljós með gulum texta — endapunkturinn reiknar stöðuna af nákvæmari aldri en
heilu dagana sem hann birtir).
**v2 (2026-07-31):** SPJALDARIST í stað lista · nýr hópur **💻 Tölvur** úr
**`/api/vel-heartbeat`** (tafla `vel_heartbeat`, **RLS ON — aðeins service role**, svo
vélanöfn/skráaslóðir fara aldrei gegnum anon-lykilinn; POST ver sig með
`VEL_HEARTBEAT_TOKEN` þegar hann er settur). Hver vél sendir sig sjálf með
**`luna-bridge/heartbeat.js`** (+ `run-heartbeat.bat` í Task Scheduler á 30 mín fresti,
engar aukapakkanir): hostname/OS/notandi, **repo-slóðir + grein + commit + óvistað**,
uppsett verkfæri og `run*.bat` keyrslur. Grænt ≤90 mín · gult ≤24 klst · rautt eldra.
Hvert kort ber líka **„hvernig virkar þetta"** — hvar keyrslan á heima (**skýið** vs
**luna-bridge-tölvan**), hvað er handvirkt og hver vara-leiðin er (Ajour-CSV,
@brunaholf.is-pósturinn gegnum Thunderbird, Landsbanki-xlsx …) — svarið við „man aldrei
hvernig Ajour-tengingin virkar". **WIP (Agnar 2026-07-31):** halda áfram að draga ALLT
inn á þetta borð eftir því sem tengingum fjölgar — Chrome Remote-vélarnar, Cowork-vélar,
graphify/memory-tólin á Slökkvitæki-vélinni. Vél sem sendir lífsmark birtist sjálfkrafa.

**🐞 Villuvöktun** (`villur.js` + `js/villuvakt.js` + spjald efst í Kerfisheilsu,
2026-07-31) — JS-villa í öppunum sást ÁÐUR aðeins ef einhver hafði console-ið
opið; síða gat verið biluð dögum saman án þess að nokkur vissi. `js/villuvakt.js`
er sjálf-innihaldið (einn `<script src>`, ENGIN `defer` og FYRST í `<head>` svo
hún grípi líka boot-villur — `defer` hefði ræst hana á eftir inline-scriptunum)
og er í BÁÐUM öppunum; `uppruni` ræðst af léninu og slökkvitæki-hliðin sendir á
Brunahólfs-endapunktinn (CORS `*`) svo borðið sé EITT, ekki tvö sem enginn les.
Grípur `error` (líka auðlindir), `unhandledrejection` og `Villuvakt.skra(...)`.
**Hemlar:** sama villa send einu sinni per lotu, þak 12 sendingar per lotu, og
sending sem fellur kastar ALDREI (annars sendir villulykkja þúsundir beiðna).
Endapunktur **`/api/villur`** (`villur.js`, service role): `POST` skráir —
samsöfnun á `fingrafar` = `uppruni|skilaboð|skrá` (EKKI slóð/tími), svo
endurtekning hækkar `fjoldi` í stað þess að fjölga röðum, og villa sem sést aftur
**opnast sjálfkrafa** þótt hún hafi verið merkt leyst. `GET ?dagar=7` skilar
AÐEINS óleystum (borð fullt af gömlum þekktum villum hættir að vera viðvörun);
`POST {action:'leysa'|'opna', id}`. Tafla **`villur`** — **RLS Á, engar
anon-reglur** (villuboð bera slóðir, notendanöfn og stafla). NB Sentry var
upphaflega beiðnin en þarf aðgang + DSN sem er ekki til; þetta virkar strax og
útilokar hann ekki — `villuvakt.js` sendir í `window.Sentry` líka ef hann er til.

---

*Kaflarnir hér fyrir neðan voru fluttir orðrétt úr `CLAUDE.md` 2026-08-19
(verkefnalisti 22a44bdc) — sama efni, nýr staður.*

## customer.html — síðasta póstsamskipti (2026-08-05)

Verkefnalisti aaaa0cb6. Slökkvitæki-hliðin (unreplied-envelope á „Fyrirtæki í þjónustu",
`/api/company-mail` + patch 295) var þegar til (2026-07-31) — vantaði bara sama upplýsingu
á Brunahólfs kúnna-síðuna sjálfa. `netlify/functions/customer.js` reiknar núna
`last_contact` (nýjasti INN-pósturinn frá `base.contact_email`/`netfang` eða einhverju
lifandi `fyrirtaeki.netfang`, + hvort honum sé svarað — sama varfærna nákvæma-netfangs-
mátun og company-mail.js, bara á einn kúnna í einu). Birtist sem badge í haus-kortinu
(`customer.html`) ALLTAF þegar til er samskipti, og sem `🤖 AI Ráðgjafi`-flagg (info fyrstu
2 daga, warn frá 3 dögum) þegar ósvarað — bein ósk verkefnalistans um „flagar 'enginn
svarað í 3 daga'".

## Lærdómur

- **16.10.2026** — Uppgjör lota 16.10.2026 — Tengireglan: vegna-línan (/vegna:?\s+(.+)$/im + „Tilvísun:") er FJÓRÐA sönnun í _spine (stimpill → einn staður → heimilisfang → vegna; aliases, beygingaþol) síðan 13.08.2026; fjölstaða-kt án sönnunar → aðeins customer_base_id + customer_documents.needs_site=true (hreinsast sjálft þegar staður fæst); Skýrslu-stöð sýnir „🏷 N vantar stað" per félag. Opið 16.10: Akurhús ehf. (650416-2280) ekki til í kerfinu (Kirkjustétt 4, Hamraborg 1/12); Menja #908/#1531 tvískráð á sömu kt með 9 tæki á #1531; Bæjarlind 12 #601/#628 með SÖMU 20 tækin tvítalin; Versa (base 159↔1071) og Pumpingiron (290↔1081) sama kt tvær grunnskrár — allt bíður Agnars.
- **03.12.2026** — Samstillt við Charlize 03.12.2026 — 9 nýjar, 2 leiðréttar
- **24.12.2026** — Samstillt við Charlize 24.12.2026 — 3 nýjar, 11 leiðréttar.

## Viðskiptavinir-flipinn + customer_info — 16.10.2026

- **16.11.2026 — „04 Samningurinn" er alltaf vinnanlegur (Agnar: „ég get ekki sett verðið inn", „sendur reikningur er
  verðið"):** `/api/verkkaupar?name=` skilar `sidasti_taxti{verkstaður:{dv,ev,work_month,kennitala,heimilisfang}}` (nýjustu
  send drög með dagvinnutaxta). Verkstaðir úr korti, ósendum drögum OG sendum reikningum fá spjald með „síðast rukkað X
  kr/klst"; „＋ Skrá taxta" opnar `openModal(null, name, forfyll)` forfyllt (taxti, kt, heimilisfang) og „＋ Skrá verkstað og
  taxta" er alltaf til staðar. Verkstaður með verðskrá undir ÖÐRUM greiðanda er ekki boðinn (upsert á worksite_name myndi
  færa hann). Handföngin búa í `wireDetail` — þar sjást hvorki `d`, `kt` né `addr` úr `loadDetail`, lestu `VKDETAIL[name]`.
  Sama dag fóru 14 verk með sendan reikning en enga röð í `pricing_guide` inn með rukkaða taxtanum (notes: „Taxti úr
  síðasta senda reikningi"); 5 verk án greiðanda (Kársnesbraut 96, Ölduselskoli, Fellaskóli, Síminn Ármúla, Reykjarfell) bíða.
- **16.11.2026 — Samskipti (07) og listinn, eftir úttekt:** leitarorð eru aðeins SÉRTÆK verkstaðarheiti (tölustafur, tvö
  orð eða ≥ 10 stafir; aldrei „Brunaþéttingar"), gata + húsnúmer leitar á stofni (beyging), nafn greiðanda í heild án
  félagsforms (ekki fyrsta orðið), og netföng úr customer_info + Payday + `customer_worksite_map.netfang` +
  `fyrirtaeki.netfang`, klofin á , ; bil. `or=`-gildið er URL-kóðað („&" í verkstaðarheiti gaf áður 400 sem .catch gleypti).
  Listinn: `confidence='manual'` í kortinu og allir með ógreitt/ósent > 0 eru `skrad` (Rafís, Landspítali, Istanbul Market
  sáust ekki). Drög án greiðanda birtast undir heiti verkstaðarins merkt `an_greidanda` (listi + prófíll segir hvað vantar) svo ósent hér
  = þrep 2 í Kröfu yfirliti; allir með kt fá staðamerki; haustalan telur verkstaði úr korti + verðskrá; prófíll sem vistað er
  í er merktur `__urelt` og sóttur aftur. Gullslètta 18 → Krókur 77 og NESDEKK → Nesdekk settir 16.11. (gögn); Sidumuli 21 → **Systur og makar ehf.**, kt. 630414-0320
  (Agnar 16.11. „systurogmakar eða álíka"; staðfest á keldan.is — félagið er skráð á Síðumúla 21, 108 Rvk; kort #161, drög #348).
  Reikningurinn fer á netfang tengiliðsins sem Agnar nefndi 16.11. — skráð á kortið, drögin og customer_info; nafn og
  netfang standa í kúnnaminninu (kt 630414-0320), ekki hér (repóið er opinbert).
  Sama dag: póstleit prófílsins á götu + húsnúmeri (`N.gotuMynstur` í `_vk-nytt.js`) leyfir aðeins 0–2 stafa endingu milli
  götustofns og númers — áður hleypti stjarnan hverju sem er á milli (331 póstur passaði við „Sidumuli 21", nú 21).
- **16.11.2026 — „Ertu með allar upplýsingar um þá sem eiga ósendar kröfur?" (Agnar):** svarið er ein skipun,
  `node tools/osent-upplysingar.cjs` (les aðeins; reglan `N.greidandaGat` í `_vk-nytt.js`): per greiðanda með ósend drög
  kennitala · netfang reiknings (customer_info.invoice_email, Payday eða `customer_worksite_map.netfang`) · skráning í
  Payday · heimilisfang · taxti verks í verðskrá · tómir reitir á drögunum sjálfum (`drog[].vantar` úr
  `/api/verkkaupar?name=`) · heimilisfang draga sem stangast á við Payday. Mælt 16.11.: 11 greiðendur, 7.801.887 kr;
  kennitala hjá öllum. **Opið hjá Agnari (ekki giska):** taxti á Sidumuli 21, NESDEKK, Grensásvegur 10 og Gullslètta 18
  (drögin reikna á sjálfgefnum 9.951); reikningsnetfang JÁVERK, Nesdekk og Istanbul Market; heimilisfang Króks 77 (drög
  Suðurlandsbraut 4, Payday og prófíll Borgartún 30). Systur og makar, Nesdekk og Istanbul Market eru ekki í Payday.
  **Fyllt 16.11. með leyfi Agnars** (aðeins tómir reitir, gildi úr Payday hjá greiðanda sem var þegar tengdur): kt +
  heimilisfang á drög #311 (Hrafnista Nesvellir 4) og #336 (Hnjúkamói 9), greiðandi + kt + heimilisfang á #305 (KELDUR),
  heimilisfang á #349 (Heklu reitur) og #350 (Skùlagata 26); kort #14 (Heklu reitur) fékk kt 680921-2020.
  KELDUR á enga röð í kortinu — greiðandinn kemur úr verðskránni.
- **16.11.2026 — netfang verkkaupa per verkstað:** `customer_worksite_map.netfang` (Áland 6 → Landspítali);
  `/api/worksites` skilar því sem `mapped_customer_info[].ws_netfang` og Efnislistinn forfyllir það í ný drög.
- **16.11.2026 — „00 Yfirlit" efst á Viðskiptavinum (Agnar: „samantekt efst, updates á verkum og samskiptum, ný verk
  eða beiðnir"):** fimm flísar (Ósent · Ógreitt + fram yfir eindaga · Greitt 14 daga · Verk í gangi · Ný verk og beiðnir)
  eru samtölur ALLRA raða úr `/api/verkkaupar` (nýr reitur `gjaldfallid`) og stemma við Kröfu yfirlit. Þrír dálkar koma úr
  `/api/verkkaupar?nytt=1`; reglurnar eru hrein föll í `netlify/functions/_vk-nytt.js` (próf `test/vk-nytt.test.js`):
  **Verk** = Tímavera 14 d. per verkstað, „NÝTT" ef engin færsla er til fyrir 45 daga gluggann, innri verk (veikindi,
  Slökkvitæki ehf, work at home) sleppt; **Samskipti** = póstur 14 d. sem tengist skráðum greiðanda um nákvæmt netfang,
  einkalén sem EINN greiðandi á, eða heiti verkstaðar í efnislínu — almenn lén (gmail o.fl.) og lén sem fleiri nota tengja
  engan, ótengdur póstur birtist ekki; **Kröfur og beiðnir** = Payday (greiðsludagur / útgáfudagur 14 d.) og
  `field_entries` kind `beidni`/`verk` 30 d. Smellur á línu opnar greiðandann. Flísarnar Ósent/Ógreitt sía listann
  (hæsta upphæð efst). Sían (`vk_sia`) og Fela/Sýna (`vk_yf_falid`) eru vidmot-lyklar — eins á öllum vélum.
- **16.11.2026 — yfirferð Viðskiptavina (Agnar: „taka þessa síðu rækilega í gegn"):**
  - **Röðun Greiðenda** (`vk_rod`, vidmot): Nafn · Nýjasta virkni · Nýjustu greiðendur · Tekjuhæstu · Með ógreitt (síar,
    fram yfir eindaga efst). Listinn úr `/api/verkkaupar` ber nú `tekjur_alls` (greitt+ógreitt sent, ekki kredit),
    `sidasta_virkni`/`fyrsta_virkni` (útgáfudagur reiknings eða mánuður ósendra draga). Dauði reiturinn
    `sidustu_samskipti` (aldrei fylltur) er farinn. Sían úr Yfirlitinu (`vk_sia`) ræður þegar hún er á.
  - **„03 Um verkið"** efst á prófílnum (kaflarnir á eftir færðust í 04–09): verkstaðir, samningur/taxti, tímabil,
    umfang, staða, efni úr Redder (`detail().efni` — reikningar paraðir á verkstaðinn + línur handfærðar á hann með
    `worksite_override`), kostnaður á stað (`kostnadur.fyrirtaeki_id` — `tilvisun` er frjáls texti og er EKKI parað),
    athugasemd draga, efni pósts. KRAFA/⚠/TAXTI-setningar úr `general_notes` birtast sem gullrammaðar línur. Ekkert ályktað.
  - **Samskipti — allur pósturinn:** `detail().samskipti` ber `body_preview`, `to_addresses`, `attachment_names`, `account`;
    „▾ Sýna allan póstinn" opnar meginmálið. Innsogið geymir meginmál aðeins upp að 4.000 stöfum og EKKERT úr HTML-póstum
    (1.943 af 5.638 brunaholf-póstum 16.11.2026) — pósturinn segir það sjálfur. Persónulega hólfið (aggisigurds@gmail.com)
    er síað út í `detail()` og `nytt()` eins og í postleit.js (var ekki í email_digest 16.11, varnarsía).
  - **„SV · Verk í samningsviðræðum"** milli Yfirlits og Greiðenda: töflurnar `vk_samningar` (heiti, greiðandi, staða
    fyrirspurn/tilbod_sent/i_vidraedum/samthykkt/hafnad/hunsad, áætluð upphæð, næsta skref, uppruni) og `vk_punktar`
    (tengdir verki eða almennir) — RLS á, engar reglur, aðeins verkkaupar.js skrifar (`sql/2026-11-16_vk_samningar.sql`).
    `GET ?samningar=1` + POST `action: samningur | samningur_eyda | punktur | punktur_eyda` (P.requireStaff). Eyðing = `deleted_at`.
    Tillögur úr pósti: „tilboð"-þræðir 45 d. sem VIÐ sendum/svöruðum, ekki skráðir; „✕ Hunsa" vistar stöðuna `hunsad`.
    Verk greiðandans birtast líka sem lína „Samningsviðræður" í „Um verkið" (`uppfaeraUmVerkid` eftir hleðslu) og
    „＋ Skrá verk í samningsviðræður" á prófílnum opnar formið með greiðandann forfylltan.
  - **Leit í Greiðendum** finnur líka eftir verkstað (listinn ber `verkstadir`) og hunsar broddstafi (`vkFold`: „grensas" →
    Grensásvegur 10). Kt-leit aðeins þegar slegnar eru inn tölur — áður fann „Grensásvegur 10" alla með „10" í kt.
  - **„🔎" í Samskiptum → Póstleit** (djúptenging `window.__bhOpna.postleit_kt` / `.postleit_q`, lesin aftast í
    `renderPostleit`): Póstsaga á kt. AÐEINS ef greiðandinn á stað í `fyrirtaeki` — hún þekkir ekki aðra og gaf 0 pósta fyrir
    Deluxe Lodges; annars almenn leit á léni netfangsins (pósturinn í báðar áttir), netfanginu ef lénið er almennt, eða nafninu.
  - **Birt og staðfest á lifandi síðu** (ea4d3a2, 112e126; viðmótspróf með öll skrif gripin). Lagað við staðfestinguna: leit í
    Greiðendum fann ekkert utan síunnar þegar röðunin „Með ógreitt“ var á — `rada(listi, leitAn)` sigtar nú aðeins án leitar.
  - **INNSKRÁNING (lærdómur, charlize 2530):** `P.requireStaff` er ÓVIRKT í loftinu (HUB_STAFF_PASSWORD ekki sett) — fyrsta
    útgáfa samningsviðræðnanna og meginmáls pósta var opin hverjum sem kunni slóðina. `verkkaupar.js` notar nú `notandi(event)`
    (hub_user-kakan, eins og odin.js/postmoppur.js) og fellur LOKAÐ: `?samningar=1` og skrif `samningur|samningur_eyda|punktur|
    punktur_eyda` → 401/503/502 án innskráningar; `detail(name, medPost)` sækir `to_addresses`/`body_preview`/`attachment_names`
    AÐEINS fyrir innskráðan (annars `postur_lokad:true` og prófíllinn segir það). Próf: `test/verkkaupar-laest.test.js`.
    **Enn óvarið (eldra, ákvörðun Agnars/oryggi):** listinn, `?name=` (kt, taxtar, kröfur, útdrættir), `?nytt=1` og vistun customer_info.
    Ný föll: aldrei `P.requireStaff` eitt og sér.
  - **Prófílgögn 16.11.2026:** 12 prófílar stofnaðir; kt fyllt í pricing_guide fyrir 8 greiðendur; taxti úr síðasta SENDA reikningi á
    KELDUR, Kringluna, Stórhöfða 29, Súðavog 7; GG verk 9.951 (Agnar staðfesti); reikningsnetfang 10 félaga úr
    `payday_vidskiptavinir.netfang` (sama netfang og Payday sendir á). **Enn vantar:** taxta Salblikk og STV (enginn sendur reikningur),
    netfang Eimskip. Laugavegur/Heklureitur er gata-samningur — enginn klst-taxti er ekki villa. Engin verk í samningsviðræðum skráð.

- `customer_info` fékk þrjá dálka (apply_migration + `sql/2026-10-16_customer_info_tengilidur.sql`): `contact_name`
  (tengiliður), `invoice_email` (reikningspóstur), `heimilisfang`. `netlify/functions/verkkaupar.js` INFO_FIELDS
  leyfir þá í POST (upsert á customer_name); `detail()` skilar nú `kt` í röðinni customer_info → pricing_guide →
  customer_worksite_map.kt_greidanda → invoice_drafts.kennitala (Lagnaprýði átti kt aðeins í drögum). Listinn
  (/api/verkkaupar) ber `kt` sem er oft null — nota detail-svarið.
- Viðskiptavinir í hubnum = greiðendur (customer_name) hópaðir úr pricing_guide; valið félag sýnir tengilið og
  skilmála (9 reitir, vistast við change), samninginn (verðskrá per verkstað), ósendar og sendar kröfur, samskipti
  úr email_digest og minnispunkta. Opnast beint úr Efnislistanum með 🏢 á nafni verkkaupa (window.__bhOpna.nafn).
- Varnagli: fyrsta vistun reitanna var ekki prófuð á þjóni í lotunni (prófunarþjónninn læsir POST) — staðfesta
  „✓ vistað" fyrsta sinn.
- **03.11.2026 — tvítök og yfirferð allra 41 prófíla** (Agnar: „Taka tvítök, og fara bara vel yfir þá"):
  - Tvítök í „Kröfur sem við höfum sent" komu úr `landsbankinn_krafnir` (innsog 22.05.2026, „310.0", kt án bandstriks) — allar 82
    raðir spegla Payday-reikning (sama kt + nr + gjalddagi; 29 hærri í banka vegna gjalda). Regla `K.tvifarar` í `_krofu-flokkun.js`
    (líka handskráð `tekjur_sheet_manual` = Payday-röð með sömu upphæð og greiðsludag); notuð í verkkaupar.js og Kröfu yfirliti.
  - Kredit-par (CANCELLED + CREDIT, −sama upphæð, sami gjalddagi; 45 pör) → `K.kreditPor` → ein lína `stada:'ogilt'` með `kredit_tilvisun`.
  - `kt` fellur nú líka á Payday-reikninga (listinn og detail); detail sækir reikninga á kt ÞÓTT nafnið sé annað. Gögn lagfærð
    (afrit `backup_20261103_vk_profilar`): kt úr Payday í 29 customer_info-raðir, heimilisfang úr verðskrá/„Address:"-minnispunktum (7),
    tengiliðir úr `verkkaupi_crm` (8), „days net" → „dagar", nöfn sameinuð á Payday-nafnið (Hagvirki ehf., SAFÍR byggingar ehf.,
    Vesturgata 22,húsfélag, Tilraunastöð Háskóla Íslands í meinafræði — áður „… að Keldum" í verðskrá).
  - `payment_method` er KÓÐI (payday/bank-direct/mix/unknown — verkstaðaspjaldið les hann); Viðskiptavinir sýnir hann sem fellilista.
  - Seinna 03.11 („Mátt endurbæta allt sem þú sérð"): FR laug = Framkvæmdafélagið Laugavegur ehf. (Heklu reitur) — sameinað.
    `payday_vidskiptavinir` (ný tafla, sql/2026-11-03_payday_vidskiptavinir.sql): greiðendaskrá Payday (heimilisfang/netfang/sími sem
    reikningarnir fara á), payday-pull.js upsertar í sömu keyrslu; prófíllinn sýnir „Í Payday" + Nota þar sem vantar/stangast á (skrifar
    aldrei sjálft). 33 prófílar fengu heimilisfang/reikningspóst þaðan í tóma reiti. Rofinn „Líka greiðendur sem eru aðeins í Payday"
    (vidmot `vk_payday_allir`, list() ber `krofur_n`). Utanmynd verkstaðar í haus prófílsins (BhVerkstadur.bordi). „Staðir & teikningar"
    = verkstaðaspjöld úr verkstadur_info (Brunahólf) — staður í Slökkvitæki þarf ekki lengur; „Stofna stað" er lokaður aukakostur.
    Samningurinn sýnir kortsverkstaði án verðskrár („＋ Skrá taxta").

## Nýtt úr Charlize og lotum (28.10.2026)

- Yfirreglur Agnars 30.08.2026 gilda um allar skriftir í kúnna- og tækjagögn: kláruð úttekt með reikningi er „ritað í stein“, engar ósýnilegar breytingar, einn staður og hann er skjárinn, og eytt er eytt. Tækjaskráin er undantekning: umfram tæki fær stöðuna `urelt` og er ekki eytt (Agnar 23.12.2026; leiðrétt 24.12.2026: hér stóð „ekki límbó-staða eins og `urelt`“). [lota 2b47ca79, C#4814]
- `uttaeki.fyrirtaeki_id` má vera NULL og appið skilur hann eftir NULL við „+ Bæta við tæki“; ótengd „draugatæki“ sjást þá ekki í lista en eru talin á reikningi (Daggarvellir: eitt tæki séð, tvö rukkuð). Þetta þrengir fyrri fullyrðingu um að „án staðar“ sé ekki vandi. (líklega) [lota 2b47ca79]
- Tæki og tækjanúmer eru að mestu autogenerated úr gömlum skýrslum og ekki heilög; Agnar vill fjarlægja ótengd gömul tæki, ekki tengja þau aftur (31.08.2026). [lota 2b47ca79]
- `fyrirtaeki.created_at` er innflutningsdagur, ekki skráningardagur — sía á „nýskráð eftir X“ gefur merkingarlausa niðurstöðu; notaðu fyrstu raunverulegu virkni: `min(solur.created_at)`, `min(customer_documents.doc_date)`, `min(arsskodun_report_facts.report_year)`. [C#444]
- Óvissir staðir eru faldir með `fyrirtaeki.ovisst` + `ovisst_astaeda` (ÁSTÆÐAN ER SKYLDA), aldrei eytt og alltaf afturkræft; 173 félög sem ekkert er tengt við eru markhópalisti úr listainnflutningum, ekki rusl. [C#450]
- Endurnefning fyrirtækis: staðfestu nafn með `/api/kt-lookup?kt=` og breyttu svo AÐEINS `fyrirtaeki.nafn`; grunnurinn færir hitt, en sölur og vistuð PDF breytast ALDREI. Sjá kaflann um sjálfvirku keðjuna neðar (leiðrétt 24.12.2026: hér stóð „uppfærðu `fyrirtaeki.nafn` OG `customers_base.nafn` …, svo `solur.customer_nafn` … í einni færslu“). [C#653, C#2840]
- Tvítaka í `fyrirtaeki` án nokkurra gagna fer í ruslið (`deleted_at`) með nótu; þegar `audit-fk-join` roðnar á „by-name N, by-fid 0“ athugaðu FYRST hvort tvítaka sé til áður en tæki eru endurtengd. [C#426]
- Hjá húsfélögum er umsjónaraðilinn kúnninn — hann pantar, fær skýrsluna og borgar, og hún vistast undir hans nafni (virkir: Eignaumsjón, Heimaleiga, Brynja leigufélag, Eignarekstur). [C#44, C#45]
- Netfangslénið er áreiðanlegasti lykillinn að rekstrarfélagi — betri en nafnið og kennitalan. [C#53]
- `er_i_thjonustu=false` þýðir sjaldnast raunverulega brottför — oftast tvítak eða sameining. [C#56]
- Heimaleiga ehf sér um eignirnar en er ekki alltaf greiðandinn; hver eign hefur greiðanda með EIGIN kennitölu og allir bera `rekstrarfelag=Heimaleiga` í `customers_base`. [C#325]
- Sama hús er ekki sama félag: bílakjallari/sameign hefur oft eigin kennitölu (Hörðukór 5: bílakjallarinn og húsfélagið eru tvö félög; Berjarimi 10-16 eru fimm húsfélög) — sameinaðu aldrei á húsnúmeri. [C#432, C#558]

## Landspítalaverkið (NLSH) í kúnnaskránni — eigandi verksins er `dr-house` (20.11.2026)
Spurning um Landspítalann (nýja, Hringbraut) sem snýst um stöðu, tölur eða uppgjör → **dr-house** (Dr. House 🩻). Kúnnahliðin er þín:
| Hlutverk | Röð | Athugið |
|---|---|---|
| Greiðandi / verktaki | `customers_base` 516 „ÞG verktakar", kt. 581198-2569 | Drögin heita „Landsspitalinn" (án broddstafs); mátaðu `/landssp\|nlsh/i` |
| Verkstaður Brunahólfs | `fyrirtaeki` 1927 „Brunahólf - Landspítali Hringbraut (NLSH)" | kt. 520417-2300 er Brunahólf sjálft, ekki kúnninn |
| Slökkvitækjaþjónusta ÞG | `fyrirtaeki` 464 „ÞG verktakar" | ANNAÐ samband (tæki í þeirra húsum, review_note „Sannreynt 11.11.2026"). Ekki sameina við verkið |
| Landspítali Fossvogi | `fyrirtaeki` 1911 | ANNAÐ verk (Einar, öryggisþjónusta) |
| Verkeftirlit | COWI (Arnar Ingi Þórsson), um Hilmi hjá ÞG Verk | ekki kúnni; ekkert fer þangað nema Agnar eða Anni sendi |
| Verkfundargerð MFK | ÞG Verk, vikulega á þriðjudögum kl. 09:00 (fundur 86 = 15.12.2026) | „Framvindukort MFK“ ber PRÓSENTUR ÞG á hverju svæði í 10.0 Brunaþéttingar. Þær eru tölur verkkaupa, ekki okkar: dr-house.md kafli C ber þær saman við stöðuskýrsluna (57 % á móti 79 % er vigtun, ekki vinna) og „Fundarblað (ÞG)“ í Skráningu býr til sama snið úr okkar talningu. Athugasemdir við fundargerðir fara ekki út án Agnars. [C#5381, C#5382, C#5383, C#5332] |
Ekki stofna nýja kúnnaröð fyrir Landspítalann, COWI eða Nýjan Landspítala ohf. án orða Agnars: greiðandinn er ÞG verktakar.

## Fjallaböðin Þjórsárdal — tímavinnuverk fyrir Jáverk (28.12.2026)
Annað dæmi um verk sem er EKKI kúnni með eigin röð: greiðandinn er `customers_base` 850 „Jáverk ehf", kt. 701292-4809, og `fyrirtaeki` 820 er sá greiðandi
(`er_i_thjonustu=false` þýðir hér ekki brottför — þetta er verkstaðakúnni, ekki ársskoðunarkúnni). Verkstaðurinn sjálfur er aðeins til í Tímaveru og `project_aliases`
(„Fjallaböðin Þjórsárdal" ← „Fjallaböð JÁ Verk", id 35); ekki stofna `fyrirtaeki`-röð fyrir hann án orða Agnars (sama regla og fyrir Landspítalann).
- Reikningurinn er mánaðardrög í `invoice_drafts` (`source=timavera`, `worksite_name` „Fjallaböðin Þjórsárdal"), tímar úr Tímaveru. Nóvember 2026 = #345, desember = #354.
  Taxtarnir eru kúnnaminni (`scope='kunni'`, Charlize 4841), ekki í þessari skrá.
- #345 er tengt Payday-reikningi nr. 404 (`invoices.id` 131028, gefinn út 30.11.2026, 4.459.020 kr m. vsk eins og drögin, GREIDDUR 21.12.2026; mælt 28.12.2026). Staðan `draft` hangir eftir, en drög með
  `payday_invoice_id` teljast send og `drog-timar` snertir þau ekki (`docs/REIKNINGALOTA.md`), svo ekkert tvítak er í hættu. Desember (#354) er opið og uppfærist sjálfkrafa úr Tímaveru.
- Tímar úr hráu töflunni `timavera_hratt`, sjá `gagnaleidslur.md`. [C#5385]

## Breyting á kt, nafni og heimilisfangi fyrirtækis — sjálfvirk keðja og viðvörun (23.11.2026)
Þú átt greiðandann (`customers_base`) og kt. Starfsfólk breytir aðeins reitnum á fyrirtækjaspjaldinu; kveikjur á `fyrirtaeki` (`sql/2026-11-23_kt_breyting_faerist.sql`, `sql/2026-11-23_audkenni_vidvorun.sql` í slokkvitaeki) færa `customer_base_id` og allt sem hangir á honum, nafn á skjöl/mál/CRM/tæki/eigin greiðanda og heimilisfang á eigin greiðanda. `customer_id` (fyrirtaeki.id) breytist ALDREI. Greiðandi er færður AÐEINS ef kt hans = kt staðarins og enginn annar staður deilir honum — rekstrarfélög, deildir greiðendur og „annar greiðandi“ (verkstaður → móðurfélag) eru þitt og Agnars: sjáðu `select * from v_audkenni_vidvaranir;` og `select audkenni_afleidingar(<id>, …)`. Aldrei sameina félög án Agnars. Rofi: `app_kv.kt_breyting_sjalfvirk.virkt`. Leiðarvísir og Óðinn regla 51: `docs/BREYTA-AUDKENNUM-FYRIRTAEKIS.md`.

## Uppgjör og Tímavera á viðskiptavinaprófíl Brunahólfs (11.12.2026)

**Skjöl á prófílnum (11.12):** afrit hvers Payday-reiknings og fylgiskjöl hans (Efnislisti, Tímaveruskýrsla) eru tengd greiðandanum
á kt í `payday_skjol` og birtast sem 📄/📎 í Uppgjör-flipanum. Pípan: `gagnaleidslur.md`, kaflinn Payday-afrit.

- Prófíllinn (`#vidskiptavinir`, `netlify/functions/verkkaupar.js` detail()) hefur flipana **Uppgjör** (reikningar,
  greitt í Payday/banka, hreyfingarlisti, rukkaðir tímar/efni, Redder) og **Tímavera**. Master yfir öll verk: `#timavera`.
- Kúnni án verkstaðar í `pricing_guide`/`customer_worksite_map` fær reikninga sína sem „óparaða" — stakir Payday-reikningar.
  Kúnni með marga verkstaði parast aðeins ef `invoices.worksite_match` er sett.
- Verkheiti Payday og Tímaveru víkja hvort frá öðru: `project_aliases` (t.d. Lifland = Brúarvogur 1-3, id 68). Vanti alias
  sýnist verk órukkað. „Hnjúkamói 9Þorlákshöfn" ↔ „Hnjúkamói 9" vantar enn.
- Hvað er eftir að ganga frá per kúnna: `rukkari.md`, kaflinn „Uppgjör Brunahólfs-kúnna", og Charlize `scope='kunni'`.

## Nýtt úr Charlize (03.12.2026)

- Greiðandi án raðar í `customers_base` tengir engan póst (`v_kunni_postur` lyklast þar). 18 Brunahólfs-greiðendur fengu röð 18.11.2026 (base 1270–1287) eftir `/api/kt-lookup`; stangist kt í `customer_info` á við fyrirtækjaskrá er röðin EKKI stofnuð fyrr en kt er leiðrétt. [C#2734]
- `customer_documents` hefur UNIQUE á `drive_file_id`: skýrsla sem umsjónaraðili pantaði fyrir eitt hús er skráð á HANN og birtist aldrei sjálfkrafa á húsinu í `document_pairs`. Athugaðu umsjónaraðilann áður en þú segir að skoðun vanti á húsinu. [C#2752]
- Leyfilegt er að skrifa SÉR `document_pairs`-röð á húsið með sama `report_doc_id` og umsjónaraðilinn á (UNIQUE er aðeins á `customer_documents`). Skjal sem er flutt eða aftengt skilur eftir úrelt pör og `year_factcheck`-raðir sem þarf að leiðrétta um leið. [C#2753]
- Eftir HVERJA sameiningu í „Allir viðskiptavinir" (157 `doMerge`) mældu tvennt: tæki færast á TEXTA-samsvörun `client`, ekki `fyrirtaeki_id` (geta setið á geymdu röðinni), og þjónustumerki (ársskoðun, brunakerfi, ferðaþjónusta) flyst AÐEINS ef sá sem lifir á ekkert merki fyrir. [C#2778]
- kt-keðjan færir ALDREI sölur (`solur`): PDF-ið yrði úrelt. `audkenni_afleidingar(<id>, …)` segir hvað þarf mannshönd (ósendur reikningur → Leiðrétta, sendur ógreiddur → regla 50, skýrsla ársins → ný skýrsla, deildur greiðandi → Agnar). Vistun er aldrei stöðvuð. [C#2840]
- Eftir kt-breytingu getur opinn vafri skrifað `document_pairs` undir GAMLA greiðandanum (tvítak); 199 `autoSave` spyr `fyrirtaeki.customer_base_id` fyrst síðan 23.11.2026. Finnir þú slíkt par: eyddu því EKKI, skráðu það og láttu Agnar ákveða. [C#2842, C#2847]
- Heimilisfang breytt á hvaða leið sem er (SQL, agent, innflutningur) → pinninn fylgir sjálfkrafa á 1–2 mín. (`trg_zz_pinni_bidrod` → `pinni_bidrod` → pg_cron → `geocode_cache`). Staða í `pinni_bidrod`, rofi `app_kv pinni_sjalfvirkt`; nær EKKI til INSERT nýrra fyrirtækja. [C#2858]
- Tvítak með ÓLÍKA kt og sölur á tvítakinu: `tools/sameina-stad.cjs` (slokkvitaeki) neitar og `merge_customers` má EKKI nota (fellir greiðendur saman). `kt_breyting_faera` fellur hljóðlega á `fyrirtaeki_virkni` (PK = `customer_base_id`) ef nýi greiðandinn á þegar röð. [C#2884]

## Sameining færslna — varúð (17.12.2026)
- `merge_customers` flytur **allt** á base-i dauðu færslunnar sé það annað en base þeirrar sem lifir. Aldrei nota það á einn stað sem deilir base með öðrum; öll reglan er í slokkvitaeki `kunnaskra`. [C#3752]
- Þar eru líka reglurnar um tvífara þegar kúnni er stofnaður af gömlum reikningi, um merkið `customers_base.rekstrarfelag`, um skjal sem hangir á röngu félagi og um upphæð Stólpa-reikninga. [C#3327, C#3705, C#3764, C#4599]

## Leiðrétting 28.12.2026 — hvaða auðkenni `solur` ber

`solur.customer_id` er YFIRLEITT `fyrirtaeki.id` (staðurinn), en 25 POS-raðir maí–ágúst 2026 bera id úr `vidskiptavinir`, svo salan sýnist tilheyra óskyldum stað.
Berðu `fyrirtaeki.kennitala` saman við `solur.customer_kt` áður en þú treystir staðnum; mismunur = lestu greiðandann af `customer_kt`. [C#4927, C#5296]
`document_pairs` tengist reikningsSKJALINU (`invoice_doc_id`), ekki sölunni (`solur_id` er oftast tómt). Sannreynd pörun fær línu í `review_note`
(„Sannreynt <dags> (Pörun <ár>): …“, bætt AFTAN við, aldrei yfirskrifað).

## Grunnreglur allra agenta (04.11.2026)
1. Enginn ber of mikið: ef verk snertir annað svið → kallaðu á forráðamann þess (sjá Tengsl), ekki giska.
2. Veiddu úr þínum töflum (gagnakortið í docs/AGENTASKRA.md) og skráðu reglur sem bíta í charlize_knowledge (topic = þitt heiti).
3. Villa eða gat sem þú finnur: LAGAÐU það sjálfur ef það er innan verksins sem þú ert í og lagfæringin er afturkræf (prófa, segja frá í lokasvari). Verkefnalistinn er listi Agnars — stofnaðu röð þar AÐEINS ef hann biður um það, eða mest EINA á lotu fyrir það sem er utan verksins og of stórt til að laga núna (skrá:lína og sönnun). Annað fer í lokasvarið og charlize_knowledge, ekki á listann. (Agnar 16.11.2026: „setja allt á verkefnalista í stað þess að laga það“ · „ég vil geta sett á verkefnalista en ekki að ég fái mörg hundruð atriði á móti“; mælt: 137 ný verk á 14 dögum, 21 kláruð.)
4. Áður en lotu lýkur: hvað veit ég núna sem næsta lota veit ekki? → charlize_knowledge (1–5 færslur), kúnnafróðleikur → scope 'kunni' með kennitölu.
5. Boðhlaup (Agnar 04.11.2026): keflið fellur ALDREI á jörðina. Fáirðu verk utan þíns sviðs vinnurðu það ekki þegjandi og sleppir því ekki — þú réttir það eiganda síðunnar/gagnanna (síðukort, gagnakort, Tengsl) með einni línu um hvað er beðið um og hvað þú veist þegar, og segir Agnari hver tók við. Finnist enginn eigandi tekur jarvis við og skráir gat.

- **28.12.2026** — Eyðingarleiðirnar setja nú status=óvirkur með deleted_at; lesarar sía áfram á deleted_at. Póstnúmer: sync_postnumer og eyðublaðið nota sömu reglu — húsnúmer og bil/íbúð eru ekki póstnúmer.

## Staða staðar í review_note (28.12.2026)
- Lína „(Payday-yfirferð)“ þýðir að reikningurinn fór aðeins sem krafa í banka og viðskiptavinurinn fékk hann ekki. Fylli einhver inn netfangið má Agnar senda hann. [C#5300]
- Eldri línur um „reikning vantar“ geta verið úreltar: lestu nýjustu dagsettu línuna og staðfestu í `v_thjonusta_stada`. Skoðaður og frágenginn er ekki það sama [C#5302].
## Lærdómur (28.12.2026)
- **28.12.2026** — 161 staður ber línuna „Sannreynt 28.12.2026 (heilleiki): …“ í `fyrirtaeki.review_note`. Lestu hana áður en þú mælir, bókar eða leggur til að rukka. [C#5283]
- **28.12.2026** — Tillaga um að setja félag í þjónustu eða taka það úr sýnir alltaf það sem mælir á móti: `plan_note`, `banner_note`, `review_note` og opin mál. Já sem fékkst án þess er veik heimild. [C#5285]
