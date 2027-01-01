# Level 1: koniec, údržba, dosah budov a živšie mesto

Stav: čaká na schválenie.

Značky: **[T]** rozhodol Tomáš, **[N]** návrh, ktorý ešte môže zmeniť. Čísla označené * sú prvý odhad a doladí ich
simulátor.

Nadväzuje na [misie, domy, hviezdičky a kancelárie](2027-01-01-missions-homes-stars-offices-design.md). Kde sa líšia,
platí tento dokument: mení časť 1 (susedia), časť 2 (príjem a poistka) a časť 6 (obrazovka).

## Zámer

Hra sa dá dohrať po poslednú misiu, ale nič ju neukončí, peniaze len pribúdajú a vylepšenie budovy nemá nevýhodu.
Doterajšia hra sa má stať uzavretým Levelom 1 s cieľom, pri ktorom treba rozmýšľať.

**Ciele**
- Level 1 má jasný koniec. [T]
- Misie sú oveľa viditeľnejšie. [T]
- Kladné a záporné čísla sú jasne farebne odlíšené. [T]
- Vylepšenie budovy zväčší jej dosah, v dobrom aj zlom. [T]
- Budovy stoja údržbu, takže hráč peniaze aj stráca. [T]
- Kolonisti vyzerajú realistickejšie, ulice majú detaily a pri budovách je premávka. [T]

**Mimo rozsahu:** Level 2, nové druhy budov, kupola väčšia ako 9×9, zvuky, rebríček hráčov, fotorealistickí ľudia.

**Čo sa nesmie stať:** hráč uviazne bez možnosti pokračovať, nevie, prečo prerába alebo prečo domu klesla morálka, alebo
sa hra na mobile začne sekať.

## 1. Dosah budov

Každá budova, ktorá pôsobí na okolie, má dosah podľa svojej úrovne.

```
4 políčka     8 políčok     12 políčok      24 políčok
                                ·            · · · · ·
    ·           · · ·         · · ·          · · · · ·
  · X ·         · X ·       · · X · ·        · · X · ·
    ·           · · ·         · · ·          · · · · ·
                                ·            · · · · ·
```

| Budova | Úroveň 1 | Úroveň 2 | Úroveň 3 |
|---|---|---|---|
| Baňa (škodí) | 8 | 12 | 24 |
| Obchod, reštaurácia, park, škola, kancelárie (pomáhajú) | 4 | 8 | 12 |

- **Rozhoduje dosah budovy, ktorá pôsobí.** Dom má obchod, ak stojí v dosahu obchodu. Obchod dostane hviezdičku za park,
  ak stojí v dosahu parku.
- **Domy pridávajú hviezdičky**, ak stoja v dosahu hodnotenej budovy, teda ak sú jej zákazníkmi. Úroveň domu dosah nemení.
- Na úrovni 1 platia pre služby stále len štyri smery. Šikmo a ďalej slúžia až po vylepšení.
- V dosahu bane klesá morálka domov, hviezdičky aj výkon solárnych elektrární. Veľkosť postihu sa nemení, zasiahne
  len viac budov.
- **Nemení sa:** spolupráca baní medzi sebou a zákaz stavať baňu vedľa City Hall platia pre 8 políčok na každej úrovni.
  Inak by vylepšenie vedľajšej bane prinášalo výhodu alebo by spätne zakázalo stojacu budovu. [N]
- City Hall, domy, elektrárne a čerpadlá dosah nemajú.

**Zobrazenie:** po kliknutí na budovu sa jej dosah vyfarbí na zemi, pomoc zelenou a škoda červenou. Pri vylepšení sa
odlíšia políčka, ktoré pribudnú, a karta vypíše, komu sa zmení morálka a hviezdičky. Dosah vidno aj pred postavením.

## 2. Údržba

Platí sa každý deň za každú budovu okrem City Hall. Úroveň 2 stojí dvojnásobok, úroveň 3 trojnásobok.

| Budova | Zárobok za deň | Údržba za deň* |
|---|---|---|
| Dom | – | 1 |
| Solárna elektráreň, vodné čerpadlo | – | 2 |
| Park | – | 1 |
| Škola | – | 5 |
| Obchod | 6* | 3 |
| Reštaurácia | 10* | 6 |
| Baňa na regolit | 12* | 4 |
| Malá kancelária | 30* | 12 |
| Kancelárska veža | 70* | 28 |
| Centrála firmy | 150* | 60 |

- Údržbu nemenia hviezdičky ani nedostatok elektriny a vody. Tie znižujú len zárobok.
- **Zásada pre vyváženie:** podnik s 1 hviezdičkou prerába alebo nezarába nič, s 3 hviezdičkami je ziskový.
- Čistý príjem = zárobok − údržba. Môže byť záporný.

