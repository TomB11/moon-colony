import { describe, expect, it } from 'vitest';
import { BuildingType, Colony, Game, Plot } from './model';
import { reachTints } from './reach';

/** Plots up to this many steps away, walking left, right, up and down. */
const near = (steps: number): Plot[] =>
  [-2, -1, 0, 1, 2]
    .flatMap((row) => [-2, -1, 0, 1, 2].map((col) => ({ row, col })))
    .filter(({ row, col }) => (row || col) && Math.abs(row) + Math.abs(col) <= steps);

const SHOP = { id: 'shop', category: 'services' } as BuildingType;
const MINE = { id: 'regolith_mine', category: 'industry' } as BuildingType;
const HOME = { id: 'housing_module', category: 'housing' } as BuildingType;
const game = {
  reach: { shop: [near(1), near(1), near(2)], regolith_mine: [near(1), near(2), near(2)] },
} as unknown as Game;
const colony = { grid: 5 } as Colony;

describe('reachTints', () => {
  const kinds = (type: BuildingType, plot: Plot, level: number, next = true) => {
    const tints = reachTints(game, colony, plot, type, level, next).map((t) => t.tint);
    return Object.fromEntries([...new Set(tints)].map((kind) => [kind, tints.filter((t) => t === kind).length]));
  };
  const middle = { row: 0, col: 0 };

  it('shows the plots a shop helps, counted from where it stands', () => {
    expect(reachTints(game, colony, { row: 1, col: -1 }, SHOP, 1, false)).toEqual([
      { row: 0, col: -1, tint: 'help' },
      { row: 1, col: -2, tint: 'help' },
      { row: 1, col: 0, tint: 'help' },
      { row: 2, col: -1, tint: 'help' },
    ]);
  });

  it('shows the plots a mine harms, and only those under the dome', () => {
    expect(kinds(MINE, middle, 2)).toEqual({ harm: 12 });
    expect(kinds(MINE, { row: 2, col: 2 }, 2)).toEqual({ harm: 5 });
  });

  it('tells apart the plots that the next level adds', () => {
    expect(kinds(MINE, middle, 1)).toEqual({ harm: 4, harmNext: 8 });
    expect(kinds(SHOP, middle, 2)).toEqual({ help: 4, helpNext: 8 });
    expect(kinds(MINE, middle, 1, false)).toEqual({ harm: 4 });
  });

  it('adds nothing at the top level and shows nothing for a home', () => {
    expect(kinds(SHOP, middle, 3)).toEqual({ help: 12 });
    expect(kinds(HOME, middle, 1)).toEqual({});
  });
});
