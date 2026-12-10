-- Ólokið kúnnaminni lotu merkt yfirfarið (10.12.2026, Agnar: „loka minnunum á sessions sem ég er ekkert búinn að nota“).
-- Keyrt á osfdzskyvisifcwyjkuk 10.12.2026 sem migration charlize_sessions_minni_lokad.
alter table public.charlize_sessions
  add column if not exists minni_lokad_at timestamptz,
  add column if not exists minni_lokad_nota text;

-- Afturköllun:
-- alter table public.charlize_sessions drop column minni_lokad_at, drop column minni_lokad_nota;
