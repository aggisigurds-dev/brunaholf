-- 2026-12-08_efnisbirgdir.sql — Efnisbirgðir Brunahólfs: Verðskrá-tenging + úttekt í verk.
-- Byggir ofan á bh_vorur / bh_vorur_hreyfingar (03.12.2026). Keyrt beint á osfdzskyvisifcwyjkuk 08.12.2026.
--
-- HVAÐ: (1) bh_vorur.verdskra_label tengir lagervöru við js/gr-materials.js label.
--       (2) 37 Verðskrá-efni seeduð sem vörur (birgdir=null þar til talið).
--       (3) ÚT: bh_uttekt_drog() dregur efni af lager þegar invoice_drafts fer í status='invoiced'
--           (DB-trigger, aldrei gata-línur, idempotent, afturkræft, stöðvar ALDREI vistun — always-allow-save).
--       (4) bh_vorur_handvirk(): handvirkt innkaup / leiðrétting (aðskilið frá talningu sem er algild).
--       (5) tegund-check á hreyfingum útvíkkað: innkaup|talning|uttekt|leidretting.

-- (1) + (2) ------------------------------------------------------------------
alter table bh_vorur add column if not exists verdskra_label text;
create unique index if not exists bh_vorur_verdskra_label_idx on bh_vorur (verdskra_label) where verdskra_label is not null;
-- Seed: nafn=label, eining=unit, verdskra_label=label úr gr-materials.js (37 liðir). Idempotent.
insert into bh_vorur (nafn, eining, verdskra_label, virkt)
select v.nafn, v.eining, v.verdskra_label, v.virkt from (values
  ('Eldvarnar akríl','stk','Eldvarnar akríl',true),
  ('Eldvarnar Akríl 5kg','stk','Eldvarnar Akríl 5kg',true),
  ('Háþennslukítti','stk','Háþennslukítti',true),
  ('Eldvarnar silikon','stk','Eldvarnar silikon',true),
  ('Eldvarnar steinull','plata','Eldvarnar steinull',true),
  ('Eldvarnar málning','líter','Eldvarnar málning',true),
  ('Eldvarnar rúlla 55mm','stk','Eldvarnar rúlla 55mm',true),
  ('Eldvarnar rúlla 55mm — lengdarmetri','m','Eldvarnar rúlla 55mm — lengdarmetri',true),
  ('Band 55mm','stk','Band 55mm',true),('Band 63mm','stk','Band 63mm',true),('Band 75mm','stk','Band 75mm',true),
  ('Band 82mm','stk','Band 82mm',true),('Band 90mm','stk','Band 90mm',true),('Band 110mm','stk','Band 110mm',true),
  ('Band 125mm','stk','Band 125mm',true),('Band 160mm','stk','Band 160mm',true),('Band 200mm','stk','Band 200mm',true),
  ('Kragi 32mm','stk','Kragi 32mm',true),('Kragi 40mm','stk','Kragi 40mm',true),('Kragi 55mm','stk','Kragi 55mm',true),
  ('Kragi 63mm','stk','Kragi 63mm',true),('Kragi 75mm','stk','Kragi 75mm',true),('Kragi 82mm','stk','Kragi 82mm',true),
  ('Kragi 90mm','stk','Kragi 90mm',true),('Kragi 110mm','stk','Kragi 110mm',true),('Kragi 125mm','stk','Kragi 125mm',true),
  ('Kragi 140mm','stk','Kragi 140mm',true),('Kragi 160mm','stk','Kragi 160mm',true),('Kragi 200mm','stk','Kragi 200mm',true),
  ('Kragi 250mm','stk','Kragi 250mm',true),('Kragi 315mm','stk','Kragi 315mm',true),
  ('Brunaþéttirör 16mm','stk','Brunaþéttirör 16mm',true),('Brunaþéttirör 20mm','stk','Brunaþéttirör 20mm',true),
  ('Brunaþéttirör 32mm','stk','Brunaþéttirör 32mm',true),('Brunaþéttirör 50mm','stk','Brunaþéttirör 50mm',true),
  ('Brunaþéttirör PVC 32mm','stk','Brunaþéttirör PVC 32mm',true),('Brunaþéttirör PVC 50mm','stk','Brunaþéttirör PVC 50mm',true)
) as v(nafn, eining, verdskra_label, virkt)
where not exists (select 1 from bh_vorur b where b.verdskra_label = v.verdskra_label);

