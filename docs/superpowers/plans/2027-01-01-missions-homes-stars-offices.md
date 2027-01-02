# Misie, domy, hviezdičky a kancelárie – plán prác

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Peniaze zo Zeme prichádzajú za misie, domy a obchody reagujú na susedov, pribudnú kancelárie, škola a kupola 9×9.

**Architecture:** Všetky pravidlá ostávajú v `backend/.../rules` a čísla v `balance.json`. Morálka domov a hviezdičky sa vždy počítajú z rozmiestnenia, ukladá sa len poradie misie a použitá poistka. Prehliadač iba zobrazuje výsledky servera.

**Tech Stack:** Java 21, Spring Boot, Flyway, Postgres, Angular 21, Three.js, Vitest, Python 3 (simulátor).

**Spec:** [docs/superpowers/specs/2027-01-01-missions-homes-stars-offices-design.md](../specs/2027-01-01-missions-homes-stars-offices-design.md)

## Global Constraints

- Hodnoty zo špecifikácie sa preberajú presne. Meniť ich smie iba Task 4 (vyváženie) a každá zmena sa zapíše aj do špecifikácie.
- Požiadavky domov, účinok školy a kladné body hviezdičiek: 4 políčka. Priemysel, prach a zákazy stavby: 8 políčok.
- Každý nový text má slovenskú aj anglickú verziu v `texts.ts`.
- Žiadne nové závislosti.
- Kód a komentáre sú po anglicky, v štýle okolitého kódu. Frontend musí prejsť cez `npx prettier --check src`.
- Pracuje sa vo vetve `missions-homes-stars-offices`. Zmena v `frontend/angular.json` patrí používateľovi a necommituje sa.
- Príkazy pre backend bežia v `backend`, pre frontend vo `frontend`, simulátor v koreni projektu.

## Review Focus

1. Stará uložená hra s hotovým mestom: dostane všetky zaslúžené odmeny naraz a nič nespadne (Task 2).
2. Dve otvorené karty alebo opakovaná požiadavka na ten istý deň: odmena príde iba raz (Task 2).
3. Vylepšenie, ktoré spôsobí nedostatok elektriny: morálka domov klesne, úrovne ostanú a hra sa dá zachrániť (Task 1).
4. Dom zbúraný alebo uspokojený, kým nad ním svieti bublina: bublina hneď zmizne (Task 7).
5. Ponuka budov na 5×5: kancelárie a škola sa neukážu skôr, ako sa dajú postaviť (Task 6).

## Súbory

| Súbor | Úloha |
|---|---|
| `rules/Town.java` (nový) | Morálka domov, hviezdičky, zárobok budov |
| `rules/Missions.java` (nový) | Ktorá misia platí, postup, vyplatenie |
| `rules/Balance.java`, `balance.json` | Nové čísla |
| `rules/ColonyRules.java`, `ColonyStats.java`, `Effect.java`, `Previews.java` | Napojenie na akcie a náhľady |
| `db/migration/V3__missions.sql` (nový) | Poradie misie a poistka |
| `balance/simulate.py`, `record_trace.py` | Rovnaké pravidlá v simulátore |
| `scene/office-models.ts` (nový) | Modely kancelárií a školy |
| `ui/mission-card.ts`, `ui/home-bubble.ts`, `game/bubbles.ts` (nové) | Misie a bubliny |
| existujúce karty v `ui/`, `game/model.ts`, `verdict.ts`, `texts.ts`, `game-store.ts` | Zobrazenie nových údajov |

Java súbory sú v `backend/src/main/java/com/mooncolony/`, frontend v `frontend/src/app/`.

---

### Task 1: Domy a hviezdičky v pravidlách

**Files:**
- Create: `rules/Town.java`, `backend/src/test/java/com/mooncolony/rules/TownTest.java`
- Modify: `rules/Balance.java`, `rules/ColonyRules.java`, `rules/ColonyStats.java`, `rules/Effect.java`, `rules/Previews.java`, `colony/ColonyController.java`, `balance.json`
- Test: `ColonyRulesTest.java`, `ColonyApiTest.java`, `SimulatorTraceTest.java`

