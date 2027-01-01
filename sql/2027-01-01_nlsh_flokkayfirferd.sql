-- Göt á NLSH í röngum flokki: listi gatakorts-agentsins (Jackie Chan). Keyrt 01.01.2027 (migration nlsh_flokkayfirferd).
-- Gögnin eru AÐEINS í grunninum (repóið er opið). RLS á, engin regla, anon og authenticated hafa engan aðgang.
-- Afturköllun: drop view public.v_nlsh_rangir_flokkar; drop table public.nlsh_flokkayfirferd;
create table public.nlsh_flokkayfirferd (
  ajour_serial int primary key,
  stadur text,
  flokkur_id_vid_mat bigint,
  flokkur_vid_mat text not null,
  rettur_flokkur text not null,
  vissa text not null check (vissa in ('viss','líklegt','óvíst')),
  vissa_nanar text,
  sonnun_tegund text,
  sonnun text,
  hinn_endinn int,
  athugasemd text,
  forgangur int not null default 3,          -- 1 fyrst · 2 viss · 3 líklegt · 4 óvíst
  urskurdur text check (urskurdur in ('rangt','i_lagi','bida')),   -- svar Agnars, aldrei ályktun
  urskurdur_texti text,
  urskurdur_at timestamptz,
  metid_dags date not null default current_date,
  heimild text,
  created_at timestamptz not null default now()
);
alter table public.nlsh_flokkayfirferd enable row level security;
revoke all on public.nlsh_flokkayfirferd from anon, authenticated;

create view public.v_nlsh_rangir_flokkar with (security_invoker = true) as
select y.ajour_serial as nr, y.stadur, s.stada,
  f.heiti as flokkur_nuna, y.flokkur_vid_mat, y.rettur_flokkur, y.vissa, y.vissa_nanar, y.forgangur,
  case when s.id is null or s.eytt then 'horfin úr Apex'
       when s.flokkur_id is distinct from y.flokkur_id_vid_mat then 'flokki breytt síðan'
       when y.urskurdur = 'i_lagi' then 'Agnar: í lagi'
       when y.urskurdur = 'bida' then 'Agnar: bíða'
       else 'óleiðrétt' end as stada_mals,
  y.sonnun_tegund, y.sonnun, y.hinn_endinn, y.athugasemd, y.urskurdur, y.urskurdur_texti,
  s.lysing as texti_i_ajour, s.created_at::date as skrad, s.lokid_at::date as merkt_done,
  (select 'https://osfdzskyvisifcwyjkuk.supabase.co/storage/v1/object/public/skraning/' || m.path
     from public.skr_myndir m where m.skraning_id = s.id order by m.rod nulls last, m.id limit 1) as mynd,
  y.metid_dags
from public.nlsh_flokkayfirferd y
left join public.skr_skraningar s on s.verk_id = 4 and s.ajour_serial = y.ajour_serial
left join public.skr_flokkar f on f.id = s.flokkur_id;
revoke all on public.v_nlsh_rangir_flokkar from anon, authenticated;
