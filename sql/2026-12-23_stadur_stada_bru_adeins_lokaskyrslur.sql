-- 2026-12-23 — Brunakerfi: aðeins LOKASKÝRSLA telur sem skoðun í stöðuyfirlitunum.
--
-- STAÐA: KEYRT 23.12.2026 með leyfi Agnars (apply_migration `stadur_stada_bru_adeins_lokaskyrslur`). Áhrif mæld á eftir: aðeins Center Hótel Plaza
-- (brunakerfi skýrsla 2026 → 2025, skoðað → eftir) og Hótel Laxnes (skoðað → eftir) breyttust; v_stadur_osamraemi, v_next_inspection og
-- v_heilleiki_kunnaskra_radir virka óbreytt. Afrit fyrir breytingu: public.backup_20261223_stada_bru (RLS kveikt, má eyða þegar Agnar vill).
--
-- Tilefni (Agnar 21.12.2026, Center Hótel Plaza): tóm brunakerfisdrög (uttekt 26-0023, 0 einingar, 0 verðlínur) fengu staðinn til að
-- sýnast „skoðaður 2026“ í brunakerfi. Tvær rætur, báðar lagaðar hér án þess að eyða neinum gögnum:
--   1. v_stadur_stada.bks tók max(year) yfir ALLAR raðir í brunakerfi_skyrslur — líka drög. Nú aðeins status = 'final'.
--   2. v_thjonusta_stada (sk, sko) las atburði 'skodun_brunakerfi' sem eru skráðir úr brunakerfi_skyrslur með `on conflict do nothing`:
--      staða atburðarins frís þegar hann verður til, svo drög sem urðu lokaskýrsla leiðrétta hann aldrei, og atburðir EYDDRA draga
--      (Plaza 26-0022, Laxnes 26-0024, Bílabúð Benna 26-0006) lifðu áfram sem „skoðun“. Nú telur atburðurinn aðeins ef upprunaröðin
--      er til og er final. Atburðirnir sjálfir standa óbreyttir (R4: staðreynd er atburður).
-- Engin súla breytist (create or replace view). Afrit af stöðunni fyrir breytingu: public.backup_20261223_stada_bru (RLS kveikt, engin regla).
--
-- AFTURKÖLLUN: kafli „NIÐUR“ neðst (sömu skipti öfug).

do $mig$
declare
  d text; n text; pat text; ny text; k int;
  c_bks_gamalt constant text := 'brunakerfi_skyrslur.fyrirtaeki_id IS NOT NULL';
  c_bks_nytt   constant text := 'brunakerfi_skyrslur.fyrirtaeki_id IS NOT NULL AND brunakerfi_skyrslur.status = ''final''::text';
  c_lok        constant text := 'AND (stadur_atburdir.tegund <> ''skodun_brunakerfi''::text OR stadur_atburdir.heimild_tafla <> ''brunakerfi_skyrslur''::text OR EXISTS (SELECT 1 FROM brunakerfi_skyrslur b WHERE b.id::text = stadur_atburdir.heimild_id AND b.status = ''final''::text))';
  c_sk_gamalt  constant text := '(stadur_atburdir.tegund = ANY (ARRAY[''skyrsla''::text, ''skyrsla_brunakerfi''::text, ''skodun_brunakerfi''::text]))';
  c_sko_gamalt constant text := 'stadur_atburdir.tegund = ANY (ARRAY[''skodun_slokkvitaeki''::text, ''skodun_brunakerfi''::text])';
begin
  -- 1) v_stadur_stada.bks
  d := regexp_replace(pg_get_viewdef('public.v_stadur_stada'::regclass, true), '\s+', ' ', 'g');
  k := (length(d) - length(replace(d, c_bks_gamalt, ''))) / length(c_bks_gamalt);
  if k <> 1 then raise exception 'v_stadur_stada: bks-skilyrði fannst % sinnum (átti að vera 1) — hætt, engu breytt', k; end if;
  n := replace(d, c_bks_gamalt, c_bks_nytt);
  execute 'create or replace view public.v_stadur_stada as ' || rtrim(n, '; ');

  -- 2) v_thjonusta_stada.sk og .sko
  d := regexp_replace(pg_get_viewdef('public.v_thjonusta_stada'::regclass, true), '\s+', ' ', 'g');
  k := (length(d) - length(replace(d, c_sk_gamalt, ''))) / length(c_sk_gamalt);
  if k <> 1 then raise exception 'v_thjonusta_stada: sk-skilyrði fannst % sinnum (átti að vera 1) — hætt', k; end if;
  n := replace(d, c_sk_gamalt, '(' || c_sk_gamalt || ' ' || c_lok || ')');
  k := (length(n) - length(replace(n, c_sko_gamalt, ''))) / length(c_sko_gamalt);
  if k <> 1 then raise exception 'v_thjonusta_stada: sko-skilyrði fannst % sinnum (átti að vera 1) — hætt', k; end if;
  n := replace(n, c_sko_gamalt, '(' || c_sko_gamalt || ' ' || c_lok || ')');
  execute 'create or replace view public.v_thjonusta_stada as ' || rtrim(n, '; ');
end
$mig$;

-- ═══ NIÐUR (afturköllun) — keyra sem sérstakt skref ═══
-- do $niður$
-- declare d text; n text;
--   c_lok constant text := 'AND (stadur_atburdir.tegund <> ''skodun_brunakerfi''::text OR stadur_atburdir.heimild_tafla <> ''brunakerfi_skyrslur''::text OR EXISTS (SELECT 1 FROM brunakerfi_skyrslur b WHERE b.id::text = stadur_atburdir.heimild_id AND b.status = ''final''::text))';
--   c_sk constant text := '(stadur_atburdir.tegund = ANY (ARRAY[''skyrsla''::text, ''skyrsla_brunakerfi''::text, ''skodun_brunakerfi''::text]))';
--   c_sko constant text := 'stadur_atburdir.tegund = ANY (ARRAY[''skodun_slokkvitaeki''::text, ''skodun_brunakerfi''::text])';
-- begin
--   d := regexp_replace(pg_get_viewdef('public.v_stadur_stada'::regclass, true), '\s+', ' ', 'g');
--   n := replace(d, ' AND brunakerfi_skyrslur.status = ''final''::text', '');
--   execute 'create or replace view public.v_stadur_stada as ' || rtrim(n, '; ');
--   d := regexp_replace(pg_get_viewdef('public.v_thjonusta_stada'::regclass, true), '\s+', ' ', 'g');
--   n := replace(replace(d, '(' || c_sk || ' ' || c_lok || ')', c_sk), '(' || c_sko || ' ' || c_lok || ')', c_sko);
--   execute 'create or replace view public.v_thjonusta_stada as ' || rtrim(n, '; ');
-- end $niður$;