**Interfaces – Produces:**

```java
// Town.java; new Town(Balance balance, Colony colony, boolean shortage)
record HomeMood(double morale, List<String> wants, List<String> missing,
                double services, double school, double industry, double shortage) {}
record Stars(int count, int homes, int companions, int industry, double earningFactor) {}
HomeMood mood(PlacedBuilding home);      // null when it is not a home
Stars stars(PlacedBuilding building);    // null when the building has no stars
double morale();                         // average of homes; 60 without homes
double income();                         // rounded down as today, before the shortage factor

// Effect: income, housing, electricity, water, morale, industryTogether, dustOnSolar
// Previews
record NeighbourChange(String type, int row, int col, Double moraleFrom, Double moraleTo,
                       Integer starsFrom, Integer starsTo) {}
record PlotPreview(int row, int col, Code refusal, String tooCloseTo, Effect effect,
                   HomeMood home, Stars stars, List<NeighbourChange> neighbours) {}
record UpgradePreview(double cost, List<Condition> conditions, Effect effect, List<NeighbourChange> neighbours) {}
enum ConditionKind { CITY_HALL_LEVEL, COLONISTS, MORALE, GRID, HAS_BUILDING, HOME_MORALE, STARS }
// ColonyStats: moraleParts and needs are replaced by
record Homes(int total, int satisfied, Map<String, Integer> missing) {}   // missing: building id -> homes without it
// ColonyController.BuildingView gains: HomeMood home, Stars stars (both nullable)
```

`neighbours` obsahuje len budovy, ktorým sa morálka alebo hviezdičky naozaj zmenia.

`balance.json`: zrušiť `needs`, `expectations`, polia budov `morale` a `serves` a pravidlá `home_beside_*`. Pridať:

```json
"homes": {
  "base": 50, "wants": ["shop", "park", "restaurant"], "service_morale": 15,
  "park_morale": [9, 12, 15, 18, 21], "missing_morale": -10,
  "industry_morale": -15, "school_morale": [5, 10, 15]
},
"stars": {
  "start": 2, "max": 5, "max_from_homes": 2, "per_industry": -1,
  "earning_factor": [0.5, 0.75, 1, 1.25, 1.5],
  "rules": {
    "shop": {"homes": true, "companions": [["restaurant", "park"]]},
    "restaurant": {"homes": true, "companions": [["park", "category:offices"]]},
    "park": {"homes": true, "companions": [["shop", "restaurant"]]}
  }
}
```

Dom úrovne N chce prvých N položiek z `wants`. Každá skupina v `companions` dáva najviac +1. Denný `income` je 10 pre `shop` a 15 pre `restaurant`. V `upgrade_conditions`: `housing` má `home_morale` 60 a 80, nová časť `stars` má `stars` 3 a 4 a platí pre každú budovu s pravidlom hviezdičiek. `services` s 20 a 80 kolonistami ostáva pre školu, `leisure` sa zruší.

- [ ] **Step 1:** Vytvoriť vetvu: `git switch -c missions-homes-stars-offices`. Commitnúť špecifikáciu a plán: `git add docs && git commit -m "Describe missions, homes, stars and offices"`.
- [ ] **Step 2: Napísať padajúce testy v `TownTest`** (kolónie sa skladajú pomocníkom `town(grid, at(type, row, col, level)...)`, bez nedostatku):

```java
@Test void homeCountsOnlyFourSides()
  // home (1,1): shop (1,2) -> morale 65, missing []; shop (2,2) -> morale 40, missing ["shop"]
@Test void homeWantsMoreWithEachLevel()
  // wants: L1 [shop], L2 [shop, park], L3 [shop, park, restaurant]
@Test void bestParkCountsOnceByItsStars()
  // L2 home with a shop and a 3-star park -> 50 + 15 + 15 = 80; a second, worse park changes nothing
@Test void industrySpoilsAHomeOnceAlsoDiagonally()
  // L1 home with shop, mines at two corners -> industry -15, morale 50
@Test void schoolHelpsButIsNeverMissing()
  // school levels 1, 2, 3 beside an L1 home with shop -> 70, 75, 80; missing []
@Test void moraleIsTheAverageOfHomesAndSixtyWithoutThem()
  // homes 65 and 40 -> 52.5; no homes -> 60, also during a shortage
@Test void starsStayBetweenOneAndFive()
  // lone shop 2; shop + 3 homes + park -> 5; shop with 3 mines around -> 1
@Test void homesAndCompanionsCountOnFourSidesMinesOnEight()
  // shop with a diagonal home and diagonal park -> 2; with a diagonal mine -> 1
@Test void starsSetEarnings()
  // shop income at 1..5 stars: 5, 7.5, 10, 12.5, 15; an L2 shop at 3 stars: 20; total is rounded down
```

