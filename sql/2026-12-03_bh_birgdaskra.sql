-- Birgðaskrá Brunahólfs (03.12.2026, Agnar: „Brunahólf að fá sína eigin birgðaskrá … fínt að eiga hana tilbúna“).
-- Algerlega aðskilin frá vorur (Slökkvitæki). Magn á lager er autt (ótalið) þar til talning er skráð.
-- Gamla taflan birgdir er ósnert.
create table if not exists public.bh_vorur (
  id            bigserial primary key,
  nafn          text not null,
  vorunr        text,
  birgi         text,
  birgi_kt      text,
  eining        text not null default 'stk',
  birgdir       numeric,                     -- null = ótalið
  kostnadarverd numeric,                     -- kr. án VSK á einingu
  virkt         boolean not null default true,
  nota          text,
  talid_at      timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists bh_vorur_birgisnr_idx on public.bh_vorur (birgi_kt, upper(vorunr)) where vorunr is not null and birgi_kt is not null;

create table if not exists public.bh_vorur_hreyfingar (
  id             bigserial primary key,
  vara_id        bigint not null references public.bh_vorur(id),
  dags           date,
  tegund         text not null check (tegund in ('innkaup', 'talning')),
  magn           numeric,
  einingaverd    numeric,
  kostn_fyrir    numeric,
  kostn_eftir    numeric,
  birgdir_fyrir  numeric,
  birgdir_eftir  numeric,
  tilvisun       text,
  utreikningur   jsonb,
  athugasemd     text,
  skrad_af       text,
  afturkallad_at timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists bh_vorur_hreyfingar_vara_idx on public.bh_vorur_hreyfingar (vara_id, id desc);
alter table public.bh_vorur enable row level security;
alter table public.bh_vorur_hreyfingar enable row level security;
revoke all on public.bh_vorur, public.bh_vorur_hreyfingar from anon, authenticated;

-- Eigin dálkar: auðkenni birgðaskránna tveggja mega aldrei lenda í sama reit.
alter table public.bok_birgdalinur add column if not exists bh_vara_id bigint;
alter table public.bok_birgdalinur add column if not exists bh_hreyfing_id bigint;

create or replace function public.bok_faera_bh_linu(p_id bigint, p_hver text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  l bok_birgdalinur%rowtype;
  k kostnadur%rowtype;
  v bh_vorur%rowtype;
  kt text; nr text; eining numeric; b_eftir numeric; kv_eftir numeric; h bigint; ny boolean := false; talid date; thegar_talid boolean;
begin
  select * into l from bok_birgdalinur where id = p_id for update;
  if not found then raise exception 'Línan fannst ekki'; end if;
  if l.faert_at is not null then raise exception 'Línan er þegar færð í birgðir'; end if;
  select * into k from kostnadur where id = l.kostnadur_id for update;
  if not found then raise exception 'Skjalið fannst ekki'; end if;
  if k.felag is distinct from 'brunaholf' then raise exception 'Þessi færsla er aðeins fyrir reikninga Brunahólfs'; end if;
  if k.tegund not in ('reikningur', 'kvittun') or k.tvitak_af is not null or k.stada = 'hunsad'
     or coalesce(k.gjaldmidill, 'ISK') <> 'ISK' then raise exception 'Þetta skjal má ekki færa í birgðir'; end if;
  if l.flokkun is distinct from 'lager' then raise exception 'Línan er ekki merkt sem lagervara'; end if;
  if coalesce(l.magn, 0) <= 0 then raise exception 'Magn þarf að vera yfir núlli'; end if;
  if coalesce(l.upphaed_an_vsk, 0) <= 0 then raise exception 'Upphæð línunnar vantar'; end if;
  eining := round(l.upphaed_an_vsk / l.magn, 2);
  kt := case when k.seljandi_kt ~ '^\d{10}$' then k.seljandi_kt end;
  nr := nullif(trim(l.vorunr), '');

  if l.bh_vara_id is not null then
    select * into v from bh_vorur where id = l.bh_vara_id for update;
    if not found then raise exception 'Varan fannst ekki í birgðaskrá Brunahólfs'; end if;
  else
    -- Vörunúmer birgis er lykillinn: sama númer frá sama birgi er sama varan.
    if kt is not null and nr is not null and not l.ny_vara then
      select * into v from bh_vorur where birgi_kt = kt and upper(vorunr) = upper(nr) for update;
    end if;
    if v.id is null then
      if not l.ny_vara and (kt is null or nr is null) then raise exception 'Veldu vöru fyrir línuna'; end if;
      insert into bh_vorur (nafn, vorunr, birgi, birgi_kt)
      values (left(coalesce(nullif(trim(l.lysing), ''), 'Nafnlaus vara'), 200),
              case when exists (select 1 from bh_vorur b where b.birgi_kt = kt and upper(b.vorunr) = upper(nr)) then null else nr end,
              k.seljandi, kt)
      returning * into v;
      ny := true;
    end if;
  end if;

  -- Vara sem kom í hús fyrir síðustu talningu er þegar í talningunni: þá bætist magnið ekki aftur við.
  select max(t.dags) into talid from bh_vorur_hreyfingar t where t.vara_id = v.id and t.tegund = 'talning';
  thegar_talid := talid is not null and k.dags is not null and k.dags <= talid;
  b_eftir := case when thegar_talid then v.birgdir when v.birgdir is not null then v.birgdir + l.magn when l.byrja_fra_null then l.magn else null end;
  kv_eftir := case when v.kostnadarverd is null or l.uppfaera_kaupverd or ny then eining else v.kostnadarverd end;
  update bh_vorur set birgdir = b_eftir, kostnadarverd = kv_eftir, updated_at = now() where id = v.id;
  insert into bh_vorur_hreyfingar (vara_id, dags, tegund, magn, einingaverd, kostn_fyrir, kostn_eftir, birgdir_fyrir, birgdir_eftir, tilvisun, utreikningur, athugasemd, skrad_af)
  values (v.id, coalesce(k.dags, current_date), 'innkaup', l.magn, eining, v.kostnadarverd, kv_eftir, v.birgdir, b_eftir,
    concat_ws(' ', k.seljandi, k.reikningsnr), jsonb_build_object('kostnadur_id', k.id, 'lina_id', l.id),
    case when thegar_talid then 'dagsett fyrir talningu, magn óbreytt' end, p_hver)
  returning id into h;
  update bok_birgdalinur set bh_vara_id = v.id, bh_hreyfing_id = h, faert_at = now(), faert_af = p_hver, updated_at = now() where id = l.id;
  return jsonb_build_object('vara_id', v.id, 'hreyfing_id', h, 'ny', ny, 'birgdir_fyrir', v.birgdir, 'birgdir_eftir', b_eftir, 'kostn_eftir', kv_eftir);
end $$;

create or replace function public.bok_afturkalla_bh_linu(p_id bigint, p_hver text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  l bok_birgdalinur%rowtype;
  m bh_vorur_hreyfingar%rowtype;
  v bh_vorur%rowtype;
  b_ok boolean; k_ok boolean;
begin
  select * into l from bok_birgdalinur where id = p_id for update;
  if not found or l.faert_at is null or l.bh_hreyfing_id is null then raise exception 'Línan er ekki færð í birgðaskrá Brunahólfs'; end if;
  select * into m from bh_vorur_hreyfingar where id = l.bh_hreyfing_id for update;
  if not found then raise exception 'Birgðahreyfingin fannst ekki'; end if;
  select * into v from bh_vorur where id = m.vara_id for update;
  -- Talning eftir færsluna stendur: þá er hvorki magni né dagsetningu talningar breytt.
  b_ok := m.birgdir_fyrir is not distinct from m.birgdir_eftir -- færslan breytti engu magni
          or (v.birgdir is not distinct from m.birgdir_eftir
          and not exists (select 1 from bh_vorur_hreyfingar t where t.vara_id = v.id and t.id > m.id and t.tegund = 'talning'));
  k_ok := v.kostnadarverd is not distinct from m.kostn_eftir;
  update bh_vorur set birgdir = case when b_ok and m.birgdir_fyrir is distinct from m.birgdir_eftir then m.birgdir_fyrir else birgdir end,
                      kostnadarverd = case when k_ok then m.kostn_fyrir else kostnadarverd end, updated_at = now()
  where id = v.id;
  update bh_vorur_hreyfingar set afturkallad_at = now(),
    athugasemd = concat_ws(' · ', athugasemd, 'Afturkallað af ' || p_hver,
      case when not b_ok then 'birgðum hafði verið breytt síðan og standa óbreyttar' end,
      case when not k_ok then 'kaupverði hafði verið breytt síðan og stendur óbreytt' end)
  where id = m.id;
  update bok_birgdalinur set faert_at = null, faert_af = null, bh_hreyfing_id = null, updated_at = now() where id = l.id;
  return jsonb_build_object('birgdir_til_baka', b_ok, 'kaupverd_til_baka', k_ok);
end $$;

create or replace function public.bh_vorur_talning(p_vara bigint, p_magn numeric, p_dags date, p_ath text, p_hver text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare v bh_vorur%rowtype;
begin
  if p_magn is null or p_magn < 0 then raise exception 'Talið magn á að vera núll eða hærra'; end if;
  select * into v from bh_vorur where id = p_vara for update;
  if not found then raise exception 'Varan fannst ekki'; end if;
  update bh_vorur set birgdir = p_magn, talid_at = now(), updated_at = now() where id = v.id;
  insert into bh_vorur_hreyfingar (vara_id, dags, tegund, magn, birgdir_fyrir, birgdir_eftir, kostn_fyrir, kostn_eftir, athugasemd, skrad_af)
  values (v.id, coalesce(p_dags, current_date), 'talning', p_magn, v.birgdir, p_magn, v.kostnadarverd, v.kostnadarverd, nullif(trim(p_ath), ''), p_hver);
  return jsonb_build_object('birgdir_fyrir', v.birgdir, 'birgdir_eftir', p_magn);
end $$;

revoke all on function public.bok_faera_bh_linu(bigint, text) from public, anon, authenticated;
revoke all on function public.bok_afturkalla_bh_linu(bigint, text) from public, anon, authenticated;
revoke all on function public.bh_vorur_talning(bigint, numeric, date, text, text) from public, anon, authenticated;
grant execute on function public.bok_faera_bh_linu(bigint, text) to service_role;
grant execute on function public.bok_afturkalla_bh_linu(bigint, text) to service_role;
grant execute on function public.bh_vorur_talning(bigint, numeric, date, text, text) to service_role;
