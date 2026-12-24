// kerfi-kort.js — the "system map": one powerful live view of the whole customer
// database + how it's wired. Backs kerfiskort.html.
//
//   GET /api/kerfi-kort              → { customers:[…] }  (v_kerfi_kort, one row per base)
//   GET /api/kerfi-kort?base=ID      → { base, sites:[…], docs:[…], payday:[…] }
//   GET /api/kerfi-kort?tobill=1     → { ids:[…], ar:{base_id:[ár]}, fra, til }  (skýrsla án reiknings, frá 2026)
//   GET /api/kerfi-kort?counts=1     → { tables:{…}, health:{…} }  (schema graphic)
//
// Read-only. Service role (customer_documents / solur / payday are RLS-off but we
// keep the key server-side and never expose it).

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function cors(){ return { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'Content-Type', 'Access-Control-Allow-Methods':'GET,OPTIONS' }; }
function json(code, body){ return { statusCode:code, headers:Object.assign({'Content-Type':'application/json'},cors()), body:JSON.stringify(body) }; }
function sbHeaders(extra){ return Object.assign({ apikey:SUPABASE_KEY, Authorization:`Bearer ${SUPABASE_KEY}` }, extra||{}); }
async function sbGet(path){
  const out=[];
  for(let from=0;;from+=1000){
    const r=await fetch(`${SUPABASE_URL}/rest/v1/${path}`,{ headers:sbHeaders({ Range:`${from}-${from+999}` }) });
    if(!r.ok) throw new Error('sbGet '+r.status+' '+(await r.text()).slice(0,140));
    const rows=await r.json().catch(()=>[]); out.push(...rows);
    if(rows.length<1000) break;
  }
  return out;
}
// single count via Content-Range header (head=true)
async function sbCount(table, filter){
  const q = `${table}?select=id`+(filter?('&'+filter):'');
  const r=await fetch(`${SUPABASE_URL}/rest/v1/${q}`,{ headers:sbHeaders({ Range:'0-0', Prefer:'count=exact' }) });
  const cr=r.headers.get('content-range')||'*/0'; const n=parseInt(cr.split('/')[1],10); return Number.isFinite(n)?n:0;
}
function digits(s){ return String(s||'').replace(/\D/g,''); }
function dash(kt){ const d=digits(kt); return d.length>=10 ? d.slice(0,6)+'-'+d.slice(6,10) : d; }

// Búðarsala á engan stað, svo hún telst ekki „skjal án staðar“ (hvorki í heildartölunni né á viðskiptavininum).
const EKKI_BUD = 'or=(vidskiptategund.is.null,vidskiptategund.neq.bud)';
function anBudarsolu(customers, budRadir){
  const n=new Map();
  budRadir.forEach(r=> n.set(r.customer_base_id, (n.get(r.customer_base_id)||0)+1));
  return customers.map(c=> n.has(c.id) ? Object.assign({}, c, { n_unlinked: Math.max(0, (+c.n_unlinked||0) - n.get(c.id)) }) : c);
}

// Órukkuð vinna er talin frá árinu sem Slökkvitæki kom í kerfið. Hvert ár er talið sér, svo 2026 stendur áfram eftir áramót.
const RUKK_FRA = 2026;
const yy = (ar) => String(ar).slice(2);
// Skýrslur og reikningar per viðskiptavin og ár, sama skilgreining og r##/i## í v_kerfi_kort (sýnin nær til 2026).
async function skjolPerAr(fra, til){
  const radir = await sbGet(`customer_documents?doc_type=in.(uttektarskyrsla,reikningur)&year=gte.${fra}&year=lte.${til}&customer_base_id=not.is.null&or=(is_duplicate.is.null,is_duplicate.is.false)&select=customer_base_id,doc_type,year&order=id`);
  const m = new Map();
  radir.forEach(x=>{ const o = m.get(x.customer_base_id) || {}; const k = (x.doc_type==='reikningur'?'i':'r')+yy(x.year); o[k]=(o[k]||0)+1; m.set(x.customer_base_id,o); });
  return m;
}
// Dagsettar sölur: ár y nær út janúar á eftir, því desemberskoðun er oft rukkuð í janúar.
const innanArs = (dags, ar) => { const d=String(dags||'').slice(0,10); return d >= `${ar}-01-01` && d < `${ar+1}-02-01`; };

