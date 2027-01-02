import { Injectable, computed, effect, signal } from '@angular/core';
import { BuildingType } from './model';

export type Language = 'sk' | 'en';

const TEXTS = {
  day: ['Deň', 'Day'],
  money: ['Peniaze', 'Money'],
  net: ['Denný výsledok', 'Daily result'],
  income: ['Zárobok', 'Earnings'],
  upkeep: ['Údržba', 'Upkeep'],
  result: ['Výsledok', 'Result'],
  moneyLasts: [
    'Mesto prerába. Dni, na ktoré ešte vystačia peniaze: {n}.',
    'The town is losing money. Money lasts for {n} more days.',
  ],
  moneyLastsOne: [
    'Mesto prerába. Peniaze vystačia už len na 1 deň.',
    'The town is losing money. Money lasts for 1 more day.',
  ],
  moneyLastsNone: [
    'Mesto prerába a peniaze nestačia ani na dnešnú údržbu.',
    'The town is losing money and cannot pay the upkeep today.',
  ],
  unpaid: [
    'Na údržbu nebolo dosť peňazí, preto klesá morálka. Zbúraj budovu, ktorá prerába, alebo zvýš zárobok.',
    'There was not enough money for the upkeep, so morale is falling. Demolish a building that loses money, or earn more.',
  ],
  colonists: ['Kolonisti', 'Colonists'],
  electricity: ['Elektrina', 'Electricity'],
  water: ['Voda', 'Water'],
  morale: ['Morálka', 'Morale'],
  housing: ['Miesta na bývanie', 'Housing places'],
  cost: ['Cena', 'Cost'],
  free: ['zadarmo', 'free'],
  perDay: ['za deň', 'a day'],
  pause: ['Pauza', 'Pause'],
  play: ['Spustiť', 'Play'],
  speed: ['Rýchlosť', 'Speed'],
  buildMenu: ['Výber budov', 'Building menu'],
  close: ['Zavrieť', 'Close'],
  level: ['Úroveň {n} z {max}', 'Level {n} of {max}'],
  eachDay: ['Každý deň', 'Every day'],
  onThisPlot: ['Každý deň na tomto políčku', 'Every day on this plot'],
  change: ['Teraz a na úrovni {n}', 'Now and at level {n}'],
  upgrade: ['Vylepšiť za {n}', 'Upgrade for {n}'],
  topLevel: ['Táto budova je na najvyššej úrovni.', 'This building is at its top level.'],
  pickPlot: ['Vyber voľné políčko pod kupolou.', 'Pick a free plot under the dome.'],
  plotBetter: ['Výhodné miesto', 'Good spot'],
  plotWorse: ['Nevýhodné miesto', 'Bad spot'],
  plotBanned: ['Tu stáť nemôže', 'Not allowed'],
  reachHelp: ['Komu pomáha', 'Where it helps'],
  reachHarm: ['Komu škodí', 'Where it harms'],
  reachNext: ['Pribudne po vylepšení', 'Added by the upgrade'],
  tapAgain: ['Ťukni na políčko ešte raz a budova sa postaví.', 'Tap the plot again to build here.'],
  tooCloseTo: ['Nesmie stáť hneď vedľa: {name}.', 'It must not stand right next to: {name}.'],
  industryTogether: ['Bane vedľa seba si pomáhajú', 'Mines side by side help each other'],
  dustOnSolar: ['Prach z bane na solárnych paneloch', 'Dust from a mine on the solar panels'],
  upgradeNeeds: ['Na vylepšenie treba', 'Needed for the upgrade'],
  CITY_HALL_LEVEL: ['City Hall na úrovni {n}', 'City Hall at level {n}'],
  COLONISTS: ['{have} z {n} kolonistov', '{have} of {n} colonists'],
  MORALE: ['Morálka {have} z {n}', 'Morale {have} of {n}'],
  GRID: ['Kupola {n} × {n}', 'Dome of {n} × {n}'],
  HOME_MORALE: ['Morálka domu {have} z {n}', 'Morale of this home {have} of {n}'],
  STARS: ['{have} z {n} hviezdičiek', '{have} of {n} stars'],
  HAS_BUILDING: ['V kolónii stojí {names}', 'The colony has {names}'],
  laterBuilding: ['nová budova', 'a new building'],
  later: ['príde v ďalšej verzii', 'comes in a later version'],
  homeTitle: ['Morálka domu: {n}', 'Morale of this home: {n}'],
  partServices: ['Čo majú v dosahu', 'What they have in reach'],
  partUnmet: ['Čo im chýba', 'What they miss'],
  partSchool: ['Škola v dosahu', 'School in reach'],
  partIndustry: ['Baňa v okolí', 'Mine nearby'],
  partShortage: ['Nedostatok elektriny alebo vody', 'Shortage of electricity or water'],
  missingHint: [
    'Chýbajúce postav hneď vedľa domu: vľavo, vpravo, hore alebo dole. Vylepšená budova dosiahne aj ďalej.',
    'Build what is missing right beside the home: left, right, above or below. An upgraded building reaches further.',
  ],
  willWant: ['Väčší dom bude chcieť aj: {names}.', 'A larger home will also ask for: {names}.'],
  starsOf: ['{n} z {all} hviezdičiek', '{n} of {all} stars'],
  starsEarn: ['Zarába {n} % bežného príjmu', 'Earns {n}% of the usual income'],
  starsHomes: ['Domy v dosahu', 'Homes in reach'],
  besideShop: ['Reštaurácia alebo park v dosahu', 'Restaurant or park in reach'],
  besideRestaurant: ['Park alebo kancelárie v dosahu', 'Park or offices in reach'],
  besidePark: ['Obchod alebo reštaurácia v dosahu', 'Shop or restaurant in reach'],
  besideOffice: ['Reštaurácia, park či obchod v dosahu', 'Restaurant, park or shop in reach'],
  neighboursTitle: ['Čo sa zmení v okolí', 'What changes around it'],
  moraleChange: ['{name}: morálka {from} → {to}', '{name}: morale {from} → {to}'],
  starsChange: ['{name}: {from} → {to} ★', '{name}: {from} → {to} ★'],
  buildFirst: ['Najprv postav: {name}.', 'Build this first: {name}.'],
  homesTitle: ['Spokojné domy: {n} z {all}', 'Happy homes: {n} of {all}'],
  homesNone: ['Zatiaľ tu nestojí žiadny dom.', 'There are no homes yet.'],
  homesMissing: ['{name} chýba {n}×', '{name} missing {n}×'],
  homesAllHappy: ['Všetky domy majú, čo chcú.', 'Every home has what it asks for.'],
  missionNumber: ['Misia {n} zo {all}', 'Mission {n} of {all}'],
  reward: ['Odmena:', 'Reward:'],
  missionPaid: ['Misia splnená!', 'Mission done!'],
  missionsPaid: ['Splnené misie: {n}!', 'Missions done: {n}!'],
  emergency: ['Núdzová zásielka zo Zeme:', 'Emergency delivery from Earth:'],
  missionsDone: ['Všetky misie sú splnené.', 'All missions are done.'],
  progress: ['Postup misie', 'Mission progress'],
  progressHas: ['{have} z {n}', '{have} of {n}'],
  progressLevel: ['Úroveň {have} z {n}', 'Level {have} of {n}'],
  progressStars: ['{have} z {n} hviezdičiek', '{have} of {n} stars'],
  progressIncome: ['Denný výsledok {have} z {n}', 'Daily result {have} of {n}'],
  progressSupply: ['Dosť elektriny aj vody', 'Enough electricity and water'],
  progressDays: ['{have} z {n} dní po sebe', '{have} of {n} days in a row'],
  mission_two_homes: ['Postav dva obytné moduly.', 'Build two housing modules.'],
  mission_power_and_water: ['Postav solárnu elektráreň a vodné čerpadlo.', 'Build a solar plant and a water pump.'],
  mission_happy_home: ['Daj jednému domu všetko, čo chce.', 'Give one home everything it asks for.'],
  mission_first_mine: ['Postav baňu na regolit.', 'Build a regolith mine.'],
  mission_ten_colonists: ['Privítaj 10 kolonistov.', 'Welcome 10 colonists.'],
  mission_city_hall_2: ['Vylepši City Hall na úroveň 2.', 'Upgrade City Hall to level 2.'],
  mission_happy_home_2: ['Maj dom na úrovni 2, ktorému nič nechýba.', 'Have a level 2 home that misses nothing.'],
  mission_four_stars: ['Získaj v jednej budove 4 hviezdičky.', 'Earn 4 stars in one building.'],
  mission_growing_town: ['Maj 20 spokojných kolonistov.', 'Have 20 content colonists.'],
  mission_dome_7: ['Rozšír kupolu na 7 × 7.', 'Expand the dome to 7 × 7.'],
  mission_first_office: ['Postav malú kanceláriu.', 'Build a small office.'],
  mission_office_stars: ['Získaj v kancelárii 4 hviezdičky.', 'Earn 4 stars in an office.'],
  mission_fifty_colonists: ['Maj 50 spokojných kolonistov.', 'Have 50 content colonists.'],
  mission_dome_9: ['Rozšír kupolu na 9 × 9.', 'Expand the dome to 9 × 9.'],
  mission_city_hall_3: ['Vylepši City Hall na úroveň 3.', 'Upgrade City Hall to level 3.'],
  mission_happy_home_3: ['Maj dom na úrovni 3, ktorému nič nechýba.', 'Have a level 3 home that misses nothing.'],
  mission_self_reliant: [
    'Záverečná skúška: dokáž, že sa kolónia uživí sama.',
    'Final exam: prove that the colony can support itself.',
  ],
  tooExpensive: ['Ešte chýba {n} peňazí.', 'You still need {n} money.'],
  causesShortage: ['Potom bude chýbať: {n}.', 'This will cause a shortage of: {n}.'],
  demolish: ['Zbúrať, vráti sa +{n}', 'Demolish and get +{n} back'],
  demolishSure: ['Naozaj zbúrať?', 'Really demolish?'],
  cityHallNote: [
    'Priletela zložená v rakete, ktorá stojí vedľa nej. Zostane tu navždy.',
    'It arrived folded inside the rocket that stands beside it. It stays here for good.',
  ],
  expandTitle: ['Rozšírenie kupoly na {n} × {n}', 'Expand the dome to {n} × {n}'],
  needColonists: ['{have} z {n} kolonistov', '{have} of {n} colonists'],
  needMorale: ['Morálka {have} z {n}', 'Morale {have} of {n}'],
  needDays: ['{have} z {n} dní bez nedostatku', '{have} of {n} days without a shortage'],
  needMoney: ['{have} z {n} peňazí', '{have} of {n} money'],
  expand: ['Rozšíriť kupolu', 'Expand the dome'],
  expanding: ['Kupola sa rozširuje', 'The dome is expanding'],
  expandedTitle: ['Kupola má {n} × {n} políčok!', 'The dome is now {n} × {n}!'],
  expandedText: [
    'Je to najväčšia kupola tejto verzie. Vylepši City Hall na úroveň 3 a odomkneš najvyššie budovy.',
    'This is the largest dome of this version. Upgrade City Hall to level 3 to unlock the tallest buildings.',
  ],
  expandedDone: [
    'Je to najväčšia kupola tejto verzie a všetky budovy môžu rásť až na úroveň 3.',
    'This is the largest dome of this version, and every building can grow to level 3.',
  ],
  adviceShortagePower: [
    'Chýba elektrina. Postav solárnu elektráreň.',
    'You are short of electricity. Build a solar plant.',
  ],
  adviceShortageWater: ['Chýba voda. Postav vodné čerpadlo.', 'You are short of water. Build a water pump.'],
  adviceHousing: [
    'Všetky miesta sú obsadené. Postav obytný modul a priletia ďalší kolonisti.',
    'Every place is taken. Build a housing module and more colonists will come.',
  ],
  adviceFull: [
    'Voľné políčka sa minuli. Klikni na budovu a vylepši ju.',
    'There are no free plots left. Click a building and upgrade it.',
  ],
  adviceFullHall: [
    'Voľné políčka sa minuli. Najprv vylepši City Hall, potom aj ostatné budovy.',
    'There are no free plots left. Upgrade City Hall first, then the other buildings.',
  ],
  adviceMissing: [
    'Domom najviac chýba: {name}. Postav to vedľa nich alebo vylepši to, čo stojí blízko.',
    'What homes miss most: {name}. Build it beside them, or upgrade one that stands close.',
  ],
  adviceMorale: [
    'Morálku zdvihne dom na úrovni 2 s obchodom a dobrým parkom vedľa. Bane drž ďalej od domov.',
    'A level 2 home beside a shop and a good park raises morale. Keep mines away from homes.',
  ],
  adviceMoney: [
    'Peniaze zarábajú bane, obchody a reštaurácie. Každá budova stojí údržbu a Zem platí iba za misie.',
    'Mines, shops and restaurants earn money. Every building costs upkeep, and Earth pays only for missions.',
  ],
  adviceWait: ['Kolónia rastie. Noví kolonisti sú na ceste.', 'The colony is growing. New colonists are on the way.'],
  adviceReady: ['Všetko je pripravené. Rozšír kupolu!', 'Everything is ready. Expand the dome!'],
  menu: ['Menu', 'Menu'],
  levelName: ['Level 1', 'Level 1'],
  levelDone: ['Level 1 splnený!', 'Level 1 complete!'],
  levelDoneText: ['Kolónia sa uživí sama. Zem ti gratuluje.', 'The colony supports itself. Earth congratulates you.'],
  finishedDay: ['Splnené v deň', 'Done on day'],
  starLimits: [
    '3 hviezdy do {three}. dňa, 2 hviezdy do {two}. dňa, 1 hviezda kedykoľvek neskôr.',
    '3 stars by day {three}, 2 stars by day {two}, 1 star any time later.',
  ],
  levelNext: ['Level 2 sa pripravuje.', 'Level 2 is being prepared.'],
  playOn: ['Hrať ďalej', 'Play on'],
  tagline: ['Postav prvé mesto na Mesiaci.', 'Build the first town on the Moon.'],
  continueGame: ['Pokračovať', 'Continue'],
  savedColony: ['Deň {day}, kolonisti: {n}', 'Day {day}, colonists: {n}'],
  newGame: ['Nová hra', 'New game'],
  newGameSure: ['Začať odznova? Stará kolónia sa zavrie.', 'Start again? The old colony will be closed.'],
  yes: ['Áno, začať', 'Yes, start'],
  no: ['Nie', 'No'],
  skip: ['Preskočiť', 'Skip'],
  loading: ['Načítava sa', 'Loading'],
  offline: [
    'Spojenie so serverom vypadlo. Hra je pozastavená a všetko doteraz je uložené.',
    'The server cannot be reached. The game is paused and everything so far is saved.',
  ],
  retry: ['Skúsiť znova', 'Try again'],
  noWebgl: [
    'Hra potrebuje 3D grafiku (WebGL), ktorú tento prehliadač nemá zapnutú. Zapni hardvérovú akceleráciu alebo skús iný prehliadač.',
    'The game needs 3D graphics (WebGL), which is turned off in this browser. Turn on hardware acceleration or try another browser.',
  ],
  mapLabel: [
    'Mapa kolónie. Šípkami vyber políčko, klávesom Enter ho potvrď.',
    'Colony map. Choose a plot with the arrow keys and confirm with Enter.',
  ],
  freePlot: ['Voľné políčko', 'Free plot'],
  PLOT_TAKEN: ['Na tomto políčku už niečo stojí.', 'Something already stands on this plot.'],
  NOT_ENOUGH_MONEY: ['Na túto budovu nemáš dosť peňazí.', 'You do not have enough money for this building.'],
  TOO_CLOSE: ['Tu stáť nemôže, je príliš blízko inej budovy.', 'It cannot stand here, another building is too close.'],
  REQUIRES_BUILDING: ['Najprv treba postaviť inú budovu.', 'Another building has to come first.'],
  UPGRADE_CONDITIONS: ['Na vylepšenie ešte niečo chýba.', 'Something is still missing for the upgrade.'],
  EXPANSION_NOT_READY: ['Na rozšírenie ešte niečo chýba.', 'Something is still missing for the expansion.'],
  actionFailed: ['Toto sa teraz nedá urobiť.', 'That cannot be done right now.'],
} satisfies Record<string, [sk: string, en: string]>;

