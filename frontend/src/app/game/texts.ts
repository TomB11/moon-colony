import { Injectable, computed, effect, signal } from '@angular/core';
import { BuildingType } from './model';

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
  change: ['Teraz a na úrovni {n}', 'Now and at level {n}'],
  upgrade: ['Vylepšiť za {n}', 'Upgrade for {n}'],
  topLevel: ['Táto budova je na najvyššej úrovni.', 'This building is at its top level.'],
  pickPlot: ['Vyber voľné políčko pod kupolou.', 'Pick a free plot under the dome.'],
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
  adviceMorale: ['Morálku zdvihne park, obchod alebo reštaurácia.', 'A park, shop or restaurant raises morale.'],
  adviceMoney: [
    'Baňa na regolit zarába peniaze, ale znižuje morálku.',
    'A regolith mine earns money but lowers morale.',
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
