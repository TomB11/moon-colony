import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { TextKey, Texts } from '../game/texts';
import { Amount } from './amount';
import { Icon, IconName } from './icon';
import { Stars } from './stars';

interface Gauge {
  icon: IconName;
  label: TextKey;
  /** A state, in white. */
  value?: string;
  /** A daily gain or loss, in colour, and what it is made of. */
  amount?: number;
  parts?: number[];
  detail?: string;
  /** From 0 to 1, drawn as a bar. */
  level?: number;
  bad?: boolean;
}

/** The figures at the top, with the clock. */
@Component({
  selector: 'mc-hud',
  imports: [Amount, Icon, Stars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hud.html',
  styleUrl: './hud.scss',
})
export class Hud {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);

  /** What is wrong with the money, if anything. */
  protected readonly alert = computed(() => {
    const stats = this.store.colony()?.stats;
    if (stats?.unpaid) {
      return this.texts.get('unpaid');
    }
    const days = stats?.moneyLastsDays ?? null;
    if (days === null) {
      return null;
    }
    return this.texts.get(days > 1 ? 'moneyLasts' : days === 1 ? 'moneyLastsOne' : 'moneyLastsNone', {
      n: this.texts.number(days),
    });
  });

  protected readonly gauges = computed<Gauge[]>(() => {
    const colony = this.store.colony();
    if (!colony) {
      return [];
    }
    const number = this.texts.number.bind(this.texts);
    const { stats } = colony;
    const supply = (icon: 'electricity' | 'water'): Gauge => ({
      icon,
      label: icon,
      amount: stats[icon].balance,
      detail: `${number(Math.ceil(stats[icon].used))} / ${number(stats[icon].produced)}`,
      level: stats[icon].produced ? stats[icon].used / stats[icon].produced : 1,
      bad: stats[icon].balance < 0,
    });
    return [
      { icon: 'money', label: 'money', value: number(colony.money) },
      { icon: 'income', label: 'net', amount: stats.net, parts: [stats.income, -stats.upkeep], bad: stats.net < 0 },
      {
        icon: 'colonists',
        label: 'colonists',
        value: number(colony.colonists),
        detail: `/ ${number(stats.housing)}`,
        bad: stats.arrivalsPerDay < 0,
      },
      supply('electricity'),
      supply('water'),
      {
        icon: 'morale',
        label: 'morale',
        value: number(stats.morale),
        detail: '/ 100',
        level: stats.morale / 100,
        bad: stats.morale < 50,
      },
    ];
  });
}
