/* js/tabs/bakendi.js — 🗄 Bakendi-flipinn (#bakendi): renderBakendi og föllin sem AÐEINS hann notar.
 *
 * Fært óbreytt úr index.html 16.12.2026 (verk cf048d58, fyrsta skref klofningsins).
 *
 * Hlaðið sem venjulegu <script> (EKKI defer/async) Á UNDAN aðalblokkinni: hún kallar render() samstillt, svo
 * djúpslóðin /bakendi þarf fallið strax. Skráin keyrir ekkert við hleðslu — hún skilgreinir aðeins föll. Það sem þau
 * sækja í aðalblokkina (state, save, render, $view, escapeHtml, wireStation, BAKENDI_LINK_SEED …) er lesið við kall.
 * Hækka ?v= í index.html þegar skránni er breytt.
 */

function renderBakendi(t){
  const FOLDER_KEY = 'bakendi_doc_folder';
  const DEFAULT_FOLDER = '1ApVH4kzbZ4SmwXsLtFqUOn3hotSNECTk';
  const folder = vidmotArfur(FOLDER_KEY, FOLDER_KEY) || DEFAULT_FOLDER;
  const inp = 'padding:9px 11px;border:1px solid var(--line-2);border-radius:var(--radius-sm);font:inherit;font-size:13px;background:var(--input-bg);color:var(--ink)';
  const hint = 'font-size:11.5px;color:var(--muted);margin-top:5px';

  // Card-grid layout — tools grouped into themed sections with subtle headers.
  // Each tool is a self-contained card; all element ids preserved so the handler
  // wiring further down keeps working unchanged. Mobile: stacks to 1 column < 768px.
  const card = 'border-radius:var(--radius);border:1px solid var(--line);background:var(--card);box-shadow:var(--shadow-sm);padding:22px;display:flex;flex-direction:column;gap:16px;transition:box-shadow .2s,border-color .2s';
  const iconSq = 'width:44px;height:44px;border-radius:var(--radius-sm);display:inline-flex;align-items:center;justify-content:center;font-size:20px;color:#fff;flex-shrink:0';
  const titleStyle = 'font-family:var(--font-display);font-size:16px;font-weight:600;color:var(--ink);line-height:1.3;letter-spacing:.2px';
  const descStyle = 'font-size:13px;color:var(--muted);line-height:1.6;margin:0';
  const labelStyle = 'font-size:10.5px;font-weight:600;color:var(--gold-deep);letter-spacing:.14em;text-transform:uppercase;display:block;margin-bottom:6px';
  const inp2 = 'padding:10px 12px;border:1px solid var(--line-2);border-radius:var(--radius-sm);font:inherit;font-size:13px;background:var(--input-bg);color:var(--ink)';
  const inpMono = inp2 + ';font-family:"Space Mono","SF Mono",Consolas,monospace;font-size:12.5px';
  const chipStyle = (bg, fg) => 'display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;background:' + bg + ';color:' + fg;
  const dropZone = 'border:1.5px dashed var(--line-2);background:var(--bg-2);border-radius:var(--radius);padding:14px';
  // Section header: small icon-tile + Icelandic title + thin descriptive sub
  const sectionHeader = (icon, title, sub) =>
    '<div style="display:flex;align-items:flex-end;gap:14px;margin:34px 0 16px;padding-bottom:12px;border-bottom:1px solid var(--line)">'
      + '<div style="display:flex;align-items:center;gap:11px">'
        + '<span style="width:34px;height:34px;border-radius:var(--radius-sm);display:inline-flex;align-items:center;justify-content:center;font-size:17px;background:var(--navy-dark);color:var(--gold)">' + icon + '</span>'
        + '<h2 style="font-family:var(--font-display);font-size:17px;font-weight:600;color:var(--ink);margin:0;letter-spacing:.2px">' + title + '</h2>'
      + '</div>'
      + '<span style="flex:1;font-size:12px;color:var(--muted-2);line-height:1.55;padding-bottom:2px">' + (sub || '') + '</span>'
    + '</div>';
  const ICON = {
    red:    'background:var(--red)',
    blue:   'background:var(--blue)',
    green:  'background:var(--green)',
    black:  'background:var(--navy-dark)',
    purple: 'background:var(--blue-deep)',
    amber:  'background:var(--gold-deep)',
    teal:   'background:var(--blue)',
    indigo: 'background:var(--blue)',
  };
  // Tool-grid wrapper — collapses to one column on narrow screens
  const toolGrid = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:20px';

  $view.innerHTML = `
    <div class="section" style="max-width:1180px">

      <!-- ── Page hero ──────────────────────────────────────────────────── -->
      <div style="margin:0 0 8px">
        <div style="font-size:10.5px;font-weight:600;color:var(--gold-deep);letter-spacing:2.5px;text-transform:uppercase">Brunahólf · Stjórnborð</div>
        <h1 style="font-family:var(--font-display);font-size:30px;font-weight:700;color:var(--ink);margin:6px 0 6px;letter-spacing:.2px">Bakendi</h1>
        <p style="font-size:13.5px;color:var(--muted);line-height:1.6;margin:0;max-width:760px">
          Stjórntæki yfir gögn úr Drive, Gmail og PDF-skjölum — keyrt í skýinu og endurkeyrslur óhætt að nota.
          <span style="color:var(--muted-2)">Sjálfgefin mappa: <code style="font-family:'Space Mono','SF Mono',Consolas,monospace;font-size:11.5px;color:var(--ink-2)">${escapeHtml(folder.slice(0,40))}${folder.length>40?'…':''}</code></span>
        </p>
      </div>

      <!-- ── Vefrýni callout (top) ────────────────────────────────────────── -->
      <div onclick="state.ui.activeTab='vefryni';save();render()" style="margin:18px 0 28px;padding:14px 18px;border-radius:var(--radius);cursor:pointer;display:flex;align-items:center;gap:14px;background:var(--warn-bg);border:1px solid var(--line-2);border-top:3px solid var(--gold);box-shadow:var(--shadow-sm)">
        <span style="${iconSq};${ICON.amber}">🔎</span>
        <div style="flex:1">
          <div style="font-family:var(--font-display);font-weight:600;color:var(--ink);font-size:15px;letter-spacing:.2px">Vefrýni — myndayfirferð á slökkvitæki-appinu</div>
          <div style="font-size:12.5px;color:var(--warn);margin-top:3px">Settu gula punkta á skjámyndir, skrifaðu hvað á að breyta og sendu mér í viðgerð. →</div>
        </div>
        <span style="${chipStyle('rgba(201,164,92,.18)','var(--gold-deep)')}">Skjár-yfirferð</span>
      </div>

      <!-- ══════════════════════════════════════════════════════════════════
           SECTION · Slóðir + tenglar
           ══════════════════════════════════════════════════════════════════ -->
      ${sectionHeader('🔗', 'Slóðir + tenglar', 'Fljót-aðgangur að Google-Sheet skjölum sem samstillast á öllum tækjunum')}

      <div style="${card}">
        <div style="display:flex;align-items:center;gap:14px">
          <span style="${iconSq};${ICON.indigo}">🔗</span>
          <div style="flex:1">
            <div style="${titleStyle}">Mínir Sheet-tenglar</div>
            <p style="${descStyle};margin-top:4px">Límdu inn tengla á Google&nbsp;Sheets sem þú vilt geyma og opna fljótt. Yfirlits-skjölin sem „📊 Skrifa í Google Sheet" býr til bætast sjálfkrafa í fyrsta auða reitinn.</p>
          </div>
          <span style="${chipStyle('var(--blue-bg)','var(--blue-deep)')}">Samstilltir</span>
        </div>
        <div id="bk-links"></div>
        <span id="bk-links-status" style="font-size:12px;color:var(--green)"></span>
      </div>

      <div style="${card}">
        <div style="display:flex;align-items:center;gap:14px">
          <span style="${iconSq};${ICON.amber}">📂</span>
          <div style="flex:1">
            <div style="${titleStyle}">Velja möppu úr Google Drive</div>
            <p style="${descStyle};margin-top:4px">Flettu í gegnum Drive eða leitaðu að möppu — sérð <b>nafnið</b>, afritar <b>ID-ið</b> í hvaða verkfæri sem er hér að neðan, eða opnar hana í Drive. Síðasta valda mappan er munuð.</p>
          </div>
          <span style="${chipStyle('var(--warn-bg)','var(--warn)')}">Drive</span>
        </div>
        <div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center">
          <button id="bk-pickfolder" class="btn">📂 Opna möppuval</button>
          <span id="bk-pickfolder-out" style="font-size:13px;color:var(--ink-2);display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap"></span>
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════════════
           SECTION · Yfirferð
           ══════════════════════════════════════════════════════════════════ -->
      ${sectionHeader('🔍', 'Yfirferð', 'Handvirk pörun á skýrslum við réttan stað — Claude þarf staðfest tengingar')}

      <a href="/jarvis.html" target="_blank" rel="noopener" style="${card};text-decoration:none;color:inherit;border-color:var(--navy-2);border-top:3px solid var(--gold);background:var(--navy-dark);color:var(--blue-bg)">
        <div style="display:flex;align-items:center;gap:14px">
          <span style="${iconSq};background:rgba(255,255,255,.1)">◉</span>
          <div style="flex:1">
            <div style="${titleStyle};color:#fff">J.A.R.V.I.S. — stjórnstöðin á einum skjá</div>
            <p style="${descStyle};margin-top:4px;color:var(--on-dark-mute)">Allt kerfið í einni mynd: tengingar, vélar, gagnaleiðslur og skýrsluþekjan — með hljóðnemanum í miðjunni. Talaðu og fáðu svar upphátt. Ætlað á skjá sem stendur opinn — þessi hlekkur opnar hann á sérskjá; hann er líka flipi í hliðarstikunni (J.A.R.V.I.S., undir Deginum).</p>
          </div>
          <span style="${chipStyle('rgba(201,164,92,.18)','var(--gold)')}">Nýtt</span>
        </div>
      </a>

      <a href="/radd.html" target="_blank" rel="noopener" style="${card};text-decoration:none;color:inherit;border-color:var(--line);border-top:3px solid var(--gold);background:var(--warn-bg)">
        <div style="display:flex;align-items:center;gap:14px">
          <span style="${iconSq};${ICON.amber}">🎙️</span>
          <div style="flex:1">
            <div style="${titleStyle}">Raddminni — talaðu, og það ratar á réttan stað</div>
            <p style="${descStyle};margin-top:4px">Eitt tapp í símanum: talaðu og hugmyndin er skráð áður en þú leggur símann frá þér. Hljóðið geymist alltaf (líka þegar talgreiningin misheyrir), Claude les textann og verkefni fara sjálfkrafa á Verkefnalistann — minnispunktar bíða yfirferðar.</p>
          </div>
          <span style="${chipStyle('rgba(201,164,92,.18)','var(--gold-deep)')}">Nýtt · sími</span>
        </div>
      </a>

      <a href="/kerfisheilsa.html" target="_blank" rel="noopener" style="${card};text-decoration:none;color:inherit;border-color:var(--line);border-top:3px solid var(--green);background:var(--green-bg)">
        <div style="display:flex;align-items:center;gap:14px">
          <span style="${iconSq};${ICON.green}">🛡️</span>
          <div style="flex:1">
            <div style="${titleStyle}">Kerfisheilsa — eru tengingarnar lifandi?</div>
            <p style="${descStyle};margin-top:4px">Eitt ljósaborð yfir alla lykla og aðganga: pósthólfin (Gmail), Payday, dkPlus, Tímavera-API, Claude, Resend — <span style="color:var(--green);font-weight:600">grænt</span> prófað og virkar · <span style="color:var(--warn);font-weight:600">gult</span> athuga · <span style="color:var(--red);font-weight:600">rautt</span> ótengt, með Tengja-hnappi á staðnum. Neðst ferskleiki gagnaleiðslanna.</p>
          </div>
          <span style="${chipStyle('rgba(46,125,67,.14)','var(--green)')}">Nýtt · vaktin</span>
        </div>
      </a>

      <a href="/kerfiskort.html" target="_blank" rel="noopener" style="${card};text-decoration:none;color:inherit;border-color:var(--line);border-top:3px solid var(--blue);background:var(--info-bg)">
        <div style="display:flex;align-items:center;gap:14px">
          <span style="${iconSq};${ICON.blue}">🗺️</span>
          <div style="flex:1">
            <div style="${titleStyle}">Kerfis-kort — öll viðskiptavina-gagnaskrá á einum stað</div>
            <p style="${descStyle};margin-top:4px">Ein öflug lifandi tafla: hver viðskiptavinur · kt · þjónustuflokkur · rekstrarfélag · staðir · tæki · 2023–2026 skjalatengingar · staða í master-möppu · heilsu-flögg (ótengd skjöl, tæki án staðar, tvítök). Efst: graf yfir hvernig kerfið er tengt með lifandi tölum. Allt útvíkkanlegt.</p>
          </div>
          <span style="${chipStyle('rgba(37,99,235,.12)','var(--blue)')}">Nýtt · lifandi</span>
        </div>
      </a>

      <a href="/maelingar.html" target="_blank" rel="noopener" style="${card};text-decoration:none;color:inherit;border-color:var(--line);border-top:3px solid var(--gold-deep)">
        <div style="display:flex;align-items:center;gap:14px">
          <span style="${iconSq};${ICON.blue}">📐</span>
          <div style="flex:1">
            <div style="${titleStyle}">Mælingar húsa — rými, fermetrar og útprentun</div>
            <p style="${descStyle};margin-top:4px">Mælt nýtanlegt flatarmál á móti skráðri stærð, hæð fyrir hæð. Breyta, bæta við rými og prenta á A4.</p>
          </div>
        </div>
      </a>

      <div style="${card}">
        <div style="display:flex;align-items:center;gap:14px">
          <span style="${iconSq};${ICON.teal}">🔗</span>
          <div style="flex:1">
            <div style="${titleStyle}">Skýrslu-stöð — tengja skýrslur við staði</div>
            <p style="${descStyle};margin-top:4px">Veldu fyrirtæki í þjónustu, opnaðu hverja <b>skýrslu/reikning</b> (📄) og settu <b>réttan stað + ár</b> — ýttu svo á <b>✓ Staðfest</b>. <b>PDF-ið ræður — ekki nafnið.</b> Augljós pörun er forfyllt sem gul tillaga.</p>
          </div>
          <span style="${chipStyle('var(--blue-bg)','var(--blue-deep)')}">Yfirferð</span>
        </div>
        <div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center">
          <input id="bk-st-search" type="search" inputmode="search" autocomplete="off" placeholder="🔎 Leita að fyrirtæki eða kt…" style="${inp2};min-width:190px;flex:1 1 190px">
          <select id="bk-st-company" style="${inp2};min-width:300px;flex:1"><option value="">— sæki fyrirtæki… —</option></select>
          <button id="bk-st-reload" class="btn">↻ Sækja</button>
          <span style="width:1px;height:22px;background:var(--line);margin:0 2px"></span>
          <button id="bk-st-all-unmatched" class="btn" title="Sjá ALLAR ótengdar skýrslur/reikninga á einum stað (þvert á öll fyrirtæki)">🌍 Allar ótengdar</button>
          <button id="bk-st-all-dups" class="btn" title="Sjá öll skjöl sem eru flögguð sem tvítök — til að yfirfara">📑 Tvítök</button>
          <span id="bk-st-status" style="font-size:12.5px;color:var(--muted)"></span>
        </div>
        <div id="bk-st-board"></div>
      </div>

      <!-- 🚨 Skýrslu-vakt — staðir án gildrar skýrslu -->
      <div style="${card};border-color:var(--red-line)">
        <div style="display:flex;align-items:center;gap:14px">
          <span style="${iconSq};${ICON.red}">🚨</span>
          <div style="flex:1">
            <div style="${titleStyle}">Skýrslu-vakt — staðir án gildrar skýrslu</div>
            <p style="${descStyle};margin-top:4px">Fastur vörður yfir <b>hvern lifandi stað í þjónustu</b>: er til gild úttektarskýrsla? Rekstrarfélög með marga staði (stærstu kúnnarnir) efst — <b>ef staður gleymist er samningurinn í hættu</b>. Lagfærist í Skýrslu-stöð hér fyrir ofan.</p>
          </div>
          <button id="bk-skv-reload" class="btn">↻ Uppfæra</button>
        </div>
        <div id="bk-skv-pills" style="display:flex;gap:8px;flex-wrap:wrap"></div>
        <div id="bk-skv-body"><span style="font-size:12.5px;color:var(--muted-2)">Sæki stöðu…</span></div>
      </div>

      <!-- 🕵️ Gleymt að skrá í þjónustu — kúnnar með skýrslu/samning en enginn staður í þjónustu -->
      <div style="${card};border-color:var(--warn-line)">
        <div style="display:flex;align-items:center;gap:14px">
          <span style="${iconSq};${ICON.amber}">🕵️</span>
          <div style="flex:1">
            <div style="${titleStyle}">Gleymt að skrá í þjónustu</div>
            <p style="${descStyle};margin-top:4px">Öfug hlið á Skýrslu-vaktinni: fyrirtæki sem <b>eiga úttektarskýrslu / brunakerfi / þjónustusamning</b> en <b>enginn lifandi staður þeirra er merktur „í þjónustu"</b> — líklega gleymt að skrá. „📍 Á stað" = bara vantar merkinguna (smelltu „✓ Merkja í þjónustu"); „⚠ Enginn staður" lagast í Skýrslu-stöð / Kt-samræming.</p>
          </div>
          <button id="bk-sg-reload" class="btn">↻ Uppfæra</button>
        </div>
        <div id="bk-sg-pills" style="display:flex;gap:8px;flex-wrap:wrap"></div>
        <div id="bk-sg-body"><span style="font-size:12.5px;color:var(--muted-2)">Sæki stöðu…</span></div>
      </div>

      <!-- ══════════════════════════════════════════════════════════════════
           SECTION · Skjala-vinnsla
           ══════════════════════════════════════════════════════════════════ -->
      ${sectionHeader('📄', 'Skjala-vinnsla', 'PDF-lestur, endurnefning og skráning í <code>customer_documents</code>')}

      <div style="${toolGrid}">

        <!-- 🏷 Endurnefna skýrslur (Skjalaheiti) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.red}">🏷</span>
            <div style="flex:1">
              <div style="${titleStyle}">Endurnefna skýrslur (Skjalaheiti)</div>
              <p style="${descStyle};margin-top:4px">Drag-drop PDF-skýrslur eða tengdu möppu → endurnefnir í <b>Fyrirtæki - Heimilisfang - Kennitala - Ár - Mánuður</b> og flettir kt upp í grunninum jafnóðum.</p>
            </div>
            <span style="${chipStyle('var(--red-bg)','var(--red-dark)')}">Skjalaheiti</span>
          </div>
          <div style="${dropZone};text-align:center">
            <div style="font-size:12.5px;color:var(--ink-2);line-height:1.55">Sækja allt sem ZIP eða endurnefna á staðnum. Lifandi vefsíða — opnast í nýjum flipa.</div>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:auto">
            <a href="/skjalaheiti/" target="_blank" rel="noopener" class="btn primary" style="text-decoration:none;display:inline-flex;align-items:center;gap:6px">Opna Skjalaheiti ↗</a>
          </div>
        </div>

        <!-- 🔋 Hleðsluáætlun (12.09.2026): vörulínur úr reikningum → hleðsla og lánstæki á næstu úttekt -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.green}">🔋</span>
            <div style="flex:1">
              <div style="${titleStyle}">Hleðsluáætlun · lánstæki</div>
              <p style="${descStyle};margin-top:4px">Les vörulínur úr Stólpa-reikningum (vörunúmer og fjöldi) í gagnabanka og reiknar hvað fer á hleðslu á næstu úttekt, og hve mörg lánstæki þarf í bílinn.</p>
            </div>
            <span style="${chipStyle('var(--green-bg)','var(--green)')}">Nýtt</span>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:auto">
            <a href="/hledsluaaetlun.html" target="_blank" rel="noopener" class="btn primary" style="text-decoration:none;display:inline-flex;align-items:center;gap:6px">Opna hleðsluáætlun ↗</a>
          </div>
        </div>

        <!-- 🗄 Bakendi PDF reader (Skjalalestur, doc-index) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.purple}">🗄</span>
            <div style="flex:1">
              <div style="${titleStyle}">Skjalalestur (PDF ➜ customer_documents)</div>
              <p style="${descStyle};margin-top:4px">Les PDF úr Drive, þekkir <b>Slökkvitæki ehf</b> (kt 600508-0400) skjöl, finnur kt viðskiptavinarins og tengir í <code>customer_documents</code>. Vendor-reikningar hunsaðir. Engin tvítök.</p>
            </div>
            <span style="${chipStyle('var(--blue-bg)','var(--blue)')}">PDF</span>
          </div>
          <div>
            <label style="${labelStyle}">Drive-mappa</label>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <input id="bk-folder" value="${escapeAttr(folder)}" placeholder="folder-id" style="${inpMono};flex:1;min-width:220px;height:42px;box-sizing:border-box">
              <button id="bk-save-folder" class="btn">Vista möppu</button>
            </div>
            <div style="${hint}">Folder-id&nbsp;= síðasti hluti slóðarinnar: drive.google.com/drive/folders/<b>ÞETTA</b></div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-dry" class="btn">🔍 Prufa</button>
            <button id="bk-run" class="btn primary">▶️ Keyra og tengja</button>
            <span id="bk-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-results"></div>
        </div>

        <!-- 🧾 Reikningalesari (sendir reikningar) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.green}">🧾</span>
            <div style="flex:1">
              <div style="${titleStyle}">Reikningalesari — sendir reikningar</div>
              <p style="${descStyle};margin-top:4px">Les senda <b>Slökkvitæki</b> reikninga (PDF) og dregur út <b>Fyrirtæki · Kt · R-nr · Dags · Upphæð</b>. „📊 Skrifa í Google Sheet" býr til yfirlit í sömu möppu. „▶️ Skrá í gagnagrunn" tengir í <code>customer_documents</code>.</p>
            </div>
            <span style="${chipStyle('var(--green-bg)','var(--green)')}">Google Sheet</span>
          </div>
          <div>
            <label style="${labelStyle}">Reikninga-mappa</label>
            <input id="bk-rk-folder" value="1FHHX99LRB_9w_LqwHIY57T4l9mLMID7p" style="${inpMono};width:100%;box-sizing:border-box;height:42px">
            <div style="${hint}">Sjálfgefið = „slökkvitæki - Reikningar - Master". Yfirlits-Sheet heitir „Reikningar – gagnayfirlit".</div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-rk-read" class="btn primary">🔍 Lesa reikninga</button>
            <button id="bk-rk-sheet" class="btn" disabled>📊 Skrifa í Google Sheet</button>
            <button id="bk-rk-db" class="btn">▶️ Skrá í gagnagrunn</button>
            <span id="bk-rk-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-rk-results"></div>
        </div>

        <!-- 🗂️ Drive tvítekningar (finna + færa aukaeintök í ruslmöppu) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.amber}">🗂️</span>
            <div style="flex:1">
              <div style="${titleStyle}">Drive tvítekningar — finna &amp; hreinsa</div>
              <p style="${descStyle};margin-top:4px">Veldu Drive-möppu → finnur skrár með <b>sama nafni</b> (og „(1)/(2)" afrit). Sýnir listann til <b>staðfestingar fyrst</b>, færir svo valin aukaeintök í <b>ruslmöppu</b> — <b>ekkert er eytt</b>, bara fært.</p>
            </div>
            <span style="${chipStyle('var(--warn-bg)','var(--warn)')}">Drive</span>
          </div>
          <div>
            <label style="${labelStyle}">Mappa til að skanna</label>
            <input id="bk-dd-folder" placeholder="folder-id eða Drive-slóð" style="${inpMono};width:100%;box-sizing:border-box;height:42px">
            <div style="${hint}">Límdu inn folder-id eða heila slóð (drive.google.com/drive/folders/<b>ÞETTA</b>).</div>
          </div>
          <div>
            <label style="${labelStyle}">Ruslmappa (aukaeintök færð hingað)</label>
            <input id="bk-dd-trash" value="1CnnNHm1xCukiTs806z9Ha1nZnSELM9k8" style="${inpMono};width:100%;box-sizing:border-box;height:42px">
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--ink-2);margin:2px 0">
            <input type="checkbox" id="bk-dd-cap100"> Stoppa eftir fyrstu 100 tvítök
          </label>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-dd-scan" class="btn primary">🔍 Finna tvítök</button>
            <button id="bk-dd-move" class="btn" disabled>🗑 Færa valin í ruslmöppu</button>
            <span id="bk-dd-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-dd-results"></div>
        </div>

        <!-- 🧹 Drive-flokkun (deep-scan → reikningar/master · tvítök/rusl · annað/óflokkað) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.teal}">🧹</span>
            <div style="flex:1">
              <div style="${titleStyle}">Drive-flokkun — djúpskönnun &amp; flokkun</div>
              <p style="${descStyle};margin-top:4px">Skannar rusl-möppu <b>eitt skjal í einu</b> og færir jafnóðum: <b>reikningar</b> endurnefndir í master-möppu, <b>tvítök</b> í rusl, <b>annað</b> í óflokkað. Frýs aldrei allt — hvert skjal er fært um leið, svo þú getur stoppað og haldið áfram hvenær sem er.</p>
            </div>
            <span style="${chipStyle('var(--blue-bg)','var(--blue-deep)')}">Flæði</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="${labelStyle}">Uppspretta (rusl-mappa)</label><input id="bk-ds-src" value="1HDW3TL8kOdlWNOdrZDL3cPQ7dMXQrSCD" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
            <div><label style="${labelStyle}">Master (reikningar hingað)</label><input id="bk-ds-master" value="1FHHX99LRB_9w_LqwHIY57T4l9mLMID7p" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
            <div><label style="${labelStyle}">Skýrslur (úttektarskýrslur hingað)</label><input id="bk-ds-reports" value="1VSRRw6O8U6lU8WzZxA8CkLtrAmiU07mg" placeholder="folder-id / slóð (valfrjálst)" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
            <div><label style="${labelStyle}">Rusl (tvítök hingað)</label><input id="bk-ds-dupes" value="1CnnNHm1xCukiTs806z9Ha1nZnSELM9k8" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
            <div style="grid-column:1 / -1"><label style="${labelStyle}">Óflokkað (annað / vendor-reikningar hingað)</label><input id="bk-ds-other" value="1H6izhb24L5Rp2m7XMgt1ss-MkcLltf5O" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
          </div>
          <div style="margin-top:2px">
            <label style="${labelStyle}">Biðlisti — fleiri rusl-möppur (ein per línu, keyrðar í röð á eftir uppsprettunni)</label>
            <textarea id="bk-ds-queue" rows="3" placeholder="Límdu inn margar folder-slóðir/id — eina í hverja línu.&#10;Uppsprettan að ofan er keyrð fyrst, svo þessar koll af kolli þar til allar eru tómar." style="${inpMono};width:100%;box-sizing:border-box;resize:vertical;min-height:52px;padding:8px 10px;line-height:1.5"></textarea>
            <div style="font-size:11.5px;color:var(--muted-2);margin-top:3px">💡 Undirmöppur eru lesnar sjálfkrafa (rofinn að neðan) — biðlistinn er fyrir aðskildar rót-möppur sem eru ekki undir sömu yfirmöppu.</div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--ink-2);margin:2px 0"><input type="checkbox" id="bk-ds-rename" checked> Endurnefna reikninga (Fyrirtæki - kt - R-nr - ár - upphæð)</label>
          <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--ink-2);margin:2px 0"><input type="checkbox" id="bk-ds-recurse" checked> Lesa undirmöppur líka (+ undir-undirmöppur — allt tréð)</label>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-ds-step" class="btn">▶️ Flokka næsta skjal</button>
            <button id="bk-ds-run" class="btn primary">⏩ Keyra þar til tómt</button>
            <button id="bk-ds-stop" class="btn" disabled>⏸ Stöðva</button>
            <span id="bk-ds-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px;padding-top:8px;border-top:1px dashed var(--line)">
            <span style="font-size:12px;color:var(--muted)">🗜️ Fletja út árs-undirmöppur (allt flatt í eina möppu):</span>
            <button id="bk-ds-flat-master" class="btn" style="padding:4px 10px;font-size:12px" title="Flytur alla reikninga úr árs-undirmöppum upp í Master-möppuna (flatt). Ekkert eytt.">Reikninga-Master</button>
            <button id="bk-ds-flat-reports" class="btn" style="padding:4px 10px;font-size:12px" title="Flytur allar skýrslur úr árs-undirmöppum upp í Skýrslur-möppuna (flatt). Ekkert eytt.">Skýrslur</button>
            <span id="bk-ds-flat-status" style="font-size:12px;color:var(--muted)"></span>
          </div>
          <div id="bk-ds-results"></div>
        </div>

        <!-- 📋 Skráalisti — telja, flytja út, bera saman (ENGIN OCR, ekkert fært) -->
        <div style="${card};border-color:var(--edge)">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.blue}">📋</span>
            <div style="flex:1">
              <div style="${titleStyle}">Skráalisti — telja möppu og bera saman</div>
              <p style="${descStyle};margin-top:4px">Velur Drive-möppu og skilar <b>öllum skráarheitum + heildarfjölda</b>. Berðu <b>tvær möppur saman</b> (eftir heiti, reikningsnúmeri eða kennitölu) til að sjá hvað vantar hvorum megin — og fluttu út í <b>Excel (CSV)</b> eða <b>Google Sheets</b>. Les aðeins nöfn: engin OCR, ekkert fært, ekkert tengt.</p>
            </div>
            <a onclick="state.ui.activeTab='skraalisti';save();render()" style="${chipStyle('var(--blue-deep)','#fff')};text-decoration:none;font-weight:800;cursor:pointer">📋 Opna →</a>
          </div>
        </div>

        <!-- 🧰 Skjala-multitool (Fasi 1 — AÐEINS forskoðun, ekkert fært/skrifað) -->
        <div style="${card};border-color:var(--edge)">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.indigo}">🧰</span>
            <div style="flex:1">
              <div style="${titleStyle}">Skjala-multitool — sameinuð forskoðun</div>
              <p style="${descStyle};margin-top:4px">Eitt tól sem les Drive-möppu, <b>OCR-flokkar hvert PDF</b> (úttektarskýrsla · brunakerfi · reikningur · samningur · vendor · annað) og sýnir <b>hvað það MYNDI gera</b> — fyrirtæki/stað, þegar-tengt?, tillögu að nafni og markmöppu.</p>
            </div>
            <a onclick="state.ui.activeTab='multitool';save();render()" style="${chipStyle('var(--blue)','#fff')};text-decoration:none;font-weight:800;cursor:pointer">🗂️ Opna í fullri stærð →</a>
          </div>
          <div style="background:var(--blue-bg);border:1px solid var(--edge);border-radius:10px;padding:9px 12px;font-size:12px;color:var(--blue-deep);line-height:1.5">
            <b>💡 Betri sýn:</b> opnaðu <a onclick="state.ui.activeTab='multitool';save();render()" style="font-weight:700;cursor:pointer;text-decoration:underline">🗂️ Skjala-multitool flipann</a> (í hliðarstiku) — full breidd, PDF-forskoðun (fletta milli skjala) og möppu-tenglar.<br>
            <b>Fasi 1 = forskoðun · Fasi 2 = „▶️ Keyra" (LIFANDI).</b> Keyrsla endurnefnir, <b>FÆRIR</b> skjöl og skrifar tenginguna í gagnagrunn. Öryggi: <b>aldrei eytt</b> (tvítök eru FÆRÐ í ruslmöppu), <b>færsla afturkræf</b> (bara flutt milli mappa), <b>tengi-hamur ræður</b> hvort árekstur skrifast. Keyrt <b>eina röð í einu</b> (þú velur með hökum). Sameinar með tímanum: <b>Skjalalestur</b> · <b>Drive-flokkun</b> · <b>Drive tvítekningar</b> · <b>Endurnefna skýrslur</b> · <b>Skjalavörsla</b> — þau haldast öll virk á meðan.
          </div>
          <div>
            <label style="${labelStyle}">Uppspretta (Drive-mappa til að forskoða)</label>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <input id="bk-mt-src" placeholder="folder-id / slóð" style="${inpMono};flex:1;min-width:220px;height:42px;box-sizing:border-box">
            </div>
          </div>
          <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center">
            <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--ink-2)"><input type="checkbox" id="bk-mt-recurse" checked> Lesa undirmöppur líka</label>
            <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--ink-2)">Stöðva eftir <input type="number" id="bk-mt-cap" value="100" min="1" step="10" style="${inp2};width:80px;height:36px;padding:6px 8px"> skjöl</label>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-mt-run" class="btn primary">👁 Forskoða</button>
            <button id="bk-mt-stop" class="btn" disabled>⏸ Stöðva</button>
            <span id="bk-mt-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-mt-results"></div>

          <!-- Fasi 2 — keyrslu-stillingar (birtast eftir forskoðun) -->
          <div id="bk-mt-apply" style="display:none;margin-top:6px;border-top:1px dashed var(--edge);padding-top:12px">
            <div style="${labelStyle};margin-bottom:6px">Tengi-hamur (hvernig tenging við gagnagrunn er meðhöndluð)</div>
            <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;color:var(--ink-2)">
              <label style="display:flex;align-items:center;gap:6px"><input type="radio" name="bk-mt-linkmode" value="warn" checked> 🟠 Vara við árekstra (öruggast)</label>
              <label style="display:flex;align-items:center;gap:6px"><input type="radio" name="bk-mt-linkmode" value="if_empty"> ➕ Bæta við ef tómt</label>
              <label style="display:flex;align-items:center;gap:6px"><input type="radio" name="bk-mt-linkmode" value="overwrite"> ♻️ Yfirskrifa</label>
            </div>
            <div style="${labelStyle};margin:12px 0 6px">Markmöppur (skjöl færð þangað eftir tegund — 📁 til að velja)</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <div><label style="font-size:11px;color:var(--muted)">🧾 Reikningar (master)</label><input id="bk-mt-tf-reik" value="1FHHX99LRB_9w_LqwHIY57T4l9mLMID7p" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:38px"></div>
              <div><label style="font-size:11px;color:var(--muted)">📄 Úttektarskýrslur</label><input id="bk-mt-tf-skyr" value="1VSRRw6O8U6lU8WzZxA8CkLtrAmiU07mg" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:38px"></div>
              <div><label style="font-size:11px;color:var(--muted)">📝 Samningar</label><input id="bk-mt-tf-samn" value="1hu405fCw01mYtYSn4BqIPvhtPCPuzmwM" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:38px"></div>
              <div><label style="font-size:11px;color:var(--muted)">🔔 Brunakerfisskýrslur</label><input id="bk-mt-tf-bruna" value="" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:38px"></div>
              <div><label style="font-size:11px;color:var(--muted)">🔔 Brunakerfis reikningar</label><input id="bk-mt-tf-bruna-reik" value="" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:38px"></div>
              <div><label style="font-size:11px;color:var(--muted)">🗑 Tvítök / rusl</label><input id="bk-mt-tf-dupes" value="1CnnNHm1xCukiTs806z9Ha1nZnSELM9k8" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:38px"></div>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px">
              <button id="bk-mt-apply-run" class="btn primary">▶️ Keyra valið (0)</button>
              <button id="bk-mt-apply-stop" class="btn" disabled>⏸ Stöðva</button>
              <span id="bk-mt-apply-status" style="font-size:12.5px;color:var(--muted)"></span>
            </div>
          </div>
        </div>

        <!-- 📊 Skjalatalning (telur skrár í reikningar + skýrslur, per ár) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.blue}">📊</span>
            <div style="flex:1">
              <div style="${titleStyle}">Skjalatalning — fjöldi skráa per ár</div>
              <p style="${descStyle};margin-top:4px">Telur skrárnar í <b>reikningar</b>- og <b>skýrslur</b>-möppunum á Drive og sundurliðar <b>eftir ári</b> (úr skráarheiti). Les-aðeins — færir ekkert. Smelltu á <b>↻ Uppfæra</b> til að telja núna.</p>
            </div>
            <span style="${chipStyle('var(--blue-bg)','var(--blue-deep)')}">Talning</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="${labelStyle}">Reikningar (master)</label><input id="bk-dc-reik" value="1FHHX99LRB_9w_LqwHIY57T4l9mLMID7p" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
            <div><label style="${labelStyle}">Skýrslur (úttektarskýrslur)</label><input id="bk-dc-skyr" value="1VSRRw6O8U6lU8WzZxA8CkLtrAmiU07mg" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-dc-run" class="btn primary">↻ Uppfæra talningu</button>
            <button id="bk-dc-skyr-ar" class="btn">🔎 Lesa ár á skýrslur án árs</button>
            <button id="bk-dc-skyr-stop" class="btn" disabled>⏸ Stöðva</button>
            <span id="bk-dc-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-dc-results"></div>
        </div>

        <!-- 🗃️ Kúnnagagnagrunnur (lifandi: fyrirtæki+tög · skjöl+tengistaða) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.purple}">🗃️</span>
            <div style="flex:1">
              <div style="${titleStyle}">Kúnnagagnagrunnur — fyrirtæki &amp; skjöl</div>
              <p style="${descStyle};margin-top:4px">Lifandi yfirlit beint úr gagnagrunni: hvert <b>fyrirtæki með tögum</b> (þjónusta · brunakerfi · fjölstaður …) og <b>hvert skjal með tengistöðu</b> (tengt stað? · ruglað nafn? · tvítak?). Leitaðu og síaðu — sjáðu hvað er tengt og hvað ekki.</p>
            </div>
            <span style="${chipStyle('var(--blue-bg)','var(--blue)')}">Yfirlit</span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-kg-open" class="btn primary">🗃️ Opna kúnnagagnagrunn</button>
            <span id="bk-kg-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-kg-panel"></div>
        </div>

        <!-- 🧩 Kt-samræming (loka götum í kúnna-hryggnum — kt-lausir · fjölstaðir · vidsk) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.blue}">🧩</span>
            <div style="flex:1">
              <div style="${titleStyle}">Kt-samræming — loka götum í kúnna-hryggnum</div>
              <p style="${descStyle};margin-top:4px">Klárar tenginguna við <b>customers_base</b>: fyrirtæki <b>án kt</b> (settu kt → tengist base sjálfkrafa), <b>fjölstaða-kt</b> (rekstrarfélög með marga staði — merktu/lagfærðu, <b>aldrei sameinað/eytt</b>) og <b>viðskiptavinir</b> án base-tengingar. Bara viðbætandi — engin eyðing.</p>
            </div>
            <span style="${chipStyle('var(--blue-bg)','var(--blue-deep)')}">Hryggur</span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-ks-open" class="btn primary">🧩 Opna kt-samræmingu</button>
            <span id="bk-ks-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-ks-panel"></div>
        </div>

        <!-- 🧽 Hreinsi-borð (batch-tengja skjöl við hrygginn — additive) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.green}">🧽</span>
            <div style="flex:1">
              <div style="${titleStyle}">Hreinsi-borð — tengja skjöl við hrygginn</div>
              <p style="${descStyle};margin-top:4px">Öruggar <b>batch-aðgerðir</b> á <b>customer_documents</b>: tengja skjöl við stað (kt í nótu → eitt lifandi fyrirtæki), tengja/búa til base, endurbeina skjöl af <b>eyddum</b> fyrirtækjum, laga ómöguleg ár. <b>Forskoða fyrst</b> → keyra valið. Aldrei eytt skjali; rugluð nöfn fara í Skýrslu-stöð.</p>
            </div>
            <span style="${chipStyle('var(--green-bg)','var(--green)')}">Skjöl</span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-hb-open" class="btn primary">🧽 Opna hreinsi-borð</button>
            <span id="bk-hb-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-hb-panel"></div>
        </div>

        <!-- 🔗 Dauðir skjala-linkar (endurtengja drive_file_id við master-möppurnar) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.red}">🔗</span>
            <div style="flex:1">
              <div style="${titleStyle}">Dauðir skjala-linkar — endurtengja við master-möppurnar</div>
              <p style="${descStyle};margin-top:4px">Þegar skrár voru <b>færðar</b> í master-möppurnar tvær (reikningar + úttektarskýrslur) og gömul afrit eydd sitja sum <b>customer_documents.drive_file_id</b> eftir á eydda afritinu → <b>dauður linkur</b>. Finnur réttu master-skrána (reikningur → R-númer · skýrsla → kt + ár, marga staði greint eftir heimilisfangi) og <b>endurtengir</b>. Árekstrar (skráin þegar í eigu annars skjals) eru <b>merktir tvítök</b> (is_duplicate, afturkræft — aldrei eytt). Byrjaðu á <b>👁 Greina</b>.</p>
            </div>
            <span style="${chipStyle('var(--red-bg)','var(--red-dark)')}">Linkar</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="${labelStyle}">Reikningar (master)</label><input id="bk-rl-reik" value="1FHHX99LRB_9w_LqwHIY57T4l9mLMID7p" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
            <div><label style="${labelStyle}">Skýrslur (úttektarskýrslur)</label><input id="bk-rl-skyr" value="1VSRRw6O8U6lU8WzZxA8CkLtrAmiU07mg" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-rl-dry" class="btn">👁 Greina (dry)</button>
            <button id="bk-rl-run" class="btn primary">🔗 Laga dauða linka + merkja tvítök</button>
            <span id="bk-rl-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;padding:9px 11px;background:var(--tbl-header);border:1px dashed var(--edge);border-radius:10px">
            <b style="font-size:12.5px;color:var(--ink)">🌐 Drive-víð leit — hluti í einu:</b>
            <select id="bk-rlw-type" style="font:inherit;font-size:12px;padding:4px 7px;border:1px solid var(--edge);border-radius:7px">
              <option value="uttektarskyrsla">📄 skýrslur</option>
              <option value="reikningur">🧾 reikningar</option>
              <option value="samningur">📝 samningar</option>
            </select>
            <select id="bk-rlw-n" style="font:inherit;font-size:12px;padding:4px 7px;border:1px solid var(--edge);border-radius:7px">
              <option value="6">6 í einu</option>
              <option value="12" selected>12 í einu</option>
              <option value="24">24 í einu</option>
            </select>
            <button id="bk-rlw-dry" class="btn" style="font-size:12px">👁 Skoða næsta hluta</button>
            <button id="bk-rlw-run" class="btn" style="font-size:12px">⚡ Keyra + laga næsta hluta</button>
            <button id="bk-rlw-reset" class="btn" style="font-size:12px" title="Byrja frá byrjun">↺</button>
            <span id="bk-rlw-status" style="font-size:12px;color:var(--muted)"></span>
          </div>
          <div id="bk-rl-results"></div>
        </div>

        <!-- 🗂️ Skjalavörsla (raða í árs-undirmöppur + sameina gamlar möppur) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.indigo}">🗂️</span>
            <div style="flex:1">
              <div style="${titleStyle}">Skjalavörsla — raða í árs-möppur</div>
              <p style="${descStyle};margin-top:4px">Raðar hverri skrá í <b>&lt;ár&gt;/</b> undirmöppu (2024/, 2025/… · óþekkt/) eftir ári í skráarheiti — <b>engin OCR, engin endurnefning</b>. Gefðu <b>Uppspretta</b> (gömul mappa) til að <b>sameina</b> hana inn í áfangastað. Tvítök (sama nafn) fara í rusl. Byrjaðu á <b>👁 Forskoða</b>.</p>
            </div>
            <span style="${chipStyle('var(--blue-bg)','var(--blue-deep)')}">Röðun</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin:2px 0">
            <button id="bk-sv-preset-reik" class="btn" style="font-size:12px">🧾 Reikningar (+ gamla master)</button>
            <button id="bk-sv-preset-skyr" class="btn" style="font-size:12px">📄 Skýrslur (+ „Allt")</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="${labelStyle}">Áfangastaður (canonical mappa)</label><input id="bk-sv-dest" value="1FHHX99LRB_9w_LqwHIY57T4l9mLMID7p" placeholder="folder-id / slóð" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
            <div><label style="${labelStyle}">Uppspretta (gömul mappa — valfrjálst)</label><input id="bk-sv-src" value="1TDusB2NLhr-OMLnojSk3iw0oiuiuFMLM" placeholder="folder-id / slóð (tómt = bara raða áfangastað)" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr auto;gap:10px;align-items:end">
            <div><label style="${labelStyle}">Aðeins þessi ár (t.d. 2023 eða 2023,2024 · tómt = öll)</label><input id="bk-sv-years" value="" placeholder="tómt = öll ár · annars 2022 / 2023 / óþekkt …" style="${inpMono};width:100%;box-sizing:border-box;height:40px"></div>
            <button id="bk-sv-count" class="btn" style="font-size:12px;height:40px">📊 Telja per ár</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin:2px 0"><span style="${labelStyle};align-self:center">Flýti-ár:</span><button class="btn bk-sv-yr" data-yr="2023" style="font-size:11px">2023</button><button class="btn bk-sv-yr" data-yr="2024" style="font-size:11px">2024</button><button class="btn bk-sv-yr" data-yr="óþekkt" style="font-size:11px">óþekkt</button><button class="btn bk-sv-yr" data-yr="" style="font-size:11px">öll</button><span style="${labelStyle};align-self:center">· smelltu á „📊 Telja per ár" til að sjá 2022 og eldri.</span></div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-sv-dry" class="btn">👁 Forskoða (dry)</button>
            <button id="bk-sv-run" class="btn primary">▶️ Raða &amp; sameina</button>
            <button id="bk-sv-stop" class="btn" disabled>⏸ Stöðva</button>
            <span id="bk-sv-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-sv-results"></div>
        </div>

        <!-- ✂️ Skipta PDF í stakar síður (Drive → Drive, eða úr tölvu → ZIP) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.teal}">✂️</span>
            <div style="flex:1">
              <div style="${titleStyle}">Skipta PDF í stakar síður</div>
              <p style="${descStyle};margin-top:4px">Stór PDF (t.d. 70 síður) → <b>ein PDF á hverja síðu</b>. Úr <b>Google Drive</b> → skrifast til baka í nýja <b>„&lt;nafn&gt; - stakar"</b> undirmöppu við hlið skrárinnar. <b>Líka hægt að líma heila MÖPPU</b> → splittar allar PDF-skrárnar í henni, eina í einu. (Eða veldu skrá úr tölvu og fáðu ZIP.)</p>
            </div>
            <span style="${chipStyle('var(--blue-bg)','var(--blue-deep)')}">Drive</span>
          </div>
          <div>
            <label style="${labelStyle}">Google Drive — PDF eða MAPPA (ID eða hlekkur)</label>
            <input id="bk-ps-drive-file" placeholder="Skrá 1AbC…/file/d/…  —  eða mappa …/folders/…" style="${inpMono};width:100%;box-sizing:border-box;height:40px">
          </div>
          <div>
            <label style="${labelStyle}">Áfangamappa (valfrjálst — tómt = við hlið upprunaskrár)</label>
            <input id="bk-ps-drive-dest" placeholder="folder-id / hlekkur (tómt = sama mappa og skráin)" style="${inpMono};width:100%;box-sizing:border-box;height:40px">
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--ink-2);cursor:pointer;user-select:none">
            <input id="bk-ps-drive-inplace" type="checkbox" style="width:16px;height:16px">
            Skrifa síðurnar í <b>sömu möppu</b> (engar „- stakar" undirmöppur)
          </label>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button id="bk-ps-drive-run" class="btn primary">☁️ Skipta í Drive</button>
            <span id="bk-ps-drive-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-ps-drive-out" style="font-size:12.5px;color:var(--ink-2)"></div>

          <div style="border-top:1px dashed var(--line);margin-top:4px;padding-top:14px">
            <label style="${labelStyle}">Eða: úr tölvu → ZIP (í vafra, engin Drive)</label>
            <div style="${dropZone}">
              <input id="bk-ps-file" type="file" accept="application/pdf,.pdf" style="width:100%;font:inherit;font-size:13px">
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px">
              <button id="bk-ps-run" class="btn" disabled>✂️ Skipta í ZIP</button>
              <span id="bk-ps-status" style="font-size:12.5px;color:var(--muted)"></span>
            </div>
            <div id="bk-ps-out" style="font-size:12.5px;color:var(--ink-2)"></div>
          </div>
        </div>

        <!-- 📝 Samningalesari -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.green}">📝</span>
            <div style="flex:1">
              <div style="${titleStyle}">Samningalesari — þjónustusamningar</div>
              <p style="${descStyle};margin-top:4px">Les <b>þjónustusamninga</b> (PDF) og dregur út <b>Fyrirtæki · Heimilisfang · Kt · Dagsetning</b>. „📊 Skrifa í Google Sheet" býr til yfirlit í sömu möppu. „▶️ Skrá í gagnagrunn" tengir í <code>customer_documents</code> (doc_type = samningur).</p>
            </div>
            <span style="${chipStyle('var(--green-bg)','var(--green)')}">Google Sheet</span>
          </div>
          <div>
            <label style="${labelStyle}">Samninga-mappa</label>
            <input id="bk-sm-folder" value="1hu405fCw01mYtYSn4BqIPvhtPCPuzmwM" style="${inpMono};width:100%;box-sizing:border-box;height:42px">
            <div style="${hint}">Sjálfgefið = „Þjónustusamningar" (2026-08-05: „Master"-mappan er tóm, þessi er kanónísk). Yfirlits-Sheet heitir „Þjónustusamningar – gagnayfirlit".</div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-sm-read" class="btn primary">🔍 Lesa samninga</button>
            <button id="bk-sm-sheet" class="btn" disabled>📊 Skrifa í Google Sheet</button>
            <button id="bk-sm-db" class="btn">▶️ Skrá í gagnagrunn</button>
            <span id="bk-sm-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-sm-results"></div>
        </div>

        <!-- 🧾 Endurnefna reikninga djúpskönnun + tvítök -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.black}">🧾</span>
            <div style="flex:1">
              <div style="${titleStyle}">Endurnefna reikninga (djúpskönnun)</div>
              <p style="${descStyle};margin-top:4px">Les <b>innihald</b> hvers reiknings-PDF og leggur til <b>Fyrirtæki - kt - R&nbsp;nr - dags - upphæð kr</b>. „🔍 Forskoða" sýnir gömul → ný nöfn (breytir engu). „✏️ Endurnefna" beitir þeim í Drive.</p>
            </div>
            <span style="${chipStyle('var(--ink)','var(--tbl-header)')}">Öruggt</span>
          </div>
          <div>
            <label style="${labelStyle}">Reikninga-mappa</label>
            <input id="bk-rn-folder" value="" placeholder="Veldu möppu, t.d. Stolpi 2023 (ekki master)" style="${inpMono};width:100%;box-sizing:border-box;height:42px">
            <div style="${hint}">Djúpskönnun les hvert PDF (hægara). Tvítök merkt „TVÍTAK?" svo þú getir eytt aukaeintökum.</div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button id="bk-rn-scan" class="btn primary">🔍 Forskoða nöfn</button>
            <button id="bk-rn-stop" class="btn" style="display:none">⏹ Stöðva</button>
            <button id="bk-rn-apply" class="btn" disabled>✏️ Endurnefna (í Drive)</button>
            <span id="bk-rn-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:13px;color:var(--ink-2)">
            <label style="display:flex;gap:7px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="bk-rn-live" checked style="width:18px;height:18px"> ⚡ Endurnefna á 100 skjala fresti og halda áfram</label>
            <label style="display:flex;gap:7px;align-items:center;min-height:44px;cursor:pointer"><input type="checkbox" id="bk-rn-sort" checked style="width:18px;height:18px"> 📂 Flokka í möppur: &lt;ár&gt;/Búðarsala · &lt;ár&gt;/Úttektir/Slökkvitæki · &lt;ár&gt;/Úttektir/Brunakerfi</label>
          </div>
          <div style="${hint}">Framvindan vistast á þjóninum: hrynji eitthvað heldur „Forskoða" áfram þar sem hætt var. Flokkun: úttekt ber vörulið „Akstur" eða „Skýrslugerð" (brunakerfi ef vörunr. 3xx / „brunakerfi"), annað er búðarsala. Undirmöppurnar verða til inni í völdu möppunni — ekki í master-möppunni. Gamla nafnið og gamla mappan geymast, engu er eytt.</div>
          <div id="bk-rn-results"></div>
          <div style="border-top:1px dashed var(--line);padding-top:14px">
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
              <button id="bk-dup-scan" class="btn">🗑 Finna tvítök</button>
              <button id="bk-dup-trash" class="btn" disabled>Eyða aukaeintökum</button>
              <span id="bk-dup-status" style="font-size:12.5px;color:var(--muted)"></span>
            </div>
            <div id="bk-dup-results"></div>
          </div>
        </div>

        <!-- 📋 Endurnefna úttektarskýrslur djúpskönnun + tvítök + audit -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.red}">📋</span>
            <div style="flex:1">
              <div style="${titleStyle}">Endurnefna úttektarskýrslur (djúpskönnun)</div>
              <p style="${descStyle};margin-top:4px">Les <b>innihald</b> hverrar úttektarskýrslu-PDF og leggur til <b>Fyrirtæki - Heimilisfang - Kennitala - Ár - Mánuður</b>. Yfirskrifar óskýr/ósamræmd nöfn svo allt er undir einu nafnakerfi.</p>
            </div>
            <span style="${chipStyle('var(--red-bg)','var(--red-dark)')}">Skjalaheiti</span>
          </div>
          <div>
            <label style="${labelStyle}">Úttektarskýrslu-mappa</label>
            <input id="bk-ur-folder" value="1VSRRw6O8U6lU8WzZxA8CkLtrAmiU07mg" style="${inpMono};width:100%;box-sizing:border-box;height:42px">
            <div style="${hint}">Fyrirtækjanafnið kemur úr kennitölu skýrslunnar þegar hún finnst í grunninum.</div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button id="bk-ur-scan" class="btn primary" title="Endurnefnir hverja skrá STRAX í Drive um leið og hún er lesin — má stoppa hvenær sem er, ekkert tapast, heldur áfram þar sem frá var horfið">▶️ Endurnefna jafnóðum (í Drive)</button>
            <button id="bk-ur-preview" class="btn" title="Les og sýnir gömul → ný nöfn án þess að breyta NOKKRU í Drive">🔍 Forskoða (breytir engu)</button>
            <button id="bk-ur-apply" class="btn" disabled>✏️ Endurnefna forskoðað</button>
            <button id="bk-ur-db" class="btn" title="Skrár þessa möppu í gagnagrunn gegnum Skjalalestur">▶️ Skrá í gagnagrunn</button>
            <span id="bk-ur-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-ur-results"></div>
          <div style="border-top:1px dashed var(--line);padding-top:14px">
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
              <button id="bk-udup-scan" class="btn">🗑 Finna tvítök</button>
              <button id="bk-udup-trash" class="btn" disabled>Eyða aukaeintökum</button>
              <span id="bk-udup-status" style="font-size:12.5px;color:var(--muted)"></span>
            </div>
            <div id="bk-udup-results"></div>
          </div>
          <div style="border-top:1px dashed var(--line);padding-top:14px">
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
              <button id="bk-ur-audit" class="btn">🔗 Athuga tengingar (eftir kt)</button>
              <button id="bk-ur-relink" class="btn" disabled>Laga rangar + tengja óskráðar</button>
              <span id="bk-ur-audit-status" style="font-size:12.5px;color:var(--muted)"></span>
            </div>
            <div style="${hint}">Ber kt í skráarnafninu saman við fyrirtækið í gagnagrunni — lagar öll í einum smelli. Endurnefndu fyrst svo kt sé komin í nöfnin.</div>
            <div id="bk-ur-audit-results"></div>
          </div>
        </div>

      </div>

      <!-- ══════════════════════════════════════════════════════════════════
           SECTION · Gagna-uppfærslur úr Drive
           ══════════════════════════════════════════════════════════════════ -->
      ${sectionHeader('🔄', 'Gagna-uppfærslur úr Drive', 'Finnur nýjustu útflutningsskrána í Drive og les beint inn — sama vinnsla og luna-bridge')}

      <div style="${toolGrid}">

        <!-- 🔄 Tímavera + Payday ingest -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.blue}">🔄</span>
            <div style="flex:1">
              <div style="${titleStyle}">Tímavera + Payday úr Drive</div>
              <p style="${descStyle};margin-top:4px">Finnur <b>nýjustu</b> útflutningsskrána í Drive og les hana beint inn í gagnagrunninn — sama vinnsla og luna-bridge á tölvunni, bara í skýinu. Endurkeyrsla er örugg (upsert).</p>
            </div>
            <span style="${chipStyle('var(--blue-bg)','var(--edge-deep)')}">Sjálfvirkt</span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button id="bk-tv-run" class="btn primary">⏱ Tímavera xlsx → timavera_entries</button>
            <span title="Úrelt leið: Tímavera sækist núna beint úr API á 2 tíma fresti (kortið „Tímavera API“ hér að neðan, Mæting „Samstilla“). Drive-xlsx leiðin les aðeins síðustu útflutningsskrá." style="${chipStyle('var(--warn-bg)','var(--red-dark)')}">Úrelt</span>
            <span id="bk-tv-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button id="bk-pd-run" class="btn primary">💳 Payday xlsx → invoices</button>
            <span title="Úrelt leið: Payday sækist núna beint úr API kl. 07:00 og 15:00 (Kröfu yfirlit „Samstilla Payday“). Drive-xlsx leiðin les aðeins síðustu útflutningsskrá." style="${chipStyle('var(--warn-bg)','var(--red-dark)')}">Úrelt</span>
            <span id="bk-pd-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button id="bk-lb-dry" class="btn">👁 Prufa (ekkert vistað)</button>
            <button id="bk-lb-run" class="btn primary">🏦 Landsbanki — sækja hreyfingar úr Drive</button>
            <span id="bk-lb-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div style="${hint}">Leitað eftir skráarnafni: „vinnufærslur" / „payday" / „landsbanki" · „hreyfingar" · „account" — nýjasta útgáfan vinnur. <b>Prófaðu fyrst</b> (👁) og staðfestu dálka-mátun áður en þú keyrir — Landsbanka-útflutningur hefur óstaðfesta hausa. Færir í <code>bank_transactions</code> (lykill dags+tnr+upphæð). Payday-innlestur snertir ekki worksite_match (handvirkt viðhaldið).</div>
        </div>

        <!-- 🕒 Tímavera API (beintenging, engin Drive-skrá) -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.blue}">🕒</span>
            <div style="flex:1">
              <div style="${titleStyle}">Tímavera API — beintenging</div>
              <p style="${descStyle};margin-top:4px">Sækir vinnufærslur <b>beint frá Tímaveru</b> (les-aðgangur, <code>tv_live_…</code> lykill) inn í <code>timavera_entries</code> — engin xlsx-skrá, engin bridge-tölva. Sama dedup-lykill og hinar leiðirnar (engin tvítök).</p>
            </div>
            <span id="bk-tvapi-keychip" style="${chipStyle('var(--warn-bg)','var(--red-dark)')}">Vantar lykil</span>
          </div>
          <div>
            <label style="${labelStyle}">API-lykill (tv_live_…) — úr 1Password-hlekknum í póstinum frá Tímaveru</label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <input id="bk-tvapi-key" type="password" placeholder="tv_live_…" autocomplete="off" style="${inpMono};flex:1;min-width:220px;height:42px;box-sizing:border-box">
              <button id="bk-tvapi-save" class="btn">💾 Vista lykil</button>
            </div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button id="bk-tvapi-probe" class="btn">🔌 Prófa tengingu</button>
            <input id="bk-tvapi-days" value="14" title="Dagar aftur í tímann" style="${inpMono};width:64px;height:38px;box-sizing:border-box">
            <button id="bk-tvapi-dry" class="btn">👁 Prufa (ekkert vistað)</button>
            <button id="bk-tvapi-run" class="btn primary">⬇️ Sækja færslur</button>
            <span id="bk-tvapi-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div style="${hint}">Lykillinn geymist server-megin (<code>app_kv</code>) — aldrei í vafranum. Opnar færslur (enn í gangi) eru sóttar í næstu keyrslu þegar þeim er lokað. Keyrslur skrást í ⚙️ Sjálfvirkni (<code>timavera-pull</code>).</div>
        </div>

      </div>

      <!-- ══════════════════════════════════════════════════════════════════
           SECTION · Tölvupóstur
           ══════════════════════════════════════════════════════════════════ -->
      ${sectionHeader('📥', 'Tölvupóstur', 'Sækja póst úr Gmail-skýi og fylla netföng úr <code>.eml</code>-skjölum')}

      <div style="${toolGrid}">

        <!-- ☁️ Gmail úr skýi -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.teal}">☁️</span>
            <div style="flex:1">
              <div style="${titleStyle}">Gmail úr skýi</div>
              <p style="${descStyle};margin-top:4px">Sækir póst <b>beint frá Google</b> (Gmail API) inn í <code>email_digest</code> — sama tafla og Inbox/Spurningar nota. Þannig þarf <b>ekki</b> að treysta á Thunderbird/luna-bridge. Forgangs-pósthólf: <b>eldklar@eldklar.is</b>.</p>
            </div>
            <span style="${chipStyle('var(--blue-bg)','var(--blue-deep)')}">Skýi</span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <span id="bk-gm-conn" style="font-size:12.5px;color:var(--muted)">Athuga tengingu…</span>
            <button id="bk-gm-connect" class="btn">✦ Tengja pósthólf (Google)</button>
          </div>
          <div>
            <label style="${labelStyle}">Pósthólf · Dagar aftur · Prufa</label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <input id="bk-gm-account" placeholder="eldklar@eldklar.is" style="${inpMono};flex:1;min-width:200px;height:42px;box-sizing:border-box">
              <input id="bk-gm-days" value="10" style="${inpMono};width:70px;height:42px;box-sizing:border-box">
              <label style="font-size:12px;color:var(--ink-2);display:inline-flex;align-items:center;gap:5px">
                <input id="bk-gm-dry" type="checkbox" checked> Prufa
              </label>
              <label style="font-size:12px;color:var(--ink-2);display:inline-flex;align-items:center;gap:5px" title="Sækja SENT-möppuna (sendan póst) í stað innhólfsins">
                <input id="bk-gm-sent" type="checkbox"> Sent-mappa
              </label>
            </div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-gm-run" class="btn primary">⬇️ Sækja núna</button>
            <span id="bk-gm-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div style="${hint}">Sækir „in:inbox newer_than:&lt;dagar&gt;d" og upsertar á <code>message_id</code> (engin tvítök). Síðar: Microsoft&nbsp;Graph fyrir @brunaholf.is.</div>
          <div id="bk-gm-results"></div>
        </div>

        <!-- 📧 Netföng úr sendum reikningum -->
        <div style="${card}">
          <div style="display:flex;align-items:center;gap:14px">
            <span style="${iconSq};${ICON.blue}">📧</span>
            <div style="flex:1">
              <div style="${titleStyle}">Netföng úr sendum reikningum</div>
              <p style="${descStyle};margin-top:4px">Les <code>.eml</code>-skjöl frá <b>bokhald@eldklar.is</b>, tekur <b>To:</b> og fyllir <code>fyrirtaeki.netfang</code> — aðeins þar sem það er tómt. Sleppir generic/eigin netföngum. Afturkræft í <code>netfang_backfill_log</code>.</p>
            </div>
            <span style="${chipStyle('var(--blue-bg)','var(--edge-deep)')}">Sjálfvirkt</span>
          </div>
          <div>
            <label style="${labelStyle}">Möppur með .eml (kommu-aðskildar)</label>
            <input id="bk-eml-folders" value="1OMPOK9GvHSOV0CIAbYwvUew-TBcH6pmM,1paypTnF5gE2pnGvVuGGOGOV1qrUrGtpH" style="${inpMono};width:100%;box-sizing:border-box;height:42px">
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:auto">
            <button id="bk-eml-dry" class="btn">🔍 Prufa</button>
            <button id="bk-eml-run" class="btn primary">▶️ Keyra og fylla netföng</button>
            <span id="bk-eml-status" style="font-size:12.5px;color:var(--muted)"></span>
          </div>
          <div id="bk-eml-results"></div>
        </div>

      </div>

    </div>`;

  // ── Skýrslu-stöð (report → site matching board) ──────────────────────────
  wireStation();

  // ── Mínir Sheet-tenglar (vistaðir tenglar, samstilltir á öll tæki) ────────
  const $links = document.getElementById('bk-links');
  const $linksStatus = document.getElementById('bk-links-status');
  // Read the current rows straight from the DOM so unsaved typing is never lost
  // when we re-render (e.g. on add/remove of another row).
  function collectLinkRows(){
    const rows = [];
    $links.querySelectorAll('[data-bl-url]').forEach(urlEl=>{
      const i = +urlEl.dataset.blUrl;
      const labEl = $links.querySelector(`[data-bl-label="${i}"]`);
      rows[i] = { label: (labEl ? labEl.value : '').trim(), url: (urlEl.value || '').trim() };
    });
    return rows.filter(Boolean);
  }
  function renderBakendiLinks(){
    if(!Array.isArray(state.bakendiLinks)) state.bakendiLinks = BAKENDI_LINK_SEED.map(x=>({...x}));
    $links.innerHTML = state.bakendiLinks.map((l,i)=>{
      const u = (l.url||'').trim();
      const openable = /^https?:\/\//i.test(u);
      return `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
        <input data-bl-label="${i}" value="${escapeAttr(l.label||'')}" placeholder="Heiti" style="${inp};width:180px">
        <input data-bl-url="${i}" value="${escapeAttr(u)}" placeholder="Límdu Google Sheets tengil hér…" style="${inp};flex:1;min-width:220px">
        <button class="btn" data-bl-save="${i}">Vista</button>
        ${openable
          ? `<a class="btn primary" href="${escapeAttr(u)}" target="_blank" rel="noopener" style="text-decoration:none">Opna ↗</a>`
          : `<button class="btn" disabled title="Vantar tengil">Opna ↗</button>`}
        <button class="btn" data-bl-del="${i}" title="Eyða reit" style="color:var(--red)">✕</button>
      </div>`;
    }).join('') + `<button class="btn" id="bl-add" style="margin-top:2px">+ Bæta við reit</button>`;
    const flash = (msg)=>{ $linksStatus.textContent = msg; setTimeout(()=>{ $linksStatus.textContent = ''; }, 2000); };
    $links.querySelectorAll('[data-bl-save]').forEach(btn=>{ btn.onclick = ()=>{
      state.bakendiLinks = collectLinkRows(); save(); renderBakendiLinks();
      flash('✓ Vistað — birtist á öllum tækjunum þínum');
    }; });
    $links.querySelectorAll('[data-bl-del]').forEach(btn=>{ btn.onclick = ()=>{
      const i = +btn.dataset.blDel; const rows = collectLinkRows(); rows.splice(i, 1);
      state.bakendiLinks = rows; save(); renderBakendiLinks(); flash('✓ Reit eytt');
    }; });
    const add = document.getElementById('bl-add');
    if(add) add.onclick = ()=>{ state.bakendiLinks = collectLinkRows().concat([{label:'', url:''}]); save(); renderBakendiLinks(); };
  }
  renderBakendiLinks();

  // ── 📂 Drive-möppuval (verkefnalisti-beiðni 2026-07-05) ──────────────────
  (function(){
    const $pf = document.getElementById('bk-pickfolder');
    const $pfOut = document.getElementById('bk-pickfolder-out');
    if(!$pf || !$pfOut) return;
    const showPicked = (p) => {
      if(!p || !p.id){ $pfOut.innerHTML=''; return; }
      $pfOut.innerHTML = '📁 <b>'+escapeHtml(p.name||'—')+'</b>'+
        '<code style="font-size:11px;background:var(--bg-2);padding:2px 6px;border-radius:6px">'+escapeHtml(p.id)+'</code>'+
        '<button type="button" class="btn" id="bk-pf-copy" style="padding:3px 10px;font-size:11.5px">📋 Afrita ID</button>'+
        '<a href="https://drive.google.com/drive/folders/'+encodeURIComponent(p.id)+'" target="_blank" rel="noopener" style="font-size:11.5px">🔗 Opna í Drive</a>';
      const cb=document.getElementById('bk-pf-copy');
      if(cb) cb.onclick=async()=>{ try{ await navigator.clipboard.writeText(p.id); cb.textContent='✓ Afritað'; setTimeout(()=>{ cb.textContent='📋 Afrita ID'; },1800); }catch(_){ prompt('Mappa ID:', p.id); } };
    };
    try{ showPicked(vidmotArfur('bk_last_folder', 'bk_last_folder', g => JSON.parse(g)) || null); }catch(_){}
    $pf.onclick = () => openDriveFolderPicker(p => {
      try{ vidmotSetja('bk_last_folder', p ? { id: p.id, name: p.name } : null); }catch(_){}
      showPicked(p);
    });
  })();

  // ── 📁 „Velja"-hnappar við hvern möppu-ID reit (verkefnalisti 5606a0f5) ──────
  // Additivt: setur lítinn 📁-hnapp aftan við hvern Drive-möppu-reit sem opnar
  // öflugu möppuvals-gluggann (openDrivePicker) og skrifar valið ID í reitinn.
  // Copy-paste á ID heldur áfram að virka — hnappurinn er bara annar valkostur.
  (function(){
    // Reitir sem taka EITT folder-id (bk-eml-folders er kommu-listi → sleppt).
    const FOLDER_INPUTS = [
      { id:'bk-folder',        title:'📂 Velja Skjalalestur-möppu' },
      { id:'bk-rk-folder',     title:'📂 Velja Reikningalesari-möppu' },
      { id:'bk-dd-folder',     title:'📂 Velja möppu til að finna tvítök' },
      { id:'bk-dd-trash',      title:'📂 Velja rusl-möppu' },
      { id:'bk-ds-src',        title:'📂 Velja uppsprettu-möppu' },
      { id:'bk-mt-src',        title:'📂 Velja möppu til að forskoða (multitool)' },
      { id:'bk-mt-tf-reik',    title:'📂 Velja Reikningar-markmöppu (multitool)' },
      { id:'bk-mt-tf-skyr',    title:'📂 Velja Skýrslur-markmöppu (multitool)' },
      { id:'bk-mt-tf-samn',    title:'📂 Velja Samningar-markmöppu (multitool)' },
      { id:'bk-mt-tf-bruna',   title:'📂 Velja Brunakerfisskýrslur-markmöppu (multitool)' },
      { id:'bk-mt-tf-bruna-reik', title:'📂 Velja Brunakerfis reikningar-markmöppu (multitool)' },
      { id:'bk-mt-tf-dupes',   title:'📂 Velja Tvítök/rusl-markmöppu (multitool)' },
      { id:'bk-ds-master',     title:'📂 Velja Master-möppu (reikningar)' },
      { id:'bk-ds-reports',    title:'📂 Velja Skýrslur-möppu' },
      { id:'bk-ds-dupes',      title:'📂 Velja rusl-möppu (tvítök)' },
      { id:'bk-ds-other',      title:'📂 Velja Óflokkað-möppu' },
      { id:'bk-sv-dest',       title:'📂 Velja áfangastaðar-möppu' },
      { id:'bk-sv-src',        title:'📂 Velja uppsprettu-möppu' },
      { id:'bk-ps-drive-dest', title:'📂 Velja áfangastaðar-möppu' },
      { id:'bk-sm-folder',     title:'📂 Velja Samningalesari-möppu' },
      { id:'bk-rn-folder',     title:'📂 Velja Endurnefna-möppu (reikningar)' },
      { id:'bk-ur-folder',     title:'📂 Velja Endurnefna-möppu (skýrslur)' },
    ];
    FOLDER_INPUTS.forEach(function(cfg){
      const el = document.getElementById(cfg.id);
      if(!el || el._pickWired) return;
      el._pickWired = true;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.textContent = '📁 Velja';
      btn.title = 'Fletta í Drive og velja möppu — skrifar ID í reitinn';
      btn.style.cssText = 'padding:0 12px;min-height:42px;font-size:12.5px;white-space:nowrap;flex-shrink:0';
      btn.onclick = function(){
        const cur = (el.value||'').trim();
        // Bara hreint folder-id (ekki slóð) dugar sem startId; annars byrja í rót.
        const startId = /^[A-Za-z0-9_-]{10,}$/.test(cur) ? cur : undefined;
        openDrivePicker(function(p){
          if(!p || !p.id) return;
          el.value = p.id;
          try{ el.dispatchEvent(new Event('input',{bubbles:true})); }catch(_){}
          try{ el.dispatchEvent(new Event('change',{bubbles:true})); }catch(_){}
        }, { title: cfg.title, startId: startId });
      };
      el.insertAdjacentElement('afterend', btn);
    });
  })();

  // Friendly error: when a Google call fails because the connection expired,
  // show a one-click reconnect instead of a raw "Refresh 400".
  if(!$view._bkReauthWired){ $view._bkReauthWired = true;
    $view.addEventListener('click', function(e){ if(e.target.closest && e.target.closest('._bk-reauth')) startGoogleReauth(); }); }
  function bkErr(e){
    var msg = (e && e.message) || String(e);
    if(typeof isReauthError==='function' && isReauthError(0, msg))
      return '<div style="color:var(--warn);background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:9px;padding:9px 12px;font-size:13px">⚠ Google-tengingin er útrunnin eða afturkölluð — tengdu aftur og reyndu svo aftur. <button class="btn _bk-reauth" style="margin-left:6px">🔑 Tengja Google aftur</button></div>';
    return '<div class="empty" style="color:var(--red)">Villa: ' + escapeHtml(msg) + '</div>';
  }

  const $folder = document.getElementById('bk-folder');
  const $save = document.getElementById('bk-save-folder');
  const $dry = document.getElementById('bk-dry');
  const $run = document.getElementById('bk-run');
  const $status = document.getElementById('bk-status');
  const $results = document.getElementById('bk-results');

  $save.onclick = () => {
    vidmotSetja(FOLDER_KEY, ($folder.value || '').trim());
    const old = $save.textContent; $save.textContent = '✓ Vistað';
    setTimeout(() => { $save.textContent = old; }, 1400);
  };
  $dry.onclick = () => runBakendi(true);
  $run.onclick = () => runBakendi(false);

  // ── Gmail úr skýi (sækir póst beint frá Google → email_digest) ────────────
  const $gmConn = document.getElementById('bk-gm-conn');
  const $gmConnect = document.getElementById('bk-gm-connect');
  const $gmAccount = document.getElementById('bk-gm-account');
  const $gmDays = document.getElementById('bk-gm-days');
  const $gmDry = document.getElementById('bk-gm-dry');
  const $gmRun = document.getElementById('bk-gm-run');
  const $gmStatus = document.getElementById('bk-gm-status');
  const $gmResults = document.getElementById('bk-gm-results');
  const GM_PRIORITY = 'eldklar@eldklar.is';

  // Show which Google account is connected; default the account box to it (or to
  // the priority mailbox if nothing is connected yet).
  async function gmCheckConn(){
    try {
      const r = await fetch('/api/google-auth?status=1');
      const d = await r.json();
      if (d.connected) {
        $gmConn.innerHTML = '✓ Tengt: <b>' + escapeHtml(d.user_email || 'óþekkt') + '</b>';
        $gmConn.style.color = 'var(--green)';
        if (!$gmAccount.value.trim()) $gmAccount.value = d.user_email || GM_PRIORITY;
      } else if (d.expired) {
        $gmConn.innerHTML = '⚠ Google tenging útrunnin (' + escapeHtml(d.user_email || '') + ') — tengdu aftur';
        $gmConn.style.color = 'var(--warn)';
        if (!$gmAccount.value.trim()) $gmAccount.value = GM_PRIORITY;
      } else {
        $gmConn.innerHTML = 'Ekkert Google-pósthólf tengt — smelltu „Tengja pósthólf".';
        $gmConn.style.color = 'var(--muted)';
        if (!$gmAccount.value.trim()) $gmAccount.value = GM_PRIORITY;
      }
    } catch(e) {
      $gmConn.textContent = 'Tenging: villa';
      $gmConn.style.color = 'var(--red)';
    }
  }
  gmCheckConn();
  // Fjölreikningar (2026-07-17): sýna ALLAR tengingar (aðal + auka) undir stöðulínunni.
  (async () => {
    try {
      const r = await fetch('/api/google-auth?accounts=1');
      const d = await r.json();
      if (d.accounts && d.accounts.length > 1) {
        $gmConn.insertAdjacentHTML('afterend',
          '<span style="font-size:12px;color:var(--ink-2)">· Tengd: ' +
          d.accounts.map(a => escapeHtml(a.user_email || '?') + (a.primary ? ' (aðal)' : '')).join(', ') + '</span>');
      }
    } catch (_) {}
  })();
  // Tengja SEM netfangið í reitnum (login_hint) — auka-netfang fær sína eigin
  // token-röð í callbackinu og aðal-tengingin (Drive) helst ósnert.
  $gmConnect.onclick = () => {
    const acc = ($gmAccount.value || '').trim();
    location.href = '/api/google-auth' + (acc ? ('?account=' + encodeURIComponent(acc)) : '');
  };

  $gmRun.onclick = async () => {
    const account = ($gmAccount.value || '').trim();
    const days = Math.min(Math.max(parseInt($gmDays.value, 10) || 10, 1), 90);
    const dry = !!$gmDry.checked;
    $gmRun.disabled = true;
    $gmStatus.textContent = dry ? 'Prufa…' : 'Sæki…';
    $gmResults.innerHTML = '<div class="empty">Vinnur… sæki póst frá Google.</div>';
    try {
      const qs = new URLSearchParams({ days: String(days) });
      if (account) qs.set('account', account);
      if (dry) qs.set('dry', '1');
      if (document.getElementById('bk-gm-sent').checked) qs.set('folder', 'sent');
      const r = await fetch('/api/gmail-ingest?' + qs.toString());
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
      $gmResults.innerHTML = gmResultsHtml(d);
      $gmStatus.textContent = d.dry
        ? '🔍 Prufa búin — ekkert vistað.'
        : ('✓ Búið. Vistað ' + (d.upserted || 0) + ' póstar.');
    } catch (e) {
      $gmResults.insertAdjacentHTML('beforeend', bkErr(e));
      $gmStatus.textContent = '';
    } finally {
      $gmRun.disabled = false;
    }
  };

  function gmResultsHtml(d){
    const chip = (label, val) => '<span style="display:inline-block;background:var(--bg-2);border-radius:7px;padding:3px 9px;margin:0 6px 6px 0;font-size:12px">' + escapeHtml(label) + ': <b>' + escapeHtml(String(val)) + '</b></span>';
    let h = '<div style="margin-top:12px">';
    h += chip('Pósthólf', d.account || '?');
    h += chip('Fundnir', d.listed != null ? d.listed : '?');
    h += chip(d.dry ? 'Lesnir' : 'Vistaðir', d.dry ? (d.mapped != null ? d.mapped : '?') : (d.upserted != null ? d.upserted : '?'));
    if (d.questions != null) h += chip('Spurningar', d.questions);
    if (d.errors) h += chip('Villur', d.errors);
    h += '</div>';
    if (Array.isArray(d.samples) && d.samples.length) {
      h += '<table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:12.5px"><thead><tr style="text-align:left;color:var(--muted)"><th style="padding:5px 8px">Efni</th><th style="padding:5px 8px">Frá</th><th style="padding:5px 8px">Dags</th></tr></thead><tbody>';
      for (const s of d.samples) {
        const dt = s.received_at ? new Date(s.received_at).toLocaleDateString('is-IS') : '';
        h += '<tr style="border-top:1px solid var(--bg-2)">'
          + '<td style="padding:5px 8px">' + (s.is_question ? '❓ ' : '') + escapeHtml(s.subject || '') + '</td>'
          + '<td style="padding:5px 8px;color:var(--ink-2)">' + escapeHtml(s.from || '') + '</td>'
          + '<td style="padding:5px 8px;color:var(--muted)">' + escapeHtml(dt) + '</td></tr>';
      }
      h += '</tbody></table>';
    }
    if (d.note) h += '<div style="font-size:11.5px;color:var(--muted);margin-top:7px">' + escapeHtml(d.note) + '</div>';
    return h;
  }

  // ── Netföng úr sendum reikningum (.eml) ──────────────────────────────────
  const $emlFolders = document.getElementById('bk-eml-folders');
  const $emlDry = document.getElementById('bk-eml-dry');
  const $emlRun = document.getElementById('bk-eml-run');
  const $emlStatus = document.getElementById('bk-eml-status');
  const $emlResults = document.getElementById('bk-eml-results');
  $emlDry.onclick = () => runNetfong(true);
  $emlRun.onclick = () => runNetfong(false);

  async function runNetfong(dry){
    const folders = ($emlFolders.value || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!folders.length) { $emlResults.innerHTML = '<div class="empty">Vantar möppu-id.</div>'; return; }
    $emlDry.disabled = $emlRun.disabled = true;
    $emlResults.innerHTML = '<div class="empty">Vinnur… les .eml í lotum, uppfærist jafnóðum.</div>';
    const acc = { dry, scanned: 0, filled: 0, already: 0, generic: 0, noMatch: 0, ambiguous: 0, errors: 0, rows: [] };
    try {
      for (const folder of folders) {
        let offset = 0, guard = 0;
        do {
          $emlStatus.textContent = (dry ? 'Prufa… ' : 'Fylli… ') + acc.scanned + ' skjöl, fyllt ' + acc.filled;
          const r = await fetch('/api/eml-netfong?folder=' + encodeURIComponent(folder) + '&limit=10&offset=' + offset + (dry ? '&dry=1' : ''));
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
          acc.scanned += d.scanned || 0; acc.filled += d.filled || 0; acc.already += d.already || 0;
          acc.generic += d.generic || 0; acc.noMatch += d.noMatch || 0; acc.ambiguous += d.ambiguous || 0; acc.errors += d.errors || 0;
          acc.rows = acc.rows.concat(d.rows || []);
          $emlResults.innerHTML = netfongResultsHtml(acc);
          offset = d.nextOffset;
        } while (offset != null && ++guard < 400);
      }
      $emlStatus.textContent = (dry ? '🔍 Prufa búin — ekkert vistað. ' : '✓ Búið. ') + 'Fyllt ' + acc.filled + ' netföng.';
    } catch (e) {
      $emlResults.insertAdjacentHTML('beforeend', bkErr(e));
      $emlStatus.textContent = '';
    } finally {
      $emlDry.disabled = $emlRun.disabled = false;
    }
  }

  let docRows = [];   // accumulated read docs (for the editable customer match)
  async function runBakendi(dry){
    const f = driveFolderId(($folder.value || '').trim()) || DEFAULT_FOLDER;
    if(vidmotLesa(FOLDER_KEY, null) !== f) vidmotSetja(FOLDER_KEY, f);   // smellur á Keyra — skrifað aðeins ef breytt
    $dry.disabled = $run.disabled = true;
    $results.innerHTML = '<div class="empty">Vinnur… les skjöl í lotum, þetta uppfærist jafnóðum.</div>';
    const acc = { dry, total: 0, scanned: 0, indexed: 0, dupSkip: 0, notSlokkvitaeki: 0, noKt: 0, errors: 0, unmatched: [], added: [] };
    let offset = 0, guard = 0;
    try {
      do {
        $status.textContent = (dry ? 'Prufa… ' : 'Tengi… ') + acc.scanned + (acc.total ? '/' + acc.total : '') + ' skjöl';
        const r = await fetch('/api/doc-index?folder=' + encodeURIComponent(f) + '&limit=8&offset=' + offset + (dry ? '&dry=1' : ''));
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        acc.total = d.total || acc.total;
        acc.scanned += d.scanned || 0; acc.indexed += d.indexed || 0; acc.dupSkip += d.dupSkip || 0;
        acc.notSlokkvitaeki += d.notSlokkvitaeki || 0; acc.noKt += d.noKt || 0; acc.errors += d.errors || 0;
        acc.unmatched = acc.unmatched.concat(d.unmatched || []);
        acc.added = acc.added.concat(d.added || []); docRows = acc.added;
        $results.innerHTML = bakendiResultsHtml(acc);
        offset = d.nextOffset;
      } while (offset != null && ++guard < 300);
      $status.textContent = (dry ? '🔍 Prufa búin — ekkert vistað. ' : '✓ Búið. ') + 'Skannað ' + acc.scanned + ' skjöl, tengd ' + acc.indexed + '.';
    } catch (e) {
      $results.insertAdjacentHTML('beforeend', bkErr(e));
      $status.textContent = '';
    } finally {
      $dry.disabled = $run.disabled = false;
    }
  }

  // ── Reikningalesari (sendir reikningar → 5 reitir + Google Sheet) ─────────
  const $rkFolder = document.getElementById('bk-rk-folder');
  const $rkRead = document.getElementById('bk-rk-read');
  const $rkSheet = document.getElementById('bk-rk-sheet');
  const $rkDb = document.getElementById('bk-rk-db');
  const $rkStatus = document.getElementById('bk-rk-status');
  const $rkResults = document.getElementById('bk-rk-results');
  let rkRows = [];   // accumulated parsed invoices (for the Sheet writer)

  $rkRead.onclick = () => runReikningar(true);
  $rkDb.onclick = () => runReikningar(false);
  $rkSheet.onclick = writeReikningarSheet;

  // ── 🗂️ Drive tvítekningar: finna afrit → staðfesta → færa í ruslmöppu ──────
  (function wireDriveDedup(){
    const $ddFolder = document.getElementById('bk-dd-folder');
    const $ddTrash  = document.getElementById('bk-dd-trash');
    const $ddCap    = document.getElementById('bk-dd-cap100');
    const $ddScan   = document.getElementById('bk-dd-scan');
    const $ddMove   = document.getElementById('bk-dd-move');
    const $ddStatus = document.getElementById('bk-dd-status');
    const $ddResults= document.getElementById('bk-dd-results');
    if (!$ddScan) return;
    let ddScan = null;   // last scan result

    const fmtBytes = n => { n = Number(n)||0; if (!n) return ''; const u=['B','KB','MB','GB']; let i=0; while(n>=1024&&i<u.length-1){n/=1024;i++;} return n.toFixed(n<10&&i>0?1:0)+' '+u[i]; };

    async function doScan(){
      const folder = ($ddFolder.value||'').trim();
      if (!folder) { $ddStatus.textContent = 'Sláðu inn möppu.'; return; }
      $ddScan.disabled = true; $ddMove.disabled = true; ddScan = null;
      $ddStatus.textContent = 'Skanna möppu…'; $ddResults.innerHTML = '';
      try {
        const cap = $ddCap.checked ? 100 : 0;
        const r = await fetch('/api/drive-dedup?folder=' + encodeURIComponent(folder) + '&cap=' + cap);
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        ddScan = d;
        renderScan(d);
      } catch(e){ $ddStatus.textContent = 'Villa: ' + (e.message||e); }
      finally { $ddScan.disabled = false; }
    }

    function renderScan(d){
      if (!d.groups || !d.groups.length){
        $ddStatus.textContent = 'Engin tvítök fundust (' + (d.total_files||0) + ' skrár skannaðar).';
        $ddResults.innerHTML = ''; $ddMove.disabled = true; return;
      }
      const capNote = d.capped ? (' · sýni fyrstu ' + d.dupe_count + ' af ' + d.total_dupe_count + ' tvítökum') : '';
      $ddStatus.innerHTML = '<b>' + d.group_count + '</b> nöfn með afritum · <b>' + d.dupe_count + '</b> aukaeintök til að færa (' + (d.total_files||0) + ' skrár skannaðar)' + capNote;
      let rows = '';
      d.groups.forEach(g => {
        rows += '<tr style="background:var(--tbl-header)"><td colspan="4" style="padding:8px 10px;font-weight:700;color:var(--ink);border-top:2px solid var(--line)">'
             + '📌 ' + escapeHtml(g.name) + ' <span style="font-weight:500;color:var(--muted)">— held eftir 1, færi ' + g.dupes.length + '</span></td></tr>';
        rows += '<tr style="color:var(--green)"><td style="padding:4px 10px;width:28px">✅</td>'
             + '<td style="padding:4px 10px"><a href="' + g.keeper.viewUrl + '" target="_blank" rel="noopener" style="color:var(--ink)">' + escapeHtml(g.keeper.name) + '</a></td>'
             + '<td style="padding:4px 10px;color:var(--muted);font-size:11.5px">' + (g.keeper.createdTime ? g.keeper.createdTime.slice(0,10).split('-').reverse().join('/') : '') + '</td>'
             + '<td style="padding:4px 10px;color:var(--muted);font-size:11.5px">held eftir</td></tr>';
        g.dupes.forEach(f => {
          rows += '<tr><td style="padding:4px 10px"><input type="checkbox" class="_dd-cb" value="' + f.id + '" checked></td>'
               + '<td style="padding:4px 10px"><a href="' + f.viewUrl + '" target="_blank" rel="noopener" style="color:var(--ink-2)">' + escapeHtml(f.name) + '</a></td>'
               + '<td style="padding:4px 10px;color:var(--muted-2);font-size:11.5px">' + (f.createdTime ? f.createdTime.slice(0,10).split('-').reverse().join('/') : '') + '</td>'
               + '<td style="padding:4px 10px;color:var(--warn);font-size:11.5px">' + fmtBytes(f.size) + ' → rusl</td></tr>';
        });
      });
      $ddResults.innerHTML =
        '<div style="margin:10px 0;display:flex;gap:8px;align-items:center;font-size:12px">'
        + '<button id="_dd-all" class="btn" style="font-size:11px;padding:3px 9px">Velja allt</button>'
        + '<button id="_dd-none" class="btn" style="font-size:11px;padding:3px 9px">Hreinsa val</button></div>'
        + '<div style="max-height:460px;overflow:auto;border:1px solid var(--line);border-radius:10px">'
        + '<table style="width:100%;border-collapse:collapse;font-size:12.5px">' + rows + '</table></div>';
      const upd = () => { const n = $ddResults.querySelectorAll('._dd-cb:checked').length; $ddMove.disabled = !n; $ddMove.textContent = n ? ('🗑 Færa ' + n + ' í ruslmöppu') : '🗑 Færa valin í ruslmöppu'; };
      $ddResults.querySelectorAll('._dd-cb').forEach(cb => cb.addEventListener('change', upd));
      const a = document.getElementById('_dd-all'), z = document.getElementById('_dd-none');
      if (a) a.onclick = () => { $ddResults.querySelectorAll('._dd-cb').forEach(c => c.checked = true); upd(); };
      if (z) z.onclick = () => { $ddResults.querySelectorAll('._dd-cb').forEach(c => c.checked = false); upd(); };
      upd();
    }

    async function doMove(){
      const ids = [...$ddResults.querySelectorAll('._dd-cb:checked')].map(c => c.value);
      if (!ids.length) return;
      if (!confirm('Færa ' + ids.length + ' aukaeintök í ruslmöppu? (skrárnar eyðast ekki — bara færðar)')) return;
      $ddMove.disabled = true; $ddScan.disabled = true;
      const trashFolder = ($ddTrash.value||'').trim();
      const moved = new Set(); let errCount = 0;
      // Chunk: 67 Drive moves in one call blows the function timeout (Netlify then
      // returns an HTML error page → "Unexpected token '<'"). ~12 per call stays safe.
      try {
        for (let i = 0; i < ids.length; i += 12) {
          const chunk = ids.slice(i, i + 12);
          $ddStatus.textContent = 'Færi ' + Math.min(i + 12, ids.length) + '/' + ids.length + '…';
          const r = await fetch('/api/drive-dedup', { method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({ action:'move', fileIds: chunk, trashFolder }) });
          const txt = await r.text(); let d;
          try { d = JSON.parse(txt); } catch { throw new Error('óvænt svar frá þjóni (HTTP ' + r.status + ')'); }
          if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
          (d.moved || []).forEach(x => moved.add(x));
          errCount += (d.errors && d.errors.length) ? d.errors.length : 0;
          // drop moved rows as we go
          $ddResults.querySelectorAll('._dd-cb').forEach(cb => { if (moved.has(cb.value)) { const tr = cb.closest('tr'); if (tr) tr.remove(); } });
        }
        $ddStatus.innerHTML = '✅ Færði <b>' + moved.size + '</b> í ruslmöppu' + (errCount ? (' · ' + errCount + ' villur') : '') + '. Skanna aftur til að staðfesta.';
      } catch(e){ $ddStatus.textContent = 'Villa: ' + (e.message||e) + (moved.size ? (' (' + moved.size + ' þegar færð)') : ''); }
      finally { $ddScan.disabled = false; const n = $ddResults.querySelectorAll('._dd-cb:checked').length; $ddMove.disabled = !n; }
    }

    $ddScan.onclick = doScan;
    $ddMove.onclick = doMove;
  })();

  // ── 🧹 Drive-flokkun: deep-scan → master / rusl / óflokkað, eitt í einu ─────
  (function wireDriveSort(){
    const $src = document.getElementById('bk-ds-src');
    const $master = document.getElementById('bk-ds-master');
    const $reports = document.getElementById('bk-ds-reports');
    const $dupes = document.getElementById('bk-ds-dupes');
    const $other = document.getElementById('bk-ds-other');
    const $rename = document.getElementById('bk-ds-rename');
    const $recurse = document.getElementById('bk-ds-recurse');
    const $queue = document.getElementById('bk-ds-queue');
    const $step = document.getElementById('bk-ds-step');
    const $run = document.getElementById('bk-ds-run');
    const $stop = document.getElementById('bk-ds-stop');
    const $status = document.getElementById('bk-ds-status');
    const $results = document.getElementById('bk-ds-results');
    if (!$step) return;

    // Remember the folder ids across reloads so they don't fall out. The markup
    // seeds the last-known folders as defaults; saved values (from any edit)
    // override them. Stored under one localStorage key as JSON.
    const DS_KEY = 'drive_sort_folders_v1';
    const persistEls = { src:$src, master:$master, reports:$reports, dupes:$dupes, other:$other };
    try {
      const saved = vidmotArfur(DS_KEY, DS_KEY, g => JSON.parse(g)) || {};
      for (const k in persistEls) if (saved[k] != null && saved[k] !== '') persistEls[k].value = saved[k];
      if ($queue && saved.queue != null) $queue.value = saved.queue;
    } catch(_) {}
    function saveFolders(){
      const out = {};
      for (const k in persistEls) out[k] = (persistEls[k].value || '').trim();
      if ($queue) out.queue = $queue.value || '';
      // change/blur á reit → vidmot (eins á öllum vélum); aðeins skrifað ef eitthvað breyttist
      try { if(_J(vidmotLesa(DS_KEY, null)) !== _J(out)) vidmotSetja(DS_KEY, out); } catch(_) {}
    }
    for (const k in persistEls) { persistEls[k].addEventListener('change', saveFolders); persistEls[k].addEventListener('blur', saveFolders); }
    if ($queue) { $queue.addEventListener('change', saveFolders); $queue.addEventListener('blur', saveFolders); }

    // The work-list: the primary Uppspretta folder first, then every non-empty
    // line of the Biðlisti. Deduped by the extracted folder-id (a URL and its
    // bare id collapse to one) so the same folder is never queued twice.
    function folderList(){
      const raw = [($src.value||'').trim()];
      if ($queue) ($queue.value||'').split(/[\n,]+/).forEach(s => { s = s.trim(); if (s) raw.push(s); });
      const seen = new Set(), out = [];
      for (const r of raw) {
        if (!r) continue;
        const m = r.match(/[-\w]{25,}/); const id = m ? m[0] : r;
        if (seen.has(id)) continue; seen.add(id); out.push(r);
      }
      return out;
    }
    let curFolder = 0, curTotal = 1;

    let running = false, totals = { master:0, reports:0, dupes:0, other:0, error:0 }, batches = 0;
    const ICONA = { master:'📁', reports:'📄', dupes:'🗑', other:'📦', error:'⚠️' };
    const COLA = { master:'var(--green)', reports:'var(--blue-deep)', dupes:'var(--warn)', other:'var(--blue)', error:'var(--red)' };

    function need(){
      for (const [el,label] of [[$src,'Uppspretta'],[$master,'Master'],[$dupes,'Rusl'],[$other,'Óflokkað']])
        if (!(el.value||'').trim()) { $status.textContent = 'Vantar möppu: ' + label; return false; }
      return true;
    }
    function qs(srcRaw){
      return '?src=' + encodeURIComponent((srcRaw != null ? srcRaw : $src.value).trim())
        + '&master=' + encodeURIComponent($master.value.trim())
        + '&reports=' + encodeURIComponent(($reports.value||'').trim())
        + '&dupes=' + encodeURIComponent($dupes.value.trim())
        + '&other=' + encodeURIComponent($other.value.trim())
        + '&limit=1&rename=' + ($rename.checked ? '1' : '0')
        + '&recurse=' + (($recurse && $recurse.checked) ? '1' : '0');
    }
    function logRows(results){
      let html = '';
      results.forEach(r => {
        const c = COLA[r.action] || 'var(--ink-2)';
        const detail = r.action==='master' ? (r.newName ? ('→ ' + escapeHtml(r.newName)) : escapeHtml(r.invoice_number||''))
                     : r.action==='error' ? escapeHtml(r.error||'') : ('(' + escapeHtml(r.reason||r.action) + ')');
        html += '<tr><td style="padding:3px 8px;white-space:nowrap;color:'+c+';font-weight:700">'+(ICONA[r.action]||'?')+' '+r.action+'</td>'
             + '<td style="padding:3px 8px;color:var(--ink-2)">'+escapeHtml(r.name||'')+'</td>'
             + '<td style="padding:3px 8px;color:var(--muted-2);font-size:11.5px">'+detail+'</td></tr>';
      });
      // prepend newest batch
      const tbl = $results.querySelector('tbody');
      if (tbl) tbl.insertAdjacentHTML('afterbegin', html);
      else $results.innerHTML = '<div style="max-height:420px;overflow:auto;border:1px solid var(--line);border-radius:10px;margin-top:8px"><table style="width:100%;border-collapse:collapse;font-size:12px"><tbody>'+html+'</tbody></table></div>';
    }
    function summary(done){
      const fp = curTotal > 1 ? (' · mappa '+(curFolder+1)+'/'+curTotal) : '';
      $status.innerHTML = '📁 '+totals.master+' reikn · 📄 '+totals.reports+' skýrslur · 🗑 '+totals.dupes+' tvítök · 📦 '+totals.other+' annað'
        + (totals.error?(' · ⚠️ '+totals.error+' villur'):'') + ' · '+batches+' lotur' + fp
        + (done ? ' <b style="color:var(--green)">— allt tómt, búið ✅</b>' : (running?' …':''));
    }
    async function oneBatch(srcRaw){
      const r = await fetch('/api/drive-sort' + qs(srcRaw));
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
      batches++;
      (d.results||[]).forEach(x => { totals[x.action] = (totals[x.action]||0) + 1; });
      if (d.results && d.results.length) logRows(d.results);
      return d;
    }
    async function step(){
      if (!need()) return;
      saveFolders();
      const folders = folderList(); curTotal = folders.length; curFolder = 0;
      $step.disabled = true; $run.disabled = true;
      try { const d = await oneBatch(folders[0]); summary(d.done || d.processed===0); }
      catch(e){ $status.textContent = 'Villa: ' + (e.message||e); }
      finally { $step.disabled = false; $run.disabled = false; }
    }
    async function runLoop(){
      if (!need()) return;
      saveFolders();
      const folders = folderList(); curTotal = folders.length;
      running = true; $run.disabled = true; $step.disabled = true; $stop.disabled = false;
      try {
        for (curFolder = 0; curFolder < folders.length && running; curFolder++) {
          // Drain this folder (whole tree if recurse is on) before moving to the
          // next one in the biðlisti. A folder that errors is skipped, not fatal.
          while (running) {
            let d;
            try { d = await oneBatch(folders[curFolder]); }
            catch(e){ $status.innerHTML = 'Villa í möppu '+(curFolder+1)+'/'+folders.length+': ' + escapeHtml(e.message||String(e)) + ' — held áfram…'; break; }
            summary(false);
            if (d.done || d.processed === 0) break;
          }
        }
        if (running) { curFolder = Math.max(0, folders.length - 1); summary(true); }
      } catch(e){ $status.textContent = 'Villa: ' + (e.message||e); }
      finally { running = false; $run.disabled = false; $step.disabled = false; $stop.disabled = true; }
    }
    $step.onclick = step;
    $run.onclick = runLoop;
    $stop.onclick = () => { running = false; $status.textContent += ' (stöðva…)'; };

    // 🗜️ Flatten: move files out of a folder's year subfolders up into the folder
    // itself so it's one flat master (better for connecting + reading). Loops the
    // /api/drive-flatten endpoint (25 files/call) until empty. Nothing is deleted.
    const $flatSt = document.getElementById('bk-ds-flat-status');
    async function flatten(folderVal, label){
      const folder = (folderVal || '').trim();
      if (!folder) { if ($flatSt) $flatSt.textContent = 'Vantar möppu-id'; return; }
      if (!confirm('Fletja út árs-undirmöppur í „' + label + '"?\n\nAllar skrár úr undirmöppum færast upp í möppuna sjálfa (flatt). Ekkert er eytt.')) return;
      let moved = 0, err = 0, i = 0;
      try {
        while (i < 400) {
          i++;
          const r = await fetch('/api/drive-flatten?limit=25&folder=' + encodeURIComponent(folder));
          const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
          moved += d.moved || 0; err += d.errors || 0;
          if ($flatSt) $flatSt.textContent = label + ': flutt ' + moved + (err ? (' · ' + err + ' villur') : '') + (d.done ? ' — búið ✅' : ' …');
          if (d.done) break;
        }
      } catch (e) { if ($flatSt) $flatSt.textContent = 'Villa: ' + (e.message || e); }
    }
    const $flatM = document.getElementById('bk-ds-flat-master');
    const $flatR = document.getElementById('bk-ds-flat-reports');
    if ($flatM) $flatM.onclick = () => flatten($master.value, 'Reikninga-Master');
    if ($flatR) $flatR.onclick = () => flatten($reports.value, 'Skýrslur');
  })();

  // ── 🧰 Skjala-multitool: Fasi 1 — les-eingöngu forskoðun (ekkert fært/skrifað) ─
  (function wireDriveMultitool(){
    const $src = document.getElementById('bk-mt-src');
    const $recurse = document.getElementById('bk-mt-recurse');
    const $cap = document.getElementById('bk-mt-cap');
    const $run = document.getElementById('bk-mt-run');
    const $stop = document.getElementById('bk-mt-stop');
    const $status = document.getElementById('bk-mt-status');
    const $results = document.getElementById('bk-mt-results');
    const $applyBox = document.getElementById('bk-mt-apply');
    const $applyRun = document.getElementById('bk-mt-apply-run');
    const $applyStop = document.getElementById('bk-mt-apply-stop');
    const $applyStatus = document.getElementById('bk-mt-apply-status');
    if (!$run || $run._mtWired) return; $run._mtWired = true;

    const OURS = new Set(['reikningur','uttektarskyrsla','brunakerfi','samningur']);
    // röð → markmöppu-reitur (vendor/other fá enga → sleppt sjálfgefið).
    // Brunakerfi hefur TVÆR möppur: skýrslur (doc_type brunakerfi) og reikningar
    // (doc_type reikningur + sub_hint brunakerfi-reikningur; fellur á reikningar-
    // master ef brunakerfi-reikninga-mappan er ekki fyllt).
    function targetFor(r){
      const v = id => (document.getElementById(id)||{}).value || '';
      const dt = (r && r.doc_type) || '', sub = (r && r.sub_hint) || '';
      if (dt==='reikningur') {
        if (sub==='brunakerfi-reikningur') return (v('bk-mt-tf-bruna-reik')||v('bk-mt-tf-reik')||'').trim();
        return (v('bk-mt-tf-reik')||'').trim();
      }
      if (dt==='uttektarskyrsla') return (v('bk-mt-tf-skyr')||'').trim();
      if (dt==='brunakerfi') return (v('bk-mt-tf-bruna')||'').trim();
      if (dt==='samningur') return (v('bk-mt-tf-samn')||'').trim();
      return '';
    }
    function linkMode(){
      const el = document.querySelector('input[name="bk-mt-linkmode"]:checked');
      return el ? el.value : 'warn';
    }

    // Muna síðustu uppsprettu-möppu milli hleðslna.
    const MT_KEY = 'drive_multitool_src_v1';
    try { const s = vidmotArfur(MT_KEY, MT_KEY); if (s && !$src.value) $src.value = s; } catch(_){}
    $src.addEventListener('change', ()=>{ try{ vidmotSetja(MT_KEY, ($src.value||'').trim()); }catch(_){} });

    const esc = (s)=> (window.escapeHtml ? escapeHtml(String(s==null?'':s)) : String(s==null?'':s));
    const DT = {
      uttektarskyrsla: { lbl:'📄 Úttektarskýrsla', col:'var(--blue)' },
      brunakerfi:      { lbl:'🔔 Brunakerfi',      col:'var(--blue-deep)' },
      reikningur:      { lbl:'🧾 Reikningur',       col:'var(--blue-deep)' },
      samningur:       { lbl:'📝 Samningur',        col:'var(--green)' },
      vendor:          { lbl:'📦 Vendor',           col:'var(--muted-2)' },
      other:           { lbl:'· Annað',             col:'var(--muted-2)' },
      error:           { lbl:'⚠️ Villa',            col:'var(--red)' },
    };

    let running = false, applying = false, rows = [], counts = {};
    function paint(done){
      const c = Object.keys(counts).sort().map(k => (DT[k]?DT[k].lbl:k) + ' ' + counts[k]).join(' · ');
      $status.innerHTML = 'Lesin ' + rows.length + ' skjöl' + (c ? (' · ' + c) : '') + (done ? ' <b style="color:var(--green)">— búið ✅</b>' : (running ? ' …' : ''));
      let body = '';
      rows.forEach((r, i) => {
        const dt = DT[r.doc_type] || { lbl:r.doc_type, col:'var(--ink-2)' };
        const ours = OURS.has(r.doc_type);
        const muted = (r.doc_type==='vendor' || r.doc_type==='other');
        const co = (r.base_nafn ? esc(r.base_nafn) : '<span style="color:var(--edge)">—</span>')
                 + (r.site_nafn ? ('<div style="font-size:11px;color:var(--muted)">📍 ' + esc(r.site_nafn) + (r.site_via?(' <span style="color:var(--muted-2)">('+esc(r.site_via)+')</span>'):'') + '</div>')
                    : (r.kt ? ('<div style="font-size:11px;color:var(--muted-2)">kt '+esc(r.kt)+'</div>') : ''));
        const linked = r.already_linked
          ? '<span style="display:inline-block;padding:1px 7px;border-radius:99px;background:var(--warn-bg);color:var(--warn);font-size:11px;font-weight:700">þegar tengt</span>'
          : '<span style="color:var(--edge);font-size:11px">nei</span>';
        const prop = r.proposed_name ? esc(r.proposed_name) : '<span style="color:var(--edge)">—</span>';
        const tgt = r.target ? ('<span style="font-size:11px;color:var(--ink-2);background:var(--bg-2);padding:1px 7px;border-radius:6px">'+esc(r.target)+'</span>') : '';
        // Hak: sjálfgefið valið fyrir okkar tegundir; vendor/other/villa afvalin+óvirk.
        const canApply = ours && r.doc_type!=='error';
        const chk = '<input type="checkbox" class="bk-mt-chk" data-idx="'+i+'"'
          + (canApply ? (r.__done?'':' checked') : ' disabled')
          + (r.__done?' disabled':'') + '>';
        const resCell = r.__res || '<span style="color:var(--edge)">—</span>';
        body += '<tr data-row="'+i+'" style="'+(muted?'opacity:.62;':'')+'border-top:1px solid var(--bg-2)">'
          + '<td style="padding:5px 6px;text-align:center">'+chk+'</td>'
          + '<td style="padding:5px 8px;max-width:200px;word-break:break-word"><a href="/api/skjal?id='+encodeURIComponent(r.id)+'" target="_blank" rel="noopener" title="Opna skjalið í Drive" style="color:var(--blue-deep);text-decoration:none">'+esc(r.name)+' <span style="color:var(--muted-2)">↗</span></a></td>'
          + '<td style="padding:5px 8px;white-space:nowrap;color:'+dt.col+';font-weight:700">'+dt.lbl+(r.sub_hint?('<div style="font-size:10.5px;color:var(--muted-2);font-weight:400">'+esc(r.sub_hint)+'</div>'):'')+'</td>'
          + '<td style="padding:5px 8px">'+co+'</td>'
          + '<td style="padding:5px 8px;text-align:center">'+linked+'</td>'
          + '<td style="padding:5px 8px;color:var(--ink-2);font-size:11.5px;max-width:220px;word-break:break-word">'+prop+'</td>'
          + '<td style="padding:5px 8px;white-space:nowrap">'+tgt+'</td>'
          + '<td class="bk-mt-res" style="padding:5px 8px;font-size:11.5px;white-space:nowrap">'+resCell+'</td></tr>';
      });
      $results.innerHTML = rows.length
        ? '<div style="max-height:480px;overflow:auto;border:1px solid var(--line);border-radius:10px;margin-top:8px">'
          + '<table style="width:100%;border-collapse:collapse;font-size:12px">'
          + '<thead><tr style="position:sticky;top:0;background:var(--tbl-header);text-align:left;color:var(--muted);font-size:10.5px;text-transform:uppercase;letter-spacing:.06em">'
          + '<th style="padding:6px 6px;text-align:center">✓</th><th style="padding:6px 8px">Skrá</th><th style="padding:6px 8px">Greining</th><th style="padding:6px 8px">Fyrirtæki</th><th style="padding:6px 8px;text-align:center">Þegar tengt?</th><th style="padding:6px 8px">Tillaga að nafni</th><th style="padding:6px 8px">Markmappa</th><th style="padding:6px 8px">Niðurstaða</th>'
          + '</tr></thead><tbody>'+body+'</tbody></table></div>'
        : '';
      // Sýna Fasa-2 borðið um leið og eitthvað er lesið; uppfæra val-teljara.
      if ($applyBox) $applyBox.style.display = rows.length ? 'block' : 'none';
      updateSelCount();
    }
    // Uppfæra „Keyra valið (N)" teljarann út frá hökunum.
    function selectedIdxs(){
      return Array.prototype.slice.call(document.querySelectorAll('.bk-mt-chk'))
        .filter(c => c.checked && !c.disabled).map(c => parseInt(c.dataset.idx,10));
    }
    function updateSelCount(){
      if (!$applyRun) return;
      const n = selectedIdxs().length;
      $applyRun.textContent = '▶️ Keyra valið (' + n + ')';
      $applyRun.disabled = (n===0) || applying;
    }
    if ($results && !$results._mtSel){ $results._mtSel = true;
      $results.addEventListener('change', e => { if (e.target.classList.contains('bk-mt-chk')) updateSelCount(); }); }
    // Skrifa niðurstöðu í röð i (uppfærir aðeins þá reit — ekki alla töfluna).
    function setRes(i, html){
      rows[i].__res = html;
      const tr = $results.querySelector('tr[data-row="'+i+'"]');
      if (tr){ const cell = tr.querySelector('.bk-mt-res'); if (cell) cell.innerHTML = html; }
    }

    async function runLoop(){
      const src = ($src.value||'').trim();
      if (!src) { $status.textContent = 'Vantar möppu'; return; }
      try{ if(vidmotLesa(MT_KEY, null) !== src) vidmotSetja(MT_KEY, src); }catch(_){}
      const cap = Math.max(parseInt($cap.value||'100',10)||100, 1);
      const recurse = ($recurse && $recurse.checked) ? '1' : '0';
      rows = []; counts = {}; running = true;
      $run.disabled = true; $stop.disabled = false;
      let offset = 0;
      try {
        while (running && rows.length < cap) {
          const url = '/api/drive-multitool?src=' + encodeURIComponent(src) + '&recurse=' + recurse + '&limit=3&offset=' + offset;
          const r = await fetch(url);
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
          (d.rows||[]).forEach(x => { rows.push(x); counts[x.doc_type] = (counts[x.doc_type]||0) + 1; });
          paint(false);
          if (d.nextOffset == null) { running = false; paint(true); break; }
          offset = d.nextOffset;
        }
        if (rows.length >= cap) { running = false; $status.innerHTML = $status.innerHTML.replace(/ …$/, '') + ' <b style="color:var(--warn)">— stöðvað eftir '+cap+' skjöl</b>'; }
      } catch(e) {
        running = false;
        $status.textContent = 'Villa: ' + (e && e.message || e);
      } finally {
        running = false; $run.disabled = false; $stop.disabled = true;
      }
    }
    $run.onclick = runLoop;
    $stop.onclick = () => { running = false; $status.innerHTML += ' (stöðva…)'; };

    // ── Fasi 2: keyra valdar raðir (POST apply), í röð, samhliðni ≤2 ──────────
    async function applyOne(i){
      const r = rows[i];
      setRes(i, '<span style="color:var(--muted)">… vinn</span>');
      const body = {
        action: 'apply', id: r.id, doc_type: r.doc_type,
        base_id: r.base_id, base_nafn: r.base_nafn, year: r.year,
        invoice_number: r.invoice_number, site_id: r.site_id,
        proposed_name: r.proposed_name, targetFolder: targetFor(r),
        linkMode: linkMode(),
      };
      try {
        const rr = await fetch('/api/drive-multitool', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
        const d = await rr.json().catch(()=>({ok:false,error:'HTTP '+rr.status}));
        r.__done = true;
        if (!d.ok){ setRes(i, '<span style="color:var(--red);font-weight:700">✗ '+esc(d.error||'villa')+'</span>'); return {res:'err'}; }
        if (d.skipped==='not-ours'){ setRes(i, '<span style="color:var(--muted-2)">— sleppt (ekki okkar)</span>'); return {res:'skip'}; }
        if (d.conflict){ setRes(i, '<span style="color:var(--warn);font-weight:700">⚠ árekstur — ekki tengt</span>'+(d.moved?' <span style="color:var(--muted)">· fært</span>':'')); return {res:'conflict'}; }
        const bits = [];
        if (d.moved) bits.push('fært'); if (d.renamed) bits.push('endurnefnt');
        if (d.linkAction==='skipped_exists') bits.push('tengill til (ósnert)');
        else if (d.linked) bits.push('tengt'+(d.linkAction&&d.linkAction!=='linked'?(' ('+d.linkAction+')'):''));
        if (d.moveSkipped==='no-target') bits.push('engin markmappa');
        setRes(i, '<span style="color:var(--green);font-weight:700">✓ '+esc(bits.join(' + ')||'engin breyting')+'</span>');
        return {res:'ok'};
      } catch(e){ r.__done = true; setRes(i, '<span style="color:var(--red);font-weight:700">✗ '+esc(e&&e.message||e)+'</span>'); return {res:'err'}; }
    }
    async function runApply(){
      const idxs = selectedIdxs();
      if (!idxs.length) return;
      const cap = Math.max(parseInt($cap.value||'100',10)||100, 1);
      const todo = idxs.slice(0, cap);
      applying = true; $applyStop.disabled = false; $run.disabled = true; $stop.disabled = true;
      // Óvirkja öll hök meðan keyrt er.
      document.querySelectorAll('.bk-mt-chk').forEach(c => c.disabled = true);
      let done=0, ok=0, conflict=0, err=0, skip=0;
      const total = todo.length;
      function tick(res){ done++; if(res==='ok')ok++; else if(res==='conflict')conflict++; else if(res==='err')err++; else skip++;
        $applyStatus.innerHTML = 'Keyrt '+done+'/'+total+' · ✓ '+ok+' · ⚠ '+conflict+' · ✗ '+err+(skip?(' · — '+skip):''); }
      $applyStatus.textContent = 'Keyri 0/'+total+' …';
      // Samhliðni ≤2 gegnum einfaldan worker-pool.
      let cursor = 0;
      async function worker(){
        while (applying && cursor < todo.length){
          const i = todo[cursor++];
          const { res } = await applyOne(i);
          tick(res);
        }
      }
      await Promise.all([worker(), worker()]);
      applying = false; $applyStop.disabled = true; $run.disabled = false; $stop.disabled = true;
      // Endur-virkja hök á röðum sem eru enn ókeyrðar (t.d. eftir „Stöðva").
      document.querySelectorAll('.bk-mt-chk').forEach(c => { const i = parseInt(c.dataset.idx,10); if (!rows[i] || !rows[i].__done) c.disabled = false; });
      $applyStatus.innerHTML += ' <b style="color:var(--green)">— búið ✅</b>';
      updateSelCount();
    }
    if ($applyRun){ $applyRun.onclick = runApply; }
    if ($applyStop){ $applyStop.onclick = () => { applying = false; $applyStatus.innerHTML += ' (stöðva…)'; }; }
  })();

  // ── 📊 Skjalatalning: count files in reikningar + skýrslur, per year ─────────
  (function wireDriveCount(){
    const $reik = document.getElementById('bk-dc-reik');
    const $skyr = document.getElementById('bk-dc-skyr');
    const $run = document.getElementById('bk-dc-run');
    const $arBtn = document.getElementById('bk-dc-skyr-ar');
    const $arStop = document.getElementById('bk-dc-skyr-stop');
    const $status = document.getElementById('bk-dc-status');
    const $results = document.getElementById('bk-dc-results');
    if (!$run) return;
    const nf = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

    function renderTable(folders){
      const cols = [
        { key: 'reikningar', label: '🧾 Reikningar', col: 'var(--blue-deep)' },
        { key: 'skyrslur',   label: '📄 Skýrslur',   col: 'var(--blue)' },
      ];
      // union of all years across both folders, newest first, „óþekkt" last
      const yset = {};
      cols.forEach(c => { const by = (folders[c.key]||{}).byYear || {}; Object.keys(by).forEach(y => { yset[y] = 1; }); });
      const years = Object.keys(yset).sort((a,b) => {
        if (a === 'óþekkt') return 1; if (b === 'óþekkt') return -1; return (+b) - (+a);
      });
      let head = '<tr><th style="text-align:left;padding:7px 10px">Ár</th>' +
        cols.map(c => '<th style="text-align:right;padding:7px 10px;color:'+c.col+'">'+c.label+'</th>').join('') + '</tr>';
      let body = years.map(y => {
        const cells = cols.map(c => { const n = ((folders[c.key]||{}).byYear||{})[y] || 0;
          return '<td style="text-align:right;padding:6px 10px;font-variant-numeric:tabular-nums">'+(n?nf(n):'<span style="color:var(--edge)">–</span>')+'</td>'; }).join('');
        return '<tr><td style="padding:6px 10px;font-weight:600">'+escapeHtml(y)+'</td>'+cells+'</tr>';
      }).join('');
      const totRow = '<tr style="border-top:2px solid var(--line);font-weight:800">' +
        '<td style="padding:8px 10px">Samtals</td>' +
        cols.map(c => '<td style="text-align:right;padding:8px 10px">'+nf((folders[c.key]||{}).total||0)+'</td>').join('') + '</tr>';
      const sub = cols.map(c => { const f = folders[c.key]||{}; return f.subfolders ? (c.label.replace(/^\S+\s/,'')+': '+f.subfolders+' undirmöppur') : ''; }).filter(Boolean).join(' · ');
      $results.innerHTML =
        '<div style="margin-top:12px;border:1px solid var(--line);border-radius:12px;overflow:hidden">' +
        '<table style="width:100%;border-collapse:collapse;font-size:13px">' +
        '<thead style="background:var(--tbl-header);color:var(--ink-2)">'+head+'</thead><tbody>'+body+totRow+'</tbody></table></div>' +
        (sub ? '<div style="font-size:11.5px;color:var(--muted-2);margin-top:6px">'+escapeHtml(sub)+'</div>' : '');
    }

    async function run(){
      $run.disabled = true; $status.textContent = 'Tel skrár…';
      const qs = '?reikningar=' + encodeURIComponent(($reik.value||'').trim()) +
                 '&skyrslur=' + encodeURIComponent(($skyr.value||'').trim());
      try {
        const r = await fetch('/api/drive-count' + qs);
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        renderTable(d.folders || {});
        const tr = (d.folders.reikningar||{}).total||0, ts = (d.folders.skyrslur||{}).total||0;
        const now = new Date();
        const hh = String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0');
        $status.innerHTML = '🧾 '+nf(tr)+' reikningar · 📄 '+nf(ts)+' skýrslur · uppfært '+hh;
      } catch(e){ $status.textContent = 'Villa: ' + (e.message||e); }
      finally { $run.disabled = false; }
    }
    $run.onclick = run;

    // 🔎 Read year+month from dateless report PDFs (text layer, no OCR) and rename
    // them, a few per call, until none are left; then refresh the count.
    let arStop = false;
    async function readYears(){
      arStop = false;
      $arBtn.disabled = true; $run.disabled = true; $arStop.disabled = false;
      let done = 0, offset = 0, guard = 0;
      try {
        while (!arStop && guard++ < 400) {
          const qs = '?folder=' + encodeURIComponent(($skyr.value||'').trim()) + '&limit=8&offset=' + offset;
          const r = await fetch('/api/skyrslu-ar' + qs);
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
          done += d.renamed || 0;
          offset = d.next_offset != null ? d.next_offset : (offset + (d.processed||0));
          $status.textContent = '🔎 Les skýrslur… ' + done + ' merktar (' + Math.min(offset, d.total_yearless||offset) + '/' + (d.total_yearless||'?') + ')';
          if (d.done || d.processed === 0) break;
        }
        $status.textContent = '✅ ' + done + ' skýrslur merktar með ári. Uppfæri talningu…';
        await run();
      } catch(e){ $status.textContent = 'Villa: ' + (e.message||e); }
      finally { $arBtn.disabled = false; $run.disabled = false; $arStop.disabled = true; }
    }
    $arBtn.onclick = readYears;
    $arStop.onclick = () => { arStop = true; $status.textContent += ' (stöðva…)'; };
  })();

  // ── ☁️ Skipta PDF í Drive → stakar síður aftur í Drive (/api/pdf-split, batchað) ──
  (function wirePdfSplitDrive(){
    const $file = document.getElementById('bk-ps-drive-file');
    const $dest = document.getElementById('bk-ps-drive-dest');
    const $inplace = document.getElementById('bk-ps-drive-inplace');
    const $run = document.getElementById('bk-ps-drive-run');
    const $status = document.getElementById('bk-ps-drive-status');
    const $out = document.getElementById('bk-ps-drive-out');
    if (!$run || !$file) return;
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
    const idFrom = s => { const m = String(s || '').match(/[-\w]{25,}/); return m ? m[0] : ''; };
    $run.onclick = async () => {
      const source = idFrom($file.value);
      if (!source) { $status.textContent = 'Límdu inn Drive-skrár- eða möppu-ID/hlekk.'; return; }
      const dest = idFrom($dest.value);
      const inplace = $inplace && $inplace.checked;
      $run.disabled = true; $out.innerHTML = ''; $status.textContent = 'Byrja…';
      // Generic loop for BOTH file mode and folder mode. The endpoint returns
      // nextFi/nextOffset/nextFolder + done; we just thread them back.
      let fi = 0, offset = 0, folder = '';
      let mode = 'file', fileCount = 1, pagesWritten = 0;
      const folders = [];        // per-file output folders {name, link}
      const errors = [];         // skipped/unreadable files
      try {
        for (let guard = 0; guard < 4000; guard++) {
          const qs = new URLSearchParams({ file: source, fi: String(fi), offset: String(offset), limit: '8' });
          if (inplace) qs.set('inplace', '1');
          if (folder) qs.set('folder', folder); else if (dest) qs.set('dest', dest);
          const r = await fetch('/api/pdf-split?' + qs.toString());
          const d = await r.json().catch(() => ({}));
          if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
          mode = d.mode || 'file'; fileCount = d.fileCount || 1;
          pagesWritten += (d.processed || 0);
          if (d.fileError) errors.push((d.fileName || ('skrá ' + ((d.fi || 0) + 1))) + ': ' + d.fileError);
          if (d.folderLink && (d.processed || d.total)) {
            if (!folders.some(f => f.link === d.folderLink)) folders.push({ name: d.folderName || '', link: d.folderLink });
          }
          fi = (d.nextFi != null ? d.nextFi : 0);
          offset = d.nextOffset || 0;
          folder = (d.nextFolder != null ? d.nextFolder : (d.folder || ''));
          if (mode === 'folder') {
            $status.textContent = 'Skrá ' + Math.min((d.fi || 0) + 1, fileCount) + '/' + fileCount +
              (d.fileName ? ' — ' + d.fileName : '') +
              ' · síða ' + Math.min(d.to || 0, d.total || 0) + '/' + (d.total || 0) +
              ' · alls ' + pagesWritten + ' síður';
          } else {
            $status.textContent = 'Bý til síður í Drive… ' + Math.min(d.to || 0, d.total || 0) + '/' + (d.total || 0);
          }
          if (d.done) break;
        }
        if (mode === 'folder') {
          $status.textContent = '✓ Búið — ' + fileCount + ' skrár, ' + pagesWritten + ' síður.';
          $out.innerHTML = '<div style="color:var(--green)">Splittaði <b>' + fileCount + '</b> PDF-skrár (' + pagesWritten + ' síður alls)' +
            (inplace ? ' beint í sömu möppu.' : ' í sér „- stakar" undirmöppur.') +
            (folders.length ? '<div style="margin-top:6px">' + folders.slice(0, 30).map(f => '<a href="' + esc(f.link) + '" target="_blank" rel="noopener" style="color:var(--blue-deep);display:block">📁 ' + esc(f.name || 'mappa') + ' ↗</a>').join('') +
              (folders.length > 30 ? '<div style="color:var(--muted)">…+' + (folders.length - 30) + ' fleiri</div>' : '') + '</div>' : '') +
            (errors.length ? '<div style="margin-top:6px;color:var(--warn)">⚠ ' + errors.length + ' skrá(r) sleppt: ' + esc(errors.join(' · ')) + '</div>' : '') +
            '</div>';
        } else {
          const f0 = folders[0] || {};
          $status.textContent = '✓ Búið — ' + pagesWritten + ' síður.';
          $out.innerHTML = '<div style="color:var(--green)">Skrifaði <b>' + pagesWritten + '</b> stakar PDF ' +
            (inplace ? 'í sömu möppu. ' : 'í Drive-möppuna <b>' + esc(f0.name || '') + '</b>. ') +
            (f0.link ? '<a href="' + esc(f0.link) + '" target="_blank" rel="noopener" style="color:var(--blue-deep)">Opna möppu ↗</a>' : '') + '</div>';
        }
      } catch (e) { $status.textContent = 'Villa: ' + (e && e.message || e); }
      finally { $run.disabled = false; }
    };
  })();

  // ── ✂️ Skipta PDF í stakar síður (pdf-lib + JSZip, alfarið í vafra) ──
  (function wirePdfSplit(){
    const $file = document.getElementById('bk-ps-file');
    const $run = document.getElementById('bk-ps-run');
    const $status = document.getElementById('bk-ps-status');
    const $out = document.getElementById('bk-ps-out');
    if (!$run || !$file) return;
    let libs = null;
    function loadLibs(){
      if (libs) return Promise.resolve(libs);
      const add = src => new Promise((res,rej)=>{ const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>rej(new Error('Náði ekki að hlaða '+src)); document.head.appendChild(s); });
      let p = Promise.resolve();
      if (!(window.PDFLib && window.PDFLib.PDFDocument)) p = p.then(()=>add('https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'));
      if (!window.JSZip) p = p.then(()=>add('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'));
      return p.then(()=>{ libs = { PDFLib: window.PDFLib, JSZip: window.JSZip }; return libs; });
    }
    const baseName = name => (String(name||'skjal').replace(/\.pdf$/i,'').replace(/[\\/:*?"<>|]+/g,'_').trim().slice(0,80) || 'skjal');
    $file.onchange = ()=>{
      const has = $file.files && $file.files.length;
      $run.disabled = !has; $out.innerHTML='';
      $status.textContent = has ? $file.files[0].name : '';
    };
    $run.onclick = async ()=>{
      const f = $file.files && $file.files[0]; if (!f) return;
      $run.disabled = true; $out.innerHTML=''; $status.textContent = 'Hleð inn verkfærum…';
      try {
        const { PDFLib, JSZip } = await loadLibs();
        $status.textContent = 'Les PDF…';
        const bytes = await f.arrayBuffer();
        const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        const n = src.getPageCount();
        if (!n) { $status.textContent = 'Engar síður fundust í skránni.'; $run.disabled=false; return; }
        const base = baseName(f.name);
        const pad = String(n).length;
        const zip = new JSZip();
        for (let i=0;i<n;i++){
          const out = await PDFLib.PDFDocument.create();
          const [pg] = await out.copyPages(src, [i]);
          out.addPage(pg);
          const b = await out.save();
          zip.file(base + '-' + String(i+1).padStart(pad,'0') + '.pdf', b);
          if (i % 5 === 0 || i === n-1) { $status.textContent = 'Bý til síður… ' + (i+1) + '/' + n; await new Promise(r=>setTimeout(r,0)); }
        }
        $status.textContent = 'Pakka í ZIP…';
        const blob = await zip.generateAsync({ type:'blob' }, m => { if (m && m.percent!=null) $status.textContent = 'Pakka í ZIP… ' + Math.round(m.percent) + '%'; });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = base + '-stakar-sidur.zip';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(()=>URL.revokeObjectURL(url), 60000);
        $status.textContent = '✓ Búið — ' + n + ' síður.';
        $out.innerHTML = '<div style="color:var(--green)">Sótti <b>' + base + '-stakar-sidur.zip</b> með <b>' + n + '</b> PDF-skrám (ein á hverja síðu).</div>';
      } catch(e){ $status.textContent = 'Villa: ' + (e && e.message || e); }
      finally { $run.disabled = false; }
    };
  })();

  // ── 🗂️ Skjalavörsla: file into <ár>/ subfolders + consolidate an old folder ──
  (function wireSkjalavarsla(){
    const $dest = document.getElementById('bk-sv-dest');
    const $src = document.getElementById('bk-sv-src');
    const $years = document.getElementById('bk-sv-years');
    const $count = document.getElementById('bk-sv-count');
    const $dry = document.getElementById('bk-sv-dry');
    const $run = document.getElementById('bk-sv-run');
    const $stop = document.getElementById('bk-sv-stop');
    const $status = document.getElementById('bk-sv-status');
    const $results = document.getElementById('bk-sv-results');
    if (!$run) return;
    document.querySelectorAll('.bk-sv-yr').forEach(b => b.onclick = () => { $years.value = b.getAttribute('data-yr') || ''; });
    function yearsQs(){ const v = ($years && $years.value || '').trim(); return v ? '&years=' + encodeURIComponent(v) : ''; }
    // 📊 Telja per ár — per-year tally of the UNFILED flat files (no move). Rows
    // are clickable to load that year into the filter, so you can do one at a time.
    async function countPerYear(){
      $count.disabled = true; $status.textContent = '📊 Tel…';
      try {
        const qs = '?dest=' + encodeURIComponent(($dest.value||'').trim()) +
          (($src.value||'').trim() ? '&src=' + encodeURIComponent($src.value.trim()) : '') + '&counts=1';
        const r = await fetch('/api/skjalavarsla' + qs); const d = await r.json();
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        const years = Object.keys(d.byYear||{}).sort((a,b)=>(a==='óþekkt')?1:(b==='óþekkt')?-1:(+b)-(+a));
        const rows = years.map(y => '<tr class="bk-sv-crow" data-yr="'+escapeHtml(y)+'" style="cursor:pointer"><td style="padding:4px 10px;font-weight:600">'+escapeHtml(y)+(y==='óþekkt'?'':'/')+'</td><td style="text-align:right;padding:4px 10px">'+d.byYear[y]+'</td></tr>').join('');
        $results.innerHTML = '<div style="margin-top:10px;border:1px solid var(--line);border-radius:10px;overflow:hidden;max-width:340px"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead style="background:var(--tbl-header)"><tr><th style="text-align:left;padding:6px 10px">Óraðað per ár (smelltu)</th><th style="text-align:right;padding:6px 10px">Fjöldi</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
        $results.querySelectorAll('.bk-sv-crow').forEach(tr => tr.onclick = () => { $years.value = tr.getAttribute('data-yr'); $status.textContent = 'Valið ár: ' + $years.value + ' — ýttu 👁 Forskoða.'; });
        $status.textContent = (d.flat_unfiled||0) + ' óraðaðar skrár samtals';
      } catch(e){ $status.textContent = 'Villa: ' + (e.message||e); }
      finally { $count.disabled = false; }
    }
    if ($count) $count.onclick = countPerYear;
    const REIK = '1FHHX99LRB_9w_LqwHIY57T4l9mLMID7p', REIK_OLD = '1TDusB2NLhr-OMLnojSk3iw0oiuiuFMLM';
    const SKYR = '1VSRRw6O8U6lU8WzZxA8CkLtrAmiU07mg', SKYR_OLD = '11Gf4yUeR6tQ2HcFxWk-50IFQl2xBUQOg';
    document.getElementById('bk-sv-preset-reik').onclick = () => { $dest.value = REIK; $src.value = REIK_OLD; };
    document.getElementById('bk-sv-preset-skyr').onclick = () => { $dest.value = SKYR; $src.value = SKYR_OLD; };
    let stop = false;

    function renderTally(byYear, dupes){
      const years = Object.keys(byYear).sort((a,b)=>(a==='óþekkt')?1:(b==='óþekkt')?-1:(+b)-(+a));
      if (!years.length && !dupes) { $results.innerHTML=''; return; }
      let rows = years.map(y => '<tr><td style="padding:4px 10px;font-weight:600">'+escapeHtml(y)+'/</td><td style="text-align:right;padding:4px 10px">'+byYear[y]+'</td></tr>').join('');
      if (dupes) rows += '<tr><td style="padding:4px 10px;color:var(--warn)">🗑 tvítök → rusl</td><td style="text-align:right;padding:4px 10px;color:var(--warn)">'+dupes+'</td></tr>';
      $results.innerHTML = '<div style="margin-top:10px;border:1px solid var(--line);border-radius:10px;overflow:hidden;max-width:320px"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead style="background:var(--tbl-header)"><tr><th style="text-align:left;padding:6px 10px">Árs-mappa</th><th style="text-align:right;padding:6px 10px">Raðað</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
    }

    async function go(dry){
      stop = false;
      $dry.disabled = true; $run.disabled = true; $stop.disabled = dry; if(!dry)$stop.disabled=false;
      const tally = {}; let filed = 0, duped = 0, guard = 0;
      try {
        while (!stop && guard++ < 300) {
          const qs = '?dest=' + encodeURIComponent(($dest.value||'').trim()) +
            (($src.value||'').trim() ? '&src=' + encodeURIComponent($src.value.trim()) : '') +
            yearsQs() +
            '&limit=' + (dry ? 40 : 25) + (dry ? '&dry=1' : '');
          const r = await fetch('/api/skjalavarsla' + qs);
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
          filed += d.filed || 0; duped += d.duped || 0;
          Object.keys(d.movedByYear||{}).forEach(y => tally[y] = (tally[y]||0) + d.movedByYear[y]);
          renderTally(tally, duped);
          $status.textContent = (dry?'👁 Forskoðun… ':'🗂️ Raða… ') + filed + ' raðað' + (duped?(' · '+duped+' tvítök'):'') + ' · ' + (d.remaining||0) + ' eftir';
          if (d.done || d.processed === 0) break;
          if (dry) break;   // dry: one page is enough of a preview (nothing leaves the list)
        }
        $status.textContent = (dry?'👁 Forskoðun: ':'✅ ') + filed + ' skrár' + (dry?' myndu raðast':' raðaðar') + (duped?(' · '+duped+' tvítök í rusl'):'') + (dry?' (ekkert fært)':'');
      } catch(e){ $status.textContent = 'Villa: ' + (e.message||e); }
      finally { $dry.disabled = false; $run.disabled = false; $stop.disabled = true; }
    }
    $dry.onclick = () => go(true);
    $run.onclick = () => go(false);
    $stop.onclick = () => { stop = true; $status.textContent += ' (stöðva…)'; };
  })();

  // ── 🗃️ Kúnnagagnagrunnur: live companies+tags / docs+link-status explorer ──
  (function wireKunnagrunnur(){
    const $open = document.getElementById('bk-kg-open');
    const $status = document.getElementById('bk-kg-status');
    const $panel = document.getElementById('bk-kg-panel');
    if (!$open) return;
    const nf = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const esc = s => escapeHtml(String(s == null ? '' : s));
    let DATA = null, tab = 'fyr', PAGE = 120;
    const st = { fyrQ: '', fyrTag: '', fyrN: PAGE, docQ: '', docFl: '', docN: PAGE };
    const TAGCLS = { 'þjónusta': 'g', 'brunakerfi': 'b', 'ferða': 'b', 'banki': '', 'fjölstaður': 'w', 'án kt': 'r', 'án base': 'r' };
    const FYR_FILTERS = ['þjónusta', 'brunakerfi', 'ferða', 'fjölstaður', 'banki', 'án kt', 'án base'];
    const DOC_FILTERS = [['ótengt', 'munaðarl.'], ['án staðar', 'án staðar'], ['tvítak', 'tvítak'], ['ruglað nafn', 'ruglað nafn'], ['ekkert drive', 'ekkert drive'], ['óyfirf.', '__unrev']];
    const tgc = { g: 'background:var(--green-bg);color:var(--green)', b: 'background:var(--blue-bg);color:var(--blue-deep)', w: 'background:var(--warn-bg);color:var(--warn)', r: 'background:var(--red-bg);color:var(--red-dark)', '': 'background:var(--bg-2);color:var(--blue-deep)' };
    function tag(x){ return '<span style="display:inline-block;font-size:11px;font-weight:600;padding:2px 7px;border-radius:6px;margin:1px 3px 1px 0;white-space:nowrap;' + (tgc[TAGCLS[x] || ''] || tgc['']) + '">' + esc(x) + '</span>'; }
    const yn = v => v ? '<span style="color:var(--green);font-weight:700">✓</span>' : '<span style="color:var(--muted-2)">—</span>';

    function render(){
      const s = DATA.sum;
      const tiles = [['', s.companies, 'fyrirtæki'], ['g', s.thjonusta, 'í þjónustu'], ['w', s.fjolstadur, 'fjölstaðir'], ['', s.docs, 'skjöl'], ['g', s.linked, 'tengd stað'], ['r', s.mangled, 'rugluð nöfn']];
      let html = '<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin:14px 0 12px">' +
        tiles.map(t => '<div style="background:#fff;border:1px solid var(--line);border-radius:10px;padding:9px 10px"><div style="font-size:18px;font-weight:800;color:var(--ink)">' + nf(t[1]) + '</div><div style="font-size:11px;color:var(--muted)">' + t[2] + '</div></div>').join('') + '</div>';
      html += '<div style="display:flex;gap:8px;border-bottom:1px solid var(--line);margin-bottom:12px">' +
        '<button class="_kg-tab" data-t="fyr" style="background:none;border:0;border-bottom:2.5px solid ' + (tab === 'fyr' ? 'var(--blue-deep)' : 'transparent') + ';font:inherit;font-size:14px;font-weight:650;color:' + (tab === 'fyr' ? 'var(--ink)' : 'var(--muted-2)') + ';padding:8px 4px;cursor:pointer;margin-bottom:-1px">🏢 Fyrirtæki (' + DATA.C.length + ')</button>' +
        '<button class="_kg-tab" data-t="doc" style="background:none;border:0;border-bottom:2.5px solid ' + (tab === 'doc' ? 'var(--blue-deep)' : 'transparent') + ';font:inherit;font-size:14px;font-weight:650;color:' + (tab === 'doc' ? 'var(--ink)' : 'var(--muted-2)') + ';padding:8px 4px;cursor:pointer;margin-bottom:-1px">📄 Skjöl (' + DATA.D.length + ')</button></div>';
      html += tab === 'fyr' ? renderFyr() : renderDoc();
      $panel.innerHTML = html;
      wire();
    }
    const inp = (id, val, ph) => '<input id="' + id + '" value="' + esc(val) + '" placeholder="' + ph + '" style="flex:1;min-width:180px;border:1px solid var(--edge);border-radius:9px;padding:9px 12px;font:inherit;font-size:13.5px">';
    const chip = (label, val, on) => '<button class="_kg-ch" data-v="' + esc(val) + '" style="font:inherit;font-size:12px;font-weight:600;padding:6px 11px;border-radius:999px;border:1px solid ' + (on ? 'var(--blue-deep)' : 'var(--edge)') + ';background:' + (on ? 'var(--blue-deep)' : '#fff') + ';color:' + (on ? '#fff' : 'var(--ink-2)') + ';cursor:pointer">' + esc(label) + '</button>';

    function renderFyr(){
      let rows = DATA.C.filter(c => (!st.fyrTag || c.t.indexOf(st.fyrTag) >= 0) &&
        (!st.fyrQ || (c.n.toLowerCase().indexOf(st.fyrQ) >= 0) || String(c.k).indexOf(st.fyrQ) >= 0 || (c.a.toLowerCase().indexOf(st.fyrQ) >= 0) || String(c.id) === st.fyrQ));
      let h = '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px">' + inp('_kg-q', st.fyrQ, 'Leita — nafn, kt, heimilisfang…') +
        '<div style="display:flex;flex-wrap:wrap;gap:6px">' + FYR_FILTERS.map(f => chip(f, f, st.fyrTag === f)).join('') + '</div></div>';
      h += '<div style="font-size:12px;color:var(--muted-2);margin-bottom:6px">' + nf(rows.length) + ' fyrirtæki</div>';
      const show = rows.slice(0, st.fyrN);
      h += '<div style="overflow-x:auto;border:1px solid var(--line);border-radius:12px"><table style="width:100%;border-collapse:collapse;font-size:12.5px;min-width:640px"><thead><tr>' +
        ['id', 'Nafn', 'kt', 'Heimilisfang', 'Tög', 'Staðir', 'Skjöl'].map(x => '<th style="text-align:left;background:var(--tbl-header);color:var(--ink-2);padding:7px 10px;font-size:11px;text-transform:uppercase;white-space:nowrap">' + x + '</th>').join('') + '</tr></thead><tbody>';
      h += show.map(c => '<tr><td style="padding:6px 10px;color:var(--muted-2);font-family:monospace">' + c.id + '</td><td style="padding:6px 10px;font-weight:600;color:var(--ink)">' + esc(c.n) + '</td><td style="padding:6px 10px;white-space:nowrap">' + esc(c.k) + '</td><td style="padding:6px 10px;color:var(--ink-2)">' + esc(c.a) + '</td><td style="padding:6px 10px">' + c.t.map(tag).join('') + '</td><td style="padding:6px 10px">' + (c.sites > 1 ? tag(c.sites + ' staðir') : c.sites) + '</td><td style="padding:6px 10px">' + c.docs + '</td></tr>').join('') || '<tr><td colspan="7" style="padding:24px;text-align:center;color:var(--muted-2)">Ekkert passar.</td></tr>';
      h += '</tbody></table></div>';
      if (rows.length > st.fyrN) h += '<button class="_kg-more" style="width:100%;margin-top:10px;padding:10px;border:1px dashed var(--edge);border-radius:9px;background:none;color:var(--muted);font:inherit;font-weight:600;cursor:pointer">Sýna fleiri (' + nf(rows.length - st.fyrN) + ' eftir)</button>';
      return h;
    }
    function renderDoc(){
      let rows = DATA.D.filter(d => {
        if (st.docFl) { if (st.docFl === '__unrev') { if (d.rv) return false; } else if (d.fl.indexOf(st.docFl) < 0) return false; }
        return !st.docQ || (d.nm.toLowerCase().indexOf(st.docQ) >= 0) || (d.lk && d.lk.toLowerCase().indexOf(st.docQ) >= 0) || String(d.id) === st.docQ || String(d.y) === st.docQ;
      });
      let h = '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px">' + inp('_kg-q', st.docQ, 'Leita — nafn skjals, tengt fyrirtæki…') +
        '<div style="display:flex;flex-wrap:wrap;gap:6px">' + DOC_FILTERS.map(f => chip(f[0], f[1], st.docFl === f[1])).join('') + '</div></div>';
      h += '<div style="font-size:12px;color:var(--muted-2);margin-bottom:6px">' + nf(rows.length) + ' skjöl</div>';
      const show = rows.slice(0, st.docN);
      h += '<div style="overflow-x:auto;border:1px solid var(--line);border-radius:12px"><table style="width:100%;border-collapse:collapse;font-size:12.5px;min-width:720px"><thead><tr>' +
        ['id', 'Tegund', 'Ár', 'Tengt', 'Staður', 'Drive', 'Yfirf.', 'Flögg', 'Skráarnafn'].map(x => '<th style="text-align:left;background:var(--tbl-header);color:var(--ink-2);padding:7px 10px;font-size:11px;text-transform:uppercase;white-space:nowrap">' + x + '</th>').join('') + '</tr></thead><tbody>';
      h += show.map(d => '<tr><td style="padding:6px 10px;color:var(--muted-2);font-family:monospace">' + d.id + '</td><td style="padding:6px 10px">' + esc(d.ty) + '</td><td style="padding:6px 10px">' + (d.y || '—') + '</td><td style="padding:6px 10px;font-weight:600;color:var(--ink)">' + (d.lk ? esc(d.lk) : '<span style="' + tgc.r + ';padding:2px 7px;border-radius:6px;font-size:11px">ÓTENGT</span>') + '</td><td style="padding:6px 10px">' + yn(d.site) + '</td><td style="padding:6px 10px">' + yn(d.dr) + '</td><td style="padding:6px 10px">' + yn(d.rv) + '</td><td style="padding:6px 10px">' + d.fl.map(tag).join('') + '</td><td style="padding:6px 10px;color:var(--ink-2)">' + esc(d.nm) + '</td></tr>').join('') || '<tr><td colspan="9" style="padding:24px;text-align:center;color:var(--muted-2)">Ekkert passar.</td></tr>';
      h += '</tbody></table></div>';
      if (rows.length > st.docN) h += '<button class="_kg-more" style="width:100%;margin-top:10px;padding:10px;border:1px dashed var(--edge);border-radius:9px;background:none;color:var(--muted);font:inherit;font-weight:600;cursor:pointer">Sýna fleiri (' + nf(rows.length - st.docN) + ' eftir)</button>';
      return h;
    }
    function wire(){
      $panel.querySelectorAll('._kg-tab').forEach(b => b.onclick = () => { tab = b.dataset.t; render(); });
      const q = $panel.querySelector('#_kg-q');
      if (q) q.oninput = () => { if (tab === 'fyr') { st.fyrQ = q.value.trim().toLowerCase(); st.fyrN = PAGE; } else { st.docQ = q.value.trim().toLowerCase(); st.docN = PAGE; } render(); const nq = $panel.querySelector('#_kg-q'); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); } };
      $panel.querySelectorAll('._kg-ch').forEach(b => b.onclick = () => { const v = b.dataset.v; if (tab === 'fyr') { st.fyrTag = st.fyrTag === v ? '' : v; st.fyrN = PAGE; } else { st.docFl = st.docFl === v ? '' : v; st.docN = PAGE; } render(); });
      const m = $panel.querySelector('._kg-more');
      if (m) m.onclick = () => { if (tab === 'fyr') st.fyrN += PAGE; else st.docN += PAGE; render(); };
    }
    async function load(){
      $open.disabled = true; $status.textContent = 'Sæki gögn…';
      try {
        const r = await fetch('/api/kunnagrunnur');
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        DATA = d; $status.textContent = '';
        render();
      } catch (e) { $status.textContent = 'Villa: ' + (e.message || e); }
      finally { $open.disabled = false; }
    }
    $open.onclick = () => { if (DATA) { $panel.innerHTML ? ($panel.innerHTML = '') : render(); } else load(); };
  })();

  // ── 🧩 Kt-samræming: close spine gaps (kt-less fyrirtæki · multi-loc · vidsk) ──
  // ── Skýrslu-vakt (per-site report-coverage guard) ────────────────────────
  (function wireSkyrsluVakt(){
    const $pills = document.getElementById('bk-skv-pills');
    const $body = document.getElementById('bk-skv-body');
    const $reload = document.getElementById('bk-skv-reload');
    if (!$pills || !$body) return;
    const esc = s => escapeHtml(String(s == null ? '' : s));
    const STADA = {
      engin_skyrsla: { lbl: '🔴 Engin skýrsla', bg: 'var(--red-bg)', fg: 'var(--red-dark)' },
      olesanleg:     { lbl: '🟠 Ólesanleg/dauður linkur', bg: 'var(--warn-line)', fg: 'var(--red-dark)' },
      gomul:         { lbl: '🟡 Gömul (<2025)', bg: 'var(--warn-bg)', fg: 'var(--warn)' },
      ok:            { lbl: '✅ Í lagi', bg: 'var(--green-bg)', fg: 'var(--green)' },
    };
    const pill = (k, n) => '<span style="display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:99px;font-size:12.5px;font-weight:700;background:' + STADA[k].bg + ';color:' + STADA[k].fg + '">' + STADA[k].lbl + ' · ' + n + '</span>';
    function render(d){
      const c = d.counts || {};
      $pills.innerHTML = ['engin_skyrsla','olesanleg','gomul','ok'].map(k => pill(k, c[k] || 0)).join('');
      const rows = d.rows || [];
      if (!rows.length) { $body.innerHTML = '<span style="font-size:13px;color:var(--green);font-weight:600">Allir staðir með gilda skýrslu. 🎉</span>'; return; }
      const td = 'padding:6px 10px;color:var(--ink-2)';
      // Hópa eftir rekstrarfélags-MERKI (Eignaumsjón o.fl. þvert á kt) eða
      // fjölstaða-base; stakir staðir koma á eftir hópunum.
      const isGrp = r => !!(r.rekstrarfelag && String(r.rekstrarfelag).trim()) || (r.sites_i_felagi || 0) > 1;
      const gkey = r => (r.rekstrarfelag && String(r.rekstrarfelag).trim()) || String(r.felag || '');
      const groups = [], gidx = {}, singles = [];
      rows.forEach(r => {
        if (!isGrp(r)) { singles.push(r); return; }
        const k = gkey(r);
        if (!(k in gidx)) { gidx[k] = groups.length; groups.push({ k, total: r.felag_stadir || r.sites_i_felagi || 0, rows: [] }); }
        groups[gidx[k]].rows.push(r);
      });
      const rowHtml = (r, indent) => {
        const st = STADA[r.stada] || { lbl: esc(r.stada), bg: 'var(--bg-2)', fg: 'var(--ink-2)' };
        return '<tr style="border-top:1px solid var(--bg-2)">'
          + '<td style="padding:6px 10px 6px ' + (indent ? '26px' : '10px') + ';color:var(--ink);font-weight:500">' + esc(r.felag) + '</td>'
          + '<td style="' + td + '">' + esc(r.site_nafn) + '</td>'
          + '<td style="' + td + '">' + esc(r.heimilisfang) + '</td>'
          + '<td style="padding:6px 10px;white-space:nowrap"><span style="background:' + st.bg + ';color:' + st.fg + ';font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px">' + st.lbl + '</span></td>'
          + '<td style="' + td + '">' + (r.report_year || '—') + '</td></tr>';
      };
      let bodyH = '';
      groups.forEach(g => {
        bodyH += '<tr style="border-top:1px solid var(--line);background:var(--warn-bg)"><td colspan="5" style="padding:7px 10px;color:var(--ink);font-weight:800">'
          + esc(g.k)
          + ' <span style="background:var(--warn-line);color:var(--red-dark);font-size:10.5px;font-weight:700;padding:1px 7px;border-radius:6px;white-space:nowrap">📍' + g.total + ' staðir</span>'
          + ' <span style="color:var(--warn);font-weight:600;font-size:11.5px">· ' + g.rows.length + ' vantar/gamalt</span></td></tr>'
          + g.rows.map(r => rowHtml(r, true)).join('');
      });
      bodyH += singles.map(r => rowHtml(r, false)).join('');
      $body.innerHTML = '<div style="overflow-x:auto;border:1px solid var(--line);border-radius:12px;max-height:440px;overflow-y:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px;min-width:640px">'
        + '<thead><tr>' + ['Félag','Staður','Heimilisfang','Staða','Ár'].map(x => '<th style="text-align:left;background:var(--tbl-header);color:var(--ink-2);padding:7px 10px;font-size:11px;text-transform:uppercase;white-space:nowrap;position:sticky;top:0">' + x + '</th>').join('') + '</tr></thead><tbody>'
        + bodyH
        + '</tbody></table></div>';
    }
    async function load(force){
      if (!force && window.__SKV_CACHE) { render(window.__SKV_CACHE); return; }
      $body.innerHTML = '<span style="font-size:12.5px;color:var(--muted-2)">Sæki stöðu…</span>';
      try{
        const r = await fetch('/api/skyrslu-vakt');
        const d = await r.json();
        if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
        window.__SKV_CACHE = d; render(d);
      }catch(e){ $body.innerHTML = '<span style="font-size:12.5px;color:var(--red)">Villa: ' + esc(e.message) + '</span>'; }
    }
    if ($reload) $reload.onclick = () => load(true);
    load(false);
  })();

  // ── Gleymt að skrá í þjónustu (kúnnar með skjöl en enginn staður í þjónustu) ──
  (function wireServiceGaps(){
    const $pills = document.getElementById('bk-sg-pills');
    const $body = document.getElementById('bk-sg-body');
    const $reload = document.getElementById('bk-sg-reload');
    if (!$pills || !$body) return;
    const esc = s => escapeHtml(String(s == null ? '' : s));
    const pill = (lbl, n, bg, fg) => '<span style="display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:99px;font-size:12.5px;font-weight:700;background:' + bg + ';color:' + fg + '">' + lbl + ' · ' + n + '</span>';
    function render(d){
      const c = d.counts || {};
      $pills.innerHTML = pill('🕵️ Á skrá', c.linked_total || 0, 'var(--warn-bg)', 'var(--warn)')
        + pill('📍 Á stað (bara merkja)', c.med_stad || 0, 'var(--green-bg)', 'var(--green)')
        + pill('⚠ Enginn staður', c.an_stadar || 0, 'var(--warn-line)', 'var(--red-dark)')
        + pill('🔗 Ótengd skjöl', c.unlinked || 0, 'var(--blue-bg)', 'var(--blue-deep)')
        + '<a href="/thjonusta-gloppur.html" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:99px;font-size:12.5px;font-weight:700;background:var(--ink);color:#fff;text-decoration:none">🔎 Opna sér-síðu (sannreyna)</a>';
      const rows = d.rows || [];
      if (!rows.length) { $body.innerHTML = '<span style="font-size:13px;color:var(--green);font-weight:600">Allir með skjöl eru merktir í þjónustu. 🎉</span>'; return; }
      const td = 'padding:6px 10px;color:var(--ink-2)';
      const rowHtml = (r) => {
        const onSite = r.flokkur === 'med_stad';
        const flag = onSite
          ? '<span style="background:var(--green-bg);color:var(--green);font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px">📍 ' + (r.lifandi_stadir || 0) + ' staður</span>'
          : '<span style="background:var(--warn-line);color:var(--red-dark);font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px">⚠ enginn staður</span>';
        const act = onSite
          ? '<button class="btn" data-sg-mark="' + r.base_id + '" style="padding:4px 10px;font-size:12px">✓ Merkja í þjónustu</button>'
          : '<span style="font-size:11px;color:var(--muted-2)">→ Skýrslu-stöð</span>';
        return '<tr style="border-top:1px solid var(--bg-2)" data-sg-row="' + r.base_id + '">'
          + '<td style="padding:6px 10px;color:var(--ink);font-weight:500">' + esc(r.nafn || ('kt ' + (r.kennitala || '—'))) + (r.rekstrarfelag ? (' <span style="font-size:10.5px;color:var(--blue-deep)">· ' + esc(r.rekstrarfelag) + '</span>') : '') + '</td>'
          + '<td style="' + td + ';white-space:nowrap">' + esc(r.kennitala || '') + '</td>'
          + '<td style="' + td + ';text-align:center">' + (r.skyrslur || 0) + '</td>'
          + '<td style="' + td + ';text-align:center">' + (r.samningar || 0) + '</td>'
          + '<td style="' + td + ';text-align:center">' + (r.nyjasta_ar || '—') + '</td>'
          + '<td style="padding:6px 10px;white-space:nowrap">' + flag + '</td>'
          + '<td style="padding:6px 10px;white-space:nowrap">' + act + '</td></tr>';
      };
      $body.innerHTML = '<div style="overflow-x:auto;border:1px solid var(--line);border-radius:12px;max-height:440px;overflow-y:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px;min-width:680px">'
        + '<thead><tr>' + ['Fyrirtæki','Kt','Skýrslur','Samn.','Nýjast','Staða',''].map(x => '<th style="text-align:left;background:var(--tbl-header);color:var(--ink-2);padding:7px 10px;font-size:11px;text-transform:uppercase;white-space:nowrap;position:sticky;top:0">' + x + '</th>').join('') + '</tr></thead><tbody>'
        + rows.map(rowHtml).join('')
        + '</tbody></table></div>';
      $body.querySelectorAll('[data-sg-mark]').forEach(b => b.addEventListener('click', () => markService(b)));
    }
    async function markService(btn){
      const baseId = btn.getAttribute('data-sg-mark');
      btn.disabled = true; btn.textContent = '… merki';
      try{
        const r = await fetch('/api/service-gaps', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ action:'mark-service', base_id: Number(baseId) }) });
        const d = await r.json();
        if (!r.ok || !d.ok) throw new Error(d.error || ('HTTP ' + r.status));
        const tr = $body.querySelector('[data-sg-row="' + baseId + '"]');
        if (tr) { tr.style.opacity = '.45'; tr.querySelector('[data-sg-mark]').outerHTML = '<span style="font-size:12px;color:var(--green);font-weight:700">✓ Merkt (' + d.updated + ')</span>'; }
        window.__SG_CACHE = null;
      }catch(e){ btn.disabled = false; btn.textContent = '✗ ' + (e.message || 'villa'); }
    }
    async function load(force){
      if (!force && window.__SG_CACHE) { render(window.__SG_CACHE); return; }
      $body.innerHTML = '<span style="font-size:12.5px;color:var(--muted-2)">Sæki stöðu…</span>';
      try{
        const r = await fetch('/api/service-gaps');
        const d = await r.json();
        if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
        window.__SG_CACHE = d; render(d);
      }catch(e){ $body.innerHTML = '<span style="font-size:12.5px;color:var(--red)">Villa: ' + esc(e.message) + '</span>'; }
    }
    if ($reload) $reload.onclick = () => load(true);
    load(false);
  })();

  (function wireKtSamraeming(){
    const $open = document.getElementById('bk-ks-open');
    const $status = document.getElementById('bk-ks-status');
    const $panel = document.getElementById('bk-ks-panel');
    if (!$open) return;
    const esc = s => escapeHtml(String(s == null ? '' : s));
    const nf = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    let DATA = null, tab = 'ktless';
    async function post(action, payload){
      const r = await fetch('/api/kt-samraeming', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(Object.assign({ action }, payload)) });
      const d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status)); return d;
    }
    const tile = (n, lbl, c) => '<div style="background:#fff;border:1px solid var(--line);border-radius:10px;padding:9px 12px;min-width:96px"><div style="font-size:18px;font-weight:800;color:' + (c || 'var(--ink)') + '">' + nf(n) + '</div><div style="font-size:11px;color:var(--muted)">' + lbl + '</div></div>';
    const tabBtn = (t, lbl) => '<button class="_ks-tab" data-t="' + t + '" style="background:none;border:0;border-bottom:2.5px solid ' + (tab === t ? 'var(--blue-deep)' : 'transparent') + ';font:inherit;font-size:14px;font-weight:650;color:' + (tab === t ? 'var(--ink)' : 'var(--muted-2)') + ';padding:8px 6px;cursor:pointer;margin-bottom:-1px">' + lbl + '</button>';
    const th = xs => '<thead><tr>' + xs.map(x => '<th style="text-align:left;background:var(--tbl-header);color:var(--ink-2);padding:7px 10px;font-size:11px;text-transform:uppercase;white-space:nowrap">' + x + '</th></tr>'.replace('</tr>', '')).join('') + '</tr></thead>';
    const wrap = inner => '<div style="overflow-x:auto;border:1px solid var(--line);border-radius:12px"><table style="width:100%;border-collapse:collapse;font-size:12.5px;min-width:620px">' + inner + '</table></div>';
    const btn = (cls, txt, extra) => '<button class="' + cls + '" ' + (extra || '') + ' style="font:inherit;font-size:12px;font-weight:600;padding:5px 10px;border-radius:8px;border:1px solid var(--edge);background:#fff;color:var(--ink-2);cursor:pointer">' + txt + '</button>';

    function render(){
      const s = DATA.sum;
      let h = '<div style="display:flex;gap:8px;margin:14px 0 12px;flex-wrap:wrap">' +
        tile(s.ktless, 'fyrirtæki án kt', 'var(--warn)') + tile(s.multiloc_groups, 'fjölstaða-kt', 'var(--ink)') +
        tile(s.multiloc_extra, 'auka-staðir', 'var(--muted)') + tile(s.vidsk_unlinked, 'vidsk. ótengd', 'var(--warn)') + '</div>';
      h += '<div style="display:flex;gap:10px;border-bottom:1px solid var(--line);margin-bottom:12px;flex-wrap:wrap">' +
        tabBtn('ktless', '🏢 Án kt (' + DATA.ktless.length + ')') + tabBtn('multi', '📍 Fjölstaðir (' + DATA.multiloc.length + ')') +
        tabBtn('vidsk', '👤 Viðskiptavinir (' + (DATA.vidsk.unlinked.length + DATA.vidsk.no_kt.length) + ')') + '</div>';
      h += tab === 'ktless' ? renderKtless() : tab === 'multi' ? renderMulti() : renderVidsk();
      $panel.innerHTML = h; wire();
    }
    function renderKtless(){
      if (!DATA.ktless.length) return empty('Öll fyrirtæki með kt eru þegar tengd. 🎉');
      let h = '<div style="font-size:12px;color:var(--muted-2);margin-bottom:6px">Sláðu inn kt → fyrirtækið tengist (eða býr til) base-röð sjálfkrafa.</div>' +
        wrap(th(['Nafn', 'Heimilisfang', 'Þjónusta', 'Kennitala']) + '<tbody>' + DATA.ktless.slice(0, 300).map(f =>
          '<tr data-id="' + f.id + '"><td style="padding:6px 10px;font-weight:600;color:var(--ink)">' + esc(f.nafn) + '</td><td style="padding:6px 10px;color:var(--ink-2)">' + esc(f.heimilisfang) + '</td><td style="padding:6px 10px">' + (f.er_i_thjonustu ? '🟢' : '—') +
          '</td><td style="padding:6px 10px;white-space:nowrap"><input class="_ks-kt" placeholder="000000-0000" style="width:120px;border:1px solid var(--edge);border-radius:7px;padding:5px 8px;font:inherit;font-size:12px"> ' + btn('_ks-setkt btn', 'Setja') + '</td></tr>'
        ).join('') + '</tbody>');
      return h;
    }
    function renderMulti(){
      if (!DATA.multiloc.length) return empty('Engin fjölstaða-kt.');
      return '<div style="font-size:12px;color:var(--muted-2);margin-bottom:10px">Rekstrarfélög með marga staði. <b>Aldrei sameina/eyða</b> — bara lagfæra nafn/heimilisfang eða merkja stað sem þarf skoðun.</div>' +
        DATA.multiloc.map(g => {
          const warn = g.same_address ? '<span style="background:var(--warn-bg);color:var(--warn);font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;margin-left:8px">⚠ 2+ staðir á sama heimilisfangi</span>' : '';
          return '<div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:10px"><div style="font-weight:700;color:var(--ink)">' + esc(g.base_nafn) + ' <span style="color:var(--muted-2);font-weight:500;font-family:monospace;font-size:12px">' + esc(g.kt) + '</span> <span style="color:var(--muted);font-weight:500">· ' + g.site_count + ' staðir</span>' + warn + '</div>' +
            '<div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">' + g.sites.map(sst =>
              '<div data-id="' + sst.id + '" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 8px;background:var(--tbl-header);border-radius:8px"><span style="flex:1;min-width:200px"><b>' + esc(sst.nafn) + '</b> <span style="color:var(--muted)">— ' + esc(sst.heimilisfang || 'ekkert heimilisfang') + '</span>' + (sst.er_i_thjonustu ? ' 🟢' : '') + (sst.banner_note ? ' <span style="color:var(--warn)">📝 ' + esc(sst.banner_note) + '</span>' : '') + '</span>' +
              btn('_ks-relabel btn', '✏️ Lagfæra') + ' ' + btn('_ks-flag btn', '🏷 Merkja') + '</div>'
            ).join('') + '</div></div>';
        }).join('');
    }
    function renderVidsk(){
      const u = DATA.vidsk.unlinked, nk = DATA.vidsk.no_kt;
      let h = '';
      h += '<div style="font-size:13px;font-weight:700;color:var(--ink);margin:4px 0 6px">Ótengd (með kt) — ' + u.length + '</div>';
      h += u.length ? wrap(th(['Nafn', 'Kennitala', 'Í base?', '']) + '<tbody>' + u.slice(0, 300).map(v =>
        '<tr data-id="' + v.id + '" data-kt="' + esc(v.kennitala) + '" data-nafn="' + esc(v.nafn) + '"><td style="padding:6px 10px;font-weight:600">' + esc(v.nafn) + '</td><td style="padding:6px 10px;font-family:monospace">' + esc(v.kennitala) + '</td><td style="padding:6px 10px">' + (v.in_base ? '🟢 já' : '🟡 vantar') + '</td><td style="padding:6px 10px">' + btn('_ks-vlink btn', '🔗 Tengja') + '</td></tr>'
      ).join('') + '</tbody>') : empty('Allir tengdir.');
      if (nk.length) h += '<div style="font-size:13px;font-weight:700;color:var(--ink);margin:14px 0 6px">Án kt — ' + nk.length + ' <span style="font-weight:500;color:var(--muted-2)">(þarf kt annars staðar áður en hægt er að tengja)</span></div>' +
        wrap(th(['id', 'Nafn']) + '<tbody>' + nk.slice(0, 200).map(v => '<tr><td style="padding:6px 10px;color:var(--muted-2);font-family:monospace">' + v.id + '</td><td style="padding:6px 10px">' + esc(v.nafn) + '</td></tr>').join('') + '</tbody>');
      return h;
    }
    const empty = m => '<div style="padding:20px;text-align:center;color:var(--muted-2);font-size:13px">' + m + '</div>';

    function wire(){
      $panel.querySelectorAll('._ks-tab').forEach(b => b.onclick = () => { tab = b.dataset.t; render(); });
      $panel.querySelectorAll('._ks-setkt').forEach(b => b.onclick = async () => {
        const tr = b.closest('[data-id]'); const kt = tr.querySelector('._ks-kt').value.trim();
        if (kt.replace(/\D/g,'').length !== 10) { alert('Kennitala verður að vera 10 tölustafir.'); return; }
        b.disabled = true; b.textContent = '…';
        try { await post('set-kt', { id: tr.dataset.id, kennitala: kt }); tr.style.opacity = .4; tr.querySelector('td:last-child').innerHTML = '<span style="color:var(--green);font-weight:700">✓ tengt</span>'; DATA.sum.ktless--; }
        catch (e) { alert('Villa: ' + e.message); b.disabled = false; b.textContent = 'Setja'; }
      });
      $panel.querySelectorAll('._ks-relabel').forEach(b => b.onclick = async () => {
        const row = b.closest('[data-id]');
        const nafn = prompt('Nýtt nafn (skildu eftir óbreytt til að sleppa):', row.querySelector('b').textContent) ; if (nafn === null) return;
        const heim = prompt('Nýtt heimilisfang:', ''); if (heim === null) return;
        try { await post('relabel', { id: row.dataset.id, nafn, heimilisfang: heim }); alert('Vistað. Endurhladdu til að sjá uppfært.'); }
        catch (e) { alert('Villa: ' + e.message); }
      });
      $panel.querySelectorAll('._ks-flag').forEach(b => b.onclick = async () => {
        const row = b.closest('[data-id]'); const note = prompt('Minnispunktur / ástæða skoðunar (tómt = hreinsa):', ''); if (note === null) return;
        try { await post('flag-note', { id: row.dataset.id, note }); b.textContent = note.trim() ? '🏷 Merkt' : '🏷 Merkja'; }
        catch (e) { alert('Villa: ' + e.message); }
      });
      $panel.querySelectorAll('._ks-vlink').forEach(b => b.onclick = async () => {
        const tr = b.closest('[data-id]'); b.disabled = true; b.textContent = '…';
        try { const base = await post('create-base', { kennitala: tr.dataset.kt, nafn: tr.dataset.nafn }); await post('link-base', { table: 'vidskiptavinir', id: tr.dataset.id, customer_base_id: base.base.id }); tr.style.opacity = .4; tr.querySelector('td:last-child').innerHTML = '<span style="color:var(--green);font-weight:700">✓ tengt</span>'; }
        catch (e) { alert('Villa: ' + e.message); b.disabled = false; b.textContent = '🔗 Tengja'; }
      });
    }
    async function load(){
      $open.disabled = true; $status.textContent = 'Sæki gögn…';
      try { const r = await fetch('/api/kt-samraeming'); const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status)); DATA = d; $status.textContent = ''; render(); }
      catch (e) { $status.textContent = 'Villa: ' + (e.message || e); }
      finally { $open.disabled = false; }
    }
    $open.onclick = () => { if (DATA) { $panel.innerHTML ? ($panel.innerHTML = '') : render(); } else load(); };
  })();

  // ── 🧽 Hreinsi-borð: safe batch reconnect of customer_documents → spine ────────
  (function wireHreinsiBord(){
    const $open = document.getElementById('bk-hb-open');
    const $status = document.getElementById('bk-hb-status');
    const $panel = document.getElementById('bk-hb-panel');
    if (!$open) return;
    const esc = s => escapeHtml(String(s == null ? '' : s));
    const nf = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    let DATA = null;
    const BUCKETS = [
      { k: 'reconnect',    ic: '🔗', title: 'Tengja skjöl við stað', desc: 'Vantar fyrirtaeki_id · kt í nótu bendir á EITT lifandi fyrirtæki.', cols: ['Skjal', 'kt', 'Ár', '→ Fyrirtæki'], row: r => [r.name, r.kt, r.year || '—', r.fyrirtaeki_nafn] },
      { k: 'base_link',    ic: '🧬', title: 'Tengja við base', desc: 'Vantar customer_base_id · kt er þegar til í customers_base.', cols: ['Skjal', 'kt', 'Ár', '→ Base'], row: r => [r.name, r.kt, r.year || '—', r.base_nafn] },
      { k: 'base_missing', ic: '🆕', title: 'Búa til base + tengja', desc: 'kt í nótu er EKKI til í customers_base → býr til nýja base-röð og tengir.', cols: ['Skjal', 'kt', 'Ár'], row: r => [r.name, r.kt, r.year || '—'] },
      { k: 'deleted_ptr',  ic: '♻️', title: 'Endurbeina af eyddu fyrirtæki', desc: 'Skjal bendir á soft-eytt fyrirtæki → færist á lifandi systur-stað (eða losað, base helst).', cols: ['Skjal', 'Frá (eytt)', '→ Til'], row: r => [r.name, r.from_nafn, r.to_nafn || '(losað)'] },
      { k: 'dangling',     ic: '🧹', title: 'Hreinsa dauða vísun', desc: 'fyrirtaeki_id bendir á röð sem er ekki til → losað.', cols: ['Skjal', 'fyrirtaeki_id'], row: r => [r.name, r.fyrirtaeki_id] },
      { k: 'bad_year',     ic: '📅', title: 'Ómöguleg ár', desc: 'Ár utan 2005…næsta ár. Reikningur/skýrsla verður að hafa ár (CHECK-regla) → lagfærist handvirkt í Skýrslu-stöð.', manual: true, cols: ['Skjal', 'Ár'], row: r => [r.name, r.year] },
      { k: 'reconnect_conflict', ic: '⚠️', title: 'Misvísandi kt (tvö kt í nótu)', desc: 'Skjal með base á einu kt en nótan nefnir annað kt → tengist EKKI sjálfkrafa. Yfirfarist handvirkt í Skýrslu-stöð.', manual: true, cols: ['Skjal', 'Base kt', 'Nótu kt'], row: r => [r.name, r.base_kt, r.notes_kt] },
      { k: 'bad_kt', ic: '🚫', title: 'Gallað kt í nótu', desc: 'Kt-ið í nótunni er ekki gilt (t.d. skekkt/skrumskælt) → engin base búin til. Yfirfarist handvirkt í Skýrslu-stöð.', manual: true, cols: ['Skjal', 'Kt (gallað)', 'Ár'], row: r => [r.name, r.kt, r.year || '—'] },
    ];
    function render(){
      const s = DATA.sum;
      let h = '<div style="margin:14px 0 10px;font-size:12.5px;color:var(--muted)">' + nf(s.docs) + ' skjöl alls · rugluð „uttekt-master" nöfn (' + '~970' + ') fara í <b>Skýrslu-stöð</b> (nafn ekki treyst). Fjölstaða-kt skjöl (' + nf(s.reconnect_many) + ') þurfa handvirkt staðaval.</div>';
      h += BUCKETS.map(b => {
        const list = DATA.buckets[b.k] || [];
        const open = !!expanded[b.k];
        let c = '<div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:10px">' +
          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span style="font-size:18px">' + b.ic + '</span><div style="flex:1;min-width:200px"><div style="font-weight:700;color:var(--ink)">' + b.title + ' <span style="color:var(--blue-deep)">' + nf(list.length) + '</span></div><div style="font-size:12px;color:var(--muted)">' + b.desc + '</div></div>' +
          (list.length ? btn('_hb-see', open ? 'Fela' : '👁 Skoða', b.k) + (b.manual ? ' <span style="color:var(--warn);font-size:12px;font-weight:600">→ Skýrslu-stöð</span>' : ' ' + btn('_hb-run', '▶️ Keyra ' + nf(list.length), b.k, 'var(--green)')) : '<span style="color:var(--muted-2);font-size:13px">ekkert</span>') + '</div>';
        if (open && list.length) {
          c += '<div style="overflow-x:auto;margin-top:10px;border:1px solid var(--bg-2);border-radius:10px"><table style="width:100%;border-collapse:collapse;font-size:12px;min-width:520px"><thead><tr>' +
            b.cols.map(x => '<th style="text-align:left;background:var(--tbl-header);color:var(--ink-2);padding:6px 9px;font-size:10.5px;text-transform:uppercase">' + x + '</th>').join('') + '</tr></thead><tbody>' +
            list.slice(0, 60).map(r => '<tr>' + b.row(r).map((v, i) => '<td style="padding:5px 9px;' + (i === 0 ? 'color:var(--ink-2)' : 'color:var(--ink);font-weight:600') + '">' + esc(v) + '</td>').join('') + '</tr>').join('') +
            '</tbody></table>' + (list.length > 60 ? '<div style="padding:6px 9px;color:var(--muted-2);font-size:11px">…sýni 60 af ' + nf(list.length) + '</div>' : '') + '</div>';
        }
        return c + '</div>';
      }).join('');
      $panel.innerHTML = h; wire();
    }
    const expanded = {};
    const btn = (cls, txt, k, col) => '<button class="' + cls + '" data-k="' + k + '" style="font:inherit;font-size:12px;font-weight:600;padding:6px 11px;border-radius:8px;border:1px solid ' + (col ? col : 'var(--edge)') + ';background:' + (col ? col : '#fff') + ';color:' + (col ? '#fff' : 'var(--ink-2)') + ';cursor:pointer">' + txt + '</button>';
    function wire(){
      $panel.querySelectorAll('._hb-see').forEach(b => b.onclick = () => { expanded[b.dataset.k] = !expanded[b.dataset.k]; render(); });
      $panel.querySelectorAll('._hb-run').forEach(b => b.onclick = async () => {
        const k = b.dataset.k; const list = DATA.buckets[k] || []; const meta = BUCKETS.find(x => x.k === k);
        if (!confirm('Keyra „' + meta.title + '" á ' + list.length + ' skjöl? Þetta skrifar í gagnagrunninn (viðbætandi, engin eyðing).')) return;
        b.disabled = true;
        // Chunk so a big batch doesn't time out one function call (~each row is a PATCH).
        const ids = list.map(x => x.id); let applied = 0, failed = 0;
        try {
          for (let i = 0; i < ids.length; i += 50) {
            b.textContent = '…keyri ' + Math.min(i + 50, ids.length) + '/' + ids.length;
            const d = await post('apply', { bucket: k, ids: ids.slice(i, i + 50) });
            applied += (d.applied || 0); failed += (d.failed || 0);
          }
          $status.textContent = '✓ ' + applied + ' unnin' + (failed ? ' · ' + failed + ' sleppt' : '');
          await load();
        } catch (e) { alert('Villa: ' + e.message); b.disabled = false; }
      });
    }
    async function post(action, payload){
      const r = await fetch('/api/hreinsi-bord', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(Object.assign({ action }, payload)) });
      const d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status)); return d;
    }
    async function load(){
      $open.disabled = true; $status.textContent = 'Reikna forskoðun…';
      try { const r = await fetch('/api/hreinsi-bord'); const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status)); DATA = d; $status.textContent = ''; render(); }
      catch (e) { $status.textContent = 'Villa: ' + (e.message || e); }
      finally { $open.disabled = false; }
    }
    $open.onclick = () => { if (DATA) { $panel.innerHTML ? ($panel.innerHTML = '') : render(); } else load(); };
  })();

  // ── 🔗 Dauðir skjala-linkar: relink drive_file_id to the master folders ────────
  (function wireRelinkDocs(){
    const $reik = document.getElementById('bk-rl-reik');
    const $skyr = document.getElementById('bk-rl-skyr');
    const $dry = document.getElementById('bk-rl-dry');
    const $run = document.getElementById('bk-rl-run');
    const $status = document.getElementById('bk-rl-status');
    const $results = document.getElementById('bk-rl-results');
    if (!$dry) return;
    const nf = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const esc = s => escapeHtml(String(s == null ? '' : s));

    function qs(){
      return '?reikningar=' + encodeURIComponent(($reik.value||'').trim()) +
             '&skyrslur=' + encodeURIComponent(($skyr.value||'').trim());
    }
    function byTypeStr(o){ o = o || {}; const k = Object.keys(o); return k.length ? k.map(t => esc(t)+': '+nf(o[t])).join(' · ') : '—'; }

    let LAST = null;
    const dtLbl = t => t === 'uttektarskyrsla' ? '📄 skýrsla' : (t === 'reikningur' ? '🧾 reikn.' : (t === 'samningur' ? '📝 samn.' : t));

    // Einn listi (óviss EÐA fannst-ekki): raðir grúppaðar eftir fyrirtæki, hver
    // með stað+ár, dauðum link og smellanlegum master-skrám (velja rétta).
    function listHtml(items, kind){
      if (!items || !items.length) return '<div style="color:var(--muted-2);font-size:13px;padding:8px 2px">ekkert</div>';
      return items.map(it => {
        const cands = (it.candidates || []);
        const candHtml = cands.length
          ? cands.map(c => '<span style="display:inline-flex;align-items:center;gap:5px;margin:3px 6px 0 0;padding:3px 7px;border:1px solid var(--line);border-radius:8px;font-size:11.5px;background:var(--tbl-header)">' +
              '<a href="/api/skjal?id=' + encodeURIComponent(c.id) + '" target="_blank" rel="noopener" style="color:var(--blue-deep);text-decoration:none;max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">📄 ' + esc(c.name) + '</a>' +
              '<button class="_rl-pick" data-id="' + esc(it.id) + '" data-fid="' + esc(c.id) + '" style="font:inherit;font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;border:1px solid var(--green);background:var(--green);color:#fff;cursor:pointer">✓ Velja</button></span>').join('')
          : '<span style="color:var(--muted-2);font-size:11.5px">engin master-skrá fannst — skráin þarf að komast í master-möppuna fyrst (eða þetta er samningur úr annarri möppu)</span>';
        return '<div data-row="' + esc(it.id) + '" style="border:1px solid var(--bg-2);border-radius:10px;padding:8px 11px;margin-bottom:7px">' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:baseline">' +
            '<b style="color:var(--ink)">' + esc(it.base_nafn) + '</b>' +
            (it.site_nafn ? '<span style="color:var(--ink-2);font-size:12.5px">· ' + esc(it.site_nafn) + '</span>' : '<span style="color:var(--warn);font-size:12px">· (enginn staður valinn)</span>') +
            (it.site_addr ? '<span style="color:var(--muted-2);font-size:12px">· ' + esc(it.site_addr) + '</span>' : '') +
            '<span style="margin-left:auto;font-size:11.5px;color:var(--muted)">' + dtLbl(it.doc_type) + (it.year ? ' · ' + esc(it.year) : '') + '</span>' +
          '</div>' +
          '<div style="margin-top:5px">' + candHtml + '</div>' +
        '</div>';
      }).join('');
    }

    function section(id, ic, title, items, note){
      const n = (items||[]).length;
      return '<div style="margin-top:14px"><div style="font-weight:800;color:var(--ink);margin-bottom:2px">' + ic + ' ' + title + ' <span style="color:var(--blue-deep)">' + nf(n) + '</span></div>' +
        (note ? '<div style="font-size:11.5px;color:var(--muted-2);margin-bottom:8px">' + note + '</div>' : '') +
        '<div id="' + id + '" style="max-height:520px;overflow:auto">' + listHtml(items) + '</div></div>';
    }

    function renderSummary(d, applied){
      LAST = d;
      const s = d.summary || {};
      const card = (ic, lbl, n, col, sub) =>
        '<div style="border:1px solid var(--line);border-radius:12px;padding:11px 14px;min-width:150px;flex:1">' +
        '<div style="font-size:12px;color:var(--muted)">' + ic + ' ' + lbl + '</div>' +
        '<div style="font-size:22px;font-weight:800;color:' + col + '">' + nf(n||0) + '</div>' +
        (sub ? '<div style="font-size:11px;color:var(--muted-2);margin-top:2px">' + sub + '</div>' : '') + '</div>';
      let h = '';
      if (applied) h += '<div style="margin:12px 0 8px;padding:9px 12px;background:var(--green-bg);border:1px solid var(--green-line);border-radius:10px;color:var(--green);font-weight:700">✓ ' + nf(d.relinked||0) + ' dauðir linkar endurtengdir · ' + nf(d.flagged_dups||0) + ' tvítök merkt (is_duplicate)</div>';
      h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">' +
        card('🔗', applied ? 'Endurtengt' : 'Til að endurtengja', applied ? d.relinked : s.relink_count, 'var(--green)') +
        card('⚠️', 'Tvítök (árekstrar)', s.collision_count, 'var(--warn)', byTypeStr(s.collision_by_type)) +
        card('❓', 'Óviss (margir möguleikar)', s.ambiguous_count, 'var(--blue-deep)', byTypeStr(s.ambiguous_by_type)) +
        card('🚫', 'Fannst ekki í master', s.unmatched_count, 'var(--muted)', byTypeStr(s.unmatched_by_type)) +
        (s.site_fix_count ? card('🎯', applied ? 'Fest á stað (#id)' : 'Fest á stað (#id)', applied ? d.site_fixed : s.site_fix_count, 'var(--blue)', 'úr #id í skráarheiti → réttur staður') : '') +
        '</div>' +
        '<div style="font-size:11.5px;color:var(--muted-2);margin-top:8px">Master-skrár: 🧾 ' + nf((s.master_files||{}).reikningar||0) + ' reikningar · 📄 ' + nf((s.master_files||{}).skyrslur||0) + ' skýrslur · ' + nf(s.docs_with_fileid||0) + ' skjöl með link · ' + nf(s.ok_already_in_master||0) + ' þegar í lagi.</div>';
      // Handvirki listinn — sést aðeins eftir Greina (dry skilar honum)
      if (d.ambiguous || d.unmatched) {
        h += section('bk-rl-amb', '❓', 'Óviss — veldu rétta skrá', d.ambiguous,
          'Fleiri en ein master-skrá koma til greina (fjölstaða-rekstrarfélög). Opnaðu PDF-in og smelltu „✓ Velja" á þeirri réttu — hún tengist strax.');
        h += section('bk-rl-unm', '🚫', 'Fannst ekki í master', d.unmatched,
          'Engin master-skrá fannst (mest samningar úr annarri möppu, eða skrá sem á eftir að komast í master). Þessar sjást fyrir kúnnann en linkurinn virkar ekki fyrr en skráin er komin í master.');
      }
      $results.innerHTML = h;
      wirePicks();
    }

    function wirePicks(){
      $results.querySelectorAll('._rl-pick').forEach(b => b.onclick = async () => {
        const id = b.dataset.id, fid = b.dataset.fid;
        b.disabled = true; b.textContent = '…';
        try {
          const r = await fetch('/api/relink-docs', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ action:'set', id, drive_file_id: fid }) });
          const d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
          const row = $results.querySelector('[data-row="' + id + '"]');
          if (row) { row.style.background = 'var(--green-bg)'; row.style.borderColor = 'var(--green-line)'; row.querySelector('div:last-child').innerHTML = '<span style="color:var(--green);font-weight:700;font-size:12.5px">✓ tengt við rétta skrá</span>'; }
        } catch (e) { alert('Villa: ' + (e.message || e)); b.disabled = false; b.textContent = '✓ Velja'; }
      });
    }

    async function go(apply){
      $dry.disabled = true; $run.disabled = true;
      $status.textContent = apply ? 'Endurtengi + merki tvítök…' : 'Greini master-möppurnar…';
      try {
        const url = '/api/relink-docs' + qs() + (apply ? '&apply=1&flagdups=1' : '&dry=1');
        const r = await fetch(url);
        const d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
        renderSummary(d, apply);
        $status.textContent = apply ? '✓ búið' : '';
      } catch (e) { $status.textContent = 'Villa: ' + (e.message || e); }
      finally { $dry.disabled = false; $run.disabled = false; }
    }
    $dry.onclick = () => go(false);
    $run.onclick = () => { if (confirm('Endurtengja dauða skjala-linka við master-möppurnar og merkja árekstra sem tvítök (is_duplicate)?\n\nViðbætandi + afturkræft — engin skrá er eydd.')) go(true); };

    // ── 🌐 Drive-víð leit — HLUTI Í EINU (2026-07-17, ósk Agnars: „bæta inn
    // möguleikunum að taka einhvern hluta í einu"). Notar ?wide=1&limit&offset
    // á endapunktinum; framvindan (offset per tegund) geymist í localStorage
    // (bh_relink_wide) svo „næsti hluti" heldur áfram þar sem frá var horfið.
    (function wireWideChunks(){
      const $t = document.getElementById('bk-rlw-type');
      const $n = document.getElementById('bk-rlw-n');
      const $wd = document.getElementById('bk-rlw-dry');
      const $wr = document.getElementById('bk-rlw-run');
      const $rst = document.getElementById('bk-rlw-reset');
      const $st = document.getElementById('bk-rlw-status');
      if (!$wd) return;
      const prog = () => { try { return JSON.parse(localStorage.getItem('bh_relink_wide') || '{}'); } catch(_) { return {}; } };
      const setProg = (p) => { try { localStorage.setItem('bh_relink_wide', JSON.stringify(p)); } catch(_) {} };
      const showOff = () => { const o = prog()[$t.value] || 0; $st.textContent = 'næst frá nr. ' + o; };
      $t.onchange = showOff; showOff();
      $rst.onclick = () => { const p = prog(); p[$t.value] = 0; setProg(p); showOff(); };
      async function chunk(apply){
        $wd.disabled = $wr.disabled = true;
        const type = $t.value, limit = +$n.value, offset = prog()[type] || 0;
        $st.textContent = (apply ? '⚡ keyri ' : '👁 skoða ') + (offset+1) + '–' + (offset+limit) + '…';
        try {
          const url = '/api/relink-docs' + qs() + '&wide=1&type=' + type + '&limit=' + limit + '&offset=' + offset + (apply ? '&apply=1' : '');
          const r = await fetch(url);
          const d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
          const p = prog(); p[type] = Math.min(offset + limit, d.pool_total || (offset + limit)); setProg(p);
          const done = (p[type] >= (d.pool_total || 0));
          $st.textContent = '✓ ' + (d.returned||0) + ' skoðuð · ' + (d.alive||0) + ' virk · ' + (apply ? ((d.applied||0) + ' löguð · ') : '') + p[type] + '/' + nf(d.pool_total||0) + (done ? ' — BÚIÐ (↺ til að byrja aftur)' : '');
          // birta niðurstöðurnar með Velja-tökkum (sama listHtml og óviss-listinn)
          const items = (d.results||[]).filter(x => !x.alive).map(x => ({ id:x.id, base_nafn:x.base_nafn, site_addr:x.site_addr, doc_type:type, year:x.year, candidates:(x.candidates||[]).map(c=>({id:c.id,name:c.name + (c.score!=null?('  ['+(c.why||[]).join('+')+']'):'')})), }));
          $results.innerHTML = section('bk-rlw-list', '🌐', 'Drive-víð leit — hluti ' + (offset+1) + '–' + (offset+(d.returned||0)), items,
            (apply ? nf(d.applied||0) + ' öruggar samsvaranir voru lagaðar sjálfkrafa. ' : '') + 'Smelltu „✓ Velja" á réttu skránni fyrir hin.');
          wirePicks();
        } catch (e) { $st.textContent = 'Villa: ' + (e.message || e); }
        finally { $wd.disabled = $wr.disabled = false; }
      }
      $wd.onclick = () => chunk(false);
      $wr.onclick = () => chunk(true);
    })();
  })();

  // ── Editable customer match: change / mark-wrong the auto-linked company ───
  let _custList = null, _custMap = null;
  async function ensureCustomers(){
    if (_custList) return _custList;
    try { const r = await fetch('/api/reikningar-read?customers=1'); const d = await r.json(); _custList = d.customers || []; }
    catch(e){ _custList = []; }
    _custMap = {};
    let dl = document.getElementById('bk-customers');
    if (!dl) { dl = document.createElement('datalist'); dl.id = 'bk-customers'; $view.appendChild(dl); }
    dl.innerHTML = _custList.map(c => { const v = c.nafn + (c.kennitala ? (' — ' + c.kennitala) : ''); _custMap[v.toLowerCase()] = c; return '<option value="' + escapeAttr(v) + '">'; }).join('');
    return _custList;
  }
  const rkRowByFid = fid => rkRows.find(x => String(x.fileId) === String(fid));
  async function setMatch(fid, base){
    const a = rkRowByFid(fid); if (!a) return;
    const r = await fetch('/api/reikningar-read', { method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ drive_file_id: fid, customer_base_id: base ? base.id : null,
        customer_name: base ? base.nafn : (a.company || ''), invoice_number: a.invoice_number,
        doc_date: a.date, year: a.year, total: a.total, kredit: a.kredit }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
    a.base_id = base ? base.id : null; a.base_name = base ? base.nafn : null;
  }
  if ($rkResults && !$rkResults._matchWired) { $rkResults._matchWired = true;
    $rkResults.addEventListener('click', async (e) => {
      const editA = e.target.closest('._rk-edit');
      const wrongA = e.target.closest('._rk-wrong');
      const saveB = e.target.closest('._rk-save');
      const cancelB = e.target.closest('._rk-cancel');
      const createA = e.target.closest('._rk-create');
      if (editA) { e.preventDefault(); const fid = editA.dataset.fid; const c = editA.closest('._rk-cust'); if (!c) return;
        await ensureCustomers(); c.dataset.prev = c.innerHTML;
        c.innerHTML = '<input class="_rk-pick" list="bk-customers" placeholder="Leita að fyrirtæki…" style="padding:4px 6px;border:1px solid var(--edge);border-radius:6px;font:inherit;font-size:12px;width:210px">'
          + ' <button class="_rk-save btn" data-fid="' + escapeAttr(fid) + '" style="font-size:11px;padding:2px 8px">Vista</button>'
          + ' <button class="_rk-cancel btn" style="font-size:11px;padding:2px 8px">Hætta</button>';
        const inp = c.querySelector('._rk-pick'); if (inp) inp.focus(); return; }
      if (cancelB) { e.preventDefault(); const c = cancelB.closest('._rk-cust'); if (c && c.dataset.prev != null) c.innerHTML = c.dataset.prev; return; }
      if (saveB) { e.preventDefault(); const c = saveB.closest('._rk-cust'); const inp = c && c.querySelector('._rk-pick'); if (!inp) return;
        const v = (inp.value || '').trim().toLowerCase(); let cu = _custMap[v];
        if (!cu && v) cu = (_custList || []).find(x => (x.nafn || '').toLowerCase().indexOf(v) >= 0);
        if (!cu) { alert('Veldu fyrirtæki af listanum.'); return; }
        const fid = saveB.dataset.fid; saveB.disabled = true; saveB.textContent = 'Vista…';
        try { await setMatch(fid, cu); c.innerHTML = rkCustCell(rkRowByFid(fid)); }
        catch(err){ alert('Villa: ' + (err.message || err)); saveB.disabled = false; saveB.textContent = 'Vista'; } return; }
      if (wrongA) { e.preventDefault(); const fid = wrongA.dataset.fid; const c = wrongA.closest('._rk-cust');
        if (!confirm('Merkja tenginguna sem ranga (aftengja reikninginn)?')) return;
        try { await setMatch(fid, null); if (c) c.innerHTML = rkCustCell(rkRowByFid(fid)); }
        catch(err){ alert('Villa: ' + (err.message || err)); } return; }
      if (createA) { e.preventDefault(); const fid = createA.dataset.fid; const a = rkRowByFid(fid); const c = createA.closest('._rk-cust'); if (!a) return;
        if (!confirm('Stofna fyrirtæki „' + (a.company || a.kt || '') + '" (' + (a.kt || '') + ') í grunninn og tengja reikninginn?')) return;
        createA.textContent = 'Stofna…';
        try {
          const r = await fetch('/api/reikningar-read', { method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({ action:'create', kt:a.kt, customer_name:a.company, address:a.address, drive_file_id:fid, invoice_number:a.invoice_number, doc_date:a.date, year:a.year, total:a.total }) });
          const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
          a.base_id = d.base_id; a.base_name = d.nafn || a.company;
          if (c) c.innerHTML = rkCustCell(a);
          _custList = null;  // refresh picker so the new company is selectable elsewhere
        } catch(err){ alert('Villa: ' + (err.message || err)); if (c) c.innerHTML = rkCustCell(a); }
        return; }
    });
  }

  // ── Editable customer match for the Skjalalestur (doc-index) reader ────────
  const docRowByFid = fid => docRows.find(x => String(x.drive_file_id) === String(fid));
  async function setDocMatch(fid, base){
    const a = docRowByFid(fid); if (!a) return;
    const r = await fetch('/api/doc-index', { method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ action:'set-link', drive_file_id: fid, base_id: base ? base.id : null,
        doc_type: a.doc_type, year: a.year, customer_name: base ? base.nafn : (a.company || '') }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
    a.base_id = base ? base.id : null; a.base_name = base ? base.nafn : null;
  }
  if ($results && !$results._matchWired) { $results._matchWired = true;
    $results.addEventListener('click', async (e) => {
      const editA = e.target.closest('._dc-edit');
      const wrongA = e.target.closest('._dc-wrong');
      const saveB = e.target.closest('._dc-save');
      const cancelB = e.target.closest('._dc-cancel');
      const createA = e.target.closest('._dc-create');
      if (editA) { e.preventDefault(); const fid = editA.dataset.fid; const c = editA.closest('._dc-cust'); if (!c) return;
        await ensureCustomers(); c.dataset.prev = c.innerHTML;
        c.innerHTML = '<input class="_dc-pick" list="bk-customers" placeholder="Leita að fyrirtæki…" style="padding:4px 6px;border:1px solid var(--edge);border-radius:6px;font:inherit;font-size:12px;width:210px">'
          + ' <button class="_dc-save btn" data-fid="' + escapeAttr(fid) + '" style="font-size:11px;padding:2px 8px">Vista</button>'
          + ' <button class="_dc-cancel btn" style="font-size:11px;padding:2px 8px">Hætta</button>';
        const inp = c.querySelector('._dc-pick'); if (inp) inp.focus(); return; }
      if (cancelB) { e.preventDefault(); const c = cancelB.closest('._dc-cust'); if (c && c.dataset.prev != null) c.innerHTML = c.dataset.prev; return; }
      if (saveB) { e.preventDefault(); const c = saveB.closest('._dc-cust'); const inp = c && c.querySelector('._dc-pick'); if (!inp) return;
        const v = (inp.value || '').trim().toLowerCase(); let cu = _custMap[v];
        if (!cu && v) cu = (_custList || []).find(x => (x.nafn || '').toLowerCase().indexOf(v) >= 0);
        if (!cu) { alert('Veldu fyrirtæki af listanum.'); return; }
        const fid = saveB.dataset.fid; saveB.disabled = true; saveB.textContent = 'Vista…';
        try { await setDocMatch(fid, cu); c.innerHTML = docCustCell(docRowByFid(fid)); }
        catch(err){ alert('Villa: ' + (err.message || err)); saveB.disabled = false; saveB.textContent = 'Vista'; } return; }
      if (wrongA) { e.preventDefault(); const fid = wrongA.dataset.fid; const c = wrongA.closest('._dc-cust');
        if (!confirm('Merkja tenginguna sem ranga (aftengja skjalið)?')) return;
        try { await setDocMatch(fid, null); if (c) c.innerHTML = docCustCell(docRowByFid(fid)); }
        catch(err){ alert('Villa: ' + (err.message || err)); } return; }
      if (createA) { e.preventDefault(); const fid = createA.dataset.fid; const a = docRowByFid(fid); const c = createA.closest('._dc-cust'); if (!a) return;
        if (!confirm('Stofna fyrirtæki „' + (a.company || a.kt || '') + '" (' + (a.kt || '') + ') í grunninn og tengja skjalið?')) return;
        createA.textContent = 'Stofna…';
        try {
          const r = await fetch('/api/doc-index', { method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({ action:'create', kt:a.kt, customer_name:a.company, drive_file_id:fid, doc_type:a.doc_type, year:a.year }) });
          const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
          a.base_id = d.base_id; a.base_name = d.nafn || a.company;
          if (c) c.innerHTML = docCustCell(a);
          _custList = null;  // refresh picker so the new company is selectable elsewhere
        } catch(err){ alert('Villa: ' + (err.message || err)); if (c) c.innerHTML = docCustCell(a); }
        return; }
    });
  }

  async function runReikningar(dry){
    const f = driveFolderId(($rkFolder.value || '').trim());
    if (!f) { $rkResults.innerHTML = '<div class="empty">Vantar möppu-id.</div>'; return; }
    $rkRead.disabled = $rkDb.disabled = $rkSheet.disabled = true;
    rkRows = [];
    $rkResults.innerHTML = '<div class="empty">Vinnur… les reikninga í lotum, uppfærist jafnóðum.</div>';
    const acc = { dry, total: 0, scanned: 0, indexed: 0, dupSkip: 0, notInvoice: 0, errors: 0 };
    let offset = 0, guard = 0;
    try {
      do {
        $rkStatus.textContent = (dry ? 'Les… ' : 'Skrái… ') + acc.scanned + (acc.total ? '/' + acc.total : '') + ' reikninga';
        const r = await fetch('/api/reikningar-read?folder=' + encodeURIComponent(f) + '&limit=4&offset=' + offset + (dry ? '&dry=1' : ''));
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        acc.total = d.total || acc.total;
        acc.scanned += d.scanned || 0; acc.indexed += d.indexed || 0; acc.dupSkip += d.dupSkip || 0;
        acc.notInvoice += d.notInvoice || 0; acc.errors += d.errors || 0;
        rkRows = rkRows.concat(d.rows || []);
        $rkResults.innerHTML = reikningarResultsHtml(acc, rkRows);
        offset = d.nextOffset;
      } while (offset != null && ++guard < 400);
      $rkStatus.textContent = (dry ? '🔍 Lestri lokið. ' : '✓ Skráð í gagnagrunn. ') + 'Lesnir ' + rkRows.length + ' reikningar.';
      $rkSheet.disabled = rkRows.length === 0;
    } catch (e) {
      $rkResults.insertAdjacentHTML('beforeend', bkErr(e));
      $rkStatus.textContent = '';
    } finally {
      $rkRead.disabled = $rkDb.disabled = false;
      $rkSheet.disabled = rkRows.length === 0;
    }
  }

  async function writeReikningarSheet(){
    if (!rkRows.length) return;
    const f = driveFolderId(($rkFolder.value || '').trim());
    $rkSheet.disabled = true;
    const old = $rkSheet.textContent; $rkSheet.textContent = '📊 Skrifa…';
    try {
      const r = await fetch('/api/reikningar-sheet', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder: f, rows: rkRows }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
      $rkStatus.innerHTML = '✓ ' + d.rows + ' raðir í Google Sheet — '
        + '<a href="' + escapeAttr(d.url) + '" target="_blank" rel="noopener" style="color:var(--blue-deep);font-weight:700">opna yfirlit ↗</a>'
        + (d.created ? ' (nýtt skjal búið til í möppunni)' : ' (uppfært)');
      // Remember the link in „Mínir Sheet-tenglar" (box 1) if it's still empty.
      if (d.url && state.bakendiLinks && state.bakendiLinks[0] && !(state.bakendiLinks[0].url||'').trim()) {
        state.bakendiLinks[0].url = d.url; save(); renderBakendiLinks();
      }
    } catch (e) {
      $rkStatus.innerHTML = bkErr(e);
    } finally {
      $rkSheet.textContent = old; $rkSheet.disabled = false;
    }
  }

  // ── Endurnefna reikninga (djúpskönnun → staðlað nafn í Drive) ─────────────
  const $rnFolder = document.getElementById('bk-rn-folder');
  const $rnScan = document.getElementById('bk-rn-scan');
  const $rnApply = document.getElementById('bk-rn-apply');
  const $rnStatus = document.getElementById('bk-rn-status');
  const $rnResults = document.getElementById('bk-rn-results');
  // Stórar möppur (10.12.2026, 1.641 Stólpa-reikningar): mappan listuð EINU SINNI, skannað 4 í senn
  // með endurtekningu, framvindan í reikningar_rename_log á þjóninum (hrun → haldið áfram), endurnefnt og
  // flokkað á 100 skjala fresti, og taflan sýnir aðeins það sem þarf athygli + nýjustu línurnar.
  const $rnStopBtn = document.getElementById('bk-rn-stop');
  const $rnLive = document.getElementById('bk-rn-live');
  const $rnSort = document.getElementById('bk-rn-sort');
  let rnMap = {}, rnTotal = 0, rnStop = false, rnBusy = false, rnFolderLoaded = '';
  if ($rnScan) $rnScan.onclick = scanRename;
  if ($rnApply) $rnApply.onclick = () => applyRename(true);
  if ($rnStopBtn) $rnStopBtn.onclick = () => { rnStop = true; $rnStatus.textContent = 'Stöðva eftir þessa lotu…'; };
  if ($rnFolder) $rnFolder.addEventListener('change', () => rnLoad(driveFolderId(($rnFolder.value || '').trim())).catch(() => {}));
  const rnSleep = ms => new Promise(r => setTimeout(r, ms));
  async function rnFetch(url, opts) {
    let last;
    for (const wait of [0, 2000, 5000, 10000, 20000]) {
      if (wait) await rnSleep(wait);
      try {
        const r = await fetch(url, opts);
        const d = await r.json().catch(() => ({ error: 'Ólæsilegt svar (HTTP ' + r.status + ')' }));
        if (r.ok) return d;
        last = new Error(d.error || ('HTTP ' + r.status));
        if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) { last.noRetry = true; throw last; }
      } catch (e) { last = e; if (e.noRetry) throw e; }
    }
    throw last;
  }
  const rnRowsAll = () => Object.values(rnMap);
  // Skjal sem á að endurnefna og/eða flytja í flokkamöppu
  function rnNeedsAction(x, sort) {
    if ((x.status === 'ready' || x.status === 'tvitak') && x.newName && x.newName !== x.oldName) return true;
    if (sort && (x.status === 'same' || x.status === 'ready') && x.flokkur && x.ar && !x.moved) return true;
    return false;
  }
  function rnRender(full) {
    const rows = rnRowsAll();
    const c = { scanned: rows.length, ready: 0, renamed: 0, manual: 0, errors: 0, tvitak: 0 };
    const fl = {};
    rows.forEach(x => {
      if (x.status === 'ready' || x.status === 'same') c.ready++; else if (x.status === 'renamed') c.renamed++;
      else if (x.status === 'manual') c.manual++; else if (x.status === 'tvitak') c.tvitak++; else c.errors++;
      if (x.flokkur && x.ar) { const k = x.ar + ' · ' + ({ verslun: 'Búðarsala', slokkvitaeki: 'Úttektir/Slökkvitæki', brunakerfi: 'Úttektir/Brunakerfi' }[x.flokkur] || x.flokkur); fl[k] = (fl[k] || 0) + 1; }
    });
    const chip = (l, v, bg) => `<span style="display:inline-block;padding:3px 10px;border-radius:99px;background:${bg || 'var(--bg-2)'};border:1px solid var(--line);font-size:12.5px;font-weight:600;margin:0 6px 6px 0">${l}: ${v}</span>`;
    let html = '<div style="margin:8px 0 6px">' + chip('Skannað', c.scanned + (rnTotal ? ' / ' + rnTotal : ''))
      + chip('Tilbúin', c.ready, 'var(--green-bg)') + chip('Endurnefnd', c.renamed, 'var(--green-bg)')
      + (c.manual ? chip('Vantar uppl.', c.manual, 'var(--warn-bg)') : '') + (c.tvitak ? chip('TVÍTAK', c.tvitak, 'var(--red-bg)') : '')
      + (c.errors ? chip('Villur', c.errors, 'var(--red-bg)') : '') + '</div>';
    const flk = Object.keys(fl).sort();
    if (flk.length) html += '<div style="margin:0 0 10px;font-size:12px;color:var(--ink-2)">📂 ' + flk.map(k => escapeHtml(k) + ': <b>' + fl[k] + '</b>').join(' · ') + '</div>';
    if (!rows.length) { $rnResults.innerHTML = html + '<div class="empty">Ekkert skannað enn.</div>'; return; }
    const probs = rows.filter(x => ['manual', 'error', 'tvitak'].includes(x.status));
    const recent = rows.filter(x => !['manual', 'error', 'tvitak'].includes(x.status)).slice(-40).reverse();
    const show = full ? probs.slice(0, 300).concat(recent) : probs.slice(0, 60).concat(recent.slice(0, 15));
    const td = 'padding:5px 8px;border-bottom:1px solid var(--bg-2);vertical-align:top';
    const FL = { verslun: 'Búðarsala', slokkvitaeki: 'Úttekt · slökkvitæki', brunakerfi: 'Úttekt · brunakerfi' };
    html += '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>'
      + ['Gamalt nafn', '', 'Nýtt nafn', 'Flokkur', 'Staða'].map(h => `<th style="text-align:left;padding:5px 8px;border-bottom:1px solid var(--line);color:var(--muted)">${h}</th>`).join('') + '</tr></thead><tbody>';
    show.forEach(r => {
      let badge;
      if (r.status === 'renamed') badge = '<span style="color:var(--green);font-weight:700">✓ endurnefnt' + (r.moved ? ' + flutt' : '') + '</span>';
      else if (r.status === 'ready' || r.status === 'same') badge = '<span style="color:var(--green);font-weight:700">✓ tilbúið</span>';
      else if (r.status === 'tvitak') badge = '<span style="color:var(--red-dark);font-weight:700">TVÍTAK?</span>';
      else if (r.status === 'manual') badge = '<span style="color:var(--warn)">vantar: ' + escapeHtml(r.missing || 'uppl.') + '</span>';
      else badge = '<span style="color:var(--red)" title="' + escapeHtml(r.error || '') + '">villa — reynt aftur næst</span>';
      html += '<tr>' + `<td style="${td};color:var(--muted-2)">${escapeHtml(r.oldName || '')}</td><td style="${td};color:var(--edge)">→</td>`
        + `<td style="${td};font-weight:600">${escapeHtml(r.newName || '—')}</td><td style="${td};white-space:nowrap">${escapeHtml(FL[r.flokkur] || '')}${r.ar ? ' ' + r.ar : ''}</td><td style="${td};white-space:nowrap">${badge}</td></tr>`;
    });
    html += '</tbody></table></div>';
    const hidden = rows.length - show.length;
    if (hidden > 0) html += `<div style="font-size:12px;color:var(--muted);margin-top:6px">Sýni ${show.length} af ${rows.length} (allt sem þarf athygli + nýjustu). Allt er geymt á þjóninum.</div>`;
    $rnResults.innerHTML = html;
  }
  function rnSetApply() {
    const sort = !!($rnSort && $rnSort.checked);
    const n = rnRowsAll().filter(x => rnNeedsAction(x, sort)).length;
    $rnApply.disabled = rnBusy || n === 0;
    $rnApply.textContent = '✏️ Endurnefna (í Drive)' + (n ? ' · ' + n : '');
  }
  async function rnLoad(f) {
    if (!f) return;
    const d = await rnFetch('/api/reikningar-rename?progress=1&folder=' + encodeURIComponent(f));
    rnMap = {}; (d.rows || []).forEach(x => { rnMap[x.fileId] = x; });
    rnFolderLoaded = f; rnRender(); rnSetApply();
  }
  // Sýna vistaða framvindu strax þegar kortið opnast
  (function () { const f = driveFolderId((($rnFolder && $rnFolder.value) || '').trim()); if (f && $rnResults) rnLoad(f).catch(() => {}); })();

  async function scanRename(){
    const f = driveFolderId(($rnFolder.value || '').trim());
    if (!f) { $rnResults.innerHTML = '<div class="empty">Vantar möppu-id.</div>'; return; }
    // Agnar 10.12.2026: Stólpa-söfnin (2023, 2024) haldast sér — master-mappan er ekki flokkuð óvart.
    if (f === '1FHHX99LRB_9w_LqwHIY57T4l9mLMID7p' && !confirm('Þetta er MASTER-mappan (Reikningar - Invoices). Á virkilega að endurnefna og flokka skjölin í henni?')) return;
    rnBusy = true; rnStop = false;
    $rnScan.disabled = $rnApply.disabled = true; $rnStopBtn.style.display = '';
    try {
      $rnStatus.textContent = 'Les vistaða framvindu…';
      if (rnFolderLoaded !== f) await rnLoad(f); else await rnLoad(f);
      $rnStatus.textContent = 'Lista möppuna (einu sinni)…';
      const lst = await rnFetch('/api/reikningar-rename?list=1&folder=' + encodeURIComponent(f));
      const files = lst.files || []; rnTotal = files.length;
      // Haldið áfram: aðeins það sem er óskannað eða endaði í villu
      const todo = files.filter(x => { const r = rnMap[x.id]; return !r || r.status === 'error'; });
      const t0 = Date.now(); let done = 0, sinceFlush = 0;
      rnRender();
      for (let i = 0; i < todo.length && !rnStop; i += 4) {
        const batch = todo.slice(i, i + 4);
        let rows;
        try {
          rows = (await rnFetch('/api/reikningar-rename', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'scan', folder: f, files: batch.map(x => ({ id: x.id, name: x.name })) }) })).rows || [];
        } catch (e) {
          // Lotan gafst upp eftir endurtekningar: merkt villa (reynt aftur næst) og HALDIÐ ÁFRAM
          rows = batch.map(x => ({ fileId: x.id, oldName: x.name, status: 'error', error: String(e.message || e) }));
        }
        rows.forEach(x => { rnMap[x.fileId] = Object.assign({}, rnMap[x.fileId] || {}, x); });
        done += batch.length; sinceFlush += batch.length;
        const per = (Date.now() - t0) / done, left = Math.round(per * (todo.length - done) / 60000);
        $rnStatus.textContent = 'Skanna… ' + (files.length - todo.length + done) + '/' + files.length + (left ? ' · ~' + left + ' mín eftir' : '');
        if (done % 20 === 0 || i + 4 >= todo.length) rnRender();
        if ($rnLive.checked && sinceFlush >= 100) { sinceFlush = 0; await applyRename(false, f); }
      }
      if ($rnLive.checked && !rnStop) await applyRename(false, f);
      rnRender(true);
      const st = rnRowsAll();
      $rnStatus.textContent = (rnStop ? '⏸ Stöðvað — „Forskoða" heldur áfram þar sem hætt var. ' : '✓ Forskoðun búin. ')
        + st.filter(x => x.status === 'renamed').length + ' endurnefnd, ' + st.filter(x => x.status === 'ready' || x.status === 'same').length + ' tilbúin, '
        + st.filter(x => x.status === 'manual').length + ' vantar uppl., ' + st.filter(x => x.status === 'error').length + ' villur.';
    } catch (e) {
      $rnResults.insertAdjacentHTML('beforeend', bkErr(e));
      $rnStatus.textContent = 'Stöðvaðist — framvindan er vistuð. Ýttu á „Forskoða" til að halda áfram.';
    } finally { rnBusy = false; $rnScan.disabled = false; $rnStopBtn.style.display = 'none'; rnSetApply(); }
  }

  // Endurnefnir (og flytur í flokkamöppu) allt sem bíður. ask=true → staðfesting (handvirki takkinn).
  async function applyRename(ask, folderArg){
    const f = folderArg || driveFolderId(($rnFolder.value || '').trim());
    const sort = !!($rnSort && $rnSort.checked);
    const all = rnRowsAll();
    const pending = all.filter(x => rnNeedsAction(x, sort));
    // Sama nýja nafnið á fleiri en einu skjali (t.d. sama síða í tveimur útflutningum):
    // eitt eintak fer áfram, hin eru merkt TVÍTAK og liggja kyrr. Sé eintak þegar endurnefnt fer ekkert annað.
    const taken = {}; all.forEach(x => { if (x.newName && x.status === 'renamed') taken[x.newName] = true; });
    const ready = [];
    pending.slice().sort((a, b) => String(a.oldName).localeCompare(String(b.oldName))).forEach(x => {
      if (!x.newName || x.newName === x.oldName) { ready.push(x); return; }
      if (taken[x.newName]) { x.status = 'tvitak'; return; }
      taken[x.newName] = true; ready.push(x);
    });
    if (!ready.length) { if (ask) $rnStatus.textContent = 'Ekkert tilbúið til að endurnefna.'; return; }
    if (ask && !confirm('Endurnefna ' + ready.length + ' reikninga í Drive' + (sort ? ' og flokka í undirmöppur' : '') + '?\n\nFile-id breytist ekki, gamla nafnið og mappan geymast. Engu er eytt.')) return;
    const wasBusy = rnBusy; rnBusy = true; if (ask) $rnScan.disabled = true; $rnApply.disabled = true;
    let ok = 0, errs = 0, tv = 0;
    try {
      for (let i = 0; i < ready.length; i += 10) {
        $rnStatus.textContent = 'Endurnefni' + (sort ? ' og flokka' : '') + '… ' + (i) + '/' + ready.length;
        const chunk = ready.slice(i, i + 10);
        let d;
        try {
          d = await rnFetch('/api/reikningar-rename', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ folder: f, sort, items: chunk.map(x => ({ fileId: x.fileId, newName: x.newName || x.oldName, flokkur: x.flokkur, ar: x.ar })) }) });
        } catch (e) { errs += chunk.length; continue; }
        (d.results || []).forEach(r => {
          const x = rnMap[r.fileId]; if (!x) return;
          if (r.ok) { ok++; x.status = 'renamed'; if (r.moved) x.moved = true; }
          else if (r.tvitak) { tv++; x.status = 'tvitak'; }
          else errs++;
        });
      }
      rnRender(ask);
      if (ask) $rnStatus.textContent = '✓ Endurnefndi ' + ok + ' reikninga' + (tv ? ' · ' + tv + ' tvítök (ekki snert)' : '') + (errs ? ' · ' + errs + ' villur' : '') + '.';
    } finally { rnBusy = wasBusy; if (ask) $rnScan.disabled = false; rnSetApply(); }
  }

  // ── Finna / eyða tvítökum (sömu skrá) ─────────────────────────────────────
  const $dupScan = document.getElementById('bk-dup-scan');
  const $dupTrash = document.getElementById('bk-dup-trash');
  const $dupStatus = document.getElementById('bk-dup-status');
  const $dupResults = document.getElementById('bk-dup-results');
  let dupTrashIds = [];
  if ($dupScan) $dupScan.onclick = async () => {
    const f = driveFolderId(($rnFolder.value || '').trim());
    if (!f) { $dupResults.innerHTML = '<div class="empty">Vantar möppu-id.</div>'; return; }
    $dupScan.disabled = $dupTrash.disabled = true; dupTrashIds = [];
    $dupStatus.textContent = 'Leita að tvítökum…'; $dupResults.innerHTML = '';
    try {
      const r = await fetch('/api/reikningar-rename?dedup=1&folder=' + encodeURIComponent(f));
      const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
      dupTrashIds = d.trashIds || [];
      $dupStatus.textContent = ((d.exactGroups || []).length + (d.numberGroups || []).length) + ' tvítaka-hópar · ' + (d.trashCount || 0) + ' aukaeintök af ' + d.totalFiles + ' skrám';
      let html = '';
      if ((d.exactGroups || []).length) html += '<div style="font-size:12.5px;color:var(--ink-2);margin:8px 0 4px">Nákvæm tvítök (sama skrá) — halda 1:</div><ul style="margin:0;padding-left:18px;font-size:12px;color:var(--ink-2)">' + d.exactGroups.map(g => '<li>' + escapeHtml(g.name) + ' <span style="color:var(--muted-2)">(×' + g.count + ' → eyða ' + g.trash.length + ')</span></li>').join('') + '</ul>';
      if ((d.numberGroups || []).length) html += '<div style="font-size:12.5px;color:var(--ink-2);margin:10px 0 4px">Sami reikningsnúmer (afrit af sama reikningi — halda 1):</div><ul style="margin:0;padding-left:18px;font-size:12px;color:var(--ink-2)">' + d.numberGroups.map(g => '<li>' + escapeHtml(g.name) + ' <span style="color:var(--muted-2)">(×' + g.count + ' → eyða ' + g.trash.length + ')</span></li>').join('') + '</ul>';
      if ((d.reviewGroups || []).length) html += '<div style="font-size:12px;color:var(--warn);margin-top:8px;background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:8px;padding:7px 10px">⚠ Sama nafn en ÓLÍKT innihald — skoðaðu handvirkt (ekki eytt sjálfkrafa): ' + d.reviewGroups.map(g => escapeHtml(g.name) + ' ×' + g.count).join(' · ') + '</div>';
      if (!(d.exactGroups || []).length && !(d.numberGroups || []).length) html += '<div class="empty">Engin tvítök fundust. 🎉</div>';
      $dupResults.innerHTML = html;
      $dupTrash.disabled = dupTrashIds.length === 0;
    } catch (e) { $dupResults.insertAdjacentHTML('beforeend', bkErr(e)); $dupStatus.textContent = ''; }
    finally { $dupScan.disabled = false; }
  };
  if ($dupTrash) $dupTrash.onclick = async () => {
    if (!dupTrashIds.length) return;
    if (!confirm('Setja ' + dupTrashIds.length + ' aukaeintök í ruslið í Drive?\n\nAfturkræft — fer í ruslið (ekki varanleg eyðing). Eitt eintak af hverjum er haldið.')) return;
    $dupTrash.disabled = $dupScan.disabled = true;
    let done = 0;
    try {
      for (let i = 0; i < dupTrashIds.length; i += 50) {
        $dupStatus.textContent = 'Set í ruslið… ' + done + '/' + dupTrashIds.length;
        const chunk = dupTrashIds.slice(i, i + 50);
        const r = await fetch('/api/reikningar-rename', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'trash', ids: chunk }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        done += d.trashed || 0;
      }
      $dupStatus.textContent = '✓ Setti ' + done + ' aukaeintök í ruslið. Keyrðu „Finna tvítök" aftur til að staðfesta.';
      dupTrashIds = []; $dupResults.innerHTML = '';
    } catch (e) { $dupResults.insertAdjacentHTML('beforeend', bkErr(e)); }
    finally { $dupScan.disabled = false; }
  };

  // ── Endurnefna úttektarskýrslur (djúpskönnun → staðlað nafn í Drive) ──────

  // Möppu-reitirnir taka nú líka við LÍMDRI Drive-slóð — ID-ið er dregið út
  // (https://drive.google.com/drive/folders/<ID>?..., /d/<ID>/, ?id=<ID>).
  function driveFolderId(v) {
    v = String(v || '').trim();
    if (!v) return v;
    const m = v.match(/[-\w]{25,}/);
    return m ? m[0] : v;
  }
  const $urFolder = document.getElementById('bk-ur-folder');
  const $urScan = document.getElementById('bk-ur-scan');
  const $urApply = document.getElementById('bk-ur-apply');
  const $urStatus = document.getElementById('bk-ur-status');
  const $urResults = document.getElementById('bk-ur-results');
  let urRows = [];
  if ($urScan) $urScan.onclick = () => scanUttektRename(true);
  const $urPreview = document.getElementById('bk-ur-preview');
  if ($urPreview) $urPreview.onclick = () => scanUttektRename(false);
  if ($urApply) $urApply.onclick = applyUttektRename;
  const $urDb = document.getElementById('bk-ur-db');
  if ($urDb) $urDb.onclick = () => {
    const f = driveFolderId(($urFolder.value || '').trim());
    if (!f) { $urResults.innerHTML = '<div class="empty">Vantar möppu-id.</div>'; return; }
    const tgt = document.getElementById('bk-folder'); if (tgt) tgt.value = f;   // hand the folder to Skjalalestur (doc-index)
    $urStatus.textContent = '→ Skrái þessa möppu í gagnagrunn gegnum „Skjalalestur" hér fyrir ofan…';
    if (tgt) tgt.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const runBtn = document.getElementById('bk-run'); if (runBtn) setTimeout(() => runBtn.click(), 500);
  };

  // applyMode=true: endurnefnir jafnóðum í Drive. false: hrein forskoðun —
  // breytir ENGU, safnar tillögum í yfirferðartöfluna fyrir „Endurnefna forskoðað".
  async function scanUttektRename(applyMode = true){
    const f = driveFolderId(($urFolder.value || '').trim());
    if (!f) { $urResults.innerHTML = '<div class="empty">Vantar möppu-id.</div>'; return; }
    $urScan.disabled = $urApply.disabled = true;
    urRows = [];   // aðeins manual/villu-raðir fyrir yfirferðartöfluna
    const PROG_KEY = 'bh_uttekt_progress';
    const LIMIT = 1;
    // Endurheimt: sama mappa → haldið áfram frá vistuðu offseti (ekkert endur-OCR-að).
    const acc = { total: 0, scanned: 0, ready: 0, manual: 0, errors: 0, skipped: 0, renamed: 0 };
    let offset = 0;
    try {
      const saved = JSON.parse(localStorage.getItem(PROG_KEY) || 'null');
      if (saved && saved.folder === f && typeof saved.offset === 'number') {
        offset = saved.offset; Object.assign(acc, saved.acc || {});
      }
    } catch (_) {}
    $urResults.innerHTML =
      '<div id="bk-ur-count" style="font-size:12.5px;font-weight:600;color:var(--ink-2);margin:6px 0"></div>'
      + '<div id="bk-ur-log" style="max-height:260px;overflow:auto;font-size:11.5px;font-family:ui-monospace,monospace;color:var(--ink-2);border:1px solid var(--line);border-radius:8px;padding:6px 8px;margin-bottom:8px"></div>'
      + '<div id="bk-ur-review"></div>';
    const $log = document.getElementById('bk-ur-log');
    const $count = document.getElementById('bk-ur-count');
    const $review = document.getElementById('bk-ur-review');
    const updCount = () => { $count.textContent = 'Endurnefnt ' + (acc.renamed || 0) + ' · sleppt ' + (acc.skipped || 0) + ' · handvirkt ' + (acc.manual || 0) + ' · villur ' + (acc.errors || 0) + ' — af ' + (acc.total || acc.scanned); };
    const logLine = (html) => {
      const div = document.createElement('div'); div.innerHTML = html; $log.appendChild(div);
      while ($log.children.length > 200) $log.removeChild($log.firstChild);   // ~200 nýjustu línur
      $log.scrollTop = $log.scrollHeight;
    };
    if (offset > 0) logLine('<span style="color:var(--blue-deep)">↻ Held áfram frá skrá ' + (offset + 1) + '…</span>');
    updCount();
    let guard = 0;
    // Endurnefnir STRAX á þjóninum (&apply=1) — hver skrá er kláruð um leið og
    // hún er lesin, svo stopp/frost tapar engu; framvinda vistuð eftir hverja lotu.
    do {
      $urStatus.textContent = 'Vinn… ' + acc.scanned + (acc.total ? '/' + acc.total : '') + ' skýrslur';
      let d = null;
      for (let attempt = 0; attempt < 2 && !d; attempt++) {
        try {
          const r = await fetch('/api/uttekt-rename?folder=' + encodeURIComponent(f) + '&limit=' + LIMIT + '&offset=' + offset + (applyMode ? '&apply=1' : ''));
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
          d = j;
        } catch (e) { if (attempt === 1) { acc.skipped += LIMIT; logLine('<span style="color:var(--red)">✗ lota féll (offset ' + offset + '): ' + escapeHtml(String(e.message || e)) + '</span>'); } }
      }
      if (!d) { offset += LIMIT; localStorage.setItem(PROG_KEY, JSON.stringify({ folder: f, offset, acc })); continue; }   // hoppa yfir eftir 2 tilraunir
      acc.total = d.total || acc.total; acc.scanned += d.scanned || 0; acc.ready += d.ready || 0; acc.manual += d.manual || 0; acc.errors += d.errors || 0; acc.skipped += d.skipped || 0; acc.renamed += d.renamed || 0;
      (d.rows || []).forEach(row => {
        if (row.renamed) logLine('<span style="color:var(--green)">✓ endurnefnt</span> ' + escapeHtml(row.oldName || '') + ' → <b>' + escapeHtml(row.newName || '') + '</b>');
        else if (row.status === 'skip') logLine('<span style="color:var(--muted-2)">– sleppt (þegar rétt nafn)</span> ' + escapeHtml(row.oldName || ''));
        else if (row.status === 'manual') { urRows.push(row); logLine('<span style="color:var(--warn)">⚠ handvirkt (' + escapeHtml(row.missing || 'uppl.') + ')</span> ' + escapeHtml(row.oldName || '')); }
        else if (row.status === 'error') { urRows.push(row); logLine('<span style="color:var(--red)">✗ villa</span> ' + escapeHtml(row.oldName || '') + ' — ' + escapeHtml(row.error || '')); }
        else if (row.status === 'ready') { if (!applyMode) urRows.push(row); logLine('<span style="color:var(--blue-deep)">→ tillaga</span> ' + escapeHtml(row.oldName || '') + ' → <b>' + escapeHtml(row.newName || '') + '</b>'); }
        else logLine('<span style="color:var(--muted)">·</span> ' + escapeHtml(row.oldName || ''));
      });
      updCount();
      offset = d.nextOffset;                         // null = server segir búið
      if (offset != null) localStorage.setItem(PROG_KEY, JSON.stringify({ folder: f, offset, acc }));
      else localStorage.removeItem(PROG_KEY);        // hreint lok → byrja frá 0 næst
    } while (offset != null && ++guard < 2500);
    if (offset != null) localStorage.setItem(PROG_KEY, JSON.stringify({ folder: f, offset, acc }));
    $urStatus.textContent = (offset == null ? '✓ Búið. ' : '⏸ Stöðvað — má halda áfram. ')
      + acc.renamed + ' endurnefnt · ' + acc.skipped + ' sleppt · ' + acc.manual + ' handvirkt · ' + acc.errors + ' villur';
    if (urRows.length) $review.innerHTML = renameResultsHtml(acc, urRows);   // aðeins handvirkt/villur til yfirferðar
    $urApply.disabled = urRows.filter(x => x.status === 'ready' && x.newName && x.newName !== x.oldName).length === 0;
    $urScan.disabled = false;
  }

  async function applyUttektRename(){
    const ready = urRows.filter(x => x.status === 'ready' && x.newName && x.newName !== x.oldName);
    if (!ready.length) { $urStatus.textContent = 'Ekkert tilbúið til að endurnefna.'; return; }
    if (!confirm('Endurnefna ' + ready.length + ' úttektarskýrslur í Drive?\n\nÞetta breytir skráarnöfnunum (tenglar haldast — file-id breytist ekki).')) return;
    $urApply.disabled = $urScan.disabled = true;
    let done = 0, errs = 0;
    try {
      for (let i = 0; i < ready.length; i += 25) {
        $urStatus.textContent = 'Endurnefni… ' + done + '/' + ready.length;
        const chunk = ready.slice(i, i + 25).map(x => ({ fileId: x.fileId, newName: x.newName }));
        const r = await fetch('/api/uttekt-rename', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: chunk }) });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        done += d.renamed || 0; errs += d.errors || 0;
      }
      $urStatus.textContent = '✓ Endurnefndi ' + done + ' skýrslur' + (errs ? (' · ' + errs + ' villur') : '') + '. Keyrðu „Forskoða" aftur til að sjá uppfærð nöfn.';
      urRows = [];
    } catch (e) {
      $urResults.insertAdjacentHTML('beforeend', bkErr(e));
    } finally { $urScan.disabled = false; }
  }

  // ── Finna / eyða tvítökum úttektarskýrslna ────────────────────────────────
  const $udupScan = document.getElementById('bk-udup-scan');
  const $udupTrash = document.getElementById('bk-udup-trash');
  const $udupStatus = document.getElementById('bk-udup-status');
  const $udupResults = document.getElementById('bk-udup-results');
  let udupTrashIds = [];
  if ($udupScan) $udupScan.onclick = async () => {
    const f = driveFolderId(($urFolder.value || '').trim());
    if (!f) { $udupResults.innerHTML = '<div class="empty">Vantar möppu-id.</div>'; return; }
    $udupScan.disabled = $udupTrash.disabled = true; udupTrashIds = [];
    $udupStatus.textContent = 'Leita að tvítökum…'; $udupResults.innerHTML = '';
    try {
      const r = await fetch('/api/uttekt-rename?dedup=1&folder=' + encodeURIComponent(f));
      const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
      udupTrashIds = d.trashIds || [];
      $udupStatus.textContent = (d.exactGroups || []).length + ' tvítaka-hópar · ' + (d.trashCount || 0) + ' aukaeintök af ' + d.totalFiles + ' skrám';
      let html = '';
      if ((d.exactGroups || []).length) html += '<div style="font-size:12.5px;color:var(--ink-2);margin:8px 0 4px">Nákvæm tvítök (sama skrá) — halda 1, eyða ' + d.trashCount + ':</div><ul style="margin:0;padding-left:18px;font-size:12px;color:var(--ink-2)">' + d.exactGroups.map(g => '<li>' + escapeHtml(g.name) + ' <span style="color:var(--muted-2)">(×' + g.count + ' → eyða ' + g.trash.length + ')</span></li>').join('') + '</ul>';
      if ((d.reviewGroups || []).length) html += '<div style="font-size:12px;color:var(--warn);margin-top:8px;background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:8px;padding:7px 10px">⚠ Sama nafn en ÓLÍKT innihald — skoðaðu handvirkt (ekki eytt sjálfkrafa): ' + d.reviewGroups.map(g => escapeHtml(g.name) + ' ×' + g.count).join(' · ') + '</div>';
      if (!(d.exactGroups || []).length) html += '<div class="empty">Engin nákvæm tvítök fundust. 🎉</div>';
      $udupResults.innerHTML = html;
      $udupTrash.disabled = udupTrashIds.length === 0;
    } catch (e) { $udupResults.insertAdjacentHTML('beforeend', bkErr(e)); $udupStatus.textContent = ''; }
    finally { $udupScan.disabled = false; }
  };
  if ($udupTrash) $udupTrash.onclick = async () => {
    if (!udupTrashIds.length) return;
    if (!confirm('Setja ' + udupTrashIds.length + ' aukaeintök í ruslið í Drive?\n\nAfturkræft — fer í ruslið (ekki varanleg eyðing). Eitt eintak af hverjum er haldið.')) return;
    $udupTrash.disabled = $udupScan.disabled = true;
    let done = 0;
    try {
      for (let i = 0; i < udupTrashIds.length; i += 50) {
        $udupStatus.textContent = 'Set í ruslið… ' + done + '/' + udupTrashIds.length;
        const chunk = udupTrashIds.slice(i, i + 50);
        const r = await fetch('/api/uttekt-rename', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'trash', ids: chunk }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        done += d.trashed || 0;
      }
      $udupStatus.textContent = '✓ Setti ' + done + ' aukaeintök í ruslið. Keyrðu „Finna tvítök" aftur til að staðfesta.';
      udupTrashIds = []; $udupResults.innerHTML = '';
    } catch (e) { $udupResults.insertAdjacentHTML('beforeend', bkErr(e)); }
    finally { $udupScan.disabled = false; }
  };

  // ── Athuga / laga tengingar í fjölda (eftir kennitölu úr skráarnafni) ─────
  const $urAudit = document.getElementById('bk-ur-audit');
  const $urRelink = document.getElementById('bk-ur-relink');
  const $urAuditStatus = document.getElementById('bk-ur-audit-status');
  const $urAuditResults = document.getElementById('bk-ur-audit-results');
  let _auditFixItems = [], _auditList = [];
  const auditRowByFid = fid => _auditList.find(x => String(x.drive_file_id) === String(fid));
  async function auditSetLink(a, base){
    const r = await fetch('/api/doc-index', { method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ action:'set-link', drive_file_id:a.drive_file_id, base_id: base ? base.id : null, doc_type:a.doc_type, year:a.year, customer_name: base ? base.nafn : (a.company||'') }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
    a.base_id = base ? base.id : null; a.base_name = base ? base.nafn : null; a.status = base ? 'correct' : (a.kt ? 'unlinked' : 'nokt');
  }
  if ($urAuditResults && !$urAuditResults._wired) { $urAuditResults._wired = true;
    $urAuditResults.addEventListener('click', async (e) => {
      const fixA = e.target.closest('._da-fix'), editA = e.target.closest('._da-edit'), wrongA = e.target.closest('._da-wrong'), createA = e.target.closest('._da-create'), saveB = e.target.closest('._da-save'), cancelB = e.target.closest('._da-cancel');
      const cellOf = el => el.closest('._da-cust');
      if (fixA) { e.preventDefault(); const a = auditRowByFid(fixA.dataset.fid), c = cellOf(fixA); if (!a || !a.correctBaseId) return;
        try { await auditSetLink(a, { id:a.correctBaseId, nafn:a.correctName }); a.status = 'correct'; if (c) c.innerHTML = auditCustCell(a); } catch(err){ alert('Villa: ' + (err.message||err)); } return; }
      if (wrongA) { e.preventDefault(); const a = auditRowByFid(wrongA.dataset.fid), c = cellOf(wrongA); if (!a) return;
        if (!confirm('Aftengja skjalið frá „' + (a.base_name||'') + '"?')) return;
        try { await auditSetLink(a, null); if (c) c.innerHTML = auditCustCell(a); } catch(err){ alert('Villa: ' + (err.message||err)); } return; }
      if (editA) { e.preventDefault(); const a = auditRowByFid(editA.dataset.fid), c = cellOf(editA); if (!c) return;
        await ensureCustomers(); c.dataset.prev = c.innerHTML;
        c.innerHTML = '<input class="_da-pick" list="bk-customers" placeholder="Leita að fyrirtæki…" style="padding:4px 6px;border:1px solid var(--edge);border-radius:6px;font:inherit;font-size:12px;width:200px"> <button class="_da-save btn" data-fid="' + escapeAttr(a.drive_file_id) + '" style="font-size:11px;padding:2px 8px">Vista</button> <button class="_da-cancel btn" style="font-size:11px;padding:2px 8px">Hætta</button>';
        const inp = c.querySelector('._da-pick'); if (inp) inp.focus(); return; }
      if (cancelB) { e.preventDefault(); const c = cellOf(cancelB); if (c && c.dataset.prev != null) c.innerHTML = c.dataset.prev; return; }
      if (saveB) { e.preventDefault(); const c = cellOf(saveB), inp = c && c.querySelector('._da-pick'); if (!inp) return;
        const v = (inp.value || '').trim().toLowerCase(); let cu = _custMap[v]; if (!cu && v) cu = (_custList || []).find(x => (x.nafn || '').toLowerCase().indexOf(v) >= 0);
        if (!cu) { alert('Veldu fyrirtæki af listanum.'); return; }
        const a = auditRowByFid(saveB.dataset.fid); saveB.disabled = true; saveB.textContent = 'Vista…';
        try { await auditSetLink(a, cu); a.status = 'correct'; if (c) c.innerHTML = auditCustCell(a); } catch(err){ alert('Villa: ' + (err.message||err)); saveB.disabled = false; saveB.textContent = 'Vista'; } return; }
      if (createA) { e.preventDefault(); const a = auditRowByFid(createA.dataset.fid), c = cellOf(createA); if (!a) return;
        if (!confirm('Stofna fyrirtæki „' + (a.company || a.kt || '') + '" (' + (a.kt || '') + ') og tengja?')) return;
        createA.textContent = 'Stofna…';
        try { const r = await fetch('/api/doc-index', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ action:'create', kt:a.kt, customer_name:a.company, drive_file_id:a.drive_file_id, doc_type:a.doc_type, year:a.year }) });
          const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
          a.base_id = d.base_id; a.base_name = d.nafn || a.company; a.status = 'correct'; if (c) c.innerHTML = auditCustCell(a); _custList = null;
        } catch(err){ alert('Villa: ' + (err.message||err)); if (c) c.innerHTML = auditCustCell(a); } return; }
    });
  }
  if ($urAudit) $urAudit.onclick = async () => {
    const f = driveFolderId(($urFolder.value || '').trim());
    if (!f) { $urAuditResults.innerHTML = '<div class="empty">Vantar möppu-id.</div>'; return; }
    $urAudit.disabled = $urRelink.disabled = true; _auditFixItems = [];
    $urAuditStatus.textContent = 'Skoða tengingar…'; $urAuditResults.innerHTML = '';
    try {
      const r = await fetch('/api/doc-index?audit=1&folder=' + encodeURIComponent(f));
      const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
      _auditFixItems = (d.mismatched || []).concat(d.toLink || []);
      $urAuditStatus.textContent = '✓ ' + d.correct + ' rétt · ' + (d.mismatched || []).length + ' röng · ' + (d.toLink || []).length + ' óskráð';
      const tdc = 'padding:4px 8px;border-bottom:1px solid var(--blue-bg)';
      const order = { wrong: 0, unlinked: 1, nobase: 2, nokt: 3, correct: 4 };
      const list = (d.list || []).slice().sort((a, b) => (order[a.status] - order[b.status]) || String(a.file).localeCompare(String(b.file), 'is'));
      _auditList = list;
      let html = '<div style="margin:6px 0 8px;font-size:12px;color:var(--ink-2)"><b>' + d.total + '</b> skjöl · <span style="color:var(--green)">' + d.correct + ' rétt</span> · <span style="color:var(--red)">' + (d.mismatched || []).length + ' röng</span> · ' + (d.toLink || []).length + ' óskráð · ' + (d.noBase || []).length + ' vantar fyrirtæki · ' + d.noKt + ' án kt í nafni</div>';
      html += '<div style="overflow:auto;max-height:480px;border:1px solid var(--blue-bg);border-radius:8px"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' + ['Skrá', 'Ár', 'Tengt við'].map(h => '<th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);color:var(--muted);position:sticky;top:0;background:var(--tbl-header)">' + h + '</th>').join('') + '</tr></thead><tbody>' + list.map(x => '<tr><td style="' + tdc + '">' + escapeHtml(x.file) + '</td><td style="' + tdc + ';white-space:nowrap;color:var(--muted-2)">' + (x.year || '') + '</td><td style="' + tdc + '" class="_da-cust" data-fid="' + escapeAttr(x.drive_file_id || '') + '">' + auditCustCell(x) + '</td></tr>').join('') + '</tbody></table></div>';
      $urAuditResults.innerHTML = html;
      $urRelink.disabled = _auditFixItems.length === 0;
    } catch (e) { $urAuditResults.insertAdjacentHTML('beforeend', bkErr(e)); $urAuditStatus.textContent = ''; }
    finally { $urAudit.disabled = false; }
  };
  if ($urRelink) $urRelink.onclick = async () => {
    if (!_auditFixItems.length) return;
    if (!confirm('Laga ' + _auditFixItems.length + ' tengingar (færa á rétt fyrirtæki eftir kennitölu úr skráarnafni)?\n\nAfturkræft — þú getur keyrt „Athuga" + lagað aftur hvenær sem er.')) return;
    $urRelink.disabled = $urAudit.disabled = true;
    let done = 0, errs = 0;
    try {
      for (let i = 0; i < _auditFixItems.length; i += 50) {
        $urAuditStatus.textContent = 'Lagfæri… ' + done + '/' + _auditFixItems.length;
        const chunk = _auditFixItems.slice(i, i + 50);
        const r = await fetch('/api/doc-index', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'relink', items: chunk }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        done += d.done || 0; errs += d.errors || 0;
      }
      $urAuditStatus.textContent = '✓ Lagaði ' + done + ' tengingar' + (errs ? (' · ' + errs + ' villur') : '') + '. Keyrðu „Athuga" aftur til að staðfesta.';
      _auditFixItems = []; $urRelink.disabled = true;
    } catch (e) { $urAuditResults.insertAdjacentHTML('beforeend', bkErr(e)); }
    finally { $urAudit.disabled = false; }
  };

  // ── Samningalesari (þjónustusamningar → 4 reitir + Google Sheet) ──────────
  const $smFolder = document.getElementById('bk-sm-folder');
  const $smRead = document.getElementById('bk-sm-read');
  const $smSheet = document.getElementById('bk-sm-sheet');
  const $smDb = document.getElementById('bk-sm-db');
  const $smStatus = document.getElementById('bk-sm-status');
  const $smResults = document.getElementById('bk-sm-results');
  let smRows = [];

  $smRead.onclick = () => runSamningar(true);
  $smDb.onclick = () => runSamningar(false);
  $smSheet.onclick = writeSamningarSheet;

  async function runSamningar(dry){
    const f = ($smFolder.value || '').trim();
    if (!f) { $smResults.innerHTML = '<div class="empty">Vantar möppu-id.</div>'; return; }
    $smRead.disabled = $smDb.disabled = $smSheet.disabled = true;
    smRows = [];
    $smResults.innerHTML = '<div class="empty">Vinnur… les samninga í lotum, uppfærist jafnóðum.</div>';
    const acc = { dry, total: 0, scanned: 0, indexed: 0, dupSkip: 0, notSlokkvitaeki: 0, notSamningur: 0, errors: 0 };
    let offset = 0, guard = 0;
    try {
      do {
        $smStatus.textContent = (dry ? 'Les… ' : 'Skrái… ') + acc.scanned + (acc.total ? '/' + acc.total : '') + ' samninga';
        const r = await fetch('/api/samningar-read?folder=' + encodeURIComponent(f) + '&limit=8&offset=' + offset + (dry ? '&dry=1' : ''));
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        acc.total = d.total || acc.total;
        acc.scanned += d.scanned || 0; acc.indexed += d.indexed || 0; acc.dupSkip += d.dupSkip || 0;
        acc.notSlokkvitaeki += d.notSlokkvitaeki || 0; acc.notSamningur += d.notSamningur || 0; acc.errors += d.errors || 0;
        smRows = smRows.concat(d.rows || []);
        $smResults.innerHTML = samningarResultsHtml(acc, smRows);
        offset = d.nextOffset;
      } while (offset != null && ++guard < 400);
      $smStatus.textContent = (dry ? '🔍 Lestri lokið. ' : '✓ Skráð í gagnagrunn. ') + 'Lesnir ' + smRows.length + ' samningar.';
      $smSheet.disabled = smRows.length === 0;
    } catch (e) {
      $smResults.insertAdjacentHTML('beforeend', bkErr(e));
      $smStatus.textContent = '';
    } finally {
      $smRead.disabled = $smDb.disabled = false;
      $smSheet.disabled = smRows.length === 0;
    }
  }

  // ── Gagna-uppfærslur úr Drive (Tímavera / Payday) ─────────────────────────
  const wireDriveIngest = (btnId, statusId, api, doneText) => {
    const btn = document.getElementById(btnId), st = document.getElementById(statusId);
    if (!btn) return;
    btn.onclick = async () => {
      btn.disabled = true; st.textContent = '🔍 Leita að nýjustu skrá og les inn…';
      try {
        const r = await fetch(api); const d = await r.json();
        if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
        st.textContent = '✓ ' + doneText(d) + ' — ' + (d.file || '');
      } catch (e) {
        st.textContent = '⚠ Villa: ' + String(e.message || e).slice(0, 80);
      } finally { btn.disabled = false; }
    };
  };
  wireDriveIngest('bk-tv-run', 'bk-tv-status', '/api/timavera-ingest-drive', d => (d.upserted || 0) + ' færslur inn');
  wireDriveIngest('bk-pd-run', 'bk-pd-status', '/api/payday-ingest-drive', d => (d.invoices || 0) + ' reikningar inn');

  // ── Landsbanki-hreyfingar úr Drive (dry-preview → run) ────────────────────
  (function wireLandsbankiIngest(){
    const dryBtn = document.getElementById('bk-lb-dry');
    const runBtn = document.getElementById('bk-lb-run');
    const st = document.getElementById('bk-lb-status');
    if (!runBtn) return;
    const go = async (dry) => {
      dryBtn.disabled = runBtn.disabled = true;
      st.textContent = dry ? '👁 Les nýjustu skrá (ekkert vistað)…' : '🔍 Leita að nýjustu skrá og les inn…';
      try {
        const r = await fetch('/api/landsbanki-ingest-drive' + (dry ? '?dry=1' : ''));
        const d = await r.json();
        if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
        if (dry) {
          const m = d.mapping || {};
          st.textContent = '👁 ' + (d.unique ?? d.parsed ?? 0) + ' færslur · ' + (d.file || '') +
            ' — dálkar: dags=' + (m.trans_date || '?') + ' · upphæð=' + (m.amount || '?') +
            ' · kt=' + (m.kt_counterparty || '—') + ' · tnr=' + (m.tnr || '—') + ' · texti=' + (m.text || '—');
        } else {
          st.textContent = '✓ ' + (d.upserted || 0) + ' hreyfingar inn — ' + (d.file || '');
        }
      } catch (e) {
        st.textContent = '⚠ Villa: ' + String(e.message || e).slice(0, 120);
      } finally { dryBtn.disabled = runBtn.disabled = false; }
    };
    dryBtn.onclick = () => go(true);
    runBtn.onclick = () => go(false);
  })();

  // ── Tímavera API beintenging (timavera-pull) ──────────────────────────────
  (function wireTimaveraApi(){
    const $key = document.getElementById('bk-tvapi-key');
    if (!$key) return;
    const $save = document.getElementById('bk-tvapi-save');
    const $probe = document.getElementById('bk-tvapi-probe');
    const $dry = document.getElementById('bk-tvapi-dry');
    const $run = document.getElementById('bk-tvapi-run');
    const $days = document.getElementById('bk-tvapi-days');
    const $st = document.getElementById('bk-tvapi-status');
    const $chip = document.getElementById('bk-tvapi-keychip');
    const setChip = has => {
      $chip.textContent = has ? 'Lykill vistaður' : 'Vantar lykil';
      $chip.style.background = has ? 'var(--green-bg)' : 'var(--warn-bg)';
      $chip.style.color = has ? 'var(--green)' : 'var(--red-dark)';
    };
    // initial: does the server have a key?
    fetch('/api/timavera-pull', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'has-key' }) })
      .then(r => r.json()).then(d => setChip(!!d.has_key)).catch(() => {});
    const call = async (btn, url, opts, done) => {
      btn.disabled = true; $st.textContent = '⏳ …';
      try {
        const r = await fetch(url, opts);
        const d = await r.json();
        if (!r.ok || d.error) throw new Error(d.error || ('HTTP ' + r.status));
        $st.textContent = '✓ ' + done(d);
        return d;
      } catch (e) {
        $st.textContent = '⚠ ' + String(e.message || e).slice(0, 110);
        return null;
      } finally { btn.disabled = false; }
    };
    $save.onclick = async () => {
      const key = ($key.value || '').trim();
      if (!key) { $st.textContent = '⚠ Límdu lykilinn fyrst í reitinn.'; return; }
      const d = await call($save, '/api/timavera-pull', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set-key', key }),
      }, () => 'Lykill vistaður — prófaðu tenginguna');
      if (d) { $key.value = ''; setChip(true); }
    };
    $probe.onclick = () => call($probe, '/api/timavera-pull?probe=1', undefined,
      d => d.employees + ' starfsmenn · ' + d.projects + ' verkefni — tenging virkar');
    const daysQ = () => 'days=' + encodeURIComponent(parseInt($days.value, 10) || 14);
    $dry.onclick = () => call($dry, '/api/timavera-pull?dry=1&' + daysQ(), undefined,
      d => d.mapped + ' færslur lesnar (ekkert vistað)' + (d.open_skipped ? ' · ' + d.open_skipped + ' opnar sleppt' : ''));
    $run.onclick = () => call($run, '/api/timavera-pull?' + daysQ(), undefined,
      d => d.upserted + ' færslur inn í timavera_entries' + (d.open_skipped ? ' · ' + d.open_skipped + ' opnar sleppt' : ''));
  })();

  async function writeSamningarSheet(){
    if (!smRows.length) return;
    const f = ($smFolder.value || '').trim();
    $smSheet.disabled = true;
    const old = $smSheet.textContent; $smSheet.textContent = '📊 Skrifa…';
    try {
      const r = await fetch('/api/samningar-sheet', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder: f, rows: smRows }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
      $smStatus.innerHTML = '✓ ' + d.rows + ' raðir í Google Sheet — '
        + '<a href="' + escapeAttr(d.url) + '" target="_blank" rel="noopener" style="color:var(--blue-deep);font-weight:700">opna yfirlit ↗</a>'
        + (d.created ? ' (nýtt skjal búið til í möppunni)' : ' (uppfært)');
      // Remember the link in „Mínir Sheet-tenglar" (box 2) if it's still empty.
      if (d.url && state.bakendiLinks && state.bakendiLinks[1] && !(state.bakendiLinks[1].url||'').trim()) {
        state.bakendiLinks[1].url = d.url; save(); renderBakendiLinks();
      }
    } catch (e) {
      $smStatus.innerHTML = bkErr(e);
    } finally {
      $smSheet.textContent = old; $smSheet.disabled = false;
    }
  }
}

