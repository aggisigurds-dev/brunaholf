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
  const views = [...root.querySelectorAll('[data-g-view]')];
  const properties = [...root.querySelectorAll('[data-g-property]')];
  const results = root.querySelector('#g-results');
  const phone = root.querySelector('.g-phone');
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
  function showDocument(i){
    const item = examples[current];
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
})();
