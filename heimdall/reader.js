export const kinds=['Reikningur','Kvittun','Kreditreikningur','Yfirlit','Tilboð','Samningur','Annað'];
export const categories=['Óflokkað','Efni','Verkstæði','Lager','Verk','Rekstur','Bíll','Hugbúnaður','Annað'];
export const pattern='{dagsetning}_{numer}_{birgir}_{kennitala}_{upphaed}';
const clean=s=>String(s??'').normalize('NFC').replace(/[^\p{L}\p{N}.-]+/gu,'-').replace(/^[-.]+|[-.]+$/g,'');
export function safeName(stem,ext){return (stem.replace(/[<>:"/\\|?*\x00-\x1F]/g,'-').replace(/^[. ]+|[. ]+$/g,'').slice(0,145)||'Skjal')+'.'+ext}
export function filename(d,rule){
 const vals={dagsetning:d.date,numer:d.no,birgir:d.vendor,kennitala:d.kt,upphaed:d.amount,tegund:d.kind,flokkur:d.category};
 const stem=String(rule||pattern).replace(/\{(\w+)\}/g,(_,key)=>clean(vals[key])).replace(/_{2,}/g,'_').replace(/^_+|_+$/g,'');
 return safeName(stem||d.original.replace(/\.[^.]+$/,''),d.ext);
}
export function money(v){
 let s=String(v??'').replace(/[^\d,.-]/g,'');if(!s)return '';
 if(/,\d\d?$/.test(s))s=s.replaceAll('.','').replace(',','.');
 else if(/\.\d\d?$/.test(s))s=s.replaceAll(',','');
 else s=s.replace(/[.,]/g,'');
 return /^-?\d+(\.\d+)?$/.test(s)?String(Number(s)):'';
}
export function parse(raw){
 const lines=raw.split(/\r?\n/).map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean),t=lines.join('\n');
 const pick=re=>t.match(re)?.[1]?.trim()||'';
 const no=pick(/(?:reiknings?\s*(?:númer|nr)|reikn\.?\s*(?:nr|númer)|reikningur(?:\s*nr)?|invoice(?:\s*(?:number|no|nr|id))?|kvittun(?:\s*nr)?)\.?[ \t#:\-]*([a-z]{0,4}[-/]?\d[\w/-]*)/i);
 const dateText=lines.find(l=>/reikningsdag|útgáfudag|invoice date|dagsetning|^dags[.:]/i.test(l))||t;
 const dm=dateText.match(/\b(?:(20\d\d)[./-](\d\d?)[./-](\d\d?)|(\d\d?)[./-](\d\d?)[./-](20\d\d))\b/);
 let date=dm?[dm[1]||dm[6],dm[2]||dm[5],dm[3]||dm[4]].map(x=>x.padStart(2,'0')).join('-'):'';
 if(date&&(!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))date='';
 const totals=lines.filter(l=>/samtals|til greiðslu|heildarupph|alls með|greiðist|total|amount due|upphæð með/i.test(l)&&!/án vsk|án virðis|subtotal|sub total|^vsk|samtals vsk|excluding/i.test(l));
 const val=totals.at(-1)?.match(/-?\d+(?:[.,]\d+)*(?:[ \u00a0]\d{3})*/g)?.at(-1);
 const vendor=pick(/(?:^|\n)(?:seljandi|birgir|vendor|supplier|útgefandi)[ \t:]+([^\n,;]+)/i)||pick(/(?:^|\n)([^\n]{1,55}?\s(?:ehf|hf|sf|slf|ltd|inc)\.?)(?=\s|,|$)/i);
 const kt=pick(/(?:kennitala(?: seljanda)?|kt|kennitala birgis)\.?[ \t:-]*(\d{6}[- ]?\d{4})/i).replace(/\D/g,'');
 const kind=/kreditreikning|credit note/i.test(t)?kinds[2]:/kvittun|receipt/i.test(t)?kinds[1]:/reikning|invoice/i.test(t)?kinds[0]:/yfirlit/i.test(t)?kinds[3]:/tilboð/i.test(t)?kinds[4]:/samningur/i.test(t)?kinds[5]:kinds[6];
 return {no,date,amount:money(val),kt,vendor:vendor.replace(/\s+(kt\.?|kennitala) .*/i,'').slice(0,65),kind,category:categories[0]};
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
    let last,t='';
    for(const item of data.items){if(item.str==null)continue;const y=item.transform[5];t+=(last!=null&&Math.abs(y-last)>3?'\n':' ')+item.str+(item.hasEOL?'\n':'');last=y}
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
 return {...parse(out),raw:out.slice(0,60000),method:ocr?'OCR':'PDF',partial}
}