**Keď peniaze dôjdu**
- Peniaze neklesnú pod nulu a dlh nevzniká.
- V deň, keď na údržbu nebolo dosť, rastie tá istá zrážka z morálky ako pri nedostatku elektriny a vody: −2 za deň,
  najviac −30, a potom +2 za deň späť. Ak nastane oboje naraz, zrážka sa neráta dvakrát. [N]
- Taký deň sa neráta medzi dni bez nedostatku, ktoré treba na rozšírenie kupoly.
- Zárobok sa preto nezníži, inak by sa mesto nemalo ako zotaviť.
- **Núdzová zásielka** príde raz za hru, keď je čistý príjem nulový alebo záporný a peňazí je menej ako 250*.
- Potom vždy ostáva zbúranie stratovej budovy za polovicu vynaložených peňazí.

**Zobrazenie**
- Hore je čistý denný výsledok a pod ním zárobok a údržba.
- Karta budovy ukazuje zárobok, údržbu a výsledok, aj pred postavením a pred vylepšením.
- Keď mesto prerába, hra upozorní, na koľko dní peniaze vystačia. Keď nestačili na údržbu, napíše to.

## 3. Koniec Levelu 1

**17. misia, záverečná skúška:** „Dokáž, že sa kolónia uživí sama.“ Kolónia musí **10 dní po sebe** spĺňať naraz:

- aspoň 90 kolonistov*
- morálku aspoň 70*
- čistý príjem aspoň 150 za deň*
- žiadny nedostatok elektriny a vody

Vyhodnocuje sa na konci každého dňa. Nesplnený deň počítadlo vynuluje a hra napíše, čo chýbalo. Skúška sa dá opakovať
bez obmedzenia, prehrať sa nedá. [N]

**Obrazovka po splnení:** „Level 1 splnený“, počet dní, počet kolonistov, morálka, čistý príjem a 1 až 3 hviezdy.
- 3 hviezdy dostane hráč rýchlejší ako vyvážený hráč v simulátore, 2 hviezdy hráč do 1,5-násobku jeho času, 1 hviezdu
  každý ostatný. [N] Hranice sú na obrazovke napísané.
- Tlačidlá: **Hrať ďalej** a **Nová hra**. Nová hra sa opýta na potvrdenie, lebo nahradí uloženú kolóniu.
- Hra sa na obrazovke pozastaví. Ukáže sa raz, výsledok potom ostane v menu a pri názve hry.
- Hráč vidí aj to, že Level 2 sa pripravuje. [N]

Označenie „Level 1“ je od začiatku vidieť pri názve hry.

## 4. Obrazovka

```
 Moon Colony · Level 1                                         Menu
 ┌ Peniaze ┬ Denný výsledok ┬ Kolonisti ┬ Elektrina ┬ Voda ┬ Morálka ┐
 │  1 240  │      +24       │  18 / 24  │    +6     │  −2  │   68    │
 │         │ +60      −36   │           │           │      │         │
 └─────────┴────────────────┴───────────┴───────────┴──────┴─────────┘
           ┌───────────────── MISIA 9 Z 17 ─────────────────┐
           │  Maj 20 spokojných kolonistov       Odmena 250 │
           │  Kolonisti ███████████████░░ 18/20   Morálka ✓ │
           └────────────────────────────────────────────────┘
```

- **Misia** je v strede pod hornou lištou, v zvýraznenej farbe a s najväčším písmom na obrazovke po názve hry. Má
  ukazovateľ postupu.
- Po splnení panel na 3 sekundy oslávi úspech a ukáže odmenu, potom vystrieda text ďalšia misia. Viac misií naraz sa
  spojí do jednej oslavy.
- Na mobile je panel nižší, ale viditeľný vždy, aj pri otvorenej karte budovy. Karta budovy sa posunie pod neho.
- **Čísla:** zisk je sýto zelený s „+“, strata sýto červená s „−“, nula je neutrálna. Platí to v hornej lište, na
  kartách, pri cenách aj v zmenách okolia. Stavy ako peniaze alebo počet kolonistov ostávajú biele. [N]
- Znamienko je vždy napísané, aby sa význam dal spoznať aj bez farby. Kontrast farieb s pozadím je aspoň 4,5 : 1.
- Všetky nové texty budú po slovensky aj po anglicky. Čítačka obrazovky oznámi splnenú misiu len raz.

## 5. Kolonisti, ulice a premávka

Táto časť nemení pravidlá a beží len v prehliadači.

