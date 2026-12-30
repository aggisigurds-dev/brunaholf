-- Bókhald · birgðaniðurbrot innkaupareikninga (03.12.2026).
-- Úrskurðir um línur geymdir SÉR: kostnadur.linur er það sem stendur á skjalinu og breytist ekki.
create table if not exists public.bok_birgdalinur (
  id                bigserial primary key,
  kostnadur_id      bigint not null,
  lina_nr           int not null,              -- sæti í kostnadur.linur; handbættar línur frá 1000
  seljandi_kt       text,
  vorunr            text,
  lysing            text,
  magn              numeric,
  upphaed_an_vsk    numeric,                   -- línuupphæð eftir afslátt, án VSK
  flokkun           text check (flokkun in ('lager', 'kostnadur', 'verk')),
  vara_id           bigint,                    -- vorur.id
  ny_vara           boolean not null default false,
  uppfaera_kaupverd boolean not null default false,
  byrja_fra_null    boolean not null default false, -- „ekkert var til fyrir“: ótalin vara fær magnið sem birgðir
  hreyfing_id       bigint,                    -- vorur_hreyfingar.id þegar fært
  faert_at          timestamptz,
  faert_af          text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (kostnadur_id, lina_nr)
);
create index if not exists bok_birgdalinur_munad_idx on public.bok_birgdalinur (seljandi_kt, vorunr);
alter table public.bok_birgdalinur enable row level security;
revoke all on public.bok_birgdalinur from anon, authenticated;

