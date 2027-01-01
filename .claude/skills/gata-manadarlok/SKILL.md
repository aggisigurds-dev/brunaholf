---
name: gata-manadarlok
description: >
  Mánaðarlok gata-verkanna tveggja — Landsspítalinn (NLSH, ÞG verktakar) og Heklureitur
  (Framkvæmdafélagið Laugavegur) — í Gerð reikninga: hvaða gluggi, hvaða mánuður, hvernig
  lokatölur verða að drögum og PDF, hvað er frosið og hvar 5% geymsluféð fer. Notaðu þegar
  Agnar segir „loka mánuðinum", „Efnislisti NLSH", „Landsspítalinn september", „Heklureitur
  göt", „lokastaðan", „setja stöðuna inn", „sendi reikning fyrir mismuninum", eða þegar
  NLSH/Heklureits-gluggi opnast læstur, á röngum mánuði eða með 0 kr.
---
<!-- skipun-alls-stadar -->

# Mánaðarlok gata-verka (NLSH + Heklureitur)

Hvorugt verkið rukkast eftir Tímaveru. **Dýpri þekking (verð, reglur, saga): agent `bokari`**
(kaflarnir „NLSH" og „Heklureitur"). Minni: `project-nlsh-skyrsla`, `project-heklureitur-efnislisti`.
**Claude stofnar aldrei né sendir reikning** — vistar drög og PDF þegar Agnar biður um það. Hann ýtir sjálfur á „Senda í Payday“.

**„Loka mánuðinum“ í einni setningu (01.01.2027):** sú beiðni er heimild fyrir skrefum 1–5 hér að neðan OG undirbúningnum í
„Síðasta skrefið: í Payday“. Kláraðu allt sem þú getur mælt og safnaðu spurningunum í EITT skeyti (það sem aðeins Agnar veit: hvort
umdeild lokun teljist, texti á reikning). Segðu svo hvar hann ýtir. Sé fyrsti opni mánuðurinn sá sem er í gangi núna er hann ekki liðinn:
segðu að síðasti mánuður sé þegar frosinn og hvað er komið í þennan, en lokaðu honum ekki.

## NLSH — Efnislisti · NLSH

**Hvar:** Gerð reikninga → Landsspitalinn (`[data-gr-gata="Landsspitalinn"]`) →
`openNlshEfnislisti(name, monthArg)` í index.html. Sami gluggi opnast úr Kröfu yfirliti
(📄 Efnisl.) og úr Tilbúnum reikningum (Prenta á NLSH-drögum → `printSavedInvoice`).

**Reglurnar sem mega aldrei brotna:**
1. **Sendur mánuður er FROSINN.** `nlsh_manadarlok.fryst_at` sett → glugginn læsir reitum,
   POST á mánuðinn skilar 409. Frosnir mánuðir eru ALDREI endurreiknaðir eftir reglu — senda
   blaðið vék frá reglunni í 5 mánuðum. Leiðrétting fer í NÆSTA mánuð sem mismunur.
2. **Opinn mánuður (regla Agnars 04.12.2026):** Δ = STAÐAN NÚNA í Ajour − staðan á síðasta efnislista, og lína lækkar aldrei
   af sjálfu sér. Reglan öll, föstu leiðréttingarnar og metrarnir í 2.11 eru í agentinum `dr-house`, reikningurinn í
   `_nlsh-model.js`. Heilar = Δ × ½, nema liðir sem teljast fullir (1=1; `studull`, gildisdagar í `dr-house`). Upphæð Heild = Σ frosnir mánuðir + þessi.
   (leiðrétt 24.12.2026: hér stóð „Δ = lokatala − lokatala síðasta mánaðar“ og „nema gólf/hæðarskil 1.x“)
3. **`teknar_fram`:** sé lokatala vistuð eftir mánaðamót (staðan „í dag", eins og september
   07.10) geymir fallið per verklið `min(lokatala − tillaga, Ajour eftir mánaðamót)`. Frádrátturinn í næsta mánuði gildir aðeins þar
   sem gamla reglan gildir (opinn mánuður á undan sendum); nýja reglan ber stöðuna saman og tvítelur ekki.
   Venjuleg vistun gefur 0. (leiðrétt 24.12.2026: hér stóð að næsti mánuður drægi það alltaf frá nýjum lokunum)
