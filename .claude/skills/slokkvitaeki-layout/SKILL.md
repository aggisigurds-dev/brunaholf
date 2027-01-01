---
name: slokkvitaeki-layout
description: Layout, CSS and responsive rules specific to the Slokkvitaeki app. Use BEFORE writing any CSS, media query, container query, or layout change in this repo - including mobile/desktop adjustments, sidebar/nav work, table layout, spacing, theming, contrast fixes, or floating/FAB buttons. Explains why stylesheet !important silently fails here, which @container breakpoints already exist, how two patches can fight over one CSS class, and how to verify a change actually took effect. Kveikjuorð: layout, CSS, media query, container query, sími, mobile, grind, !important, sidebar, kontrast, contrast, FAB, fljótandi takki. Útlit án grindar → joker.
---
> ⚠️ **Afrit** — frumrit í ../slokkvitaeki/.claude/skills/slokkvitaeki-layout/SKILL.md (samstillt 2027-01-01). Breyttu þar.

# Slokkvitaeki layout rules

Read this before touching any CSS or layout in this repo. The app has a
non-obvious override architecture; generic responsive advice produces changes
that appear correct in the file and do nothing in the browser.

## 1. The override hierarchy (most important section)

CSS in `css/*.css` is the WEAKEST layer, even with `!important`.

Load order in `index.html`:

1. `css/app.css`        (~3,690 lines - the bulk)
2. `css/mobile.css`     (~230 lines - `max-width:900px` overrides)
3. `css/theme-scoped.css`
4. Two inline `<style>` blocks
5. **About 600 `<script>` tags**, 547 of them in `js/patches/` (24.12.2026, without the ones commented out; leiðrétt 24.12.2026: hér stóð 325 og ~286)

Several patches set styles at runtime with:

```js
el.style.setProperty('padding-top', '86px', 'important');
```

An inline style with `!important` beats ANY stylesheet rule, including a
stylesheet rule marked `!important`. There are **about 180 such call sites in 33
files** (`grep -r "'important')" js`, 24.12.2026; leiðrétt 24.12.2026: hér stóð 33 í 8 skrám). This is the real reason `!important` "doesn't work" in this repo -
it is not a specificity problem, it is a cascade-origin problem.

Files that set inline `!important` (examples - grep for the full list):

- `js/mobilenav.js`
- `js/patches/212-langbtn-dock.js`
- `js/patches/262-sidebar-polish.js`
- `js/patches/281-nytt-badge.js`
- `js/patches/313-contrast-clarity.js`
- `js/patches/314-simi-compact-layer.js`
- `js/patches/323-stilla-utlit-kort.js`

### Viewmode is a user setting, NOT a media query

`<html data-viewmode="...">` drives most layout. Three values, matching the
user-facing toggle **Simi / Tafla / Skjar**:

| value | toggle | meaning |
| --- | --- | --- |
| `mobile` | Simi | phone layout (51 rule sites - by far the most) |
| `table` | Tafla | dense table layout (9 sites) |
| `desktop` | Skjar | wide layout (1 site) |

