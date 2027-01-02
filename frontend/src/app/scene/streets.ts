import { Plot } from '../game/model';

/** A crossing of streets, counted in half plots from the middle of City Hall, as x and z. Both are odd. */
export type Corner = [x: number, z: number];
export type Standing = Plot & { type: string };
export interface Point {
  x: number;
  z: number;
}

export const cornerKey = ([x, z]: Corner): string => `${x},${z}`;
const plotKey = (row: number, col: number): string => `${row},${col}`;

const STEPS: Corner[] = [
  [2, 0],
  [0, 2],
  [-2, 0],
  [0, -2],
];

/** The streets that are in use: those with a building on at least one side. */
export class Streets {
  private readonly taken: Set<string>;

  constructor(readonly buildings: readonly Standing[]) {
    this.taken = new Set(buildings.map((b) => plotKey(b.row, b.col)));
  }

  isLive(a: Corner, b: Corner): boolean {
    const [dx, dz] = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
    if (dx + dz !== 2 || (dx && dz)) {
      return false;
    }
    // The plots on both sides of the middle of the street.
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return dx
      ? this.taken.has(plotKey((z - 1) / 2, x / 2)) || this.taken.has(plotKey((z + 1) / 2, x / 2))
      : this.taken.has(plotKey(z / 2, (x - 1) / 2)) || this.taken.has(plotKey(z / 2, (x + 1) / 2));
  }

  neighbours(corner: Corner): Corner[] {
    return STEPS.map(([dx, dz]): Corner => [corner[0] + dx, corner[1] + dz]).filter((next) =>
      this.isLive(corner, next),
    );
  }

  /** The shortest way along live streets, with both ends, or null when there is none. */
  route(from: Corner, to: Corner): Corner[] | null {
    const goal = cornerKey(to);
    const cameFrom = new Map<string, Corner | null>([[cornerKey(from), null]]);
    const open: Corner[] = [from];
    for (const corner of open) {
      if (cornerKey(corner) === goal) {
        const route: Corner[] = [];
        for (let at: Corner | null = corner; at; at = cameFrom.get(cornerKey(at))!) {
          route.unshift(at);
        }
        return route;
      }
      for (const next of this.neighbours(corner)) {
        if (!cameFrom.has(cornerKey(next))) {
          cameFrom.set(cornerKey(next), corner);
          open.push(next);
        }
      }
    }
    return null;
  }

  /** Every live street once in each direction. */
  lanes(): [Corner, Corner][] {
    const corners = new Map<string, Corner>();
    for (const { row, col } of this.buildings) {
      for (const x of [col * 2 - 1, col * 2 + 1]) {
        for (const z of [row * 2 - 1, row * 2 + 1]) {
          corners.set(cornerKey([x, z]), [x, z]);
        }
      }
    }
    return [...corners.values()].flatMap((a) => this.neighbours(a).map((b): [Corner, Corner] => [a, b]));
  }
}

/** A place on the right-hand side of a street: so far along it from `a` towards `b`, and so far from its middle. */
export function onStreet(a: Corner, b: Corner, along: number, aside: number): Point {
  const [dx, dz] = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
  return { x: a[0] + dx * along - dz * aside, z: a[1] + dz * along + dx * aside };
}

/** Who is on each crossing. People and vehicles never use one at the same time. */
export class Crossings {
  private readonly people = new Map<string, number>();
  private readonly vehicles = new Set<string>();

  get closed(): number {
    return this.vehicles.size;
  }

  hasVehicle(corner: Corner): boolean {
    return this.vehicles.has(cornerKey(corner));
  }

  isFree(corner: Corner): boolean {
    return !this.hasVehicle(corner) && !this.people.get(cornerKey(corner));
  }

  enter(corner: Corner): void {
    this.people.set(cornerKey(corner), (this.people.get(cornerKey(corner)) ?? 0) + 1);
  }

  leave(corner: Corner): void {
    this.people.set(cornerKey(corner), Math.max(0, (this.people.get(cornerKey(corner)) ?? 0) - 1));
  }

  close(corner: Corner): void {
    this.vehicles.add(cornerKey(corner));
  }

  open(corner: Corner): void {
    this.vehicles.delete(cornerKey(corner));
  }
}
