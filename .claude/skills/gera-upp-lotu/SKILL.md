---
name: gera-upp-lotu
description: >
  Gerir upp lotuna sem er opin núna, svo henni megi loka: það sem var sagt búið er mælt aftur, lærdómurinn fer í Charlize, kúnnaminni
  og rétta agent- og skill-skrá, það sem er ógert fer á einn stað, og lotan tekur til eftir sig. Notaðu þegar Agnar segir „gera upp
  lotuna“, „gera upp þessa session“, „uppfæra skills, agenta og gagnagrunn“, „uppfæra í kúnnaskrá“, „setja á stóra verkefnalistann ef
  eitthvað er ógert“ eða „má loka þessari lotu?“. Yfirferð á MÖRGUM eldri lotum er skill lotu-uttekt (slokkvitaeki).
---
<!-- skipun-alls-stadar -->

# Gera upp lotuna

Agnar biður um þetta í lok næstum hverrar lotu (23 sinnum á einni viku, mælt 01.01.2027). Markmiðið er eitt: **lotan má hverfa án
þess að nokkuð tapist**, svo hann þurfi ekki að halda henni opinni.

## Skref, í röð
1. **Hvað var gert.** Farðu yfir samtalið frá byrjun og teldu upp beiðnir Agnars, líka þær sem voru nefndar í framhjáhlaupi.
   Hver þeirra er: búin, hálf eða ógerð.
2. **Mæla það sem er sagt búið.** Ein skipun eða fyrirspurn á hvert atriði, keyrð núna: síðan opin, `build.json` á réttu commit, talan
   í gagnagrunninum. Standist það ekki: laga það fyrst, eða segja það hreint út.
3. **Óbirt vinna.** `git fetch`, `git status -sb` og `git worktree list` í repóunum sem lotan snerti. Breytingar sem Agnar bað um að færu út
   fara gegnum skill `sameina-og-birta`; annað óbirt er nefnt með nafni greinarinnar. Skrár annarra lota eru ósnertar, en nefndar.
4. **Lærdómurinn, á réttan stað og aðeins einu sinni:**

   | Hvað | Hvert |
   |---|---|
   | Regla eða gildra í kerfunum | `charlize_knowledge`. Leitaðu fyrst; sé færslan til og röng er hún leyst af hólmi, ekki tvítekin |
   | Fróðleikur um fyrirtæki | `charlize_knowledge`, `scope='kunni'`, kt með bandstriki. Fyrirtæki sem lotan vann með og fær enga færslu er ógert minni |
   | Verklag sem agent eða skill á að kunna næst | heimaskrá hans í repóinu, á grein og með yfirlestri. Rangri reglu er breytt á staðnum, ekki bætt við neðst |
   | Hvernig Agnar vill láta vinna | minni lotunnar (MEMORY.md) |

   Ekki skrá tölur dagsins, dagbók né það sem stendur þegar í kóðanum. Engin netföng, símar né kúnnagögn í repóin: þau eru opin.
5. **Ógert.** Mest EITT nýtt verk á stóra verkefnalistann fyrir alla lotuna, með næsta skrefi og slóð. Sé til verk um málið fær það
   dagsetta línu í staðinn. Flettu fyrst upp í `odin_reglur`, fylgdu skill `verkefnalisti` og lestu röðina til baka: vörðurinn í
   grunninum hafnar sumum röðum þegjandi. Ekki stofna mál á Þjónustuborðið.
6. **Tiltekt.** Þjónar sem lotan ræsti, tímabundnar stillingar, og worktree sem ÞESSI lota bjó til og er
   sameinað (`git worktree remove`, aldrei `--force`). Prófunarraðir eru ógiltar og faldar, ekki eyddar. Sé óvíst hver á: láta vera og nefna.
7. **Svarið**, mest sex línur: hvað er búið, hvað lærðist og hvar það er skráð, hvað er ógert og hvar það bíður, og „þessari lotu má loka“
   eða nákvæmlega hvað stendur í vegi.

Aldrei: geyma eða loka öðrum lotum óbeðið, og aldrei segja „allt uppfært“ án þess að nefna hvað var skrifað og hvar.