- [ ] **Step 3:** Upraviť `ColonyRulesTest` a pridať:

```java
@Test void homeUpgradesAtMorale60And80()     // 59 refused with UPGRADE_CONDITIONS, 60 allowed; the same at 79 and 80
@Test void starsAllowUpgrades()              // shop: 2 stars refused, 3 allowed to L2; 3 refused and 4 allowed to L3
@Test void levelsStayWhenNeighboursLeave()   // demolish the shop beside an L2 home -> the home is still L2
@Test void shortageAfterAnUpgradeLowersHomesButCanBeRepaired()
  // upgrade into negative electricity, 3 days -> home shortage -6, level unchanged; add a solar plant -> back to 0 in 3 days
@Test void previewNamesNeighboursThatChange()
  // shop beside an L1 home: neighbours has the home 40 -> 65, stars.count 3
@Test void minesSolarAndBansStillCountDiagonals()
```

  Testy starých potrieb, očakávaní a `BESIDE` zmazať. `SimulatorTraceTest` dočasne označiť `@Disabled("Recorded again in Task 4")`.
- [ ] **Step 4:** Spustiť `mvn test -Dtest=TownTest,ColonyRulesTest`. Očakáva sa chyba kompilácie, lebo `Town` neexistuje.
- [ ] **Step 5:** Implementovať. Z `ColonyRules` presunúť výpočet okolia do `Town`. Nedostatok sa určí z elektriny a vody ešte pred vytvorením `Town`. Dnešný `shortagePenalty` sa pripočíta každému domu. Morálka domu sa oreže na 0–100.
- [ ] **Step 6:** Upraviť `ColonyApiTest` na nový JSON (`$.buildings[*].home.morale`, `$.buildings[*].stars.count`, `$.stats.homes.total`). V `expandsTheDome` postaviť dom s obchodom vedľa, aby mala kolónia morálku 65.
- [ ] **Step 7:** Spustiť `mvn verify`. Očakáva sa BUILD SUCCESS, preskočený iba `SimulatorTraceTest`.
- [ ] **Step 8:** Commit `Let homes and shops depend on their neighbours`.

### Task 2: Misie, peniaze a poistka

**Files:**
- Create: `rules/Missions.java`, `db/migration/V3__missions.sql`, `backend/src/test/java/com/mooncolony/rules/MissionsTest.java`
- Modify: `rules/Balance.java`, `rules/Colony.java`, `rules/ColonyRules.java`, `rules/ColonyStats.java`, `colony/ColonyRepository.java`, `colony/ColonyController.java`, `balance.json`
- Test: `ColonyApiTest.java`, `ColonyRulesTest.java`

**Interfaces**
- Consumes: `Town.mood`, `Town.stars`, `Town.morale` z Task 1.
- Produces:

```java
// Colony gains, before buildings: int mission (0-based, missions.size() = all done), boolean emergencyUsed
// Balance
record Mission(String id, double reward, Map<String, Integer> has, Integer colonists, Double morale,
               Integer cityHall, Integer grid, Integer homeLevel, Integer stars, String starsCategory) {}
record Emergency(double moneyBelow, double amount) {}
// Missions
record Progress(String kind, double have, double need) {}   // kind: HAS, COLONISTS, MORALE, CITY_HALL, GRID, HOME, STARS
record MissionStatus(int number, int of, String id, double reward, List<Progress> progress) {}
Colony settle(Colony colony);          // pays every mission already met, one after another
MissionStatus status(Colony colony);   // null when all are done
// ColonyView gains: MissionStatus mission (nullable), int missionsDone, boolean emergencyUsed
// GameView gains: List<MissionReward> missions; record MissionReward(String id, double reward)
// ColonyStats: earthIncome and miningIncome are replaced by one stored field, double income
```

