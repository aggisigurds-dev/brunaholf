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
function card(html,title){const m=html.match(new RegExp('<small>'+title+'</small><strong>(.*?)</strong>'));assert.ok(m,title);return m[1];}
function month(html,name){const m=html.match(new RegExp('<b>'+name+'</b><div><i[^>]*></i></div><span>(.*?)</span><button[^>]*>(.*?)</button>'));assert.ok(m,name);return [m[1],m[2]];}
const paid={status:'PAID',d:'2027-01-05',gross:12400};
test('January annual total, no future month leakage and accurate VAT bases',async()=>{
 const html=await fixture({til:'2027-01-10',timabil:[{k:'a1'},{k:'ar'}],bh:{virdi:[10000,10000]}},'brunaholf',2027,[paid]);
 assert.equal(card(html,'Áunnið virði án VSK \\(áætlað\\)'),'10.000 kr.');
 assert.equal(card(html,'Gildir reikningar með VSK'),'12.400 kr.');
 assert.equal(month(html,'Janúar')[0],'10.000 kr.');
 assert.match(month(html,'Janúar')[1],/^12\.400 kr\./);
 assert.equal(month(html,'Febrúar')[0],'—');
 assert.match(month(html,'Febrúar')[1],/^—/);
 assert.match(html,/til 10-01-2027/);
 assert.doesNotMatch(html,/Áunnið virði með VSK/);
});
test('full previous year and legitimate zero for Slökkvitæki',async()=>{
 const timabil=fullMonths.map((_,i)=>({k:'a'+(i+1)})).concat({k:'ar'});
 const html=await fixture({til:'2026-12-31',timabil,sl:{samtals:[0,...Array(11).fill(100),1100]}},'slokkvitaeki',2026);
 assert.equal(card(html,'Tekjur án VSK'),'1.100 kr.');
 assert.equal(month(html,'Janúar')[0],'0 kr.');
 assert.equal(month(html,'Desember')[0],'100 kr.');
});
test('unavailable report is not zero; issued rows can still be shown',async()=>{
 const html=await fixture(null,'brunaholf',2027,[paid]);
 assert.equal(card(html,'Áunnið virði án VSK \\(áætlað\\)'),'—');
 assert.equal(card(html,'Gildir reikningar með VSK'),'12.400 kr.');
 assert.equal(month(html,'Janúar')[0],'—');
 assert.match(html,/Rekstrarskýrsla náðist ekki/);
});
