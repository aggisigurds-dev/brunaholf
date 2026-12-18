-- timavera_hratt opnuð fyrir LESTUR (Agnar 18.12.2026: „Já, opna hana" — svar við spurningunni hvort hrá Tímavera-taflan eigi líka að
-- vera opin óinnskráðum, eftir að lota og agent gátu ekki lesið hana: „hún á ekki að vera læst").
--
-- Áður (sql/2026-12-11_timavera_hratt.sql): RLS á, engar reglur, `revoke all` frá anon og authenticated; aðeins service-role las, í
-- gegnum /api/timavera-gogn (innskráður stjórnandi). Nú: HVER SEM ER MEÐ OPINBERA LYKILINN (hann stendur í vafra hvers gests) les
-- ALLAR raðir — stimplanir, breytingar (`saga`) og athugasemdir starfsmanna (`athugasemdir`), síðan 15.11.2023.
-- Aðeins SELECT. Skrif eru áfram lokuð (RLS á, engin INSERT/UPDATE/DELETE-réttindi hjá anon eða authenticated); mælt 18.12.2026:
-- GET 200 (5.649 raðir), PATCH og DELETE 401 / 42501.
-- Viewið v_timavera_faerslur er óbreytt (lokað). Gamla hrátaflan timavera_worklogs er óbreytt (opna lesreglan af henni var tekin 11.12).
--
-- ATHUGA: stjórnanda-hliðið í netlify/functions/timavera-gogn.js ver ekki lengur gögnin, því PostgREST les töfluna beint.
--
-- AFTURKÖLLUN (lokar töflunni aftur, eins og 11.12):
--   drop policy if exists "anon read timavera_hratt" on public.timavera_hratt;
--   revoke all on table public.timavera_hratt from anon, authenticated;

grant select on table public.timavera_hratt to anon, authenticated;
create policy "anon read timavera_hratt" on public.timavera_hratt for select to anon, authenticated using (true);

comment on table public.timavera_hratt is
  'Hrá gögn úr Tímaveru, ein röð per færslu (id = auðkenni Tímaveru). Skrif: _timavera-hratt.js (service-role). Lestur: OPINN anon/authenticated (SELECT) síðan 18.12.2026 að ósk Agnars; /api/timavera-gogn (stjórnandi) áfram til. sql/2026-12-18_timavera_hratt_opin.sql';