Misie v `balance.json` v tomto poradí. `homeLevel` znamená dom aspoň tejto úrovne, ktorému nič nechýba:

| id | podmienka | reward |
|---|---|---|
| `two_homes` | has housing_module 2 | 200 |
| `power_and_water` | has solar_plant 1, water_pump 1 | 250 |
| `happy_home` | homeLevel 1 | 300 |
| `first_mine` | has regolith_mine 1 | 300 |
| `ten_colonists` | colonists 10 | 300 |
| `city_hall_2` | cityHall 2 | 500 |
| `happy_home_2` | homeLevel 2 | 500 |
| `four_stars` | stars 4 | 600 |
| `growing_town` | colonists 20, morale 65 | 1000 |
| `dome_7` | grid 7 | 1500 |
| `first_office` | has small_office 1 | 600 |
| `office_stars` | stars 4, starsCategory offices | 800 |
| `fifty_colonists` | colonists 50, morale 70 | 2000 |
| `dome_9` | grid 9 | 3000 |
| `city_hall_3` | cityHall 3 | 2000 |
| `happy_home_3` | homeLevel 3 | 3000 |

Ďalej `start.money` 800, `emergency` `{"money_below": 250, "amount": 300}`, `earth_support` zrušiť a `shortage.mining_income_factor` premenovať na `income_factor`.

- [ ] **Step 1: Napísať padajúce testy v `MissionsTest`:**

```java
@Test void startsWithTheFirstMissionAnd800()        // number 1, of 16, id "two_homes", money 800
@Test void paysAtOnceAndOpensTheNext()              // second home -> money 800 - 200 + 200, id "power_and_water"
@Test void paysEveryMissionAlreadyMet()             // town meeting missions 1-4, mission = 0 -> settle adds 1050, number 5
@Test void aPaidMissionStaysPaid()                  // demolish a home after mission 1 -> still number 2
@Test void upgradedHomesCountForHappyHome()         // a satisfied L2 home meets homeLevel 1; an unsatisfied L2 home does not
@Test void officeStarsNeedAnOffice()                // a 4-star shop does not meet office_stars
@Test void afterTheLastMissionNothingMoreIsPaid()   // mission = 16 -> status null, settle returns an equal colony
@Test void earthSendsNothingByTheDay()              // new colony, 5 days -> money 800
@Test void emergencyComesOnce()
  // income 0 and money 249 -> next day 549, emergencyUsed; back at 249 with income 0 -> next day 249
@Test void noEmergencyWithIncomeOrEnoughMoney()     // money 250, or 0 money with one shop -> emergencyUsed stays false
```

- [ ] **Step 2:** Spustiť `mvn test -Dtest=MissionsTest`. Očakáva sa chyba kompilácie.
- [ ] **Step 3:** Implementovať. `settle` sa volá na konci `build`, `upgrade`, `demolish`, `expand` a `advanceDay`. Poistka sa v `advanceDay` posudzuje až po príjme a po `settle`.
- [ ] **Step 4:** Migrácia:

```sql
-- Games saved before missions existed start with the first one and are paid for what already stands.
ALTER TABLE colony
    ADD COLUMN mission integer NOT NULL DEFAULT 0 CHECK (mission >= 0),
    ADD COLUMN emergency_used boolean NOT NULL DEFAULT false;
```

  Oba stĺpce doplniť do `load`, `insert` a `update` v `ColonyRepository`.
- [ ] **Step 5:** Pridať testy do `ColonyApiTest`:

```java
@Test void savesMissionsAndPaysOnlyOnce()
  // two homes -> missionsDone 1, money 800; repeat the same fromDay twice -> missionsDone 1, money changes by one day only
@Test void anOldSavedTownIsPaidOnTheNextDay()
  // build homes, utilities, shop and mine, then set("mission = 0, money = 0") -> after one day missionsDone 4 and money >= 1050
```

  Peniaze v ostatných testoch prepočítať zo začiatočných 800.