4. **5% geymslufé (ekki afsláttur) er dregið frá í Payday, ekki í drögunum.** Hver NLSH-reikningur síðan í apríl =
   Efnislisti × 0,95 (ágúst 6.435.896 → R-370 6.114.101). Drög og Kröfu yfirlit sýna upphæð
   FYRIR afslátt — ekki „leiðrétta" það nema Agnar ákveði annað (borðmál #1131).
5. **Sjálfvirk frysting:** drög mánaðarins send (payday_invoice_id / invoiced) með
   `nlsh:true`-línum → frystast við næsta GET. Annars „🔒 Festa" (`#nle-frysta`,
   POST `{action:'frysta', month}`) — birtist þegar reikningur er sendur en mánuður ófestur.
   **Lagað 16.12.2026:** frystingin notar líka tengiregluna úr Kröfu yfirliti (`K.sjalfvirkTenging`), svo
   mánuður sem bókarinn rukkaði beint í Payday (engin `payday_invoice_id` á drögunum) frystist við næsta GET.
   Endurgerður reikningur (önnur upphæð en drögin) frystir ekkert — þá bera saman og „🔒 Festa".

**Skrefin (þegar Agnar biður):**
1. Opna gluggann. Hann velur sjálfur **fyrsta ófrosna mánuðinn** (`autoMan`) — síðumánuður
   skiptir ekki máli. Mánaðarval: `#nle-man`.
2. Reitirnir `#nle-in-N` sýna lokatölu (eða tillögu = staðan núna í Ajour með leiðréttingu línunnar). „Tillaga"
   (`#nle-tillaga`) fyllir tillögurnar. 📐 `#nle-metrar` = 2.11 í metrum, úr metraskrá stokka og ummálum skráninga.
   (leiðrétt 24.12.2026: hér stóð „fyrri staða + Ajour“ og „3 skráningar ólæsilegar“)
3. **Vista** (`#nle-save`) → POST `/api/nlsh-stada` (lokatölur) + drög „Landsspitalinn"
   (ÞG verktakar ehf. 581198-2569, `discount_pct: 0`, línur `{nlsh:true, verk_nr, qty: heilar…}`).
   Hausinn `#nle-hd-status` sýnir „staða vistuð dd/mm HH:MM".
4. **PDF** (`#nle-pdf`) → `drawNlshEfnislistiPage` (liggjandi A4): heilar per fyrri mánuð,
   st./heil. mánaðarins, Heildar lokanir, Upphæð heild, mánaðarupphæð. Hakið „Fyrri mánuðir:
   aðeins heilar" (`#nle-baraheil`, sjálfgefið á) felur st.-dálka fyrri mánaða.
5. Staðfesta í Kröfu yfirliti: línan `draftinv|Landsspitalinn|<mán>` með PDF-hlekk, og
   **engin** „Tími eftir" fyrir sama mánuð (1c35343: drög → aðeins viðbót, lykill `nlsh-vidbot|<mán>`).

**Lyklagildra:** drögin heita „Landsspitalinn" (án broddstafs), þrep-3 línan „Landsspítalinn".
Mátaðu verkstaðinn með `/landssp|nlsh/i`, aldrei stafsetningu.

**Lærdómur 05.–10.11.2026 (lotan um 11560/8833):**
- **Ajour-afritið fyrst.** Flokkabreyting í Ajour sést ekki í `ajour_registrations` fyrr en
  `node luna-bridge/ajour-nuna.js` hefur keyrt. Skráning með tóman hakalista er ekki Done og telst ekki.
- **Vistun yfirskrifar allar 15 lokatölur.** Tala úr fyrri lotu er úrelt um leið og einhver vistar
  aftur (október: Claude vistaði 06.11, glugginn vistaði aftur 09.11). Lestu `nlsh_manadarlok` og
  drögin áður en þú vitnar í tölu.