Resolved by `getViewMode()` in patches 166 and 167 (147 has a function of the same name, but that one is the
Brunakerfi card/list view; leiðrétt 24.12.2026: hér stóð „147, 166, 167"):

```js
if (inAppMode()) return 'mobile';                 // installed app: ALWAYS mobile
const m = document.documentElement.dataset.viewmode;
return VM_MODES.indexOf(m) >= 0 ? m : 'desktop';  // else saved choice, default desktop
```

Consequences:

- **Viewport width does not decide the layout - this attribute does.** A 1280px
  desktop browser can be showing the phone layout, and regularly is.
- In **installed app mode the value is forced to `mobile`**, ignoring both screen
  size and the saved preference.
- Otherwise it comes from `Vidmot` (472, AppSettings, one choice per device class on all machines since
  15.10.2026; leiðrétt 24.12.2026: hér stóð `localStorage`). A past bug: Chrome "desktop site" saved
  `desktop` on a phone, producing white nav text and clipped columns.
- **Test all three modes**, not just narrow/wide viewport. Resizing the browser
  alone does not exercise `table` or `desktop`.

Set it directly when testing:

```js
document.documentElement.dataset.viewmode = 'table';
```

**These rules live in JS-injected stylesheets, not in `css/*.css`** -
`data-viewmode` appears 0 times in all three CSS files. Grep `js/` for it.

### Specificity: the fake-id idiom

Where CSS *can* win, plain `!important` still often loses, because the compact
layers carry an extra id/attribute/class, e.g.:

```css
html[data-viewmode="mobile"] #bstal-banner { ... }
body.appmode #view-arsskodun ._ars-statgrid > div { ... }
```

A plain `#id` rule loses to those. `css/mobile.css` deliberately pads
specificity with fake ids:

```css
.thing:not(#_a):not(#_b):not(#_c):not(#_d) { ... }   /* = 4 ids */
```

**This is the house style, not a hack.** Doubling an id (`#view-x#view-x`) or
adding `:not(#_pN)` is the accepted way to out-specify. Match the idiom.

### How to actually override something

Before writing CSS, check whether a patch already owns the property:

```bash
grep -rn "setProperty('<property>'" js/
```

- **If no patch owns it** - normal CSS works. Put it in the right file (see 2).
- **If a patch owns it** - CSS cannot win. Either edit that patch, or add a new
  patch that runs later (higher number = later in `index.html`).

### Designated hooks - prefer these over fighting the cascade

- `window.__peBannerPad` - top padding for `.view`. `mobilenav.js` stamps
  `padding-top` inline with `!important`; the value comes from this global
  (unset = `86px`). `314-simi-compact-layer.js` uses `48px` in app mode.
  `pinPad()` in patch 314 and `mobilenav.js` **re-assert it on mutation**, so
  `padding-top` on `.view` cannot be won from CSS at all. Set the global; do NOT
  write a `.view{padding-top:...}` rule.

## 2. Which file to edit

| Change | File |
| --- | --- |
| Desktop / base styles | `css/app.css` |
| Mobile-only (<=900px) | `css/mobile.css` |
| Theme-scoped colors | `css/theme-scoped.css` |
| Anything a patch owns | the patch in `js/patches/` |

`dist/` is **built at deploy** (`build-dist.js`, bundles `_bundle-*.js`) and is not in the repo (leiðrétt 24.12.2026:
hér stóð „stale mirror"). `index.html` loads `/js/`. Never edit `dist/` - the next build overwrites it.

## 3. Breakpoints

Existing usage, by frequency:

- **900px** (5 uses) - **the primary breakpoint.** Sidebar becomes a slide-in
  drawer, `.view` goes full-width. `css/mobile.css` is built entirely around it.
- 768px (3 uses) - tablet adjustments
- 480px / 481px (1 each) - a min/max pair
- 420px - small phone

**Use 900px unless there is a specific reason.** Do not introduce new
breakpoints; add to an existing block instead. If a new one is genuinely
needed, say so explicitly rather than adding it silently.

**But none of these fire on Agnar's phone** (980 px desktop-site layout) - for
the phone/app use `data-viewmode` (§1) or a container query (§9).

## 4. The theme is FROZEN

Brunastal + red is the only supported look. The theme switcher was deliberately
removed. Do not add theme toggles, alternate palettes, or a dark mode.

Always use tokens, never raw hex:

```
--brand: #C93C1D    --brand-dk: #a83018   --brand-lt: #fff0ed
--sidebar-bg: #1a1f2e
--bg: #f5f5f7       --bg2/#--surface: #ffffff
--ink1: #0f1117     --ink2: #404550   --ink3: #525b6b   --ink4: #626b7a
--brd: #e4e6ea      --brd2: #d0d4da   --hairline: #bcc3cc
--grn: #1a7f4b      --amb: #b45309    --blu: #1d4ed8
```

There is a known past incident: a div-chain rule in the style editor produced
white-on-white text. A safety valve exists in AppSettings. Be careful with
inherited `color` on nested containers.

## 5. Mobile nav mechanics

- `.mobile-nav-toggle` is `display:none` on desktop, `flex` below 900px.
- `.topbar` becomes `position:fixed`, 260px wide, `translateX(-100%)`.
- `body.mobile-nav-open` slides it in and adds a `::before` backdrop.
- Below 900px `app.css` centres `.vnav-btn` for an icon rail; `mobile.css`
  re-left-aligns them when the drawer is open. If you touch `.vnav-btn`,
  check BOTH rules or labels will scatter.

## 6. Scroll containers - one per axis

Fixed 2026-08-28 by `js/patches/325-table-single-scroller.js`. Read this before
touching any `overflow` in this repo.

### The wildcard ("joker") hazard

`css/mobile.css:67` (24.12.2026; leiðrétt 24.12.2026: hér stóð 66) reads:

```css
.view table, .view .tbl, .view [class*="table"]{ overflow-x:auto !important; }
```

`[class*="table"]` is a **substring wildcard**. It was meant for the `<table>`,
but it also matches every wrapper whose class contains the letters `table`:

- `.data-table-scroll`
- `.data-table-wrap`
- `._ars-tblscroll` (via its second class `data-table-scroll`)

So three nested elements all became scroll containers where one was intended.

**Never write `[class*="..."]` here.** The class vocabulary in this repo is full
of compound names (`data-table-wrap`, `data-table-scroll`, `_ars-tblscroll`),
so a substring match nearly always catches more than you mean. Name the
elements explicitly.

### The symptom to recognise

Nested horizontal scrollers feel like this to the user: *"it scrolls, stops at
the same spot, and I have to swipe again to keep going."* The inner box consumes
the gesture, hits its end, and momentum dies; the outer box needs a fresh touch.

Measured on the arsskodun table at 980px before the fix:

| element | scrolls |
| --- | --- |
| `table.data-table` | 117px - gesture dies here |
| `div._ars-tblscroll` | 390px - needs a new gesture |

By viewmode: `mobile` 0 scrollers, `table` 1, `desktop` **2**. Only Skjar broke.

### The rule

**The wrapper scrolls. The `<table>` never does.** A `<table>` is content, not
a viewport. When you need a wide table to scroll, put `overflow-x:auto` on the
wrapper and leave the table `display:table; overflow:visible`.

To check any view for this:

```js
let el = document.querySelector('YOUR_TABLE'), n = 0;
while (el && el !== document.documentElement) {
  const cs = getComputedStyle(el);
  if (/auto|scroll/.test(cs.overflowX) && el.scrollWidth - el.clientWidth > 1) n++;
  el = el.parentElement;
}
n; // must be 0 or 1. 2+ is the bug.
```

Also verify nothing is unreachable: `wrapper.scrollWidth >= table.scrollWidth`.
Before the fix, at 412px in Simi mode the table was 653px but only 338px was
reachable through the wrapper - content that could never be read. Same class of
bug as 2026-07-30 (see `245-brunastal-content-skin.js:145`).

### `overflow-x:visible` does not do what you think

Per the CSS spec, if `overflow-y` is anything other than `visible`, then
`overflow-x:visible` **computes to `auto`** - silently creating the very scroll
container you were trying to remove.

The wrappers here carry `overflow-y:hidden` (patch 245 keeps the rounded
corners), so `overflow-x:visible` is a no-op on them. Verified by probe.

**Use `overflow-x:clip`** to un-make a scroll container while `overflow-y`
stays `hidden`. It coexists with `hidden` and never creates a scroll box.
Browsers without `clip` drop the declaration and keep the previous behaviour -
a safe degradation, so no `@supports` guard is needed.

### `:has()` belongs in its own rule block

An unparseable selector invalidates the **entire** selector list it appears in.
Patch 325 therefore keeps its `:has()` de-nesting rule in a separate `<style>`
element from the core rules, so an old browser loses only the defensive rule.
`:has()` is otherwise unused in this repo - it is a new pattern here, so flag it
if you add more.

## 7. Constraints

- **No build step.** No React, Vite, Tailwind, or PostCSS. Plain HTML/CSS/JS.
- No `@layer`. **`@container` IS in use since 2026-10** (419, 356, 402, 167,
  143) - it is the only way to get a narrow layout on the real phone, see §9.
- Cache-busting is manual: bump `?v=` in `index.html` when changing a CSS file.

## 8. Verify before claiming done

A CSS edit here is not proof of anything. Confirm in the browser:

1. `preview_start` with the name in this machine's `.claude/launch.json` (git-ignored, differs per machine; `static`, port
   3456, in `C:\projects\slokkvitaeki` on 24.12.2026; leiðrétt 24.12.2026: hér stóð `slokkvitaeki-dev`, port 5599)
2. `resize_window` to mobile (375) and desktop
3. Read computed styles with `javascript_tool` - `getComputedStyle` - to confirm
   the value actually applied and was not stamped over by a patch.

If a change does not take effect, re-read section 1 before adding `!important`.

### 8.1 The recipe that actually catches bugs (not just "looks right")

Used on the 15-page mobile/desktop sweep (17.12.2026), found five real bugs
that reading the CSS alone would not have shown. `getComputedStyle`/screenshots
alone are **not enough** - see each gotcha below for why.

```bash
HUB_USER='<uid-10 kaka>' NODE_PATH=/opt/node22/lib/node_modules \
  node .claude/skills/run-slokkvitaeki/driver.cjs --stadbundid \
  --breidd 390 --haed 844 --syn <view> \
  --js "<measure BEFORE, e.g. el.getBoundingClientRect()>" \
  --mynd before.png
# ...edit the patch...
# re-run the SAME command (same --js) and diff the numbers, then --mynd after.png
```

Three measurement traps, each one a real bug this sweep hit:

- **`getBoundingClientRect()` on the element can lie about overflow.**
  `js/patches/190-thjonustu-verkstaedi.js` - the h1's own box reported
  `right: 354.8` (fits in 390px), because `white-space:normal` lets the box
  stay at its CSS width while the single unbreakable word
  ("ÞjónustuVerkstæði", no space, can't wrap) paints past it. Only
  `Range.selectNodeContents(el).getBoundingClientRect()` on the **text**
  showed the truth: `right: 420.3` - 30px off-screen. **When a word has no
  space, measure the text range, not the box.**
- **`getComputedStyle` can report a winning rule that isn't the one painted.**
  `js/patches/524-simi-adgerdir.js` vs `js/patches/337-fleiri-yfirlit-compact.js`
  - both patches' CSS rules can be present and matching, but only one is
  reachable depending on `:not(#fake-id)` specificity tricks (§1). Don't trust
  "I added `!important` and `getComputedStyle` shows it" - diff the actual
  rendered geometry (`getBoundingClientRect().height` of all three kanban
  columns was `201, 201, 201` for 0/1/34 jobs - the bug was invisible in the
  stylesheet, only visible by comparing the three numbers).
- **A screenshot taken mid-render looks identical to a screenshot of the bug.**
  `js/patches/27-tilbod-quote.js` - the table shows the literal string
  "Hleður tilboð…" **forever** when the view is opened by anything other than
  its own nav button, because `load()`/`render()` never run. A single
  screenshot right after `--syn tilbod` cannot tell "still loading" from
  "stuck loading" apart - wait (`--bida 3000`+) and read the actual `tbody`
  text (`document.querySelector('#tb-tbody').innerText`), not just the pixels.

**Always test both 390px (phone) and 1600px (desktop) separately** - three of
the five bugs above (counter height collision, Stjórnstöð contrast, Tilboð
stuck-loading) reproduced on BOTH widths; only the markmid grid overflow and
the ÞjónustuVerkstæði title were phone-only. Checking only one width would
have missed real bugs on the other.

## 9. The phone is 980 px wide - use container queries, not media queries

Measured 2026-10-04/05 on Agnar's Samsung S26:

- The S26 runs Chrome in **desktop-site mode**, and since 2026-10-05 the app
  asks for it itself (inline `<head>` script in `index.html` sets viewport
  `width=980` + `window.__HUB_VP` on touch phones in app mode, except the apps
  bilstjori, kerfisskodun and slokkvitaeki). `/pwa/` measured ~980 px on his phone
  too (screenshot 14.12.2026). The layout
  viewport is therefore ~980 px: **`@media (max-width: 900px)` - and every
  other breakpoint in §3 - NEVER fires on the real phone.** `data-viewmode`
  still resolves to `mobile` in app mode, so §1's viewmode rules do apply.
- For a narrow layout inside a page, make the page root a container and
  query it:

  ```css
  #view-x .x-root { container-type: inline-size; container-name: x; }
  @container x (max-width: 640px) { #view-x .x-kpi { grid-template-columns: repeat(2, 1fr); } }
  ```

  In use: `js/patches/419-kostnadur.js`, `js/patches/356-arsgrind-simi.js`,
  `js/patches/402-brunastal-fyrirtaekjasida.js`,
  `js/patches/167-hreyfingarlisti.js` (`hl2`), `js/patches/143-drog-list.js` (`dr2`).
  A container cannot style itself - put the rule on its descendants.
- App mode zooms the page: `.view.active { zoom: var(--app-page-zoom) }`
  (`js/patches/333-app-page-zoom.js`, per-page sizes). Anything appended to
  `<body>` is **not** zoomed - see §10.4.
- Simulate in the preview: viewport 980x1900 +
  `/?app=fjarmal&simikrom=2.38`, then `App.switchView('<page>')`. Deep links
  in app mode land on the app's start page, and pages that are not in the app
  (e.g. `drog` outside Fjármál) are refused - test those at 980 px without
  `?app=`.

### 9.1 Breakpoints actually in use, by container - grep before guessing

`grep -rhoE "@container [a-zA-Z0-9_-]+ \(m[ai][xn]-width:? ?[0-9]+px\)" js/patches/*.js | sort -u`
(verified 24.12.2026). **Do not invent a round number** ("640 feels right") -
find the container your page already uses (or should reuse) and match its
existing steps, because a sibling breakpoint one patch away produces a visible
seam (a card that's 2-column at 761px and single-column at 760px right next
to a sibling that breaks at 720px).

| container | breakpoints in use | files |
| --- | --- | --- |
| `yr` (Yfirsýnarröndin) | 460, 560, 760, 1150, (1151-1500) | `523-yfirsyn-rond.js`, `553-stjornstod.js`, `556-yfirsyn-log.js` - **three files share one container**, the one Agnar's Þjónustuborð/Stjórnstöð hero uses |
| `yrh` (hero sub-area of `yr`) | 220, 270 | `523-yfirsyn-rond.js` |
| `b190` (ÞjónustuVerkstæði) | 540, 1000 | `190-thjonustu-verkstaedi.js` |
| `t5` (Þjónustuborð) | 560, 760, 900, 1250, 1599 | `368-thjonustubord5.js` + 8 patches that extend the same board (`448`, `449c`, `471`, `506-*`, `507`, `535`, `553`) |
| `rg` | 420, 560, 760, 1000 | `449-reglur.js`, `449b-flokkun-sia.js` |
| `hl2` (Hreyfingarlisti) | 640, 1100 | `167-hreyfingarlisti.js` |
| `dr2` (Drög) | 760 | `143-drog-list.js` |
| `hu2` (Hunter) | 760, 980 | `487-hunter.js` |
| `tbm` (Afgreiðsla tickets) | 330, 430, 470, 760 | `389-tilbuin-midar.js` |
| `main` (Þjónustuborð) | 1100, 1500, 1900 | `368-thjonustubord5.js` |
| `p2c` (fyrirtækjaprófíll v2) | 430, 760, 1100 | `500-profill-i.js` |
| `rail` (side column of the board) | 560, 760, 860, 900, 1240 | `368`, `500-dagskra-oakvedin.js`, `507`, `535` |
| `efl` (eftirlitslínur) | 430, 760 | `588-eftirlitslinur.js` |
| `baf` (Tilbúin verk) | 620, 980 | `511-bord-afgreidsla.js` |
| `b274k` (Brunakerfi on the company page) | 480, 640, 760 | `274-brunakerfi-fyrirtaeki.js` |
| `vkm` (verkstæðismiðar) | 470, 720, 1400 | `269-verkstaedi-loaned.js`, `390-verkstaedi-midar.js` |
| `spj` / `stk` / `sktbl` | 560 / 600, 1500 / 1450 | `190` / `36-stock-management.js` / `385`, `418` |

**When you genuinely need a NEW breakpoint** (none of the above fit): say so
explicitly in the commit message with the measured number that made content
break (not a guess), same as `190-thjonustu-verkstaedi.js:722` reused the
*existing* `b190 (max-width: 540px)` block rather than adding a new
`@container b190 (max-width: 390px)` - one extra rule inside an existing block
beats a new block, because a new block is one more step a future dev has to
remember exists.

**Plain `@media` is still correct for a page with no container set up at
all.** `js/patches/508-markmid.js:180` fixed a 390px grid-overflow with
`@media (max-width:720px)` because Markmið has no `container-type` anywhere
and the page is a simple flat list - not nested inside app-mode's 980px
S26 wrapper in a way that defeats `@media` (see the intro to this section).
Don't add `container-type: inline-size` to a page just to use `@container` -
only do it when the page's effective width differs from the viewport
(app-mode, a sidebar-nested column, a modal), the way the intro describes.

## 10. Building a new page in Brunastál C - five traps (measured 2026-10-05)

Hreyfingarlisti (167) and Drög (143) were rebuilt on 2026-10-05; every one of
these cost a round trip. Read them before writing the CSS.
Wiring a brand-new page (create `view-<key>` at boot, sidebar group and
`sidebar_order`, app page list, audits that guard flags and localStorage) is a
separate checklist: agent `bord-flettur`, entry 08.10.2026.

1. **The 313 contrast scanner writes inline `color:#fff !important`** (marked
   `data-cc313`) on text it believes sits on a dark surface. It misread silver
   chips as dark and whitened their counters - and inline `!important` beats
   every stylesheet. A page that owns its contrast goes into `SKIP_CLOSEST` in
   `js/patches/313-contrast-clarity.js` (now `#view-hreyfingarlisti .hl2,
   #view-drog .dr2`). Symptom check:
   `document.querySelectorAll('#view-x [data-cc313]').length` must be 0.
2. **`small { color: #3a4250 !important }`** (bstal-polish stylesheet) beats
   any `<small>` badge colour that lacks `!important` - the red "Útrunnið"
   chip in `js/patches/122-samningshafar-receive.js` showed dark text on red.
   Every coloured `<small>` badge carries `color: ... !important`.
3. **App-mode inflation**: `js/patches/261-app-profiles.js` +
   `js/patches/314-simi-compact-layer.js` stamp buttons to ~50 px and
   inputs/selects to 52 px / 16-18 px with `!important`. Every button/input/
   select rule of a new page carries a four-id chain
   `:not(#_xA):not(#_xB):not(#_xC):not(#_xD)` (§1 idiom) **and** `!important`
   on height, min-height, min-width, width, margin, padding and font.
4. **Popovers belong in `<body>`** (`position: fixed`) so the table's scroll
   box does not clip them - but then they are not page-zoomed. Give them
   `body.appmode .pop, html[data-viewmode="mobile"] .pop { zoom: var(--app-krom-zoom, 1) }`
   and divide the computed viewport position by the popover's own zoom:
   `el.style.left = left / (parseFloat(getComputedStyle(el).zoom) || 1) + 'px'`.
   Close on outside `mousedown`/`touchstart` (capture), `scroll` (capture),
   `resize` and Escape (return focus to the opener); every re-render of the
   list closes it first. Reference: `opnaValmynd()` in 167, `opnaVal()` in 143.
5. **Legacy selectors follow old class names.** 313, 315 and 337 style
   `.page-title`, `.stat-card`, `.filter-chip`, `.filter-row`, `.hl-mcard`,
   `.abtn5` under `#view-...` (337 turns `.filter-chip` into 46x42 columns).
   Give the new look a fresh prefix (`hl2-`, `dr2-`) and keep only the *hook*
   classes and ids the JS binds to (`_hr-*`, `#_drog-q`, `data-act`) - grep
   that no stylesheet targets them before reusing.

6. **A `<table>` with a "Staða" column gets a write-capable dropdown.**
   `js/patches/00-legacy.js` (`grep _pm_status_sel`) decorates *every* table that has a
   "Staða" header with an equipment-status `<select>` (Active / Í geymslu /
   Í lagi ...) whose `onchange` runs
   `uttaeki.update({status}).eq('serial', <text of column 0>)`. A read-only
   table on the company profile (measured 10.11.2026, patch 500 "Aðrar
   þjónustur") got one per row. Do not name a column "Staða" in a new
   `<table>` inside `#companies-main` - use a div grid with `role="table"`,
   or another header ("Ástand"). Check:
   `document.querySelectorAll('<your root> select._pm_status_sel').length === 0`.
7. **`.pill` is an app-wide class** (grey, small). A new coloured badge needs
   its own name (`p2-pl`), not `.pill.am`.
8. **Re-layout an existing page with CSS, not by moving nodes.** The company
   profile is ~40 patches that each own a direct child of `#companies-main`
   and re-insert it on their own tick. Patch 500 (`?prof=2`) therefore tags
   children with `data-p2t="<tab>"`, shows/hides them with CSS, orders them
   with `display:flex; flex-direction:column` + `order`, and drives the
   original buttons by proxy (`el.click()`). Two things bite: in mobile
   viewmode `356` gives every `#companies-main > *` `overflow:auto` (new
   blocks need `overflow:visible!important`), and flex children need
   `flex:none` or tall sections shrink to scroll boxes.
   Feature map: `docs/PROFILL-I-EIGINLEIKAR.md`.

Also: re-render lists through `Stodugt.vernda(rot)`
(`js/patches/388-stodugt-vidmot.js`) so scroll, focus and selection survive;
draw icons as inline stroke SVG - the arrows `▲ ▼ ↕` render as emoji on
Android; and measure the DOM: 962 rows in the new markup were 42,040
elements, so long lists draw 150 at a time ("Sýna fleiri").

**Testing clicks without writing to PROD** (the preview talks to the live
database): temporarily replace the write entry points with recorders, click
everything, then restore -

```js
const calls = [], o1 = SaleEditor.openById, o2 = Confirm.show;
SaleEditor.openById = id => calls.push('open:' + id);
Confirm.show = async () => { calls.push('confirm'); return false; };
try { /* click ticket, Klára, menu items ... */ } finally { SaleEditor.openById = o1; Confirm.show = o2; }
```

## 11. Two patches, one node - the hidden tug-of-war

CLAUDE.md's rule ("TVEIR PAPPAR MEGA ALDREI EIGA SAMA HNÚTINN") is written for
DOM ownership (who positions an element). The same failure mode exists for
**CSS ownership of a shared selector**, and it is harder to see because
nothing moves on screen - the box just ends up the wrong size, silently.

**Case (17.12.2026): Afgreiðsla kanban columns all exactly 201px tall,
whether they held 0, 1 or 34 jobs.**

- `js/patches/337-fleiri-yfirlit-compact.js:121` (30.08.2026) styles
  `.cw-col{flex:0 0 280px;height:100%}` and
  `.cw-col-scroll{flex:1 1 auto;overflow-y:auto}` for ITS design: columns pan
  sideways, each a fixed-height card with its own internal scroll. It wins the
  cascade with a **specificity trick**: `:not(#_p337a):not(#_p337b):not(#_p337c):not(#_p337d)`
  adds four fake-ID selectors (§1's idiom) that almost nothing else in the
  codebase can out-specify.
- `js/patches/524-simi-adgerdir.js` (23.11.2026, three months later) changed
  the design to vertical stacking (`staflaKanban()`, JS-inline `!important` on
  `grid-template-columns`) - but only touched the OUTER grid wrapper. It never
  told 337 to stop owning `.cw-col`/`.cw-col-scroll`.
- Result: the outer wrapper is `height:auto` (524's doing), but each `.cw-col`
  inside it is still `height:100%` (337's doing) of an `auto` parent - a
  classic indeterminate-percentage-height case, which the browser resolves by
  splitting the available space evenly across the three columns regardless of
  content. Nobody wrote "divide by 3" anywhere; it fell out of the collision.

**How this was found**: not by reading the CSS (both rules look locally
correct), but by comparing `getBoundingClientRect().height` of the three
sibling columns and noticing they were IDENTICAL despite wildly different
content (`[201, 201, 201]` for 0/1/34 jobs - §8.1's second trap).

**How it was fixed**: `js/patches/524-simi-adgerdir.js`'s `staflaKanban()` now
also sets `.cw-col{flex:0 1 auto;height:auto;align-self:start}` and
`.cw-col-scroll{flex:none;overflow-y:visible}` via **JS inline
`style.setProperty(..., 'important')`** - the only thing that beats a
fake-ID stylesheet rule (§1). `align-self:start` is the part that's easy to
forget: `height:auto` alone does NOT opt a grid/flex item out of being
stretched to fill its track - only `align-self` does. (`height:auto` is in
fact the *precondition* for `align-self:stretch` to activate, not an escape
from it.)

**The general check, before editing ANY `.class` that already has a
rule elsewhere**:

```bash
grep -rn "\.cw-col\b\|\.cw-col-scroll\b" js/patches/*.js   # substitute your class
```

If more than one patch styles it with conflicting intent (not just additive
tweaks), the newer patch must explicitly neutralise the older one's
properties for the cases it changed - silently adding a third rule on top
just adds a third voice to the argument, not a verdict.

## 12. Contrast minimum - WCAG AA, and where the automatic scanner fails

**Rule: body/label text needs a contrast ratio of ≥ 4.5:1 against its actual
painted background (WCAG AA). Large text (≥ 24px, or ≥ 19px bold) needs
≥ 3:1.** This is already in `docs/CLAUDE-LEIDBEININGAR.md`'s mobile checklist;
this section is about **why it still breaks here** even though an automatic
scanner (`313-contrast-clarity.js`) runs on every page.

**Case (17.12.2026): the date under "Gott kvöld" on Stjórnstöð was
`rgb(30,41,59)` text on a `rgb(19,20,21)` background - measured contrast
ratio 1.26:1** (WCAG AA needs 4.5:1 - this was below even AA's lowest bar for
large decorative text, essentially invisible). Reproduced identically at
390px AND 1600px - it was never a mobile-only bug.

**Why the scanner didn't catch it**: `313-contrast-clarity.js`'s `bgOf()`
walks up `element.parentElement` chain reading `backgroundColor`, and for
this element the chain genuinely has no `background-color` until
`.view.active` (`rgb(155,161,173)`, the "steel" page background) - the dark
hero band the text actually sits on is painted some other way (not a
`background-color` on an ancestor), so the scanner's model of "what's behind
this text" was wrong. `409-samraeming-sidna.js` (the system that whitens
page-title text on dark heroes, class `._s409-titill`/`._s409-undir`) has the
CORRECT recipe for exactly this spot (`#c9d0da`) but only applies it once per
title element (`done.has(t)` in `tick()`) - a subtitle that appears later,
in an async render, can slip past it.

**The fix pattern** (`js/patches/313-contrast-clarity.js`): don't fight the
scanner with a later override (that's "painting over" - banned for 313/316 by
CLAUDE.md's "313/316 mega minnka, ekki mála"). Instead:
1. **Shrink the scanner's own skip list** - exclude the specific case with a
   precise check (here: `el.previousElementSibling.classList.contains('_s409-titill')`),
   same spirit as the existing `SKIP_CLOSEST` string in that file.
2. Add the CORRECT color as its own rule, reusing the recipe of whichever
   system already owns "readable text on a dark hero" for that spot (`409`'s
   `#c9d0da`) rather than inventing a new grey.

**How to check for this class of bug**: any text that sits on a
non-`background-color` dark surface (an image, a gradient painted via
`background-image`, a canvas, an absolutely-positioned decorative layer) is
invisible to `bgOf()`. If a page has a custom hero/band that isn't built from
`background-color`, assume `313` will mis-measure anything placed on it and
check it by eye (or compute contrast from an actual pixel sample - see the
Python snippet pattern below) rather than trusting
`document.querySelectorAll('[data-cc313]').length === 0` alone (§10 point 1
already uses that same check, but for the OPPOSITE failure - 313 whitening
text that should stay dark; both directions are real, and the check only
catches the "whitened" one).

```python
# contrast ratio from two sampled RGB pixels (ints 0-255)
def lin(c):
    c = c / 255
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
def lum(rgb):
    r, g, b = rgb
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
def ratio(a, b):
    l1, l2 = sorted((lum(a), lum(b)), reverse=True)
    return (l1 + 0.05) / (l2 + 0.05)
```

## 13. FAB / floating-element stacking (`401-fljotandi-rod.js`)

Floating buttons that sit `position:fixed` in the bottom-right corner
(camera/QR scan, AI assistant, zoom, toast) are meant to go through ONE
system, not get a hand-rolled `bottom:`/`right:` of their own.

**How it actually works** (read the file before touching any floating
button):

- `SAETI` (seats) is a **fixed, hardcoded array** of
  `{ sel: '#css-selector', bil: <px gap above the bottom nav> }` -
  currently `#qr-fab` (14), `#_ad-fab` (78), `#_app-zoom` (142), `#toast`
  (16). That's the entire registry; there is no auto-discovery.
- It measures the bottom nav bar's REAL height every run
  (`document.getElementById('_app-nav').getBoundingClientRect().height` into
  `--ap-nav-h`) rather than assuming a px value, because `353-simi-krom-zoom.js`
  scales the nav differently per device.
- It only acts when `innerWidth <= 900` **or** `body.appmode` - on a desktop
  browser above 900px with no appmode it does nothing (own layout).
- It writes `bottom`/`top`/`right` as **inline `style.setProperty(...,
  'important')`** (§1) - the only way to beat the FAB's own owning patch
  (329/353) which re-asserts its own inline styles.
- It re-runs on: `resize`, `orientationchange`, a `MutationObserver` on
  `document.body` (childList) and on `#_app-nav` (attributes), and a
  `MutationObserver` on each seat element's own `style` attribute (because the
  owning patch rewrites it) - plus timed re-measures at 900ms/3s/8s after load
  (the nav can appear late).

**What this sweep found but did NOT fix (17.12.2026)**: Leiðsögn's
`._mg-fab` ("X staðsetningar vantar - Laga") overlapped the last row of the
list on both 390px and 1600px. **It is not in `SAETI` at all** - it has its
own hardcoded `position:fixed` from whatever patch creates it, so 401 never
sees it and never moves it out of the way of content.

**If you hit a FAB overlapping something**: first check whether it's in
`SAETI`. If it already is and still overlaps, the `bil` value or the nav-height
measurement is wrong - debug `maela()`. If it is NOT in `SAETI` (like
`._mg-fab`), that is the fix: add it to the array with a `bil` that places it
above whatever's already stacked, rather than giving it a standalone
`position:fixed` rule. Do not invent a second stacking system.

## 14. Stærri kassar: mæla þrjár breiddir (30.12.2026)

Regla sem stækkar flísar með föstum stærðum (`414-ars-efri-a.js`, hausinn á Ársskoðun) virtist í lagi á 1900 px
en klippti flísarnar á 1366 og 1450 px. Mældu á 1366, 1450 og 1900 px (`scrollWidth > clientWidth` á hverri flís)
og gefðu miðbilinu eigin reglu (`staerraThrongt`, 1101–1720 px) í stað þess að minnka allt.
