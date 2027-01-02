# Agentaskrá

Kanónísk skrá yfir sérfræðinga og skills sem liggja **á diski í git**. Byggð 31.08.2026 af skrám í `slokkvitaeki`, `brunaholf` og `kjarni`. Claude-artifactið „Agentaskráin" var **ekki** synchað: lota opnaði parent-möppu og hlóð **0 af 23** agentum.

**Regla:** ein staðreynd, einn staður. Heimaskráin er í dálkinum Heim. Kjarni á afrit, ekki frumrit. **Engin fjórða kópia** í parent `.claude/agents` (sú mappa er ekki til og á ekki að verða til).

Opnaðu **repo-rótina** (`slokkvitaeki` eða `brunaholf`), ekki parent-möppuna. Annars finnur Claude engar agent-skrár.

Kveikjuorðin í stuttu máli: [`docs/TRIGGERS.md`](TRIGGERS.md). Þetta skjal er nafn, heim, slóð, kveikjur og aldrei-gera.

Teljarinn **153/187** (tilbúið-staða) er **óbreyttur**. Hann er ekki hluti af þessari skrá.

---

## Hvað var úr takti

| Uppspretta | Staða á diski | Vandinn |
|---|---|---|
| Claude-artifact „Agentaskráin" | 0/23 hlaðnir | Cwd var parent-mappa. Artifactið er ekki git. |
| `docs/AGENTASKRA.md` | vantaði | Engin git-heimild fyrir áhöfnina. |
| `docs/TRIGGERS.md` | á diski, **ekki** í `master` | Villuleit-skill vísar hingað; taflan var ócommituð. |
| Jarvis-roster (`brunaholf/jarvis.html` áhöfnin) | 16 HUD-sæti + disk-listi | Uppfært 31.08.2026: HUD sýnir 16 raddir; þar undir 6 agentar án HUD + `villuleit` (hindra klúður). Svið/raddir/KPI-reikningur óbreytt. |
| `kjarni/.claude/agents` | 20 afrit | Afrit (dagsett 20.08.2026), **ekki** heim. Vantar `natalie`, `netvordur`, `elon-musk`. |
| `kjarni/.agents/skills` | 5 **raunveruleg** skills | Ekki stubbar. Platform-tól (schema, shadcn, pgTap, cache). |
| Parent `.claude/agents` | ekki til | Rétt. Ekki búa til. |
| Skill `hindra-kludur` / „hindra klúður" | **ekki á diski** | Leitað í öllum þremur repo. Næsta vörn: `villuleit` + `variant-analysis` + `netvordur`. |

**25 einstök agent-nöfn** á diski (15 skrár í brunaholf + 14 í slokkvitaeki = 29 skrár; `joker`, `kunnaskra`, `natalie` og `rukkari` eru í báðum sem sitthvor heimaskrá). Uppfært 28.10.2026.

**04.11.2026 (Agentakerfið 2.0, fasi 2):** +14 nýir agentar (2 í brunaholf, 9 í slokkvitaeki, 3 í kjarna) og `rambo` + `samthykktir` komnir í töfluna → **39 agentar**. `oryggi` heitir nú Ripley, `framendi` Lara Croft.

**04.11.2026 (fasi 5 — Agentanetið í Jarvis):** `brunaholf/js/agentanet.js` teiknar lag 2 í `jarvis.html`: fullskjás-graf (⛶ á Sérfræðinga-spjaldinu eða `#agentanet`) með Jarvis-kjarnann í miðju → 5 stjórar (`fyrirtaeki · framendi · bord-flettur · kjarni-vefur · rukkari`) → sérfræðingar → 321 síður sem punktar (grænn eigandi · rauður enginn · grár merki), verðir í rönd; smellur lýsir síður agents, tvísmellur opnar Agentaskrána; lifandi yfirlag úr `charlize_sessions` (agent sem var kallaður glóir). Fjögur ný spjöld: **Síðukort** (þekja per vef, „Leggja til eiganda“ → `agent_notes`), **Lotur síðustu 7 daga** (`/api/lotur`, rautt „ólokið minni“ = kt snert án kúnnaminnis), **Göt & tillögur** (router-göt + síður án eiganda), **Minnið** (`/api/charlize-stada`, biðstofa með Samþykkja = `charlize_approve` / Hafna = `rejected`). Eigendur í öðru repói (`sl:`, `bh:`, `skill:`) leysast nú í byggjaranum (`leysaEiganda`) → kjarni 98/98 ✅. Þemað erfist (klassískt/Ragnarök). Útlitið er úr hönnuninni „Agentanetið — Jarvis-mælaborð“ (04.11, HANDOFF): `css/agentanet.css` (tókenar .theme-jarvis/.theme-ragnarok, klasar .pnl .nd .kc .tab .gw .lnk* .li .ttl haldast fyrir Cowork), hringurinn er íhluturinn `js/jarvis-ring.js` + `css/jarvis-ring.css`, sporbaugsuppröðun með hermdri rúmfræði (engin skörun), engin emoji. Tengill af Þjónustuborðinu í appinu: slokkvitaeki patch 493.

---

## 39 agentar

`Heim` = kanóníska skráin. `kj` = afrit í `kjarni/.claude/agents` (stale vs heim). Dual-home: `joker` og `kunnaskra` eiga raunverulega skrá í **báðum** rekstrar-repo (hub vs app).

| Nafn | Roster | Heim | Slóð | Kveikjur | Aldrei |
|---|---|---|---|---|---|
| `jarvis` | 🎩 Jarvis | brunaholf | `.claude/agents/jarvis.md` (kj afrit) | `hver er staðan` · `morgunyfirferð` · `Jarvis` · `hype` · `hvernig gengur` (kafli „Svið yfirlit“ — áður agent `hype`) | Fundin upp tala/dagsetning/nafn. Lestu ekki heilar töflur. |
| `bokari` | 💰 Samantha | brunaholf | `.claude/agents/bokari.md` (kj afrit) | `taxti` · `VSK` · `NLSH` · `uppgjör` · `stemmir tala` · `krafa` (með sala) | Baka afslátt í línu **og** geyma í `afslattur`. Stofna eða senda reikning. |
| `rukkari` | 🦆 Jóakim aðalönd | brunaholf (spegill í slokkvitaeki + ~/.claude/agents) | `.claude/agents/rukkari.md` | `rukka` · `rukkunarmál` · `reikningalota` · `klára reikninga` · `hvað er tilbúið að senda` · `ósent` · `ógreitt` · `útistandandi` | Senda eða skrifa sjálfur í drög, sölur eða Payday. Giska á tölu. Spyrja um það sem stendur í REIKNINGALOTA.md. |
| `sara-organizer` | 🗂️ Sara (pör) | brunaholf | `.claude/agents/sara-organizer.md` (kj afrit) | `para` · `þekja` · `gloppa` · `vantar að rukka` | Giska á pörun. Stofna/breyta reikningi. Senda póst. Sameina rekstrarfélaga-staði. |
| `sara-coworker` | 🗂️ Sara (skýrslur) | slokkvitaeki | `.claude/agents/sara-coworker.md` (kj afrit, styttra) | `skýrsla` · `úttekt` · `fylla skýrslu` | Yfirskrifa texta sem er þegar í reit. Baka afslátt **og** `afslattur`. Segja „vistað" án lesturs til baka. Hengja brunakerfi á úttekt. Sameina staði. |
| `kunnaskra` | ❄️ Charlize | **bæði** | bh `.claude/agents/kunnaskra.md` (hryggurinn) · slokk sama nafn (app-hlið) · kj = bh-afrit | `kennitala` · `kt` · `999999` · `customers_base` · `rekstrarfélag` · `sameina` · `tvítak` · `Tengireglan` · `hits[0]` · `companyForBld` | Sameina staði rekstrarfélags. Giska / núlla `fyrirtaeki_id`. Eyða/skrifa yfir kúnnaröð án Agnars. Rugla `fyrirtaeki_id` við kennitölu. |
| `skjol` | 🎙️ Freeman | brunaholf | `.claude/agents/skjol.md` (kj afrit) | `Drive` · `PDF` · `endurnefna` · `skjal` | Eyða Drive-skrá (`files.delete`). Treysta skráarheiti. Giska á fyrirtæki. |
| `gagnaleidslur` | 🥊 Statham | brunaholf | `.claude/agents/gagnaleidslur.md` (kj afrit, styttra) | `Tímavera` · `Ajour` · `Redder` · `innsog` | Merkja rautt af hráu „cancel". Giska rekstrarfélags-systur. |
| `hradi` | 💥 Willis | brunaholf | `.claude/agents/hradi.md` (kj afrit) | `hraði` · `hægt` · `polling` · `bundle` | Fullyrða um bata án mælingar fyrir og eftir. Hamra á DB á meðan mælt er. |
| `tengingar` | 😤 Samuel L. J. | brunaholf | `.claude/agents/tengingar.md` (kj afrit) | `lykill` · `tengingar` · `gult` · `rautt` | Falskt grænt. Skila lyklum. Setja lykil í kóða eða skjal. |
| `kerfisheilsa` | 🩺 Dr. House | brunaholf | `.claude/agents/kerfisheilsa.md` (kj afrit) | `bilað` · `niðri` · `timeout` · `eitthvað skrítið` | Úrskurða af status-síðu. Afturkalla deploy til að „prófa". |
| `oryggi` | 🔒 Ripley (Sigourney Weaver; áður „Arnold“) | brunaholf | `.claude/agents/oryggi.md` (kj afrit) | `RLS` · `policy` · `lekt` · `anon` · `bucket` | Enable RLS án policy. Lyklar í frontend/repo. |
| `framendi` | 🗺️ Lara Croft *(ekkert HUD-sæti enn)* | brunaholf | `.claude/agents/framendi.md` (kj afrit) | hub-flipi, hvar eitthvað í `index.html` býr | Lesta `index.html` í heilu lagi. |
| `joker` | 🃏 Joker | **bæði** | slokk `.claude/agents/joker.md` (app) · bh sama nafn (hub) · kj = **bh**-afrit (app-útgáfan er lengri) | `útlit` · `sími` · `mobile` · `þröngt` · `endurhanna` | Giska á útlit án skjás. `node deploy.js`. Harður stoppari á Vista. Fara framhjá Stílstjóra. |
| `natalie` | 🌸 Natalie | slokkvitaeki | `.claude/agents/natalie.md` (**ekki** í kjarni) | `stemmir þetta` · `er þetta rétt` · `factcheck` · `farðu yfir árið` · `hvað er satt hérna` | Leiðrétta gögn. Skrifa í `solur` / `uttaeki` / `customer_documents`. „Nokkur tilvik" án töflu. |
| `netvordur` | *(ekkert sæti)* | slokkvitaeki | `.claude/agents/netvordur.md` (**ekki** í kjarni) | `öryggisnet` · `er óhætt` · `brýtur þetta` · `audit-all` | Breyta kóða (úrskurðar SAFE / CUTS-A-WIRE). Persónu-kt í log. |
| `elon-musk` | ⚡ Elon Musk | slokkvitaeki | `.claude/agents/elon-musk.md` + skill sama nafn (**ekki** í kjarni) | `árs` · `ársreitur` · `pera` · `FULLBÚIÐ` · `VANTAR` · `SOURCE` · `FILTER` | Endurstíla `._yr`. Sameina hótel á kt. `hits[0]`. `node deploy.js`. Vista allan Ársskoðun-blob. |
| `prentun` | 🏷️ DeVito | slokkvitaeki | `.claude/agents/prentun.md` (kj afrit) | `prentun` · `QR` · `miði` · `Brother` · `raðnúmer` | Gamla QR-fallback (falskur QR). Geyma QR í dálk. |
| `kort` | 🗺️ Ramsay | slokkvitaeki | `.claude/agents/kort.md` (kj afrit) | `kort` · `pinnar` · `geocode` · `Leaflet` · `kill-dots` | Vektor-merki (á að vera `L.divIcon`). Rugla við `bord-flettur` (síðurnar). |
| `sala-reikningar` | *(ekkert sæti)* | slokkvitaeki | `.claude/agents/sala-reikningar.md` (kj afrit) | `reikningur` · `sala` · `POS` · `Payday` · `dkPlus` · `afsláttur` · `krafa` | Afsláttur á tvo vegu. Blokka Vista. Yfirskrifa úttektartexta. Leiða vottun af tækjalista. |
| `thema` | *(ekkert sæti)* | slokkvitaeki | `.claude/agents/thema.md` (kj afrit) | `þema` · `skinna` · `Brunastál` · `theme.css` | Endurvekja þemaskipti (frosið 17.08.2026) án Agnars. |
| `bord-flettur` | *(ekkert sæti)* | slokkvitaeki | `.claude/agents/bord-flettur.md` (kj afrit, styttra) | `flipi` · `borð` · `nav` · `bílstjóri` · `aksturslisti` · `bakk` | Blanda bakk-lögum (18/276/277). Nota `history.length` fyrir bakk. |
| `adstod` | *(ekkert sæti)* | slokkvitaeki | `.claude/agents/adstod.md` (kj afrit) | `watchlist` · `banner` · `aðstoð` | (Fasi 2 AI-tips er óunninn; ekki lofa honum.) |
| `rambo` | 🪖 Rambo | brunaholf | `.claude/agents/rambo.md` | `er óhætt að keyra` · `forskoða` · `hvað getur farið úrskeiðis` · `áður en ég ýti` · `Rambo` | Framkvæma aðgerðina sjálfur. GO án talinna raða. |
| `odin` | 👁️ Óðinn *(ekkert HUD-sæti)* | slokkvitaeki (frumrit) + brunaholf (afrit) | `.claude/agents/odin.md` · `odin_reglur` · `odin_urskurdir` | `Óðinn` · `kenna Óðni` · `reglubók Óðins` · `augljósar samþykktir` · `fara yfir samþykktirnar` · `fara yfir verkefnalistann` · `vörður tilkynnir` | Veita sjálfum sér heimild. Senda póst, kröfu eða reikning án reglu frá Agnari. Loka máli án mælingar. |
| `samthykktir` | 🕵️ Columbo *(ekkert HUD-sæti)* | slokkvitaeki | `.claude/agents/samthykktir.md` | svör Agnars · `samþykkt` · `Aðalmál` · Þjónustuborð-ákvarðanir | Svara fyrir Agnar. Loka máli án svars hans. |
| `verkstadur` | 🪨 The Rock | brunaholf | `.claude/agents/verkstadur.md` (NÝR 04.11) | `Frá verkstað` · `vettvangsapp` · `Brunaþéttingar-appið` · `field-app` · `efniskostnaður verkstjóra` · `sérkaup` | Breyta verði utan `js/gr-materials.js`. Kostnaður á einingaverk (LSH/Heklureitur). Eyða `field_entries`-röð. |
| `endurskodandi` | 🧮 The Accountant | brunaholf | `.claude/agents/endurskodandi.md` (NÝR 04.11) + `references/endurskodandi/` (5 lög) | `VSK` · `VSK-skýrsla` · `númeraröð` · `kreditreikningur` · `ársreikningur` · `stenst þetta` | Leiðrétta/eyða/kreditfæra sjálfur. Byggja á `payday_invoices_slokk` einni. Skila til Skattsins. |
| `fyrirtaeki` | 🎖️ M (Judi Dench) — stjóri | slokkvitaeki | `.claude/agents/fyrirtaeki.md` (NÝR 04.11) | `fyrirtæki í þjónustu` · `fyrirtækjakort` · `staðan hjá …` · kt/fyrirtækjanafn | Breyta gögnum sjálfur. Giska á `fyrirtaeki_id`. Sameina rekstrarfélags-staði. |
| `postur` | ✉️ Meg Ryan | slokkvitaeki | `.claude/agents/postur.md` (NÝR 04.11) | `póstur` · `nýjustu póstar` · `hvað kom í pósti` · `sækja úr pósti` · `ósvarað` · `svardrög` · `Póstleit` · `brýnt` · `óafgreitt` | Senda póst. Lesa `aggisigurds@gmail.com` (einkapóstur). |
| `anastasia` | ✉️ Anastasia | slokkvitaeki | `.claude/agents/anastasia.md` + skill `anastasia-postsvor` (NÝR 12.12.2026) | `Anastasia` · `póstsvör` · `svara viðskiptavinum` · `hvað liggur á að svara` · `kenna svar` · `senda hreyfingarlista` · `reikningur á aðra kennitölu` |
| `thjonustugatt` | 🛡️ Heimdall | slokkvitaeki | `.claude/agents/thjonustugatt.md` (NÝR 04.11) | `þjónustugátt` · `gátt` · `gatt-admin` · `Tilkynna` · `rýmingaráætlun` · `portal` | Opna gátt/slug/hlekk án lykilorðs. Sýna kúnna gögn annars. |
| `logfraedingur` | ⚖️ Elle Woods | slokkvitaeki | `.claude/agents/logfraedingur.md` (NÝR 04.11) + `references/logfraedingur/` (15 lög) | `lög` · `reglugerð` · `er þetta löglegt` · `fyrning` · `innheimtuviðvörun` · `dráttarvextir` · `persónuvernd` | Giska á greinanúmer/gildistöku. Senda innheimtuviðvörun eða kröfu. |
| `innkaupabokari` | 🔢 Rain Man | slokkvitaeki (undiragent `endurskodandi`) | `.claude/agents/innkaupabokari.md` (NÝR 04.11) | `innkaupareikningur` · `birgjareikningur` · `kvittun` · `kíktu í vasann` · `tvíbókað` · `flokka kostnað` | Bóka/samþykkja án leyfis. Telja `reikningslestur` sem innkaup. Eyða röð í `kostnadur`/`vasinn`. |
| `birgdastjori` | 🤠 Indiana Jones | slokkvitaeki | `.claude/agents/birgdastjori.md` (NÝR 04.11) | `birgðir` · `lager` · `endursala` · `endurrukka` · `keypt fyrir verk` · `innkaupapöntun` · `talning` | Uppfæra birgðir/verð án leyfis. Afslátt birgis á reikning kúnna. |
| `kodafraedingur` | 🖤 Lisbeth Salander | slokkvitaeki | `.claude/agents/kodafraedingur.md` (NÝR 04.11) | `rétta aðferðin` · `kóðarýni` · `patch-mynstur` · `cache-bump` · `tvítak` · `MutationObserver` | Skrifa kóða sjálf eða `node deploy.js`. RÉTT AÐFERÐ án systkinaleitar. |
| `utlitsserfraedingur` | 👠 Miranda Priestly | slokkvitaeki | `.claude/agents/utlitsserfraedingur.md` (NÝR 04.11) | `farðu yfir útlitið` · `kontrast` · `svart á svörtu` · `hvítt á hvítu` · `hlutföll` · `snertiflötur` | Hanna/skrifa CSS sjálf (Joker). SAMÞYKKT án skjáskots í S26 og 412 px. |
| `opp` | 🐜 Ant-Man | slokkvitaeki | `.claude/agents/opp.md` (NÝR 04.11) | `firestarter` · `öpp` · `app-síða` · `zoom` · `skölun` · `of stórt` · `of lítið` · `skipta um síðu` | Blanda bakk-lögum 18/276/277. Fasta haus-/stikuhæð í stað mældrar breytu (353). |
| `kjarni-vefur` | 🕶️ Neo | kjarni | `.claude/agents/kjarni-vefur.md` (NÝR 04.11) | `Kjarni` · `Vercel` · `404 í Kjarna` · `Stjórnstöðin /kjarni` · `kjarni_*` · `tólaskrá` | Deploy án build-prófs. Ný tafla án RLS. |
| `artcraft` | ✂️ Edward Scissorhands | kjarni | `.claude/agents/artcraft.md` (NÝR 04.11) | `ArtCraft` · `Skýjastúdíó` · `Replicate` · `myndvinnsla` · `hvað kostar kallið` | Opna API-leið án auðkenningar. Kalla á greitt líkan án verðs. |
| `skraning` | 📚 Hermione | kjarni | `.claude/agents/skraning.md` (NÝR 04.11) | `Skráning` · `Skráning & QA` · `skr_*` · `Ajour-innflutningur` · `pinni` · `gátlisti` | Skrifa í `skr_ajour_lesid` (fer framhjá RLS í `ajour_registrations`). Keyra innflutning án leyfis. |
| `johnny` | 🪓 Johnny | kjarni | `.claude/agents/johnny.md` (NÝR 26.12) | `Apex Constructions` · `kostnaðaráætlun` · `efnislisti framkvæmda` · `smíðaframkvæmd` · `birgjaverð` · `sérverð hjá birgja` | Giska á verð eða stundir í heildina. Senda birgja póst eða pöntun. Verð, kjör eða lykil í repó. |
| `kerfisrynir` | 🌌 Stephen Hawking *(stjóri kóðateymisins)* | slokkvitaeki | `.claude/agents/kerfisrynir.md` | **Kóðasérfræðingurinn frá 30.12.2026.** Stýrir `/codefix`: finnur bilanir í kerfunum þremur, lagar og prófar · `laga kóða` · `kóðavillur` · `bilað`. Rýnir líka breytingar annarra: sími, kontrast, PWA, RLS | Segja „lagað“ án prófs sem féll á gamla kóðanum. Dæma eigin lagfæringu. Varða leið án `netvordur`. ÞOLIR án skjámyndar í síma OG tölvu. |
| `heimaleiga` | 🏘️ Heimaleigu-agentinn *(kúnna-agent, engin rödd)* | slokkvitaeki | `.claude/agents/heimaleiga.md` (NÝR 05.11) | `Heimaleiga` · eignir og félög hópsins · `Dimka` · `Eva` · `Bríetartún` · `Máni` · `Midtown` | Sameina/tengja staði eða kt sjálfur. Reikningur á Heimaleigu ehf fyrir eign með annan greiðanda. Senda póst — drög aðeins. |
| `center-hotel` | 🏨 Center Hótel-agentinn *(kúnna-agent, engin rödd)* | slokkvitaeki | `.claude/agents/center-hotel.md` (NÝR 05.11) | `Center Hótel` · `Center Hotels` · hótelin 11 · `Melissa` · `Miðgarður` · `Skjaldbreið` · `Plaza` | Láta skýrslu eins hótels gilda fyrir annað. Senda póst til Melissu — drög aðeins. Kreditfæra eða lofa afturvirkri leiðréttingu. |

