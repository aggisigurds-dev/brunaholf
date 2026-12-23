export const kinds=['Reikningur','Kvittun','Kreditreikningur','Yfirlit','Tilboð','Samningur','Annað'];
export const categories=['Óflokkað','Efni','Verkstæði','Lager','Verk','Rekstur','Bíll','Hugbúnaður','Annað'];
export const pattern='{birgir} - {kennitala} - {numer} - {dagsetning} - {upphaed}';
export const previousPatterns=['{dagsetning}_{numer}_{birgir}_{kennitala}_{upphaed}','{birgir}_{dagsetning}_{numer}_{upphaed}','{birgir}_{dagsetning}_{numer}_{upphaed}_{kort}'];
const clean=s=>String(s??'').normalize('NFC').replace(/[^\p{L}\p{N}.-]+/gu,'-').replace(/^[-.]+|[-.]+$/g,'');
const readable=s=>String(s??'').normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1F]/g,'-').replace(/\s+/g,' ').trim();
export function safeName(stem,ext){return (stem.replace(/[<>:"/\\|?*\x00-\x1F]/g,'-').replace(/^[. ]+|[. ]+$/g,'').slice(0,145)||'Skjal')+'.'+ext}
const dots=iso=>/^\d{4}-\d{2}-\d{2}$/.test(iso||'')&&readDate(iso,true)===iso?iso.slice(8,10)+'.'+iso.slice(5,7)+'.'+iso.slice(2,4):'';
const ktName=kt=>{const s=String(kt??'').trim();return /^\d{6}-?\d{4}$/.test(s)?s.replace('-','').replace(/^(\d{6})(\d{4})$/,'$1-$2'):''};
const numberName=no=>String(no??'').trim().replace(/^R[\s_-]*(\d+)$/i,'R $1');
const amountName=amount=>{
 const s=String(amount??'').trim();
 if(!/^-?\d+(?:\.\d+)?$/.test(s)||!Number.isFinite(Number(s)))return '';
 return new Intl.NumberFormat('de-DE',{maximumFractionDigits:20}).format(Number(s))+' kr'
};
export const currentPattern=rule=>!rule||previousPatterns.includes(rule)?pattern:rule;
export function filename(d,rule){
 const vals={dagsetning:displayDate(d.date),kort:/^\d{4}$/.test(d.card)?d.card:'',iso:d.date,numer:d.no,birgir:d.vendor,kennitala:d.kt,upphaed:d.amount,tegund:d.kind,flokkur:d.category};
 const template=String(rule||pattern);
 let stem;
 if(template.includes(' - ')){
  const human={...vals,dagsetning:dots(d.date),numer:numberName(d.no),kennitala:ktName(d.kt),upphaed:amountName(d.amount)};
  const parts=template.split(/\s+-\s+/).map(part=>readable(part.replace(/\{(\w+)\}/g,(_,key)=>readable(human[key])))).filter(Boolean);
  // Keep the invoice metadata even when a long supplier name would exceed the filename limit.
  if(template===pattern&&parts.length>1&&parts.join(' - ').length>145&&human.birgir){
   const rest=parts.slice(1).join(' - ');parts[0]=parts[0].slice(0,Math.max(1,142-rest.length)).trim()
  }
  stem=parts.join(' - ');
 }else{
  // Existing custom underscore templates retain their historical value formatting.
  stem=template.replace(/\{(\w+)\}/g,(_,key)=>clean(vals[key])).replace(/_{2,}/g,'_').replace(/^_+|_+$/g,'')
 }
 return safeName(stem||String(d.original||'').replace(/\.[^.]+$/,''),d.ext);
}
export function migrateNaming(prefs,rows){
 const before=JSON.stringify(prefs);
 if(!prefs.pattern||previousPatterns.includes(prefs.pattern))prefs.pattern=pattern;
 if(previousPatterns.includes(prefs.sharedPattern))prefs.sharedPattern=pattern;
 prefs.namingVersion=2;
 const defaults=[...previousPatterns,previousPatterns[0].replace('{dagsetning}','{iso}')];
 for(const d of rows){
  if(d.custom&&!d.manualName&&defaults.some(rule=>filename(d,rule)===d.custom))d.custom=''
 }
 return before!==JSON.stringify(prefs)
}
export function money(v){
 let s=String(v??'').replace(/[^\d,.-]/g,'');if(!s)return '';
 if(/,\d\d?$/.test(s))s=s.replaceAll('.','').replace(',','.');
 else if(/\.\d\d?$/.test(s))s=s.replaceAll(',','');
 else s=s.replace(/[.,]/g,'');
 return /^-?\d+(\.\d+)?$/.test(s)?String(Number(s)):'';
}
// PDF text is often stored in drawing order rather than invoice order.
// Reconstruct rows while retaining inter-column gaps and split Icelandic glyphs.
function pageText(data){
 const runs=[], lines=[]
 for(const item of data.items){
  if(!item.str?.trim())continue
  const [, , , , x,y]=item.transform
  runs.push({x,y,right:x+item.width,h:item.height||10,str:item.str})
 }
 for(const r of runs.sort((a,b)=>b.y-a.y||a.x-b.x)){
  let row=lines.at(-1)
  if(!row||Math.abs(row.y-r.y)>Math.min(3,r.h*.3))lines.push(row={y:r.y,runs:[]})
  row.runs.push(r)
 }
 return lines.map(row=>{
  let end=null, s=''
  for(const r of row.runs.sort((a,b)=>a.x-b.x)){
   const gap=end==null?0:r.x-end
   s+=(gap>14?'   ':gap>1.4?' ':'')+r.str
   end=r.right
  }
  return s.trim()
 }).join('\n')
}
const months='janúar febrúar mars apríl maí júní júlí ágúst september október nóvember desember'.split(' ')
export const displayDate=iso=>iso?iso.split('-').reverse().join('-'):''
export function readDate(s,short=false){
 const numeric=s.match(/\b(?:(20\d\d)[./-](\d\d?)[./-](\d\d?)|(\d\d?)[./-](\d\d?)[./-](20\d\d|\d\d))\b/)
 const named=s.toLowerCase().match(/\b(\d\d?)\.?\s+([\p{L}]{3,10})\.?\s+(20\d\d)\b/u)
 if(!numeric&&!named)return ''
 let [y,m,d]=numeric?[numeric[1]||numeric[6],numeric[2]||numeric[5],numeric[3]||numeric[4]]:
  [named[3],String(months.findIndex(n=>n.startsWith(named[2]))+1),named[1]]
 if(y.length===2){if(!short)return '';y='20'+y}
 const iso=[y,m,d].map(x=>x.padStart(2,'0')).join('-')
 return Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso?iso:''
}
function invoiceDate(lines){
 for(const label of [/reikningsdag|útgáfudag|invoice date|date of issue|dags\.?\s*reikn|dagsetning|^dags[.:]|^date\b/i,/bókunardag|posting date/i]){
  for(const [i,s] of lines.entries()){
   const match=label.exec(s)
   if(!match)continue
   const after=s.slice(match.index+match[0].length)
   const date=readDate(after,true)||(!after.trim().replace(/^[:.]/,'')?readDate(lines[i+1]||'',true):'')
   if(date)return date
  }
 }
 return lines.filter(s=>!/eindag|gjaldd|due date|vaxtadag|payment date/i.test(s)).map(s=>readDate(s)).find(Boolean)||''
}
function invoiceTotal(lines){
 let value='',score=0
 for(const [i,line] of lines.entries()){
  const s=line.replace(/\s+/g,' ').toLowerCase()
  if(/(?:án\s*(?:vsk|virðis)|excl|before tax|without vat|net total|sub\s*total|samtals (?:fyrir|línuafsl|afsl|vsk)|sundurliðun|total (?:tax|vat)\b|^vsk\b)/.test(s))continue
  const total=/samtals|heildar|heildarverð|til greiðslu|greiðist|^alls\b|upphæð|upph\.\s*m|total|amount due|amount incl|gross amount/.test(s)
  if(!total)continue
  const vat=/(?:með|m[.\/]?)\s*(?:v\s*sk|virðisaukaskatti)|(?:incl(?:uding)?\.?|with)\s*(?:vat|tax)|gross amount/.test(s)
  const rank=vat?5:/grand total|heildarupph|heildarverð/.test(s)?4:/samtals|^alls\b|\btotal\b/.test(s)?3:/til greiðslu|greiðist|amount due/.test(s)?2:0
  if(!rank||score>rank||/^(?:lýsing|vörunr|magn|eining)|(?:\d+\s*%.*?kr.*?kr)/.test(s))continue
  const next=(lines[i+1]||'').trim()
  const text=!/\d/.test(s)&&/^-?\d[\d., ]*\s*(?:kr\.?|ISK)?$/i.test(next)?next:s
  const amounts=text.replace(/\d+(?:[.,]\d+)?\s*%/g,'').match(/-?\d+(?: \d{3}(?!\d))*(?:[.,]\d+)*/g)
  const amount=money(amounts?.at(-1))
  if(amount&&Math.abs(Number(amount))<1e13){value=amount;score=rank}
 }
 return value
}
function seller(lines){
 const reg=/(?:^|[ ,•|])(?:kt|kennitala(?:\s+(?:seljanda|birgis))?)\.?[\s:-]*(\d{6}[- ]?\d{4})\b/i
 const legal=/^([\p{L}\d][\p{L}\d .&'’()+/-]{0,65}?\s(?:ehf|hf|sf|slf|ltd|inc|llc|gmbh)\.?)(?=\s|[,;|•]|$)/iu
 const details=lines.slice(0,15).join('\n')
 const sellerLabel=/^(?:seljandi|birgir|vendor|supplier|útgefandi|seller|sold by|from)\s*[:–-]?\s+(.+)/i
 const customer=/^(?:viðskiptavinur|kaupandi|greiðandi|payer|bill[ -]to|customer|viðtakandi)\b/i
 const candidates=[]
 const regNumbers=[]
 for(const [i,s] of lines.entries()){
  const explicit=s.match(sellerLabel)?.[1]
  const name=explicit?.match(legal)?.[1]||explicit?.split(/[,;|]|\s{2,}| kt\.?| kennitala/i)[0]||s.match(legal)?.[1]
  const num=(s.match(reg)?.[1]||s.match(/\|\s*(\d{6}[- ]?\d{4})\s*\|/)?.[1])?.replace(/\D/g,'')
  if(num&&!/viðskiptanúmer|reikningsnr|reikn\.færist|kaupandi|viðskiptavinur/i.test(s))regNumbers.push({i,num})
  if(!name||customer.test(s)||!explicit&&(customer.test(lines[i-1]||'')||/reikningsnr|reikningur\b|viðskiptanúmer|úttektaraðili|invoice no|bill-to/i.test(s)))continue
  const score=explicit?100:/vsk|vat\b/i.test(s)&&num?85:i<5?65-i:50-i/100
  candidates.push({name,i,score})
 }
 // A sales invoice may place the billing address above the issuer's contact block.
 if(/sala\s*-\s*reikningur/i.test(details)&&/reikn\.?\s*færist á viðskm/i.test(details)&&candidates.length>1)candidates[1].score=90
 if(!customer.test(lines[0])&&!/reikning|kvittun|invoice|receipt/i.test(lines[0])&&
    /^[\p{L}][\p{L}'’& .-]{2,55}$/u.test(lines[0])&&regNumbers[0]?.i<5&&/vsk/i.test(details))candidates.push({name:lines[0],i:0,score:58})
 const c=candidates.sort((a,b)=>b.score-a.score)[0]
 if(!c){
  const brand=lines.join('\n').match(/(?:company's.*website|business terms).*?\b(?:is|www)\.([a-z0-9-]+)\.(?:com|is)\b/i)?.[1]
  return {vendor:brand?.toUpperCase()||'',kt:''}
 }
 const regNo=regNumbers.find(n=>n.i>=c.i&&n.i<=c.i+5&&!lines.slice(c.i+1,n.i+1).some(s=>customer.test(s)||(legal.test(s)&&!s.startsWith(c.name))||/reikningur nr|invoice no/i.test(s)))
 const adjacent=regNumbers.find(n=>n.i>c.i&&/vsk nr/i.test(lines[n.i-1]||''))
 return {vendor:c.name.replace(/\s+/g,' ').trim(),kt:regNo?.num||adjacent?.num||''}
}
function cardEnd(lines){
 const found=new Set()
 for(const [i,s] of lines.entries()){
  const label=/(?:greiðslukort|kreditkort|debetkort|kort(?:anúmer|númer|anr|nr|aendi|sendir)?\b|visa\b|master\s*card|maestro|electron|amex|card\b|pan\b)/i
  const context=label.test(s)||label.test(lines[i-1]||'')
  if(!context)continue
  for(const m of s.matchAll(/(?:[*xX•●#·][ -]*){3,}(\d{4})(?!\d)/g))found.add(m[1])
  const explicit=s.match(/(?:ending(?: in)?|ends in|last (?:4|four)(?: digits)?|síðustu (?:4|fjórir)(?: tölustafir)?|kortsendir|kortaendi|kortanúmer|kortanr\.?|kortnr\.?|card (?:no\.?|number))\s*[:#.-]?\s*(\d{4})(?!\d|[ -]\d{4}|\.\d)/i)
  if(explicit)found.add(explicit[1])
  const short=s.match(/^(?:visa|master\s*card|amex|greiðslukort|kort|card)\s*[:#-]?\s*(\d{4})$/i)
  if(short)found.add(short[1])
  const digits=s.match(/(?:^|[ :])((?:\d[ -]?){12,18}\d)(?!\d)/)?.[1]
  if(digits&&label.test(s))found.add(digits.replace(/\D/g,'').slice(-4))
 }
 return found.size===1?[...found][0]:''
}
export function parse(raw){
 const lines=raw.normalize('NFC').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 const t=lines.join('\n')
 const no=t.match(/(?:reiknings?\s*(?:númer|nr)|reikn\.?\s*(?:nr|númer)|reikningur(?:\s*(?:nr|númer))?|invoice(?:\s*(?:number|no|nr|id))?|kvittun(?:\s*nr)?)\.?[ \t#:\-]*(?:\n[ \t]*)?([a-z]{0,8}(?:[-/][ \t]*|[ \t]+)?\d[\w/-]*)(?![\d.])/i)?.[1]||''
 const kind=/kreditreikning|credit note/i.test(t)?kinds[2]:/kvittun|receipt/i.test(t)?kinds[1]:/reikning|invoice/i.test(t)?kinds[0]:/yfirlit/i.test(t)?kinds[3]:/tilboð/i.test(t)?kinds[4]:/samningur/i.test(t)?kinds[5]:kinds[6]
 return {...seller(lines),no,date:invoiceDate(lines),amount:invoiceTotal(lines),card:cardEnd(lines),kind,category:categories[0]}
}
let engine,pdfJS;
export async function pdf(file){
 const p=pdfJS ||= await import('./vendor/pdf.min.mjs');
 p.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
 return p.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useSystemFonts:true}).promise;
}
export async function pageCanvas(page,width=1540){
 const c=document.createElement('canvas'), initial=page.getViewport({scale:1});
 const viewport=page.getViewport({scale:Math.min(3,width/initial.width,2900/initial.height)});
 c.width=viewport.width;c.height=viewport.height;
 await page.render({canvasContext:c.getContext('2d'),viewport}).promise;return c
}
async function scan(surface){
 const base=new URL('./vendor/',import.meta.url).href;
 if(!engine)engine=window.Tesseract.createWorker('isl',1,{workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.js',langPath:base,cachePath:'heimdall',errorHandler:()=>{}});
 let tid;
 try{return await Promise.race([(async()=> (await (await engine).recognize(surface)).data.text)(),new Promise((_,reject)=>tid=setTimeout(()=>reject(Error('Lestrartími liðinn')),90000))])}
 catch(e){engine=null;throw e}finally{clearTimeout(tid)}
}
export async function extract(file,progress,ext){
 let out='',partial=false,ocr=false;
 if(ext==='pdf'){
  const doc=await pdf(file);
  try{partial=doc.numPages>12;
   for(let i=1;i<=Math.min(12,doc.numPages);i++){
    progress('Les síðu '+i+' af '+doc.numPages);
    const page=await doc.getPage(i),data=await page.getTextContent();
    let t=pageText(data)
    if(t.trim().length<28){ocr=true;progress('Myndlestur · síða '+i);t=await scan(await pageCanvas(page))}
    out+=t+'\n';page.cleanup()
   }
  }finally{await doc.destroy()}
 }else{
  progress('Les mynd með OCR');ocr=true;
  const img=await createImageBitmap(file),c=document.createElement('canvas'),ratio=Math.min(1,2500/Math.max(img.width,img.height));
  c.width=Math.max(1,img.width*ratio);c.height=Math.max(1,img.height*ratio);
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);img.close();out=await scan(c)
 }
 return {...parse(out),raw:out.slice(0,60000).replace(/\b(?:\d[ -]?){9,15}(\d{4})\b/g,'•••• $1'),method:ocr?'OCR':'PDF',partial}
}
