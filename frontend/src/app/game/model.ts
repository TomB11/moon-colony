/** Shapes sent by the backend. All game rules live there; the browser only shows their results. */

/** Something colonists ask for once there are enough of them. */
export type NeedId = 'food_shopping' | 'leisure' | 'health' | 'education';

export type Category = 'control' | 'utilities' | 'housing' | 'services' | 'leisure' | 'industry';

/** The figures are for level 1. */
export interface BuildingType {
  id: string;
  nameEn: string;
  nameSk: string;
  category: Category;
  cost: number;
  income: number;
  electricity: number;
  water: number;
  morale: number;
  housing: number;
  /** Prices of level 2, level 3 and so on. */
  upgradeCosts: number[];
  serves: { need: NeedId; colonists: number } | null;
}

export interface Game {
  secondsPerDay: number;
  speeds: number[];
  demolishRefund: number;
  buildings: BuildingType[];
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
}

/** A change to the daily figures. The fields after morale say which part comes from neighbours and from needs. */
export interface Effect {
  income: number;
  housing: number;
  electricity: number;
  water: number;
  morale: number;
  homesNearTown: number;
  homesNearIndustry: number;
  industryTogether: number;
  dustOnSolar: number;
  needs: number;
}

export interface Upgrade {
  cost: number;
  conditions: Condition[];
  effect: Effect;
}

export interface Condition {
  kind: 'CITY_HALL_LEVEL' | 'COLONISTS' | 'MORALE' | 'GRID' | 'BESIDE' | 'HAS_BUILDING';
  need: number;
  have: number;
  /** Categories for BESIDE, where any one is enough; a building for HAS_BUILDING. */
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
}

export interface Need {
  id: NeedId;
  startsAt: number;
  served: number;
  moraleLoss: number;
}

export interface MoraleParts {
  base: number;
  buildings: number;
  surroundings: number;
  needs: number;
  expectations: number;
  shortage: number;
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
  moraleParts: MoraleParts;
  needs: Need[];
  income: number;
  earthIncome: number;
  miningIncome: number;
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
