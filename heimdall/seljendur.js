// Staða eftir seljanda (23.12.2026, Agnar: „telja úr bankayfirlitum fjölda skráninga á hverja kennitölu á móti fjölda
// skjala“). Útborganir bankans úr /api/bok-banki, skjölin úr /api/bok-faerslur. AÐEINS LESTUR: engu er breytt.
// „Paraðar“ = bankapörunin fann skjal á færsluna. Færslur sem þurfa ekkert skjal (laun, skattar, millifærslur)
// eru ekki taldar, ekki heldur þær sem þurfa aðeins skýringu (milli félaganna, til einstaklings, greiðsla á kort).

const einfalda=s=>String(s??'').toLowerCase().replace(/ð/g,'d').replace(/þ/g,'th').replace(/æ/g,'ae').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
// „ELKO ehf.“ → „elko“, „VELAR OG VERKFAERI EHF, **-3324“ → „velar og verkfaeri“
export const nafnLykill=s=>einfalda(s).replace(/\*+-?\d+/g,' ').replace(/[^a-z0-9]+/g,' ').replace(/\b(ehf|hf|ohf|slf|sf|ltd|limited|gmbh|inc)\b/g,' ').replace(/\s+/g,' ').trim()
const kt10=s=>{const d=String(s??'').replace(/\D/g,'');return d.length===10?d:''}
const byrjar=(a,b)=>a===b||a.startsWith(b+' ')

export function seljendaStada({faerslur=[],skjol={}},gildSkjol=[],felag=''){
 const hopar=new Map(),nofn=new Map() // nafnLykill → kt, lært af skjölum og færslum sem hafa hvort tveggja
 const laera=(nafn,kt)=>{const n=nafnLykill(nafn);if(n.length>=4&&kt&&!nofn.has(n))nofn.set(n,kt)}
 for(const d of gildSkjol)laera(d.seljandi,kt10(d.seljandi_kt))
 for(const f of faerslur)laera(f.motadili,kt10(f.motadili_kt))
 const lykill=(kt,nafn)=>{
  if(kt)return kt
  const n=nafnLykill(nafn);if(!n)return 'n:?'
  let best='',ut=''
  for(const [k,v] of nofn)if(k.length>best.length&&(byrjar(n,k)||byrjar(k,n)&&n.length>=4)){best=k;ut=v}
  // „COSTCO ICELAND“ → „Costco Wholesale Iceland ehf“: fyrsta orðið, aðeins ef það á við nákvæmlega eina kennitölu.
  const fyrsta=n.split(' ')[0]
  if(!ut&&fyrsta.length>=6){const kts=new Set([...nofn].filter(([k])=>k.split(' ')[0]===fyrsta).map(x=>x[1]));if(kts.size===1)ut=[...kts][0]}
  return ut||'n:'+n
 }
 const hopur=(k,nafn)=>{
  let h=hopar.get(k)
  if(!h)hopar.set(k,h={lykill:k,kt:k.startsWith('n:')?'':k,nofn:new Map(),faerslur:0,paradar:0,tillogur:0,skjol:0,vantar:0,vantarKr:0,opnar:[]})
  if(nafn)h.nofn.set(nafn,(h.nofn.get(nafn)||0)+1)
  return h
 }
 for(const d of gildSkjol){
  if(felag&&d.felag!==felag)continue
  hopur(lykill(kt10(d.seljandi_kt),d.seljandi),d.seljandi).skjol++
 }
 for(const f of faerslur){
  if(!(Number(f.upphaed)<0)||f.stada_skjals==='tharf_ekki'||f.stada_skjals==='skyring'||(felag&&f.felag!==felag))continue
  const skj=f.stada_skjals==='parad'?skjol[f.por?.skjol?.[0]]:null
  const nafn=String(f.motadili||f.skyring||'').replace(/,\s*\*+-?\d+\s*$/,'')
  const h=hopur(kt10(f.motadili_kt)||(skj?lykill(kt10(skj.seljandi_kt),skj.seljandi):lykill('',nafn)),skj?.seljandi||nafn)
  h.faerslur++
  if(f.stada_skjals==='parad'){h.paradar++;continue}
  if(f.stada_skjals==='tillaga')h.tillogur++;else h.vantar++
  h.vantarKr+=-Number(f.upphaed)
  h.opnar.push(f)
 }
 return [...hopar.values()].filter(h=>h.faerslur).map(h=>({...h,nafn:[...h.nofn].sort((a,b)=>b[1]-a[1])[0]?.[0]||'Óþekktur mótaðili',
  opnar:h.opnar.sort((a,b)=>String(b.bokunardagur).localeCompare(String(a.bokunardagur)))}))
  .sort((a,b)=>b.vantarKr-a.vantarKr||a.nafn.localeCompare(b.nafn,'is'))
}
