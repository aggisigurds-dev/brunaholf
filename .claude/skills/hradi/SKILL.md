---
name: hradi
description: "Hraðaverkferli Bruce Willis (agent hradi) fyrir kerfin þrjú — Slökkvitæki, Brunahólf og Kjarna. Mælir hvar biðin liggur, lagar stærstu orsökina, mælir aftur og sannreynir á lifandi vef. Notaðu þegar síða er hæg, hoppar, hleðst oftar en einu sinni, frýs eða er lengi að vista, og þegar fara á yfir hraða kerfanna. Djúp greining á einum pappa í Slökkvitæki er skill frontend-profiler; virkni sem bilar er codefix. Kveikjuorð: /hradi, Bruce Willis, síða er hæg, lengi að opnast, hraðaúttekt, performance audit, hleðst mörgum sinnum, hoppar í hleðslu, of mörg reload, lengi að vista."
---
<!-- skipun-alls-stadar -->

# /hradi — mæla, laga, mæla aftur

Agnar 28.12.2026: „losna við multi load start, hopp í loadi, of mörg reloads, svo síðan gangi nokkuð smooth“.
Aðallotan eða Bruce (`hradi`) keyrir verkið til enda án þess að spyrja um leyfi milli skrefa (FAST UMBOÐ). Afurðin er
**hraðari síða með tveimur tölum**, fyrir og eftir. Listi yfir hugmyndir er ekki afurð.

| Skrifað | Gert |
|---|---|
| `/hradi <síða eða lýsing>` | Skref 1–6 á því eina |
| `/hradi slokkvitaeki` · `brunaholf` · `kjarni` | Mæla helstu síður kerfisins, laga þær verstu |
| `/hradi` | Mæla öll þrjú, laga þrjár stærstu orsakirnar |
| `/hradi vakt` | Aðeins skref 1–2: hvað hefur versnað frá viðmiðunum |

## 1. Hvar er biðin?

Spurðu fyrst hvað notandinn bíður eftir, og veldu svo tólið. Giskaðu aldrei.

| Einkenni | Líklegast | Mælt með (í `slokkvitaeki/tools/maelingar/` nema annað sé sagt) |
|---|---|---|
| Allt er hægt í einu, líka önnur öpp | Grunnurinn eða tölvan sjálf | agent `kerfisheilsa`; álag og laust minni vélarinnar |
| Löng bið við fyrstu opnun | Keðja af köllum, hula sem bíður, of mikið JS | `raesing.cjs`, `kaldhledsla-leidir.cjs`, `thekja-leida.cjs` |
| Síðan hleðst tvisvar eða þrisvar | Service worker eða útgáfuvakt endurhleður | `raesing.cjs` (telur leiðarskipti) |
| Efnið hoppar | Hlutur kemur seint án frátekins pláss | `hopp.cjs`, `profill-opnun.cjs` |
| Smellur svarar seint, prófíll þungur | Útlitslestur og skannar á aðalþræði | `profill-opnun.cjs` með `CPU=`, svo skill `frontend-profiler` |
| Síðan vinnur þótt enginn snerti hana | Tímamælir, `MutationObserver`, polling | `kyrrd-cpu.cjs`, `kyrrd-prof.cjs` |
| Eitt gagnakall er hægt | Sýn eða fyrirspurn | `explain (analyze, buffers)` á fyrirspurninni; `pg_stat_statements` |
| Vistun er hæg eða breyting hverfur | Stór sending, engin endurtekning, árekstur | Hringferð: vista, endurhlaða, lesa aftur; tvö tæki SAMTÍMIS |
| Hubbur, vefverslun, gátt, Kjarni | — | `vefir.cjs` (`PAGES=hubbur,kjarni,…`, `MODE=phone`) |

Skipun sem er prófuð og virkar á vinnutölvunni (02.01.2027, um 30 sekúndur fyrir tvær síður):

```bash
cd /c/projects/slokkvitaeki
NODE_PATH=C:/projects/luna-bridge/node_modules PAGES=kjarni,vefverslun KYRRD=8 node tools/maelingar/vefir.cjs
```

