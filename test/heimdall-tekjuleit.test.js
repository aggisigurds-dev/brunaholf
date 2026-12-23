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
function fixture(rep,firm='brunaholf',year=2027,radir=[]){
 const host={isConnected:true};
 const context={Date:FixedDate,fullMonths,firms:{brunaholf:'Brunahólf',slokkvitaeki:'Slökkvitæki'},icons:{},searchKey:x=>String(x??''),
  document:{createElement:()=>({}),head:{appendChild(){}}},fetch:async url=>{
   if(url.includes('rekstrarskyrsla'))return {ok:!!rep,json:async()=>rep};
   if(url.includes('fjarmal-yfirlit'))return {ok:true,json:async()=>({leidinni:{bh:{},sl:{}}})};
   if(url.includes('bok-hragogn'))return {ok:true,json:async()=>({felag:firm,ar:year,radir})};
   throw Error('Unexpected read: '+url);
  }};
 const mount=vm.runInNewContext(source+'\nmount',context);
 return mount({host,firm,year,mode:'tekjur',state:{},go(){}}).then(()=>host.innerHTML);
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