function samningarResultsHtml(d, rows){
  const chip = (l, v, bg) => `<span style="display:inline-block;padding:3px 10px;border-radius:99px;background:${bg || 'var(--bg-2)'};border:1px solid var(--line);font-size:12.5px;font-weight:600;margin:0 6px 6px 0">${l}: ${v}</span>`;
  const td = 'padding:5px 8px;border-bottom:1px solid var(--bg-2)';
  const fmtDate = iso => { const m = String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso||''); };
  let html = '<div style="margin:8px 0 12px">'
    + chip('Lesnir', d.scanned)
    + (d.dry ? '' : chip('Skráðir', d.indexed, 'var(--green-bg)'))
    + (d.dupSkip ? chip('Áður til', d.dupSkip, 'var(--warn-bg)') : '')
    + (d.notSamningur ? chip('Ekki samningur', d.notSamningur) : '')
    + chip('Villur', d.errors, d.errors ? 'var(--red-bg)' : 'var(--bg-2)')
    + '</div>';
  if (d.dry) html += '<div style="font-size:12px;color:var(--warn);background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:8px;padding:7px 10px;margin-bottom:12px">🔍 Lestur — ekkert vistað. „📊 Skrifa í Google Sheet" býr til yfirlitið · „▶️ Skrá í gagnagrunn" tengir við viðskiptavini.</div>';
  if (!rows || !rows.length) { html += '<div class="empty">Engir samningar lesnir enn.</div>'; return html; }
  html += '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'
    + ['Fyrirtæki', 'Heimilisfang', 'Kennitala', 'Dagsetning', 'Viðskiptavinur'].map(h => `<th style="text-align:left;padding:5px 8px;border-bottom:1px solid var(--line);color:var(--muted)">${h}</th>`).join('')
    + '</tr></thead><tbody>';
  rows.forEach(a => {
    const cust = a.base_id
      ? escapeHtml(a.base_name || ('#' + a.base_id))
      : (a.kt ? '<span style="color:var(--red);font-weight:700">RESOLVE</span>' : '<span style="color:var(--muted-2)">—</span>');
    html += '<tr>'
      + `<td style="${td};font-weight:600">${escapeHtml(a.company || '')}</td>`
      + `<td style="${td}">${escapeHtml(a.address || '')}</td>`
      + `<td style="${td};white-space:nowrap">${escapeHtml(a.kt || '')}</td>`
      + `<td style="${td};white-space:nowrap">${fmtDate(a.date)}</td>`
      + `<td style="${td}">${cust}</td></tr>`;
  });
  html += '</tbody></table></div>';
  return html;
}

