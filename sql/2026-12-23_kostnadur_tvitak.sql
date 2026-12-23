-- Tvítekin kostnaðarskjöl (23.12.2026). Agnar: „Það sést á reikningsnúmeri reiknings hvort það er tvítak eða ekki.“
-- Þrír lesarar skrifa í kostnadur (Gmail, pósthús/Drive, upphleðsla). Gmail-lesarinn bar aldrei saman, og hinir misstu af
-- seljendum án kennitölu og skjölum sem bárust samtímis. Reglan er því hér, á einum stað, fyrir alla lesara.
-- Sama reikningsnúmer + sami seljandi = sami reikningur: seinna eintakið fær tvitak_af = id þess fyrra. Engu er eytt.

create or replace function public.kostnadur_finna_frumrit(
  p_id bigint, p_nr text, p_kt text, p_seljandi text, p_tegund text, p_upphaed numeric, p_mynt text)
returns bigint language sql stable set search_path to 'public' as $$
  with n as (
    select regexp_replace(lower(coalesce(p_nr, '')), '[^a-z0-9]', '', 'g') nr,
           regexp_replace(coalesce(p_kt, ''), '\D', '', 'g') kt,
           regexp_replace(regexp_replace(lower(coalesce(p_seljandi, '')), '\m(ehf|hf|slf|sf|ohf)\M', '', 'g'), '[^[:alnum:]]', '', 'g') nafn
  )
  select k.id from kostnadur k, n,
    lateral (select regexp_replace(coalesce(k.seljandi_kt, ''), '\D', '', 'g') kt,
      regexp_replace(regexp_replace(lower(coalesce(k.seljandi, '')), '\m(ehf|hf|slf|sf|ohf)\M', '', 'g'), '[^[:alnum:]]', '', 'g') nafn) s
  where length(n.nr) >= 3
    and regexp_replace(lower(coalesce(k.reikningsnr, '')), '[^a-z0-9]', '', 'g') = n.nr
    and k.id is distinct from p_id and k.tvitak_af is null and k.stada is distinct from 'hunsad'
    and k.tegund in ('reikningur', 'kreditreikningur', 'kvittun', 'tollskjal')
    and (k.tegund = 'kreditreikningur') = (p_tegund = 'kreditreikningur')
    and case when length(n.kt) = 10 and length(s.kt) = 10 then s.kt = n.kt      -- kennitala á báðum: hún ræður
             else (n.nafn <> '' and s.nafn = n.nafn)                            -- annars nafn seljanda
               or (length(n.nr) >= 6 and k.upphaed = p_upphaed                  -- eða langt númer og sama upphæð
                   and coalesce(k.gjaldmidill, 'ISK') = coalesce(p_mynt, 'ISK')) end
  order by k.id limit 1
$$;

create or replace function public.kostnadur_merkja_tvitak() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if new.tvitak_af is not null or new.stada = 'hunsad' or coalesce(new.reikningsnr, '') = ''
     or new.tegund is null or new.tegund not in ('reikningur', 'kreditreikningur', 'kvittun', 'tollskjal') then return new; end if;
  -- Við uppfærslu aðeins þegar lesturinn sjálfur breytist, svo handvirk afmerking standi.
  if tg_op = 'UPDATE' then
    if (new.reikningsnr, new.seljandi_kt, new.seljandi, new.tegund) is not distinct from (old.reikningsnr, old.seljandi_kt, old.seljandi, old.tegund)
       or exists (select 1 from kostnadur where tvitak_af = new.id) then return new; end if;
  end if;
  -- Tveir lesarar geta skráð sama reikning á sömu sekúndu: annar bíður hins.
  perform pg_advisory_xact_lock(hashtext('kostnadur_tvitak'), hashtext(regexp_replace(lower(new.reikningsnr), '[^a-z0-9]', '', 'g')));
  new.tvitak_af := kostnadur_finna_frumrit(new.id, new.reikningsnr, new.seljandi_kt, new.seljandi, new.tegund, new.upphaed, new.gjaldmidill);
  return new;
end $$;

drop trigger if exists kostnadur_tvitak on public.kostnadur;
create trigger kostnadur_tvitak before insert or update on public.kostnadur
  for each row execute function public.kostnadur_merkja_tvitak();
