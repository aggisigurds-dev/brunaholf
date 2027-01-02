# Orsakir hægagangs sem hafa verið mældar hér

Ein röð á hverja orsök. Bættu aðeins við því sem var **mælt** fyrir og eftir, með dagsetningu. Tölur eldast: mældu aftur áður en þú vitnar í þær.

## Ræsing og endurhleðsla

| Einkenni | Orsök | Lausn | Mælt |
|---|---|---|---|
| Hubbinn hlóðst aftur við fyrstu opnun | Service worker sem tók við í FYRSTA sinn endurhlóð síðuna | Endurhlaða aðeins þegar nýr `sw.js` leysir eldri af | 28.12.2026: köll 202 → 104 |
| Síða virkar af smelli en er tóm eftir F5 | Kóðinn las áður en `DB.sb` varð til | `DB.tilbuin()` á undan fyrsta lestri | 30.12.2026: um 10 síður |
| Hulan stendur þótt efnið sé komið | Hulan bíður eftir öðru en því sem sést | ÓLAGAÐ á Þjónustuborðinu | 30.12.2026: efni 3,1 s, hula 6,3 s |
| Ein röð á borðinu er síðust | Yfirsýnarröndin: seinna kallið beið eftir því fyrra, og 15–16 Ajour-síður voru sóttar í röð | LAGAÐ: köllin samhliða (523), `alltSamhlida` í `rekstrarskyrsla.js`. Eftir stendur álagið í ræsingu (um 77 gagnaköll): köllin taka 3,3 s þar, 2,2 s ein | 02.01.2027: röndin öll komin 10,5–13,4 → um 8,3 s frá opnun |
| Mikið JS á hverri leið | Öll búntin hlaðast alltaf, 25–27 % keyrir | Frestun, ein fjölskylda í einu: röðin er í `slokkvitaeki/docs/KALDHLEDSLA-20261230.md` §8 | 30.12.2026: 3,26 MB á vír |

## Hopp

| Einkenni | Orsök | Lausn | Mælt |
|---|---|---|---|
| Kafli stækkar þegar gögn lenda (hubbur) | Ekkert pláss frátekið | `bhPlass` (`hub/sameiginlegt.js`) man síðustu hæð. Fyrsta opnun í vafra getur enn hoppað | 28.12.2026: CLS 0,18–0,26 → um 0 |
| Prófíll blikkar og hoppar | Spjöld teiknuð aftur með óbreyttu efni | Teikna spjald aðeins þegar ÞESS efni breytist (500); staðgengill í sömu stærð | 28.12.2026: 19–22 → 3–5 teikningar |
| Hnútur flakkar milli staða | Tveir pappar staðsetja sama hnút | Einn eigandi; ættleiðing er gildur staður (CLAUDE.md, „Stöðugt viðmót“) | 23.09.2026 |

## Aðalþráður

| Einkenni | Orsök | Lausn | Mælt |
|---|---|---|---|
| Opnun félags frýs | `getBoundingClientRect`, `offset*`, `getComputedStyle` í vakt; `closest()` á hvern texta | `ResizeObserver`, mæla eftir málun, muna forföður | 28.12.2026: 2.338 → 942 ms (félag 192, önnur opnun) |
| Vinna í kyrrstöðu | `setInterval`-skannar og skrif á sama gildi | `DomKynslod.breytt()`, skrifa aðeins ef gildið breyttist | 13.10.2026: 2,2 → 0,3–0,5 s á 20 s |
| Endalaus endurteikning | `innerHTML !== html` er alltaf satt | Bera saman við eigin streng á hnútnum | 18.09.2026 |

## Gögn og net

| Einkenni | Orsök | Lausn | Mælt |
|---|---|---|---|
| Bið þótt hvert kall sé hratt | Keðja af `await` | Ræsa óháð köll samtímis | [C#730] |
| Sama fyrirspurn mörgum sinnum | Hver pappi sækir fyrir sig | Deila einni sókn (`_loadP`, `js/rest-samnyting.js`); skrift tæmir | 21.09.2026: 100 → 30–41 köll |
| Sýn tekur sekúndur | `::text` á lykli, hlutstrengsleit, tvítekin grein | Sama tag báðum megin; `explain` á undan birtingu | 5,1 → 0,05 s og 25 → 0,5 s |
| Grunnurinn frýs | Stór jsonb-lestur samhliða, eða mæling ofan í afritin | Eitt kall í einu, hvíld á milli | 28.12.2026 |
| Gögn stoppa í 1.000 röðum | Þak PostgREST | Sækja í síðum, með fastri röðun | 30.12.2026: Ársskoðun |
| Prófasafn er hægt | Óháðir verðir keyrðir í röð | Þrír í einu, enginn felldur út | 30.12.2026: 149 → 60 s |
| Tölvan öll er hæg | Minni: hver opin Claude-lota heldur 0,2–1,8 GB | Segja Agnari; geyma (archive) losar minnið, stöðva gerir það ekki | 28.12.2026 |

## Vistun og teikningar

| Einkenni | Orsök | Lausn | Mælt |
|---|---|---|---|
| Breyting hverfur þegar tvö tæki vista | Samruni, en engin athugun milli lesturs og skrifa | Skilyrt skrif á `updated_at`, lesa og sameina aftur við árekstur | 30.12.2026: 12 af 12 komust |
| Vistun tapast við netrof eða lokun flipa | Engin endurtekning; `keepalive` tekur mest 64 KB | Reyna aftur, neyðarafrit í tækinu, senda við næstu ræsingu | 30.12.2026 |
| Teikning skörp í lotunni en óskýr eftir F5 | Mynd úr geymslu sótt án `crossOrigin` | `crossOrigin` og hringferð með endurhleðslu í prófinu | 30.12.2026 |
| Stór teikning frýs síðuna | TIF/PDF minnkað á aðalþræði | Vinna í þræði (worker), skarpt lag teiknað við aðdrátt | 30.12.2026: 8 MB PDF 3,7 s |
| Löng PDF hikar | Hver síða um 0,9 s á aðalþræði | ÓLAGAÐ | 30.12.2026: 12 síður á 27 s |
| Fyrsta opnun hæðar er hæg | `forsmidaAllar` er skrifuð en aldrei kölluð | ÓLAGAÐ, þarf tímasett verk í luna-bridge [C#5249] | 28.12.2026 |
