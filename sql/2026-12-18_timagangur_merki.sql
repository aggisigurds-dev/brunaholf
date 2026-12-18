-- 2026-12-18 — „Gangurinn“ (timagangur.html): merki á ábendingum um mögulega gleymd verk/kröfur.
-- Agnar 18.12.2026: „sett filter með öllu svona mögulega gleymdum kröfum, sem ég get merkt yfirfarið eða fært yfir í kröfur“.
-- Ein röð per ábendingu; lykill = '<verk>|<YYYY-MM>|<flokkur>' (flokkur: orukkad | athugun | drog | engin_drog).
-- Staða lifir á þjóninum (SAMSTILLT milli véla), aldrei í vafranum. Taflan er lokuð: RLS á, engar reglur, engin réttindi
-- hjá anon/authenticated — aðeins netlify/functions/timagangur-merki.js (service role) les og skrifar.
-- Skrifleiðin „punktur“ býr til punkt í reikningspunktar (Drög-stöðin), aldrei kröfu og aldrei drög.
--
-- AFTURKÖLLUN:  drop table if exists public.timagangur_merki;
--               (punktar sem urðu til í reikningspunktar: where client_id like 'gangurinn|%')

create table if not exists public.timagangur_merki (
  lykill      text primary key,
  stada       text not null check (stada in ('yfirfarid', 'punktur')),
  athugasemd  text,
  klst        numeric,
  punktur_id  bigint,
  af          text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.timagangur_merki enable row level security;
revoke all on public.timagangur_merki from anon, authenticated;
