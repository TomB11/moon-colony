import { Effect, PlotPreview } from './model';

/** The parts of an effect that come from the neighbours of a plot, in the order they are shown. */
export const SURROUNDINGS = ['homesNearTown', 'homesNearIndustry', 'industryTogether', 'dustOnSolar'] as const;

export type Verdict = 'better' | 'worse' | 'plain' | 'banned' | 'taken';

/** How good a plot is for the chosen building. One bad neighbour outweighs the good ones. */
export function verdict({ refusal, effect }: Pick<PlotPreview, 'refusal' | 'effect'>): Verdict {
  if (refusal || !effect) {
    return refusal === 'PLOT_TAKEN' ? 'taken' : 'banned';
  }
  const has = (test: (n: number) => boolean) => SURROUNDINGS.some((key: keyof Effect) => test(effect[key]));
  return has((n) => n < 0) ? 'worse' : has((n) => n > 0) ? 'better' : 'plain';
}
