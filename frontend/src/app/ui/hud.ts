import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GameStore } from '../game/game-store';
import { TextKey, Texts } from '../game/texts';
import { Icon, IconName } from './icon';

interface Gauge {
  icon: IconName;
  label: TextKey;
  value: string;
  detail?: string;
  /** From 0 to 1, drawn as a bar. */
  level?: number;
  bad?: boolean;
}

/** The figures at the top, with the clock. */
@Component({
  selector: 'mc-hud',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hud.html',
  styleUrl: './hud.scss',
})
export class Hud {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);
  protected readonly askingNew = signal(false);

  protected readonly gauges = computed<Gauge[]>(() => {
    const colony = this.store.colony();
    if (!colony) {
      return [];
    }
    const { number, signed } = {
      number: this.texts.number.bind(this.texts),
      signed: this.texts.signed.bind(this.texts),
    };
    const { stats } = colony;
    const supply = (icon: 'electricity' | 'water'): Gauge => ({
      icon,
      label: icon,
      value: signed(stats[icon].balance),
      detail: `${number(Math.ceil(stats[icon].used))} / ${number(stats[icon].produced)}`,
      level: stats[icon].produced ? stats[icon].used / stats[icon].produced : 1,
      bad: stats[icon].balance < 0,
    });
    return [
      { icon: 'money', label: 'money', value: number(colony.money) },
      { icon: 'income', label: 'income', value: signed(stats.income), bad: stats.shortage && stats.miningIncome > 0 },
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

  protected startAgain(): void {
    this.askingNew.set(false);
    void this.store.newColony();
  }

  protected switchLanguage(): void {
    this.texts.language.update((l) => (l === 'sk' ? 'en' : 'sk'));
  }
}
