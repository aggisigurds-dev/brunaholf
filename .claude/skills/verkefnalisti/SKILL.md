---
name: verkefnalisti
description: >
  The Verkefnalisti task board workflow (Agnar's Claude task board) — how to pick
  up work at the start of a session, move a task through beidni → i_vinnu →
  i_yfirferd → klarad, attach the required result screenshot, and read the feedback
  column when a task bounces back from review. Use at the start of any work session
  to check open work, and whenever moving a task through the board.
  Kveikjuorð: verkefnalisti, beiðni, beidni, i_vinnu, i_yfirferd, klarad, settu á borðið, athuga opin verk.
---
> ⚠️ **Afrit** — frumrit í ../slokkvitaeki/.claude/skills/verkefnalisti/SKILL.md (samstillt 2027-01-01). Breyttu þar.

> Charlize: `select topic, fact from v_charlize_active where topic = 'vinnulag' or fact ilike '%verkefnalisti%';` — vinnulag Agnars. Verkefnin sjálf eru á verkefnalistanum; lærdómur fer í skill `charlize`.

# Verkefnalisti — Claude task board

Agnar queues work for Claude on a shared board. **Standing instruction (2026-07-30):
at the start of a work session, look at open work before starting anything new.**

- **Read the board:** `GET https://brunaholf.netlify.app/api/verkefnalisti` — returns
  `{ tasks: [ … ] }` with every row (756 of 756, mælt 30.12.2026; leiðrétt 30.12.2026: hér stóð „at most 500 rows“). Counts only: `?tolur=1`. The ones that matter are `status` in `beidni` (requested) and `i_vinnu`
  (in progress).
- **States:** `beidni` → `i_vinnu` → `i_yfirferd` (Agnar approves) → `klarad`.
- **Move a task:** `POST /api/verkefnalisti { action:'update', id, status, … }`.
  ⚠️ The field is `status` (English), NOT `stada` — and the API **silently
  ignores unknown fields**, so a `stada` update returns ok:true while the
  status stays put (bit for real 2026-08-19).
- **`claude_notes`** is Claude's reply text on the task. ⚠️ `update` OVERWRITES it: read the old text first and append a
  dated line. `feedback` is Agnar's channel and is appended automatically; Claude does not write there.

## Ný verk á listann: þakið
- Listinn er listi AGNARS. Lota stofnar mest EITT nýtt verk, og aðeins fyrir það sem er utan verksins og of stórt til að laga
  núna, nema hann biðji sjálfur um fleiri (VERKEFNALISTAÞAK í CLAUDE.md, 16.11.2026). Annað fer í lokasvarið og Charlize.
- Kveikjan `kranvorn_verkefnalisti` telur EKKI raðirnar fyrir þig. Hún les aðeins raðir sem eru merktar vél í `assigned_agent` og
  hafnar þeim nema þær beri skjámynd, villu, markmið eða `[AGNAR]` (það merki aðeins þegar hann bað um verkið). Höfnuð röð fer í
  `kranvorn_log` og svarið er tómt án villu, svo lestu röðina til baka. Þakið sjálft er á þína ábyrgð. (Mælt 24.12.2026.)

## A screenshot of the result is part of finishing
When a task goes to `i_yfirferd`, include a screenshot of the change so Agnar can
review from his phone without opening the app — pass it as `result_image_b64` in the
**same** update call:
```
POST /api/verkefnalisti
{ "action":"update", "id":<id>, "status":"i_yfirferd",
  "result_image_b64":"<base64 png>", "claude_notes":"hvað var gert" }
```
In a Claude Code web/remote session, take that screenshot with `tools/bh-browser.cjs`
(plain Playwright fails there) — see the **screenshot-verify** skill.

## Read `feedback` when a task comes back
"↶ Aftur í vinnu" from review opens a comment box for Agnar; the text is appended,
timestamped, to the `feedback` column (shows as 📣 on the page). **The newest line
says what to change — take it over the original description if they conflict.**

## Request images
- `request_image_urls` (jsonb array) is the primary field; `request_image_url` is
  always the first image (older readers).
- ⚠️ `add` **ignores `assigned_agent`** (only `update` reads it), so tagging an owner takes
  two calls: `add`, then `update`. (Measured 30.12.2026 in `netlify/functions/verkefnalisti.js`.)
- `add` takes `request_images_b64` (array); `update` takes `add_request_images_b64`
  (append) and `request_image_urls` (removal).

Board UI: `verkefnalisti.html`; table `verkefnalisti`; images in the public
`verkefnalisti` bucket.

## Yfirferð og lokun — reglur Agnars (uppgjör lota 16.10.2026)
- Staðan `sleppt` er til (auk beidni → i_vinnu → i_yfirferd → klarad); reitirnir `category`, `flag` og `priority` eru á verkinu.
- **Agnar samþykkir áður en verk fer i_yfirferd → klarad** („those thre yes" 22.08.2026); prófa EINA uppfærslu fyrst — `stada` er hunsað hljóðlaust, reiturinn heitir `status`.
- **Lesa titilinn** áður en verki er lokað (`returning title`) — id eitt og sér hefur lokað röngu verki (minni feedback_loka_verki_titill).
- Yfirferð („verkefnalist reviewing"): mæla LIFANDI, ekki strengjaleit í bundle; `git pull` á báðum repóum áður en verk er sagt „ógert" (22.08: patch „vantaði" af því leitað var í röngum möppu og brunaholf var 26 commits á eftir).
- Verkefni og staða eiga heima hér, ekki í Charlize (hún geymir reglur).

## Tæknilegt og staða 02.11.2026 (yfirferð allra sessions)
- `GET /api/verkefnalisti` skilar `{tasks:[…]}`. Reitir: id (uuid), title, description, status, priority, category, assigned_agent, flag, claude_notes, feedback, result_image_url, request_image_urls, vefur, created_at/updated_at/completed_at. `add` tekur title, description, priority (tala), category, vefur — status verður alltaf `beidni`. `update` tekur id, status, title, description, claude_notes, feedback, priority, flag (0–3), category, vefur, assigned_agent, result_image_b64, add_request_images_b64. ⚠️ **`claude_notes` er YFIRSKRIFAÐ** (lestu fyrri texta fyrst og hengdu dagsetta línu aftan við); `feedback` er rás Agnars og BÆTIST við sjálfkrafa með tímastimpli — Claude skrifar þar ekki.
- Mælt 24.12.2026: 705 verk — 83 beidni, 6 i_vinnu, 36 i_yfirferd, 491 klarad, 89 sleppt (leiðrétt 24.12.2026: hér stóðu tölur frá 02.11., 419 verk). claude_notes/feedback lýsa stöðu þess dags sem þau voru skrifuð. Áður en verk er sagt opið eða búið: endurmæla (SQL/skrá/kóði), setja dagsetta línu „[dd.mm.áááá Claude, mælt] …" í claude_notes. Lokun (klarad/sleppt) aðeins eftir já Agnars.
- **Verkefnalisti ≠ Þjónustuborð.** Þjónustuborðsmál (`thjonustubeidni`, #1xxx, samþykkismál) eru annað kerfi; Heimaleigu/Center-ákvarðanir og kúnnamál eiga heima þar. Verkefnalistinn geymir kóða-/kerfis-/uppsetningarverk og tímabundin verkefni með frest (t.d. fundur 5.11).
- Þegar tvö verk eru tvítök (Borgarferðir: 84244b1c og e6d1d920 á móti c370a0f3 í yfirferð) er athugasemd sett á þau en staða ekki breytt án Agnars.

## Verkefnavaktin — sjálfvirk vakt (16.11.2026)
**„▶️ Hefja“** á verkinu (aðeins innskráður stjórnandi) setur það í biðröð sjálfvirku bakgrunnsvaktarinnar (`luna-bridge/verkefna-vaktin.js`): samþykkið fer í dálkinn `vakt` og gildir aðeins um efni verksins eins og það var þegar ýtt var. `assigned_agent='vakt'` eitt sér ræsir ekkert [C#3230] (leiðrétt 24.12.2026: hér stóð að það setti verkið í biðröð). Aðeins kóða-/kerfisverk með `vefur` = `slokkvitaeki` eða `brunaholf`. Vaktin tekur EITT verk í einu, vinnur það hauslaust í sérklóni á grein `vakt/<id>`, prófar, ýtir greininni (ÁN `[deploy]`) og setur verkið í `i_yfirferd` með `claude_notes` (hvað gert, hvernig sannreynt, greinarnafn) + skjáskoti.
- **Samþykki fer fram á Þjónustuborðinu, ekki hér:** verkið birtist í einingu 30 (Afgreiðsla) sem tegund `sameina`. Takkinn **„Sameina og birta"** (tveir smellir) → rebase á master/main, próf aftur, `merge --no-ff` með `[deploy]`, verk → `klarad`. **„Hafna ›"** → athugasemd fer í `feedback` og verk aftur í `beidni` (eins og „↶ Aftur í vinnu"). Vaktin tekur það aftur aðeins ef samþykkið átti enn við efnið; annars þarf að ýta aftur á „Hefja“ (leiðrétt 24.12.2026: hér stóð „`assigned_agent='vakt'` áfram“).
- **SLÖKKT sjálfgefið** — vaktin tekur ekkert nema skráin `luna-bridge/verkefna-vaktin.kveikt` sé til (EKKI búa hana til án samþykkis Agnars). Sameiningin sjálf (eftir takkann) er ekki háð þeirri skrá.
- `flag` (0–3) er LITUR á verkinu, EKKI vaktarmerki — ekki nota hann til að stýra vaktinni; biðröðin ræðst af samþykkinu í `vakt` (leiðrétt 24.12.2026: hér stóð `assigned_agent='vakt'`, sem ræsir ekkert eitt sér [C#3230]).
- Nánar: Charlize `topic='verkefnavaktin'` (#2474), `luna-bridge/CLAUDE.md`, agentaskrá (kafli „Bakgrunnsvaktir (luna-bridge)").

## Spurningalisti til Agnars úr verkum (28.12.2026)
- Endurmældu hverja spurningu rétt áður en hún er borin upp, og aftur áður en já er framkvæmt. 2 af 14 voru úreltar innan klukkustundar af
  því aðrar lotur höfðu klárað þær, og svar við þriðju breyttist við endurmælingu. [C#5327]
- Lestu ALLAR nótur í `claude_notes`, líka þær sem önnur lota bætti við á eftir þinni. Stangist tvær á (t.d. „fannst ekki“ á móti slóð)
  opnar þú heimildina sjálfa.
- Tillaga um að taka stað úr þjónustu: sýndu fyrst tæki, skýrslu og reikning ársins sem hanga á röðinni.
- „Virðist órukkað“: leitaðu í LOKUÐUM málum að neitun Agnars áður en það fer á lista. [C#5324]

## Grisja listann (30.12.2026, 86 opin verk → 62 á einni lotu)
Notað þegar Agnar biður um að klára sem mest eða losna við verk af listanum.
1. **Flokkaðu hvert opið verk:** leysist með mælingu eða kóða · bíður eins svars frá Agnari · bíður heimsóknar eða símtals · öryggismál (ósnert).
2. **Fyrsta flokkinn fá sérfræðingarnir**, hver á sínu sviði og eigin grein. Mest tveir agentar með vafra í einu. Aðallotan les hverja breytingu, sameinar og birtir einu sinni á repó.
3. **Endurmældu áður en agent er sendur:** verkið getur verið leyst síðan það var skráð (þrjú af tólf voru það).
4. **Safnaðu því sem bíður Agnars á einn stað per tegund:** heimsóknir í Heimsóknarlistann, stök já/nei í ákvarðanalistann, hvert atriði ein lína. Verkið sem sameinast fer í `sleppt` og nótan segir í hvaða verk það fór. Ekkert fellur niður.
5. **Spurning sem á opið mál á Þjónustuborðinu stendur þar**, ekki líka á listanum. Nótan nefnir málsnúmerið.
6. **Reglur sérfræðingsins binda aðallotuna líka.** Lestu ALDREI-línurnar hans áður en þú framkvæmir tillögu frá honum (birgðir, verð og eyðing þurfa já frá Agnari).
7. Verk sem stóðu í `i_yfirferd` og þú lokar eru talin upp í lokasvarinu, svo Agnar geti opnað þau aftur.
