'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {_resolveCostFolder}=require('../netlify/functions/heimdall-drive');
function fixture(entries){
 const calls=[];
 const folder=async(parent,name)=>{calls.push([parent,name]);const id=entries[parent+'|'+name];return id?{id,name}:null};
 return {calls,folder}
}
test('Heimdall 2026 output resolves the actual structured cost folder for each company',async()=>{
 const entries={'root|---Master-- reikningar bokhald':'master','master|Kostnaðarreikningar 2026':'cost','cost|Brunahólf':'bh','cost|Slökkvitæki':'sl','master|Brunahólf 2026':'mixed'};
 for(const [company,sub,id] of [['brunaholf','Brunahólf','bh'],['slokkvitaeki','Slökkvitæki','sl']]){
  const {folder,calls}=fixture(entries);assert.equal((await _resolveCostFolder(folder,company,2026)).id,id);
  assert.deepEqual(calls,[['root','---Master-- reikningar bokhald'],['master','Kostnaðarreikningar 2026'],['cost',sub]]);
 }
});
test('Heimdall fails closed for 2026 missing cost parent or buyer subfolder; never falls back to mixed output',async()=>{
 for(const entries of [{'root|---Master-- reikningar bokhald':'master','master|Brunahólf 2026':'mixed'},{'root|---Master-- reikningar bokhald':'master','master|Kostnaðarreikningar 2026':'cost','master|Brunahólf 2026':'mixed'}]){
  const {folder,calls}=fixture(entries);assert.equal(await _resolveCostFolder(folder,'brunaholf','2026'),null);assert.ok(!calls.some(c=>c[1]==='Brunahólf 2026'))
 }
});
test('Heimdall older year fallback remains only when no structured parent exists',async()=>{
 const {folder}=fixture({'root|---Master-- reikningar bokhald':'master','master|Brunahólf 2025':'legacy'});assert.equal((await _resolveCostFolder(folder,'brunaholf','2025')).id,'legacy')
 const withParent=fixture({'root|---Master-- reikningar bokhald':'master','master|Kostnaðarreikningar 2025':'cost','master|Brunahólf 2025':'legacy'});assert.equal(await _resolveCostFolder(withParent.folder,'brunaholf','2025'),null)
});