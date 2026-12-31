---
name: ajour
description: Kallar saman Ajour-teymið með einni skipun — gagnaleidslur stjórnar; skraning, gatakort, bokari, dr-house og rukkari koma að eftir því hvað verkið snertir. Notaðu þegar Ajour-gögn vantar eða eru gömul, innflutningur bilar, talning úr Ajour stemmir ekki við uppgjör eða drög, eða eitthvað í nýja Ajour (Skráning í Kjarna) er rangt, og rétti agentinn kallast ekki sjálfur. Kveikjuorð: Ajour-teymið, kalla saman Ajour-teymið, laga Ajour-talninguna, Ajour stemmir ekki.
---
<!-- skipun-alls-stadar -->

# /ajour — Ajour-teymið kallað saman

Agnar 04.12.2026: „næ oft ekki að kalla á réttu agent í öðrum sessions … nota eitthvað keyword eða command til að smala
öllum saman". Þú (aðallotan) kallar teymið saman og stýrir verkinu til enda. Þú spyrð hann ekki hvern á að kalla á.

**Verkið** er textinn sem fylgdi skipuninni. Fylgdi enginn texti: láttu `gagnaleidslur` skila stöðunni (hvenær var síðast
sótt, hve gamalt er nýjasta, hvað vantar) og hættu þar.

## Teymið

| Agent | Á | Kallaður |
|---|---|---|
| `gagnaleidslur` 🥊 | Stjórnar. Ajour-innsogið í grunninn, hvað keyrir hvenær, gömul eða horfin gögn | ALLTAF, fyrstur |
| `skraning` 📚 | Nýja skráningarkerfið í Kjarna, Ajour-innflutningurinn þangað, yfirlitin sem uppgjörin lesa | Þegar skráning, flokkur eða innflutningur er rangur |
| `gatakort` 🥋 | Apex Ajour: gatakortið og stöðuskýrslan í Kjarna | Þegar kort, vörpun, pörun eða stöðuskýrsla á í hlut |
| `bokari` 💫 | Gata-uppgjör og magn í drögum úr Ajour-talningu | Þegar talan endar á reikningi eða í drögum |
| `dr-house` 🩻 | Landspítalinn | Þegar verkið er NLSH |
| `rukkari` 🦆 | Ósent verk sem byggja á Ajour | Þegar spurt er hvað á eftir að rukka |
| `kodafraedingur` (Lisbeth) | Rétt aðferð í kóða | Áður en kóðabreyting er birt |

Reglurnar sjálfar standa í skrám agentanna, ekki hér. Lestu þær þar.

## Svona er unnið

1. Kallaðu á `gagnaleidslur` með verkið orðrétt (Agent-tólið, `subagent_type: gagnaleidslur`). Hann mælir fyrst hvort
   gögnin eru fersk; gömul gögn skýra flest misræmi.
2. Kallaðu á hina sem þarf samhliða: mörg Agent-köll í EINU skeyti. Hver fær verkið orðrétt og það sem var mælt.
3. Breyting á talningu eða útreikningi: mældu FYRIR og EFTIR á sömu gögnum og sýndu „tala fyrir · tala eftir · mismunur
   skýrður" per verkstað og mánuð.
4. Próf: `node --test test/*.test.js` í brunaholf (`ajour-ingest-*`, `gata-drog`), og nýtt próf fyrir það sem var lagað.
5. Birta þegar prófað (`[deploy]`, staðfest með `build.json`). Segðu í einni línu hvað breyttist og hvernig það var mælt.

**Svari Agent-tólið `Agent type '…' not found`:** keyrðu `node tools/agenta-bendlar.cjs --sync` í slokkvitaeki (virkar frá
næstu umferð) og ræstu agentinn á meðan sem `general-purpose` með skrána hans orðrétt. Ekki stoppa og ekki spyrja.

## Hvar hlutirnir búa

- Agent-skrár: `brunaholf/.claude/agents/<nafn>.md`; `skraning` er í `kjarni/.claude/agents/`.
- Hub: flipinn Ajour (`index.html`, `renderAjour`). Föll: `netlify/functions/ajour-yfirlit.js`,
  `ajour-ingest-drive-background.js`, `gata-uppgjor.js`, `_gata-magn.js`, `_gata-drog.js`. Tafla: `ajour_registrations`.
- Kjarni: `/kjarni/skraning` (nýja Ajour), `/kjarni/skraning/kort`, `/kjarni/skraning/skyrsla`.
- Skill `ajour-endpoint-capture` (í `slokkvitaeki/.claude/skills/` og í Kjarna, ekki í brunaholf; leiðrétt 24.12.2026: hér vantaði
  repóið): finna Ajour-slóðina aftur ef innsogið hættir að svara.

## Mörk

Ekkert er skrifað í Ajour sjálft og engu eytt úr `ajour_registrations`. Ekkert fer út úr húsi nema Agnar ýti.

**Landspítalinn, talning í reikning (Agnar 31.12.2026):** heildarstaða hverrar stærðar núna − heildarstaðan á síðasta efnislista. Liður fer
aldrei í mínus: hafi göt verið færð í annan flokk í Ajour er hann 0 þar til talan er unnin upp. Reglan í heild: `dr-house.md`.
