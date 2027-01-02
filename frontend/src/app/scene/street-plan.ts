import { Plot } from '../game/model';
import { Corner, Point, Standing, Streets, cornerKey } from './streets';

/** What stands at the kerb of a building. */
export type YardStyle = 'town' | 'mine' | 'office' | 'works';

const STYLES: Record<string, YardStyle> = {
  regolith_mine: 'mine',
  small_office: 'office',
  office_tower: 'office',
  company_hq: 'office',
  solar_plant: 'works',
  water_pump: 'works',
};

/** A street from a corner; `turn` is the angle around the vertical axis that takes +x along it. */
interface Stretch extends Point {
  turn: number;
}

export interface StreetPlan {
  streets: Stretch[];
  /** Streets at the edge of the colony. Seen along them, the empty side is on the right. */
  rims: Stretch[];
  corners: Point[];
  yards: (Plot & { style: YardStyle })[];
}

/** Which streets get pavements and crossings, and how each building is dressed. */
export function streetPlan(buildings: readonly Standing[], grid: number): StreetPlan {
  const lanes = new Streets(buildings).lanes();
  const corners = new Map(lanes.map(([a]): [string, Corner] => [cornerKey(a), a]));
  const stretch = ([a, b]: [Corner, Corner]): Stretch => ({
    x: a[0],
    z: a[1],
    turn: Math.atan2(a[1] - b[1], b[0] - a[0]),
  });
  // To the right of the way from a to b.
  const beyond = ([a, b]: [Corner, Corner]) =>
    Math.max(Math.abs((a[0] + b[0]) / 2 - (b[1] - a[1]) / 2), Math.abs((a[1] + b[1]) / 2 + (b[0] - a[0]) / 2)) > grid;
  return {
    streets: lanes.filter(([a, b]) => a[0] < b[0] || a[1] < b[1]).map(stretch),
    rims: lanes.filter(beyond).map(stretch),
    corners: [...corners.values()].map(([x, z]) => ({ x, z })),
    yards: buildings.map(({ type, row, col }) => ({ style: STYLES[type] ?? 'town', row, col })),
  };
}