- [ ] **Step 6:** Spustiť `mvn verify`. Očakáva sa BUILD SUCCESS.
- [ ] **Step 7:** Commit `Pay for missions instead of every day`.

### Task 3: Kancelárie, škola a kupola 9×9 v pravidlách

**Files:**
- Modify: `rules/ReleaseLimits.java`, `rules/ColonyRules.java`, `rules/Balance.java`, `application.yaml`, `balance.json`
- Test: `ColonyRulesTest.java`, `ColonyApiTest.java`

**Interfaces – Produces:**

```java
record ReleaseLimits(int maxGrid, int maxBuildingUnlock, Set<String> extraBuildings) {
    boolean offers(BuildingType type);   // unlock <= maxBuildingUnlock or listed in extraBuildings
}
```

`application.yaml`: `max-grid: 9`, `max-building-unlock: 5`, `extra-buildings: [school, small_office, office_tower, company_hq]`.

Nové budovy, kategória `offices`, `unlock` 7, voda 0, bývanie 0:

| id | name_en / name_sk | cost | income | electricity | upgrade_costs | requires_building |
|---|---|---|---|---|---|---|
| `small_office` | Small office / Malá kancelária | 600 | 40 | −6 | 900, 1200 | – |
| `office_tower` | Office tower / Kancelárska veža | 1400 | 100 | −14 | 2100, 2800 | small_office |
| `company_hq` | Company headquarters / Centrála firmy | 3000 | 220 | −28 | 4500, 6000 | office_tower |

Každá má v `stars.rules` `{"homes": false, "companions": [["restaurant"], ["park"], ["shop"]]}`.

- [ ] **Step 1: Napísať padajúce testy:**

```java
@Test void offersOfficesAndSchoolButNoOtherLaterBuilding()
  // 12 buildings: the eight of today, school and three offices; hospital is refused with BUILDING_LOCKED on a 7x7 colony
@Test void officesAndSchoolWaitForTheSevenDome()   // small_office and school on 5x5 -> BUILDING_LOCKED, on 7x7 built
@Test void officesComeInOrder()                    // office_tower without small_office -> REQUIRES_BUILDING
@Test void officeEarnsByItsCompanions()            // alone 30; with a restaurant, park and shop beside it 60 and 5 stars
@Test void domeGrowsToNineAndStops()
  // 7x7 with 60 colonists, morale 70, 10000 money, 5 calm days -> grid 9, then stats.expansion is null
@Test void levelThreeIsReachable()
  // 9x9, 70 colonists, morale 70: City Hall to L3; then a solar plant to L3 is refused without a school and allowed with one
```

- [ ] **Step 2:** Spustiť `mvn test -Dtest=ColonyRulesTest`. Očakáva sa chyba kompilácie v `ReleaseLimits`.
- [ ] **Step 3:** Implementovať. Všetky kontroly `maxBuildingUnlock` nahradiť volaním `offers`. `ReleaseLimits.NONE` dostane prázdnu množinu.
- [ ] **Step 4:** V `ColonyApiTest` zmeniť počet budov na 12 a po rozšírení na 7×7 očakávať `$.stats.expansion.to` rovné 9. Spustiť `mvn verify`. Očakáva sa BUILD SUCCESS.
- [ ] **Step 5:** Commit `Add offices, the school and the 9 x 9 dome`.

### Task 4: Simulátor a vyváženie

**Files:**
- Modify: `balance/simulate.py`, `balance/record_trace.py`, `backend/src/test/resources/simulator-trace.csv`, podľa výsledkov `balance.json` a špecifikácia
- Test: `SimulatorTraceTest.java`

**Interfaces**
- Consumes: pravidlá a `balance.json` z Task 1 až 3.
- Produces: `Game` s poľami `mission`, `emergency_used` a metódami `mood(p)`, `stars(p)`, `settle()`. CSV má navyše stĺpce `mission` a `emergency_used`.

