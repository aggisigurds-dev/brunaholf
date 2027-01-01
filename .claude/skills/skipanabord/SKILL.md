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
- **með:** eru viðbætur sem gilda um allt sem keyrt er.

Sæktu textana: `bord[].verk[]` (`id`, `texti`) og `vidbaetur[]` (`id`, `texti`) í `data/claude-skipanir.json`.
Lifandi skráin er `https://brunaholf.netlify.app/data/claude-skipanir.json` (opin, engin innskráning).
Finnist id ekki: segðu það í einni línu og taktu hin verkin.

## Að keyra
1. Settu verkin á verkefnalista lotunnar, eitt skref á verk, í röðinni sem þau komu. Byrjaði texti verks á `/nafn`: kallaðu á það
   skill með Skill-tólinu og láttu restina af textanum fylgja. Segi textinn „Notaðu <agent>“: það er agentinn sem á verkið.
2. Eitt verk í einu, klárað áður en það næsta byrjar. Verk sem aðeins lesa og snerta ekki sömu gögn mega fara samtímis í undiragenta.
3. Strandi verk: skráðu hvað vantar og haltu áfram með það næsta. Ein stöðvun má ekki stöðva hin.
4. **Spurningar í einum bunka.** Safnaðu þeim saman og spurðu einu sinni, í lokin. Spurðu fyrr aðeins ef ekkert verkanna kemst áfram.
5. Viðbæturnar koma síðast, í þessari röð þegar þær eru valdar: rýni, birting, skjámynd, uppgjör. „Plan fyrst“ kemur á undan öllu.

## Mörkin standa óbreytt
Mörg verk í einu eru ekki nýtt leyfi. Póstur, SMS, krafa, reikningur, kredit, Payday-sending, eyðing gagna, sameining fyrirtækja,
kennitala og verð: lotan undirbýr, Agnar ýtir.

## Svarið
Ein lína á verk: hvað kom út. Svo það sem bíður Agnars, í einum lista. Ekki endursegja textana af borðinu.
