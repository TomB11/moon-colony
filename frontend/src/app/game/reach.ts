import { BuildingType, Colony, Game, Plot } from './model';

/** What a building does to a plot, now or only after the next upgrade. */
export type ReachTint = 'help' | 'harm' | 'helpNext' | 'harmNext';

/** The plots under the dome that a building changes at this level, and with `next` also those an upgrade would add. */
export function reachTints(
  game: Game,
  colony: Colony,
  plot: Plot,
  type: BuildingType,
  level: number,
  next: boolean,
): (Plot & { tint: ReachTint })[] {
  const levels = game.reach?.[type.id] ?? [];
  const now = levels[level - 1] ?? [];
  const added = ((next && levels[level]) || []).filter((a) => !now.some((b) => a.row === b.row && a.col === b.col));
  const kind = type.category === 'industry' ? 'harm' : 'help';
  const edge = (colony.grid - 1) / 2;
  const place = (offsets: Plot[], tint: ReachTint) =>
    offsets
      .map((offset) => ({ row: plot.row + offset.row, col: plot.col + offset.col, tint }))
      .filter(({ row, col }) => Math.abs(row) <= edge && Math.abs(col) <= edge);
  return [...place(now, kind), ...place(added, `${kind}Next`)];
}
