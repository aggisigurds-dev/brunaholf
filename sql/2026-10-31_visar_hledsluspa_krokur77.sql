-- ============================================================================
-- STAÐAN 16.12.2026 (verk 952178a8):
--   Liður 3 (v_hledsluspa) KEYRÐUR — migration v_hledsluspa_klemmd_tegundasumma; gamla skilgreiningin er í
--     innri.afrit_k_skema_20261216. Mælt: 1363 raðir óbreyttar, 80 hækka, engin lækkar, 44 fara úr 0.
--   Liður 1 (nýju vísarnir) ÓÞARFUR — email_digest_inbox_acct_recv_idx og email_digest_inbox_recv_idx
--     (partial, folder <> 'SENT') ná nú þegar fyrirspurn Kerfisheilsu. Ekki búnir til.
--   Liður 4 (Krókur 77) ÞEGAR LEYSTUR í gögnunum.
--   Liður 2 (fjórir tvítaldir vísar) ÓKEYRÐUR: DROP INDEX krefst staðfestingar í Supabase og hún rann út
--     ósvöruð. Skipanirnar standa hér að neðan; hver tvíburi þeirra var staðfestur sama dag.
-- ============================================================================
-- VÍSAR, HLEÐSLUSPÁ OG EINN REITUR (31.10.2026, allsherjar úttekt)
--
-- 1. email_digest: póstfyrirspurn Kerfisheilsu (data-sources-status, eitt kall per pósthólf)
--    keyrði 1,39 m. sinnum frá 02.08 á ~30 ms. Hún raðar `received_at desc nulls last` en eini
--    vísirinn var `received_at desc` (nulls first) og enginn vísir á account → full röðun í hvert sinn.
-- 2. Fjórir tvítaldir vísar (sama tafla, sömu dálkar) — hver skrif uppfærðu báða. eydublod_skjol_skjal_idx
--    (skjal_id, utgafa DESC) er EKKI tekinn: röðunin er önnur en í unique-lyklinum.
-- 3. v_hledsluspa.til_hledslu var GREATEST(öll tæki − öll nýleg, 0): umframhleðsla einnar tegundar (t.d. 41 duft
--    hlaðin á móti 8 í eigu) át upp aðrar tegundir, svo staðir sýndu „0 til hleðslu" þótt tegundadálkarnir segðu annað.
--    Nú: summa klemmdu tegundadálkanna að frádreginni óskilgreindri hleðslu, klemmt við 0.
--    Mælt fyrir breytingu: 57 staðir breytast, enginn lækkar, +123 tæki samtals, 27 staðir í þjónustu fara úr 0
--    (Colas Gullhella 1: 0→16, Hjálparsveit skáta 12→21, Colas Gullhella 0→8, Miklatorg/IKEA 46→52).
-- 4. Krókur 77 ehf. (fyrirtaeki 1896): reikningur R-001230, prófíll og arsskodun_report_facts segja 36 tæki
--    (20 léttvatn = 10× 6 L + 10× 3 L). Afritið í Ársskoðun sagði léttvatn 10 (26 alls) — línan „3L léttvatn
--    yfirferð" var aldrei talin. audit-t-s-i var rautt á þessu eina félagi.
--
-- AFTURKÖLLUN:
--   create index idx_email_digest_sender_lower on public.email_digest (lower(sender_email));
--   create index idx_customer_documents_fyrirtaeki on public.customer_documents (fyrirtaeki_id);
--   create index portal_users_base_idx on public.portal_users (base_id);
--   create index audit_settings_thjappad_id_idx on public.audit_settings_thjappad (id);
--   v_hledsluspa: keyra skilgreininguna úr innri.afrit_k_skema_20261216 (verk = '952178a8').
--   Krókur 77: jsonb_set … '10' (gamla gildið er líka í audit_vernd).
-- ============================================================================

drop index if exists public.idx_email_digest_sender_lower;        -- = email_digest_sender_lower_idx
drop index if exists public.idx_customer_documents_fyrirtaeki;    -- = customer_documents_fyrirtaeki
drop index if exists public.portal_users_base_idx;                -- = portal_users_base_id_key (unique)
drop index if exists public.audit_settings_thjappad_id_idx;       -- = audit_settings_thjappad_pkey

-- Liður 3 og 4 eru búnir (sjá haus).
