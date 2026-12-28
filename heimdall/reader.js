export const kinds=['Reikningur','Kvittun','Kreditreikningur','Yfirlit','Tilboð','Samningur','Annað','Skýrsla'];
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
 for(const label of [/reikningsdag|útgáfudag|invoice date|date of issue|dags\.?\s*(?:reikn|fylgiskjals)|dagsetning|^dags[.:]|^date\b/i,/bókunardag|posting date/i]){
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

// Document role and service classification must come from the document, never the selected company or filename.
// Company registrations: _bok-banki.js KT_FELAGS. Stólpi service rule: reikningar-rename.js classify().
export const documentClasses={
 expense:'Innkaup / kostnaðarreikningur',
 shop:'Búðarsala · sölureikningur',
 extinguisherInvoice:'Slökkvitækjaúttekt · sölureikningur',
 alarmInvoice:'Brunakerfisúttekt · sölureikningur',
 extinguisherReport:'Slökkvitækjaúttekt · skýrsla',
 alarmReport:'Brunakerfisúttekt · skýrsla',
 otherSale:'Annar sölureikningur',
 review:'Óvíst · til yfirferðar'
};
const ownByKt={'6005080400':'Slökkvitæki ehf.','5204172300':'Brunahólf ehf.'};
const norm=s=>String(s??'').normalize('NFC').toLowerCase().replace(/ð/g,'d').replace(/þ/g,'th').replace(/æ/g,'ae').normalize('NFD').replace(/\p{M}/gu,'')
const ownName=s=>({slokkvitaeki:'6005080400',brunaholf:'5204172300','brunaholf slokkvitaeki':'6005080400'})[norm(s).replace(/\s+ehf\.?$/,'').replace(/[.,]+$/,'').trim()]||''
const ktPattern=/\b(\d{6}[- ]?\d{4})\b/g
const kts=s=>[...String(s??'').matchAll(ktPattern)].map(m=>m[1].replace(/\D/g,''))
const regName=/([\p{L}\d][\p{L}\d .&'’()+/-]{0,65}?\s(?:ehf|hf|sf|slf|ltd|inc|llc|gmbh)\.?)(?=\s|[,;|•]|$)/iu
const roles={
 seller:/^(?:seljandi|birgir|útgefandi|vendor|supplier|issuer|seller|sold by|from|þjónustuaðili|verktaki)(?=\s|[:–-]|$)\s*[:–-]?\s*/i,
 buyer:/^(?:viðskiptavinur|kaupandi|greiðandi|viðtakandi|customer|bill[ -]to|payer|recipient|heiti fyrirtækis|verkkaupi)(?=\s|[:–-]|$)\s*[:–-]?\s*/i
}
const partyRole=s=>Object.keys(roles).find(k=>roles[k].test(s))
const partyName=s=>s.match(regName)?.[1]?.trim()||(/^.{2,75}$/.test(s)&&!kts(s).length&&!/^(?:kt\b|kennitala|vsk\b|sími|gsm|s.?:|reikn|invoice|dagsetning|dags|gjalddagi|eindagi|samtals|til greiðslu|vörunr|magn|skýrslu|úttekt)/i.test(s)?s.split(/\s{2,}|[,;|]|\s+kt\.?|\s+kennitala/i)[0].trim():'')
const idLine=s=>/^(?:kt\.?|kennitala|reg\.?\s*(?:no|number)|company id)\b/i.test(s)||/^\d{6}[- ]?\d{4}$/.test(s)
const validParty=(name,kt)=>({name,kt,own:ownByKt[kt]&&(!name||ownName(name)===kt)?kt:'',conflict:!!((ownName(name)&&kt&&ownName(name)!==kt)||(ownByKt[kt]&&name&&ownName(name)!==kt))})
function unstackRoles(lines){
 const out=[];
 for(let i=0;i<lines.length;i++){
  const cols=lines[i].split(/\s{3,}/).filter(Boolean);
  if(cols.length!==2||!partyRole(cols[0])||!partyRole(cols[1])||partyRole(cols[0])===partyRole(cols[1])){out.push(lines[i]);continue}
  const left=[cols[0]],right=[cols[1]];
  while(i+1<lines.length&&left.length<5){
   const s=lines[i+1],parts=s.split(/\s{3,}/).filter(Boolean)
   if(parts.length!==2||parts.some(x=>partyRole(x)||/^(?:reikningur|invoice|vörunr|lýsing|dagsetning|samtals)/i.test(x)))break
   left.push(parts[0]);right.push(parts[1]);i++
  }
  out.push(...left,...right)
 }
 return out
}
function labelledParty(lines,role){
 // Role comes before identity. Never assign an ID from the other party's block.
 const other=role==='seller'?'buyer':'seller',founds=[]
 for(let i=0;i<Math.min(lines.length,100);i++){
  let name='',kt='',label=lines[i].match(roles[role])
  const explicitKt=role==='seller'?/^(?:kennitala|kt\.?)\s+(?:seljanda|birgis|útgefanda)\s*[:–-]?\s*/i:/^(?:kennitala|kt\.?)\s+(?:kaupanda|greiðanda|viðskiptavinar)\s*[:–-]?\s*/i
  if(explicitKt.test(lines[i])){
   const ids=kts(lines[i]);if(ids.length===1)founds.push(validParty('',ids[0]))
   continue
  }
  if(!label)continue
  const segments=[lines[i].slice(label[0].length)]
  for(let j=i+1;j<=Math.min(i+4,lines.length-1);j++){
   if(partyRole(lines[j])||/^(?:reikn(?:ingur|ingsnr)|invoice|dagsetning|gjalddagi|vörunr|vörulýsing|lýsing\s+magn|samtals|til greiðslu)/i.test(lines[j]))break
   segments.push(lines[j])
  }
  for(const seg of segments){
   if(!seg||roles[other].test(seg))continue
   const ids=kts(seg)
   if(ids.length===1&&(!kt||kt===ids[0])&&(idLine(seg)||/(?:^|[\s,;|])(?:kt\.?|kennitala)\s*[:.–-]?\s*\d{6}[- ]?\d{4}\b/i.test(seg)))kt=ids[0]
   else if(ids.length&&kt&&(!ids.includes(kt)))break
   if(!name&&!/^(?:verkstaður|skoðunarstaður|staðsetning)\s*:/i.test(seg))name=partyName(seg)
   else if(regName.test(seg)&&partyName(seg)!==name)break
   if(name&&kt)break
  }
  if(name||kt)founds.push(validParty(name,kt))
 }
 // Separate explicit 'Kennitala seljanda' line may complement a name-only seller label.
 const ids=[...new Set(founds.map(x=>x.kt).filter(Boolean))],names=[...new Set(founds.map(x=>x.name).filter(Boolean))]
 if(ids.length>1||names.length>1||founds.some(x=>x.conflict))return {conflict:true}
 return (ids.length||names.length)?validParty(names[0]||'',ids[0]||''):null
}
function ownIssuer(lines,buyer){
 // Older Stólpi invoices print the payer first and the issuer (name + KT and contact/VSK) separately.
 // Exact company name AND ID are required; a bare occurrence of our name or KT is never issuer proof.
 const possible=[]
 for(let i=0;i<lines.length;i++){
  const name=partyName(lines[i]),kt=ownName(name)
  if(!kt||buyer?.kt===kt||buyer?.name&&ownName(buyer.name)===kt||partyRole(lines[i])==='buyer'||partyRole(lines[i-1]||'')==='buyer')continue
  // Stop at the next party: its kennitala or contact details cannot establish our role.
  const group=[lines[i]]
  for(let j=i+1;j<=Math.min(lines.length-1,i+6);j++){
   if(partyRole(lines[j])||regName.test(lines[j])&&partyName(lines[j])!==name||/^(?:reikningur|invoice|vörunr|vörulýsing|samtals)/i.test(lines[j]))break
   group.push(lines[j])
  }
  const strong=group.some(s=>/vsk\s*nr|virðisaukaskattsnúmer|vat\s*no|sími|tel(?:efon)?\.?\s*[:+]|^s\s*[:.]|eldklar\.is|brunaholf\.is|slokkvitaeki\.is/i.test(s))
  if(group.some(s=>idLine(s)&&kts(s).includes(kt)||ownName(partyName(s))===kt&&kts(s).includes(kt))&&
    (strong||group.some(s=>/helluhraun/i.test(s))))possible.push({...validParty(name,kt),index:i,strong,issuerCue:group.some(s=>/vsk\s*nr|virðisaukaskattsnúmer|vat\s*no|eldklar\.is|brunaholf\.is|slokkvitaeki\.is/i.test(s))})
 }
 return [...new Set(possible.map(x=>x.kt))].length===1?possible[0]:null
}

// Legacy supplier invoices may show the buyer's address first and issuer VAT details in a footer.
// Verify two distinct party blocks; first kennitala by itself is never a direction signal.
function partyBlocks(lines){
 const out=[]
 for(let i=0;i<lines.length;i++){
  const name=lines[i].match(regName)?.[1]?.trim()||''
  if(!name||partyRole(lines[i])||/^(?:reikn|kt\b|kennitala|vsk\b|invoice|dagsetning|vörunr|samtals)/i.test(lines[i]))continue
  let kt='',vat=false
  for(let j=i;j<=Math.min(lines.length-1,i+5);j++){
   if(j>i&&(partyRole(lines[j])||regName.test(lines[j])&&partyName(lines[j])!==name||/^(?:vörunr|vörulýsing|lýsing\s+|samtals|til greiðslu)/i.test(lines[j])))break
   const ids=kts(lines[j])
   if(ids.length===1&&(idLine(lines[j])||j===i&&/(?:kt\.?|kennitala)\b/i.test(lines[j])))kt=ids[0]
   if(/vsk\s*(?:nr|númer)|virðisaukaskattsnúmer|vat\s*(?:no|number|reg)/i.test(lines[j]))vat=true
  }
  if(kt)out.push({...validParty(name,kt),i,vat})
 }
 return out.filter(x=>!x.conflict)
}

// Ledger export (e.g. Reikn.færist á viðskm. + Kennitala fyrirtækis) names both roles, even if PDF extraction merges their columns.
function ledgerParties(lines){
 const buyerLine=lines.find(s=>/reikn\.?\s*færist\s+á\s+viðskm/i.test(s))
 const sellerLine=lines.find(s=>/^kennitala\s+fyrirtækis\b/i.test(s))
 const bid=kts(buyerLine),sid=kts(sellerLine)
 if(bid.length!==1||sid.length!==1||bid[0]===sid[0])return null
 if(!ownByKt[bid[0]]&&!ownByKt[sid[0]])return null
 const partyNames=[]
 const re=/[\p{L}\d][\p{L}\d .&'’()+/-]{0,65}?\s(?:ehf|hf|sf|slf|ltd|inc|llc|gmbh)\.?(?=\s|[,;|•]|$)/giu
 for(const line of lines.slice(0,20))for(const m of line.matchAll(re)){
  const n=m[0].trim();if(!ownName(n)&&!partyNames.some(x=>norm(x)===norm(n)))partyNames.push(n)
 }
 const other=partyNames.length===1?partyNames[0]:''
 if(!other)return null
 const website=lines.find(s=>/^(?:heimasíða|vefsíða|website)\b/i.test(s))
 if(website&&ownByKt[bid[0]]&& !norm(website).includes(norm(other).replace(/\s+(?:ehf|hf|sf|slf|ltd|inc|llc|gmbh)\.?$/,'').replace(/\s+/g,'')))return null
 return {buyer:validParty(ownByKt[bid[0]]||other,bid[0]),issuer:validParty(ownByKt[sid[0]]||other,sid[0])}
}
function explicitIssuerId(lines,issuer,buyer){
 const target=ownName(issuer?.name)
 if(!target||issuer.kt||buyer?.kt===target)return null
 for(let i=0;i<Math.min(lines.length,100);i++){
  if(!roles.seller.test(lines[i]))continue
  const labelName=partyName(lines[i].replace(roles.seller,''))||partyName(lines[i+1]||'')
  if(ownName(labelName)!==target)continue
  const start=Math.max(0,i-5),before=lines.slice(start,i)
  const ids=before.filter(s=>idLine(s)&&!/(?:kaupanda|greiðanda|viðskiptavin)/i.test(s)).flatMap(kts)
  if(new Set(ids).size===1&&ids[0]===target&&!before.some(s=>partyRole(s)==='buyer'||regName.test(s)&&!ownName(partyName(s))))return validParty(issuer.name,target)
 }
 return null
}

function legacyIncoming(lines,issuer,buyer){
 if(buyer?.own||issuer?.own)return null;
 const blocks=partyBlocks(lines)
 const ownEarly=blocks.filter(x=>x.own&&x.i<14&&!x.vat&&(!buyer?.name||ownName(buyer.name)===x.kt))
 const externalVat=blocks.filter(x=>!x.own&&x.vat)
 if(new Set(ownEarly.map(x=>x.kt)).size!==1)return null
 const recipient=ownEarly[0]
 if(issuer?.name&&issuer?.kt&&!ownByKt[issuer.kt]&&!issuer.conflict)return {buyer:recipient,issuer}
 const options=externalVat.filter(x=>x.i>recipient.i&&(!issuer?.name||norm(issuer.name)===norm(x.name)))
 if(new Set(options.map(x=>x.kt)).size!==1)return null
 return {buyer:recipient,issuer:options[0]}
}

function legacyBuyer(lines,issuer){
 if(!issuer?.own)return null
 // Both known layouts occur: customer BEFORE Stólpi issuer OR customer AFTER our verified issuer header,
 // before the invoice title/item table. A later supplier footer must never be treated as a customer.
 const firstTitle=lines.findIndex((line,i)=>i>0&&(/^(?:reikningur|kreditreikningur|invoice)(?:\b|[:.])|^reiknings?\s*(?:nr|númer)\b/i.test(line)))
 const firstItems=lines.findIndex(line=>/^(?:vörunr|vörunúmer|vörulýsing|item code|description|lýsing\s+.*magn)/i.test(line))
 const headerEnd=Math.min(lines.length,28,firstTitle>0?firstTitle:Infinity,firstItems>0?firstItems:Infinity)
 const options=[]
 for(let i=0;i<headerEnd;i++){
  if(i===issuer.index||partyRole(lines[i])==='seller'||partyRole(lines[i-1]||'')==='seller')continue
  const name=lines[i].match(regName)?.[1]?.trim()
  if(!name||ownName(name)||/vörunr|vörulýsing|reikningsnr/i.test(lines[i]))continue
  let id='',supplierCue=false
  for(let j=i;j<=Math.min(i+5,headerEnd-1);j++){
   if(j>i&&(partyRole(lines[j])==='seller'||ownName(partyName(lines[j]))||regName.test(lines[j])&&partyName(lines[j])!==name))break
   const ids=kts(lines[j]).filter(k=>k!==issuer.kt&&!ownByKt[k])
   if(ids.length===1&&(idLine(lines[j])||j===i&&/(?:kt|kennitala)\b/i.test(lines[j])))id=ids[0]
   if(/vsk\s*(?:nr|númer)|virðisaukaskattsnúmer|vat\s*(?:no|number|reg)/i.test(lines[j]))supplierCue=true
  }
  if(!supplierCue&&id)options.push(validParty(name,id))
 }
 const ids=[...new Set(options.map(x=>x.kt))]
 return ids.length===1?{...options[0],legacy:true}:null
}
function invoiceRows(lines,parties){
 const names=parties.map(x=>x?.name).filter(Boolean).map(norm)
 const ids=parties.map(x=>x?.kt).filter(Boolean)
 let inItems=false,seenHeader=false;const result=[]
 for(const [i,s] of lines.entries()){
  let t=norm(s).replace(/^\d{1,6}\.\s+/,'') // Eignaumsjón prints row ordinal, not a product code.
  if(inItems&&/^3[0-4]\d$/.test(lines[i-1]||'')&&/^(?:akstur|skyrslugerd|arsskodun)\b/.test(t))t=lines[i-1]+' '+t
  if(/(?:vorunr|vorunumer|vorulysing|vorulini|item code|description|^lysing\b)/.test(t)&&/(magn|eining|verd|upphaed|quantity|amount|vsk|price|vorunr|vorunumer|item code)/.test(t)){inItems=seenHeader=true;continue}
  if(/^(?:samtals|heildar|til greidslu|greidist|vsk\b|grand total|total\b)/.test(t)){inItems=false;continue}
  if(partyRole(s)||/^(?:seljandi|birgir|utgefandi|vidskiptavinur|kaupandi|greidandi|vidtakandi|kennitala|kt\b|vsk nr|simi|heimilisfang|reikn|invoice|dagsetning|gjalddagi|eindagi|tilvisun|vegna|athugasemdir)/i.test(t)||kts(s).some(k=>ids.includes(k))||names.some(n=>n&&t.startsWith(n))||ownName(partyName(s))||regName.test(s))continue
  const fee=/^(?:\d{2,6}\s+)?(?:akstur|skyrslugerd)(?=\s|\/|,|$)/.test(t)&&(inItems||/^(?:\d{2,6}\s+)?(?:akstur|skyrslugerd(?:[ /]+og vottun|\/vottun)?)(?:\s+(?:\d|kr\b|isk\b|st[k.]|klst|ferd|x).*)?$/.test(t))
  const product=/^(?:\d{2,8}\s+)?(?:hle[dð]sla|yfirferd|slokkvitaeki|eldvarnarteppi|eldteppi|duft|lettvatn|co2|arsskodun|skodun|eftirlit|brunavidvorun|brunakerf)/.test(t)
  const rowText=t.replace(/^\d{2,8}\s+/,'')
  const numeric=/\d/.test(rowText)&&/(?:(?:\d+[.,]\d+)|(?:\d+\s+\d+)|(?:\d{3,})|(?:\bkr\b))/.test(rowText)
  const coded=/^\d{2,8}\s+\p{L}/u.test(t)
  // A free-standing fee line is allowed (Stólpi text sometimes puts quantity on the following line).
  // A postal code plus address or an unlabeled name does not prove a shop item.
  if(fee||((inItems||product||coded)&&numeric)||(inItems&&(product||coded)))result.push({s,t,fee})
 }
 return {result,seenHeader}
}
const alarm=s=>/brunakerf|brunavidvorun|brunabodakerf|fire alarm/.test(s)
const extinguisher=s=>/slokkvitaekj|slokkvitaeki|fire extinguisher/.test(s)
const reportHeading=s=>/^(?:(?:slokkvitaekj[a-z]*|brunakerf[a-z]*|brunavidvorun[a-z]*)\s*[-–:]?\s*)?(?:uttektarskyrsla|skodunarskyrsla|ars?skodunarskyrsla|thjonustuskyrsla|skyrsla\s+(?:um|vegna|fyrir)|(?:arsskodun|uttekt|skodun)\s+(?:a\s+)?(?:slokkvitaekj|brunakerf|brunavidvorun)|inspection report)/.test(s)
const invoiceHeading=s=>/^(?:(?:sala\s*[-–]\s*)?(?:kredit)?reikningur|(?:sales\s+)?invoice|credit note|kvittun|receipt)(?:\b|[:.])/.test(s)

// Report-specific issuer evidence: older and current inspections may print only the address/phone/KT
// at the top and identify the provider in the inspection text/signature. Never apply this to an invoice.
function reportProvider(lines,reportTitles){
 if(!reportTitles.length)return null
 const header=lines.slice(0,12)
 const candidates=header.flatMap((line,i)=>{
  if(partyRole(line)==='buyer'||partyRole(header[i-1]||'')==='buyer')return []
  const m=line.match(/(?:^|[\s,;|])(?:kt\.?|kennitala)\s*[:.–-]?\s*(\d{6}[- ]?\d{4})(?!\d)/i)
  const id=m?.[1]?.replace(/\D/g,'')
  return Object.hasOwn(ownByKt,id)?[id]:[]
 })
 const ids=[...new Set(candidates)]
 if(ids.length!==1)return null
 const signatures=[]
 for(const line of lines){
  const m=norm(line).match(/(?:fyrir\s+hond|yfirfarin?\s+af|yfirfarid\s+af|framkvaemt\s+af|skodad\s+af|uttekt\s+af)\s+(brunaholf slokkvitaeki|slokkvitaeki|brunaholf)\s+ehf\.?(?=\s|$|[.,;])/)
  if(m)signatures.push(ownName(m[1]+' ehf.'))
 }
 const signers=[...new Set(signatures.filter(Boolean))]
 return signers.length===1&&signers[0]===ids[0]?validParty(ownByKt[ids[0]],ids[0]):null
}

function classifyDocument(lines,data){
 const review=(classificationReason)=>({docClass:'review',classificationReason,detectedCompany:'',recipient:'',recipientKt:''})
 if(!lines.length)return review('Enginn lesanlegur texti.')
 const header=lines.slice(0,30),titleLines=header.map(norm)
 const invoiceIds=[...new Set(lines.flatMap(line=>[...line.matchAll(/(?:reiknings?\s*(?:númer|nr)|reikn\.?\s*(?:nr|númer)|reikningur\s*(?:nr|númer)|invoice\s*(?:number|no|nr))\.?\s*[:#-]?\s*([a-z]{0,8}(?:[-/]\s*)?\d[\w/-]*)/gi)].map(m=>m[1].toUpperCase())).filter(Boolean))]
 if(invoiceIds.length>1)return review('Fleiri en eitt reikningsnúmer fannst; staðfestu hvort skráin sé samsett.')
 const reportTitles=titleLines.filter(reportHeading)
 // Legacy alarm annual/acceptance report splits the title across two adjacent lines.
 for(const [i,title] of titleLines.entries())if(/^(?:vidtokuprof(?:\s*[\/-]\s*arleg profun)?|arleg profun)\b/.test(title)&&alarm(title+' '+(titleLines[i+1]||'')))reportTitles.push(title+' '+(titleLines[i+1]||''))
 const financialTitle=titleLines.some(invoiceHeading)||lines.map(norm).some(s=>/^(?:reikningur|kreditreikningur|invoice|credit note)$/.test(s))||
 !!(data.no&&data.amount&&lines.some(s=>/^(?:reiknings?\s*(?:nr|númer)|reikn\.?\s*nr|invoice\s*(?:no|number)|reikningur\s+[a-z]{0,8}[- ]?\d)\b/i.test(s)))
 if(reportTitles.length&&financialTitle&&data.amount)return review('Bæði skýrsluhaus og reikningshaus fundust; staðfestu tegund skjals.')
 if(!financialTitle&&!reportTitles.length)return review('Reiknings- eða skýrsluhaus fannst ekki.')
 const roleLines=unstackRoles(lines)
 let buyer=labelledParty(roleLines,'buyer'),issuer=labelledParty(roleLines,'seller')
 if(buyer?.conflict||issuer?.conflict)return review('Misvísandi kennitölur eða nöfn í sama hlutverki.')
 const ledger=ledgerParties(lines)
 if(ledger){
  if((issuer?.kt&&issuer.kt!==ledger.issuer.kt)||(buyer?.kt&&buyer.kt!==ledger.buyer.kt))return review('Ósamræmi á milli kennitalna í reikningshaus.')
  issuer=ledger.issuer;buyer=ledger.buyer
 }
 const explicitId=explicitIssuerId(lines,issuer,buyer);if(explicitId)issuer=explicitId
 const signedReport=reportProvider(lines,reportTitles)
 if(signedReport&&(!issuer?.name&&!issuer?.kt||ownName(issuer?.name)===signedReport.kt&&!issuer?.kt))issuer=signedReport
 const incomingLegacy=legacyIncoming(lines,issuer,buyer)
 if(incomingLegacy){issuer=incomingLegacy.issuer;buyer=incomingLegacy.buyer}
 if(!issuer||!issuer.kt){
  const old=ownIssuer(lines,buyer)
  if(old&&(!issuer?.name||ownName(issuer.name)===old.kt))issuer=old
  else if(buyer?.own){
   const suppliers=partyBlocks(lines).filter(x=>!x.own&&x.vat&&(!issuer?.name||norm(issuer.name)===norm(x.name)))
   if(new Set(suppliers.map(x=>x.kt)).size===1)issuer=suppliers[0]
  }
 }
 if(reportTitles.length&&issuer?.name&&ownName(issuer.name)&&!issuer.kt){issuer={...issuer,own:ownName(issuer.name)}} // explicit provider name on a non-financial report only
 if(!buyer&&issuer?.own)buyer=legacyBuyer(lines,issuer)
 if(!buyer&&reportTitles.length){const site=lines.find(s=>/^(?:verkstaður|skoðunarstaður|staðsetning)\s*:/i.test(s));if(site)buyer=validParty(site.split(':').slice(1).join(':').trim(),'')}
 if(issuer?.conflict||buyer?.conflict)return review('Nafn og kennitala passa ekki við sama félag.')
 const isOutgoing=!!issuer?.own,isIncoming=!!buyer?.own&&!isOutgoing
 if(isOutgoing&&buyer?.own)return review('Bæði félög eru okkar; þarf að staðfesta millifélagsviðskipti.')
 if(!isOutgoing&&!isIncoming)return review('Ekki tókst að staðfesta hvort okkar félag sé útgefandi eða kaupandi.')
 const titleAt=lines.map(norm).findIndex(invoiceHeading)
 if(isOutgoing&&issuer.index!=null&&titleAt>=0&&titleAt<issuer.index&&!issuer.issuerCue&&(!buyer||buyer.legacy))return review('Reikningshaus á undan ómerktum aðilum; útgefandahlutverk óstaðfest.')
 if(isOutgoing&&!buyer?.name&&!buyer?.kt&&issuer.index!=null&&!issuer.strong)return review('Okkar kennitala og heimilisfang fundust en útgefandahlutverk er óstaðfest.')
 if(isIncoming&&(!issuer?.name||!issuer?.kt||ownByKt[issuer.kt]))return review('Kaupandi er okkar félag en birgir óstaðfestur.')
 const detectedCompany=ownByKt[isOutgoing?issuer.own:buyer.own],recipient=buyer?.name||'',recipientKt=buyer?.kt||''
 const make=(docClass,classificationReason)=>({docClass,classificationReason:classificationReason+(isOutgoing&&!buyer?.name&&!buyer?.kt?' Viðtakandi óstaðfestur.':''),detectedCompany,recipient,recipientKt,vendor:issuer?.name||data.vendor,kt:issuer?.kt||''})
 if(reportTitles.length){
  if(!isOutgoing)return review('Skýrsla er ekki innkaupareikningur.')
  const content=lines.filter(s=>!ownName(partyName(s))&&!partyRole(s)&&!regName.test(s)).map(norm).join('\n')
  const explicitAlarm=reportTitles.some(alarm)||/(?:brunavidvorunarkerf|brunabodakerf|brunakerfisuttekt|stjornstod\s+brunakerf)/.test(content)
  const explicitExt=reportTitles.some(extinguisher)||/(?:slokkvitaekjauttekt|slokkvitaekjasko[d]?un|slokkvitaekja|slokkvitaekjum)/.test(content)||/(?:tegund|magn|ra[d]?numer|taeki nr).*(?:duft|le[t]?tvatn|co2|slokkvitaeki)/.test(content)
  if(explicitAlarm&&!explicitExt)return {...make('alarmReport','Skýrsluhaus og brunaviðvörunarkerfi staðfest.'),kind:'Skýrsla',amount:'',card:'',no:''}
  if(explicitExt&&!explicitAlarm)return {...make('extinguisherReport','Skýrsluhaus og slökkvitækjaúttekt staðfest.'),kind:'Skýrsla',amount:'',card:'',no:''}
  return review('Skýrslutegund er óljós eða fleiri en eitt þjónustukerfi fannst.')
 }
 if(!data.no&&!data.amount)return review('Reikningsnúmer og heildarupphæð vantar.')
 if(isIncoming)return make('expense','Utanaðkomandi útgefandi og okkar félag sem kaupandi staðfest.')
 // Brunahólfs sales are not Slökkvitæki shop/inspection sales by default.
 if(issuer.kt==='5204172300')return make('otherSale','Brunahólf staðfestur útgefandi.')
 const {result}=invoiceRows(lines,[issuer,buyer])
 if(!result.length)return review('Sölureikningur en engar áreiðanlegar vörulínur fundust.')
 const fee=result.some(r=>r.fee)
 const alarmWork=result.some(r=>alarm(r.t)||/\b3[0-4]\d\s+(?:akstur|skyrslugerd|arsskodun)/.test(r.t))
 const otherSystem=result.some(r=>/vatnsudakerf|slokkvikerf|sprinkler|gaslokkvikerf/.test(r.t))
 const extWork=result.some(r=>extinguisher(r.t)&&/uttekt|skodun|eftirlit/.test(r.t))
 if(otherSystem||alarmWork&&extWork)return review('Blandað eða annað þjónustukerfi; þarf yfirferð.')
 if(fee&&alarmWork)return make('alarmInvoice','Akstur/Skýrslugerð og brunakerfisliður eða 3xx vörunúmer.')
 if(fee)return make('extinguisherInvoice','Akstur/Skýrslugerð í vörulínum, enginn brunakerfisliður.')
 if(alarmWork||extWork||result.some(r=>/arsskodun|uttekt|skyrslugerd/.test(r.t)))return review('Þjónustuliður fannst án Aksturs/Skýrslugerðar; óvíst hvort úttekt.')
 return make('shop','Vörulínur lesnar; enginn Akstur/Skýrslugerð.')
}

export function parse(raw){
 const lines=raw.normalize('NFC').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 const t=lines.join('\n')
 const no=t.match(/(?:reiknings?\s*(?:númer|nr)|reikn\.?\s*(?:nr|númer)|reikningur(?:\s*(?:nr|númer))?|invoice(?:\s*(?:number|no|nr|id))?|kvittun(?:\s*nr)?)\.?[ \t#:\-]*(?:\n[ \t]*)?([a-z]{0,8}(?:[-/][ \t]*|[ \t]+)?\d[\w/-]*)(?![\d.])/i)?.[1]||''
 const kind=/kreditreikning|credit note/i.test(t)?kinds[2]:/kvittun|receipt/i.test(t)?kinds[1]:/reikning|invoice/i.test(t)?kinds[0]:/yfirlit/i.test(t)?kinds[3]:/tilboð/i.test(t)?kinds[4]:/samningur/i.test(t)?kinds[5]:kinds[6]
 const parsed={...seller(lines),no,date:invoiceDate(lines),amount:invoiceTotal(lines),card:cardEnd(lines),kind,category:categories[0]}
 return {...parsed,...classifyDocument(lines,parsed)}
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
 const parsed=parse(out)
 if(partial)Object.assign(parsed,{docClass:'review',classificationReason:'Aðeins fyrstu 12 síður lesnar; tegund og félag óstaðfest.',detectedCompany:''})
 return {...parsed,raw:out.slice(0,60000).replace(/\b(?:\d[ -]?){9,15}(\d{4})\b/g,'•••• $1'),method:ocr?'OCR':'PDF',partial}
}