-- (5) tegund-check --------------------------------------------------------------
alter table bh_vorur_hreyfingar drop constraint if exists bh_vorur_hreyfingar_tegund_check;
alter table bh_vorur_hreyfingar add constraint bh_vorur_hreyfingar_tegund_check
  check (tegund = any (array['innkaup','talning','uttekt','leidretting']));

-- (3) ÚT: úttekt af lager þegar Efnislisti-krafa er frágengin -----------------
create or replace function public.bh_uttekt_drog(p_draft_id bigint, p_hver text)
returns jsonb language plpgsql set search_path to 'public' as $fn$
declare
  d invoice_drafts%rowtype; it jsonb; lbl text; q numeric; v bh_vorur%rowtype;
  b_eftir numeric; n_faert int := 0; n_oparad int := 0; oparad jsonb := '[]'::jsonb; tilv text;
begin
  select * into d from invoice_drafts where id = p_draft_id;
  if not found then raise exception 'Drög fundust ekki'; end if;
  if exists (select 1 from bh_vorur_hreyfingar h where h.tegund='uttekt' and h.afturkallad_at is null and (h.utreikningur->>'draft_id')::bigint = p_draft_id) then
    return jsonb_build_object('ok', true, 'obreytt', true);
  end if;
  tilv := concat_ws(' · ', d.worksite_name, d.work_month);
  for it in select * from jsonb_array_elements(coalesce(d.materials_jsonb, '[]'::jsonb)) loop
    if coalesce((it->>'gat')::boolean, false) then continue; end if;      -- gata-línur eru ekki efni
    lbl := nullif(btrim(it->>'label'), ''); q := nullif(it->>'qty','')::numeric;
    if lbl is null or q is null or q <= 0 then continue; end if;
    select * into v from bh_vorur where verdskra_label = lbl for update;
    if not found then n_oparad := n_oparad + 1; oparad := oparad || jsonb_build_object('label', lbl, 'qty', q); continue; end if;
    b_eftir := case when v.birgdir is not null then v.birgdir - q else null end;   -- ótalin vara: engin fölsk tala
    update bh_vorur set birgdir = b_eftir, updated_at = now() where id = v.id;
    insert into bh_vorur_hreyfingar (vara_id, dags, tegund, magn, birgdir_fyrir, birgdir_eftir, kostn_fyrir, kostn_eftir, tilvisun, utreikningur, skrad_af)
    values (v.id, coalesce(d.period_to, current_date), 'uttekt', -q, v.birgdir, b_eftir, v.kostnadarverd, v.kostnadarverd, tilv,
            jsonb_build_object('draft_id', p_draft_id, 'worksite', d.worksite_name, 'month', d.work_month, 'label', lbl, 'qty', q), p_hver);
    n_faert := n_faert + 1;
  end loop;
  return jsonb_build_object('ok', true, 'faert', n_faert, 'oparad', n_oparad, 'oparad_linur', oparad);
end $fn$;

create or replace function public.bh_afturkalla_uttekt_drog(p_draft_id bigint, p_hver text)
returns jsonb language plpgsql set search_path to 'public' as $fn$
declare h bh_vorur_hreyfingar%rowtype; v bh_vorur%rowtype; n int := 0; b_ok boolean;
begin
  for h in select * from bh_vorur_hreyfingar where tegund='uttekt' and afturkallad_at is null and (utreikningur->>'draft_id')::bigint = p_draft_id order by id desc for update loop
    select * into v from bh_vorur where id = h.vara_id for update;
    b_ok := h.birgdir_fyrir is not distinct from h.birgdir_eftir
            or (v.birgdir is not distinct from h.birgdir_eftir
                and not exists (select 1 from bh_vorur_hreyfingar t where t.vara_id=v.id and t.id>h.id and t.tegund='talning'));
    update bh_vorur set birgdir = case when b_ok and h.birgdir_fyrir is distinct from h.birgdir_eftir then h.birgdir_fyrir else birgdir end, updated_at = now() where id = v.id;
    update bh_vorur_hreyfingar set afturkallad_at = now(),
      athugasemd = concat_ws(' · ', athugasemd, 'Afturkallað af '||coalesce(p_hver,'?'), case when not b_ok then 'birgðum breytt síðan; standa óbreyttar' end)
    where id = h.id;
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'afturkallad', n);
end $fn$;