- [ ] **Step 1:** V `SimulatorTraceTest` odstrániť `@Disabled`, použiť `new ReleaseLimits(9, 5, Set.of("school", "small_office", "office_tower", "company_hq"))` a porovnávať aj oba nové stĺpce. Spustiť `mvn test -Dtest=SimulatorTraceTest`. Očakáva sa FAIL, lebo záznam je starý.
- [ ] **Step 2:** Prepísať `Game` podľa nových pravidiel. Súbory otvárať s `encoding="utf-8"`, lebo na Windows dnes skript padá na `UnicodeDecodeError`. Ponuku obmedziť na rovnaké budovy a kupolu ako `application.yaml`.
- [ ] **Step 3:** Prepísať rozhodovanie hráčov: najprv oprava nedostatku, potom aktuálna misia, potom bývanie, zárobok a podmienky rozšírenia. `place` vyberá políčko podľa súčtu zmien morálky domov a hviezdičiek. Štýly:

| Štýl | Správanie |
|---|---|
| `Balanced` | akcia každý deň, najlepšie políčko |
| `Upgrades first` | pred novou budovou vylepšuje |
| `Few mines` | najviac jedna baňa, akcia každé 2 dni |
| `Careless` | akcia každé 3 dni, náhodné políčko spomedzi lepšej polovice |
| `Slow beginner` | akcia každých 10 dní, rovnaký výber ako `Careless` |

  Výstup pre každý štýl: deň splnenia každej misie, deň oboch rozšírení, počet použitých poistiek a počet uviaznutých hier.
- [ ] **Step 4:** Spustiť `python balance/simulate.py backend/src/main/resources/balance.json` a ladiť, kým platí:
  - každý štýl rozšíri kupolu na 7×7 vo všetkých 100 hrách a žiadna neuviazne,
  - `Balanced` je na 7×7 medzi 60. a 150. dňom,
  - `Balanced` splní všetkých 16 misií.

  Meniť najprv odmeny, potom zárobky a až nakoniec ceny. Zmenené hodnoty upraviť v testoch aj v špecifikácii.
- [ ] **Step 5:** `record_trace.py` zaznamená scenáre `balanced` (až po poslednú misiu), `compact`, `careless` (260 dní) a `crisis` (nedostatok, oprava a poistka). Spustiť `python balance/record_trace.py`.
- [ ] **Step 6:** Spustiť `mvn verify`. Očakáva sa BUILD SUCCESS bez preskočených testov.
- [ ] **Step 7:** Commit `Balance the game around missions`.

### Task 5: Modely a scéna pre 9×9

**Files:**
- Create: `scene/office-models.ts`
- Modify: `scene/building-models.ts`, `scene/moon.ts`, `scene/moon-scene.ts`
- Test: `game/game-store.spec.ts`

**Interfaces – Produces:** `smallOffice`, `officeTower`, `companyHq`, `school`, každá `(level: number) => BuildingModel`, zapísané v `MODELS`. `export const CLEAR_GROUND = 16` v `moon.ts`: bližšie k stredu nestoja skaly ani rover.

- [ ] **Step 1:** Do zoznamu v teste `draws %s taller at every level, within its plot` pridať `school`, `small_office`, `office_tower`, `company_hq`. Pridať testy:

```ts
it('draws offices as the tallest buildings, each taller than the last')
  // height at L1: small_office < office_tower < company_hq; small_office > housing_module
it('keeps level 3 towers under the dome, also on the outermost side plots')
  // for grid 7 and 9 at row 0, col reach: height < domeRadius(grid) * FLATTEN * sqrt(1 - (reach * PLOT_SIZE / domeRadius(grid)) ** 2)
it('leaves room around the largest dome')
  // CLEAR_GROUND > domeRadius(9) + 0.35
```

  `FLATTEN` v `dome.ts` exportovať. V rohoch je kupola nižšia, preto sa výška každého modelu navyše skontroluje v rohovom políčku, kde strop určí výšku centrály na úrovni 3.
