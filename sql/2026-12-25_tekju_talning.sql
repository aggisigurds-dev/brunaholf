-- Les-fall fyrir Tekjusamanburð á Heimdalli (/api/tekju-talning). Keyrt í grunninum 25.12.2026.
create or replace function public.tekju_talning(p_fra int, p_til int)
returns table(ar int, manudur int, gerd text, fjoldi bigint, kr numeric)
language sql stable security invoker set search_path = public as $$
with sl as (
  select reikn_nr, lysing, thjonusta from mv_tekjulidir_stolpi_linur_eldra where dags >= make_date(p_fra,1,1) and dags < make_date(p_til+1,1,1)
  union all select reikn_nr, lysing, thjonusta from mv_tekjulidir_stolpi_linur where dags >= make_date(p_fra,1,1) and dags < make_date(p_til+1,1,1)),
pat as (select '(yfirfer[ðd]|hle[ðd]sl|áfylling|byrjunargjald|CO.? *100 *gr|kols[ýy]r)'::text p),
lk as (select regexp_replace(reikn_nr::text,'\D','','g') k, bool_or(lysing ~* 'brunakerfi') bk, bool_or(lysing ~* 'akstur|sk[yý]rslugerð|sk[yý]rslugerd') ak,
       bool_or(thjonusta in ('yfirferd','hledsla') or lysing ~* (select p from pat)) vs from sl group by 1),
st as (select extract(year from h.dags)::int y, extract(month from h.dags)::int m, h.upphaed::numeric kr, coalesce(lk.bk,false) bk, coalesce(lk.ak,false) ak, coalesce(lk.vs,false) vs
  from stolpi_reikningar h left join lk on lk.k = regexp_replace(h.reikn_nr::text,'\D','','g')
  where h.dags >= make_date(p_fra,1,1) and h.dags < make_date(p_til+1,1,1) and h.tegund = 'reikningur' and h.kredit_tengsl is null and h.upphaed > 0),
ap as (select extract(year from s.created_at)::int y, extract(month from s.created_at)::int m, s.samtals::numeric kr,
   coalesce(x.bk,false) or coalesce(s.vidskiptategund,'') = 'brunakerfi' bk, coalesce(x.ak,false) ak, coalesce(x.vs,false) vs
  from solur s left join lateral (
    select bool_or(coalesce(l->>'desc','') ~* 'brunakerfi|brunavi[ðd]v') bk, bool_or(coalesce(l->>'desc','') ~* 'akstur|sk[yý]rslugerð|sk[yý]rslugerd') ak,
           bool_or(coalesce(l->>'desc','') ~* (select p from pat)) vs
    from jsonb_array_elements(case when jsonb_typeof(s.linur::jsonb) = 'array' then s.linur::jsonb else '[]'::jsonb end) l) x on true
  where s.status = 'final' and s.created_at >= make_date(p_fra,1,1) and s.created_at < make_date(p_til+1,1,1)
    and s.credit_of is null and not coalesce(s.is_credit,false) and s.samtals > 0
    and not exists (select 1 from solur c where c.status = 'final' and c.credit_of = s.id)),
a as (select * from st union all select * from ap)
select y, m, case when bk then 'brunakerfi' when ak then 'uttekt' when vs then 'bud_thjonusta' else 'bud_vorur' end, count(*), round(sum(kr))
from a group by 1,2,3 order by 1,2,3
$$;
revoke all on function public.tekju_talning(int,int) from public, anon, authenticated;
grant execute on function public.tekju_talning(int,int) to service_role;