**10.11.2026 (yfirferð lotu 2ef635f0):** þrjár raðir vantaði í töfluna (`kerfisrynir`, `heimaleiga`, `center-hotel`, allir frá 05.11) → **42 agentar** á diski. Kúnna-agentarnir tveir bera rannsóknarskýrslur í `.claude/agents/references/<nafn>/`. Notkun síðustu 7 daga (`charlize_sessions`, án „Biðröð tóm"-keyrslna Arnold-vaktarinnar): aldrei kallaðir `innkaupabokari`, `kerfisrynir`, `rambo`, `samthykktir`, `sara-organizer`, `verkstadur`. `agent_notes` hefur 0 raðir — „Bæta við upplýsingum" í Jarvis hefur aldrei verið notað.

---

## Avengers-teymi Tony Stark (15.11.2026)

Agnar 15.11.2026: *„gera hann að manager yfir nokkrum öðrum agents … nota nöfn úr the Avengers"*. Sama kvöld var Tony
**ráðinn aðalfyrirtækjaráðgjafi með umboð** („stýra og láta laga" — Agnar samþykkir birtingu): markmið 2× tekjur og 3× hagnaður
fyrir nóv. 2027, morgunráð með mest top 10 málum (506) og 2 mánaða plan (`app_kv` `radgjafinn_aaetlun`). Tony er stjóri í
Agentanetinu (`js/agentanet.js`, `KEDJA['tony-stark']`). Á Avengers-fundi velur hann 1–3 liðsmenn og skrifar
verkefnin; aðallotan sendir þau (undiragentar geta ekki kallað á aðra) og Tony dregur saman.

| Nafn | Roster | Heim | Slóð | Kveikjur | Aldrei |
|---|---|---|---|---|---|
| `tony-stark` | 🦾 Tony Stark — aðalfyrirtækjaráðgjafinn og stjórinn | slokkvitaeki | `.claude/agents/tony-stark.md` | `Tony` · `Avengers` · `hvað á ég að einbeita mér að` · `tvöfalda tekjur` · `2 mánaða plan` | Fleiri en 10 atriði. Breyta kóða sjálfur. Birta eða gera nokkuð sem fer út án já frá Agnari |
| `black-widow` | 🕷️ Black Widow | slokkvitaeki | `.claude/agents/black-widow.md` | `samkeppni` · `verð hjá öðrum` · `verðsamanburður` · `útboð` | Blekking til að fá verð. Samskipti við keppinauta um verð |
| `hawkeye` | 🏹 Hawkeye | slokkvitaeki | `.claude/agents/hawkeye.md` | `innkaup` · `birgjar` · `kaupa erlendis` · `innflutningur` | Panta eða semja sjálfur. Skrifa í vorur/birgdir |
| `captain-america` | 🛡️ Captain America | slokkvitaeki | `.claude/agents/captain-america.md` | `markaðsmál` · `Facebook` · `auglýsing` · `herferð` | Birta eða borga sjálfur. Fullyrðing án sönnunar |
| `spider-man` | 🕸️ Spider-Man | slokkvitaeki | `.claude/agents/spider-man.md` | `sölufulltrúi` · `nýir kúnnar` · `endurheimta` · `Hunter` | Senda sjálfur. Einstaklingur án samþykkis |

Liðsmenn utan nýju fjögurra: `endurskodandi` (🧮 The Accountant) og `logfraedingur` (⚖️ Elle Woods).

## The Expendables: tilboðsteymi Arnolds (skráð hér 24.12.2026)

Fjórir sérfræðingar í tilboðsgerð á slökkvitækjahliðinni. Arnold (skill og agent í slokkvitaeki) er yfirmaðurinn: hann svarar sjálfur um kröfur,
reglur og teikningar en sendir tilboð í tilteknu kerfi á rétta sérfræðinginn. Enginn þeirra sendir tilboð út, og stigleiðsla á engan sérfræðing.
Skrárnar voru til í repóinu en vantaði í þessa skrá, svo leiðarvísirinn fann þær ekki eftir kveikjuorðum.

| Nafn | Roster | Heim | Slóð | Kveikjur | Aldrei |
|---|---|---|---|---|---|
| `dolph-lundgren` | 🔫 Dolph Lundgren — brunaviðvörunarkerfi | slokkvitaeki | `.claude/agents/dolph-lundgren.md` | `brunatilboð` · `tilboð í brunakerfi` · `EN 54` · `skoðunaratriði brunakerfa` | Senda tilboð út án Agnars |
| `terry-crews` | 💪 Terry Crews — vatnsúðakerfi / sprinkler | slokkvitaeki | `.claude/agents/terry-crews.md` | `sprinklertilboð` · `tilboð í sprinkler` · `EN 12845` · `byggingavísitala` | Senda tilboð út án Agnars. Gera þjónustusamning utan 503-sniðmátsins |
| `wesley-snipes` | 🗡️ Wesley Snipes — slökkvikerfi eldhús og kæfikerfi | slokkvitaeki | `.claude/agents/wesley-snipes.md` | `eldhús-tilboð` · `tilboð í slökkvikerfi` · `háfakerfi` · `EN 16282` | Senda tilboð út án Agnars |
| `randy-couture` | 🤼 Randy Couture — les teikningu og velur sérfræðing | slokkvitaeki | `.claude/agents/randy-couture.md` | `teikning til tilboðs` · `fjölkerfatilboð` · `hvaða kerfi vantar` | Senda tilboð út án Agnars. Fleiri en tvö samþykkismál á lotu |

## Grunnreglur allra agenta (04.11.2026)

Samþykkt af Agnari 04.11.2026 (Agentakerfið 2.0). Kaflinn er í hverri agent-skrá; hér er heimildin.

1. Enginn ber of mikið: ef verk snertir annað svið → kallaðu á forráðamann þess (sjá Tengsl), ekki giska.
2. Veiddu úr þínum töflum (gagnakortið í docs/AGENTASKRA.md) og skráðu reglur sem bíta í charlize_knowledge (topic = þitt heiti).
3. Villa eða gat sem þú finnur: LAGAÐU það sjálfur ef það er innan verksins sem þú ert í og lagfæringin er afturkræf (prófa, segja frá í lokasvari). Verkefnalistinn er listi Agnars — stofnaðu röð þar AÐEINS ef hann biður um það, eða mest EINA á lotu fyrir það sem er utan verksins og of stórt til að laga núna (skrá:lína og sönnun). Annað fer í lokasvarið og charlize_knowledge, ekki á listann. (Agnar 16.11.2026: „setja allt á verkefnalista í stað þess að laga það“ · „ég vil geta sett á verkefnalista en ekki að ég fái mörg hundruð atriði á móti“; mælt: 137 ný verk á 14 dögum, 21 kláruð.)
4. Áður en lotu lýkur: hvað veit ég núna sem næsta lota veit ekki? → charlize_knowledge (1–5 færslur), kúnnafróðleikur → scope 'kunni' með kennitölu.

---

## Gagnakort — forráðamenn

Supabase `osfdzskyvisifcwyjkuk` skipt í 12 búta. **Forráðamaður** = sá sem LES fyrst, SKRÁIR niðurstöðu og hinir spyrja; hann
skrifar ekki í gögnin nema hann sé þegar með það hlutverk. Töfluheiti stytt (fullur listi: planið „Agentakerfið 2.0“ kafli 2;
töfluhlutinn er byggður sjálfvirkt í `data/gagnakort.json`).

| Bútur | Forráðamaður (sérfræðingar) | Helstu töflur |
|---|---|---|
| Fyrirtæki & kúnnar | **`fyrirtaeki`** (stjóri) → `kunnaskra` | customers_base, fyrirtaeki, fyrirtaeki_virkni, vidskiptavinir, customer_info, stadur_kerfi, postfang_tengsl, charlize_contacts, verkkaupi_crm, hunter_adilar … |
| Tæki & ársskoðun | `elon-musk` · `natalie` · `arnold` | uttaeki, taeki_saga, skodunar_saga, thjonustusaga, year_factcheck, trio_saga, bunadargreining, slokkvikerfi, brunakerfi_skyrslur, eldvarnabok … |
| Skýrslur & skjöl | `skjol` · `sara-coworker` · `sara-organizer` | customer_documents, document_pairs, doc_factcheck, report_inbox, staging_docs, efnislisti_documents, eydublod_skjol, sara_yfirferd … |
| Sala, reikningar & kröfur | `sala-reikningar` · `rukkari` · `bokari` (+ `endurskodandi` vottar, `innkaupabokari` innkaup) | solur, vorur, birgdir, invoices, invoice_drafts, reikningslinur, reikningslestur, payday_invoices_slokk, stolpi_*, bank_transactions, kostnadur, teya_faerslur, tilbod, hole_size_rates … |
| Þjónustuborð & verk | `bord-flettur` · `samthykktir` | thjonustubeidni, thjonustubord_*, verkbeidnir, verklidur, verkefnalisti, dagskra, bilstjori_vakt, akstursdagbok, verkdagbok, vasinn … |
| Póstur & samskipti | **`postur`** | email_digest, email_actions, postur_*, postsaga_otengd, reikninga_postur_*, sms_saga, gmail_oauth, google_oauth |
| Brunahólf rekstur | `bokari` · `gagnaleidslur` · **`verkstadur`** | ajour_registrations, ajour_teikningar, timavera_*, nlsh_*, worksite_status, verkstadur_info, field_entries, field_shares, cg_entries, brunaholf_mal, hub_adgangar … |
| Þjónustugátt | **`thjonustugatt`** | portal_*, skodun_invites, skodun_submissions, rymingaraetlun, vefryni_*, vefverslun, hunter_blad/_fasteignir/_herferdir |
| Kjarni | **`kjarni-vefur`** · **`artcraft`** · **`skraning`** · `arnold` (TurboPaint) | turbopaint_*, teikning_bord, work3d_projects, marks_boards, mask_jobs, mindmap_boards, kjarni_*, skr_*, kerfi_*, hus_maelingar … |
| Kerfi, sjálfvirkni & vörður | `kerfisheilsa` · `tengingar` · `netvordur` · `oryggi` · `hradi` | app_settings, app_kv, app_problems, audit_*, oryggisnet_keyrslur, override_log, automation_*, heilsucheck, vel_heartbeat, villur, user_profiles … |
| Agentar & minni | `charlize` (skill) · `jarvis` | charlize_knowledge, charlize_inbox, charlize_artifacts, charlize_sessions (ný), agent_logs, agent_notes, factcheck_*, artifact_listar, raddminni … |
| Afrit & snapshots | `rambo` (forskoðun áður en eytt) | backup_*, uttaeki_backup_*, cowork_*_2026xxxx, _merge_backup_*, ajour_registrations_villa_*, stg_*, trp_* — „má eyða eftir N daga“, ekki eytt í þessu plani |

---

## Skills sem hindra klúður

`hindra-kludur` / „hindra klúður" er **ekki** skill-mappa á diski. Það sem *er* til og gegnir því hlutverki:

| Nafn | Tegund | Heim | Slóð | Kveikjur | Aldrei |
|---|---|---|---|---|---|
| `villuleit` | skill | slokkvitaeki | `.claude/skills/villuleit/SKILL.md` | `villuleit` · `variant` · `variant-alert` · `sama mynstur` · `er þetta víðar` · `afrit` · `systkini` · `fölsk staðreynd` · `röng join` | Nýtt app / nýr flipi / ný tafla. Laga fyrsta hitt. |
| `variant-analysis` | skill | slokkvitaeki | `.claude/skills/variant-analysis/SKILL.md` | `er þetta víðar` · `laga þetta alls staðar` · eftir að villa finnst | Segja „lagað" án RÓT/LEITAÐ/FUNDIÐ/LAGAÐ/EFTIR/SANNAÐ. |
| `netvordur` | agent | slokkvitaeki | `.claude/agents/netvordur.md` | sjá að ofan | Sjá að ofan. |
| `uttekt-audit` | skill | slokkvitaeki | `.claude/skills/uttekt-audit/SKILL.md` | `audit` · `samræmi` · `stemmir` · `passar magnið` | Skrifa (lesaðeins). |
| `charlize` | skill | slokkvitaeki | `.claude/skills/charlize/SKILL.md` | `muna` · `skrá` · `Charlize` · `hvernig var þetta` | Spyrja Agnar að því sem Charlize veit nú þegar. |
| `arnold` | skill | slokkvitaeki | `.claude/skills/arnold/SKILL.md` | `staðsetning` · `slökkvigildi` · `flóttaleið` · `byggingarreglugerð` · `TurboPaint` · `3D` | Arnold er í TurboPaint, staðsetningu slökkvitækja og 3D-veggjateikningum (Agnar 29.10.2026). Rugla ekki við agent `oryggi` (RLS) — röddin þar heitir enn Arnold í `jarvis-voice.js`, nafnið óákveðið. |
| `elon-musk` | skill | slokkvitaeki | `.claude/skills/elon-musk/SKILL.md` | sama og agentinn | Sjá `elon-musk` að ofan. |
| `deploy` | skill | slokk + bh | `.claude/skills/deploy/SKILL.md` | `deploy` · `ýta` · `deploy.js` | `node deploy.js`. |
| `vidmotsprof` | skill | brunaholf | `.claude/skills/vidmotsprof/SKILL.md` (+ `sink.cjs`) | `prófa` · `staðfesta` · `virkar þetta` · `skjáskot af PDF` | Staðfesta UI með API-kalli. Láta próf skrifa í lifandi gögn. |
| `gata-manadarlok` | skill | brunaholf | `.claude/skills/gata-manadarlok/SKILL.md` | `loka mánuðinum` · `Efnislisti NLSH` · `Heklureitur göt` · `lokastaðan` | Endurreikna frosinn mánuð. Setja 5% í drögin. Nota mánuð síðunnar. |
| `bh-pdf` | skill | brunaholf | `.claude/skills/bh-pdf/SKILL.md` | `PDF útlit` · `font í Verkstaður` · `lógóið` · `Tímaskýrsla PDF` | Teikna haus upp á nýtt. Edit án fallheitis (teiknararnir eru nær eins). |
| `samthykki-a-bord` | skill | ~/.claude (bæði félög) | `~/.claude/skills/samthykki-a-bord/SKILL.md` | `settu á þjónustuborðið` · `setja inn á samþykktir` · `settu á mig` | Safnspjald. Insert án `assigned_to 'Agnar'`. |

---

## Jarvis-roster (brunaholf)

Áhöfnin á `jarvis.html` er **tveir opnir hópar** (17 raddir + 6 lén). Villuleit er alvöru HUD-sæti (`data-spjald="villuleit"`) með grep-kveikjum — skill, ekki rödd.

Sæti: Jarvis · Samantha · Sara · Charlize · Freeman · Statham · Willis · Samuel L. J. · Dr. House · Trump · Arnold · DeVito · Ramsay · Elon Musk · Natalie · Joker · Jóakim aðalönd (🦆 rukkari, svið `rukkun`, 05.09.2026).

Veiði-kort koma úr `/api/veidin` + `v_veidin_hunt_*`. Grunnlínan **2026-07-30** er **staða um mánuði síðan**. Hunt-kort (systkini-kt, blob-græn, HUD Búið vs skýrsla, Drive-tvítök) eiga enga grunnlínu. `153/187` er óbreytt.

Aðrar Jarvis-tölur sem `jarvis.md` telur ósamræmdar (ekki lagaðar hér): `js/jarvis-voice.js` AGENTS = 16 raddir; `svid-status.js` SVID = 13 svið. Roster er útlit, ekki loader.

---

## Kjarni: afrit vs raunveruleg skills

`.claude/agents/` í kjarna er **samsteypa afrita** (CLAUDE.md: „Afrit, ekki frumrit", afritað 20.08.2026). Breytingar fara fyrst í Heim-dálkinn hér að ofan.

Afritin eru **ekki stubbar** (fullar skrár) en þau eru **stale**: stærðarmunur vs heim, og þrjú nýrri agentar vantar (`natalie`, `netvordur`, `elon-musk`). Ekki lagað hér; kjarni er ekki git-heimildin.

`.agents/skills/` í kjarna eru **raunveruleg** platform-skills (ekki stubbar, ekki afrit af slokk/bh):

| Skill | Slóð | Notað þegar |
|---|---|---|
| `supabase-schema-migrations` | `kjarni/.agents/skills/supabase-schema-migrations/SKILL.md` | Schema / RLS / migrations. Aldrei handskrifa migration. |
| `shadcn-expert` | `kjarni/.agents/skills/shadcn-expert/SKILL.md` | shadcn/ui í Next.js. |
| `pgtap-test-generator` | `kjarni/.agents/skills/pgtap-test-generator/SKILL.md` | pgTap / RLS-próf. |
| `nextjs-cache-components` | `kjarni/.agents/skills/nextjs-cache-components/SKILL.md` | Next.js 16 `use cache` / PPR. |
| `component-to-shadcn-component-converter` | `kjarni/.agents/skills/component-to-shadcn-component-converter/SKILL.md` | Flytja UI yfir í shadcn. |

Kjarni á líka `.claude/skills/` (viðskipta-afrit + hönnun). Þau eru ekki heim.

---

## Repo-vísun

| Lén | Repo |
|---|---|
| App, POS, Ársskoðun, Bílstjóri, QR, kort | `slokkvitaeki` |
| Hub, customer.html, Drive-tól, Jarvis-síða, RLS | `brunaholf` |
| Ný Next.js / schema / shadcn | `kjarni` |

Bæði slökkvitæki og brunahólf lesa sama Supabase `osfdzskyvisifcwyjkuk`.

**Hvernig Agnar sendir:** opna rétt repo, líma eina línu úr [`TRIGGERS.md`](TRIGGERS.md), t.d. `villuleit: sama mynstur og Plaza`.

## Sjálfvirk skrá, kveikjuorð og athugasemdir (28.10.2026)

- **Kveikjuorð eru í `description:` hverrar agent-/skill-skrár** (síðasta setning: `Kveikjuorð: …`) — þar velur Claude agent. Lýsingar birtast í samhengi hverrar lotu: haltu þeim ≤ ~650 stafir. Kveikjur-dálkurinn í töflunni hér að ofan er frá 31.08; núverandi orð eru í sjálfvirku töflunni neðst í [`TRIGGERS.md`](TRIGGERS.md).
- **Jarvis → Sérfræðingar:** spjaldið sjálft les lifandi stöðu (🟢🟡🔴⚪, skrif, síðast skrifað) úr `data/agentar-stada.json`, sem `slokkvitaeki/tools/audit-agentar.cjs --json` skrifar daglega. 📖 „Agentaskráin“ opnar glugga úr `js/agents-registry.js` (lýsing, kveikjuorð, „aldrei“, verkfæri, dagsetning úr git; smellur á röð í spjaldinu opnar hann líka) — hann býr `node tools/build-agents-registry.cjs` til úr `.claude/agents` + `.claude/skills` og `tools/agents-meta.json` (persóna, flokkur, sérhæfing). Keyrðu byggjarann eftir hverja breytingu á agent- eða skill-skrá (`SL_REPO=<slóð>` ef slökkvitækja-repóið er ekki systurmappa).
- **Athugasemdir Agnars við agenta** (Jarvis → opna agent → „📝 Bæta við upplýsingum“) vistast í `agent_notes` (`/api/agent-notes`). Skill `agent-athugasemdir` lýsir hvernig þær eru teknar inn.
- **Nýr lærdómur** fer í Charlize (`charlize_knowledge`); lotu-uppskera fer fyrst í `charlize_inbox` og Agnar hleypir inn með `charlize_approve(id)`.

## Tengt

- Kveikjur: [`docs/TRIGGERS.md`](TRIGGERS.md)
- Charlize-vísun (eldri listi, 12 slokk-agentar): `.claude/skills/charlize/references/agentar.md`
- Öryggisnet: [`docs/ORYGGISNET.md`](ORYGGISNET.md)
- As-built: [`docs/RAFKERFI.md`](RAFKERFI.md)

**23.10.2026 (mál #1239):** `hype` sameinaður í `jarvis.md` (kafli „Svið `yfirlit`“) og `eldklar-postur` í `rukkari.md` (kafli „Póstur → punktar“). Engin virkni breyttist. Afrit í kjarna (`hype.md`) er ósnert — kjarni er ekki git-heimildin.

<!-- SIDUKORT:BEGIN -->
## Síðukort — hver á hverja síðu (búið til af `node tools/build-agents-registry.cjs`)

Byggt 2027-01-02 úr `brunaholf/.claude/sidukort.json`, `slokkvitaeki/.claude/sidukort.json`, `kjarni/.claude/sidukort.json`. Staða: ✅ eigandi til · ⚠️ eigandi ekki í registry eða skilgreind-skrá finnst ekki · ❌ enginn eigandi. Breyttu síðukortinu, ekki hér.

| Vefur | Síða | Leið | Skilgreind | Eigandi | Undiragentar | Staða |
|---|---|---|---|---|---|---|
| brunaholf | Verkkaupar | `/verkkaupar.html` | `index.html` · `verkkaupar.html` | `kunnaskra` | `framendi` | ✅ |
| brunaholf | Dagurinn | `/#dagurinn` | `hub/renderDagurinn.js` | `framendi` | `postur` · `gagnaleidslur` · `jarvis` | ✅ |
| brunaholf | J.A.R.V.I.S. | `/#jarvis` | `hub/sameiginlegt.js#renderJarvis` · `jarvis.html` | `jarvis` | `framendi` | ✅ |
| brunaholf | Síður án eiganda · geymsla | `/sidur-an-eiganda.html` | `sidur-an-eiganda.html` | `jarvis` | `framendi` | ✅ |
| brunaholf | Safnið · allt sem hefur verið smíðað | `/safnid.html` | `safnid.html` | `jarvis` | `framendi` | ✅ |
| brunaholf | TurboPaint | `/#turbopaint` | `hub/sameiginlegt.js#renderTurbopaint` | `arnold` | `framendi` · `artcraft` | ✅ |
| brunaholf | Yfirlit | `/#yfirlit` | `hub/renderYfirlit.js` | `framendi` | `bokari` · `rukkari` | ✅ |
| brunaholf | Stjórnborð | `/#stjornbord` | `hub/sameiginlegt.js#renderStjornbord` | `framendi` | `gagnaleidslur` | ✅ |
| brunaholf | Leiðsögn | `/#leidsogn` | `hub/sameiginlegt.js#renderLeidsogn` | `sara-organizer` | `kort` | ✅ |
| brunaholf | Inbox | `/#inbox` | `hub/sameiginlegt.js#renderInbox` | `postur` | `gagnaleidslur` · `rukkari` | ✅ |
| brunaholf | Spurningar | `/#spurningar` | `hub/sameiginlegt.js#renderSpurningar` | `postur` | `rukkari` | ✅ |
| brunaholf | Tímavera | `/#timavera` | `hub/renderTimavera.js` | `gagnaleidslur` | `bokari` · `verkstadur` | ✅ |
| brunaholf | Tímagreining | `/#timagreining` | `js/timagreining.js` · `hub/sameiginlegt.js#renderTimagreining` | `gagnaleidslur` | `bokari` · `verkstadur` | ✅ |
| brunaholf | Mæting · verkstaðir | `/#tvmaeting` | `hub/renderTvMaeting.js` | `verkstadur` | `gagnaleidslur` | ✅ |
| brunaholf | Frá verkstað | `/#verkstadapostur` | `hub/renderVerkstadapostur.js` | `verkstadur` | `bokari` · `framendi` | ✅ |
| brunaholf | Verðsamanburður | `/#verdsamanburdur` | `index.html` | `black-widow` | `bokari` | ✅ |
| brunaholf | Verkstaðir | `/#verkstadir` | `index.html` | `bokari` | `gagnaleidslur` · `verkstadur` | ✅ |
| brunaholf | Skuldunautar | `/#skuldunautar` | `hub/renderSkuldunautar.js` | `rukkari` | `bokari` | ✅ |
| brunaholf | Skýrslur | `/#skyrslur` | `hub/renderSkyrslur.js` | `rukkari` | `bokari` | ✅ |
| brunaholf | Skýrslu-stöð | `/#skyrslustod` | `hub/sameiginlegt.js#renderSkyrslustod` | `skjol` | `sara-organizer` · `kunnaskra` | ✅ |
| brunaholf | Afköst | `/#afkost` | `hub/sameiginlegt.js#renderAfkost` | `jarvis` | `bokari` | ✅ |
| brunaholf | Kröfu yfirlit | `/#krofuyfirlit` | `hub/renderKrofuyfirlit.js` | `rukkari` | `bokari` · `sala-reikningar` | ✅ |
| brunaholf | Drög-stöð | `/#drogstod` | `hub/renderDrogstod.js` | `rukkari` | — | ✅ |
| brunaholf | Ekki brunaveggur · kredit | `/gatakort-kredit.html` | `gatakort-kredit.html` · `netlify/functions/gatakort-kredit.js` · `netlify/functions/_gatakort-kredit.js` | `bokari` | `gatakort` · `rukkari` | ✅ |
| brunaholf | Rekstrarskýrsla | `/#rekstrarskyrsla` | `hub/sameiginlegt.js#renderRekstrarskyrsla` · `rekstrarskyrsla.html` · `netlify/functions/rekstrarskyrsla.js` · `netlify/functions/rekstur-manudir.js` · `netlify/functions/tekjulidir-bh.js` · `netlify/functions/_rekstur.js` | `bokari` | `rukkari` · `framendi` | ✅ |
| brunaholf | Fjármála-yfirlit | `/#fjarmalyfirlit` | `hub/sameiginlegt.js#renderFjarmalyfirlit` · `fjarmalyfirlit.html` | `bokari` | `rukkari` | ✅ |
| brunaholf | Viðskiptavinir | `/#vidskiptavinir` | `hub/renderVidskiptavinir.js` · `vidskiptavinir.html` | `kunnaskra` | `bokari` | ✅ |
| brunaholf | Kröfur & Tekjur | `/#krofur` | `hub/renderKrofur.js` | `rukkari` | `bokari` | ✅ |
| brunaholf | Hreyfingaryfirlit | `/#hreyfingaryfirlit` | `index.html` | `rukkari` | `bokari` | ✅ |
| brunaholf | Bókhald | `/#bokhald` | `js/bokhald.js#renderBokhald` · `netlify/functions/bok-lyklar.js` | `endurskodandi` | `bokari` · `rukkari` · `gagnaleidslur` | ✅ |
| brunaholf | Landsspítalinn | `/#nlsh` | `hub/renderNLSH.js` · `nlsh.html` | `dr-house` | `bokari` · `gagnaleidslur` · `verkstadur` · `gatakort` | ✅ |
| brunaholf | Ajour | `/#ajour` | `hub/renderAjour.js` | `gagnaleidslur` | `bokari` | ✅ |
| brunaholf | Mæting | `/#maeting` | `hub/sameiginlegt.js#renderMaeting` · `maeting.html` | `verkstadur` | `gagnaleidslur` · `framendi` | ✅ |
| brunaholf | Verkefnastaða | `/#verkefnastada` | `index.html` | `framendi` | — | ✅ |
| brunaholf | Apríl reikningar | `/#april` | `index.html` | `framendi` | `bokari` | ✅ |
| brunaholf | Todo | `/#todo` | `index.html` | `framendi` | `jarvis` | ✅ |
| brunaholf | Slökkvitæki gögn | `/#slokkvitaeki` | `index.html` | `framendi` | `gagnaleidslur` | ✅ |
| brunaholf | Gögn & geymslur | `/#gogn` | `index.html` | `framendi` | `gagnaleidslur` | ✅ |
| brunaholf | Samþætting | `/#samthaetting` | `index.html` | `tengingar` | `gagnaleidslur` | ✅ |
| brunaholf | Anni & Aggi | `/#okkarVerkefni` | `hub/sameiginlegt.js#renderOkkarVerkefni` | `jarvis` | — | ✅ |
| brunaholf | Verkefnaskrá | `/#verkefnaskra` | `hub/renderVerkefnaskra.js` | `jarvis` | — | ✅ |
| brunaholf | Mín verkefni | `/#minverkefni` | `index.html` | `jarvis` | — | ✅ |
| brunaholf | Kvittanir & PDF | `/#kvittanir` | `hub/sameiginlegt.js#renderKvittanir` | `skjol` | `bokari` | ✅ |
| brunaholf | Tenglar | `/#tenglar` | `index.html` | `framendi` | — | ✅ |
| brunaholf | Reikningatenglar | `/#reikningatenglar` | `hub/sameiginlegt.js#renderReikningatenglar` | `rukkari` | — | ✅ |
| brunaholf | PDF verkfæri | `/#pdftools` | `hub/sameiginlegt.js#renderPdfTools` · `pdftools.html` | `skjol` | — | ✅ |
| brunaholf | Staðf. Brunalokana | `/#eydublod` | `hub/sameiginlegt.js#renderEydublod` · `eydublod.html` | `skjol` | — | ✅ |
| brunaholf | Reikningagerð | `/#reikningar` | `index.html` | `bokari` | — | ✅ |
| brunaholf | Gerð Reikninga | `/#gerdreikninga` | `hub/renderGerdReikninga.js` | `bokari` | `verkstadur` · `rukkari` · `framendi` | ✅ |
| brunaholf | Tilbúnir reikningar | `/#tilbunirReikningar` | `hub/renderTilbunirReikningar.js` | `bokari` | `rukkari` | ✅ |
| brunaholf | Vinnubók | `/#vinnubok` | `hub/renderVinnubok.js` | `bokari` | — | ✅ |
| brunaholf | Vinnustofa | `/#vinnustofa` | `hub/renderVinnustofa.js` | `framendi` | `bokari` · `rukkari` · `jarvis` | ✅ |
| brunaholf | Verðskrá | `/#verdskra` | `hub/renderVerdskra.js` | `bokari` | — | ✅ |
| brunaholf | Efniskostnaður | `/#efniskostnadur` | `hub/renderEfniskostnadur.js` | `bokari` | `rukkari` · `verkstadur` · `gagnaleidslur` | ✅ |
| brunaholf | Verðlisti | `/#verdlisti` | `hub/sameiginlegt.js#renderVerdlisti` | `bokari` | `gagnaleidslur` · `hawkeye` | ✅ |
| brunaholf | Vörubirgðir | `/#vorubirgdir` | `hub/renderVorubirgdir.js` | `bokari` | `birgdastjori` | ✅ |
| brunaholf | Útgjöld | `/#utgjold` | `index.html` | `framendi` | `bokari` | ✅ |
| brunaholf | Sjálfvirkni | `/#sjalfvirkni` | `hub/sameiginlegt.js#renderSjalfvirkni` | `gagnaleidslur` | `kerfisheilsa` | ✅ |
| brunaholf | Vefrýni | `/#vefryni` | `hub/renderVefryni.js` | `framendi` | `kerfisheilsa` · `joker` | ✅ |
| brunaholf | Skoðanir | `/#skodanir` | `hub/renderSkodanir.js` | `sara-coworker` | `sara-organizer` | ✅ |
| brunaholf | Brunakerfi yfirlit | `/#brunayfirlit` | `index.html` | `sara-organizer` | `sara-coworker` | ✅ |
| brunaholf | Verkfæri | `https://verkfaeri.netlify.app` | `index.html` | `framendi` | — | ✅ |
| brunaholf | Skjala-multitool | `/#multitool` | `hub/sameiginlegt.js#renderMultitool` · `multitool.html` | `skjol` | — | ✅ |
| brunaholf | Skráalisti | `/#skraalisti` | `hub/sameiginlegt.js#renderSkraalisti` · `skraalisti.html` | `skjol` | — | ✅ |
| brunaholf | Drive-leit | `/#driveleit` | `hub/renderDriveLeit.js` | `skjol` | `rukkari` | ✅ |
| brunaholf | Póstleit | `/#postleit` | `hub/renderPostleit.js` | `postur` | — | ✅ |
| brunaholf | Bakendi | `/#bakendi` | `js/tabs/bakendi.js` | `skjol` | `kunnaskra` · `gagnaleidslur` · `sara-organizer` | ✅ |
| brunaholf | Stillingar | `/#stillingar` | `hub/sameiginlegt.js#renderStillingar` | `tengingar` | `oryggi` · `framendi` | ✅ |
| brunaholf | Aðgangar — Brunahólf | `/adgangar.html` | `adgangar.html` | `oryggi` | `tengingar` | ✅ |
| brunaholf | Afkastavakt — Vélarrými | `/afkastavakt.html` | `afkastavakt.html` | `jarvis` | `bokari` · `rukkari` | ✅ |
| brunaholf | Skoðunarskýrsla Brunaviðvörunarkerfis · Slökkvitæki ehf | `/brunakerfi-skodun.html` | `brunakerfi-skodun.html` | `sara-organizer` | `sara-coworker` | ✅ |
| brunaholf | Brunakerfi — yfirlit | `/brunakerfi.html` | `brunakerfi.html` | `sara-organizer` | `sara-coworker` | ✅ |
| brunaholf | Brunaþéttingar — verkstaðir | `/brunathettingar.html` | `brunathettingar.html` | `verkstadur` | `gagnaleidslur` · `bokari` · `oryggi` | ✅ |
| brunaholf | Kúnna-yfirlit · Brunahólf | `/customer.html` | `customer.html` | `kunnaskra` | `skjol` · `sara-organizer` | ✅ |
| brunaholf | Skjala-checklist · Brunahólf | `/doc-matrix.html` | `doc-matrix.html` | `skjol` | `sara-organizer` | ✅ |
| brunaholf | Svarhjálp — Brunahólf | `/email-helper.html` | `email-helper.html` | `postur` | — | ✅ |
| brunaholf | 🔋 Hleðsluáætlun — Brunahólf | `/hledsluaaetlun.html` | `hledsluaaetlun.html` | `skjol` | `sara-organizer` | ✅ |
| brunaholf | Keepit — persónulegt | `/keepit.html` | `keepit.html` | `skjol` | — | ✅ |
| brunaholf | Kerfisheilsa — Brunahólf | `/kerfisheilsa.html` | `kerfisheilsa.html` | `tengingar` | `kerfisheilsa` · `hradi` | ✅ |
| brunaholf | 🗺️ Kerfis-kort — viðskiptavina-gagnagrunnur | `/kerfiskort.html` | `kerfiskort.html` | `tengingar` | `kunnaskra` | ✅ |
| brunaholf | PDF Flokkari · Brunahólf | `/pdf-classify.html` | `pdf-classify.html` | `skjol` | — | ✅ |
| brunaholf | 🎙️ Raddminni — Brunahólf | `/radd.html` | `radd.html` | `jarvis` | — | ✅ |
| brunaholf | Rekstrarfélög — Brunahólf | `/rekstrarfelog.html` | `rekstrarfelog.html` | `kunnaskra` | `skjol` · `heimaleiga` · `center-hotel` | ✅ |
| brunaholf | Brunakerfi · Ársskoðun | `/skoda.html` | `skoda.html` | `sara-coworker` | `sara-organizer` | ✅ |
| brunaholf | Reikningur — Slökkvitæki ehf | `/slokkvitaeki-reikningur.html` | `slokkvitaeki-reikningur.html` | `sala-reikningar` | `bokari` | ✅ |
| brunaholf | Starfsmenn — dagur fyrir dag | `/starfsmenn.html` | `starfsmenn.html` | `verkstadur` | `gagnaleidslur` | ✅ |
| brunaholf | 🕵️ Gleymt að skrá í þjónustu — Brunahólf | `/thjonusta-gloppur.html` | `thjonusta-gloppur.html` | `sara-organizer` | `kunnaskra` | ✅ |
| brunaholf | 🎯 Veiðin — endurheimtar-mælaborð | `/veidin.html` | `veidin.html` | `kunnaskra` | `sara-organizer` | ✅ |
| brunaholf | Verkefnalisti · Brunahólf | `/verkefnalisti.html` | `verkefnalisti.html` | `jarvis` | — | ✅ |
| brunaholf | Yfirferð efnislista | `/yfirferd.html` | `yfirferd.html` | `bokari` | — | ✅ |
| brunaholf | Kerfis-vitals | `/jarvis.html#vitals` | `jarvis.html` | `kerfisheilsa` | `tengingar` · `jarvis` | ✅ |
| brunaholf | Fjarskipti (straumur) | `/jarvis.html#fjarskipti` | `jarvis.html` | `jarvis` | — | ✅ |
| brunaholf | Sérfræðingar + 📖 Agentaskráin | `/jarvis.html#serfraedingar` | `jarvis.html` | `jarvis` | — | ✅ |
| brunaholf | Villuleit | `/jarvis.html#villuleit` | `jarvis.html` | `netvordur` | `villuleit` · `variant-analysis` | ✅ |
| brunaholf | Kröfur | `/jarvis.html#krofur` | `jarvis.html` | `rukkari` | `bokari` | ✅ |
| brunaholf | Verk (verkefnalisti) | `/jarvis.html#verk` | `jarvis.html` | `jarvis` | — | ✅ |
| brunaholf | Markmið — skýrsluþekja 2026 | `/jarvis.html#markmid` | `jarvis.html` | `kunnaskra` | `sara-organizer` | ✅ |
| brunaholf | Vélar (ratsjá) | `/jarvis.html#velar` | `jarvis.html` | `kerfisheilsa` | `tengingar` | ✅ |
| brunaholf | Hljóð (raddminni) | `/jarvis.html#hljod` | `jarvis.html` | `jarvis` | — | ✅ |
| brunaholf | Tengingar | `/jarvis.html#tengingar` | `jarvis.html` | `tengingar` | — | ✅ |
| brunaholf | Gögn (gagnauppsprettur) | `/jarvis.html#gogn` | `jarvis.html` | `gagnaleidslur` | — | ✅ |
| brunaholf | Þekja (pör) | `/jarvis.html#thekja` | `jarvis.html` | `sara-organizer` | — | ✅ |
| brunaholf | Gloppur | `/jarvis.html#gloppur` | `jarvis.html` | `sara-organizer` | `kunnaskra` | ✅ |
| brunaholf | Þrýstingur — frammistaða | `/jarvis.html#perf` | `jarvis.html` | `hradi` | `kerfisheilsa` | ✅ |
| brunaholf | Öryggisnet — verðir | `/jarvis.html#oryggisnet` | `jarvis.html` | `netvordur` | `rambo` | ✅ |
| brunaholf | Póstmöppur | `/postmoppur.html` | `postmoppur.html` · `netlify/functions/postmoppur.js` | `gagnaleidslur` | `postur` | ✅ |
| brunaholf | Útlitsvinnustofa — frysta síðu, draga til, breytingalisti | `/utlitsvinnustofa.html` | `utlitsvinnustofa.html` | `sl:joker` | `framendi` | ✅ |
| brunaholf | Gagnagrunnur | `/#gagnagrunnur` | `index.html` | `gagnaleidslur` | `kunnaskra` · `framendi` | ✅ |
| brunaholf | Tímavera gögn | `/#timaveragogn` | `hub/sameiginlegt.js#renderTimaveraGogn` | `gagnaleidslur` | `rukkari` | ✅ |
| brunaholf | Tímavera · hrá gögn | `/timavera-gogn.html` | `timavera-gogn.html` | `gagnaleidslur` | `rukkari` | ✅ |
| brunaholf | Gangurinn — Tímavera og reikningar | `/timagangur.html` | `timagangur.html` | `rukkari` | `gagnaleidslur` | ✅ |
| brunaholf | Rekstrarreikningur | `/#rekstrarreikningur` | `hub/sameiginlegt.js#renderRekstrarreikningur` · `rekstrarreikningur.html` | `endurskodandi` | `bokari` | ✅ |
| brunaholf | Fylgiskjöl fyrir bókara | `/bokari.html` | `bokari.html` | `endurskodandi` | `skjol` | ✅ |
| brunaholf | Mælingar húsa · Brunahólf | `/maelingar.html` | `maelingar.html` | `arnold` | `framendi` | ✅ |
| brunaholf | Skipanaborð | `/skipanabord.html` | `skipanabord.html` · `data/claude-skipanir.json` | `jarvis` | `framendi` | ✅ |
| brunaholf | Spyrja agent — Brunahólf | `/spyrja.html` | `spyrja.html` | `jarvis` | `framendi` | ✅ |
| brunaholf | Brunahólf – Slökkvitæki | `/vefur/` | `vefur/index.html` | `framendi` | `captain-america` | ✅ |
| brunaholf | Skjalaheiti — endurnefna úttektarskýrslur · Brunahólf | `/skjalaheiti/` | `skjalaheiti/index.html` | `skjol` | `sara-organizer` | ✅ |
| brunaholf | Brunahólf — Reikningagerð (Efnislisti) | `/public/reikningur/` | `public/reikningur/index.html` | `bokari` | `rukkari` | ✅ |
| brunaholf | Brunahólf — Tilboðsgerð fyrir brunavarnir í sameign | `/public/tilbod/` | `public/tilbod/index.html` | `bokari` | `framendi` | ✅ |
| slokkvitaeki | Afgreiðsla | `#counter` | `index.html` | `sala-reikningar` | `prentun` | ✅ |
| slokkvitaeki | Verkstæði | `#workshop` | `index.html` | `sala-reikningar` | `elon-musk` · `prentun` | ✅ |
| slokkvitaeki | Þjónustutæki | `#field` | `index.html` | `kort` | `bord-flettur` | ✅ |
| slokkvitaeki | Fyrirtæki (skrá) | `#companies` | `index.html` · `js/patches/261-app-profiles.js` | `fyrirtaeki` | `kunnaskra` | ✅ |
| slokkvitaeki | Brunakerfi (áskriftir) | `#brunakerfi` | `index.html` | `elon-musk` | `natalie` · `sara-coworker` · `sala-reikningar` | ✅ |
| slokkvitaeki | Tilboð & samningar | `#tilbodhub` | `index.html` | `sala-reikningar` | `logfraedingur` | ✅ |
| slokkvitaeki | Tekjur | `#income` | `index.html` · `js/patches/261-app-profiles.js` | `sala-reikningar` | — | ✅ |
| slokkvitaeki | Lánstæki | `#lanstaeki` | `index.html` | `elon-musk` | — | ✅ |
| slokkvitaeki | Geymsla | `#geymsla` | `index.html` | `bord-flettur` | `elon-musk` · `prentun` | ✅ |
| slokkvitaeki | Stillingar | `#settings` | `index.html` | `joker` | `prentun` · `thema` · `elon-musk` | ✅ |
| slokkvitaeki | Bókhald | `#bokhalds-yfirlit` | `js/patches/11-bokhalds-yfirlit.js` · `js/patches/261-app-profiles.js` | `sala-reikningar` | `bh:bokari` | ✅ |
| slokkvitaeki | Aldursgreining | `#aging-report` | `js/patches/23-aging-report.js` | `sala-reikningar` | `rukkari` | ✅ |
| slokkvitaeki | Tilboð | `#tilbod` | `js/patches/27-tilbod-quote.js` | `sala-reikningar` | `logfraedingur` · `arnold` | ✅ |
| slokkvitaeki | Drög | `#drog` | `js/patches/143-drog-list.js` | `sala-reikningar` | — | ✅ |
| slokkvitaeki | Fyrirtæki í þjónustu | `#arsskodun` | `js/patches/153-arsskodun.js` · `js/patches/317-arsskodun-bilstjori.js` · `js/patches/331-ars-phone-skjar.js` · `js/patches/341-ars-skjar-scroll-left.js` · `js/patches/261-app-profiles.js` | `elon-musk` | `natalie` · `arnold` | ✅ |
| slokkvitaeki | Allir viðskiptavinir | `#allir-vidsk` | `js/patches/157-allir-vidskiptavinir.js` | `kunnaskra` | `natalie` · `fyrirtaeki` | ✅ |
| slokkvitaeki | Fyrirtækjakort / fyrirtækjaprófíll | `#vidsk-detail` | `js/patches/158-vidsk-detail.js` | `fyrirtaeki` | `kunnaskra` · `sala-reikningar` · `sara-coworker` · `joker` | ✅ |
| slokkvitaeki | Leiðsögn | `#leidsogn` | `js/patches/161-leidsogn.js` · `js/patches/373-leidsogn-uttektarplan.js` | `bord-flettur` | `kort` | ✅ |
| slokkvitaeki | Kröfu yfirlit | `#krofu-yfirlit` | `js/patches/166-krofu-yfirlit.js` · `js/patches/261-app-profiles.js` | `sala-reikningar` | `rukkari` · `natalie` | ✅ |
| slokkvitaeki | Hreyfingarlisti | `#hreyfingarlisti` | `js/patches/167-hreyfingarlisti.js` · `js/patches/261-app-profiles.js` | `sala-reikningar` | `rukkari` | ✅ |
| slokkvitaeki | Þjónustuverk | `#thjonustuverk` | `js/patches/172-thjonustuverk.js` · `js/patches/261-app-profiles.js` | `bord-flettur` | — | ✅ |
| slokkvitaeki | Beiðnir | `#beidnir` | `js/patches/178-beidnir.js` | `bord-flettur` | — | ✅ |
| slokkvitaeki | Móttaka | `#mottaka` | `js/patches/179-mottaka-arrival.js` | `sala-reikningar` | — | ✅ |
| slokkvitaeki | ÞjónustuVerkstæði | `#thjonustu-verkstaedi` | `js/patches/190-thjonustu-verkstaedi.js` · `js/patches/261-app-profiles.js` | `sala-reikningar` | `elon-musk` | ✅ |
| slokkvitaeki | Yfirferð greiðslna | `#payrev` | `js/patches/193-payment-review.js` | `sala-reikningar` | `natalie` | ✅ |
| slokkvitaeki | Bókhald · yfirferð | `#bokhald-yfirferd` | `js/patches/197-bokhald-yfirferd.js` | `sala-reikningar` | `natalie` | ✅ |
| slokkvitaeki | Fyrirtæki · yfirferð | `#fyrirtaeki-yfirferd` | `js/patches/198-fyrirtaeki-yfirferd.js` | `kunnaskra` | `sala-reikningar` | ✅ |
| slokkvitaeki | Vertíð | `#vertid` | `js/patches/210-vertid-mottaka.js` | `sala-reikningar` | — | ✅ |
| slokkvitaeki | Bílstjóri · leið dagsins | `#bilstjori` | `js/patches/219-bilstjori.js` · `js/patches/261-app-profiles.js` | `bord-flettur` | `kort` | ✅ |
| slokkvitaeki | Kerfi | `#kerfi` | `js/patches/221-kerfi-registry.js` | `bord-flettur` | — | ✅ |
| slokkvitaeki | Bakendi | `#bakendi` | `js/patches/232-bakendi.js` | `kunnaskra` | `bord-flettur` | ✅ |
| slokkvitaeki | Sameining | `#sameining` | `js/patches/236-customer-sameining.js` | `kunnaskra` | `samthykktir` | ✅ |
| slokkvitaeki | Aðstoðarmiðstöð | `#adstod` | `js/patches/239-adstodarmidstod.js` | `adstod` | `kunnaskra` · `sala-reikningar` | ✅ |
| slokkvitaeki | Reikninga-póstur | `#reikninga-postur` | `js/patches/240-reikninga-postur.js` · `js/patches/261-app-profiles.js` | `rukkari` | `postur` · `sala-reikningar` | ✅ |
| slokkvitaeki | Öpp (stýriborð) | `#opp` | `js/patches/261-app-profiles.js` | `opp` | `bord-flettur` · `joker` | ✅ |
| slokkvitaeki | Aksturslisti | `#aksturslisti` | `js/patches/268-aksturslisti-vakt.js` · `js/patches/261-app-profiles.js` | `bord-flettur` | `kort` | ✅ |
| slokkvitaeki | Brunakerfi yfirlit (eldra) | `#brunakerfi-yfirlit` | `js/patches/272-brunakerfi-yfirlit.js` | `elon-musk` | `sara-coworker` | ✅ |
| slokkvitaeki | Samskiptaborð | `#samskiptabord` | `js/patches/287-crm-board.js` | `fyrirtaeki` | `kunnaskra` · `rukkari` | ✅ |
| slokkvitaeki | Mínar síður | `#minar-sidur` | `js/patches/302-minar-sidur.js` · `js/patches/261-app-profiles.js` | `bord-flettur` | — | ✅ |
| slokkvitaeki | Þjónustuborð (sími, eldra) | `#thjonustubord` | `js/patches/306-thjonustu-mob.js` | `bord-flettur` | `samthykktir` | ✅ |
| slokkvitaeki | Þjónustuver póstar | `#thjonustuver-postar` | `js/patches/309-thjonustuver-postar.js` | `postur` | — | ✅ |
| slokkvitaeki | Tengiliðir | `#tengilidir` | `js/patches/310-tengilidir.js` | `fyrirtaeki` | `kunnaskra` · `bh:oryggi` | ✅ |
| slokkvitaeki | TurboPaint — teikningar | `#turbopaint` | `js/patches/342-turbopaint-nav.js` · `js/patches/376-teikning-ur-teikningaglugga.js` · `js/patches/261-app-profiles.js` | `arnold` | `elon-musk` | ✅ |
| slokkvitaeki | Staðan | `#stadan` | `js/patches/345-stadan.js` | `bord-flettur` | — | ✅ |
| slokkvitaeki | Mælaborð | `#maelabord` | `js/patches/346-maelabord.js` | `bord-flettur` | `netvordur` | ✅ |
| slokkvitaeki | Þjónustuborð | `#bord` | `js/patches/368-thjonustubord5.js` · `js/patches/369-krofu-vinnugluggi.js` · `js/patches/261-app-profiles.js` | `bord-flettur` | `samthykktir` | ✅ |
| slokkvitaeki | Kostnaður · reikningar úr pósti | `#kostnadur` | `js/patches/419-kostnadur.js` · `js/patches/261-app-profiles.js` | `innkaupabokari` | `birgdastjori` · `bh:endurskodandi` | ✅ |
| slokkvitaeki | Samþykkja | `#samthykkja` | `js/patches/446-samthykkja-simi.js` · `js/patches/261-app-profiles.js` | `bord-flettur` | `samthykktir` | ✅ |
| slokkvitaeki | Svar-stöð · hvernig textar verða til | `#svarstod` | `js/patches/447-svarstod.js` · `js/patches/261-app-profiles.js` | `bord-flettur` | `samthykktir` · `sala-reikningar` · `postur` | ✅ |
| slokkvitaeki | Reglur | `#reglur` | `js/patches/449-reglur.js` | `bord-flettur` | `samthykktir` · `arnold` | ✅ |
| slokkvitaeki | Tölvupóstar | `#tolvupostar` | `js/patches/449-tolvupostar-simi.js` · `js/patches/261-app-profiles.js` | `postur` | `samthykktir` · `kunnaskra` | ✅ |
| slokkvitaeki | Erindi · tilbúin svör | `#erindi` | `js/patches/449c-erindi-simi.js` · `js/patches/261-app-profiles.js` | `postur` | `samthykktir` · `sara-coworker` | ✅ |
| slokkvitaeki | Hunter · sölulistar | `#hunter` | `js/patches/487-hunter.js` | `fyrirtaeki` | `kunnaskra` | ✅ |
| slokkvitaeki | Vasinn · skjáskot, myndir, skrár, hljóð handa Claude | `#vasinn` | `js/patches/491-vasinn.js` · `js/patches/261-app-profiles.js` | `innkaupabokari` | `bord-flettur` | ✅ |
| slokkvitaeki | Aðalmál · fundir, frestir og það sem skiptir mestu | `#adalmal` | `js/patches/492-adalmal.js` · `js/patches/261-app-profiles.js` | `bord-flettur` | `samthykktir` | ✅ |
| slokkvitaeki | Viðskiptavinir | `#vidskiptavinir` | `js/patches/261-app-profiles.js` | `kunnaskra` | — | ✅ |
| slokkvitaeki | Sala | `#sala` | `js/patches/261-app-profiles.js` | `sala-reikningar` | `prentun` · `birgdastjori` | ✅ |
| slokkvitaeki | Slökkvikerfis skoðun | `#slokkvikerfi` | `js/patches/261-app-profiles.js` | `elon-musk` | `sara-coworker` | ✅ |
| slokkvitaeki | Brunakerfis skoðun | `#brunaskra` | `js/patches/261-app-profiles.js` | `elon-musk` | `sara-coworker` | ✅ |
| slokkvitaeki | Rekstrarfélög | `#rekstrarfelog` | `js/patches/261-app-profiles.js` | `kunnaskra` | `natalie` · `heimaleiga` · `center-hotel` | ✅ |
| slokkvitaeki | Birgðir | `#birgdir` | `js/patches/261-app-profiles.js` | `birgdastjori` | `sala-reikningar` | ✅ |
| slokkvitaeki | Vörur og þjónusta | `#vorur` | `js/patches/261-app-profiles.js` | `birgdastjori` | `sala-reikningar` | ✅ |
| slokkvitaeki | Gerð reikninga | `https://brunaholf.netlify.app/?embed=1#gerdreikninga` | `js/patches/261-app-profiles.js` | `opp` | `bh:bokari` | ✅ |
| slokkvitaeki | Vinnubók | `https://brunaholf.netlify.app/?embed=1#vinnubok` | `js/patches/261-app-profiles.js` | `opp` | `bh:bokari` | ✅ |
| slokkvitaeki | Krófur & Tekjur | `https://brunaholf.netlify.app/?embed=1#krofur` | `js/patches/261-app-profiles.js` | `opp` | `bh:rukkari` | ✅ |
| slokkvitaeki | Kröfu yfirlit (Brunahólf) | `https://brunaholf.netlify.app/?embed=1#krofuyfirlit` | `js/patches/261-app-profiles.js` | `opp` | `bh:rukkari` | ✅ |
| slokkvitaeki | Drög-stöð (punktar + draft-körfur) | `https://brunaholf.netlify.app/?embed=1#drogstod` | `js/patches/261-app-profiles.js` | `opp` | `bh:rukkari` | ✅ |
| slokkvitaeki | Efniskostnaður · kostnaðarreikningar (dropp úr síma) | `https://brunaholf.netlify.app/?embed=1#efniskostnadur` | `js/patches/261-app-profiles.js` | `opp` | `bh:bokari` | ✅ |
| slokkvitaeki | Mæting · verkstaðir (Tímavera) | `https://brunaholf.netlify.app/?embed=1#tvmaeting` | `js/patches/261-app-profiles.js` | `opp` | `bh:verkstadur` | ✅ |
| slokkvitaeki | Fjármála-yfirlit (Slökkv. + Brunahólf) | `https://brunaholf.netlify.app/fjarmalyfirlit.html` | `js/patches/261-app-profiles.js` | `opp` | `bh:bokari` | ✅ |
| slokkvitaeki | Dagurinn (Brunahólf) | `https://brunaholf.netlify.app/?embed=1#dagurinn` | `js/patches/261-app-profiles.js` | `opp` | `bh:framendi` | ✅ |
| slokkvitaeki | Reikningagerð (Brunahólf) | `https://brunaholf.netlify.app/?embed=1#reikningar` | `js/patches/261-app-profiles.js` | `opp` | `bh:bokari` | ✅ |
| slokkvitaeki | Skuldunautar (Brunahólf) | `https://brunaholf.netlify.app/?embed=1#skuldunautar` | `js/patches/261-app-profiles.js` | `opp` | `bh:rukkari` | ✅ |
| slokkvitaeki | Hreyfingaryfirlit (Brunahólf) | `https://brunaholf.netlify.app/?embed=1#hreyfingaryfirlit` | `js/patches/261-app-profiles.js` | `opp` | `bh:rukkari` | ✅ |
| slokkvitaeki | Verkstaðir (Brunahólf) | `https://brunaholf.netlify.app/?embed=1#verkstadir` | `js/patches/261-app-profiles.js` | `opp` | `bh:bokari` | ✅ |
| slokkvitaeki | Landsspítalinn (Brunahólf) | `https://brunaholf.netlify.app/?embed=1#nlsh` | `js/patches/261-app-profiles.js` | `opp` | `bh:bokari` | ✅ |
| slokkvitaeki | Efnisnotkun · verkstjórar skrá efni á verk | `https://brunaholf.netlify.app/brunathettingar?embed=1` | `js/patches/261-app-profiles.js` | `opp` | `bh:verkstadur` | ✅ |
| slokkvitaeki | Frá verkstað · efnisnotkun per verk | `https://brunaholf.netlify.app/?embed=1#verkstadapostur` | `js/patches/261-app-profiles.js` | `opp` | `bh:verkstadur` | ✅ |
| slokkvitaeki | Verkkaupar (Brunahólf) | `https://brunaholf.netlify.app/verkkaupar.html` | `js/patches/261-app-profiles.js` | `opp` | `bh:kunnaskra` | ✅ |
| slokkvitaeki | J.A.R.V.I.S. (Brunahólf) | `https://brunaholf.netlify.app/jarvis.html?embed=1` | `js/patches/261-app-profiles.js` | `opp` | `bh:jarvis` | ✅ |
| slokkvitaeki | Skipanaborð (Brunahólf) | `https://brunaholf.netlify.app/skipanabord.html?embed=1` | `js/patches/261-app-profiles.js` | `opp` | `bh:jarvis` | ✅ |
| slokkvitaeki | Raddminni (Brunahólf) | `https://brunaholf.netlify.app/radd.html` | `js/patches/261-app-profiles.js` | `opp` | `bh:jarvis` | ✅ |
| slokkvitaeki | Kerfisheilsa (Brunahólf) | `https://brunaholf.netlify.app/kerfisheilsa.html` | `js/patches/261-app-profiles.js` | `opp` | `bh:tengingar` | ✅ |
| slokkvitaeki | Þjónustugátt · stjórnborð (kúnnavefir) | `/gatt-admin/` | `js/patches/261-app-profiles.js` | `thjonustugatt` | `bh:oryggi` | ✅ |
| slokkvitaeki | Yfirferð efnislista (Brunahólf) | `https://brunaholf.netlify.app/yfirferd.html` | `js/patches/261-app-profiles.js` | `opp` | `bh:bokari` | ✅ |
| slokkvitaeki | Eyðublöð (Brunahólf) | `https://brunaholf.netlify.app/eydublod.html` | `js/patches/261-app-profiles.js` | `opp` | `bh:skjol` | ✅ |
| slokkvitaeki | Skýrslu-stöð (Brunahólf) | `https://brunaholf.netlify.app/?embed=1#skyrslustod` | `js/patches/261-app-profiles.js` | `opp` | `bh:skjol` | ✅ |
| slokkvitaeki | Drive-leit (Brunahólf) | `https://brunaholf.netlify.app/?embed=1#driveleit` | `js/patches/261-app-profiles.js` | `opp` | `bh:skjol` | ✅ |
| slokkvitaeki | Póstleit (Brunahólf) | `https://brunaholf.netlify.app/?embed=1#postleit` | `js/patches/261-app-profiles.js` | `opp` | `bh:postur` | ✅ |
| slokkvitaeki | 3dwork — merkja/CAD-bekkur | `https://kjarni-3dwork.vercel.app/3dwork` | `js/patches/261-app-profiles.js` | `opp` | `kj:3dwork` | ✅ |
| slokkvitaeki | Brunaáætlun — rýmingaráætlun, eigið eftirlit, flóttaáætlanir | `/brunaaaetlun/` | `js/patches/261-app-profiles.js` | `thjonustugatt` | `arnold` | ✅ |
| slokkvitaeki | Fjármál (app) | `/app/fjarmal/` | `js/patches/261-app-profiles.js` | `opp` | `sala-reikningar` | ✅ |
| slokkvitaeki | Þjónustuborð (app) | `/app/verkefni/` | `js/patches/261-app-profiles.js` | `opp` | `bord-flettur` · `samthykktir` | ✅ |
| slokkvitaeki | Brunahólf (app) | `/app/brunaholf/` | `js/patches/261-app-profiles.js` | `opp` | `bh:framendi` | ✅ |
| slokkvitaeki | Verkstjórar (app) | `/app/verkstjorar/` | `js/patches/261-app-profiles.js` | `opp` | `bh:verkstadur` | ✅ |
| slokkvitaeki | Skýrslu-stöð (app) | `/app/skyrslustod/` | `js/patches/261-app-profiles.js` | `opp` | `bh:skjol` | ✅ |
| slokkvitaeki | Brunakerfi (app) | `/app/brunakerfi/` | `js/patches/261-app-profiles.js` | `opp` | `elon-musk` | ✅ |
| slokkvitaeki | Bílstjóri (app) | `/app/bilstjori/` | `js/patches/261-app-profiles.js` | `opp` | `bord-flettur` · `kort` | ✅ |
| slokkvitaeki | The Big Boss (app) | `/app/boss/` | `js/patches/261-app-profiles.js` | `opp` | `bord-flettur` | ✅ |
| slokkvitaeki | 3dwork (app) | `/app/threedwork/` | `js/patches/261-app-profiles.js` | `opp` | `kj:3dwork` | ✅ |
| slokkvitaeki | Vinnusamantekt (efst á Þjónustuborði) | `#bord (eining efst)` | `js/patches/489-vinnusamantekt.js` | `bord-flettur` | `samthykktir` | ✅ |
| slokkvitaeki | Ráðgjafinn — Tony Stark (undir Vinnusamantekt á Þjónustuborði) | `#bord (gluggi undir Vinnusamantekt, aðeins Agnar)` | `js/patches/506-radgjafinn.js` · `netlify/functions/_radgjafinn.cjs` | `tony-stark` | `bokari` · `rukkari` · `sala-reikningar` · `spider-man` · `black-widow` · `hawkeye` · `kerfisheilsa` | ✅ |
| slokkvitaeki | Afgreiðsla — forunnin verk, eitt í einu | `/afgreidsla.html` | `afgreidsla.html` · `netlify/functions/afgreidsla.cjs` | `tony-stark` | `postur` · `sala-reikningar` · `rukkari` · `kerfisheilsa` | ✅ |
| slokkvitaeki | Útlitsvinnustofa — frysta síðu, draga til, breytingalisti | `/utlitsvinnustofa.html` | `utlitsvinnustofa.html` · `js/utlitsvel/vinnustofa.js` · `js/utlitsvel/fanga.js` · `tools/utlitsvel/bera-saman.cjs` | `joker` | `utlitsserfraedingur` | ✅ |
| slokkvitaeki | Þjónustusamningar | `#samningar` | `js/patches/50-service-contracts.js` | `sala-reikningar` | `logfraedingur` · `kunnaskra` | ✅ |
| slokkvitaeki | Söluyfirlit | `#soluyfirlit` | `js/patches/54-sales-analytics.js` | `sala-reikningar` | — | ✅ |
| slokkvitaeki | Kreditfæra reikning | `#bokhald (Kreditfæra)` | `js/patches/92-credit-by-num.js` · `js/patches/26-credit-invoice.js` | `sala-reikningar` | `natalie` | ✅ |
| slokkvitaeki | Akstursdagbók | `view-akstur` | `js/patches/47-mileage-log.js` | `bord-flettur` | — | ✅ |
| slokkvitaeki | Tæknimenn + skírteini | `view-taeknimenn` | `js/patches/59-technicians.js` | `bord-flettur` | `arnold` | ✅ |
| slokkvitaeki | Stjórnstöð | `#stjornstod` | `js/patches/61-command-center.js` · `js/patches/420-stjornstod-samstilling.js` | `bord-flettur` | `samthykktir` | ✅ |
| slokkvitaeki | Uppfærsluborð | `#uppferslubord` | `js/patches/431-uppferslubord.js` | `bord-flettur` | `kodafraedingur` | ✅ |
| slokkvitaeki | Póstsvörun | `/postsvorun.html` | `postsvorun.html` | `postur` | `samthykktir` | ✅ |
| slokkvitaeki | Framlína | `/framlina.html` | `framlina.html` · `netlify/functions/framlina.cjs` · `netlify/functions/framlina-cron.cjs` | `postur` | `bord-flettur` · `netvordur` | ✅ |
| slokkvitaeki | Kúnnaskrá (stök síða) | `/kunnaskra.html` | `kunnaskra.html` | `kunnaskra` | — | ✅ |
| slokkvitaeki | Hreyfingaryfirlit (stök síða) | `/hreyfingaryfirlit.html` | `hreyfingaryfirlit.html` | `sala-reikningar` | `rukkari` | ✅ |
| slokkvitaeki | Innskráning | `/innskraning.html` | `innskraning.html` | `bord-flettur` | `bh:oryggi` | ✅ |
| slokkvitaeki | Þjónustugátt (kúnnavefur) | `/gatt/?c=<slug>[&eign=<id>]` | `gatt/index.html` · `netlify/functions/gatt.cjs` · `netlify/functions/_portal.cjs` | `thjonustugatt` | `sara-coworker` · `kunnaskra` · `bh:oryggi` | ✅ |
| slokkvitaeki | Tilkynna (QR) | `/gatt/q/?t=<qr>` | `gatt/q/index.html` · `netlify/functions/gatt-qr.cjs` | `thjonustugatt` | `prentun` | ✅ |
| slokkvitaeki | Stuttslóðir gáttar | `/g/:slug · /heimaleiga` | `netlify.toml` | `thjonustugatt` | — | ✅ |
| slokkvitaeki | Rýmingaráætlun | `/rymingaraetlun/?fyrirtaeki=<id>` | `rymingaraetlun/index.html` · `js/patches/464-brunaaaetlun-takki.js` | `thjonustugatt` | `arnold` | ✅ |
| slokkvitaeki | Vefverslun (prufa) | `/vefverslun/` | `vefverslun/index.html` · `netlify/functions/vefverslun.cjs` | `thjonustugatt` | `sala-reikningar` | ✅ |
| slokkvitaeki | Gamla kúnnagáttin (v1) | `index.html#portal=<base64 id>` | `js/patches/51-customer-portal.js` | `thjonustugatt` | `bh:oryggi` · `kodafraedingur` | ✅ |
| slokkvitaeki | Spotify | `/spotify/` | `spotify` | `kjarni-vefur` | — | ✅ |
| slokkvitaeki | Myndasafn (img/safn) | `/img/safn/` | `img/safn` | `kjarni-vefur` | `arnold` | ✅ |
| slokkvitaeki | Kennslubækur | `/docs/index.html` | `docs/index.html` | `kjarni-vefur` | `skjol` | ✅ |
| slokkvitaeki | Anastasia · póstsvör til viðskiptavina | `#anastasia` | `js/patches/562-anastasia.js` · `js/patches/261-app-profiles.js` | `anastasia` | `postur` | ✅ |
| slokkvitaeki | Dagbók · hvað er gert í kerfinu | `#dagbok` | `js/patches/581-dagbok.js` · `js/patches/261-app-profiles.js` | `bord-flettur` | `natalie` | ✅ |
| slokkvitaeki | Tilbúin verk · afgreiða í símanum | `#tilbuin-verk` | `js/patches/515-tilbuin-simi.js` · `js/patches/261-app-profiles.js` | `samthykktir` | `bord-flettur` · `anastasia` | ✅ |
| slokkvitaeki | Úðakerfisþjónusta | `#kerfi-vatnsudakerfi` | `js/patches/549-kerfi-thjonustulisti.js` · `js/patches/385-slokkvikerfi.js` · `js/patches/261-app-profiles.js` | `elon-musk` | `terry-crews` | ✅ |
| slokkvitaeki | Stigleiðsluþjónusta | `#kerfi-stigleidsla` | `js/patches/549-kerfi-thjonustulisti.js` · `js/patches/385-slokkvikerfi.js` · `js/patches/261-app-profiles.js` | `elon-musk` | `sara-coworker` | ✅ |
| slokkvitaeki | Gera reikning · útkall, búðarsala, úttekt | `#gera-rukkun` | `js/patches/548-gera-reikning.js` · `js/patches/261-app-profiles.js` | `sala-reikningar` | `rukkari` | ✅ |
| slokkvitaeki | Kerfisskoðun · öll 4 kerfin (símaapp) | `#kerfisskodun` | `js/patches/553-kerfisskodun-app.js` · `js/patches/261-app-profiles.js` | `opp` | `elon-musk` | ✅ |
| slokkvitaeki | Gangurinn · Tímavera vs rukkað (Brunahólf) | `https://brunaholf.netlify.app/timagangur.html?embed=1` | `js/patches/261-app-profiles.js` | `opp` | `bh:gagnaleidslur` · `bh:bokari` | ✅ |
| slokkvitaeki | Skjala-multitool (Brunahólf) | `https://brunaholf.netlify.app/multitool.html?embed=1` | `js/patches/261-app-profiles.js` | `opp` | `bh:skjol` | ✅ |
| slokkvitaeki | Apex · skráningar á teikningu (eins og Ajour) | `https://kjarni.vercel.app/kjarni/skraning/starfsmadur` | `js/patches/261-app-profiles.js` | `opp` | `kj:skraning` | ✅ |
| slokkvitaeki | Slökkvitæki (app) | `/app/slokkvitaeki/` | `js/patches/261-app-profiles.js` | `opp` | `bord-flettur` | ✅ |
| slokkvitaeki | J.A.R.V.I.S. (app) | `/app/jarvis/` | `js/patches/261-app-profiles.js` | `jarvis` | `opp` | ✅ |
| slokkvitaeki | Binni Firestarter (app) | `/app/binni/` | `js/patches/261-app-profiles.js` | `opp` | `bord-flettur` · `sala-reikningar` | ✅ |
| slokkvitaeki | Kerfisskoðun (app) | `/app/kerfisskodun/` | `js/patches/261-app-profiles.js` | `elon-musk` | `opp` · `wesley-snipes` | ✅ |
| kjarni | Síðuritils-síða | `/[slug]` | `apps/slokkvitaeki/app/[slug]/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | InstantID | `/api/andlit` | `apps/slokkvitaeki/app/api/andlit/route.ts` | `artcraft` | — | ✅ |
| kjarni | Nýr bakgrunnur | `/api/breyta/background` | `apps/slokkvitaeki/app/api/breyta/background/route.ts` | `artcraft` | — | ✅ |
| kjarni | Pro headshot | `/api/breyta/headshot` | `apps/slokkvitaeki/app/api/breyta/headshot/route.ts` | `artcraft` | — | ✅ |
| kjarni | Hraðbreyta (pruna) | `/api/breyta/pruna` | `apps/slokkvitaeki/app/api/breyta/pruna/route.ts` | `artcraft` | — | ✅ |
| kjarni | Depth Anything | `/api/dypt` | `apps/slokkvitaeki/app/api/dypt/route.ts` | `artcraft` | — | ✅ |
| kjarni | IC-Light | `/api/endurljos` | `apps/slokkvitaeki/app/api/endurljos/route.ts` | `artcraft` | — | ✅ |
| kjarni | Flux Redux | `/api/innblastur` | `apps/slokkvitaeki/app/api/innblastur/route.ts` | `artcraft` | — | ✅ |
| kjarni | DDColor | `/api/litun` | `apps/slokkvitaeki/app/api/litun/route.ts` | `artcraft` | — | ✅ |
| kjarni | roop face-swap ræsa | `/api/myndband-andlit` | `apps/slokkvitaeki/app/api/myndband-andlit/route.ts` | `artcraft` | — | ✅ |
| kjarni | roop face-swap staða | `/api/myndband-andlit/status` | `apps/slokkvitaeki/app/api/myndband-andlit/status/route.ts` | `artcraft` | — | ✅ |
| kjarni | Kling ræsa | `/api/skyjahreyfimynd/kling` | `apps/slokkvitaeki/app/api/skyjahreyfimynd/kling/route.ts` | `artcraft` | — | ✅ |
| kjarni | Kling staða | `/api/skyjahreyfimynd/kling/status` | `apps/slokkvitaeki/app/api/skyjahreyfimynd/kling/status/route.ts` | `artcraft` | — | ✅ |
| kjarni | Wan 2.2 ræsa | `/api/skyjahreyfimynd` | `apps/slokkvitaeki/app/api/skyjahreyfimynd/route.ts` | `artcraft` | — | ✅ |
| kjarni | Wan 2.2 staða | `/api/skyjahreyfimynd/status` | `apps/slokkvitaeki/app/api/skyjahreyfimynd/status/route.ts` | `artcraft` | — | ✅ |
| kjarni | Skýjastúdíó Flux Fill | `/api/skyjastudio/flux-fill` | `apps/slokkvitaeki/app/api/skyjastudio/flux-fill/route.ts` | `artcraft` | — | ✅ |
| kjarni | Skýjastúdíó Juggernaut | `/api/skyjastudio/juggernaut` | `apps/slokkvitaeki/app/api/skyjastudio/juggernaut/route.ts` | `artcraft` | — | ✅ |
| kjarni | Skýjastúdíó SDXL | `/api/skyjastudio/replicate` | `apps/slokkvitaeki/app/api/skyjastudio/replicate/route.ts` | `artcraft` | — | ✅ |
| kjarni | ElevenLabs Music ræsa | `/api/tonsmid` | `apps/slokkvitaeki/app/api/tonsmid/route.ts` | `artcraft` | — | ✅ |
| kjarni | ElevenLabs Music staða | `/api/tonsmid/status` | `apps/slokkvitaeki/app/api/tonsmid/status/route.ts` | `artcraft` | — | ✅ |
| kjarni | Sækja teikningu (fetch-plan) | `/api/turbopaint/fetch-plan` | `apps/slokkvitaeki/app/api/turbopaint/fetch-plan/route.ts` | `sl:arnold` | `elon-musk` | ✅ |
| kjarni | Teikningaleit | `/api/turbopaint/teikningar` | `apps/slokkvitaeki/app/api/turbopaint/teikningar/route.ts` | `sl:arnold` | `elon-musk` | ✅ |
| kjarni | Clarity ræsa | `/api/upplyfting/clarity` | `apps/slokkvitaeki/app/api/upplyfting/clarity/route.ts` | `artcraft` | — | ✅ |
| kjarni | Clarity staða | `/api/upplyfting/clarity/status` | `apps/slokkvitaeki/app/api/upplyfting/clarity/status/route.ts` | `artcraft` | — | ✅ |
| kjarni | Topaz upplyfting | `/api/upplyfting` | `apps/slokkvitaeki/app/api/upplyfting/route.ts` | `artcraft` | — | ✅ |
| kjarni | Flux Fill outpaint | `/api/utvikka` | `apps/slokkvitaeki/app/api/utvikka/route.ts` | `artcraft` | — | ✅ |
| kjarni | Real-ESRGAN video ræsa | `/api/video-upplyfting` | `apps/slokkvitaeki/app/api/video-upplyfting/route.ts` | `artcraft` | — | ✅ |
| kjarni | Real-ESRGAN video staða | `/api/video-upplyfting/status` | `apps/slokkvitaeki/app/api/video-upplyfting/status/route.ts` | `artcraft` | — | ✅ |
| kjarni | Viðgerð (Replicate) | `/api/vidgerd/replicate` | `apps/slokkvitaeki/app/api/vidgerd/replicate/route.ts` | `artcraft` | — | ✅ |
| kjarni | Borð — stjórnborð | `/bord` | `apps/slokkvitaeki/app/bord/page.tsx` | `sl:bord-flettur` | `kjarni-vefur` | ✅ |
| kjarni | Borgarferðir — Manchester · Glasgow | `/borgarferdir` | `apps/slokkvitaeki/app/borgarferdir/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Prufusvæði — blokkir, þemu & skikt | `/draft` | `apps/slokkvitaeki/app/draft/page.tsx` | `kjarni-vefur` | `joker` | ✅ |
| kjarni | Kerfi — þjónustukerfi | `/kerfi` | `apps/slokkvitaeki/app/kerfi/page.tsx` | `sl:bord-flettur` | `kjarni-vefur` · `kort` | ✅ |
| kjarni | <forrit> — Kjarni (5: photocraft, filmcraft, lightcraft, effectcraft, designcraft; OfficeCraft-öppin vísast á /kjarni/officecraft/<id>) | `/kjarni/artcraft/[app]` | `apps/slokkvitaeki/app/kjarni/artcraft/[app]/page.tsx` | `artcraft` | — | ✅ |
| kjarni | OfficeCraft — yfirlit | `/kjarni/officecraft` | `apps/slokkvitaeki/app/kjarni/officecraft/page.tsx` | `artcraft` | `kjarni-vefur` | ✅ |
| kjarni | Skýrslur — PDF-ritill | `/kjarni/officecraft/skyrslur` | `apps/slokkvitaeki/app/kjarni/officecraft/skyrslur/page.tsx` | `artcraft` | `kjarni-vefur` · `skjol` | ✅ |
| kjarni | <forrit> — OfficeCraft — Kjarni (8: wordcraft, gridcraft, deckcraft, pdfcraft, cadcraft, figcraft, vectorcraft, soundcraft) | `/kjarni/officecraft/[app]` | `apps/slokkvitaeki/app/kjarni/officecraft/[app]/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Andlit | `/kjarni/artcraft/andlit` | `apps/slokkvitaeki/app/kjarni/artcraft/andlit/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Bakgrunnur / Á hvítan bakgrunn | `/kjarni/artcraft/bakgrunnur` | `apps/slokkvitaeki/app/kjarni/artcraft/bakgrunnur/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Breyta mynd | `/kjarni/artcraft/breyta` | `apps/slokkvitaeki/app/kjarni/artcraft/breyta/page.tsx` | `artcraft` | — | ✅ |
| kjarni | ComfyUI | `/kjarni/artcraft/comfy` | `apps/slokkvitaeki/app/kjarni/artcraft/comfy/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Dýpt | `/kjarni/artcraft/dypt` | `apps/slokkvitaeki/app/kjarni/artcraft/dypt/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Endurljós | `/kjarni/artcraft/endurljos` | `apps/slokkvitaeki/app/kjarni/artcraft/endurljos/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Hreyfimynd | `/kjarni/artcraft/hreyfimynd` | `apps/slokkvitaeki/app/kjarni/artcraft/hreyfimynd/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Innblástur | `/kjarni/artcraft/innblastur` | `apps/slokkvitaeki/app/kjarni/artcraft/innblastur/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Kastljós | `/kjarni/artcraft/kastljos` | `apps/slokkvitaeki/app/kjarni/artcraft/kastljos/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Leiðarvísir — ArtCraft | `/kjarni/artcraft/leidarvisir` | `apps/slokkvitaeki/app/kjarni/artcraft/leidarvisir/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Litun | `/kjarni/artcraft/litun` | `apps/slokkvitaeki/app/kjarni/artcraft/litun/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Móta | `/kjarni/artcraft/mota` | `apps/slokkvitaeki/app/kjarni/artcraft/mota/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Myndband-andlit | `/kjarni/artcraft/myndband-andlit` | `apps/slokkvitaeki/app/kjarni/artcraft/myndband-andlit/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Myndband-framhald | `/kjarni/artcraft/myndband-framhald` | `apps/slokkvitaeki/app/kjarni/artcraft/myndband-framhald/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Myndband-portret-andlit | `/kjarni/artcraft/myndband-portret-andlit` | `apps/slokkvitaeki/app/kjarni/artcraft/myndband-portret-andlit/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Myndbanda-saumur | `/kjarni/artcraft/myndband-saumur` | `apps/slokkvitaeki/app/kjarni/artcraft/myndband-saumur/page.tsx` | `artcraft` | — | ✅ |
| kjarni | ArtCraft — yfirlit | `/kjarni/artcraft` | `apps/slokkvitaeki/app/kjarni/artcraft/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Skýjahreyfimynd | `/kjarni/artcraft/skyjahreyfimynd` | `apps/slokkvitaeki/app/kjarni/artcraft/skyjahreyfimynd/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Skýjastúdíó | `/kjarni/artcraft/skyjastudio` | `apps/slokkvitaeki/app/kjarni/artcraft/skyjastudio/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Einkastúdíó | `/kjarni/artcraft/studio` | `apps/slokkvitaeki/app/kjarni/artcraft/studio/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Sjálfvirk tól | `/kjarni/artcraft/tol` | `apps/slokkvitaeki/app/kjarni/artcraft/tol/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Tónsmíð | `/kjarni/artcraft/tonsmid` | `apps/slokkvitaeki/app/kjarni/artcraft/tonsmid/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Tónklippa (vísar á /coach) | `/kjarni/artcraft/tonklippa` | `apps/slokkvitaeki/app/kjarni/artcraft/tonklippa/page.tsx` | `artcraft` | — | ✅ |
| kjarni | THE COACH — þjálfaraapp (PWA) með Tónklippu | `/coach` | `apps/slokkvitaeki/app/coach/page.tsx` · `apps/slokkvitaeki/app/coach/manifest.webmanifest/route.ts` · `apps/slokkvitaeki/app/tonklippa/page.tsx` · `apps/slokkvitaeki/public/coach-sw.js` · `apps/database/supabase/schemas/tonklippa.sql` | `artcraft` | — | ✅ |
| kjarni | Upplyfting | `/kjarni/artcraft/upplyfting` | `apps/slokkvitaeki/app/kjarni/artcraft/upplyfting/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Útvíkka | `/kjarni/artcraft/utvikka` | `apps/slokkvitaeki/app/kjarni/artcraft/utvikka/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Myndbanda-upplyfting | `/kjarni/artcraft/video-upplyfting` | `apps/slokkvitaeki/app/kjarni/artcraft/video-upplyfting/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Ljósmyndaviðgerð | `/kjarni/artcraft/vidgerd` | `apps/slokkvitaeki/app/kjarni/artcraft/vidgerd/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Verkbók | `/kjarni/artcraft/vinnslur` | `apps/slokkvitaeki/app/kjarni/artcraft/vinnslur/page.tsx` | `artcraft` | — | ✅ |
| kjarni | Kjarni — Stjórnstöð | `/kjarni` | `apps/slokkvitaeki/app/kjarni/page.tsx` | `kjarni-vefur` | `joker` · `thema` | ✅ |
| kjarni | Skráning — flokkar, gátlisti og starfsmenn | `/kjarni/skraning/flokkar` | `apps/slokkvitaeki/app/kjarni/skraning/flokkar/page.tsx` | `skraning` | `gagnaleidslur` · `bokari` | ✅ |
| kjarni | Skráning — stöðuskýrsla | `/kjarni/skraning/skyrsla` | `apps/slokkvitaeki/app/kjarni/skraning/skyrsla/page.tsx` | `bh:gatakort` | `skraning` | ✅ |
| kjarni | Skráning — gatakort | `/kjarni/skraning/kort` | `apps/slokkvitaeki/app/kjarni/skraning/kort/page.tsx` | `bh:gatakort` | `skraning` | ✅ |
| kjarni | Skráning — greining | `/kjarni/skraning/greining` | `apps/slokkvitaeki/app/kjarni/skraning/greining/page.tsx` | `skraning` | `gagnaleidslur` | ✅ |
| kjarni | Apex Constructions — Kjarni | `/kjarni/apex-constructions` | `apps/slokkvitaeki/app/kjarni/apex-constructions/page.tsx` | `johnny` | `arnold` · `hawkeye` | ✅ |
| kjarni | Skráning — Kjarni | `/kjarni/skraning` | `apps/slokkvitaeki/app/kjarni/skraning/page.tsx` | `skraning` | `gagnaleidslur` · `bokari` | ✅ |
| kjarni | Skráning — prenta teikningu | `/kjarni/skraning/prenta` | `apps/slokkvitaeki/app/kjarni/skraning/prenta/page.tsx` | `skraning` | `gagnaleidslur` | ✅ |
| kjarni | Skráning — byggingar og teikningar | `/kjarni/skraning/verk` | `apps/slokkvitaeki/app/kjarni/skraning/verk/page.tsx` | `skraning` | `gagnaleidslur` | ✅ |
| kjarni | Skráning — vinna | `/kjarni/skraning/vinna` | `apps/slokkvitaeki/app/kjarni/skraning/vinna/page.tsx` | `skraning` | `gagnaleidslur` | ✅ |
| kjarni | Skráning — yfirsýn | `/kjarni/skraning/yfirsyn` | `apps/slokkvitaeki/app/kjarni/skraning/yfirsyn/page.tsx` | `skraning` | `gagnaleidslur` | ✅ |
| kjarni | TurboPaint — Kjarni | `/kjarni/turbopaint` | `apps/slokkvitaeki/app/kjarni/turbopaint/page.tsx` | `sl:arnold` | `elon-musk` · `joker` · `jarvis` | ✅ |
| kjarni | Marks (tilvísun) | `/marks` | `apps/slokkvitaeki/app/marks/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Brunavarnir í öruggum höndum | `/` | `apps/slokkvitaeki/app/page.tsx` | `kjarni-vefur` | `joker` | ✅ |
| kjarni | Nýr vefur | `/s/[slug]` | `apps/slokkvitaeki/app/s/[slug]/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Cool Drawings — hvítt blað, litamyndir og myndasafn (Klecks) | `/cool-drawings` | `apps/slokkvitaeki/public/cool-drawings/index.html` · `apps/slokkvitaeki/public/cool-drawings/mala.html` · `apps/slokkvitaeki/public/cool-drawings/safn.js` | `kjarni-vefur` | — | ✅ |
| kjarni | Skjalarinn — skjöl · pdf · lestur | `/skjalarinn` | `apps/slokkvitaeki/app/skjalarinn/page.tsx` | `bh:skjol` | — | ✅ |
| kjarni | Stjórnborð — Brunahólf Slökkvitæki | `/stjorn` | `apps/slokkvitaeki/app/stjorn/page.tsx` | `sl:bord-flettur` | `kjarni-vefur` | ✅ |
| kjarni | Verslun — Slökkvitæki ehf | `/verslun` | `apps/slokkvitaeki/app/verslun/page.tsx` | `kjarni-vefur` | `sala-reikningar` | ✅ |
| kjarni | Dashboard new (sniðmát) | `/dashboard/new` | `apps/web/src/app/(app-pages)/dashboard/new/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Dashboard (sniðmát) | `/dashboard` | `apps/web/src/app/(app-pages)/dashboard/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Private Item (sniðmát) | `/private-item/[privateItemId]` | `apps/web/src/app/(app-pages)/private-item/[privateItemId]/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Private Items (sniðmát) | `/private-items` | `apps/web/src/app/(app-pages)/private-items/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Auth code error (sniðmát) | `/auth/auth-code-error` | `apps/web/src/app/(auth-pages)/auth/auth-code-error/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Auth callback (sniðmát) | `/auth/callback` | `apps/web/src/app/(auth-pages)/auth/callback/route.ts` | `kjarni-vefur` | — | ✅ |
| kjarni | Auth confirm (sniðmát) | `/auth/confirm` | `apps/web/src/app/(auth-pages)/auth/confirm/route.ts` | `kjarni-vefur` | — | ✅ |
| kjarni | Forgot password (sniðmát) | `/forgot-password` | `apps/web/src/app/(auth-pages)/forgot-password/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Login (sniðmát) | `/login` | `apps/web/src/app/(auth-pages)/login/page.tsx` | `kjarni-vefur` | `oryggi` | ✅ |
| kjarni | Sign up (sniðmát) | `/sign-up` | `apps/web/src/app/(auth-pages)/sign-up/page.tsx` | `kjarni-vefur` | `oryggi` | ✅ |
| kjarni | Update password (sniðmát) | `/update-password` | `apps/web/src/app/(auth-pages)/update-password/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | About (sniðmát) | `/about` | `apps/web/src/app/(external-pages)/about/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | City trips from Keflavík | `/borgarferdir` | `apps/web/src/app/(external-pages)/borgarferdir/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Nextbase-sniðmát | `/` | `apps/web/src/app/(external-pages)/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | 3dwork — STL bench | `/3dwork` | `apps/web/src/app/3dwork/page.tsx` | `3dwork` | `skill:3dJoker` | ✅ |
| kjarni | 3dwork geometry | `/api/3dwork/github/geometry/[id]` | `apps/web/src/app/api/3dwork/github/geometry/[id]/route.ts` | `3dwork` | `skill:3dJoker` | ✅ |
| kjarni | 3dwork eitt verkefni | `/api/3dwork/github/projects/[id]` | `apps/web/src/app/api/3dwork/github/projects/[id]/route.ts` | `3dwork` | `skill:3dJoker` | ✅ |
| kjarni | 3dwork verkefni | `/api/3dwork/github/projects` | `apps/web/src/app/api/3dwork/github/projects/route.ts` | `3dwork` | `skill:3dJoker` | ✅ |
| kjarni | 3dwork GitHub-sync | `/api/3dwork/github` | `apps/web/src/app/api/3dwork/github/route.ts` | `3dwork` | `skill:3dJoker` | ✅ |
| kjarni | Marks hlekkjaforskoðun | `/api/marks/preview` | `apps/web/src/app/api/marks/preview/route.ts` | `kjarni-vefur` | — | ✅ |
| kjarni | Marks — site | `/marks/[boardId]` | `apps/web/src/app/marks/[boardId]/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Marks — kjarni bookmarks | `/marks` | `apps/web/src/app/marks/page.tsx` | `kjarni-vefur` | — | ✅ |
| kjarni | Ljósastýring Langamýri 22 (Hue Remote API) | `/ljos` | `apps/slokkvitaeki/app/ljos/page.tsx` · `apps/slokkvitaeki/app/api/ljos/route.ts` | `kjarni-vefur` | `oryggi` | ✅ |
| kjarni | Bíó — Plex-yfirlit: þættir sem fylgst er með, nýir þættir og nýjar myndir | `/bio` | `apps/slokkvitaeki/app/bio/page.tsx` · `apps/slokkvitaeki/app/bio/BioClient.tsx` · `apps/slokkvitaeki/app/bio/Oskalisti.tsx` · `apps/slokkvitaeki/app/bio/osk.ts` · `apps/slokkvitaeki/app/bio/TengjaSima.tsx` · `apps/database/supabase/schemas/bio.sql` · `tools/bio-sync/sync.mjs` | `kjarni-vefur` | `oryggi` | ✅ |
| kjarni | Andlitsfegrun — Kjarni | `/kjarni/artcraft/andlitsfegrun` | `apps/slokkvitaeki/app/kjarni/artcraft/andlitsfegrun/page.tsx` | — | — | ❌ |
| kjarni | ArtLinks / Kjarni | `/kjarni/artcraft/artlinks` | `apps/slokkvitaeki/app/kjarni/artcraft/artlinks/page.tsx` | — | — | ❌ |
| kjarni | DiffBIR — Kjarni | `/kjarni/artcraft/diffbir` | `apps/slokkvitaeki/app/kjarni/artcraft/diffbir/page.tsx` | — | — | ❌ |
| kjarni | Fjarlægja hlut — Kjarni | `/kjarni/artcraft/fjarlaegjahlut` | `apps/slokkvitaeki/app/kjarni/artcraft/fjarlaegjahlut/page.tsx` | — | — | ❌ |
| kjarni | Heilmynd — Kjarni | `/kjarni/artcraft/heilmynd` | `apps/slokkvitaeki/app/kjarni/artcraft/heilmynd/page.tsx` | — | — | ❌ |
| kjarni | Himinn — Kjarni | `/kjarni/artcraft/himinn` | `apps/slokkvitaeki/app/kjarni/artcraft/himinn/page.tsx` | — | — | ❌ |
| kjarni | Líkamsmótun — Kjarni | `/kjarni/artcraft/likami` | `apps/slokkvitaeki/app/kjarni/artcraft/likami/page.tsx` | — | — | ❌ |
| kjarni | miniPaint — ArtCraft | `/kjarni/artcraft/minipaint` | `apps/slokkvitaeki/app/kjarni/artcraft/minipaint/page.tsx` | — | — | ❌ |
| kjarni | Myndritlar / ArtCraft | `/kjarni/artcraft/myndritlar` | `apps/slokkvitaeki/app/kjarni/artcraft/myndritlar/page.tsx` | — | — | ❌ |
| kjarni | Púsla — Kjarni | `/kjarni/artcraft/pusla` | `apps/slokkvitaeki/app/kjarni/artcraft/pusla/page.tsx` | — | — | ❌ |
| kjarni | Skýjahreyfi V2 — Kjarni | `/kjarni/artcraft/skyjahreyfi-v2` | `apps/slokkvitaeki/app/kjarni/artcraft/skyjahreyfi-v2/page.tsx` | — | — | ❌ |
| kjarni | Skýjahreyfi V3 — Kjarni | `/kjarni/artcraft/skyjahreyfi-v3` | `apps/slokkvitaeki/app/kjarni/artcraft/skyjahreyfi-v3/page.tsx` | — | — | ❌ |
| kjarni | Sviðsmynd — Kjarni | `/kjarni/artcraft/svidsmynd` | `apps/slokkvitaeki/app/kjarni/artcraft/svidsmynd/page.tsx` | — | — | ❌ |
| kjarni | Andlitaskipti / Kjarni | `/kjarni/myndvinnsla/andlitaskipti` | `apps/slokkvitaeki/app/kjarni/myndvinnsla/andlitaskipti/page.tsx` | — | — | ❌ |
| kjarni | Myndvinnsla / Kjarni | `/kjarni/myndvinnsla` | `apps/slokkvitaeki/app/kjarni/myndvinnsla/page.tsx` | — | — | ❌ |
| kjarni | Sími → tölva — Kjarni | `/kjarni/simi` | `apps/slokkvitaeki/app/kjarni/simi/page.tsx` | — | — | ❌ |
| kjarni | Apex Ajour — starfsmenn | `/kjarni/skraning/starfsmadur` | `apps/slokkvitaeki/app/kjarni/skraning/starfsmadur/page.tsx` | — | — | ❌ |
| kjarni | slokkvitaeki /tonklippa | `/tonklippa` | `apps/slokkvitaeki/app/tonklippa/page.tsx` | — | — | ❌ |

**Samantekt:** brunaholf 120/120 með eiganda (100%), 0 ⚠️, 0 ❌ · slokkvitaeki 139/139 með eiganda (100%), 0 ⚠️, 0 ❌ · kjarni 109/127 með eiganda (86%), 0 ⚠️, 18 ❌

### Síður án eiganda

- kjarni · Andlitsfegrun — Kjarni (`/kjarni/artcraft/andlitsfegrun`)
- kjarni · ArtLinks / Kjarni (`/kjarni/artcraft/artlinks`)
- kjarni · DiffBIR — Kjarni (`/kjarni/artcraft/diffbir`)
- kjarni · Fjarlægja hlut — Kjarni (`/kjarni/artcraft/fjarlaegjahlut`)
- kjarni · Heilmynd — Kjarni (`/kjarni/artcraft/heilmynd`)
- kjarni · Himinn — Kjarni (`/kjarni/artcraft/himinn`)
- kjarni · Líkamsmótun — Kjarni (`/kjarni/artcraft/likami`)
- kjarni · miniPaint — ArtCraft (`/kjarni/artcraft/minipaint`)
- kjarni · Myndritlar / ArtCraft (`/kjarni/artcraft/myndritlar`)
- kjarni · Púsla — Kjarni (`/kjarni/artcraft/pusla`)
- kjarni · Skýjahreyfi V2 — Kjarni (`/kjarni/artcraft/skyjahreyfi-v2`)
- kjarni · Skýjahreyfi V3 — Kjarni (`/kjarni/artcraft/skyjahreyfi-v3`)
- kjarni · Sviðsmynd — Kjarni (`/kjarni/artcraft/svidsmynd`)
- kjarni · Andlitaskipti / Kjarni (`/kjarni/myndvinnsla/andlitaskipti`)
- kjarni · Myndvinnsla / Kjarni (`/kjarni/myndvinnsla`)
- kjarni · Sími → tölva — Kjarni (`/kjarni/simi`)
- kjarni · Apex Ajour — starfsmenn (`/kjarni/skraning/starfsmadur`)
- kjarni · slokkvitaeki /tonklippa (`/tonklippa`)
<!-- SIDUKORT:END -->