- [ ] **Step 2:** Spustiť `npx ng test --watch=false`. Očakáva sa FAIL s `No model for building "school"`.
- [ ] **Step 3:** Postaviť modely z existujúcich pomocníkov v `fittings.ts` a `kit.ts`: sklenené veže so svietiacimi oknami, škola s ihriskom a hodinami. Ak sa veža v rohu nezmestí pod sklo, zníži sa model, nie kupola.
- [ ] **Step 4:** V `moon.ts` začať skaly na `CLEAR_GROUND` a rover posunúť na rovnaký smer so vzdialenosťou 19. Rovnú zem v `ground()` začať vlniť až od 15. V `moon-scene.ts` overiť, že tieňová kamera (`reach` 17) pokrýva polomer 13,6.
- [ ] **Step 5:** Spustiť `npx ng test --watch=false && npx ng build && npx prettier --check src`. Očakáva sa úspech.
- [ ] **Step 6:** Commit `Draw offices, the school and a larger dome`.

### Task 6: Karty budov, potreby a misie na obrazovke

**Files:**
- Create: `ui/mission-card.ts`, `ui/stars.ts`
- Modify: `game/model.ts`, `game/verdict.ts`, `game/game-store.ts`, `game/texts.ts`, `ui/building-card.ts`, `ui/build-menu.ts`, `ui/needs-card.ts`, `ui/expansion-card.ts`, `ui/hud.ts`, `ui/icon.ts`, `app.ts`
- Test: `game/game-store.spec.ts`, `game/texts.spec.ts`

**Interfaces**
- Consumes: JSON z Task 1 až 3. `model.ts` zrkadlí tamojšie záznamy pod rovnakými názvami. `BuildingType` dostane `unlock`, `Category` dostane `offices`.
- Produces:

```ts
// game-store.ts
readonly news = signal<{ kind: 'mission' | 'emergency'; missions: number; money: number } | null>(null); // for 5 s
readonly buildable = computed<BuildingType[]>(...); // without City Hall, unlock <= colony.grid
// verdict.ts
verdict(preview: PlotPreview): Verdict
// ui/stars.ts: <mc-stars [count]="3" />, read aloud as "3 of 5 stars"
```

Pravidlá pre `verdict`:
- `worse`: prach na paneloch, priemysel pri vlastnom dome alebo hviezdičkách, alebo sa niektorý sused zhorší.
- `better`: inak, ak si bane pomáhajú, niektorý sused sa zlepší, dom má aspoň jednu splnenú požiadavku alebo budova aspoň 3 hviezdičky.
- `plain`: všetko ostatné. `banned` a `taken` ostávajú.

- [ ] **Step 1: Napísať padajúce testy:**

```ts
it('offers offices only once the dome is large enough')   // unlock 7 missing at grid 5, present at grid 7
it('tells about a paid mission for a moment')
  // missionsDone 0 -> 2 after a build: news { kind: 'mission', missions: 2, money: sum of both rewards }, null after 5 s
it('tells about the emergency delivery once')             // emergencyUsed false -> true: kind 'emergency'
it('says nothing when a saved game is loaded')            // start() with missionsDone 5 -> news null
it('judges a plot by what happens around it')             // one case for each verdict rule above
it('has a text in both languages for every mission')      // all 16 ids from Task 2, key `mission_${id}`
```

- [ ] **Step 2:** Spustiť `npx ng test --watch=false`. Očakáva sa FAIL.
- [ ] **Step 3:** Upraviť `model.ts`, `verdict.ts` a `game-store.ts`. Novinka sa určí porovnaním `missionsDone` a `emergencyUsed` pred zmenou a po nej, odmeny sa sčítajú z `game.missions`.
- [ ] **Step 4:** Karta misie v ľavom stĺpci hore: „Misia 3 zo 16“, text, postup a odmena. Ak je `news`, na 5 sekúnd ukáže „Splnené! +300“ alebo „Zem poslala núdzovú zásielku: 300“. Po poslednej misii „Zem zatiaľ nemá ďalšie úlohy.“ / „Earth has no more tasks for now.“
- [ ] **Step 5:** Karta budovy. Dom: morálka, požiadavky so značkou splnené alebo chýba a riadok za školu, priemysel a nedostatok. Budova s hviezdičkami: `mc-stars`, zárobok v percentách a riadky „+1 dom“, „+1 park“, „−1 baňa“. Náhľad stavby a vylepšenia: zoznam susedov v tvare „Obytný modul: morálka 40 → 65“. Podmienky `HOME_MORALE` a `STARS` dostanú texty, `BESIDE` sa odstráni.
- [ ] **Step 6:** Ostatné:
  - `build-menu.ts` používa `store.buildable()` a oddeľuje kategórie, aby boli kancelárie ako samostatná skupina,
  - `needs-card.ts` ukáže „Spokojné domy: 3 z 5“ a chýbajúce budovy od najčastejšej,
  - `expansion-card.ts` radí podľa najčastejšie chýbajúcej budovy; text po 9×9 už nesľubuje ďalšie rozšírenie v nasledujúcej verzii,
  - `hud.ts` používa `stats.income`, varovanie je `shortage && income > 0`.
