import { Injectable, computed, effect, signal } from '@angular/core';
import { BuildingType, NeedId } from './model';

export type Language = 'sk' | 'en';

const TEXTS = {
  day: ['Deň', 'Day'],
  money: ['Peniaze', 'Money'],
  income: ['Príjem za deň', 'Income per day'],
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
  tapAgain: ['Ťukni na políčko ešte raz a budova sa postaví.', 'Tap the plot again to build here.'],
  tooCloseTo: ['Nesmie stáť hneď vedľa: {name}.', 'It must not stand right next to: {name}.'],
  homesNearTown: ['Domov pri obchode, reštaurácii alebo parku', 'Home next to a shop, restaurant or park'],
  homesNearIndustry: ['Domov hneď pri bani', 'Home next to a mine'],
  industryTogether: ['Bane vedľa seba si pomáhajú', 'Mines side by side help each other'],
  dustOnSolar: ['Prach z bane na solárnych paneloch', 'Dust from a mine on the solar panels'],
  needsMet: ['Potreby kolonistov', "Colonists' needs"],
  upgradeNeeds: ['Na vylepšenie treba', 'Needed for the upgrade'],
  CITY_HALL_LEVEL: ['City Hall na úrovni {n}', 'City Hall at level {n}'],
  COLONISTS: ['{have} z {n} kolonistov', '{have} of {n} colonists'],
  MORALE: ['Morálka {have} z {n}', 'Morale {have} of {n}'],
  GRID: ['Kupola {n} × {n}', 'Dome of {n} × {n}'],
  BESIDE: ['Vedľa nej stojí {names}', 'Stands next to {names}'],
  HAS_BUILDING: ['V kolónii stojí {names}', 'The colony has {names}'],
  or: ['alebo', 'or'],
  services: ['obchod či reštaurácia', 'a shop or restaurant'],
  leisure: ['park', 'a park'],
  laterBuilding: ['nová budova', 'a new building'],
  later: ['príde v ďalšej verzii', 'comes in a later version'],
  needsTitle: ['Čo kolonisti potrebujú', 'What colonists need'],
  food_shopping: ['Jedlo a nákupy', 'Food and shopping'],
  leisureNeed: ['Oddych', 'Free time'],
  health: ['Zdravie', 'Health'],
  education: ['Vzdelanie', 'Education'],
  servedOf: ['pre {n} z {all}', 'for {n} of {all}'],
  startsAt: ['od {n} kolonistov', 'from {n} colonists'],
  serves: ['{need} pre kolonistov', '{need} for colonists'],
  moraleTitle: ['Z čoho je morálka {n}', 'What makes morale {n}'],
  partBase: ['Základ', 'Basic morale'],
  partBuildings: ['Budovy', 'Buildings'],
  partSurroundings: ['Okolie domovov', 'Surroundings of homes'],
  partNeeds: ['Nesplnené potreby', 'Unmet needs'],
  partExpectations: ['Väčšia kolónia čaká viac', 'A bigger colony expects more'],
  partShortage: ['Nedostatok elektriny alebo vody', 'Shortage of electricity or water'],
  tooExpensive: ['Ešte chýba {n} peňazí.', 'You still need {n} money.'],
  causesShortage: ['Potom bude chýbať: {n}.', 'This will cause a shortage of: {n}.'],
  demolish: ['Zbúrať, vráti sa {n}', 'Demolish and get {n} back'],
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
    'Prvá etapa výpravy je splnená. Na novom mieste môžeš stavať ďalej, ďalšie budovy a rozšírenia pribudnú v nasledujúcej verzii.',
    'The first stage of the expedition is complete. Keep building on the new ground. More buildings and expansions come in the next version.',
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
  adviceFood: [
    'Kolonistom chýba jedlo. Postav obchod alebo reštauráciu.',
    'Colonists are short of food. Build a shop or a restaurant.',
  ],
  adviceLeisure: ['Kolonisti nemajú kde oddychovať. Postav park.', 'Colonists have nowhere to relax. Build a park.'],
  adviceMorale: ['Morálku zdvihne park, obchod alebo reštaurácia.', 'A park, shop or restaurant raises morale.'],
  adviceMoney: [
    'Baňa na regolit zarába peniaze, ale znižuje morálku. Postav ju ďalej od domov.',
    'A regolith mine earns money but lowers morale. Keep it away from homes.',
  ],
  adviceWait: ['Kolónia rastie. Noví kolonisti sú na ceste.', 'The colony is growing. New colonists are on the way.'],
  adviceReady: ['Všetko je pripravené. Rozšír kupolu!', 'Everything is ready. Expand the dome!'],
  menu: ['Menu', 'Menu'],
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

  need(id: NeedId): string {
    return this.get(id === 'leisure' ? 'leisureNeed' : id);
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
