# Tekjutengingarkort — hvaða síða sýnir hvað, og hvað á (og á EKKI) að stemma

Skrifað 13.12.2026 eftir "algjöra finance accounting audit" (beiðni Agnars #85–88): farið yfir allar
samtalstölur á slokkvitaeki.netlify.app og brunaholf.netlify.app, og í leiðinni byggt
`_tekjulidir-stolpi.cjs` (ný tenging sem lætur "Tekjuliðir Slökkvitækis" sýna Stólpa-gögn fyrir mánuði
fyrir T.SL_FRA). Tilgangur þessarar skrár: næsta lota sem spyr "stemmir þetta við hitt" eigi EKKI að
þurfa að rekja kóðann frá grunni aftur — kortið hér segir hvar hver tala kemur frá og af hverju tvær
tölur sem LÍTA ÚT fyrir að vera sama hlutur mega vera ólíkar.

**Regla núll: ALDREI gera ráð fyrir að tvær síður sem nefna "tekjur" eigi að sýna sömu tölu.** Þær
mæla oft mismunandi HLUTI (unnið vs reikningsfært vs greitt, með vsk vs án, núverandi mánuður vs
heilt ár, appgögn vs Stólpa-arfleifð). Kortið hér segir hvenær það er viljandi og hvenær það er villa.

## Slökkvitæki — tvær ALDUR-lög af gögnum, aldrei blandað í einni röð

| Lag | Tímabil | Taflan | Athugasemd |
|---|---|---|---|
| **Appið** | `created_at >= T.SL_FRA` (`_tekjur.cjs`, nú `'2026-05'` — yfirtökudagur 04.05.2026) | `solur` (`status`, `credit_of`, `upphaed_an_vsk`, línur) | Eina heimildin sem hefur línu-sundurliðun OG verkstæðis-/skoðunarmánaðar-tímasetningu (`_unnid-sl.cjs`). |
| **Stólpi (fyrri eigandi)** | Allt FYRIR `T.SL_FRA` (2020 til og með apríl 2026) | `stolpi_reikningar` (`reikn_nr`, `dags`, `upphaed` **MEÐ vsk**) + `reikningslinur` (línur, **ÁN vsk**, lesnar línu-fyrir-línu af `hledsluaaetlun.html`-vélinni, sannreynt fjöldi×verð×afsláttur=upphæð) | Tvær aðskildar töflur sem þarf að JOINA á reikningsnúmeri (`regexp_replace(...,'[^0-9]','','g')` á báðum hliðum — tölustafir einir ráða samsvörun, vagna kt forskeyti á stökum reikningum). |

**Hvaða síða les hvort lagið:**

| Síða / fall | Appið (`solur`) | Stólpi | Með vsk eða án | Tímabil sem sést |
|---|---|---|---|---|
| **Tekjuliðir Slökkvitækis** (`slokkvitaeki/netlify/functions/tekjulidir.cjs` → `_tekjulidir.cjs` + **`_tekjulidir-stolpi.cjs`** frá 13.12.2026) | já | **já, nú** (`v_tekjulidir_stolpi_linur`, línu-fyrir-línu, ÁN vsk) | án vsk | ALLT — 2020 til í dag |
| **Rekstur-yfirlit / "Hvernig gengur reksturinn?"** (`rekstur-yfirlit.cjs` → `_tekjulidir.cjs` BEINT) | já | **NEI** | án vsk | Aðeins eftir T.SL_FRA — eldri mánuðir sýna einfaldlega ekkert |
| **Tekjur í beinni** (`tekjur-beint.cjs`) | já | **NEI** (`fra = T.SL_FRA + '-01'` fast kóðað) | án vsk | Aðeins eftir T.SL_FRA |
| **Yfirsýnarröndin (523)** (`js/patches/523-yfirsyn-rond.js`) | já, gegnum `/api/rekstur-yfirlit` | **NEI** (sama leið og rekstur-yfirlit) | án vsk | Aðeins LÍÐANDI mánuður — snertir Stólpa-gapið aldrei (er alltaf eftir T.SL_FRA) |
| **Rekstrarskýrsla "Árið"-flipi** (brunaholf `_rekstur.js` fn `arid()`) | já (`sl.tekjur`) | **já, alltaf** (eigin, einfaldari leið: `g.stolpi` = `stolpi_reikningar.upphaed ÷ 1,24`, EKKI línu-lesið) | MEÐ vsk deilt niður í án vsk (1,24) | ALLT ár fyrir ár |
| **Bókhald → Tekjur/Árið** (`bok-tekjur.js`/`bok-yfirlit.js`) | já | já, sama `÷1,24`-regla og Rekstrarskýrslan | án vsk | ALLT |

**Lykilatriði: TVÆR ólíkar Stólpi-leiðir eru til, viljandi, og þær EIGA EKKI alltaf að sýna sömu tölu
fyrir sama mánuð fyrr en hleðsluáætlun-lesturinn er fullklár:**

1. **Rekstrarskýrsla/Bókhald-leiðin** (`g.stolpi`, `_rekstur.js:478-510`): les `stolpi_reikningar.upphaed`
   BEINT, ein tala per reikningur, deilt með 1,24. **Heildstæð samstundis** — sýnir réttu heildartöluna
   fyrir hvern mánuð óháð því hvort reikningslinur er lesið. Getur EKKI sundurliða í 16-flokka-kerfið
   (engar línur), aðeins heild + `tegund_solu`-flokkun (`v_stolpi_tegund`, 4 flokkar).
2. **Tekjuliðir-leiðin** (`v_tekjulidir_stolpi_linur` → `_tekjulidir-stolpi.cjs`, byggt 13.12.2026): les
   `reikningslinur` (línu-sundurliðun fyrir 16-flokka-kerfið), sem er AÐEINS til fyrir reikninga sem
   hleðsluáætlun-vélin er **búin að lesa**. Mælt 13.12.2026: 4.407 af 4.420 reikningum lesnir (99,7 %),
   13 PDF læsast ekki sjálfvirkt (þurfa handvirkt). Þessi leið er því alltaf ≤ Rekstrarskýrslunnar tölu
   fyrir sama mánuð, og nálgast hana eftir því sem fleiri PDF lesast.
   - `tekjulidir.cjs` svarar þessu með reitnum **`stolpi_fyrirvari`** (null þegar samruninn klúðrast ekki) —
     EKKI villa, bara "þessi tala er ekki 100 % heildstæð enn".
   - Fín-flokkunin í 16 kerfin er GRÓFARI fyrir Stólpa-mánuði: engin vörulista-pörun er til, svo "03 Ný
     slökkvitæki"/"10 Reykskynjarar" ná ekki Stólpa-sölum (þær lenda í 04/15). Heildartalan er alltaf rétt —
     aðeins undirflokkun er gróf. Sama gildir "kerfi→05"-þvingunina: hún er núna ÓVIRK (view einfaldað fyrir
     afköst 13.12.2026, sjá sql/2026-12-13_v_tekjulidir_stolpi_linur.sql) — ekki treysta athugasemdum í
     `_tekjulidir-stolpi.cjs` sem gefa annað í skyn án að lesa viewið sjálft fyrst.

## Brunahólf — EIN uppspretta, tvær framsetningar (sjálfprófandi)

`tekjulidir-bh.js` (verkstaður×mánuður sundurliðun) kallar BEINT á sömu föll úr `_rekstur.js`
(`R.verkstadir()`/`R.brunaholf()`) sem Rekstrarskýrslan notar — EKKI tvöfalt kóðað. Fallið ber sjálft
innbyggða krossathugun (`unnid_stemmir`, `greitt_stemmir`, þol <0,01–1 kr) á HVERJU kalli. Finnist
`stemmir: false` einhvern tímann er það alvöru villa, ekki hönnunarmunur — ekki afsaka það með
"tímabilamunur" eins og Slökkvitækis-hliðin.

## Kröfur/ógreitt — ÞRJÁR skilgreiningar, ein þeirra ólagfærð (mælt 13.12.2026)

| Síða | Skilgreinir "útistandandi/ógreitt" sem | Útilokar Payday DRAFT? |
|---|---|---|
| **Kröfu yfirlit** (nýrri, `krofu-yfirlit-bru.js` + `_krofu-flokkun.js`) | tier1/tier2 úr Payday+solur samstillt | **já** |
| **Fjármála-yfirlit** (`fjarmal-yfirlit.js`) | sækir "Ósent" BEINT úr `krofu-yfirlit-bru` tier2 (ekki endurreiknað — regla frá 11.09.2026 sem kom í veg fyrir fyrra frávik) | já (fær það frítt frá bru) |
| **"Kröfur & Tekjur"** (eldri flipi, `krofur-yfirlit.js`) | eigin `/api/krofur-yfirlit?year=` | **NEI — ólagfærð villa, fundin 13.12.2026, ekki löguð enn** |

Ósend Payday-drög TELJAST RANGLEGA sem skuld á eldri flipanum. Lagfæring (ekki framkvæmd): sama
DRAFT-útilokun og `_krofu-flokkun.js`, eða sameina flipann við `krofu-yfirlit-bru`. Biður ákvörðunar Agnars/bókara.

## Alvöru villur sem fundust og voru LAGFÆRÐAR 13.12.2026 (ekki bara hönnunarmunur)

1. **Tímamörk-sprengja á `/api/tekjulidir`.** Tveir óháðir Supabase-lestrar, hvor með eigið 7s
   AbortSignal-tímamark, keyrðu í RÖÐ í fyrstu útgáfunni — versta tilfellið (allt að 13s) hefði sprengt
   Netlify-fallsins 10s hörðu mörk með 502 fyrir ALLA síðuna, ekki bara Stólpa-hlutann. Lagað: lesnir
   samhliða (`Promise.allSettled`) — versta tilfellið núna max(≈7s,≈7s), ekki summa.
   **Óleyst, þekkt, út fyrir þessa síðu (greint 13.12.2026, ekki staðfest hvenær það lagast):**
   `v_tekjulidir_stolpi_linur` tímist oft út (>7s) gegnum PostgREST í lifandi köllum, þótt sama fyrirspurn
   mælist á 49 ms í beinu SQL (líka keyrt `set role service_role` — sama og lifandi kallið notar). Þrjár
   skýringar ÚTILOKAÐAR með mælingu: ekki tengjasafns-mettun (sama hægagangur í röð og samhliða), ekki RLS
   (service_role er bypassrls), ekki fjarlægð (Netlify "dub" = Supabase "eu-west-1"). Ályktun: orsökin er í
   Supabase-hliðinni (PostgREST/Supavisor tengslasafn) undir álagi frá kerfinu í HEILD, ekki í þessari
   fyrirspurn — ekkert sem þessi síða eða þessi síðustu geta lagað. Sjáist þetta aftur: ekki eyða tíma í að
   kenna fyrirspurninni um, mæla heldur `set role service_role; explain analyze ...` fyrst (sjá hér að ofan)
   — ef það er fljótt er sökudólgurinn PostgREST-lagið, ekki kóðinn.
2. **`stemmir`-þolið skalaðist óvart með fjölda mánaða** (30 kr → 30×N kr) í fyrstu útgáfu samrunans —
   veikti sjálfstjárnið fyrir ALLA mánuði, ekki bara nýju Stólpa-mánuðina. Leiðrétt aftur í fastann 30 kr
   sem `_tekjulidir.cjs` notar alls staðar annars staðar.
3. **Nýr Supabase-lestur án tímamarks** — `_tekjulidir-stolpi.cjs` átti upphaflega eigin afrit af
   `sb`/`sbOll` ÁN 7s-tímamarksins sem `_sl-lestur.cjs` (sem það stælir) hefur. Endurnotar nú
   `_sl-lestur.cjs`'s `sb`/`timeoutInit` beint.
4. **Síðuskipting á ótraustum röðunardálki** — `reikn_nr` er EKKI einkvæmt í `v_tekjulidir_stolpi_linur`
   (margar línur per reikningur); `limit`/`offset`-síðuskipting á þeim dálki meðan hleðsluáætlun-lesturinn
   skrifar samtímis gat skilið línu eftir eða tvítekið hana. Lagað: eitt nógu stórt `limit` í einni sókn
   (viewið er dagsetningarbundið, nokkur þúsund raðir í hæsta falli — sjá `sql/2026-12-13_v_tekjulidir_stolpi_linur.sql`).

## Gátlisti fyrir næstu lotu sem spyr "stemmir þetta"

1. **Hvaða tímabil?** Fyrir/eftir T.SL_FRA breytir því hvort Stólpi kemur við sögu yfirhöfuð.
2. **Með eða án vsk?** Rekstrarskýrsla/Bókhald sýna oft MEÐ vsk; Tekjuliðir/appgögn eru alltaf ÁN vsk.
3. **Er annar hvor aðilinn búinn (ekki enn heildstæður)?** `stolpi_fyrirvari` á Tekjuliðum segir það
   berum orðum — treystu því reit, ekki giskaðu á hvort lestur er kláraður.
4. **Er þetta sama FYRIRBÆRIÐ?** "Unnið" ≠ "reikningsfært" ≠ "greitt" ≠ "útistandandi" — fjögur ólík
   hugtök sem allar fjórar birtast á einhverri síðu með orðinu "tekjur" eða "krafa" í titlinum.
5. Finnist alvöru misræmi (ekki hönnunarmunur af liðum 1–4): skrá það í `charlize_knowledge`
   (`topic='endurskodandi'`) OG hér í "Lærdómur"-kaflanum í `endurskodandi.md`, með dagsetningu og mælingu —
   ekki bara "þetta er rangt", heldur skrá:lína og tölurnar tvær sem stangast á.