**Kolonisti**
- Realistickejšie proporcie, tvár a oblečenie. Líšia sa pleťou, vlasmi, výškou a oblečením: bežným, pracovným
  a kancelárskym. Ostávajú v štýle budov.
- Pri chôdzi striedajú nohy a ruky s miernym mesačným odrazom. Nekĺžu sa.
- Chodia medzi domami, službami a prácou, pri vchode sa zdržia a idú ďalej. Kým nestojí žiadny dom, chodia pri City Hall.

**Ulice**
- Pri postavených budovách pribudnú chodníky, priechody, lampy, kanály, lavičky, koše a kvetináče. Pri prázdnych
  políčkach ostane ulica jednoduchá.
- Vzhľad ovplyvní susedná budova: pri bani prach a debny, pri kanceláriách upravená zeleň.
- Po zbúraní budovy jej detaily zmiznú. Nič nesmie prekážať pri klikaní na políčka.

**Premávka**
- Malé elektrické autá, dodávky k obchodom a reštauráciám a nákladné vozidlá s regolitom, ak stojí baňa.
- Jazdia len po uliciach, pri ktorých stojí budova, a vpravo. Na križovatkách dávajú prednosť ľuďom a neprechádzajú cez seba.
- Ak zbúraním budovy zanikne ulica, po ktorej ide vozidlo, vozidlo nenápadne zmizne.
- Ich počet rastie s mestom.

**Plynulosť**
- Pri pauze ľudia aj vozidlá stoja. Pri 2× a 4× sa zrýchlia len mierne. [N]
- Kto má v systéme obmedzené animácie, uvidí menej pohybu. Na mobile je ľudí a vozidiel menej.
- Kolónia 9×9 plná budov nesmie mať po zmene viac ako o štvrtinu dlhší čas snímky než dnes, merané na tomto počítači.

## 6. Technika

- Pravidlá ostávajú na serveri, čísla v `balance.json`: dosah podľa úrovne, údržba budov, podmienky skúšky a hranice hviezd.
- Ukladajú sa len tri nové údaje: počet dní skúšky, deň dokončenia levelu a či už hráč videl záverečnú obrazovku.
  Pribudne migrácia `V4`.
- Simulátor dostane rovnaké pravidlá a testovacie záznamy hier sa vytvoria nanovo.
- Pri dosahu a údržbe sa opravia aj štyri odložené veci, lebo sa týkajú toho istého kódu: pomalý výpočet pri 9×9,
  neoznámená núdzová zásielka, nezobrazený pokles morálky pri vylepšení domu a dvojité rozšírenie pri dvojkliku.

**Staré uložené hry** ostanú hrateľné. Údržba a väčší dosah začnú platiť hneď, takže sa im môže zmeniť príjem aj
morálka. Hráčovi, ktorý už splnil 16 misií, sa otvorí záverečná skúška. Ráta sa mu celkový počet dní kolónie.

## 7. Ako overíme, že to funguje

- **Testy pravidiel:** tvar každého dosahu, kto na koho pôsobí, údržba pri nedostatku, nula peňazí, zrážka bez
  dvojitého rátania, zásielka len raz, prerušenie a splnenie skúšky, načítanie starej hry.
- **Simulátor:** vyvážený hráč dokončí level za 120 až 200 dní, teda 10 až 17 minút pri rýchlosti 1×. Level dokončí
  každý štýl hráča a žiadna hra neuviazne. [N]
- **Testy obrazovky:** panel misie pri otvorenej karte na mobile, farby a znamienka, záverečná obrazovka len raz.
- **V prehliadači:** začiatok hry, strata peňazí a zotavenie, koniec levelu, plná kolónia 9×9, šírka 375 px, oba jazyky
  a meranie času snímky.

## Zvažované prístupy ku koncu levelu

1. **Záverečná skúška – vybrané. [T]** Preverí celé mesto a využije dosah aj údržbu.
2. **Veľká stavba.** Efektná, ale stačí na ňu našetriť.
3. **Časový limit.** Napínavý, ale dá sa prehrať. Rýchlosť namiesto toho odmeňujú hviezdy.

## Poradie prác

1. Pravidlá: dosah, údržba, skúška, simulátor a vyváženie
2. Obrazovka: misie, čísla, dosah na zemi, koniec levelu
3. Vzhľad: kolonisti, ulice, premávka

Po každej časti sa dá hra vyskúšať.

## Na rozhodnutí toho, kto to bude programovať

Presný vzhľad ľudí, vozidiel a detailov ulíc v štýle hry, odtiene farieb, texty, názvy v kóde a rozdelenie súborov.
