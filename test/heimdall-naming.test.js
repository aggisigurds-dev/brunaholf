'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const reader=import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../heimdall/reader.js'),'utf8')).toString('base64'));
const demo={vendor:'Dæmi ehf',kt:'1234567890',no:'R-000123',date:'2026-08-17',amount:'54163',card:'1234',kind:'Reikningur',ext:'pdf',original:'invoice.pdf'};
test('readable default exact format with leading zeroes, dashes, dot date and grouped ISK',async()=>{
 const {filename,pattern}=await reader;
 assert.equal(filename(demo,pattern),'Dæmi ehf - 123456-7890 - R 000123 - 17.08.26 - 54.163 kr.pdf');
 assert.equal(filename({...demo,no:'R 000123',kt:'123456-7890'},pattern),filename(demo,pattern));
});
test('missing values never invented, sign and extension retained, other references not altered',async()=>{
 const {filename}=await reader;
 assert.equal(filename({...demo,kt:'',no:'INV-45',date:'',amount:'-1234.50',ext:'png'}),'Dæmi ehf - INV-45 - -1.234,5 kr.png');
 assert.equal(filename({...demo,amount:'0'}),'Dæmi ehf - 123456-7890 - R 000123 - 17.08.26 - 0 kr.pdf');
 assert.equal(filename({...demo,amount:'unknown',date:'2026-02-30'}),'Dæmi ehf - 123456-7890 - R 000123.pdf');
 assert.match(filename({...demo,vendor:'X'.repeat(180)}),/R 000123 - 17\.08\.26 - 54\.163 kr\.pdf$/);
});
test('old automatic templates migrate; manual names and distinct custom rules preserved',async()=>{
 const {filename,pattern,previousPatterns,currentPattern,migrateNaming}=await reader;
 const previous=previousPatterns.at(-1),old=filename(demo,previous);
 const prefs={pattern:previous,sharedPattern:previous,namingVersion:1};
 const rows=[{...demo,custom:old},{...demo,custom:old,manualName:true},{...demo,custom:'Sérstakt nafn.pdf'}];
 assert.equal(migrateNaming(prefs,rows),true);assert.equal(prefs.pattern,pattern);assert.equal(prefs.sharedPattern,pattern);assert.equal(prefs.namingVersion,2);
 assert.equal(rows[0].custom,'');assert.equal(rows[1].custom,old);assert.equal(rows[2].custom,'Sérstakt nafn.pdf');
 assert.equal(migrateNaming(prefs,rows),false);assert.equal(currentPattern(previous),pattern);
 const manual={pattern:'{birgir}_{iso}',customPattern:true};migrateNaming(manual,[]);assert.equal(manual.pattern,'{birgir}_{iso}');
 assert.equal(filename(demo,manual.pattern),'Dæmi-ehf_2026-08-17.pdf');
});
test('OCR reads a spaced R series number, not just a hyphenated one',async()=>{
 const {parse,filename}=await reader;
 const result=parse('Dæmi ehf\nKt: 123456-7890\nReikningur nr: R 000123\nDagsetning: 17.08.2026\nSamtals með VSK 54.163 kr');
 assert.equal(result.no,'R 000123');assert.equal(filename({...result,ext:'pdf',original:'scan.pdf'}),'Dæmi ehf - 123456-7890 - R 000123 - 17.08.26 - 54.163 kr.pdf');
});
