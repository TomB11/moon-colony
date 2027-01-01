import { NeighbourChange, PlotPreview } from './model';

export type Verdict = 'better' | 'worse' | 'plain' | 'banned' | 'taken';

/** More than zero when a neighbour would be better off. */
function gain(n: NeighbourChange): number {
  return (n.moraleTo ?? 0) - (n.moraleFrom ?? 0) + (n.starsTo ?? 0) - (n.starsFrom ?? 0);
}

/** How good a plot is for the chosen building. One bad neighbour outweighs the good ones. */
export function verdict({ refusal, effect, home, stars, neighbours }: PlotPreview): Verdict {
  if (refusal || !effect) {
    return refusal === 'PLOT_TAKEN' ? 'taken' : 'banned';
  }
  if (effect.dustOnSolar < 0 || home?.industry || stars?.industry || neighbours.some((n) => gain(n) < 0)) {
    return 'worse';
  }
  const pleased = !!home && home.missing.length < home.wants.length;
  const good = effect.industryTogether > 0 || pleased || (stars?.count ?? 0) >= 3;
  return good || neighbours.some((n) => gain(n) > 0) ? 'better' : 'plain';
}