Haus hverrar skriftu segir hvernig hún er keyrð og geymir eldri viðmið. Síður á bak við innskráningu þurfa köku lotunnar
(CLAUDE.md, „Innskráning lotunnar“), aðeins í umhverfisbreytu. Fáist hún ekki: mældu það sem er opið, segðu að hitt sé ÓMÆLT,
og farðu ekki framhjá hliðinu.

## 2. Mæla rétt

1. **Þrjár keyrslur, miðgildi.** Ein keyrsla sannar ekkert. Skráðu hvort hún var köld (tómt skyndiminni) eða heit.
2. **Lestu álag vélarinnar með tímanum.** Yfir 50 % eru sekúndur efri mörk. Fjöldi kalla, kB og CLS standast samt, svo
   berðu þau saman þegar vélin er upptekin. Einn vafri í einu.
3. **Mældu síma líka** (412 px, hægður örgjörvi og net). Eftirlíking er ekki S26: segðu hvort var.
4. **Bíddu eftir kyrrð, ekki klukku,** og mældu aldrei í földum flipa. Gildrurnar allar: `slokkvitaeki/docs/MAELINGAR.md`.
5. **Skrif eru hleruð.** Tólin gera það; eigin skrifta verður að gera það líka.
6. **Ekki verða sjálf(ur) vandinn.** Engar þungar mælingar nálægt 23:05, 01:05 eða 05:05 UTC (afritin). Stór jsonb-lestur: eitt
   kall í einu, mest um 0,9 MB (`pg_column_size`). Hann felldi grunninn 28.12.2026.

**Viðmið:** LCP ≤ 2,5 s · smellsvar ≤ 200 ms · CLS ≤ 0,1 · API < 0,5 s gott, > 2 s vandamál · kyrrstaða 0–5 DOM-breytingar/s.

## 3. Finna orsökina

Flettu upp í `references/orsakir.md`: einkenni, orsök og lausn sem hefur verið mæld hér. Passi ekkert þar, taktu CPU-prófíl eða
netlista og nefndu **eina** línu í kóða sem ber tímann. Raðaðu eftir sekúndum sem notandinn losnar við, ekki eftir kB:
30.12.2026 kostaði ein bið á Þjónustuborðinu 10–13 s en tíu þyngstu skrárnar til samans um 0,3 s á 10 Mb/s neti (reiknað).

## 4. Laga

- Ein breyting í einu, í eigin vinnutré af `origin`. Aldrei í aðalmöppunni: þar liggur oft vinna annarrar lotu.
- Sjónræn hegðun helst óbreytt. Hraði sem felur gögn, sleppir kalli eða sýnir gamla tölu er villa.
- Skyndiminni: segðu hvað tæmir það áður en þú býrð það til. `app_settings` og rpc eru aldrei samnýtt.
- Varðar leiðir (10/233/254, 121/`pos.js`, payday-push, 153/187): `netvordur` fyrst. Reikningsupphæð er aldrei hraðaverk.
- Kóði Kjarna: `kjarni-vefur`; TurboPaint: `arnold`. Nýr pappi eða vakt: `kodafraedingur`.

## 5. Sanna

1. Sama tól, sömu stillingar, sama leið: **fyrir → eftir**. Sé munurinn innan sveiflunnar milli keyrslna er hann enginn: taktu breytinguna út.
2. Próf repósins græn (slokkvitaeki `node tools/audit-all.cjs --static`; brunaholf `node --test test/*.test.js`; Kjarni typecheck og próf).
3. Virknin stendur: opna síðuna með smelli OG með F5, í tölvu og síma. Þetta eru sér leiðir og bila hvor í sínu lagi.
4. Birta (skill `sameina-og-birta`), lesa `build.json` og mæla aftur á **lifandi** vefnum.

## 6. Skil

- Ný orsök → ein röð í `references/orsakir.md`. Ný grunnlína → haus mælitólsins. Lærdómur → Charlize, `--topic hradi`.
- Svar til Agnars á mannamáli: hvað var hægt, hvað tekur það núna, hvernig var mælt, hvað er ómælt. Nefndu stærstu biðina sem er eftir.

## Mörk

Ekkert fer út úr húsi, engu er eytt. Ekki geyma eða stöðva aðrar lotur til að losa minni: Agnar notar þær úr símanum.
`audit_vernd` er stór af ásetningi; vörnin er ekki minnkuð til að flýta fyrir. Mælingaúttak með slóðum eða gögnum fer aldrei í repó.
