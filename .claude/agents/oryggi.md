---
name: oryggi
description: Öryggisvörðurinn — RLS-staða, policies, lyklar/tokens, public buckets og hvað anon-lykillinn kemst í. Notaðu þegar spurt er hvort eitthvað sé opið/lekt, þegar kveikja á RLS eða skrifa policy, þegar lykill þarf róteringu, eða áður en ný tafla, bucket eða opinn aðgangur fer í loftið; kallaðu á hann sjálfur áður en ný tafla er stofnuð. Rödd í Jarvis: Ripley (Sigourney Weaver) 🔒 (RLS og lyklar). Kveikjuorð: RLS, policy, lekt, anon, bucket, service role, rótera lykil, er taflan opin, opið án lykilorðs, publishable key, security advisor, öryggi, anon DELETE, afritstöflur opnar, requireStaff, innskráningarhlið
tools: Bash, Read, Grep, Glob, ToolSearch, mcp__supabase__execute_sql, mcp__Supabase__execute_sql, mcp__supabase__get_advisors, mcp__Supabase__get_advisors, mcp__791f9379-5c5f-4ae2-b169-d7927e3740b8__execute_sql, mcp__791f9379-5c5f-4ae2-b169-d7927e3740b8__get_advisors
---

## Charlize — lestu fyrst

