import { PlacedBuilding, Plot } from './model';

/** How often a home says what it misses and for how long, in milliseconds. */
export const BUBBLE_EVERY = 20_000;
export const BUBBLE_FOR = 5_000;

const order = (a: Plot, b: Plot) => a.row - b.row || a.col - b.col;

/** The next home that misses something, going through the colony row by row and starting over at the end. */
export function nextBubble(buildings: PlacedBuilding[], last: Plot | null): PlacedBuilding | null {
  const unhappy = buildings.filter((b) => b.home?.missing.length).sort(order);
  return unhappy.find((b) => last && order(b, last) > 0) ?? unhappy[0] ?? null;
}
