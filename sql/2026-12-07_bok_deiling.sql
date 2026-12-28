-- Deilingartenglar bókhaldsins (07.12.2026, Agnar: „link sem ég get sent á bókarann … hún getur downloadað skjölunum“).
-- Einn tengill = EITT félag + eitt tímabil + gildistími. Tengillinn er leynilegur tóki (43 stafir, 256 bita); hann gefur
-- lesaðgang að fylgiskjölum þess félags á tímabilinu og engu öðru. Afturkallanlegur hvenær sem er.
-- Taflan er aðeins lesin og skrifuð af netlify-föllunum (þjónustulykill): enginn aðgangur fyrir anon/authenticated.
create table if not exists bok_deiling (
  id bigint generated always as identity primary key,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{43}$'),
  felag text not null check (felag in ('brunaholf', 'slokkvitaeki')),
  fra date not null,
  til date not null check (til >= fra),
  heiti text,                              -- t.d. „Camilla – sep–okt 2026“, aðeins til að þekkja tengilinn
  rennur_ut timestamptz not null,
  afturkallad_at timestamptz,
  buid_til_af text,
  created_at timestamptz not null default now(),
  skodad_at timestamptz,
  skodanir integer not null default 0,
  sott_skjol integer not null default 0
);
alter table bok_deiling enable row level security;
revoke all on bok_deiling from anon, authenticated;
