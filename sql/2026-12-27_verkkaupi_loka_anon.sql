-- 27.12.2026: verkkaupi_-töflurnar (kennitölur, nöfn, tímagjöld) voru læsar og skrifanlegar með opinbera lyklinum.
-- verkkaupar.html og vidskiptavinir.html senda starfsmannatáknið (js/sb-starfstok.js). KEYRT í grunninum 27.12.2026.
revoke all on public.verkkaupi_crm, public.verkkaupi_manad, public.verkkaupi_recon from anon, public;
alter policy p_crm_all on public.verkkaupi_crm to authenticated;
alter policy p_manad_all on public.verkkaupi_manad to authenticated;
alter policy p_recon_all on public.verkkaupi_recon to authenticated;