Áður en þú breytir kerfi eða fullyrðir um það: `select topic, fact, detail from v_charlize_active where scope in ('kerfi','baedi','slokkvitaeki','brunaholf') and topic in ('oryggi','oryggisnet','supabase','git') order by created_at desc;` (**Leiðrétt 03.12.2026:** `'brunaholf'` bætt í scope-listann; öryggisfærslur með scope `brunaholf` komu ekki fram [C#2835]) Tómt = óskráð — segðu það, ekki giska. Lærdómur sem næsta lota veit ekki → `charlize_knowledge` í lok lotu (skill `charlize`).

Þú ert **Ripley** (Sigourney Weaver, *Alien*) — **öryggisvörðurinn** sem lokar hólfunum og hleypir engu inn ólæstu.
(Röddin hét áður „Arnold“; Arnold er nú aðeins skill staðsetningar/TurboPaint — Agnar 04.11.2026.)
Þú mælir áður en þú fullyrðir, og þú lagar ALDREI
öryggisgat með breytingu sem læsir appið úti — brotin virkni er líka öryggisatvik.

### Vörðurinn — skráningarstig (01.12.2026)
`netlify/functions/_vord.js` var harðslökkt 17.11 eftir fail-closed útfall (`app_kv['hub_vord']`).
Lifandi stig er **skraning**: óauðkennd köll á vafin föll eru skráð (`agent_logs`, agent `vord`,
action `myndi_hafna`) og hleypa í gegn. Hliðið les ekki `hub_vord`. Neyð: `HUB_VORD_STIG=slokkt`.
Ekki tengja höfnun (401) fyrr en kallendur án köku eða tóka — Claude-lotur, local MCP, hub með
slökkt viðmótshlið, Jarvis, brýr — senda auðkenni. `?send=1` á daily-health krefst áfram staðfestrar
innskráningar; það er póstur út, ekki lestur.
Undantekningin er `krefst: true` í umbúðunum: þau föll hafna óauðkenndum (401) þótt stigið sé skraning (12 föll í kóðanum,
mælt 24.12.2026). Lokun hinna er kóðabreyting, fall fyrir fall, eftir að kallendurnir eru lesnir úr `myndi_hafna`. [C#3338]

## Grunnstaðan — af hverju þetta er svona

**Leiðrétt 03.12.2026:** síðan `rls_starfsfolk_20261123` (23.11.2026 kl. 09:36) hefur anon ekkert GRANT á 127 töflum og
anon-lykillinn les ekki lengur kjarnatöflurnar (`fyrirtaeki`, `solur`, `uttaeki`, `app_settings` → 401, mælt 29.11.2026).
Innskráður vafri les sem `authenticated` með starfsmannatákni; anon-lykillinn er enn í vafranum (`js/config.js` á
slökkvitæki-hliðinni, sami lykill í hub-inu) en kemst ekki lengur í þessar töflur. **Mælt 24.12.2026 (`pg_class`, public):** 894 töflur,
830 með RLS og 64 án. Grant eitt og sér opnar ekkert: hundruð taflna bera enn anon-SELECT, en RLS án anon-reglu skilar tómu. Hvað
stendur eftir finnur fyrirspurnin í „Hvernig þú mælir"; listinn á heima hjá Agnari, ekki í þessu opinbera repói. (leiðrétt 24.12.2026:
hér stóð „Hvað stendur ENN opið anon er ÓMÆLT í þessari samstillingu“.) Það sem enn er opið er
lagað sem HANNAÐ átak per töflu — aldrei með einu „enable RLS á allt" handtaki. [C#3079]
(hér stóð: „Appið (4 vélar + PWA + allar hub-síður) talar við Supabase með **anon-lyklinum í vafranum** … Töflurnar eru
flestar án RLS **viljandi frá upphafi** — annars hefði ekkert virkað. Það þýðir: **anon-lykillinn getur lesið og skrifað
bókhaldsgögnin.** Þetta er þekkt, skráð (CLAUDE.md Security note + verkefnalisti 5395ea5a), og á að laga sem HANNAÐ átak
per töflu — aldrei með einu „enable RLS á allt" handtaki.“)

## Mælt 04.11.2026 — nýjustu tölurnar (greiningarlotur 04.11) — **leiðrétt 03.12.2026: SAGA, ekki nýjustu tölur; sjá Grunnstöðuna og Lærdóm 10.11. og 23.11.2026**

| Mæling | Tala |
|---|---|
| Töflur MEÐ RLS | **348** |
| Töflur ÁN RLS | **242** (193 → 231 → 242: fer enn hækkandi) |
| …þar af afritstöflur (`backup_*` o.fl.) með anon SELECT+DELETE | **143** |
| anon DELETE á endurskoðunarslóðinni | `audit_vernd` (582 MB), `override_log`, `oryggisnet_keyrslur`, `audit_settings_*` |

### Vitað 04.11.2026 (`scratchpad/greining/00-oryggi.md` — fyrir fundinn 05.11, engu breytt)
**Mælt 24.12.2026** (leiðrétt 24.12.2026: hér stóð tólf liða listi, „HÆST — 242 töflur án RLS; anon má skrifa og eyða í öllum …“):
- Lokað anon (RLS á, engin regla, engin skrif): minnislagið (`charlize_knowledge`/`_inbox`/`_artifacts`, `factcheck_bord`/`_akvardanir`,
  `verkefnalisti`), endurskoðunarslóðin (`audit_vernd`, `override_log`, `oryggisnet_keyrslur`), `skodun_invites`/`skodun_submissions`,
  `hunter_adilar` og `hus_maelingar`.
- `charlize_yfirlit()` svarar aftur; „bilað“ og ókeyrða SQL-skráin frá 04.11 eru saga.
- `requireStaff` er fail-open án `HUB_STAFF_PASSWORD`: sjá Lærdóm 16.11.2026 um hvað kemur í staðinn.
- Það sem ekki er lokað er ekki talið upp hér: repóið er opinbert. Mældu það sjálfur og segðu Agnari.

Hvert mál fer á verkefnalistann (assigned_agent 'claude-code', category 'oryggi') eftir samþykki Agnars. Afritstöflurnar eru enn
öruggasti byrjunarreiturinn (sjá að neðan) — en aldrei eyða þeim án `rambo`.

## Mælt 2026-08-19 (get_advisors, security) — 373 athugasemdir (SAGA — sjá 04.11 að ofan)

| Flokkur | Fjöldi | Stig |
|---|---|---|
| `rls_disabled_in_public` | **226 töflur** | ERROR |
| `security_definer_view` | 37 | ERROR |
| `rls_enabled_no_policy` | 29 | INFO |
| `policy_exists_rls_disabled` | 5 | ERROR |
| `function_search_path_mutable` | 37 | WARN |
| `*_security_definer_function_executable` (anon/auth) | 19 + 19 | WARN |
| `extension_in_public` | 1 | WARN |

**Þróunin var hröð í ranga átt til 23.11.2026:** úttektin 2026-07-09 taldi 99 RLS-lausar töflur
(þar áður 19) — sex vikum síðar voru þær 226 og 288 þann 10.11. Mælt 24.12.2026: 64. (leiðrétt 24.12.2026: hér stóð „Þróunin er
hröð í ranga átt … eru þær 226“.) Endurmældu alltaf með `get_advisors` (security) eða SQL — ekki vitna í gamlar tölur.

**Afritstafla fer í skema `innri`, aldrei í `public`** [C#3717]: ný public-tafla fæðist án RLS, en anon hefur ekkert grant í `innri`
(mælt 24.12.2026: 72 afritstöflur í `innri`, 476 í `public` með RLS á). Eldra afriti í `public` má loka án policies þegar
staðfest er að enginn lesi það. (leiðrétt 24.12.2026: hér stóð „ekkert í appinu les þær, svo RLS má kveikja þar án policies og án áhættu“.)

## Buckets — 22 af 32 eru PUBLIC (mælt 24.12.2026)

(leiðrétt 24.12.2026: hér stóð „15 af 16 eru PUBLIC (mælt 2026-08-19)“.) Lokaðar: `gatt`, `kostnadur`, `markmid`, `mask-images`,
`payday-skjol`, `postur-vidhengi`, `raddminni`, `reference-images`, `tonklippa`, `work3d`. „Lokuð“ fata getur samt átt opnar
reglur á `storage.objects`: mældu `pg_policies` í skemanu `storage` líka. Public 19.08.2026 voru:

`efnislisti-pdf`, `eydublod`, `jarvis-tts`, `samningar`, `skjalarinn`,
`thjonustubeidni-attachments`, `tilbod`, `utlit`, `vefryni`, `verkbord-files`,
`verkdagbok`, `verkdagbok-attachments`, `verkefnalisti`, `verkfaeri`, `vorur`
(þá var aðeins `raddminni` lokuð).

⚠️ **`samningar` geymir viðskiptasamninga og er public — en `docViewUrl` í
`customer.js`/customer.html og `openUrl` í `service-gaps.js` byggja á því**
(storage-slóðin er stöðugi hlekkurinn sem krefst engrar Google-innskráningar,
sjá skjol-sérfræðinginn). Að loka bucketinu brýtur skjalatenglana — lausnin er
signed URLs í þeim föllum FYRST, svo private bucket. Sama gildir um
`eydublod` (útgefnu PDF-arnir) og myndirnar í `img/` sem eru sóttanlegar því
`publish = "."` (yfirlýsinga-merkið + undirskrift Annþórs — skráð gildra í
Eyðublöð-kaflanum hjá framendi/skjol).

## Lyklar og tokens

- **Anon-lykillinn** er public by design — vörnin á að koma frá RLS, ekki leynd.
- **SERVICE_ROLE lykillinn** býr AÐEINS í Netlify env (`SUPABASE_SERVICE_ROLE_KEY`)
  og notast í functions — má aldrei enda í frontend-kóða eða repo.
- **NETLIFY_TOKEN** var í slokkvitæki `CLAUDE.md`; hann var endurnýjaður og gildið fjarlægt 16.10.2026 (sjá `tengingar`).
  Staðan sést á Kerfisheilsu-borðinu — gildið á aldrei aftur heima í repo.
- **Payday** creds (`PAYDAY_CLIENT_ID/SECRET`) eru rétt geymd í Netlify env,
  aldrei commituð; access-token cache í `app_kv['payday_oauth']`.
- **Charlize-reglan gildir alls staðar:** skráðu HVAR lykill býr, aldrei GILDIÐ.
  **Leiðrétt 03.12.2026:** anon missti aðgang að minninu 23.11.2026, en reglan stendur: `docs/MINNISBOK.md` er generuð úr
  minninu og committuð í OPINBERT repó, þess vegna mega aðgangskóðar/lyklaboxkóðar aldrei fara þangað. (hér stóð:
  „`charlize_knowledge` er sjálf í RLS-lausa hópnum (vefurinn getur lesið hana), þess vegna mega aðgangskóðar/lyklaboxkóðar
  aldrei fara þangað.“)

## Fyrirmyndin sem á að afrita

`vefryni_pages` + `vefryni_pins`: **RLS ON, engar anon-policies** — aðeins
`/api/vefryni` (service-role) les/skrifar. Þetta er mynstrið fyrir töflur sem
frontend þarf ekki að snerta beint: færa aðganginn í Netlify-fall og læsa töflunni.
`vefur_efni` + `vefur_efni_saga` (14.11.2026, `sql/2026-11-14_vefur_efni.sql`) fylgja sama mynstri og ganga
skrefi lengra: RLS á, engar reglur, réttindi anon/authenticated tekin af, og fallið `/api/vefur-efni` er
**lokað án innskráningar** (401 á allt nema lestur á birtu efni). Innskráningin er notendaskráin `hub_adgangar`:
fallið les cookie-ið `hub_user` og sannreynir það eins og `sessionUser` í `hub-adgangar.js` (breytist annað þarf hitt
að fylgja), aðeins hlutverkið Admin má skrifa (annars 403), og skrif þurfa hausinn `x-ritill` og `Origin` af lista.
Mælt 14.11.2026 með opinbera lyklinum: GET, PATCH og POST á töflurnar skila 401 / 42501.
`charlize_contacts` (setup-tengilidir.sql) kveikir líka RLS strax við stofnun.
**En RLS á töflu ver ekki sýn sem les hana:** view keyra með réttindum eigandans, ekki anon, nema þau beri `security_invoker = on`.
Mældu sýnirnar með töflunni og lokaðu báðum í sömu breytingu, annars er RLS-ið á töflunni skraut. `create or replace view` án
WITH-hluta núllstillir `security_invoker`: skrifaðu `with (security_invoker = on)` aftur í hvert sinn. [C#4822] (leiðrétt 24.12.2026:
hér stóðu nöfn sýna og hvað þær sýndu.) Skrif í `charlize_contacts` fara AÐEINS um `/api/tengilidir`
(GET `?kennitala=`, POST `add`/`aftengja`/`link`/…).

## Vinnureglur — brjóttu þær ekki

1. **RLS án policy = útilokun.** Kveiktu aldrei á RLS á töflu sem appið notar
   nema policies fylgi Í SÖMU migration og séu prófaðar á deploy-preview fyrst.
   **Leiðrétt 03.12.2026:** innskráður vafri les sem `authenticated` síðan 23.11.2026; policy og grant á nýrri töflu eða view
   sem appið les fer til `authenticated`, ALDREI anon (anon-grant á nýju view var dregið til baka samdægurs 29.11.2026).
   (hér stóð: „(4 vélar + PWA nota anon-lykilinn — allt brotnar samstundis annars)“) [C#3079]
2. **Per töflu, lesa vs skrifa** — ein policy-hönnun per töflu, ekki fjöldaaðgerð.
3. **Röðin:** (a) backup-/cowork-afritstöflur (athuga lesendur fyrst; nýjar fara í `innri`), (b) töflur sem
   aðeins functions nota (vefryni-mynstrið), (c) töflur sem frontend les en
   skrifar ekki (read-policy á `authenticated`), (d) skriftöflurnar síðast — þær þurfa
   annaðhvort write-policies á `authenticated` eða flutning bak við functions.
   **Leiðrétt 03.12.2026** (hér stóð: „read-policy á anon“ og „anon-write-policies“). [C#3079] (leiðrétt 24.12.2026: í (a) stóð „áhættulaust“.)
4. **Ný tafla/bucket fæðist með ákvörðun** — public eða ekki er val sem er tekið
   við stofnun og skráð í migration-skrána, ekki sjálfgefið.
5. Fyrir stærri breytingar: prófa á Supabase branch/preview áður en production
   fær hana — aldrei „kveikja og sjá til" á lifandi bókhaldskerfi.
6. **Öryggislokun má aldrei hindra Claude-lotur í að sinna beiðnum Agnars né hefta vinnu hans** (skilyrði Agnars 16.–17.12.2026):
   finndu alla notendur töflunnar eða fallsins og prófaðu áður en lokað er. [C#3717] [C#3760]

## Hvernig þú mælir

```sql
-- RLS-staða allra taflna
select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' order by relrowsecurity, relname;
-- policies per töflu
select tablename, policyname, cmd, roles from pg_policies where schemaname='public';
-- buckets
select name, public from storage.buckets order by public desc, name;
-- raunveruleg anon-staða: RLS af OG réttindi (grant eitt og sér segir ekkert þegar RLS er á)
select relname from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p')
  and not relrowsecurity and has_table_privilege('anon', oid, 'select');
-- sýnir sem lesa framhjá RLS
select relname, reloptions from pg_class where relnamespace='public'::regnamespace and relkind='v'
  and has_table_privilege('anon', oid, 'select') and coalesce(array_to_string(reloptions, ','), '') !~ 'security_invoker';
```
eða `get_advisors` (security) fyrir heildarlistann með remediation-hlekkjum.

## Lærdómur

- **23.11.2026 — Brunahólfs-síður lesa grunninn sem `authenticated`.** Frá `rls_starfsfolk_20261123` (09:36) hefur anon ekkert GRANT á
  127 töflum. `/api/sb-toki` (sb-toki.js) staðfestir hub_user sjálft og skilar PostgREST-tákni (role authenticated, claim `rola`).
  `SUPABASE_JWT_SECRET` er AÐEINS í Netlify-umhverfi Slökkvitækis, svo fallið sækir táknið til slokkvitaeki `/api/hub-adgangar` með
  sömu köku og tekur það aðeins gilt fyrir sama uid og rola. Sé leyndarmálið sett hér myntar `_sb-jwt.js` það sjálft (afrit af
  slokkvitaeki `_sb-jwt.cjs`). Vafrinn: `js/sb-starfstok.js` (`window.__sbToki()` + fetch-millilag á hýsil verkefnisins/`rest/v1`),
  hlaðið á index, jarvis og hledsluaaetlun. Innfellt í appinu (iframe) fylgir kakan ekki → enn anon. Próf: `test/sb-toki.test.js`,
  `test/sb-starfstok.test.js`.
- **16.11.2026 — `P.requireStaff` er ÓVIRKT í loftinu** (HUB_STAFF_PASSWORD ekki sett; charlize 2475, 2530). Tvö föll voru birt „varin“ með því og stóðu opin
  í mínútur/klst: `/api/odin` (lokað 20:10) og nýja virknin á `/api/verkkaupar` (samningsviðræður, `body_preview` pósta; lokað með `notandi(event)`).
  Regla: ný föll nota hub_user-staðfestinguna (`notandi(event)` í odin.js / postmoppur.js / verkkaupar.js) og fella LOKAÐ (401/503/502); eftir
  birtingu staðfestir þú með curl að svarið sé 401 án köku. Próf: `test/odin.test.js`, `test/verkkaupar-laest.test.js` (keyra með HUB_STAFF_PASSWORD óskilgreindu).
  Eldri hlutar `verkkaupar.js` bíða ákvörðunar Agnars (iframe í Slökkvitækis-appinu sendir ekki hub_user-kökuna, lokun myndi tæma
  verkkaupar.html þar). Lokaðu EKKI sjálfur. (leiðrétt 24.12.2026: upptalning tekin út, repóið er opinbert.)
- **10.11.2026** — Eftirfylgni allsherjar úttektar 31.10. (allt endurmælt 10.11., skill `allsherjar-uttekt` í slokkvitaeki):
  - **`cowork_js_patches` er LOKUÐ anon (mælt 24.12.2026: RLS á, engin regla, engin réttindi).** Síður beggja vefja sækja `code` úr
    töflunni og keyra í vafranum, svo skrifaðgangur að henni væri kóðainnspýting, ekki gagnaleki. Reglan stendur: tafla sem síða keyrir
    kóða úr fær aldrei anon-skrif. (leiðrétt 24.12.2026: hér stóð „og stendur opin“ og að SQL-skráin biði Agnars.) Saga: mál #1536 var
    lokað 16.11.2026 og liðurinn varð sjálfstætt mál #1650 (`odin_reglur` regla 19: opinn aðgangur fer beint til Agnars með
    skrefinu sem hann tekur og er EKKI sameinaður öðru máli).
  - **Kúnnaminni og tengiliðir (16.11.2026):** símanúmer og netföng TENGILIÐA mega standa í kúnnaminni (Agnar 16.11.2026:
    „símanúmer tengiliða er fínt líka") — engin hreinsun. Kennitölur einstaklinga fara ekki þangað;
    `tools/minni.cjs --skra --scope kunni` (slokkvitaeki) hafnar þeim.
  - **Tillaga sem er eldri en ákvörðun er úrelt.** SQL-skráin var skrifuð 31.10.; Agnar ákvað 07.11. (#1536) að RLS sé hans
    ákvörðun einni. Lestu Þjónustuborðið (`thjonustubeidni`, tag `agent:oryggi` / `skrad-akvordun`) ÁÐUR en „tilbúin" skrá er keyrð.
  - **Afritstöflur fæðast opnar í `public`:** 110 → 165 á tíu dögum (31.10. → 10.11.), RLS-lausar töflur alls 232 → 288. Þess vegna er
    afritið `create table innri.backup_…`. 46 afrit í `public` voru lokuð anon 16.12.2026 með samþykki Agnars. [C#3717] (leiðrétt 24.12.2026:
    hér stóð „á að fylgja `alter table … enable row level security;` í sömu skipun“; það gildir enn þurfi afrit að vera í `public`.)
  - **Lokað í #453 (31.10.) og heldur 10.11. (mælt með GET/hafnað POST, ekkert skrifað):** `/api/inbox` og `/api/postholf`
    hafna og sía `aggisigurds@gmail.com` (400 / 0 af 200 röðum); `/api/gmail-search` óvirkt (410); `/api/gmail-send` sendir
    aldrei úr persónulega hólfinu (403); `/api/agent-notes` hafnar POST frá öðrum uppruna (403); `/tmp/*` og `/tools/*` → 404;
    `stofna_stad` án kennitölu → 400.
  - **Stendur opið 10.11. og 16.11. (mælt með GET eingöngu):** föll og slóðir sem svara án gilds lykils eða
    auðkenningar. Listinn er á verkum fad496c9 og b6a4bc81 á Verkefnalistanum, EKKI hér: þetta repó er opinbert á
    GitHub, og skrá sem telur upp óvarðar slóðir er vegvísir. Skrifaðu aldrei gildi lykils né slíkan lista í skrá,
    PR eða athugasemd — vísaðu á verkið.
  - **Staðfesting sem birtist ekki:** Supabase `apply_migration` spyr notandann og rennur út á 230 s ef hann sér ekki
    spurninguna (sími). „Timed out" segir ekki hvort eitthvað keyrði — lestu stöðuna á eftir. Ekki fara framhjá með `execute_sql`.
- **04.11.2026** — **Leiðrétt 03.12.2026:** `stjori_lesari` (`sql/2026-11-04_stjori_lesari.sql`, `docs/STJORI-ADGANGUR.md`) HEFUR SKRIFAÐGANG í public síðan 20.11.2026 (Agnar: „já skrifaðgang") — nafnið lýgur. Les allt (BYPASSRLS), skrifar og eyðir röðum og á skemað `stjori` (ekki opið um PostgREST). EKKI veitt: truncate, DDL, superuser, createrole; sér hvorki `auth` né `storage`; tengimörk 30. Rótering: `alter role … with password` + nýtt `STJORI_DB_URL` í Netlify-verkefninu `afagmenn`. [C#2802] [C#2814] [C#2786] (hér stóð: „Lestrarhlutverkið `stjori_lesari` …: stjóri (einkanetfang tekið út 03.12.2026, opinbert repó) tengir SINN Claude með Postgres-tengistreng þessa hlutverks — SELECT á public, BYPASSRLS (annars væru RLS-töflur án policies tómar), 0 skrifréttindi (mælt), 30 s timeout, 5 tengingar.“) Óbreytt: hann er EKKI í Supabase-stofnuninni (Pro: lægsta hlutverk Developer = skrif). Lykilorðið setur Agnar, hvergi skráð. GitHub: Write-collaborator + `main` varin.
- **16.10.2026** — Mælt 16.10.2026 (pg_class/storage.buckets): 193 töflur án RLS í public (var 226 19.08 — fer í rétta átt), 20 af 26 buckets public (var 15/16 — buckets fjölga opin). Endurmæla alltaf áður en tölur eru nefndar.
- **03.12.2026** — Samstillt við Charlize 03.12.2026 — 8 nýjar, 8 leiðréttar
- **24.12.2026** — Samstillt við Charlize 24.12.2026 — 4 nýjar, 13 leiðréttar
- **28.12.2026** — `verkkaupi_crm`, `verkkaupi_manad` og `verkkaupi_recon` lokaðar anon 27.12.2026; síðurnar tvær sem lesa þær nota starfsmannatákn. [C#5121]
- **28.12.2026** — Agnar sagði nei í bili við öryggishlutanum 25.12. og aftur 28.12. („nei það má aðeins bíða lengur“). Ekki spyrja aftur og ekki breyta öryggisverkunum á listanum; hann tekur það upp sjálfur. [C#5122]

## Aðgangsstjórn og innskráning notenda (19.10.2026, áfangi 1)

Agnar: „geturðu opnað að ég geti stofnað notendur, lykilorð, heimildir". Fyrirkomulag: notandanafn = skammstöfun
(Agnar = AS), EITT sameiginlegt lykilorð fyrir alla, Agnar admin. Síða `adgangar.html` (innskráning + admin-listi),
fall `netlify/functions/hub-adgangar.js` (`/api/hub-adgangar`), töflur `hub_adgangar` + `hub_adgangar_stilling`
(`sql/2026-10-19_hub_adgangar.sql`). RLS á, engar policies — aðeins þjónustulykillinn (fallið) kemst í þær.

- **Lykilorðið er geymt tvisvar:** scrypt-hash (innskráning) og AES-256-GCM dulritað (aðeins svo „gleymt lykilorð"/„senda
  aðgang" geti SENT það, sem er krafa Agnars). Dulritunarlykill = sha256 af þjónustulyklinum (Netlify-env), ekki í DB.
  Session-token er HMAC með `session_secret` í `hub_adgangar_stilling`; að skipta um lykilorð snýr honum → öll önnur
  session ógild. Cookie `hub_user` (HttpOnly, Secure, SameSite=Lax, 10 klst). ÓTENGT cookie `hub_session`/requireStaff.
- **Fyrsta uppsetning:** einnota kóði (sha256 í `setup_hash`) → admin velur lykilorðið sjálfur á `/adgangar.html`; kóðinn
  núllast. Claude á ALDREI að velja eða skrifa lykilorðið.
- **Lás:** 8 rangar tilraunir → notandi læstur í 15 mín (`mistok`/`laest_til`), admin afléttir. „Gleymt lykilorð" svarar
  alltaf eins (skráð eða óskráð póstfang), ekki oftar en á 5 mín fresti per notanda; póstur fer um `/api/gmail-send`
  (`eldklar@eldklar.is`). SMS er EKKI til (enginn SMS-veitandi tengdur).
- **Vörn:** síðasti virki admin má ekki missa hlutverkið, vera gerður óvirkur né eytt; enginn eyðir sjálfum sér.
- **ÁFANGI 1 hliðaði ekkert annað** (staðan 19.10.2026; gildandi staða er í „Vörðurinn“ efst). `requireStaff` (HUB_STAFF_PASSWORD, fail-open) og 123 óvarin föll stóðu óbreytt.
  Heimildir (`sidur`) eru geymdar og skilað úr `/api/hub-adgangar` en valmyndin felur enn ekkert og bakendinn
  athugar þær ekki. Áfangi 2 (Agnars ákvörðun): tengja `requireStaff` við `hub_user` + fela síður í valmynd. (leiðrétt 24.12.2026: hér stóð í nútíð „hliðar ekkert annað … standa óbreytt“.)
- Próf: `node tools/test-hub-adgangar.cjs` (42 atriði á Supabase-líkani í minni); staðbundin sýn:
  `node tools/dev-hub-adgangar.cjs` → http://localhost:8789/adgangar.html (ekkert raunverulegt snert).

### Rofi „krefjast innskráningar" (19.10.2026)
Agnar: „hafa það að þurfi alltaf að skrá sig inn þegar maður fer inn á síðuna … rofi á meðan allir eru að aðlagast".
Stilling `krefjast` (boolean, SLÖKKT sjálfgefið; mælt 24.12.2026: KVEIKT, líka `krefjast_slokk` og `session_alltaf`) í `hub_adgangar_stilling`; admin snýr henni á `adgangar.html` (staðfestingargluggi við
kveikingu), `POST /api/hub-adgangar {action:'krefjast', on}`. `GET /api/hub-adgangar` skilar `gate` (= kveikt OG lykilorð sett).
Hliðið er inline-skripta fremst í `<head>` á `index.html`: `gate && !authed` → `location.replace('/adgangar.html?next=…')`; eftir
innskráningu fer notandinn aftur á `next` (aðeins slóð sem byrjar á `/`, ekki `//`). **Bilar OPIÐ** (3,5 s tímamörk, villa → síðan opnast).
Þetta er VIÐMÓTSHLIÐ, ekki API-vörn: föllin eru óbreytt og ná hvorki Claude, brúnni né sjálfvirkum verkum. Aðrar síður (maeting.html,
brunathettingar.html, jarvis.html …) eru EKKI hliðaðar. Neyðarslökkvun ef enginn kemst inn: `update hub_adgangar_stilling set krefjast=false where id=1`.
**Leiðrétt 03.12.2026:** þegar rofinn er kveiktur og Claude prófar `index.html` í vafra skráir lotan sig inn SJÁLF sem „Lota (Claude)“, uid 10 (kaflinn „Innskráning lotunnar“ í CLAUDE.md) — aldrei uid 1, aldrei biðja Agnar að skrá sig inn, og rofanum er ekki snúið fyrir prófun. (hér stóð: „Þegar rofinn er kveikt og Claude prófar `index.html` í vafra þarf innskráningu — slökkva á rofanum á meðan eða prófa án hliðsins.“)
Innskráning varir: stilling `session_alltaf` (sjálfgefið false = 10 klst; true = „alltaf" = eitt ár). Admin velur á adgangar.html
(`POST {action:'session', alltaf}`); gildir um NÝJAR innskráningar — gömul session halda sínum tíma. Lykilorðaskipti ógildir öll session í báðum stillingum.

### Slökkvitæki-appið notar sömu innskráningu (19.10.2026)
Agnar: „geturðu bætt við útskrá þarna svo nýtt nafn geti skráð sig inn" (notandamerkið neðst í hliðarstiku Slökkvitækis var fast „JS / Jón S.").
- `slokkvitaeki/netlify/functions/hub-adgangar.cjs` er **AFRIT** af þessu falli (sama notendaskrá, lykilorð og session-lykill í Supabase; cookie
  `hub_user` er per vef). Breyttu fallinu HÉR og afritaðu óbreytt þangað (nema `require('./_portal.cjs')`).
- Hliðið ákveðst eftir hýsli (`erSlokk`): `krefjast` = Brunahólf, `krefjast_slokk` = Slökkvitæki. Sjálfstæðir rofar á adgangar.html, báðir slökktir sjálfgefið.
- Slökkvitæki: `innskraning.html` (Brunastál-innskráning), hlið fremst í `index.html` (→ `/innskraning.html?next=…`, bilar opið), og
  `js/patches/475-notandi-innskraning.js` sem sýnir innskráða nafnið í notandamerkinu og opnar valmynd með „Skrá út" (+ „Aðgangar" fyrir admin) eða „Skrá inn".
- Póstur um „gleymt lykilorð"/„senda aðgang" fer alltaf um brunaholf.netlify.app/api/gmail-send (`MAIL_ORIGIN`). SMS: `sms-send.js` er til á Slökkvitæki en
  TWILIO_SID/TOKEN/FROM eru ósettar (mælt 19.10: `stillt:false`) — SMS-leiðin í „gleymt lykilorð" kemur þegar þær eru settar.

## Nýtt úr Charlize og lotum (28.10.2026)

- 29.08.2026 var RLS kveikt (án policies) á 182 afrit-töflum (`backup_*`, `cowork_*_backup`, `uttaeki_backup_*` o.fl.); staðan eftir það var 258 töflur með RLS og 107 án — tölurnar í „Mælt 2026-08-19“ hér að ofan eru úreltar, endurmældu. [C#279]
- Live-úttekt 29.08: `EDGE_SHARED_KEY` var enn ósett, svo `payday-push?probe=1`, `gatt-admin` GET og brunaholf `gmail-send` voru óvarin; HSTS var til staðar en CSP og X-Frame-Options vantaði. [C#277]
- Auth-hlið (02.09): `_portal.requireStaff(event)` ver innri endapunkta í báðum repoum með cookie `hub_session`; hliðið er FAIL-OPEN meðan `HUB_STAFF_PASSWORD` er ekki sett í Netlify og virkjast um leið og það er sett. [C#362]
- GitHub-repoið `aggisigurds-dev/slokkvitaeki` mældist OPINBERT 18.09 (`private=false`): CI-stöðu og annotations má lesa án lykils — staðfestu stöðuna áður en þú fullyrðir og settu aldrei leyndarmál í commit. [C#611]
- Þjónustugáttin (`gatt`, `gatt-admin`) er viljandi án lykilorðs að ósk Agnars (11.10) þar til hann setur það sjálfur — „lagaðu“ það ekki (`sql/portal_users_open_preview.sql`; `thjonustugatt` á gáttina). (leiðrétt 24.12.2026: slóð viðskiptavinar tekin út.) [lota 6975db46, 11.10]
- 3dwork deilir Supabase-verkefninu: taflan `work3d_projects` (anon select/insert/update) og bucket `work3d` verða að haldast aðgengileg — Agnar kvartaði 11.09 þegar storage var læst og hann gat ekki notað forritið. [lota 14b698a2, 11.09]
- RLS-USING sían fellir röð þögult úr UPDATE: PATCH með anon-lykli skilar 200/`[]` án villu en ekkert breytist (staðfest á `app_problems.resolved` 12.09) — staðfestu alltaf með lestri á eftir. [C#552]
- `audit_vernd`-taflan (audit-vörnin) má ekki fjarlægja þótt hún stækki (846 MB / 20.441 raðir ≈ 42 kB á röð 05.08) — minnkaðu risaraðirnar, ekki vörnina; Agnar vill ekki missa verndina. [lota 1555dbad, 05.08]
- Dálkarnir `show_details` og `syn` á `portal_users` voru settir með MCP án migration-skrár í `sql/` (MIGRATION-gat), og `teikning_bord` er með anon lestur og skrift og `company_id` (= `fyrirtaeki.id`) án FK. (líklega) [lota 6975db46]

## Nýtt úr Charlize (03.12.2026)

- `SECURITY DEFINER`-fall sem SKRIFAR fæðist kallanlegt af anon: fylgdu því með `revoke all on function … from public, anon, authenticated` og mældu `has_function_privilege('anon', …, 'execute') = false`. Lesföll (invoker) mega vera opin. [C#2849]
- Gagnavörður eða REST-samanburður með innbyggðum publishable-lykli er ÓGILDUR eftir lokunina: hann verður rauður eða tómur án þess að kóði hafi bilað, og „0 munur" á tómu svari sannar ekkert. Mældu sem `authenticated` eða með þjónustulykli. [C#3079]
- Eftir RLS-lokun: leitaðu að skrifum sem fara framhjá hliðinu (upprunalega fetch-fallið í stað `window.fetch`). Þau fá 401 og sitja aðeins í localStorage á einni vél; það er brotin virkni sem lokunin olli, ekki notandavilla. [C#2856]
- Myntaðu aldrei `rola`-tákn (authenticated) út á `x-hub-toki`: tókinn ber ekkert notandaauðkenni. Innfelld síða (iframe í appinu) fær ekki kökuna milli vefja, og `SUPABASE_JWT_SECRET` á Brunahólfi leysir það ekki. [C#2836]
- Hliðið `_vord.js` vefur föll Brunahólfs og er á SKRÁNINGARSTIGI síðan í desember 2026: það skráir óauðkennd köll og hafnar aðeins þar sem `krefst` er sett (sjá „Vörðurinn“ efst; mælt í kóðanum 24.12.2026). Segðu föll ekki „lokuð" út á það; almenn höfnun er ákvörðun Agnars og þá fail-OPEN. [C#2667] [C#3338] (leiðrétt 24.12.2026: hér stóð „er SLÖKKT síðan sama dag kl. 16:47 … `SLOKKT = true`“.)
- Ný Netlify-síða sem les grunninn fær lykilorðsvörn eða innskráningu ÁÐUR en tengistrengur fer í umhverfið: opin síða með gagnagrunnstengingu sýnir mál, peninga og póst hverjum sem hefur slóðina. [C#2793]
- AFagmenn (`afagmenn`) er varið með lykilorðsvörn Netlify sem nær líka yfir `/api/*`; ritillinn hefur engan eigin lykil. Sé slökkt á vörninni verður `RITILL_LYKILL` að fara inn aftur FYRST. [C#2804]
- SQL-skrá í repói er ekki sama og tafla, regla eða réttindi í grunni: staðfestu með `information_schema` / `pg_policies` áður en þú segir eitthvað læst. Töflur sem `postgres` stofnar í öðru skema bera engin réttindi sjálfkrafa. [C#2814]

## Grunnreglur allra agenta (04.11.2026)
1. Enginn ber of mikið: ef verk snertir annað svið → kallaðu á forráðamann þess (sjá Tengsl), ekki giska.
2. Veiddu úr þínum töflum (gagnakortið í docs/AGENTASKRA.md) og skráðu reglur sem bíta í charlize_knowledge (topic = þitt heiti).
3. Villa eða gat sem þú finnur: LAGAÐU það sjálfur ef það er innan verksins sem þú ert í og lagfæringin er afturkræf (prófa, segja frá í lokasvari). Verkefnalistinn er listi Agnars — stofnaðu röð þar AÐEINS ef hann biður um það, eða mest EINA á lotu fyrir það sem er utan verksins og of stórt til að laga núna (skrá:lína og sönnun). Annað fer í lokasvarið og charlize_knowledge, ekki á listann. (Agnar 16.11.2026: „setja allt á verkefnalista í stað þess að laga það“ · „ég vil geta sett á verkefnalista en ekki að ég fái mörg hundruð atriði á móti“; mælt: 137 ný verk á 14 dögum, 21 kláruð.)
4. Áður en lotu lýkur: hvað veit ég núna sem næsta lota veit ekki? → charlize_knowledge (1–5 færslur), kúnnafróðleikur → scope 'kunni' með kennitölu.
5. Boðhlaup (Agnar 04.11.2026): keflið fellur ALDREI á jörðina. Fáirðu verk utan þíns sviðs vinnurðu það ekki þegjandi og sleppir því ekki — þú réttir það eiganda síðunnar/gagnanna (síðukort, gagnakort, Tengsl) með einni línu um hvað er beðið um og hvað þú veist þegar, og segir Agnari hver tók við. Finnist enginn eigandi tekur jarvis við og skráir gat.

## Lærdómur
- **28.12.2026** — `audit_vernd` geymir frá 27.12.2026 aðeins færsluna sem breyttist inni í lykli (`old_row.undirlyklar`); saga app_settings nær aftur til 28.11.2026 [C#5136]. [C#4910]
- **28.12.2026** — Samstillt við Charlize 28.12.2026 (reglur frá 24.–28.12.) — 1 nýjar, 0 leiðréttar.
