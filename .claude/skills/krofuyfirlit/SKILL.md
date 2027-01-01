---
name: krofuyfirlit
description: Kallar saman kröfuteymi Brunahólfs með einni skipun — rukkari stjórnar; bokari, framendi, gagnaleidslur, dr-house og kodafraedingur koma að eftir því hvað verkið snertir. Notaðu þegar laga á útreikning, flokkun eða viðmót í Kröfu yfirliti Brunahólfs (ógreitt, ósent, drög, Tími eftir, gata-drög) og rétti agentinn kallast ekki sjálfur. Kveikjuorð: kröfuteymið, kalla saman kröfuteymið, laga útreikninginn í kröfuyfirliti, útreiknimódelið í kröfuyfirliti, kröfugerð Brunahólfs.
---
<!-- skipun-alls-stadar -->

# /krofuyfirlit — kröfuteymi Brunahólfs kallað saman

Agnar 04.12.2026: „Ég þarf aðeins að laga útreiknimódelið inn á kröfuyfirlit, næ oft ekki að kalla á réttu agent í öðrum
sessions". Þú (aðallotan) kallar teymið saman og stýrir verkinu til enda. Þú spyrð hann ekki hvern á að kalla á.

**Verkið** er textinn sem fylgdi skipuninni. Fylgdi enginn texti: láttu `rukkari` skila stöðunni (tilbúið að senda · ósent ·
ógreitt) og hættu þar.

Þetta er Kröfu yfirlit BRUNAHÓLFS (`/#krofuyfirlit` í hubbnum). Kröfu yfirlit Slökkvitækis (patch 166) á `sala-reikningar`.

## Teymið

| Agent | Á | Kallaður |
|---|---|---|
| `rukkari` 🦆 | Stjórnar. Þrepin í Kröfu yfirliti, hvar línur týnast, hvað er tilbúið að senda | ALLTAF, fyrstur |
| `bokari` 💫 | Útreikningurinn: taxtar, VSK, afslættir, Efnislisti, gata-uppgjör | Alltaf þegar tala eða reikniregla breytist |
| `framendi` 🗺️ | Hvar í `hub/renderKrofuyfirlit.js` hluturinn býr (`renderKrofuyfirlit`, `computeTier3`; flutt úr `index.html`) | Þegar viðmótið breytist |
| `gagnaleidslur` 🥊 | Tímavera, Ajour, Payday: gögnin sem tölurnar byggja á | Þegar gögn vantar, eru gömul eða tvítalin |
| `dr-house` 🩻 | Landspítalinn og einingaverkin | Þegar línan er NLSH |
| `kodafraedingur` (Lisbeth) | Rétt aðferð í kóða | Áður en kóðabreyting er birt |

Reglurnar sjálfar standa í skrám agentanna (`rukkari.md`: „Kröfu yfirlit Brunahólfs — þrepin þrjú og hvar línur týnast" og
„það sem heldur tölunum réttum"; `bokari.md`: taxtar og afslættir). Lestu þær þar.

## Svona er unnið

1. Kallaðu á `rukkari` með verkið orðrétt (Agent-tólið, `subagent_type: rukkari`). Hann finnur hvar í þrepunum villan er
   og segir hverja aðra þarf.
2. Kallaðu á þá samhliða: mörg Agent-köll í EINU skeyti. Hver fær verkið orðrétt og það sem `rukkari` mældi.
3. Breyting á útreikningi: mældu FYRIR og EFTIR á sömu gögnum og sýndu „tala fyrir · tala eftir · mismunur skýrður" fyrir
   hvert félag sem hreyfist. Lína sem hverfur eða tvöfaldast er villa þar til hún er skýrð.
4. „Ógreitt" og „ósent" eiga EINA skilgreiningu (`netlify/functions/_krofu-flokkun.js`). Breyttu henni þar, ekki í
   viðmótinu og ekki í öðru falli.
5. Próf: `node --test test/*.test.js` í brunaholf (`krofu-flokkun-*`, `gata-drog`, `drog-timar-*`), og nýtt próf fyrir það
   sem var lagað.
6. Birta þegar prófað (`[deploy]`, staðfest með `build.json`). Segðu í einni línu hvað breyttist og hvernig það var mælt.

**Svari Agent-tólið `Agent type '…' not found`:** keyrðu `node tools/agenta-bendlar.cjs --sync` í slokkvitaeki (virkar frá
næstu umferð) og ræstu agentinn á meðan sem `general-purpose` með skrána hans orðrétt. Ekki stoppa og ekki spyrja.

## Hvar hlutirnir búa

- Agent-skrár: `brunaholf/.claude/agents/<nafn>.md`.
- Föll: `netlify/functions/krofu-yfirlit-bru.js` (þrepin), `_krofu-flokkun.js` (ógreitt og ósent), `krofur-yfirlit.js`
  (árið), `krofu-greidslur.js` (síðustu greiðslur), `drog-timar.js` (drög úr Tímaveru), `_gata-magn.js` og `_gata-drog.js`
  (gata-drög eftir Ajour), `gata-uppgjor.js`.
- „Senda í Payday“ (hét „Krafa send“) → Payday: `js/payday-senda.js` (glugginn) og `payday-senda.js` (fallið). `athuga` stofnar ekkert; `stofna` býr til drög eða
  sendir kröfu og **aðeins Agnar ýtir á það**. Staðan er í `wf_state.payday`; óvíst svar skilur eftir `wf_state.payday_tilraun` og næsta tilraun finnur reikninginn. Geymslufé (`customer_worksite_map.retention_pct`, Landspítalinn 5 %) er dregið frá þar en ekki í drögunum; sé það óskráð stöðvast Landspítalinn alveg, en önnur verk fá aðeins drög ef síðasti tengdi reikningur var undir 98 % af drögunum, annars má senda (leiðrétt 01.01.2027: hér stóð „óskráð geymslufé leyfir aðeins drög“).
- Staða krafna: taflan `krofur_yfirlit_meta`. Drög: `invoice_drafts`.
- Föllin sem bera kröfutölur (`/api/krofu-yfirlit-bru`) svara 401 án köku lotunnar: `CLAUDE.md`, „Innskráning lotunnar“ (uid 10).
- Kynningin sem sparar útskýringar: `docs/REIKNINGALOTA.md`.

## Mörk

Engin krafa, enginn reikningur og enginn póstur fer út nema Agnar ýti. Verði og afslætti er ekki breytt án hans orða.
