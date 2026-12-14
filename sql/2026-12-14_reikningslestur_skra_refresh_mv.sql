-- 2026-12-14 — reikningslestur_skra() endurnýjar mv_tekjulidir_stolpi_linur sjálfkrafa
-- Sjá mv_tekjulidir_stolpi_linur.sql fyrir samhengið. reikningslestur_skra() (hleðsluáætlun-lesturinn
-- skrifar í gegnum þetta fall) endurnýjar nú mv_tekjulidir_stolpi_linur þegar lesinn reikningur er á
-- tímabilinu viewið nær yfir (< 2026-05-01), svo Tekjuliðir Slökkvitækis helst ferskt án handvirks
-- skrefs meðan lesturinn er í gangi. Sleppt annars (ódýrara — flestir lestrar núna eru 2026-05+ sem
-- viewið snertir ekki). CONCURRENTLY lokar ekki á lestur á meðan; endurnýjun bregst aldrei verkinu
-- sjálfu (línuskriftin stendur þótt endurnýjunin klikki).
--
-- Eina breytingin frá upprunalegu skilgreiningunni (sql/2026-09-?? reikningslestur_skra, ef til) er
-- blokkin rétt fyrir "return jsonb_build_object(...)" í lokin.
create or replace function public.reikningslestur_skra(p jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_nr      text    := nullif(trim(p->>'reikningur_nr'), '');
  v_doc     bigint  := nullif(p->>'doc_id', '')::bigint;
  v_fid     bigint  := nullif(p->>'fyrirtaeki_id', '')::bigint;
  v_kt      text    := nullif(regexp_replace(coalesce(p->>'kennitala', ''), '\D', '', 'g'), '');
  v_dags    date    := nullif(p->>'dags', '')::date;
  v_linur   jsonb   := coalesce(p->'linur', '[]'::jsonb);
  v_stemmir boolean := (p->>'stemmir')::boolean;
  v_n       int     := 0;
begin
  if v_nr is null or v_nr !~ '^R-\d{6}$' then
    raise exception 'reikningur_nr vantar eða er ógilt: %', coalesce(v_nr, '∅');
  end if;
  if jsonb_typeof(v_linur) <> 'array' or jsonb_array_length(v_linur) > 300 then
    raise exception 'linur verður að vera listi með í mesta lagi 300 línum';
  end if;

  -- Skjalið sjálft er alltaf skráð sem lesið (hvert skjal einu sinni í biðröðinni).
  if v_doc is not null then
    insert into reikningslestur_skjol as s (doc_id, drive_file_id, reikningur_nr, pdf_nr, stemmir, ath, lesid_at)
    values (v_doc, nullif(p->>'drive_file_id', ''), v_nr, nullif(p->>'pdf_nr', ''), v_stemmir, coalesce(p->'ath', '[]'::jsonb), now())
    on conflict (doc_id) do update set drive_file_id = excluded.drive_file_id, reikningur_nr = excluded.reikningur_nr,
      pdf_nr = excluded.pdf_nr, stemmir = excluded.stemmir, ath = excluded.ath, lesid_at = now();
  end if;

  -- Tóm tilraun (t.d. rangt merkt skjal með sama númeri) skrifar aldrei yfir reikning sem stemmir.
  if jsonb_array_length(v_linur) = 0 and v_stemmir is not true
     and exists (select 1 from reikningslestur where reikningur_nr = v_nr and stemmir is true) then
    return jsonb_build_object('ok', true, 'reikningur_nr', v_nr, 'linur', 0, 'sleppt', 'reikningurinn er þegar lesinn og stemmir');
  end if;

  -- Staður: úr tengdu skjali; annars kennitala sem á NÁKVÆMLEGA einn lifandi stað (annars óleyst).
  if v_fid is null and v_doc is not null then
    select fyrirtaeki_id into v_fid from customer_documents where id = v_doc;
  end if;
  if v_fid is null and v_kt is not null then
    select min(id) into v_fid from fyrirtaeki
     where deleted_at is null and regexp_replace(coalesce(kennitala, ''), '\D', '', 'g') = v_kt
    having count(*) = 1;
  end if;

  insert into reikningslestur as r (reikningur_nr, uppruni, doc_id, drive_file_id, fyrirtaeki_id, kennitala, vidskiptavinur, vegna,
                                    tilvisun, dags, ar, kredit, linur, samtala, til_greidslu, stemmir, ath, lesid_af, lesid_at)
  values (v_nr, coalesce(nullif(p->>'uppruni', ''), 'stolpi_pdf'), v_doc, nullif(p->>'drive_file_id', ''), v_fid, v_kt,
          nullif(p->>'vidskiptavinur', ''), nullif(p->>'vegna', ''), nullif(p->>'tilvisun', ''), v_dags,
          extract(year from v_dags)::smallint, coalesce((p->>'kredit')::boolean, false), jsonb_array_length(v_linur),
          nullif(p->>'samtala', '')::numeric, nullif(p->>'til_greidslu', '')::numeric, v_stemmir,
          coalesce(p->'ath', '[]'::jsonb), nullif(p->>'lesid_af', ''), now())
  on conflict (reikningur_nr) do update set
    uppruni = excluded.uppruni, doc_id = coalesce(excluded.doc_id, r.doc_id), drive_file_id = coalesce(excluded.drive_file_id, r.drive_file_id),
    fyrirtaeki_id = coalesce(excluded.fyrirtaeki_id, r.fyrirtaeki_id), kennitala = excluded.kennitala,
    vidskiptavinur = excluded.vidskiptavinur, vegna = excluded.vegna, tilvisun = excluded.tilvisun, dags = excluded.dags,
    ar = excluded.ar, kredit = excluded.kredit, linur = excluded.linur, samtala = excluded.samtala,
    til_greidslu = excluded.til_greidslu, stemmir = excluded.stemmir, ath = excluded.ath, lesid_af = excluded.lesid_af, lesid_at = now();

  delete from reikningslinur where reikningur_nr = v_nr;
  insert into reikningslinur (reikningur_nr, linu_nr, lysing, vorunumer, magn, einingaverd, afslattur_pct, upphaed, vsk,
                              thjonusta, tegund, flokkun, snid, stemmir)
  select v_nr, coalesce(nullif(e->>'linu_nr', '')::smallint, ord::smallint), left(coalesce(e->>'lysing', ''), 300),
         nullif(e->>'vorunumer', ''), nullif(e->>'magn', '')::numeric, nullif(e->>'einingaverd', '')::numeric,
         nullif(e->>'afslattur_pct', '')::numeric, nullif(e->>'upphaed', '')::numeric, nullif(e->>'vsk', ''),
         nullif(e->>'thjonusta', ''), nullif(e->>'tegund', ''), nullif(e->>'flokkun', ''), nullif(e->>'snid', ''),
         (e->>'stemmir')::boolean
    from jsonb_array_elements(v_linur) with ordinality as t(e, ord);
  get diagnostics v_n = row_count;

  if v_dags is not null and v_dags < '2026-05-01' then
    begin
      perform public.refresh_tekjulidir_stolpi();
    exception when others then
      null; -- endurnýjun bregst aldrei verkinu sjálfu — Tekjuliðir sýnir þá einfaldlega eldri mynd
    end;
  end if;

  return jsonb_build_object('ok', true, 'reikningur_nr', v_nr, 'fyrirtaeki_id', v_fid, 'linur', v_n);
end $function$;