create or replace function public.trg_bh_uttekt_invoiced()
returns trigger language plpgsql set search_path to 'public' as $fn$
begin
  begin
    if NEW.status = 'invoiced' and (TG_OP = 'INSERT' or OLD.status is distinct from 'invoiced') then
      perform bh_uttekt_drog(NEW.id, coalesce(NEW.updated_by, 'kerfi'));
    elsif TG_OP = 'UPDATE' and OLD.status = 'invoiced' and NEW.status is distinct from 'invoiced' then
      perform bh_afturkalla_uttekt_drog(NEW.id, coalesce(NEW.updated_by, 'kerfi'));
    end if;
  exception when others then
    raise warning 'bh_uttekt_trigger (draft %): %', NEW.id, SQLERRM;   -- ÚT stöðvar ALDREI vistun
  end;
  return NEW;
end $fn$;
drop trigger if exists bh_uttekt_invoiced on invoice_drafts;
create trigger bh_uttekt_invoiced after insert or update of status on invoice_drafts
for each row execute function public.trg_bh_uttekt_invoiced();

-- (4) handvirkt innkaup / leiðrétting ----------------------------------------
create or replace function public.bh_vorur_handvirk(p_vara bigint, p_tegund text, p_magn numeric, p_dags date, p_ath text, p_hver text)
returns jsonb language plpgsql set search_path to 'public' as $fn$
declare v bh_vorur%rowtype; b_eftir numeric;
begin
  if p_tegund not in ('innkaup','leidretting') then raise exception 'Óþekkt tegund hreyfingar'; end if;
  if p_magn is null or p_magn = 0 then raise exception 'Magn þarf að vera annað en núll'; end if;
  select * into v from bh_vorur where id = p_vara for update;
  if not found then raise exception 'Varan fannst ekki'; end if;
  b_eftir := case when v.birgdir is not null then v.birgdir + p_magn when p_magn > 0 then p_magn else null end;
  update bh_vorur set birgdir = b_eftir, updated_at = now() where id = v.id;
  insert into bh_vorur_hreyfingar (vara_id, dags, tegund, magn, birgdir_fyrir, birgdir_eftir, kostn_fyrir, kostn_eftir, athugasemd, skrad_af)
  values (v.id, coalesce(p_dags, current_date), p_tegund, p_magn, v.birgdir, b_eftir, v.kostnadarverd, v.kostnadarverd, nullif(btrim(p_ath), ''), p_hver);
  return jsonb_build_object('birgdir_fyrir', v.birgdir, 'birgdir_eftir', b_eftir);
end $fn$;

-- AFTURKÖLLUN (rollback):
--   drop trigger if exists bh_uttekt_invoiced on invoice_drafts;
--   drop function if exists trg_bh_uttekt_invoiced, bh_uttekt_drog(bigint,text), bh_afturkalla_uttekt_drog(bigint,text), bh_vorur_handvirk(bigint,text,numeric,date,text,text);
--   alter table bh_vorur_hreyfingar drop constraint bh_vorur_hreyfingar_tegund_check;
--   alter table bh_vorur_hreyfingar add constraint bh_vorur_hreyfingar_tegund_check check (tegund = any (array['innkaup','talning']));
--   -- (seed-vörur + verdskra_label má skilja eftir; eyðing: delete from bh_vorur where verdskra_label is not null and birgdir is null;)
