---
name: sameina-og-birta
description: >
  Klárar breytingu alla leið út á lifandi vef: próf, óháð rýni, sameining við aðalgrein, `[deploy]`, og staðfesting á lifandi síðu. Virkar í
  öllum þremur repóunum (slokkvitaeki, brunaholf, kjarni). Notaðu þegar Agnar segir „sameina og birta“, „birta“, „birtu þetta“, „setja í
  loftið“, „merge“ eða „deploya“ um vinnu sem er tilbúin í lotunni.
---
<!-- skipun-alls-stadar -->

# Sameina og birta

„Sameina og birta“ kom 33 sinnum á einni viku (mælt 01.01.2027). Orð Agnars ERU leyfið fyrir það sem lotan smíðaði: ekki spyrja aftur.
Þau ná ekki yfir skrár annarra lota, og aldrei yfir neitt sem sendir póst, kröfu eða reikning út.

| Repó | Aðalgrein | Birtist þegar | Staðfest með |
|---|---|---|---|
| slokkvitaeki | `master` | `[deploy]` í fyrirsögn haus-commits | `slokkvitaeki.netlify.app/build.json` |
| brunaholf | `main` | `[deploy]` í fyrirsögn haus-commits | `brunaholf.netlify.app/build.json` |
| kjarni | `main`, alltaf gegnum PR | PR sameinað á `main` (Vercel) | útgáfan á kjarni.vercel.app |

Reglur hvers repós í CLAUDE.md og skill `deploy` ganga framar þessari skrá, og í slokkvitaeki er skill `profa-fyrir-birtingu` skylda.

## Skref, í röð
1. **Staðan.** `git fetch`, `git status -sb`, `git diff --stat origin/<aðalgrein>...HEAD`. Aðeins þínar skrár fara með; skrár sem önnur lota
   á eru nefndar og skildar eftir. Sé vinnan á aðalgreininni sjálfri: færðu hana á grein fyrst.
2. **Próf.** Málfræði og prófin sem ná yfir breytinguna, EXIT lesið í sér skipun. Breytingin sjálf keyrð, ekki aðeins prófin.
3. **Óháð rýni.** Undiragent sem skrifaði ekki kóðann les diffið: `/code-review` eða `kodafraedingur`, og `utlitsserfraedingur` ef skjár
   breyttist. Alvarlegt er lagað og rýnt aftur. Ekkert fer á aðalgrein áður en rýnin er búin (regla Agnars 17.11.2026).
4. **Sameina.** Taka aðalgreinina inn í greinina, keyra prófin aftur ef eitthvað kom með, og ýta svo á aðalgrein. PR aðeins í kjarna eða sé beðið
   um það. Aldrei `--force` á aðalgrein. Sé önnur birting í gangi: bíða eftir henni.
5. **Birta.** Eitt commit með `[deploy]` í FYRIRSÖGN. Merkið fer aldrei í commit sem á ekki að birtast.
6. **Staðfesta.** Bíða þar til `commit` í `build.json` er þitt. Opna síðuna í 1280 og 412 px, sjá breytinguna á réttum stað og lesa console.
   Fylgjast með GitHub-keyrslunni þar til hún er græn: rautt CI er póstur til Agnars.
7. **Brotni eitthvað:** bakka strax (`git revert`), laga svo. Segja frá því með klukkutíma.

## Svarið
Hvað er komið í loftið og slóðin á það, hvernig það var prófað, og lína um það sem er ÓPRÓFAÐ ef eitthvað er. Ekki enda á „Má ég birta?“.