function renameResultsHtml(d, rows){
  const chip = (l, v, bg) => `<span style="display:inline-block;padding:3px 10px;border-radius:99px;background:${bg || 'var(--bg-2)'};border:1px solid var(--line);font-size:12.5px;font-weight:600;margin:0 6px 6px 0">${l}: ${v}</span>`;
  const td = 'padding:5px 8px;border-bottom:1px solid var(--bg-2);vertical-align:top';
  const seen = {}; rows.forEach(r => { if (r.newName) seen[r.newName] = (seen[r.newName] || 0) + 1; });
  let html = '<div style="margin:8px 0 12px">'
    + chip('Skannað', d.scanned)
    + chip('Tilbúin', d.ready, 'var(--green-bg)')
    + (d.manual ? chip('Vantar uppl.', d.manual, 'var(--warn-bg)') : '')
    + (d.errors ? chip('Villur', d.errors, 'var(--red-bg)') : '')
    + '</div>';
  if (!rows || !rows.length) { html += '<div class="empty">Ekkert skannað enn.</div>'; return html; }
  html += '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>'
    + ['Gamalt nafn', '', 'Nýtt nafn', 'Staða'].map(h => `<th style="text-align:left;padding:5px 8px;border-bottom:1px solid var(--line);color:var(--muted)">${h}</th>`).join('')
    + '</tr></thead><tbody>';
  rows.forEach(r => {
    let badge;
    if (r.status === 'ready' && seen[r.newName] > 1) badge = '<span style="color:var(--red-dark);font-weight:700">TVÍTAK?</span>';
    else if (r.status === 'ready') badge = '<span style="color:var(--green);font-weight:700">✓ tilbúið</span>';
    else if (r.status === 'manual') badge = '<span style="color:var(--warn)">vantar: ' + escapeHtml(r.missing || 'uppl.') + '</span>';
    else badge = '<span style="color:var(--red)">villa</span>';
    html += '<tr>'
      + `<td style="${td};color:var(--muted-2)">${escapeHtml(r.oldName || '')}</td>`
      + `<td style="${td};color:var(--edge)">→</td>`
      + `<td style="${td};font-weight:600">${escapeHtml(r.newName || '—')}</td>`
      + `<td style="${td};white-space:nowrap">${badge}</td></tr>`;
  });
  html += '</tbody></table></div>';
  return html;
}
// Viðskiptavinur cell for a Reikningalesari row — shows match status + edit/wrong
// controls. Shared by the table render and the live in-cell editing handlers.
function rkCustCell(a){
  const fid = escapeAttr(a.fileId || '');
  if (a.base_id) return '<span style="color:var(--green);font-weight:600">✓ ' + escapeHtml(a.base_name || ('#' + a.base_id)) + '</span>'
    + ' <a href="#" class="_rk-edit" data-fid="' + fid + '" style="font-size:11px;color:var(--blue-deep)">breyta</a>'
    + ' <a href="#" class="_rk-wrong" data-fid="' + fid + '" style="font-size:11px;color:var(--red)" title="Röng tenging — aftengja">✗</a>';
  return (a.kt ? '<span style="color:var(--warn);font-weight:600">⚠ óstaðfest</span>' : '<span style="color:var(--muted-2)">— engin kt</span>')
    + ' <a href="#" class="_rk-edit" data-fid="' + fid + '" style="font-size:11px;color:var(--blue-deep)">tengja</a>'
    + (a.kt ? ' <a href="#" class="_rk-create" data-fid="' + fid + '" style="font-size:11px;color:var(--green)" title="Stofna fyrirtæki í grunninn úr reikningnum">+ stofna</a>' : '');
}
// Same editable customer cell for the Skjalalestur (doc-index) reader — úttektarskýrslur etc.
function docCustCell(a){
  const fid = escapeAttr(a.drive_file_id || '');
  if (a.base_id) return '<span style="color:var(--green);font-weight:600">✓ ' + escapeHtml(a.base_name || ('#' + a.base_id)) + '</span>'
    + ' <a href="#" class="_dc-edit" data-fid="' + fid + '" style="font-size:11px;color:var(--blue-deep)">breyta</a>'
    + ' <a href="#" class="_dc-wrong" data-fid="' + fid + '" style="font-size:11px;color:var(--red)" title="Röng tenging — aftengja">✗</a>';
  return (a.kt ? '<span style="color:var(--warn);font-weight:600">⚠ ' + (a.company ? escapeHtml(a.company) + ' · ' : '') + 'óstaðfest</span>' : '<span style="color:var(--muted-2)">— engin kt</span>')
    + ' <a href="#" class="_dc-edit" data-fid="' + fid + '" style="font-size:11px;color:var(--blue-deep)">tengja</a>'
    + (a.kt ? ' <a href="#" class="_dc-create" data-fid="' + fid + '" style="font-size:11px;color:var(--green)" title="Stofna fyrirtæki í grunninn úr skjalinu">+ stofna</a>' : '');
}
// Editable connection cell for the bulk link-audit list (classes _da-*).
function auditCustCell(a){
  const fid = escapeAttr(a.drive_file_id || '');
  const edit = ' <a href="#" class="_da-edit" data-fid="' + fid + '" style="font-size:11px;color:var(--blue-deep)">breyta</a>';
  const unlink = ' <a href="#" class="_da-wrong" data-fid="' + fid + '" style="font-size:11px;color:var(--red)" title="Aftengja (rangt)">✗</a>';
  const fixTo = nm => ' <a href="#" class="_da-fix" data-fid="' + fid + '" style="font-size:11px;color:var(--green)" title="Færa á rétt fyrirtæki (eftir kt)">→ ' + escapeHtml(nm) + '</a>';
  if (a.status === 'correct') return '<span style="color:var(--green)">✓ ' + escapeHtml(a.base_name || '') + '</span>' + edit + unlink;
  if (a.status === 'wrong') return '<span style="color:var(--red);font-weight:600">' + escapeHtml(a.base_name || '(ótengt)') + '</span>' + fixTo(a.correctName || '') + edit + unlink;
  if (a.status === 'unlinked') return '<span style="color:var(--muted-2)">óskráð</span>' + fixTo(a.correctName || '') + edit;
  if (a.status === 'nobase') return '<span style="color:var(--warn)">kt ' + escapeHtml(a.kt || '') + ' ekki til</span> <a href="#" class="_da-create" data-fid="' + fid + '" style="font-size:11px;color:var(--green)">+ stofna</a>' + edit;
  return '<span style="color:var(--muted-2)">engin kt í nafni</span>' + edit;
}
function reikningarResultsHtml(d, rows){
  const chip = (l, v, bg) => `<span style="display:inline-block;padding:3px 10px;border-radius:99px;background:${bg || 'var(--bg-2)'};border:1px solid var(--line);font-size:12.5px;font-weight:600;margin:0 6px 6px 0">${l}: ${v}</span>`;
  const td = 'padding:5px 8px;border-bottom:1px solid var(--bg-2)';
  const fmtKr = n => (n == null || n === '') ? '' : Math.round(Number(n)).toLocaleString('is-IS') + ' kr';
  const fmtDate = iso => { const m = String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso||''); };
  let html = '<div style="margin:8px 0 12px">'
    + chip('Lesnir', d.scanned)
    + (d.dry ? '' : chip('Skráðir', d.indexed, 'var(--green-bg)'))
    + (d.dupSkip ? chip('Áður til', d.dupSkip, 'var(--warn-bg)') : '')
    + (d.notInvoice ? chip('Ekki reikningur', d.notInvoice) : '')
    + chip('Villur', d.errors, d.errors ? 'var(--red-bg)' : 'var(--bg-2)')
    + '</div>';
  if (d.dry) html += '<div style="font-size:12px;color:var(--warn);background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:8px;padding:7px 10px;margin-bottom:12px">🔍 Lestur — ekkert vistað. „📊 Skrifa í Google Sheet" býr til yfirlitið · „▶️ Skrá í gagnagrunn" tengir við viðskiptavini.</div>';
  if (!rows || !rows.length) { html += '<div class="empty">Engir reikningar lesnir enn.</div>'; return html; }
  const kreditTag = '<span style="display:inline-block;margin-left:6px;padding:0 6px;border-radius:99px;background:var(--red-bg);color:var(--red-dark);border:1px solid var(--red-line);font-size:10px;font-weight:700">KREDIT</span>';
  html += '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'
    + ['Fyrirtæki', 'Heimilisfang', 'Kennitala', 'Reikningsnr', 'Dagsetning', 'Heildarupphæð', 'Viðskiptavinur'].map(h => `<th style="text-align:left;padding:5px 8px;border-bottom:1px solid var(--line);color:var(--muted)">${h}</th>`).join('')
    + '</tr></thead><tbody>';
  rows.forEach(a => {
    html += '<tr data-fid="' + escapeAttr(a.fileId || '') + '">'
      + `<td style="${td};font-weight:600">${escapeHtml(a.company || '')}</td>`
      + `<td style="${td}">${escapeHtml(a.address || '')}</td>`
      + `<td style="${td};white-space:nowrap">${escapeHtml(a.kt || '')}</td>`
      + `<td style="${td};white-space:nowrap;font-variant-numeric:tabular-nums">${escapeHtml(a.invoice_number || '')}${a.kredit ? kreditTag : ''}</td>`
      + `<td style="${td};white-space:nowrap">${fmtDate(a.date)}</td>`
      + `<td style="${td};text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums">${fmtKr(a.total)}</td>`
      + `<td style="${td}" class="_rk-cust">${rkCustCell(a)}</td></tr>`;
  });
  html += '</tbody></table></div>';
  return html;
}

