/** Shapes sent by the backend. All game rules live there; the browser only shows their results. */

export type Category = 'control' | 'utilities' | 'housing' | 'services' | 'leisure' | 'industry' | 'offices';

/** The figures are for level 1. */
export interface BuildingType {
  id: string;
  nameEn: string;
  nameSk: string;
  category: Category;
  /** The smallest dome it can stand under. */
  unlock: number;
  cost: number;
  income: number;
  electricity: number;
  water: number;
  housing: number;
  /** Prices of level 2, level 3 and so on. */
  upgradeCosts: number[];
  /** A building that has to stand in the colony first. */
  requiresBuilding: string | null;
}

export interface Game {
  secondsPerDay: number;
  speeds: number[];
  demolishRefund: number;
  buildings: BuildingType[];
  missions: { id: string; reward: number }[];
}

export interface Plot {
  row: number;
  col: number;
}

/** Row and column are counted from City Hall at (0, 0). */
export interface PlacedBuilding extends Plot {
  type: string;
  level: number;
  /** What the colony would lose without this building. */
  gives: Effect;
  /** Null at the top level. */
  upgrade: Upgrade | null;
  /** Null when it is not a home. */
  home: HomeMood | null;
  /** Null when it has no stars. */
  stars: StarCount | null;
}

/** How the people of one home feel. The figures after the lists are the parts of morale. */
export interface HomeMood {
  morale: number;
  /** Buildings they ask for, and those of them that do not stand right beside the home. */
  wants: string[];
  missing: string[];
  services: number;
  unmet: number;
  school: number;
  industry: number;
  shortage: number;
}

/** The figures after the count say what added stars and what took them. */
export interface StarCount {
  count: number;
  homes: number;
  companions: number;
  industry: number;
  earningFactor: number;
}

/** A standing building that would feel a change next to it. */
export interface NeighbourChange extends Plot {
  type: string;
  moraleFrom: number | null;
  moraleTo: number | null;
  starsFrom: number | null;
  starsTo: number | null;
}

/** A change to the daily figures. The fields after morale say which part comes from mines. */
export interface Effect {
  income: number;
  housing: number;
  electricity: number;
  water: number;
  morale: number;
  industryTogether: number;
  dustOnSolar: number;
}

export interface Upgrade {
  cost: number;
  conditions: Condition[];
  effect: Effect;
  /** The mood after the upgrade, when a larger home asks for more. */
  home: HomeMood | null;
  neighbours: NeighbourChange[];
}

export interface Condition {
  kind: 'CITY_HALL_LEVEL' | 'COLONISTS' | 'MORALE' | 'GRID' | 'HAS_BUILDING' | 'HOME_MORALE' | 'STARS';
  need: number;
  have: number;
  /** The building for HAS_BUILDING. */
  of: string[];
  met: boolean;
  /** Cannot be met in this version of the game. */
  later: boolean;
}

/** What a building would do on a plot, or why it cannot stand there. */
export interface PlotPreview extends Plot {
  refusal: string | null;
  /** The building in the way, when that is the reason. */
  tooCloseTo: string | null;
  effect: Effect | null;
  /** What the new building would have itself. */
  home: HomeMood | null;
  stars: StarCount | null;
  neighbours: NeighbourChange[];
}

export interface Progress {
  kind: 'HAS' | 'COLONISTS' | 'MORALE' | 'CITY_HALL' | 'GRID' | 'HOME' | 'STARS';
  have: number;
  need: number;
}

/** What Earth asks for now. */
export interface Mission {
  number: number;
  of: number;
  id: string;
  reward: number;
  progress: Progress[];
}

export interface Supply {
  produced: number;
  used: number;
  balance: number;
}

export interface Expansion {
  to: number;
  colonists: number;
  morale: number;
  cost: number;
  basicNeedsDays: number;
  colonistsMet: boolean;
  moraleMet: boolean;
  basicNeedsMet: boolean;
  costMet: boolean;
  ready: boolean;
}

export type ArrivalsStatus = 'ARRIVING' | 'LEAVING' | 'SHORTAGE' | 'LOW_MORALE' | 'NO_HOUSING';

export interface ColonyStats {
  electricity: Supply;
  water: Supply;
  morale: number;
  /** `missing` says how many homes ask in vain for each building. */
  homes: { total: number; satisfied: number; missing: Record<string, number> };
  income: number;
  housing: number;
  shortage: boolean;
  arrivalsPerDay: number;
  arrivalsStatus: ArrivalsStatus;
  expansion: Expansion | null;
}

export interface Colony {
  id: string;
  day: number;
  money: number;
  colonists: number;
  grid: number;
  daysWithoutShortage: number;
  /** Null when all missions are done. */
  mission: Mission | null;
  missionsDone: number;
  /** Whether Earth has sent its only emergency delivery. */
  emergencyUsed: boolean;
  buildings: PlacedBuilding[];
  stats: ColonyStats;
}

export const CITY_HALL = 'city_hall';

export function buildingAt(colony: Colony, plot: Plot): PlacedBuilding | undefined {
  return colony.buildings.find((b) => b.row === plot.row && b.col === plot.col);
}

export function samePlot(a: Plot | null, b: Plot | null): boolean {
  return a === b || (!!a && !!b && a.row === b.row && a.col === b.col);
}
