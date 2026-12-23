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
  "eigna": "Kt. 6005080400\nHelluhrauni 10\nSeljandi:\nBrunahólf Slökkvitæki ehf\nKaupandi:\nDæmi ehf.\nÍtarupplýsingar seljanda:\nKt. kaupanda: 1234567890\nREIKNINGUR\nReikningsnr. 3456\nVörunúmer Lýsing Fjöldi Einingaverð Afsl.% Upphæð VSK\n101 Hleðsla 2 500\nSamtals með VSK 1.240\nTil greiðslu 0",
  "ownOld": "Slökkvitæki ehf.\nHelluhrauni 10\n220 Hafnarfjörður\n600508-0400\nPrófunarfélag ehf.\nSýnisgata 1\n123 Reykjavík\n123456-7890\nReikningur R-001234\nDagsetning: 23.12.2026\nVörunúmer Lýsing Fjöldi Einingaverð Afsl.% Upphæð VSK\n101 Eldteppi 1 1000\nSamtals með VSK 1.240 kr.",
  "ownPayday": "Slökkvitæki ehf.\nSími: 5555555\nKt. 600508-0400\nPrófunarfélag ehf.\nSýnisgata 1\n120 Reykjavík\nKt. 123456-7890\nReikningur nr. R-001235\nDagsetning: 23.12.2026\nVörunúmer\nLýsing\nFjöldi\nEiningaverð\n300\nAkstur\n1\n320\nSkýrslugerð\n1\n315 Ársskoðun brunakerfis 1 1000\nSamtals með VSK 1.240 kr.",
  "ownNoBuyer": "Slökkvitæki ehf.\nSími: 5555555\nKt. 600508-0400\nViðtakandi:\nReikningur nr. R-001237\nVörunúmer\nLýsing\nMagn\nAkstur\n1\nSkýrslugerð\n1\nSamtals 1240",
  "eignaLate": "Kt. 6005080400\nHelluhrauni 10\nSeljandi:\nBrunahólf Slökkvitæki ehf\nKaupandi:\nSýnisfélag ehf.\nÍtarupplýsingar seljanda:\nKt. kaupanda: 1234567890\nViðbótarupplýsingar 1\nViðbótarupplýsingar 2\nViðbótarupplýsingar 3\nViðbótarupplýsingar 4\nViðbótarupplýsingar 5\nViðbótarupplýsingar 6\nViðbótarupplýsingar 7\nViðbótarupplýsingar 8\nViðbótarupplýsingar 9\nViðbótarupplýsingar 10\nViðbótarupplýsingar 11\nViðbótarupplýsingar 12\nViðbótarupplýsingar 13\nViðbótarupplýsingar 14\nViðbótarupplýsingar 15\nViðbótarupplýsingar 16\nViðbótarupplýsingar 17\nViðbótarupplýsingar 18\nViðbótarupplýsingar 19\nViðbótarupplýsingar 20\nViðbótarupplýsingar 21\nViðbótarupplýsingar 22\nViðbótarupplýsingar 23\nViðbótarupplýsingar 24\nViðbótarupplýsingar 25\nViðbótarupplýsingar 26\nViðbótarupplýsingar 27\nViðbótarupplýsingar 28\nViðbótarupplýsingar 29\nViðbótarupplýsingar 30\nViðbótarupplýsingar 31\nViðbótarupplýsingar 32\nViðbótarupplýsingar 33\nViðbótarupplýsingar 34\nREIKNINGUR\nReikningsnr. 00001234\nVörunúmer Lýsing Fjöldi Einingaverð Afsl.% Upphæð VSK\n101 Hleðsla 2 500\nSamtals með VSK 1.240\nTil greiðslu 0",
  "eignaNumbered": "Kt. 6005080400\nHelluhrauni 10\nSeljandi:\nBrunahólf Slökkvitæki ehf\nKaupandi:\nSýnisfélag ehf.\nÍtarupplýsingar seljanda:\nKt. kaupanda: 1234567890\nViðbótarupplýsingar 1\nViðbótarupplýsingar 2\nViðbótarupplýsingar 3\nViðbótarupplýsingar 4\nViðbótarupplýsingar 5\nViðbótarupplýsingar 6\nViðbótarupplýsingar 7\nViðbótarupplýsingar 8\nViðbótarupplýsingar 9\nViðbótarupplýsingar 10\nViðbótarupplýsingar 11\nViðbótarupplýsingar 12\nViðbótarupplýsingar 13\nViðbótarupplýsingar 14\nViðbótarupplýsingar 15\nViðbótarupplýsingar 16\nViðbótarupplýsingar 17\nViðbótarupplýsingar 18\nViðbótarupplýsingar 19\nViðbótarupplýsingar 20\nViðbótarupplýsingar 21\nViðbótarupplýsingar 22\nViðbótarupplýsingar 23\nViðbótarupplýsingar 24\nViðbótarupplýsingar 25\nViðbótarupplýsingar 26\nViðbótarupplýsingar 27\nViðbótarupplýsingar 28\nViðbótarupplýsingar 29\nViðbótarupplýsingar 30\nViðbótarupplýsingar 31\nViðbótarupplýsingar 32\nViðbótarupplýsingar 33\nViðbótarupplýsingar 34\nREIKNINGUR\nReikningsnr. 00001234\nVörunúmer Lýsing Fjöldi Einingaverð Afsl.% Upphæð VSK\n1. Yfirferð · Léttvatnstæki 1,00 H87 1.000,00 S 1.000,00 1.240,00\n2. Skýrslugerð 1,00 H87 3.500,00 S 3.500,00 4.340,00\n3. Akstur 2,00 H87 3.500,00 S 7.000,00 8.680,00\nSamtals með VSK 14.260\nTil greiðslu 0",
  "reportSigned": "Helluhrauni 10, 220 Hafnarfjörður\nSími: 565 4080, kt. 600508-0400\nSkýrsla vegna úttektar á brunaslöngum, slökkvitækjum og öðrum búnaði (ef við á) hjá\nfyrirtækinu Dæmi (bílakjallari) 210 Kópavogi. Kt 123456-7890\nTæki voru yfirfarin af Slökkvitæki ehf í apríl 2024\nSlökkvitæki léttvatn 6-9 ltr. Fjöldi: 3 Í lagi: Já\nFyrir hönd Slökkvitæki ehf",
  "reportAlarmLegacy": "Viðtökupróf/Árleg prófun\nBrunaviðvörunarkerfi\nVerkkaupi Dæmi ehf. Kennitala 1234567890 Heimilisf. Sýnisgata\nVerktaki: Slökkvitæki ehf Heimilisf. Helluhraun 10 Kt: 600508-0400 Sími: 5555555\nNæsta skoðun kerfis\nPrófun á stjórnstöð"
};
const expected={"shop":"shop","legacy":"shop","ext":"extinguisherInvoice","alarm":"alarmInvoice","inbound":"expense","report":"extinguisherReport","alarmReport":"alarmReport","legacyIncoming":"expense","ambig":"review","oldReport":"extinguisherReport","newTwoCols":"alarmInvoice","other":"review","incomingExplicitSeller":"expense","oldStolpi":"expense","veldix":"expense","eigna":"shop","ownOld":"shop","ownPayday":"alarmInvoice","ownNoBuyer":"extinguisherInvoice","eignaLate":"shop","eignaNumbered":"extinguisherInvoice","reportSigned":"extinguisherReport","reportAlarmLegacy":"alarmReport"};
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
 assert.equal(parse(fixtures.reportSigned.replace('600508-0400','333333-3333')).docClass,'review');
 assert.equal(parse(fixtures.reportSigned.replaceAll('Slökkvitæki ehf','Erlendur birgir ehf')).docClass,'review');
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
test('our issuer first, external customer after address; bare and labeled buyer KT',async()=>{
 const {parse}=await reader;
 for(const key of ['ownOld','ownPayday'])assert.equal(parse(fixtures[key]).recipientKt,'1234567890');
 assert.equal(parse(fixtures.ownNoBuyer).recipientKt,'');assert.match(parse(fixtures.ownNoBuyer).classificationReason,/Viðtakandi óstaðfestur/);
 const late=parse(fixtures.eignaLate);assert.equal(late.no,'00001234');assert.equal(late.amount,'1240');
});