function bakendiResultsHtml(d){
  const DOC = { reikningur: 'Reikningur', uttektarskyrsla: 'Úttektarskýrsla', samningur: 'Samningur' };
  const chip = (label, val, bg) => `<span style="display:inline-block;padding:3px 10px;border-radius:99px;background:${bg || 'var(--bg-2)'};border:1px solid var(--line);font-size:12.5px;font-weight:600;margin:0 6px 6px 0">${label}: ${val}</span>`;
  const td = 'padding:5px 8px;border-bottom:1px solid var(--bg-2)';
  let html = '<div style="margin:8px 0 12px">'
    + chip('Skannað', d.scanned)
    + chip('Tengd', d.indexed, 'var(--green-bg)')
    + chip('Áður til', d.dupSkip, 'var(--warn-bg)')
    + chip('Ekki Slökkvitæki', d.notSlokkvitaeki)
    + chip('Engin kt', d.noKt)
    + chip('Villur', d.errors, d.errors ? 'var(--red-bg)' : 'var(--bg-2)')
    + '</div>';
  if (d.dry) html += '<div style="font-size:12px;color:var(--warn);background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:8px;padding:7px 10px;margin-bottom:12px">🔍 Prufa — ekkert var vistað. Smelltu „Keyra og tengja" til að vista tengingarnar.</div>';

  const added = d.added || [];
  if (added.length) {
    html += '<div class="group-title"><strong>Lesin skjöl (' + added.length + ')</strong><div class="line"></div></div>';
    html += '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'
      + ['Skrá', 'Tegund', 'Ár', 'Viðskiptavinur'].map(h => `<th style="text-align:left;padding:5px 8px;border-bottom:1px solid var(--line);color:var(--muted)">${h}</th>`).join('')
      + '</tr></thead><tbody>';
    added.forEach(a => {
      html += '<tr data-fid="' + escapeAttr(a.drive_file_id || '') + '">'
        + `<td style="${td}">${escapeHtml(a.file)}</td>`
        + `<td style="${td}">${escapeHtml(DOC[a.doc_type] || a.doc_type)}</td>`
        + `<td style="${td}">${a.year || ''}</td>`
        + `<td style="${td}" class="_dc-cust">${docCustCell(a)}</td></tr>`;
    });
    html += '</tbody></table></div>';
  }

  const un = d.unmatched || [];
  if (un.length) {
    html += '<div class="group-title" style="margin-top:16px"><strong>⚠ Til skoðunar — kt fannst ekki sem viðskiptavinur (' + un.length + ')</strong><div class="line"></div></div>';
    html += '<p style="color:var(--muted);font-size:12px;margin:4px 0 8px;max-width:680px">Þessi skjöl voru lesin en kennitalan er ekki til í <code>customers_base</code>. Þú getur <b>stofnað fyrirtækið</b> eða <b>tengt</b> það beint í töflunni að ofan (dálkurinn „Viðskiptavinur" → „+ stofna" / „tengja").</p>';
    html += '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><tbody>';
    un.forEach(a => {
      html += '<tr>'
        + `<td style="${td}">${escapeHtml(a.file)}</td>`
        + `<td style="${td};font-weight:700">kt ${escapeHtml(a.kt)}</td>`
        + `<td style="${td}">${escapeHtml(DOC[a.doc_type] || a.doc_type)} ${a.year || ''}</td></tr>`;
    });
    html += '</tbody></table></div>';
  }
  if (!added.length && !un.length) html += '<div class="empty">Engin ný skjöl fundust í möppunni (eða öll þegar tengd).</div>';
  return html;
}

