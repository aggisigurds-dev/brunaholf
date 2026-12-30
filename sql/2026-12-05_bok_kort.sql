-- Kreditkort í bókhaldinu (05.12.2026). Kortin eru liðir við hlið bankareikninganna: sömu töflur, sama pörun.
-- Viðbætur eingöngu. Kortafærsla hefur enga reikningsstöðu, því verður stada valkvæð.
alter table public.bank_reikningar add column if not exists tegund text not null default 'reikningur';
alter table public.bok_bankafaerslur alter column stada drop not null;
alter table public.bok_bankafaerslur
  add column if not exists erlend_upphaed numeric,
  add column if not exists mynt text,
  add column if not exists kvittun_i_banka boolean;
