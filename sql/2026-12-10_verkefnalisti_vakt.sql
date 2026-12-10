-- „▶️ Hefja" → Verkefnavaktin (10.12.2026). Keyrt með apply_migration (verkefnalisti_vakt_samthykki).
-- Afturköllun: alter table public.verkefnalisti drop column vakt;
alter table public.verkefnalisti add column if not exists vakt jsonb;
comment on column public.verkefnalisti.vakt is 'Samþykki sem ræsir Verkefnavaktina: {hash, af, at, grein?, sha?, sameina?}. Aðeins skrifað af innskráðum stjórnanda (/api/verkefnalisti hefja/samthykkja_vakt) og vaktarskriftunum. hash bindur samþykkið efni verksins.';
