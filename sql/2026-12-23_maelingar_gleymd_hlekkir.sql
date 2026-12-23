-- 23.12.2026 — tvær tölur á „Að klára kerfið" (Yfirsýn, 556) sögðu rangt frá. BÚIÐ AÐ KEYRA (migration maelingar_*_20261223).
--
-- 1) „Gleymd félög" taldi 129; 78 þeirra voru tekin úr þjónustu með skráðri dagsetningu og 14 áttu engan lifandi stað.
--    Nú teljast aðeins félög sem ENGINN hefur tekið afstöðu til: engin dagsetning í thjonusta.til, ekki „óvirkur", ekki eytt,
--    ekki í þjónustu í öðru kerfi (t.d. brunakerfi) og tvítekin skjöl telja ekki. 129 → 35.
create or replace view public.v_service_gaps as
 select b.id as base_id, b.nafn, b.kennitala, b.rekstrarfelag,
    count(*) filter (where d.doc_type = any (array['uttektarskyrsla','brunakerfi'])) as skyrslur,
    count(*) filter (where d.doc_type = 'samningur') as samningar,
    max(d.year) as nyjasta_ar,
    (select count(*) from fyrirtaeki f where f.customer_base_id = b.id and f.deleted_at is null) as lifandi_stadir
   from customers_base b
   join customer_documents d on d.customer_base_id = b.id
  where d.doc_type = any (array['uttektarskyrsla','brunakerfi','samningur'])
    and not coalesce(d.is_duplicate, false)
    and not exists (select 1 from fyrirtaeki f where f.customer_base_id = b.id and f.deleted_at is null
                      and (f.er_i_thjonustu is true or exists (select 1 from thjonusta tt where tt.fyrirtaeki_id = f.id and tt.i_thjonustu)))
    and (not exists (select 1 from fyrirtaeki f where f.customer_base_id = b.id)
         or exists (select 1 from fyrirtaeki f left join thjonusta t on t.fyrirtaeki_id = f.id and t.kerfi = 'slokkvitaeki'
                     where f.customer_base_id = b.id and f.deleted_at is null and t.til is null and coalesce(f.status, '') <> 'óvirkur'))
  group by b.id, b.nafn, b.kennitala, b.rekstrarfelag;

-- 2) v_gagnagrunnur.hlekkir_daudir taldi 180 (2023–2026); 115 voru tvítök sem voru hreinsuð og eiga lifandi frumeintak. → 65.
--    Skilgreiningin í sýninni er nú:
--      count(*) filter (where link_ok is false and not (coalesce(is_duplicate,false)
--        and exists (select 1 from customer_documents o where o.id = customer_documents.dup_of and o.link_ok is not false)))
--    (sýnin sjálf: sql/2026-12-18_v_gagnagrunnur_kerfisvitt.sql — aðeins þessi eini dálkur breyttist).
