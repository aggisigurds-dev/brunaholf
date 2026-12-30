-- 28.12.2026 — Breytingaskráin (audit_vernd) segir nú HVER eyddi eða breytti, ekki aðeins hvað og hvenær (KEYRT 28.12.2026).
-- Tilefni: brunakerfisdrög hurfu 16.–17.12. og enginn gat séð hver eyddi þeim (beiðni Agnars 24.12., verk 1d21c45d).
-- Nafnið kemur úr innskráningunni („hub:<id>" → hub_adgangar.nafn); annars hlutverkið (service_role) eða notandi grunnsins.
-- Kveikjan kastar ALDREI: eyðing eða vistun má ekki falla þótt nafnið finnist ekki.
-- Prófað í færslu sem var rúlluð til baka: innskráður → nafn, bein SQL → postgres, brotin krafa → tómt og aðgerðin heldur.
--
-- Endurheimta eydd drög:
--   insert into brunakerfi_skyrslur select (jsonb_populate_record(null::brunakerfi_skyrslur, old_row)).*
--     from audit_vernd where table_name = 'brunakerfi_skyrslur' and op = 'DELETE' and row_id = '<id>' order by id desc limit 1;
-- Afturköllun: drop trigger audit_vernd_hver_trg on public.audit_vernd;  (dálkurinn má standa)

set local lock_timeout = '3s';
alter table public.audit_vernd add column if not exists hver text;

create or replace function public.audit_vernd_hver() returns trigger
language plpgsql security definer set search_path = public as $f$
declare k json; s text;
begin
  begin
    k := nullif(current_setting('request.jwt.claims', true), '')::json;
    s := k->>'sub';
    if s ~ '^hub:\d+$' then select a.nafn into new.hver from hub_adgangar a where a.id = substring(s from 5)::bigint; end if;
    new.hver := coalesce(new.hver, s, k->>'role', session_user::text);
  exception when others then new.hver := null; end;
  return new;
end $f$;
revoke all on function public.audit_vernd_hver() from public, anon, authenticated;

drop trigger if exists audit_vernd_hver_trg on public.audit_vernd;
create trigger audit_vernd_hver_trg before insert on public.audit_vernd
  for each row execute function public.audit_vernd_hver();
