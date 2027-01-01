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
| kjarni | `main`, gegnum PR | PR sameinað á `main` (Vercel) | útgáfan á kjarni.vercel.app |

Reglur hvers repós í CLAUDE.md og skill `deploy` ganga framar þessari skrá, og í slokkvitaeki er skill `profa-fyrir-birtingu` skylda.
Undantekning: skref 3 stendur þótt `deploy` setji rýnina á eftir birtingu (regla Agnars 17.11.2026).

## Skref, í röð
1. **Staðan.** `git fetch`, `git status -sb`, `git diff --stat origin/<aðalgrein>...HEAD`. Aðeins þínar skrár fara með; skrár sem önnur lota
   á eru nefndar og skildar eftir. Sé vinnan á aðalgreininni sjálfri: færðu hana á grein fyrst.
2. **Próf.** Málfræði og prófin sem ná yfir breytinguna, EXIT lesið í sér skipun. Breytingin sjálf keyrð, ekki aðeins prófin.
3. **Óháð rýni.** Undiragent sem skrifaði ekki kóðann les diffið: `/code-review` eða `kodafraedingur`, og `utlitsserfraedingur` ef skjár
   breyttist. Alvarlegt er lagað og rýnt aftur. Ekkert fer á aðalgrein áður en rýnin er búin (regla Agnars 17.11.2026).
4. **Hvað fer út með þessu?** Áður en nokkru er ýtt: birting tekur ALLT sem er óbirt á aðalgreininni, líka vinnu annarra lota:
   `git log --oneline <commit í build.json>..origin/<aðalgrein>`. Sé þar eitthvað sem þú átt ekki og snertir reikninga, kröfur, póst eða
   er merkt óbirt: ekki ýta, nefndu það. 17.11.2026 fór órýnd reikningsbreyting út með birtingu annarrar lotu. Í brunaholf birtir
   `morning-deploy.yml` allt sem er á `main` kl. 06:15 hvort sem það ber `[deploy]` eða ekki: það sem má ekki birtast bíður á grein.
5. **Sameina.** Taka aðalgreinina inn í greinina. Komi eitthvað nýtt með: skref 4 aftur og prófin aftur. Ýta svo á aðalgrein. PR aðeins í kjarna eða sé beðið
   um það. Aldrei `--force` á aðalgrein. Sé önnur birting í gangi: bíða eftir henni.
6. **Birta.** Eitt commit með `[deploy]` í FYRIRSÖGN. Merkið fer aldrei í commit sem á ekki að birtast.
7. **Staðfesta.** Bíða þar til `commit` í `build.json` er þitt. Opna síðuna í 1280 og 412 px, sjá breytinguna á réttum stað og lesa console.
   Fylgjast með GitHub-keyrslunni þar til hún er græn: rautt CI er póstur til Agnars.
8. **Brotni eitthvað:** bakka strax og laga svo. Teldu upp þín eigin commits með efni, nýjasta fyrst; tóma `[deploy]`-commitið er ekki með
   (revert á því stöðvar keðjuna) og ekki nota bil (`a..b`), það fellur á samrunacommiti:
   `git revert --no-commit <nýjasta> <næsta> && git commit -m "[deploy] bakka <hvað>" && git push`. Í kjarna fer bökkunin í gegnum PR eins og
   birtingin. Segja frá því með klukkutíma.

## Svarið
Hvað er komið í loftið og slóðin á það, hvernig það var prófað, og lína um það sem er ÓPRÓFAÐ ef eitthvað er. Ekki enda á „Má ég birta?“.
