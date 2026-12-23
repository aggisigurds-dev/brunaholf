// Heimdall revenue view: exercise mount with the annual API’s real period shape.
// All rows and network responses are synthetic; no financial service calls.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../js/bokhald-tekjuleit.js'),'utf8')
  .replace(/^import .*$/gm,'').replace('export async function mount','async function mount');
const fullMonths = ['Janúar','Febrúar','Mars','Apríl','Maí','Júní','Júlí','Ágúst','September','Október','Nóvember','Desember'];
const FixedDate = class extends Date { constructor(...args){super(...(args.length?args:['2027-01-10T10:00:00Z']))} };
function fixture(rep,firm='brunaholf',year=2027,radir=[],interactive=false){
 const dlg={open:false,showModal(){this.open=true},close(){this.open=false}};
 const host={isConnected:true,querySelector:()=>dlg};
 const state={},routes=[];
 const context={Date:FixedDate,fullMonths,firms:{brunaholf:'Brunahólf',slokkvitaeki:'Slökkvitæki'},icons:{},searchKey:x=>String(x??''),
  document:{createElement:()=>({}),head:{appendChild(){}}},fetch:async url=>{
   if(url.includes('rekstrarskyrsla'))return {ok:!!rep,json:async()=>rep};
   if(url.includes('fjarmal-yfirlit'))return {ok:true,json:async()=>({leidinni:{bh:{},sl:{}}})};
   if(url.includes('bok-hragogn'))return {ok:true,json:async()=>({felag:firm,ar:year,radir})};
   throw Error('Unexpected read: '+url);
  }};
 const mount=vm.runInNewContext(source+'\nmount',context);
 return mount({host,firm,year,mode:'tekjur',state,go(k){routes.push(k)}}).then(()=>interactive?{host,dlg,state,routes}:host.innerHTML);
}
function card(html,title){const m=html.match(new RegExp('<small>'+title+'</small><strong>(.*?)</strong>(.*?)</button>'));assert.ok(m,title);return [m[1],m[2]];}
function month(html,name){const m=html.match(new RegExp('<b>'+name+'</b>(.*?)</button>'));assert.ok(m,name);return m[1];}
const paid={status:'PAID',d:'2027-01-05',gross:12400,net:10000};
test('January annual total, gross first, both VAT bases and no future month leakage',async()=>{
 const html=await fixture({til:'2027-01-10',timabil:[{k:'a1'},{k:'ar'}],bh:{virdi:[10000,10000],virdi_mvsk:[12400,12400]}},'brunaholf',2027,[paid]);
 const earned=card(html,'Áunnið virði \\(áætlað\\)');
 assert.equal(earned[0],'12.400 kr.');
 assert.match(earned[1],/Áætlað með 24% VSK/);
 assert.match(earned[1],/10\.000 kr\. án VSK/);
 const issued=card(html,'Gildir reikningar');
 assert.equal(issued[0],'12.400 kr.');
 assert.match(issued[1],/10\.000 kr\. án VSK/);
 assert.match(month(html,'Janúar'),/12\.400 kr\./);
 assert.match(month(html,'Janúar'),/10\.000 kr\. án VSK/);
 assert.doesNotMatch(month(html,'Febrúar'),/12\.400|10\.000/);
 assert.match(html,/til 10-01-2027/);
});
test('full previous year and legitimate zero for Slökkvitæki',async()=>{
 const timabil=fullMonths.map((_,i)=>({k:'a'+(i+1)})).concat({k:'ar'});
 const html=await fixture({til:'2026-12-31',timabil,sl:{samtals:[0,...Array(11).fill(100),1100],samtals_mvsk:[0,...Array(11).fill(111),1221]}},'slokkvitaeki',2026);
 assert.equal(card(html,'Tekjur')[0],'1.221 kr.');
 assert.match(card(html,'Tekjur')[1],/1\.100 kr\. án VSK/);
 assert.match(month(html,'Janúar'),/0 kr\./);
 assert.match(month(html,'Desember'),/111 kr\./);
});
test('unavailable report and missing net are not zero',async()=>{
 const html=await fixture(null,'brunaholf',2027,[{...paid,net:null}]);
 assert.equal(card(html,'Áunnið virði \\(áætlað\\)')[0],'—');
 assert.equal(card(html,'Gildir reikningar')[0],'12.400 kr.');
 assert.match(card(html,'Gildir reikningar')[1],/Án VSK: óstaðfest/);
 assert.match(html,/Rekstrarskýrsla náðist ekki/);
});
test('annual API sums actual gross for mixed VAT, including historic gross, and never fabricates missing gross',()=>{
 const {arid}=require('../netlify/functions/_rekstur.js');
 const g={solur:[{id:1,status:'final',upphaed_an_vsk:10000,samtals:11100,created_at:'2027-01-06'},{id:2,status:'final',upphaed_an_vsk:10000,samtals:12400,created_at:'2027-01-07'}],stolpi:[{dags:'2027-01-07',upphaed:1240}]};
 const r=arid(2027,'2027-01-10',g);
 assert.deepEqual(r.timabil.map(x=>x.k),['a1','ar']);
 assert.deepEqual(r.sl.samtals,[21000,21000]);
 assert.deepEqual(r.sl.samtals_mvsk,[24740,24740]);
 const missing=arid(2027,'2027-01-10',{solur:[{id:1,status:'final',upphaed_an_vsk:10000,created_at:'2027-01-06'}]});
 assert.deepEqual(missing.sl.samtals_mvsk,[null,null]);
});

