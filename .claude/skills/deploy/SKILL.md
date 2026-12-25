---
name: deploy
description: >
  How to ship a change to brunaholf.netlify.app — there is NO build step, so you
  edit index.html and netlify/functions/*.js directly and push; Netlify's Git
  integration serves the repo root (publish="."), and PR deploy-previews mirror
  production. Covers the publish="." exposure gotcha and its redirect guards, how
  /api/* maps to functions, where secrets live, the huge-index.html rule, and how
  to revert. Use whenever committing/pushing/deploying the Brunahólf hub.
  Kveikjuorð: deploy, merge, keyra deploy merge, ýta, git push, [deploy], backup fyrst, er deployið komið, revert.
---

> Charlize: `select topic, fact from v_charlize_active where scope in ('brunaholf','baedi','kerfi') and topic in ('deploy','git');` áður en þú breytir — tómt = óskráð. Lærdómur í lok lotu → skill `charlize`.

# Deploy — Brunahólf hub

The hub has **no build step**. The site *is* the repo: `publish = "."` in
`netlify.toml`. You edit the source directly and push.

## 0. Deploy stoppa ekki — Lisbeth fer yfir EFTIR Á (Agnar 05.11.2026)
Hookurinn `brunaholf/tools/deploy-vordur.cjs` (PreToolUse á Bash) svarar `allow` við `[deploy]`-commit, `git push` með
`[deploy]`-haus, `netlify deploy`, `gh pr merge` og `git merge` — engin forskoðun, engin spurning til Agnars. Hvert deploy er
skráð í `~/.claude/lisbeth/yfirferd-bid.jsonl`; **kodafraedingur** (🖤 Lisbeth) fer yfir það á eftir (Agent `kodafraedingur`),
kallar á `kerfisrynir` (Stephen Hawking) ef viðmót/sími/öpp/RLS/fall er snert, og lagar/stillir það sem er rangt.
Þú þarft ekki að kalla á hana fyrir deploy; gerðu það eftir stórt deploy ef þú vilt yfirferð strax.
Staða: `node …/deploy-vordur.cjs --stada --cwd <rót>`.

## Deploy = `[deploy]` í haus-commiti (regla frá 07.09.2026)
Hvert framleiðslu-deploy kostar 15 Netlify-krítur (≈ 10 sent) og hver ýting var deploy —
218 ýtingar hér á 20 dögum. Nú byggir Netlify hubbinn **aðeins** þegar haus-commit
ýtingarinnar inniheldur `[deploy]` (`ignore`-skipun í `netlify.toml`, exit 1 = byggja).
Venjulegar ýtingar samstilla vélarnar en birta ekkert. Morgunkeyrslan
(`.github/workflows/morning-deploy.yml`, 06:15 UTC) ýtir tómu `[deploy]`-commiti ef live
`/build.json` ≠ HEAD, svo ekkert gleymist. Loka verki með:
```bash
git commit --allow-empty -m "[deploy] hvað fer út" && git push origin main
```
Auto-sync wip-commit ber `[skip ci]` nema óýtt `[deploy]`-commit bíði undir því.

**⚠️ Merkið gildir AÐEINS í FYRIRSÖGN haus-commitsins (frá 17.11.2026).** `ignore`-skipunin les `--pretty=%s`; slökkvitæki `deploy.yml` les
líka fyrstu línu. Merki í meginmáli birtir ekki (leiðrétt 24.12.2026: hér stóð „virkar hvar sem er í skilaboðunum“, mælt 10.11.2026). Viltu
ekki birta: skrifaðu „ekki birt" og hafðu merkið aldrei í fyrirsögninni.
Eftir hverja ýtingu sem á að birta: `curl -s https://brunaholf.netlify.app/build.json` og berðu commit saman við þitt.

**⚠️ `git pull`-samrunakommit GLEYPIR [deploy]-merkið (mælt 14.12.2026, mörg vélar/lotur ýta samtímis í bæði
repóin núna).** Commitaðu `[deploy] ...`, en `git push` hafnar (önnur lota ýtti á meðan), svo `git pull --no-edit`
býr til SAMRUNA-commit ofan á — og sjálfgefna skilaboð þess (`Merge branch 'master' of …`) bera EKKERT `[deploy]`.
Sá samruna-commit er núna HEAD, svo Netlify sleppir að byggja og þitt alvöru `[deploy]`-commit eldra situr grafið
undir honum — berst aldrei í loftið þótt `git push` hafi „heppnast“. **Staðfestu ALLTAF** eftir svona samruna:
`curl -s https://brunaholf.netlify.app/build.json` (eða slökkvitaeki-jafngildið) og beran HEAD-commitinn saman við
þinn. Stemmi ekki: `git commit --allow-empty -m "[deploy] birta <þitt-commit> — samrunakommit bar enga merkingu" && git push`.

## The flow
```bash
# edit index.html, hub/*.js and/or netlify/functions/*.js directly (?v= on hub/ is recomputed by the Netlify build)
git push origin <branch>     # Netlify builds a deploy-preview for the PR
# merge to main              # → production at brunaholf.netlify.app
```
PR deploy-previews are the real thing — trust them.

## Functions & /api
- Serverless functions live in `netlify/functions/*.js`, **CommonJS**, self-contained:
  `exports.handler = async (event) => { … }`. Model of record: any existing sibling
  (`verkefnalisti.js`, `customer.js`, `pricing-guide.js`).
- `/api/*` resolves to `netlify/functions/*` (a catch-all rewrite, plus a few
  explicit `[[redirects]]` for renamed endpoints). Name a new function and `/api/<name>`
  just works.
- Env/secrets live in **Netlify env vars** (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
  PAYDAY_*, RESEND_API_KEY, Google OAuth, TEYA_PICKUP_WEBHOOK_URL,
  TEYA_PICKUP_WEBHOOK_SECRET…). **Never commit secrets.**

## ⚠️ publish="." serves EVERYTHING in the repo
Because the whole repo is published, `.md` files, images and anything else are
publicly fetchable. Lock-downs are **redirect rules that must stay FIRST** in
`netlify.toml` — don't reorder them below other rules, or the guard stops applying.

## The big file
`index.html` is ~225 KB since 25.12.2026; the hub's functions live in `hub/*.js` (`node tools/kljufa-hub.cjs --hvar <name>`).
`hub/sameiginlegt.js` is big: **never read it whole** — `grep` first, then `offset`/`limit`. Same for `graphify-out/graph.json`.

## Verify a deploy
- **Function/logic**: hit the `/api/*` route directly (curl through the proxy works).
- **UI in an iframe/app-page**: pages are loaded with `?v=<Date.now()>`; a page that
  shows a version stamp is the quickest way to tell whether the browser is on the new
  build. For onscreen confirmation use the **screenshot-verify** skill.

## Revert
Restore a previous Netlify deploy by its deploy id (Netlify UI or API), then fix
forward on `main` — a restore is a stopgap, not a commit.

## Convention
If you add a table, a tab, or an endpoint, update the matching section of
`CLAUDE.md` in the **same commit** — one fact, one place.

Sannreynt 07.09.2026: fyrsta [deploy]-ýtingin (991cb9d) byggði og skrifaði build.json; ýting án [deploy] á að skila „skipped" hjá Netlify.
Athugið: merkið er bókstaflegt — nefndu það aldrei í FYRIRSÖGN nema birta eigi; skrifið „deploy-merkið" í venjulegum skilaboðum. (leiðrétt 24.12.2026: hér stóð að það kveikti hvar sem er í texta)

## ⚠️ „nothing to commit" = auto-sync tók skrárnar þínar fyrst (20.10.2026)
Auto-sync (Scheduled Task, 15 mín fresti) wip-committar ALLT óbirt með `[skip ci]` og ýtir. Ef þú vinnur lengi áður en þú
committar getur `git commit -m "[deploy] …"` sagt **„nothing to commit, working tree clean"** — og í `commit && push`-keðju
stöðvast allt þar, ekkert birtist, en `git log` lítur vel út. Samt LIFANDI síðan sýnir gamla útgáfu.
- **Alltaf staðfesta birtingu:** `curl -s <síða>?x=$RANDOM | grep -o "UTGAFA = '[^']*'"` (síður með útgáfumerki, t.d. `eydublod.html`)
  eða `/build.json` — bíða í lykkju þar til það breytist (tekur ~30–40 s eftir `[deploy]`-ýtingu).
- **Ef „nothing to commit":** `git commit --allow-empty -m "[deploy] …" && git push origin main` (tómt commit nægir; auto-sync-commitið er þegar á main).
- Bumpa útgáfumerki síðunnar við hverja breytingu svo þetta sjáist strax.
- `git add -A` er hættulegt hér (vinnuskrár, graphify-out); bæta við skrám með nafni.