-- Færsla einnar línu í birgðir: allt eða ekkert, og aldrei tvisvar (línan er læst á meðan).
-- Aðeins Slökkvitæki: vorur er vörulisti þess.
create or replace function public.bok_faera_birgdalinu(p_id bigint, p_hver text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  l bok_birgdalinur%rowtype;
  k kostnadur%rowtype;
  v vorur%rowtype;
  eining numeric; b_fyrir numeric; b_eftir numeric; kv_eftir numeric; h bigint;
begin
  select * into l from bok_birgdalinur where id = p_id for update;
  if not found then raise exception 'Línan fannst ekki'; end if;
  if l.faert_at is not null then raise exception 'Línan er þegar færð í birgðir'; end if;
  select * into k from kostnadur where id = l.kostnadur_id for update;
  if not found then raise exception 'Skjalið fannst ekki'; end if;
  if k.felag is distinct from 'slokkvitaeki' then raise exception 'Birgðir færast aðeins af reikningum Slökkvitækis'; end if;
  if k.tegund not in ('reikningur', 'kvittun') or k.tvitak_af is not null or k.stada = 'hunsad'
     or coalesce(k.gjaldmidill, 'ISK') <> 'ISK' then raise exception 'Þetta skjal má ekki færa í birgðir'; end if;
  if l.flokkun is distinct from 'lager' then raise exception 'Línan er ekki merkt sem lagervara'; end if;
  if coalesce(l.magn, 0) <= 0 or l.magn <> trunc(l.magn) then raise exception 'Magn þarf að vera heil tala yfir núlli'; end if;
  if coalesce(l.upphaed_an_vsk, 0) <= 0 then raise exception 'Upphæð línunnar vantar'; end if;
  eining := round(l.upphaed_an_vsk / l.magn, 2);

  if l.ny_vara and l.vara_id is null then
    -- Sama regla og í Vörubirgðum: ný vara er falin á Sölu og án söluverðs þar til hún er verðlögð.
    insert into vorur (nafn, birgi, kostnadarverd, verd_an_vsk, vsk_prosenta, birgdir, virkt, lysing)
    values (left(coalesce(nullif(trim(l.lysing), ''), 'Nafnlaus vara'), 200), k.seljandi, null, null, 24, null, false,
            nullif(concat_ws(' ', 'Vörunr. birgis:', l.vorunr), 'Vörunr. birgis:'))
    returning * into v;
    if v.id is null then raise exception 'Vörunafnið er á lista eyddra vara; veldu vöru úr listanum eða breyttu heitinu'; end if;
    l.vara_id := v.id;
  else
    select * into v from vorur where id = l.vara_id for update;
    if not found then raise exception 'Veldu vöru fyrir línuna'; end if;
  end if;

  b_fyrir := v.birgdir;
  -- Ótalin staða (null) verður aðeins að tölu ef notandinn segir að ekkert hafi verið til.
  b_eftir := case when v.birgdir is not null then v.birgdir + l.magn when l.byrja_fra_null then l.magn else null end;
  kv_eftir := case when v.kostnadarverd is null or l.uppfaera_kaupverd or l.ny_vara then eining else v.kostnadarverd end;

  update vorur set birgdir = b_eftir::int, kostnadarverd = kv_eftir where id = v.id;
  insert into vorur_hreyfingar (vara_id, dags, tegund, magn, einingaverd, mynt, gengi, vorur_kr, alag_kr, kostnadarverd,
    kostn_fyrir, kostn_eftir, birgdir_fyrir, birgdir_eftir, tilvisun, utreikningur, skrad_af)
  values (v.id, coalesce(k.dags, current_date), 'innkaup', l.magn, eining, 'ISK', 1, l.upphaed_an_vsk, 0, eining,
    v.kostnadarverd, kv_eftir, b_fyrir, b_eftir, concat_ws(' ', k.seljandi, k.reikningsnr),
    jsonb_build_object('kostnadur_id', k.id, 'lina_id', l.id), p_hver)
  returning id into h;
  update bok_birgdalinur set vara_id = v.id, hreyfing_id = h, faert_at = now(), faert_af = p_hver, updated_at = now() where id = l.id;
  return jsonb_build_object('vara_id', v.id, 'hreyfing_id', h, 'birgdir_fyrir', b_fyrir, 'birgdir_eftir', b_eftir, 'kostn_fyrir', v.kostnadarverd, 'kostn_eftir', kv_eftir);
end $$;

-- Afturköllun: aðeins gildi sem standa óbreytt eftir færsluna eru færð til baka.
create or replace function public.bok_afturkalla_birgdalinu(p_id bigint, p_hver text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  l bok_birgdalinur%rowtype;
  m vorur_hreyfingar%rowtype;
  v vorur%rowtype;
  b_ok boolean; k_ok boolean;
begin
  select * into l from bok_birgdalinur where id = p_id for update;
  if not found or l.faert_at is null then raise exception 'Línan er ekki færð í birgðir'; end if;
  select * into m from vorur_hreyfingar where id = l.hreyfing_id for update;
  if not found then raise exception 'Birgðahreyfingin fannst ekki'; end if;
  select * into v from vorur where id = m.vara_id for update;
  if not found then raise exception 'Varan er ekki lengur til'; end if;
  b_ok := v.birgdir is not distinct from m.birgdir_eftir::int;
  k_ok := v.kostnadarverd is not distinct from m.kostn_eftir;
  update vorur set birgdir = case when b_ok then m.birgdir_fyrir::int else birgdir end,
                   kostnadarverd = case when k_ok then m.kostn_fyrir else kostnadarverd end
  where id = v.id;
  update vorur_hreyfingar set afturkallad_at = now(),
    athugasemd = concat_ws(' · ', athugasemd, 'Afturkallað af ' || p_hver,
      case when not b_ok then 'birgðum hafði verið breytt síðan og standa óbreyttar' end,
      case when not k_ok then 'kaupverði hafði verið breytt síðan og stendur óbreytt' end)
  where id = m.id;
  update bok_birgdalinur set faert_at = null, faert_af = null, hreyfing_id = null, updated_at = now() where id = l.id;
  return jsonb_build_object('birgdir_til_baka', b_ok, 'kaupverd_til_baka', k_ok);
end $$;

revoke all on function public.bok_faera_birgdalinu(bigint, text) from public, anon, authenticated;
revoke all on function public.bok_afturkalla_birgdalinu(bigint, text) from public, anon, authenticated;
grant execute on function public.bok_faera_birgdalinu(bigint, text) to service_role;
grant execute on function public.bok_afturkalla_birgdalinu(bigint, text) to service_role;
