-- 2026-12-10  bok_birgja_vara — vörunúmer→efni kort fyrir birgðaniðurbrot (INN-vél)
--
-- Af hverju: Redder-innkaup (og aðrir birgjar) bera stöðug vörunúmer. Þetta kort segir
-- fyrir hvert (seljandi_kt, vorunr) hvort línan er LAGER-efni (fer á bh_vorur) eða KOSTNAÐUR
-- (fer í bok_undirflokkur), og með hvaða einingastuðli (magn af reikningi × studull = birgðaeiningar).
-- Þetta er „öfluga reglan" fyrir lager — hliðstæða bok_reglur sem flokkar kostnað — og Agnar
-- getur breytt hverri röð. Vélin (_bok-birgdir.js) les kortið við færslu; ekkert skrifast á lager
-- fyrr en lína er færð. Gögnin (vörunúmer/verð birgja) eru EKKI í þessari skrá — þau eru sett
-- beint í grunninn, enda opinbert repó.
--
-- AFTURKÖLLUN neðst.

create table if not exists public.bok_birgja_vara (
  id            bigserial primary key,
  seljandi_kt   text    not null,
  vorunr        text    not null,
  heiti         text,                                   -- nafn af reikningi (dæmi), hreinsanlegt
  flokkun       text    not null default 'lager'
                 check (flokkun in ('lager','kostnadur','verk')),
  bh_vara_id    bigint  references public.bh_vorur(id), -- þegar flokkun = lager
  undirflokkur  text    references public.bok_undirflokkar(id), -- þegar flokkun = kostnadur
  eining        text,                                   -- stk, líter, plata, rúlla, metri …
  studull       numeric not null default 1,             -- magn × studull = birgðaeiningar
  virkt         boolean not null default true,
  yfirfara      boolean not null default false,         -- drög sem Agnar á eftir að staðfesta
  nota          text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (seljandi_kt, vorunr)
);

create index if not exists bok_birgja_vara_kt_idx on public.bok_birgja_vara (seljandi_kt);

-- updated_at sjálfvirkt
create or replace function public.bok_birgja_vara_touch() returns trigger
  language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists bok_birgja_vara_touch on public.bok_birgja_vara;
create trigger bok_birgja_vara_touch before update on public.bok_birgja_vara
  for each row execute function public.bok_birgja_vara_touch();

-- AFTURKÖLLUN:
--   drop table if exists public.bok_birgja_vara;
--   drop function if exists public.bok_birgja_vara_touch();