- [ ] **Step 7:** Nepoužité texty a typy zmazať. Spustiť `npx ng test --watch=false && npx ng build && npx prettier --check src`. Očakáva sa úspech.
- [ ] **Step 8:** Commit `Show missions, stars and what homes want`.

### Task 7: Bubliny nad domami

**Files:**
- Create: `game/bubbles.ts`, `game/bubbles.spec.ts`, `ui/home-bubble.ts`
- Modify: `scene/moon-scene.ts`, `ui/colony-map.ts`

**Interfaces**
- Consumes: `PlacedBuilding.home.missing` z Task 6.
- Produces:

```ts
// bubbles.ts
export const BUBBLE_EVERY = 20_000;
export const BUBBLE_FOR = 5_000;
export function nextBubble(buildings: PlacedBuilding[], last: Plot | null): PlacedBuilding | null;
// moon-scene.ts
anchor(plot: Plot): { x: number; y: number } | null;   // CSS pixels above the roof; null when off screen
```

- [ ] **Step 1: Napísať padajúce testy:**

```ts
it('takes unhappy homes in turn')          // ordered by row, then column; after the last one it starts again
it('skips happy homes and other buildings')
it('returns null when every home is happy')
it('hides at once when its home is demolished or gets what it wants')   // component test with fake timers
it('stays away in the menu, during the landing and while the dome grows')
```

- [ ] **Step 2:** Spustiť `npx ng test --watch=false`. Očakáva sa FAIL.
- [ ] **Step 3:** Implementovať. Bublina je HTML prvok nad plátnom s malým obrázkom každej chýbajúcej budovy z `drawPortraits` a jej názvom ako textom pre čítačku. Kým je viditeľná, polohu obnovuje `requestAnimationFrame`. Nezachytáva kliknutia (`pointer-events: none`). Pri `prefers-reduced-motion` sa neanimuje. Dom, ktorý má práve otvorenú kartu, sa vynechá.
- [ ] **Step 4:** Spustiť `npx ng test --watch=false && npx ng build && npx prettier --check src`. Očakáva sa úspech.
- [ ] **Step 5:** Commit `Let homes say what they miss`.

### Task 8: Overenie celej hry

**Files:** Modify: `README.md`

- [ ] **Step 1:** README: opísať kupolu až po 9×9, misie, `Town.java` a `Missions.java` a príkaz `python` na Windows.
- [ ] **Step 2:** Spustiť `mvn verify` a `npx ng test --watch=false && npx ng build && npx prettier --check src`. Očakáva sa úspech.
- [ ] **Step 3:** Spustiť hru s dočasnou databázou, nie s `.local-db` používateľa. V prehliadači prejsť novú hru po prvú kanceláriu a skontrolovať odmeny, bubliny, náhľady a obe jazykové verzie.
- [ ] **Step 4:** V dočasnej databáze pripraviť kolóniu 9×9 s budovami úrovne 3. Skontrolovať kameru, tiene, skaly, rover, veže v rohoch a šírku 375 px.
- [ ] **Step 5:** Otvoriť kópiu starej uloženej hry, ak existuje. Očakáva sa, že po prvom dni prídu zaslúžené odmeny.
- [ ] **Step 6:** Commit `Describe missions and the larger dome`.
