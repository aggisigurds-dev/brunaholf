// Local public preview only. No account, API, storage or customer data.
(() => {
  'use strict';
  const root = document.querySelector('#gatt-yfirlit');
  if (!root) return;
  const examples = [
    {
      title:'Skrifstofuhús',
      checks:[
        ['Neyðarlýsing','22 ljós','14. janúar','Á dagskrá'],
        ['Slökkvitæki','18 tæki','11. mars','Í skilum'],
        ['Bruna&shy;viðvörunar&shy;kerfi','64 einingar','9. júní','Í skilum']
      ],
      follow:'Engar opnar athugasemdir. Skipt var um skilti við stigagang á annarri hæð.',
      date:'11. mars 2026', service:'Ársskoðun slökkvitækja',
      report:'Öll 18 slökkvitækin voru skoðuð. Skilti vantaði við eitt tæki á annarri hæð. Nýtt skilti var sett upp í sömu heimsókn.',
      log:'Merking við stigagang á 2. hæð lagfærð. Athugasemd lokað í lok heimsóknar.',
      bill:[['Ársskoðun á 18 slökkvitækjum',54000],['Skilti',2400]]
    },
    {
      title:'Fjölbýli',
      checks:[
        ['Reykskynjarar','12 skynjarar','3. febrúar','Á dagskrá'],
        ['Brunaslöngur','6 kefli','8. apríl','Í skilum'],
        ['Stigleiðslur','4 úttök','8. apríl','Í skilum']
      ],
      follow:'Engar opnar athugasemdir. Merking við inntak stigleiðslu var endurnýjuð.',
      date:'8. apríl 2026', service:'Yfirferð stigleiðslu',
      report:'Inntak stigleiðslu og fjögur úttök í stigahúsi voru skoðuð. Merking við inntakið var orðin máð og var endurnýjuð.',
      log:'Ný merking sett við inntak stigleiðslu. Næsta yfirferð er áætluð samhliða skoðun brunaslangna.',
      bill:[['Yfirferð inntaks og fjögurra úttaka',32500],['Merking við inntak',3500]]
    },
    {
      title:'Vöruhús',
      checks:[
        ['Bruna&shy;viðvörunar&shy;kerfi','91 eining','6. maí','Á dagskrá'],
        ['Brunaslöngur','8 kefli','12. október','Úrbætur'],
        ['Slökkvitæki','26 tæki','12. október','Í skilum']
      ],
      follow:'Gera þarf aðgengi að slöngukefli við vörumóttöku greiðara. Athugasemdin er enn opin.',
      date:'12. október 2026', service:'Skoðun brunaslangna',
      report:'Öll átta slöngukeflin voru skoðuð. Vörur voru geymdar fyrir framan kefli við vörumóttöku. Hin sjö keflin voru án athugasemda.',
      log:'Athugasemd skráð við slöngukefli í vörumóttöku. Umsjónarmaður fylgir úrbótum eftir.',
      bill:[['Yfirferð á átta slöngukeflum',48000]]
    }
  ];
  let resolved = false;
  const original = {...examples[2]};
  const views = [...root.querySelectorAll('[data-g-view]')];
  const properties = [...root.querySelectorAll('[data-g-property]')];
  const results = root.querySelector('#g-results');
  const phone = root.querySelector('.g-mini .g-phone');
  const dialog = root.querySelector('.g-dialog');
  const icon = name => '<svg class="ic" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const stateClass = {'Í skilum':'ok','Á dagskrá':'planned','Úrbætur':'due'};
  const badge = state => '<span class="g-state g-'+stateClass[state]+'">'+state+'</span>';
  const docNames = ['Skoðunarskýrsla','Eldvarnabók','Reikningur'];
  const money = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.')+' kr.';
  let current = 0, view = 0;
  function render() {
    const item = examples[current];
    const [kind,count,date] = item.checks[0];
    const due = item.checks.some(row=>row[3]==='Úrbætur');
    const issues = due?'1 opin athugasemd':'Engar athugasemdir';
    views.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===view)));
    properties.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===current)));
    if(view===0){
      results.innerHTML = `
        <table aria-label="Skoðanir 2027 – ${item.title}">
          <thead><tr><th scope="col">Búnaður</th><th scope="col">Næsta skoðun</th><th scope="col">Staða</th></tr></thead>
          <tbody>${item.checks.map(([name,units,when,status])=>`
            <tr><th scope="row">${name}<small>${units}</small></th><td>${when}</td><td>${badge(status)}</td></tr>`).join('')}</tbody>
        </table>
        <button type="button" class="g-more" data-g-go="1">${icon('calendar')}${due?'Skoða athugasemd':'Skoða áætlun fyrir 2027'}${icon('arrow')}</button>`;
    }else if(view===1){
      results.innerHTML = `
        <div class="g-schedule">
          <strong>Skoðanir 2027 · ${item.title}</strong>
          ${item.checks.map(([name,,when])=>`<div><span>${when}</span>${name}</div>`).join('')}
          <p class="${due?'g-alert':''}">${item.follow}</p>
        </div>
        <button type="button" class="g-more" data-g-doc="0">${icon('report')}Skoða síðustu skýrslu${icon('arrow')}</button>`;
    }else{
      const descriptions = [item.service,'Færsla úr þjónustusögu',item.date];
      results.innerHTML = `
        <div class="g-files"><strong>Skjöl · ${item.title}</strong>
        ${docNames.map((name,i)=>`
          <button type="button" data-g-doc="${i}" aria-haspopup="dialog">${icon('report')}<span>${name}<small>${descriptions[i]}</small></span>${icon('out')}</button>`).join('')}
        </div>`;
    }
    phone.querySelector('.g-phone-top strong').textContent = item.title;
    phone.querySelector('img').src = properties[current].querySelector('img').src;
    phone.querySelector('.g-phone-info').innerHTML = `
      <span>Næsta skoðun</span>
      <strong>${date} 2027</strong>
      <p>${kind}<small>${count}</small></p>
      <span class="g-phone-status ${due?'g-due':'g-ok'}">${issues}</span>
      <button type="button" data-g-doc="0" aria-haspopup="dialog">Sjá skýrslu ${icon('out')}</button>`;
  }
  function showDocument(i, index=current){
    const item = examples[index];
    let body = '';
    if(i===2){
      const total = item.bill.reduce((sum,line)=>sum+line[1],0);
      body = `<h4>${item.service}</h4>${item.bill.map(([name,n])=>`<p class="g-price"><span>${name}</span><b>${money(n)}</b></p>`).join('')}
        <p class="g-price"><strong>Samtals</strong><b>${money(total)}</b></p>
        <small>Tilbúin dæmi um fjárhæðir. Þetta er hvorki verðtilboð né greiðslubeiðni.</small>`;
    }else{
      body = `<h4>${item.service}</h4><p>${i===0?item.report:item.log}</p><h4>Eftirfylgni</h4><p>${item.follow}</p>`;
    }
    dialog.querySelector('.g-page').innerHTML = `
      <h3 id="g-doc-title">${docNames[i]}</h3>
      <p class="g-doc-meta">${item.title} · ${item.date}</p>
      ${body}
      <footer>Tilbúin gögn til kynningar</footer>`;
    dialog.showModal();
  }
  function changeView(n){
    view=n;
    render();
    if(matchMedia('(max-width: 960px)').matches){
      const devices=root.querySelector('.g-show');
      if(devices.getBoundingClientRect().bottom>window.innerHeight)
        devices.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  }
  views.forEach((el,i)=>el.addEventListener('click',()=>changeView(i)));
  properties.forEach((el,i)=>el.addEventListener('click',()=>{current=i;render()}));
  root.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    if(btn.hasAttribute('data-g-doc'))showDocument(Number(btn.dataset.gDoc));
    if(btn.hasAttribute('data-g-go')){
      changeView(Number(btn.dataset.gGo));
      results.querySelector('button').focus({preventScroll:true});
    }
  });
  dialog.querySelector('button').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close()});
  render();
  const slides = [...root.querySelectorAll('[data-slide]')];
  const shots = ['skyrslur','eldvarnabok','teikningar','yfirlit','simi'];
  const label = i => i===4?'Yfirlit í síma':slides[i].querySelector('strong').textContent;
  const preview = root.querySelector('#g-real');
  const photoDialog = root.querySelector('.g-lightbox');
  const pan = photoDialog.querySelector('.g-pan');
  const expand = photoDialog.querySelector('[data-enlarge]');
  const modeButtons=[...root.querySelectorAll('[data-show]')];
  let slide=0, zoomIndex=0;
  function setShot(node,i){
    node.src='img/synigatt-'+shots[i]+'.jpg';
    node.alt=label(i)+' · Sýnigögn';
  }
  function changeSlide(i){
    slide=i;
    slides.forEach((btn,n)=>btn.setAttribute('aria-pressed',String(n===i)));
    setShot(preview.querySelector('.g-device img'),i);
    preview.querySelector('.g-caption').textContent=label(i)+' · Sýnigögn úr gáttinni';
  }
  function setZoom(on){
    expand.setAttribute('aria-pressed',String(on));
    expand.textContent=on?'Minnka':'Stækka';
    pan.classList.toggle('g-actual',on);
    pan.scrollTop=pan.scrollLeft=0;
  }
  function zoomPhoto(i){
    zoomIndex=(i+shots.length)%shots.length;
    setShot(pan.querySelector('img'),zoomIndex);
    photoDialog.querySelector('#g-photo-name').textContent=label(zoomIndex);
    photoDialog.querySelector('.g-light-nav span').textContent='Sýnigögn · '+(zoomIndex+1)+' / '+shots.length;
    setZoom(false);
    if(!photoDialog.open)photoDialog.showModal();
  }
  modeButtons.forEach(b=>b.addEventListener('click',()=>{
    const mini=b.dataset.show==='demo';
    modeButtons.forEach(m=>m.setAttribute('aria-pressed',String(m===b)));
    root.querySelectorAll('.g-mini').forEach(el=>el.hidden=!mini);
    preview.hidden=root.querySelector('.g-slides').hidden=mini;
  }));
  slides.forEach((el,i)=>el.addEventListener('click',()=>changeSlide(i)));
  preview.querySelectorAll('[data-zoom]').forEach(b=>b.addEventListener('click',()=>zoomPhoto(b.dataset.zoom==='phone'?4:slide)));
  photoDialog.querySelectorAll('[data-step]').forEach(b=>b.addEventListener('click',()=>zoomPhoto(zoomIndex+Number(b.dataset.step))));
  expand.addEventListener('click',()=>setZoom(!pan.classList.contains('g-actual')));
  photoDialog.addEventListener('keydown',e=>{
    if(pan.classList.contains('g-actual'))return;
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();zoomPhoto(zoomIndex+(e.key==='ArrowLeft'?-1:1));
    }
  });
  photoDialog.addEventListener('click',e=>{
    if(e.target===photoDialog||e.target.closest('[data-dismiss]'))photoDialog.close();
  });
  window.addEventListener('hashchange',()=>{if(photoDialog.open)photoDialog.close()});

  // The full-size playground and compact device preview share the same fictional records.
  const app=document.querySelector('#synigatt .tour-app');
  if(!app)return;
  const content=app.querySelector('#tour-content');
  const tabs=[...app.querySelectorAll('[data-part]')];
  const notices=app.querySelector('#tour-state');
  const months=['janúar','febrúar','mars','apríl','maí','júní','júlí','ágúst','september','október','nóvember','desember'];
  let part=0, selected=-1;
  const thumb=i=>'<img width="132" height="88" loading="lazy" alt="" src="'+properties[i].querySelector('img').src+'">';
  const photo=(after=false)=>'<img width="1672" height="941" loading="lazy" src="img/kefli-'+(after?'eftir':'fyrir')+'.webp" alt="'+(after?'Greið leið að slöngukefli eftir að vörur voru færðar':'Kassar á bretti fyrir framan slöngukefli')+'">';
  const tasks=()=>examples.flatMap((x,i)=>x.checks.map(([name,qty,date])=>{
    const [day,month]=date.split('. ');
    return {i,name,qty,date,order:months.indexOf(month)*32+Number(day)};
  })).sort((a,b)=>a.order-b.order);
  const issueLabel=()=>resolved?'Úrbót lokið':'1 opin athugasemd';
  const title=['Eignir í þjónustu','Skoðanir 2027','Frá athugasemd til úrbóta','Skjöl eftir eign'];
  function summary(){
    return '<div class="tg-overview"><div class="tg-list"><div class="tg-bar"><strong>Eignir í þjónustu</strong><span>Næstu skoðanir 2027</span></div>'+
      examples.map((x,i)=>{
        const [name,,date]=x.checks[0];
        return '<button type="button" data-property="'+i+'">'+thumb(i)+
          '<span><strong>'+x.title+'</strong><small>3 þjónustuliðir</small></span>'+
          '<span><strong>'+date+'</strong><small>'+name+'</small></span>'+
          (i===2&&!resolved?badge('Úrbætur'):badge('Í skilum'))+icon('arrow')+'</button>';
      }).join('')+'</div><aside class="tg-issue"><div>'+photo(resolved)+'<span>'+issueLabel()+'</span></div>'+
      '<strong>Vöruhús · Vörumóttaka</strong><p>'+(resolved?'Umsjónarmaður staðfesti að búið væri að færa vörurnar.':'Vörur hindra aðgang að slöngukefli. Hvað gerist eftir skoðunina?')+
      '</p><button type="button" data-open="2">'+(resolved?'Skoða afgreitt mál':'Fylgja eftir athugasemd')+icon('arrow')+'</button></aside></div>';
  }
  function portfolio(){
    const item=examples[selected];
    return '<div class="tg-overview"><div class="tg-list"><div class="tg-bar"><strong>'+item.title+'</strong><button type="button" data-open="0">Allar eignir '+icon('arrow')+'</button></div>'+
      item.checks.map(([name,qty,date,status])=>'<div class="tg-equipment"><span><strong>'+name+'</strong><small>'+qty+'</small></span><span>'+date+' 2027</span>'+badge(status)+'</div>').join('')+
      '</div><aside class="tg-record"><strong>Síðasta skoðun</strong><small>'+item.date+'</small><p>'+item.follow+'</p>'+
      (selected===2?'<button type="button" data-open="2">Skoða úrbætur '+icon('arrow')+'</button>':'')+
      '<button type="button" data-file="0" data-site="'+selected+'">Opna skýrslu '+icon('out')+'</button>'+
      '<button type="button" data-open="3">Öll skjöl eignar '+icon('arrow')+'</button></aside></div>';
  }
  function caseStudy(){
    return '<div class="tg-case"><figure>'+photo(resolved)+'<figcaption>'+(resolved?'Eftir úrbætur':'Við skoðun')+' · Vörumóttaka í vöruhúsi</figcaption></figure>'+
      '<div><span class="g-state '+(resolved?'g-ok':'g-due')+'">'+issueLabel()+'</span>'+
      '<h3>Aðgangur að slöngukefli</h3>'+
      '<ol><li><strong>Skoðun 12. október</strong><p>Eitt af átta slöngukeflum var á bak við vörubretti. Skoðunarmaður skráði staðsetningu og athugasemd.</p></li>'+
      '<li><strong>Umsjónarmaður fær málið</strong><p>Starfsfólk í vörumóttöku færir brettið og umsjónarmaður kannar aðgengið.</p></li>'+
      '<li><strong>'+(resolved?'Úrbót staðfest':'Staðfesting bíður')+'</strong><p>'+(resolved?'Athugasemdinni hefur verið lokað. Niðurstaðan fylgir eigninni í eldvarnabók.':'Prófaðu að staðfesta úrbótina og sjáðu hvernig yfirlitið breytist.')+'</p></li></ol>'+
      '<div class="tg-links"><button type="button" class="tg-primary" '+(resolved?'data-file="1" data-site="2"':'data-resolve')+'>'+(resolved?'Opna eldvarnabók':'Staðfesta í sýnidæmi')+' '+icon('arrow')+'</button>'+
      (resolved?'<button type="button" data-open="0">Sjá yfirlit</button>':'<button type="button" data-file="0" data-site="2">Lesa skýrslu '+icon('out')+'</button>')+'</div></div></div>';
  }
  function filtered(){
    const filter='<div class="tg-bar"><strong>'+title[part]+'</strong><select aria-label="Sía eftir eign"><option value="-1">Allar eignir</option>'+examples.map((x,i)=>'<option value="'+i+'" '+(selected===i?'selected':'')+'>'+x.title+'</option>').join('')+'</select></div>';
    const matches=i=>selected<0||i===selected;
    if(part===1){
      return '<div class="tg-list">'+filter+'<p class="tg-desc">Kerfin í sama húsi geta átt ólíka skoðunardaga. Veldu skoðun til að sjá búnað og þjónustusögu eignarinnar.</p><div class="tg-grid">'+tasks().filter(x=>matches(x.i)).map(x=>
        '<button type="button" data-property="'+x.i+'"><span class="tg-date">'+x.date.split('. ')[0]+'<small>'+x.date.split('. ')[1]+'</small></span><span><strong>'+x.name+'</strong><small>'+examples[x.i].title+' · '+x.qty+'</small></span>'+icon('arrow')+'</button>').join('')+'</div></div>';
    }
    return '<div class="tg-list">'+filter+'<p class="tg-desc">Skýrslan segir hvað var skoðað, eldvarnabókin sýnir eftirfylgnina og reikningurinn sundurliðar kostnaðinn.</p><div class="tg-grid">'+examples.map((x,i)=>matches(i)?'<div class="tg-docs"><div>'+thumb(i)+'<span><strong>'+x.title+'</strong><small>'+x.date+'</small></span></div>'+docNames.map((name,n)=>'<button type="button" data-file="'+n+'" data-site="'+i+'">'+icon('report')+name+' '+icon('out')+'</button>').join('')+'</div>':'').join('')+'</div></div>';
  }
  function update(jump=false){
    tabs.forEach((button,i)=>button.setAttribute('aria-pressed',String(part===i)));
    tabs[2].querySelector('b').textContent=resolved?'0':'1';
    tabs[2].setAttribute('aria-label','Úrbætur, '+(resolved?'engin opin mál':'eitt opið mál'));
    content.innerHTML=part===0?(selected<0?summary():portfolio()):part===2?caseStudy():filtered();
    notices.textContent=title[part]+(selected>=0?' · '+examples[selected].title:'')+' · '+issueLabel();
    if(jump){
      content.focus({preventScroll:true});
      if(app.getBoundingClientRect().top<70) app.scrollIntoView({block:'start'});
    }
  }
  function setResolved(value){
    resolved=value;
    examples[2]=value?{...original,checks:original.checks.map(([n,q,d,s])=>[n,q,d,s==='Úrbætur'?'Í skilum':s]),
      follow:'Bretti fært úr vörumóttöku. Umsjónarmaður staðfesti aðgengi að slöngukefli og lokaði athugasemdinni.',
      log:'Athugasemd við eitt slöngukefli af átta var tekin til afgreiðslu í vörumóttöku.'}:original;
    render();
  }
  app.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    const d=button.dataset;
    if('file' in d){showDocument(Number(d.file),Number(d.site));return}
    if('part' in d){part=Number(d.part);selected=-1;update();return}
    if('property' in d){part=0;selected=Number(d.property);current=selected;view=0;render()}
    if('open' in d){part=Number(d.open);if(part!==3)selected=-1}
    if('resolve' in d){setResolved(true)}
    if('reset' in d){selected=-1;part=0;current=0;view=0;setResolved(false)}
    update(true);
  });
  app.addEventListener('change',e=>{
    if(!e.target.matches('select'))return;
    selected=Number(e.target.value);
    update();
    content.querySelector('select').focus({preventScroll:true});
  });
  update();
  app.hidden=false;

})();
