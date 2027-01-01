---
name: landsspitalinn
description: Kallar saman Landspítalateymið (NLSH) með einni skipun — dr-house stjórnar; bokari, gagnaleidslur, skraning, gatakort, verkstadur, framendi og kodafraedingur koma að eftir því hvað verkið snertir. Notaðu þegar laga á eða yfirfara útreikning, uppgjör, stöðuskýrslu eða viðmót Landspítalaverksins og rétti agentinn kallast ekki sjálfur. Kveikjuorð: Landspítalateymið, kalla saman Landspítalateymið, smala Landspítalateyminu, NLSH-teymið, laga NLSH-útreikninginn.
---
<!-- skipun-alls-stadar -->

# /landsspitalinn — Landspítalateymið kallað saman

Agnar 04.12.2026: „næ oft ekki að kalla á réttu agent í öðrum sessions … nota eitthvað keyword eða command til að smala
öllum saman". Þú (aðallotan) kallar teymið saman og stýrir verkinu til enda. Þú spyrð hann ekki hvern á að kalla á.

**Verkið** er textinn sem fylgdi skipuninni. Fylgdi enginn texti: láttu `dr-house` skila stöðunni (búið · eftir · órukkað)
og hættu þar.

**Sé verkið mánaðarlok** („loka mánuðinum", „klára Efnislistann", „setja í Payday"): fylgdu `../gata-manadarlok/SKILL.md` frá upphafi
til enda, líka kaflanum „Síðasta skrefið: í Payday". Allt teymið þarf þá ekki; `dr-house` og `bokari` mæla töluna áður en Agnar ýtir.

## Teymið

| Agent | Á | Kallaður |
|---|---|---|
| `dr-house` 🩻 | Stjórnar. Hvernig allt reiknast, uppgjör á móti stöðuskýrslu, hvað er búið og eftir | ALLTAF, fyrstur |
| `bokari` 💫 | Tölurnar: samningsverð, mánaðaruppgjör, geymslufé, Efnislisti | Alltaf þegar tala breytist eða fer út |
| `gagnaleidslur` 🥊 | Ajour- og Tímaveru-innsog | Þegar gögn vantar eða eru gömul |
| `skraning` 📚 | Skráning í Kjarna, `skr_*`, yfirlitin sem uppgjörið les | Þegar skráning eða flokkur er rangur |
| `gatakort` 🥋 | Gatakort og stöðuskýrsla í Kjarna | Þegar tala á korti eða í stöðuskýrslu er dregin í efa |
| `verkstadur` 🪨 | Færslur starfsmanna af verkstað | Þegar efni eða punktar af verkstað koma við sögu |
| `framendi` 🗺️ | Hvar í `index.html` hluturinn býr | Þegar viðmót hubbsins breytist |
| `kodafraedingur` (Lisbeth) | Rétt aðferð í kóða | Áður en kóðabreyting er birt |

Reglurnar sjálfar (stakar og heilar, frosnir mánuðir, geymslufé, hvers vegna tölur Ajour, uppgjörs og skýrslu eru ekki
sama talan) standa í skrám agentanna, ekki hér. Lestu þær þar.

## Svona er unnið

1. Kallaðu á `dr-house` með verkið orðrétt (Agent-tólið, `subagent_type: dr-house`). Hann greinir með mælingu og segir
   hverja aðra þarf.
2. Kallaðu á þá samhliða: mörg Agent-köll í EINU skeyti. Hver fær verkið orðrétt og það sem `dr-house` mældi.
3. Breyting á útreikningi: mældu FYRIR og EFTIR á sömu gögnum og sýndu „tala fyrir · tala eftir · mismunur skýrður".
   Frosnir mánuðir mega ekki hreyfast; hreyfist þeir er breytingin röng.
4. Próf: `node --test test/*.test.js` í brunaholf, og nýtt próf fyrir það sem var lagað.
5. Birta þegar prófað (`[deploy]`, staðfest með `build.json`). Segðu í einni línu hvað breyttist og hvernig það var mælt.

**Svari Agent-tólið `Agent type '…' not found`:** keyrðu `node tools/agenta-bendlar.cjs --sync` í slokkvitaeki (virkar frá
næstu umferð) og ræstu agentinn á meðan sem `general-purpose` með skrána hans orðrétt. Ekki stoppa og ekki spyrja.

## Hvar hlutirnir búa

- Agent-skrár: `brunaholf/.claude/agents/<nafn>.md`; `skraning` er í `kjarni/.claude/agents/`.
- Hub: `index.html` (`renderNLSH`), `nlsh.html`. Föll: `netlify/functions/nlsh-*.js` (`nlsh-uppgjor`, `nlsh-stada`,
  `nlsh-monthly` o.fl.).
- Kjarni: `/kjarni/skraning/skyrsla` og `/kjarni/skraning/kort`.
- Verkferli: skill `gata-manadarlok` (mánaðarlok) og `gatakort-nytt-husnaedi` (kortlagning, `NLSH-DAGBOK.md`).

## Mörk

Ekkert fer út úr húsi (reikningur, krafa, póstur, skýrsla til verkkaupa) nema Agnar ýti. Tala um Landspítalann fer ekki út
án þess að `dr-house` og `bokari` hafi báðir mælt hana sama dag.