function netfongResultsHtml(d){
  const chip = (l, v, bg) => `<span style="display:inline-block;padding:3px 10px;border-radius:99px;background:${bg || 'var(--bg-2)'};border:1px solid var(--line);font-size:12.5px;font-weight:600;margin:0 6px 6px 0">${l}: ${v}</span>`;
  const td = 'padding:5px 8px;border-bottom:1px solid var(--bg-2)';
  let html = '<div style="margin:8px 0 12px">'
    + chip('Skönnuð', d.scanned)
    + chip('Fyllt', d.filled, 'var(--green-bg)')
    + chip('Hafa netfang', d.already, 'var(--warn-bg)')
    + chip('Engin gild To', d.generic)
    + chip('Fann ekki kúnna', d.noMatch)
    + chip('Margir mögulegir', d.ambiguous, d.ambiguous ? 'var(--warn-line)' : 'var(--bg-2)')
    + chip('Villur', d.errors, d.errors ? 'var(--red-bg)' : 'var(--bg-2)')
    + '</div>';
  if (d.dry) html += '<div style="font-size:12px;color:var(--warn);background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:8px;padding:7px 10px;margin-bottom:12px">🔍 Prufa — ekkert var vistað. Smelltu „Keyra og fylla netföng" til að vista.</div>';
  // Show the rows that matter for review: fills + ambiguous + no-match.
  const rows = (d.rows || []).filter(r => r.action && /(fyll|mun fylla|margir|fann ekki)/i.test(r.action));
  if (rows.length) {
    html += '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>'
      + ['Skrá', 'Netfang (To)', 'Viðskiptavinur', 'Hvernig', 'Aðgerð'].map(h => `<th style="text-align:left;padding:5px 8px;border-bottom:1px solid var(--line);color:var(--muted)">${h}</th>`).join('')
      + '</tr></thead><tbody>';
    rows.slice(0, 400).forEach(r => {
      const warn = /(margir|fann ekki)/i.test(r.action);
      html += '<tr>'
        + `<td style="${td}">${escapeHtml(r.file || '')}</td>`
        + `<td style="${td}">${escapeHtml(r.to || '')}</td>`
        + `<td style="${td}">${escapeHtml(r.co || '')}${r.kt ? ' · ' + escapeHtml(r.kt) : ''}</td>`
        + `<td style="${td}">${escapeHtml(r.by || '')}</td>`
        + `<td style="${td}${warn ? ';color:var(--warn);font-weight:600' : ''}">${escapeHtml(r.action || '')}</td></tr>`;
    });
    html += '</tbody></table></div>';
  }
  return html;
}

window.renderBakendi = renderBakendi;