exports.handler = async (event) => {
  if(event.httpMethod==='OPTIONS') return { statusCode:204, headers:cors(), body:'' };
  if(!SUPABASE_URL||!SUPABASE_KEY) return json(500,{ error:'Supabase env missing' });
  try{
    const p = event.queryStringParameters || {};

    // ── schema graphic: table row counts + health totals ──
    if(p.counts){
      const [customers_base, fyrirtaeki, fyrirtaeki_live, vidskiptavinir, uttaeki, customer_documents, docs_active, docs_dup, solur, payday, rekstr] = await Promise.all([
        sbCount('customers_base'), sbCount('fyrirtaeki'), sbCount('fyrirtaeki','deleted_at=is.null'),
        sbCount('vidskiptavinir'), sbCount('uttaeki'), sbCount('customer_documents'),
        sbCount('customer_documents','is_duplicate=is.false'), sbCount('customer_documents','is_duplicate=is.true'),
        sbCount('solur','status=eq.final'), sbCount('payday_invoices_slokk'),
        sbCount('customers_base','rekstrarfelag=not.is.null'),
      ]);
      const [eq_nosite, eq_nobase, fyr_nobase, fyr_nokt, docs_unlinked, docs_nobase] = await Promise.all([
        sbCount('uttaeki','worksite_id=is.null'), sbCount('uttaeki','customer_base_id=is.null'),
        sbCount('fyrirtaeki','customer_base_id=is.null&deleted_at=is.null'),
        sbCount('fyrirtaeki','kennitala=is.null&deleted_at=is.null'),
        sbCount('customer_documents','fyrirtaeki_id=is.null&is_duplicate=is.false&'+EKKI_BUD),
        sbCount('customer_documents','customer_base_id=is.null'),
      ]);
      return json(200,{
        tables:{ customers_base, fyrirtaeki, fyrirtaeki_live, vidskiptavinir, uttaeki, customer_documents, docs_active, docs_dup, solur, payday, rekstrarfelog:rekstr },
        health:{ eq_nosite, eq_nobase, fyr_nobase, fyr_nokt, docs_unlinked, docs_nobase },
      });
    }

    // ── to-bill: úttektarskýrsla done but NO invoice in any channel, per year from 2026 ──
    // (customer_documents reikningur · solur · payday). This is
    // real uninvoiced annual-inspection work — the office's bill-me queue.
    if(p.tobill){
      const til = Math.max(RUKK_FRA, new Date().getFullYear());
      const skjol = await skjolPerAr(RUKK_FRA, til);
      const kt = new Map((await sbGet('customers_base?select=id,kennitala&order=id')).map(b=>[b.id, digits(b.kennitala)]));
      const sol = await sbGet(`solur?status=eq.final&created_at=gte.${RUKK_FRA}-01-01&select=customer_kt,created_at&order=id`);
      const pd  = await sbGet(`payday_invoices_slokk?created_date=gte.${RUKK_FRA}-01-01&select=kt,created_date&order=id`);
      const rukkad = new Map();
      const baeta = (k, dags)=>{ const d=digits(k); if(d.length===10) rukkad.set(d, (rukkad.get(d)||[]).concat(dags)); };
      sol.forEach(s=> baeta(s.customer_kt, s.created_at));
      pd.forEach(x=> baeta(x.kt, x.created_date));
      const ar = {};
      for(let y=RUKK_FRA; y<=til; y++) skjol.forEach((o,id)=>{
        if(!kt.has(id) || !(o['r'+yy(y)]>0) || o['i'+yy(y)]>0) return;
        if((rukkad.get(kt.get(id))||[]).some(d=>innanArs(d,y))) return;
        (ar[id]=ar[id]||[]).push(y);
      });
      return json(200,{ ids:Object.keys(ar).map(Number), ar, fra:RUKK_FRA, til });
    }

    // ── one customer: sites + docs + payday ──
    if(p.base){
      const bid = parseInt(p.base,10);
      const base = (await sbGet(`customers_base?id=eq.${bid}&select=id,nafn,kennitala,rekstrarfelag,netfang,simi,heimilisfang,general_notes`))[0] || null;
      const sites = await sbGet(`fyrirtaeki?customer_base_id=eq.${bid}&select=id,nafn,heimilisfang,kennitala,er_i_thjonustu,deleted_at,banner_note&order=deleted_at.nullsfirst,heimilisfang`);
      const docs = await sbGet(`customer_documents?customer_base_id=eq.${bid}&select=id,doc_type,year,drive_file_id,storage_path,invoice_number,amount,fyrirtaeki_id,is_duplicate,notes&order=doc_type,year.desc`);
      docs.forEach(x=>{ x.open_url = x.storage_path ? SUPABASE_URL+'/storage/v1/object/public/'+x.storage_path : (x.drive_file_id && !String(x.drive_file_id).startsWith('sb:') ? '/api/skjal?id='+encodeURIComponent(x.drive_file_id) : null); });
      let payday=[];
      if(base && base.kennitala){ const d=dash(base.kennitala), dd=digits(base.kennitala);
        if(dd.length===10) payday = await sbGet(`payday_invoices_slokk?or=(kt.eq.${d},kt.eq.${dd})&select=number,amount_total,created_date,due_date,paid_date,status&order=created_date.desc`);
      }
      return json(200,{ base, sites, docs, payday });
    }

    // ── the whole map ──
    const customers = await sbGet('v_kerfi_kort?select=*&order=nafn.asc');
    const bud = await sbGet('customer_documents?fyrirtaeki_id=is.null&vidskiptategund=eq.bud&customer_base_id=not.is.null&or=(is_duplicate.is.null,is_duplicate.is.false)&select=customer_base_id&order=id');
    // Ár sem sýnin ber ekki enn (r27/i27 …) eru lögð við hér, svo nýtt ár birtist án breytingar á grunninum.
    const til = new Date().getFullYear(), ny = [];
    for(let y=2023; y<=til; y++) if(customers.length && !(('r'+yy(y)) in customers[0]) && y>2026) ny.push(y);
    if(ny.length){
      const m = await skjolPerAr(ny[0], til);
      customers.forEach(c=>{ const o=m.get(c.id)||{}; ny.forEach(y=>{ c['r'+yy(y)]=o['r'+yy(y)]||0; c['i'+yy(y)]=o['i'+yy(y)]||0; }); });
    }
    return json(200,{ customers: anBudarsolu(customers, bud), generated_at:null });
  }catch(e){
    return json(500,{ error:String(e.message||e) });
  }
};

exports.anBudarsolu = anBudarsolu;

// ── Vörður (Powerplan lota 13, 17.11.2026): innskráning (hub_user) eða tóki (x-hub-toki / _hubtoki) — sjá _vord.js ──
{ const _V = require('./_vord'); exports._innra = exports.handler; exports.handler = _V.vafinn(exports.handler, { fall: 'kerfi-kort', krefst: true }); }