- **Án gluggans:** skráðu þig inn sem lotan (uid 10, `CLAUDE.md` „Innskráning lotunnar“) og notaðu sömu köll og `#nle-save` —
  `POST /api/nlsh-stada {month, lines}` og `POST /api/invoice-drafts` með `expected_updated_at`.
  Þurrkeyra, vista, lesa til baka. Aðeins þegar Agnar bað um vistun. (leiðrétt 24.12.2026: hér stóð „Án innskráningar“)
- **2.11 metrar:** tillagan kemur úr metraskrá stokka (sjá `dr-house`). Metrar stakrar skráningar: `POST /api/nlsh-stada {action:'raufar',
  serial_number, metrar, athugasemd, month}`; metrar = (L+L+B+B)/1000. Breytir frosnum mánuðum ekki í reikningi. (leiðrétt 24.12.2026: hér stóð skráningin ein sem
  heimild metranna)
- **Sent PDF aftur:** `efnislisti_documents` (doc_type `efnislisti_pdf`, `public_url`) geymir PDF-ið
  þótt Payday-reikningurinn sé ótengdur drögunum (Heklureitur R-387 ↔ drög #343).

**Uppsafnaður listi á undan Ajour (mælt 28.12.2026, liður 3.1):** áður en mánaðartala er sett, berðu uppsafnað á listanum við fjölda Done í Ajour í dag. Sé listinn hærri: ekkert bætist við, og sláðu töluna ALDREI inn óbreytta — bilið vistast og hver ný klárun rukkast ofan á, líka þær sem þegar eru rukkaðar. Láttu tillögu gluggans standa: kerfið
heldur línunni í 0 þar til Ajour er komið fram úr listanum (regla Agnars 26. og 31.12.2026) og ekkert þarf að spyrja um það. Segðu honum aðeins hve
stórt bilið er. Hálft eða fullt verð á skráningu í 3.1 er óákveðið; kerfið reiknar hálft, og því er ekki breytt án orða hans. (leiðrétt 01.01.2027:
hér stóð „Berðu undir Agnar“)

**Hvar mánuðurinn endar (Agnar 04.12.2026, „skipta mánuðum“):** „staðan núna“ telur allt sem er klárað, en lokanir sem Ajour dagsetur EFTIR mánaðamót
fara sjálfkrafa á næsta mánuð (`seinniUnnid` í `nlsh-stada.js`). Ekki draga þær frá í höndunum.

## Síðasta skrefið: í Payday (bæði verkin, síðan 31.12.2026)

Kröfu yfirlit → línan → **„Senda í Payday“** (`js/payday-senda.js` glugginn, `payday-senda.js` fallið: `athuga` stofnar ekkert,
`stofna` býr til drög eða sendir). Leiðin er raunprófuð; enginn handsláttur í Payday lengur. Nánar: skill `krofuyfirlit`.

1. **Undirbúningur lotunnar:** drögin vistuð og lesin til baka, PDF-ið rétt, og texti sem á að sjást á reikningnum („Vegna …“, t.d.
   hvaða bil eða hús) í `invoice_drafts.tilvisun` ÁÐUR en glugginn er opnaður. Keyrðu `athuga` og berðu upphæðina saman við drögin.
   Sami texti verður líka tilvísun (reference) reikningsins og kemur Í STAÐ skráða heitisins: nefndu alltaf verkið líka
   („Landsspítalinn, bil 101“, ekki aðeins „bil 101“). „Tilbúið í Payday“ = drög vistuð í hubbnum, ekki drög í Payday.
   PDF efnislistans á að standa hakað undir fylgiskjölum í glugganum; standi þar „Ekkert vistað PDF“ þarf að búa það til fyrst.
2. **5 % geymslufé:** `customer_worksite_map.retention_pct`. Sendingin dregur það frá sjálf: drögin = full upphæð, reikningur = × 0,95.
   Lækkaðu aldrei drögin sjálf, þá dregst það tvisvar frá. Sé geymslufé óskráð stöðvast Landspítalinn
   alveg; önnur verk fá aðeins drög ef síðasti tengdi reikningur var undir 98 % af drögunum sínum, annars má senda. Óskráð þýðir því
   ekki öruggt: berðu saman við síðasta reikning.
3. **Gjalddagi og eindagi** koma úr `customer_worksite_map` (`gjalddagi_dagur`, `eindagi_dagar`): Landspítalinn 20. mánaðarins á eftir
   og eindagi 3 dögum síðar; annars 7 dagar og 3 í viðbót. Sé skráði dagurinn liðinn verður gjalddagi dagurinn í dag. Ekki spyrja Agnar um þetta aftur.
4. **Agnar ýtir.** Þú stofnar hvorki drög í Payday né sendir.
5. **Eftir að hann ýtti:** lestu reikninginn til baka úr Payday (sendur, upphæð, gjalddagi) og, á Landspítalanum, að mánuðurinn sé
   frosinn (`nlsh_manadarlok.fryst_at`; drög í Payday frysta ekki, aðeins sendur eða greiddur reikningur). Heklureitur á enga frystingu: þar
   nægir sendi reikningurinn. Þá fyrst er mánuðurinn búinn.

## Heklureitur — Efnislisti · göt

**Hvar:** Gerð reikninga → Heklu reitur → 🧾 Efnislisti · göt → `openHeklureitur(name, monthArg)`.
Kláraðar Ajour-skráningar (`registration_status='Done'`) × eigin verðskrá
(`hole_size_rates` scope='heklureitur'). Engir tímar, ekkert efni.

1. **Glugginn á eigið mánaðarval `#hk-man`.** Drögin eru `DRAFTS[ws|mánuður gluggans]` — ALDREI
   `draftFor` (hann les mánuð síðunnar). Gildran 06.10: síðan á ágúst → 0 kr drög #338.
2. Mánuður án kláraðra gata → glugginn hoppar á síðasta heila mánuð.
3. Ókláraðar skráningar sjást sem viðvörun — Agnar bætir við handvirkt (`#hk-add-sel`) ef þær eiga
   að rukkast. **Flokkar utan verðskrár** („Gat Ø1210-1300", „Gat Ø1700-1799") fara SJÁLFKRAFA á bilið sem
   miðja flokksins lendir í (gata-uppgjor `samraemt`, 9253efc, 02.11.2026) og sjást sem „Fært á verðskrárbil".
   **Hak „Rukka staðfestingu brunalokana"** (`#hk-stadf`): GR_STADF 20.000 án vsk → `invoice_drafts.stadfesting`,
   í samtölu, forskoðun og PDF; hakið man sig eftir drögunum.
4. Vista (`#hk-save`) → drög „Heklu reitur" (gat-línur `gat:true`, `materials_total` 0,
   `fixed_total` = samtala) · PDF `#hk-pdf`.
   **Ósend Heklureits-drög telja sjálf úr Ajour** (04.12.2026): `drog-timar-background` → `_gata-drog.js` á 2 tíma
   fresti uppfærir þau, líka eftir mánaðamót, og stofnar drög mánaðar sem á kláruð göt en enga röð. Reglan um magn er í
   `_gata-magn.js` (handvirk leiðrétting helst). Ósnert: send, reikningsfærð, Payday-tengd, falin og 🔒-merkt drög.
   Seinkomin göt þegar reikningsfærðra mánaða teljast EKKI sjálf — mæla í 4b. Eigi þau að fara á opin drög: hækka
   magn sömu stærðar OG skrá fjöldann í `flutt` á gatalínunni (annars getur talningin gleypt þau þegar ókláruð göt
   mánaðarins klárast), og nefna þau í `notes` drögunum.
5. Ajour-raðirnar koma frá luna-bridge `ajour-yfirlit.js syncVerkefnaRadir`. Skrifstofuvélin skráir sig inn í Ajour sjálf síðan
   19.10.2026; bregðist það verða tölurnar gamlar: `retry-ajour-login.bat` á vélinni, sjá `gagnaleidslur`. (leiðrétt 24.12.2026: hér
   stóð aðeins handvirka leiðin)

## Áður en þú segir „klárt"
Prófaðu í gegnum viðmótið með skill `vidmotsprof` — líka með síðuna stillta á ANNAN mánuð en
gluggann. Raunvistun aðeins þegar Agnar bað um hana; PDF-ið sent honum (SendUserFile).
