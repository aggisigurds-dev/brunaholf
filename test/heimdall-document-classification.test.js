// Synthetic text extraction fixtures (not production invoices). Test the same parser called by PDF/OCR extract().
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{resolve}=require('node:path');
const moduleOf=file=>import('data:text/javascript;base64,'+Buffer.from(readFileSync(resolve(__dirname,'../heimdall',file),'utf8')).toString('base64'));
const reader=moduleOf('reader.js'),gogn=moduleOf('gogn.js');
const fixtures={
  "shop": "Slökkvitæki ehf.\nKennitala: 600508-0400\nVSK nr: 12345\nReikningur nr. R-12345\nKaupandi: Dæmi ehf.\nKennitala: 123456-7890\nDagsetning: 22.12.2026\nVörunúmer Lýsing Magn Verð\n101 Eldvarnarteppi 2 4000\nSamtals með VSK: 4.960 kr.",
  "legacy": "Akstursþjónustan ehf.\nAkstursþjónustan ehf.\nKennitala: 123456-7890\nSlökkvitæki ehf.\nKt: 600508-0400\nVSK nr: 12345\nReikningur nr. 108209\nDagsetning: 22.12.2026\nVörunúmer Lýsing Magn Verð\n11 Hleðsla 1 700\nSamtals: 868",
  "ext": "Seljandi: Slökkvitæki ehf.\nKennitala: 600508-0400\nViðskiptavinur: Verkfélag ehf.\nKennitala: 123456-7890\nReikningur nr. 123456\nDagsetning: 12.12.2026\nVörunúmer Lýsing Magn Verð\nAkstur\nSkýrslugerð\nHleðsla 2 700\nSamtals: 4.960",
  "alarm": "Seljandi: Slökkvitæki ehf.\nKennitala: 600508-0400\nViðskiptavinur: Verkfélag ehf.\nKennitala: 123456-7890\nReikningur nr. 123456\nDagsetning: 12.12.2026\nVörunúmer Lýsing Magn Verð\n300 Akstur 1 900\n320 Skýrslugerð 1 900\n315 Ársskoðun brunakerfis 1 900\nSamtals: 4.960",
  "inbound": "Seljandi: Utanaðkomandi ehf.\nKennitala: 123456-7890\nKaupandi: Slökkvitæki ehf.\nKennitala: 600508-0400\nReikningur nr. 123456\nDagsetning: 12.12.2026\nVörunúmer Lýsing Magn Verð\n300 Akstur 1 900\nSamtals: 4.960",
  "report": "Úttektarskýrsla slökkvitækja\nÚtgefandi: Slökkvitæki ehf.\nKennitala: 600508-0400\nViðskiptavinur: Verk ehf.\nStaðsetning: Gata\nDagsetning: 1.12.2026\nTegund Magn Raðnúmer\nDuft 1 12798",
  "alarmReport": "Úttektarskýrsla brunaviðvörunarkerfis\nÚtgefandi: Slökkvitæki ehf.\nKennitala: 600508-0400\nViðskiptavinur: Verk ehf.\nDagsetning: 1.12.2026\nStjórnstöð brunakerfis\nReykskynjarar í lagi",
  "legacyIncoming": "Slökkvitæki ehf.\nKennitala: 600508-0400\nHafnarfjörður\nReikningur nr. 771024\nDagsetning: 12.12.2026\nVörunúmer Lýsing Magn Verð\n101 Hleðsla 1 900\nSamtals: 1.116\nYtri birgir ehf.\nKennitala: 123456-7890\nVSK nr. 32143",
  "ambig": "Reikningur nr. 881\nDagsetning: 12.12.2026\nSlökkvitæki ehf.\nKennitala: 600508-0400\nSími 5123\nYtri birgir ehf.\nKennitala: 123456-7890\nVörunúmer Lýsing Magn Verð\nAkstur 1 900\nSamtals: 1116",
  "oldReport": "Úttekt slökkvitækja\nFyrirtæki ehf.\nKennitala: 123456-7890\nSlökkvitæki ehf.\nKennitala: 600508-0400\nSími 5555555\nStaðsetning: Verkstaður\nDagsetning: 11.12.2026\nTegund Magn Raðnúmer\nDuft 1 50098",
  "newTwoCols": "Seljandi     Kaupandi\nSlökkvitæki ehf.     Verk ehf.\nKt: 600508-0400     Kt: 123456-7890\nReikningur nr. 3012\nVörunúmer Lýsing Magn Verð\n300 Akstur 1 900\nSamtals: 900",
  "other": "Slökkvitæki ehf.\nKennitala: 600508-0400\nVSK nr. 1234\nKaupandi: Verk ehf.\nKennitala: 123456-7890\nReikningur nr. 886\n230 Reykjanesbær\nSamtals: 1000",
  "incomingExplicitSeller": "Slökkvitæki ehf.\nKennitala: 600508-0400\nHafnarfjörður\nReikningur nr. 771024\nDagsetning: 12.12.2026\nVörunúmer Lýsing Magn Verð\n101 Hleðsla 1 900\nSamtals: 1.116\nSeljandi: Ytri birgir ehf.\nKennitala: 123456-7890",
  "oldStolpi": "Slökkvitæki ehf\n600508-0400\nHelluhrauni 10\n220 Hafnarfirði\nVörunúmer Lýsing Fjöldi Einingaverð Afsl.% Upphæð VSK\n400 Reikningsþjónusta 1 2500\n01.11.26\nKrafa í banka\n15.11.26\nSamtals með VSK 3.100\n241752\nGamalt bókhald ehf\nBorgartúni 1\nKt. 234567-8901 – Vsknr. 101038\nReikningur",
  "veldix": "Reikningur\nSlökkvitæki ehf Búnaðarsali ehf\nHelluhrauni 10 Íshella 10\n6005080400 221 Hafnarfirði\nReikn.færist á viðskm. 6005080400\nReikningsnr. SR-123456\nDags. fylgiskjals 15.11.2026\nHeimasíða bunadarsali.is\nKennitala fyrirtækis 3456789012\nSamtals ISK með VSK 1.240",
  "eigna": "Kt. 6005080400\nHelluhrauni 10\nSeljandi:\nBrunahólf Slökkvitæki ehf\nKaupandi:\nDæmi ehf.\nÍtarupplýsingar seljanda:\nKt. kaupanda: 1234567890\nREIKNINGUR\nReikningsnr. 3456\nVörunúmer Lýsing Fjöldi Einingaverð Afsl.% Upphæð VSK\n101 Hleðsla 2 500\nSamtals með VSK 1.240\nTil greiðslu 0"
};
const expected={"shop":"shop","legacy":"shop","ext":"extinguisherInvoice","alarm":"alarmInvoice","inbound":"expense","report":"extinguisherReport","alarmReport":"alarmReport","legacyIncoming":"expense","ambig":"review","oldReport":"extinguisherReport","newTwoCols":"alarmInvoice","other":"review","incomingExplicitSeller":"expense","oldStolpi":"expense","veldix":"expense","eigna":"shop"};
for(const [name,raw] of Object.entries(fixtures))test('Heimdall classifier: '+name,async()=>{
 const {parse}=await reader;const doc=parse(raw);assert.equal(doc.docClass,expected[name]);assert.ok(doc.classificationReason);
 if(doc.docClass==='expense'){
  assert.equal(doc.detectedCompany,'Slökkvitæki ehf.');assert.equal(doc.recipientKt,'6005080400');assert.notEqual(doc.kt,'6005080400')
 }
 if(['shop','extinguisherInvoice','alarmInvoice','extinguisherReport','alarmReport'].includes(doc.docClass)){
  assert.equal(doc.detectedCompany,'Slökkvitæki ehf.');assert.equal(doc.kt,'6005080400')
 }
 if(doc.docClass.endsWith('Report')){assert.equal(doc.kind,'Skýrsla');assert.equal(doc.amount,'')}
 if(doc.docClass==='review')assert.equal(doc.detectedCompany,'')
});
test('Samtals með VSK wins over remaining zero after payment',async()=>{
 const {parse}=await reader;assert.equal(parse(fixtures.eigna).amount,'1240')
});
test('company-name / KT disagreement, unknown source, intercompany and multiple invoices all require review',async()=>{
 const {parse}=await reader;
 assert.equal(parse(fixtures.inbound.replace('Slökkvitæki ehf.','Brunahólf ehf.')).docClass,'review');
 assert.equal(parse('Reikningur nr. 150\nSamtals: 1000\nSlökkvitæki ehf.').docClass,'review');
 assert.equal(parse(fixtures.shop.replace('Dæmi ehf.','Brunahólf ehf.').replace('123456-7890','520417-2300')).docClass,'review');
 assert.equal(parse(fixtures.shop+'\nReikningur nr. R-67890').docClass,'review');
});
test('Brunahólf is not automatically Slökkvitæki shop or inspection sale',async()=>{
 const {parse}=await reader;const r=parse(fixtures.ext.replace('Slökkvitæki ehf.','Brunahólf ehf.').replace('600508-0400','520417-2300'));
 assert.equal(r.docClass,'otherSale');assert.equal(r.detectedCompany,'Brunahólf ehf.')
});
test('only an approved incoming invoice for its verified buyer reaches local purchase movements or cost output guard',async()=>{
 const {parse}=await reader,{isExpenseDocument,movements}=await gogn;
 const docs=Object.entries(fixtures).map(([id,raw])=>{const d=parse(raw);return {...d,id,done:1,company:d.detectedCompany}})
 const expense=docs.find(d=>d.id==='inbound');
 assert.equal(isExpenseDocument(expense),true);
 assert.equal(isExpenseDocument({...expense,done:false}),false);
 assert.equal(isExpenseDocument({...expense,company:'Brunahólf ehf.'}),false);
 assert.equal(isExpenseDocument({...expense,kt:'6005080400'}),false);
 assert.equal(isExpenseDocument({...expense,docClass:'shop'}),false);
 assert.equal(isExpenseDocument({...expense,docClass:'review'}),false);
 const local=[expense,...docs.filter(d=>d.docClass!=='expense'),{id:'legacy',done:1,company:'Slökkvitæki ehf.',vendor:'Old unknown',kind:'Reikningur'}];
 const list=movements({local}).list.flatMap(g=>g.rows);
 assert.equal(list.length,1);assert.equal(list[0].type,'Kaup');assert.equal(list[0].local,'inbound')
});