export type TextKey = keyof typeof TEXTS;

/** Holds a language only once the player has switched; without it the game is in English. */
const STORAGE_KEY = 'moon-colony.chosen-language';

@Injectable({ providedIn: 'root' })
export class Texts {
  readonly language = signal<Language>(localStorage.getItem(STORAGE_KEY) === 'sk' ? 'sk' : 'en');

  private readonly numbers = computed(() => new Intl.NumberFormat(this.language(), { maximumFractionDigits: 0 }));

  constructor() {
    effect(() => (document.documentElement.lang = this.language()));
  }

  switchLanguage(): void {
    this.language.update((language) => (language === 'sk' ? 'en' : 'sk'));
    localStorage.setItem(STORAGE_KEY, this.language());
  }

  get(key: TextKey, values: Record<string, string | number> = {}): string {
    const text = TEXTS[key][this.language() === 'sk' ? 0 : 1];
    return text.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
  }

  /** The text for a code sent by the backend, with a general one for codes the player should never meet. */
  refusal(code: string): string {
    return this.get(code in TEXTS ? (code as TextKey) : 'actionFailed');
  }

  missionsPaid(n: number): string {
    return this.get(n > 1 ? 'missionsPaid' : 'missionPaid', { n });
  }

  /** What Earth asks for in a mission. */
  mission(id: string): string {
    const key = `mission_${id}`;
    if (!(key in TEXTS)) {
      throw new Error(`No text for mission "${id}"`);
    }
    return this.get(key as TextKey);
  }

  name(building: BuildingType): string {
    return this.language() === 'sk' ? building.nameSk : building.nameEn;
  }

  /** Rounds down, so the game never shows money or water that is not there. */
  number(value: number): string {
    return this.numbers().format(Math.floor(value));
  }

  signed(value: number): string {
    const whole = Math.floor(value);
    return (whole > 0 ? '+' : whole < 0 ? '−' : '') + this.numbers().format(Math.abs(whole));
  }
}
