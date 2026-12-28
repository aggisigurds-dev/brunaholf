-- ATH: v_veidin_amber var endurskilgreind sama dag í slokkvitaeki/sql/2026-12-23_skodun_adeins_med_skyrslu_eda_reikningi.sql
-- (heimsókn bílstjóra telst ekki lengur skoðun). Ekki keyra v_veidin_amber-hlutann hér aftur.
-- Keyrt 23.12.2026 (Supabase-migration veidin_listar_a_raunverulegum_heimildum_20261223 + heilleiki_osamraemi_an_verkefnalista_20261223).
-- v_veidin_amber taldi áður uttaeki.last_insp >= 2026. Það er gervigildi og sannar enga skoðun.
-- Nú: staður í þjónustu, skoðaður á árinu samkvæmt bílstjóraappinu (yfirfarid / company_done) eða úttektarreikningi, án skýrslu ársins.
create or replace view public.v_veidin_amber as
with ar as (select extract(year from current_date)::int as a),
skyrsla as (
  select distinct d.fyrirtaeki_id from customer_documents d, ar
  where d.year = ar.a and d.doc_type in ('uttektarskyrsla','brunakerfi') and not coalesce(d.is_duplicate,false) and d.fyrirtaeki_id is not null
), reikn as (
  select d.fyrirtaeki_id, max(coalesce(d.doc_date, s.dags)) as dags, max(u.total_devices)::int as taeki
  from customer_documents d cross join ar
  left join stolpi_reikningar s on s.reikn_nr = regexp_replace(coalesce(d.invoice_number,''), '\D', '', 'g')
  left join uttekt_reikningur_facts u on u.fyrirtaeki_id = d.fyrirtaeki_id and u.invoice_number = d.invoice_number
  where d.year = ar.a and d.doc_type = 'reikningur' and d.vidskiptategund = 'uttekt' and not coalesce(d.is_duplicate,false)
    and d.fyrirtaeki_id is not null and d.invoice_number is not null
    and coalesce(s.stada,'') not in ('kreditfaert','kreditreikningur') and coalesce(d.notes,'') not ilike '%FJÖLSTAÐA%'
    and not exists (select 1 from solur k join solur o on o.id = k.credit_of where o.num = d.invoice_number)
  group by 1
), vakt as (
  select b.co_id as fyrirtaeki_id, max(b.created_at)::date as dags, count(distinct b.uttaeki_id)::int as taeki
  from bilstjori_vakt b, ar
  where b.co_id is not null and b.action in ('yfirfarid','company_done') and extract(year from b.created_at) = ar.a
  group by 1
)
select cb.id as base_id, f.nafn, f.kennitala,
  nullif(greatest(coalesce(v.taeki,0), coalesce(r.taeki,0)),0) as taeki_skodud,
  greatest(v.dags, r.dags)::date as sidasta_skodun
from fyrirtaeki f
join customers_base cb on cb.id = f.customer_base_id
left join vakt v on v.fyrirtaeki_id = f.id
left join reikn r on r.fyrirtaeki_id = f.id
where f.deleted_at is null and f.er_i_thjonustu and (v.fyrirtaeki_id is not null or r.fyrirtaeki_id is not null)
  and not exists (select 1 from skyrsla s where s.fyrirtaeki_id = f.id);

-- Rukkuð án skýrslu: aðeins gildir úttektarreikningar ársins, ekki búðarsala, afrit né kreditfærðir.
create or replace view public.v_veidin_rukkud_an_skyrslu as
with ar as (select extract(year from current_date)::int as a)
select f.id as site_id, f.nafn, f.heimilisfang, cb.nafn as felag
from fyrirtaeki f left join customers_base cb on cb.id = f.customer_base_id
where f.deleted_at is null and f.er_i_thjonustu
  and exists (select 1 from customer_documents d cross join ar left join stolpi_reikningar s on s.reikn_nr = regexp_replace(coalesce(d.invoice_number,''), '\D', '', 'g')
     where d.fyrirtaeki_id = f.id and d.year = ar.a and d.doc_type = 'reikningur' and d.vidskiptategund = 'uttekt' and not coalesce(d.is_duplicate,false)
       and d.invoice_number is not null and coalesce(s.stada,'') not in ('kreditfaert','kreditreikningur') and coalesce(d.notes,'') not ilike '%FJÖLSTAÐA%'
       and not exists (select 1 from solur k join solur o on o.id = k.credit_of where o.num = d.invoice_number))
  and not exists (select 1 from customer_documents d, ar where d.fyrirtaeki_id = f.id and d.year = ar.a and d.doc_type in ('uttektarskyrsla','brunakerfi') and not coalesce(d.is_duplicate,false));
revoke all on public.v_veidin_amber, public.v_veidin_rukkud_an_skyrslu from anon;
