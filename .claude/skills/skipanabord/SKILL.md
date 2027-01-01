---
name: skipanabord
description: >
  Keyrir eitt eða fleiri verk af Skipanaborðinu (brunaholf.netlify.app/skipanabord.html) í sömu lotu, í réttri röð, með
  viðbótunum sem Agnar hakaði við. Skipunin kemur tilbúin af borðinu: `/skipanabord nlsh · krofur · fyrirtaeki „Nafn“ · með: ryni, uppgjor`.
  Notaðu líka þegar Agnar segir „keyra af skipanaborðinu“, „nokkur verk í einu“ eða „taktu þessi verk saman“.
---
<!-- skipun-alls-stadar -->

# Skipanaborð: nokkur verk í einni lotu

Agnar hakar við verk á Skipanaborðinu og ein lota tekur þau öll (ósk hans 01.01.2027: „hakað við nokkur svipuð atriði til að
keyra í sama session“). Textar verkanna búa á einum stað, `data/claude-skipanir.json`, svo skipunin sjálf er stutt.

## Að lesa skipunina
`/skipanabord <id> · <id> „svar“ · annað „frjáls texti“ · með: <viðbót>, <viðbót>`

- **Verk** aðskilin með `·`. Texti í „ “ á eftir id er svarið sem fer í `{x}`. `annað` er verk sem Agnar skrifaði sjálfur: textinn er verkið.
- **með:** eru viðbætur sem gilda einu sinni um keyrsluna alla. Viðbót sem er ekki talin upp er ekki valin, þótt verkið mæli með henni.

Sæktu textana í `https://brunaholf.netlify.app/data/claude-skipanir.json` (opin, engin innskráning): `bord[].verk[]` (`id`, `texti`) og
`vidbaetur[]` (`id`, `texti`). Lifandi skráin ræður. Náist hún ekki: `data/claude-skipanir.json` í brunaholf-repóinu.
Finnist verk ekki: segðu það í einni línu og taktu hin. Finnist viðbót ekki: segðu það; vanti `plan` er engu breytt fyrr en Agnar segir já.

## Að keyra
1. Settu verkin á skrefalista lotunnar (ekki stóra verkefnalistann), eitt skref á verk, í röðinni sem þau komu. Byrjaði texti verks á `/nafn`: kallaðu á það
   skill með Skill-tólinu og láttu restina af textanum fylgja. Segi textinn „Notaðu <agent>“: það er agentinn sem á verkið.
   `annað` sem nefnir engan: finndu agentinn eða skillið eftir efninu, annars tekur lotan það sjálf.
2. Eitt verk í einu, klárað áður en það næsta byrjar. Verk sem aðeins lesa og snerta ekki sömu gögn mega fara samtímis í undiragenta.
3. Strandi verk: skráðu hvað vantar og haltu áfram með það næsta. Ein stöðvun má ekki stöðva hin.
4. **Spurningar í einum bunka.** Safnaðu þeim saman og spurðu einu sinni, á eftir öllum verkunum. Það gildir líka um agenta sem spyrja annars
   eitt í einu. Spurðu fyrr aðeins ef ekkert verkanna kemst áfram.
5. **Röð viðbóta:** `plan` (eitt plan fyrir öll verkin; lestur má hefjast, breytingar ekki) → verkin → `umferdir` → `ryni` → `birta` → `mynd` →
   `bord` → `uppgjor`. Hafi Agnar valið `bord` gildir það framar reglunni „ekki stofna mál á Þjónustuborðið“ í gera-upp-lotu.
   Bíði spurningar svars er `uppgjor` gert að öðru leyti og sagt að lotan þurfi að standa opin þar til svarið er komið.

## Mörkin standa óbreytt
Mörg verk í einu eru ekki nýtt leyfi. Póstur, SMS, krafa, reikningur, kredit, Payday-sending, eyðing gagna, sameining fyrirtækja,
kennitala, verð og borð annarra starfsmanna: lotan undirbýr og Agnar tekur ákvörðunina. Birting á vef aðeins ef verkið eða `birta` segir það.

## Svarið
Ein lína á verk: hvað kom út (biðji verkið um töflu kemur hún þar undir). Svo það sem bíður Agnars, í einum lista. Ekki endursegja textana af borðinu.

## Ljósin á borðinu
Hvert verk sem er merkt `ljos` í skránni ber lit og tölu úr kerfinu: grænt = ekkert bíður, gult = bíður, appelsínugult = orðið gamalt, rautt = brýnt,
holur hringur = náðist ekki að mæla (aldrei grænt). Mælarnir, mörkin og heimildirnar eru í `netlify/functions/_bordljos.js`, hvergi annars staðar.
- Nýtt ljós: mælir í `LJOS`, heimild í `HEIMILDIR`, `"ljos": true` á verkið. Notaðu fallið sem síða verksins notar, svo borðið og síðan segi sömu tölu.
- Segi ljós annað en síðan: berðu saman við síðuna fyrst og lagaðu mælinn, ekki mörkin.
- Morgun- og kvöldvaktin (07:20 og 21:20) skilur eftir færslu í `app_kv`, lykill `skipanabord_vakt`: litina, hvað versnaði og ábendingarnar.
- Innfellt í Þjónustuborðs-appinu (`?embed=1`) koma tölurnar gegnum `/api/skipanabord` í slokkvitaeki (514-bh-bru.js).

## Þegar borðinu sjálfu er breytt
Nýtt verk eða viðbót fer aðeins í `data/claude-skipanir.json`; síðan, hringurinn og dálkarnir fylgja sjálf. Heiti flokks yfir 11 stöfum
þarf `stutt` fyrir flipann í síma. Útlitið er Agentanetið, valið af Agnari 01.01.2027 (undantekning frá „ljóst og létt“, aðeins hér).
Próf: `node --test test/skipanabord.test.js test/bordljos.test.js`.
