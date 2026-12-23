-- Flokkunarreglurnar (bok_beita_reglum) keyrðu aðeins þegar reglu var breytt í Bókhaldi, svo allt sem las inn eftir 03.12.2026
-- stóð óflokkað (308 skjöl 23.12). Nú er þeim beitt á klukkutíma fresti. Handvirkt val er aldrei yfirskrifað.
select cron.schedule('bok-flokka', '12 * * * *', 'select public.bok_beita_reglum()');
