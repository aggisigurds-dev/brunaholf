-- Bókhald · Staða (03.12.2026): talningar á lestri fylgiskjala, kallað úr netlify/functions/bok-stada.js. Aðeins lestur.
create or replace function public.bok_stada_innlestur(p_ar int)
returns jsonb language sql stable security invoker set search_path = public as $$
  with bil as (select make_date(p_ar, 1, 1) a, make_date(p_ar + 1, 1, 1) b),
  lesnir as (select distinct uppruna_id::text id from kostnadur where uppruni = 'pv' and uppruna_id is not null),
  nofn as (select distinct lower(skra_nafn) n from kostnadur where skra_nafn is not null),
  v as (
    select coalesce(p.sha256, p.id::text) skra,
           l.id is not null lesid,
           n.n is not null nafn,
           coalesce(p.folder, '') ~* '(^|/)sent' sent,
           coalesce(p.filename, '') ~* '(reikn|invoice|kvittun|faktura|^r-?[0-9])' liklegt,
           p.received_at
    from postur_vidhengi p
    cross join bil
    left join lesnir l on l.id = p.id::text
    left join nofn n on n.n = lower(p.filename)
    where p.received_at >= bil.a and p.received_at < bil.b and (p.mime ilike '%pdf%' or p.filename ilike '%.pdf')
  ),
  skrar as (
    select skra, bool_or(lesid) lesid, bool_or(nafn) nafn, bool_and(sent) sent, bool_or(liklegt) liklegt, max(received_at) barst
    from v group by skra
  ),
  redder as (
    select distinct regexp_replace(coalesce(reikningsnr, ''), '\D', '', 'g') nr from kostnadur where seljandi ilike 'redder%' and tvitak_af is null
  )
  select jsonb_build_object(
    'posthus', (select jsonb_build_object(
        'alls', count(*),
        'lesid', count(*) filter (where lesid),
        'sama_nafn', count(*) filter (where not lesid and nafn),
        'olesid_sent', count(*) filter (where not lesid and not nafn and sent),
        'olesid_liklegt', count(*) filter (where not lesid and not nafn and not sent and liklegt),
        'olesid_annad', count(*) filter (where not lesid and not nafn and not sent and not liklegt),
        'sidast_barst', max(barst),
        'sidast_lesid', (select max(created_at) from kostnadur where uppruni = 'pv')
      ) from skrar),
    'redder', (select jsonb_build_object(
        'skrad', count(*),
        'lesid', count(*) filter (where d.nr is not null),
        'sidast', max(r.dagsetning)
      ) from redder_invoices r
        cross join bil
        left join redder d on d.nr = regexp_replace(r.invoice_nr::text, '\D', '', 'g')
        where r.dagsetning >= bil.a and r.dagsetning < bil.b),
    'skjol', (select coalesce(jsonb_agg(x order by x.felag nulls last), '[]'::jsonb) from (
        select k.felag, count(*) n, max(k.created_at) sidast from kostnadur k, bil
        where k.dags >= bil.a and k.dags < bil.b and k.tegund in ('reikningur', 'kvittun', 'tollskjal', 'kreditreikningur')
          and k.stada is distinct from 'hunsad' and k.tvitak_af is null
        group by k.felag) x)
  );
$$;
revoke all on function public.bok_stada_innlestur(int) from public, anon, authenticated;
grant execute on function public.bok_stada_innlestur(int) to service_role;
