-- reikningar_rename_log — framvinda og saga „Endurnefna reikninga (djúpskönnun)" (10.12.2026).
-- Ein röð per Drive-skrá: hvað skönnunin fann, hvort skráin var endurnefnd og GAMLA nafnið
-- (svo hvert nafn sé afturkræft). Skönnun sem hrynur í miðju heldur áfram þar sem hún hætti,
-- og niðurstöðurnar lifa á þjóninum (samstillt milli véla), ekki í minni vafrans.
-- Aðeins netlify-fallið reikningar-rename (service role) les og skrifar: RLS á, engar reglur.
--
-- Afturköllun:  drop table if exists public.reikningar_rename_log;

create table if not exists public.reikningar_rename_log (
  file_id     text primary key,
  folder      text not null,
  old_name    text,          -- nafnið eins og það var fyrst þegar skönnunin sá skrána (aldrei yfirskrifað)
  new_name    text,
  status      text not null, -- ready | manual | error | renamed | same | tvitak
  renamed_at  timestamptz,
  kt          text,
  reikn_nr    text,
  dags        text,
  upphaed     text,
  kredit      boolean default false,
  missing     text,
  error       text,
  updated_at  timestamptz not null default now()
);
create index if not exists reikningar_rename_log_folder on public.reikningar_rename_log (folder);
create index if not exists reikningar_rename_log_new_name on public.reikningar_rename_log (new_name);
alter table public.reikningar_rename_log enable row level security;
revoke all on public.reikningar_rename_log from anon, authenticated;

-- Flokkun í undirmöppur (Agnar 10.12.2026: 2024 sér, ekki í master-möppuna; flokkað í
-- Verslunarsala / Slökkvitæki úttektir / Brunakerfi úttektir). upphafleg_mappa = foreldrið fyrir
-- flutning, svo hver flutningur sé afturkræfur.
alter table public.reikningar_rename_log
  add column if not exists flokkur text,          -- verslun | slokkvitaeki | brunakerfi
  add column if not exists ar int,
  add column if not exists flutt_i text,          -- Drive-id undirmöppunnar sem skráin fór í
  add column if not exists upphafleg_mappa text;  -- Drive-id foreldris áður en flutt var

-- Texti hvers reiknings (≤6000 stafir) svo línurnar (yfirfarin / hlaðin / ný) lesist inn í hleðsluspá
-- án þess að sækja PDF-ið aftur. Aldrei skilað í vafrann.
alter table public.reikningar_rename_log add column if not exists texti text;
