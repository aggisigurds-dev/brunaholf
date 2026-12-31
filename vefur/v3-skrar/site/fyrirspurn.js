/* Fyrirspurnarformið og „Hvað þarf mitt húsnæði?“ (V3).
   Hvaða hlekkur sem er opnar formið með data-fyrirspurn="<þjónusta>": þjónustan er þá valin fyrir fram. href hlekksins er áfram
   tölvupóstur, svo hann virkar líka án skriftu. data-husnaedi fylgir með í fyrirspurnina.
   Formið sendir á /api/vefur-fyrirspurn (netlify/functions/vefur-fyrirspurn.js), sem setur málið á Þjónustuborðið. */
(function () {
  'use strict';
  var d = document, dlg = d.getElementById('fyrirspurn');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  var form = dlg.querySelector('form'), val = form.elements.thjonusta, skra = form.elements.skra;
  var villa = dlg.querySelector('.fs-villa'), senda = dlg.querySelector('.fs-senda'), takk = dlg.querySelector('.fs-takk');
  var skraTexti = dlg.querySelector('.fs-skra__nafn'), hreinsa = dlg.querySelector('.fs-skra__burt');
  var API = '/api/vefur-fyrirspurn', MAX = 4 * 1024 * 1024;
  var opnad = 0, husnaedi = '', iSendingu = false;

  var simi = dlg.querySelector('.fs-simi a'), BRUNAHOLF = /^(brunathettingar|hurdir|urbaetur|gatt|annad)$/;
  function stilla() {
    var nr = BRUNAHOLF.test(val.value) ? '547-0100' : '565-4080';      /* Brunahólf ehf. eða Slökkvitæki */
    dlg.setAttribute('data-thjonusta', val.value);
    simi.textContent = nr;
    simi.href = 'tel:+354' + nr.replace('-', '');
  }
  function synaVillu(t, reitur) {
    villa.textContent = t || '';
    villa.hidden = !t;
    [].forEach.call(form.querySelectorAll('[aria-invalid]'), function (e) { e.removeAttribute('aria-invalid'); });
    if (t && reitur) { reitur.setAttribute('aria-invalid', 'true'); reitur.focus(); }
  }
  function synaSkra() {
    var f = skra.files[0];
    skraTexti.textContent = f ? f.name : 'Bæta við mynd eða PDF';
    hreinsa.hidden = !f;
  }
  function opna(thj, hus) {
    if ([].some.call(val.options, function (o) { return o.value === thj; })) val.value = thj;
    husnaedi = hus || '';
    if (form.hidden) { form.hidden = false; takk.hidden = true; }
    synaVillu('');
    stilla();
    opnad = Date.now();
    dlg.showModal();
    dlg.scrollTop = 0;
  }
  d.addEventListener('click', function (e) {
    var a = e.target.closest('[data-fyrirspurn]');
    if (!a || e.ctrlKey || e.metaKey || /[?&]ritill/.test(location.search)) return;     /* í ritlinum er hlekkurinn texti sem má breyta */
    e.preventDefault();
    opna(a.getAttribute('data-fyrirspurn'), a.getAttribute('data-husnaedi'));
  });
  dlg.addEventListener('click', function (e) { if (e.target.closest('[data-loka]')) dlg.close(); });
  val.addEventListener('change', stilla);
  skra.addEventListener('change', function () { synaVillu(''); synaSkra(); });
  hreinsa.addEventListener('click', function () { skra.value = ''; synaSkra(); skra.focus(); });

  function lesaSkra(f) {
    return new Promise(function (ok, nei) {
      var r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = nei;
      r.readAsDataURL(f);
    });
  }
  /* myndir úr síma eru oft 5–12 MB: þær eru minnkaðar í 1800 px áður en þær eru sendar */
  function minnka(f) {
    return new Promise(function (ok, nei) {
      var u = URL.createObjectURL(f), i = new Image();
      i.onload = function () {
        var k = Math.min(1, 1800 / Math.max(i.naturalWidth, i.naturalHeight)), c = d.createElement('canvas');
        c.width = Math.max(1, Math.round(i.naturalWidth * k));
        c.height = Math.max(1, Math.round(i.naturalHeight * k));
        var x = c.getContext('2d');
        x.fillStyle = '#fff';
        x.fillRect(0, 0, c.width, c.height);
        x.drawImage(i, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        ok(c.toDataURL('image/jpeg', 0.84));
      };
      i.onerror = function () { URL.revokeObjectURL(u); nei(); };
      i.src = u;
    });
  }
  function skjal() {
    var f = skra.files[0];
    if (!f) return Promise.resolve(null);
    var pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    if (pdf && f.size > MAX) return Promise.reject(new Error('PDF-skjalið má mest vera 4 MB.'));
    return (pdf ? lesaSkra(f) : minnka(f)).catch(function () { throw new Error('Ekki tókst að lesa skjalið. Veldu mynd (JPG eða PNG) eða PDF.'); });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (iSendingu) return;
    var f = form.elements;
    if (!f.nafn.value.trim()) return synaVillu('Skrifaðu nafnið þitt.', f.nafn);
    if (!f.simi.value.trim() && !f.netfang.value.trim()) return synaVillu('Skrifaðu símanúmer eða netfang svo við getum svarað þér.', f.simi);
    if (f.netfang.value.trim() && !f.netfang.validity.valid) return synaVillu('Netfangið virðist ekki rétt.', f.netfang);
    synaVillu('');
    iSendingu = true;
    senda.disabled = true;
    senda.querySelector('span').textContent = 'Sendi…';
    skjal().then(function (s) {
      return fetch(API, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          thjonusta: val.value, nafn: f.nafn.value, simi: f.simi.value, netfang: f.netfang.value, heimilisfang: f.heimilisfang.value,
          fjoldi: val.value === 'arsskodun' ? f.fjoldi.value : '', husnaedi: husnaedi, skilabod: f.skilabod.value,
          skra: s, skra_nafn: s ? skra.files[0].name : '', vefsida: f.vefsida.value, ms: Date.now() - opnad
        })
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok || !j.ok) throw new Error(j.error || 'Ekki tókst að senda fyrirspurnina. Reyndu aftur eða hringdu í okkur.');
        });
      }, function () { throw new Error('Ekki næst samband. Athugaðu nettenginguna eða hringdu í okkur.'); });
    }).then(function () {
      form.reset();
      synaSkra();
      form.hidden = true;
      takk.hidden = false;
      dlg.scrollTop = 0;
      takk.querySelector('h3').focus();
    }).catch(function (v) { synaVillu(v.message); }).then(function () {
      iSendingu = false;
      senda.disabled = false;
      senda.querySelector('span').textContent = 'Senda fyrirspurn';
    });
  });

  /* „Hvað þarf mitt húsnæði?“: einn listi sést í einu. Án skriftu sjást þeir allir. */
  var hv = d.getElementById('husnaedi');
  if (hv) {
    var takkar = [].slice.call(hv.querySelectorAll('[data-hus]')), spjold = [].slice.call(hv.querySelectorAll('[data-hus-spjald]'));
    var velja = function (id) {
      takkar.forEach(function (t) { t.setAttribute('aria-pressed', String(t.getAttribute('data-hus') === id)); });
      spjold.forEach(function (s) { s.hidden = s.getAttribute('data-hus-spjald') !== id; });
    };
    takkar.forEach(function (t) { t.addEventListener('click', function () { velja(t.getAttribute('data-hus')); }); });
    velja(takkar[0].getAttribute('data-hus'));
    hv.classList.add('er-virkt');
  }

  /* „Skoða verkefnin“ á forsíðunni opnar Brunaþéttingar og fer beint í verkefnin */
  var v = d.querySelector('[data-verkefni]');
  if (v) v.addEventListener('click', function (e) {
    e.preventDefault();
    location.hash = '#brunathettingar';
    setTimeout(function () { var t = d.getElementById('bruna-verk'); if (t) t.scrollIntoView(); }, 60);
  });
})();