test('sales breakdown clicks exact payment method and month, invoice clicks select issued only',async()=>{
 const rows=[{d:'2027-01-04',n:'S-1',src:'app',method:'kort',gross:1240,net:1000},{d:'2027-01-04',n:'K-1',src:'app',method:'kort',gross:-124,net:-100,credit:true},{d:'2027-01-05',n:'S-2',src:'app',method:'reidufe',gross:1110,net:1000}];
 const {host,dlg,state,routes}=await fixture({til:'2027-01-10',timabil:[{k:'a1'},{k:'ar'}],sl:{samtals:[1900,1900],samtals_mvsk:[2226,2226],faerslur:rows}},'slokkvitaeki',2027,[paid,{...paid,status:'DRAFT',gross:999999}],true);
 const click=k=>host.onclick({target:{closest:()=>({dataset:{ht:k}})}});
 assert.equal(card(host.innerHTML,'Gildir reikningar')[0],'12.400 kr.');
 assert.equal(card(host.innerHTML,'Kort')[0],'1.116 kr.');
 click('revenue:kort');assert.equal(dlg.open,true);assert.match(dlg.innerHTML,/S-1/);assert.match(dlg.innerHTML,/K-1/);assert.doesNotMatch(dlg.innerHTML,/S-2/);assert.match(dlg.innerHTML,/1\.116 kr\./);
 click('drill-close');assert.equal(dlg.open,false);
 click('revenue:m1');assert.match(dlg.innerHTML,/2\.226 kr\./);assert.match(dlg.innerHTML,/S-2/);
 click('drill-close');click('m:0');assert.equal(state.sala.status,'issued');assert.equal(state.sala.month,'01');assert.deepEqual(routes,['sala']);
});
test('annual drill rows reconcile across months, including later credit and Stólpi; excluded void and incomplete sales never enter',()=>{
 const {arid}=require('../netlify/functions/_rekstur.js');
 const base={status:'final',greitt_med:'kort',upphaed_an_vsk:1000,samtals:1240,created_at:'2027-01-06'};
 const g={sundur:true,voidIds:[3],solur:[{...base,id:1,num:'S1'},{...base,id:2,num:'K1',credit_of:1,is_credit:true,greitt_med:'reikningur',upphaed_an_vsk:-100,samtals:-124,created_at:'2028-01-01'},{...base,id:3,status:'void'},{...base,id:4,credit_of:3},{...base,id:5,status:'draft'},{...base,id:6,num:'S6',greitt_med:'reidufe',created_at:'2027-08-10'},{...base,id:7,num:'S7',greitt_med:'reikningur',created_at:'2027-08-11'}],stolpi:[{reikn_nr:'ST1',dags:'2027-01-03',upphaed:1240}]};
 const report=arid(2027,'2027-12-31',g), rows=report.sl.faerslur;
 assert.equal(rows.length,5);
 const credit=rows.find(r=>r.n==='K1');assert.equal(credit.method,'kort');assert.equal(credit.d,'2027-01-06');
 for(let i=0;i<13;i++){
   const subset=i===12?rows:rows.filter(r=>Number(r.d.slice(5,7))===i+1);
   assert.equal(Math.round(subset.reduce((n,r)=>n+r.net,0)),report.sl.samtals[i]);
   assert.equal(Math.round(subset.reduce((n,r)=>n+r.gross,0)),report.sl.samtals_mvsk[i]);
 }
 assert.equal(arid(2027,'2027-12-31',{...g,sundur:false}).sl.faerslur,undefined);
});
