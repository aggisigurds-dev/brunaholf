-- NLSH: reiknireglan „staðan núna − staðan á síðasta efnislista" (Agnar 04.12.2026).
--
-- „við getum ekki miðað algjörlega við Ajour per mánuð, því ég er oft að breyta stærðum eftirá, svo miðumst
--  alltaf við stöðu núna og hvað er búið að rukka áður og nýji efnislistinn er munurinn þar á milli"
--
-- 1. nlsh_stada_nuna(p_names): kláraðar skráningar per flokk EINS OG ÞÆR STANDA NÚNA — allar, líka þær sem
--    bera hvorki hakdag né framkvæmdardag (240 slíkar 04.12.2026; nlsh_stada / nlsh_stada_manudir sleppa þeim
--    því þær lenda í engum mánuði). Engin dagsetningarsía: flokkurinn er sá sem skráningin ber í dag.
-- 2. nlsh_manadarlok.ajour_vid_vistun: talning Ajour á línunni þegar lokatalan var vistuð. Notað á liðum þar
--    sem staðan á efnislistanum er ekki fjöldi skráninga (3.1: raufar í metrum) — bilið milli efnislista og
--    Ajour fylgir þá síðasta vistaða mánuði.
--
-- Keyrt á osfdzskyvisifcwyjkuk 04.12.2026 (migration nlsh_stada_nuna). Breytir engum röðum.

create or replace function public.nlsh_stada_nuna(p_names text[])
returns table(category_group text, done_alls bigint, done_an_dags bigint, ekki_done bigint)
language sql
stable
set search_path to 'public'
as $function$
  with r as (
    select coalesce(nullif(trim(category_group), ''), '(enginn flokkur)') as category_group,
           serial_number,
           bool_or(registration_status = 'Done') as done,
           min(coalesce(checked_date, execution_date)) filter (where registration_status = 'Done') as d
    from ajour_registrations
    where project_name = any(p_names)
    group by 1, 2
  )
  select category_group,
         count(*) filter (where done)               as done_alls,
         count(*) filter (where done and d is null) as done_an_dags,
         count(*) filter (where not done)           as ekki_done
  from r
  group by 1
  order by 1;
$function$;

-- Aðeins þjónninn (service_role) kallar á fallið — ekki vafrinn.
revoke all on function public.nlsh_stada_nuna(text[]) from public, anon, authenticated;
grant execute on function public.nlsh_stada_nuna(text[]) to service_role;

alter table public.nlsh_manadarlok add column if not exists ajour_vid_vistun numeric;
comment on column public.nlsh_manadarlok.ajour_vid_vistun is
  'Talning Ajour (kláraðar skráningar á línunni) þegar lokatalan var vistuð — 04.12.2026, reglan „staðan núna − síðasti efnislisti".';

-- ── Afturköllun ─────────────────────────────────────────────────────────────
-- drop function if exists public.nlsh_stada_nuna(text[]);
-- alter table public.nlsh_manadarlok drop column if exists ajour_vid_vistun;
