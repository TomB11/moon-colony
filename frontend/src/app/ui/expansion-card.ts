import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { CITY_HALL } from '../game/model';
import { TextKey, Texts } from '../game/texts';
import { Icon } from './icon';

/** The goal of the game: what is still missing before the dome can grow, and a word of advice. */
@Component({
  selector: 'mc-expansion-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.colony(); as colony) {
      <section class="caption" [class.calm]="!colony.stats.expansion && !store.expanding()">
        @if (store.expanding()) {
          <h2>{{ texts.get('expanding') }}</h2>
        } @else if (colony.stats.expansion; as goal) {
          <h2>{{ texts.get('expandTitle', { n: goal.to }) }}</h2>
          <ul>
            @for (need of needs(); track need.key) {
              <li [class.met]="need.met">
                <mc-icon [name]="need.met ? 'check' : 'missing'" />
                {{ texts.get(need.key, { have: need.have, n: need.n }) }}
              </li>
            }
          </ul>
          <button
            type="button"
            class="action main"
            [class.waiting]="!goal.ready"
            [disabled]="!goal.ready"
            (click)="store.expand()"
          >
            {{ texts.get('expand') }}
          </button>
          <p class="advice">{{ advice() }}</p>
        } @else {
          <h2>{{ texts.get('expandedTitle', { n: colony.grid }) }}</h2>
          <p>{{ texts.get(hallLevel() < 3 ? 'expandedText' : 'expandedDone') }}</p>
        }
      </section>
    }
  `,
  styles: `
    section {
      width: 286px;
      padding: 14px 15px 15px;
    }
    ul {
      margin: 8px 0 12px;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 2px 0;
    }
    li mc-icon {
      width: 18px;
      height: 18px;
      color: var(--text-soft);
    }
    li.met mc-icon {
      color: var(--good);
    }
    .action {
      width: 100%;
    }
    p {
      margin-top: 10px;
    }
    @media (max-width: 760px) {
      section {
        width: auto;
        padding: 8px 12px;
      }
      .calm,
      .waiting {
        display: none;
      }
      ul {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0 8px;
        margin: 4px 0 6px;
        font-size: 12px;
      }
      li {
        gap: 4px;
      }
      p {
        margin-top: 6px;
        font-size: 13px;
      }
    }
  `,
})
export class ExpansionCard {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);

  protected readonly hallLevel = computed(
    () => this.store.colony()?.buildings.find((b) => b.type === CITY_HALL)?.level ?? 1,
  );

  protected readonly needs = computed(() => {
    const colony = this.store.colony();
    const goal = colony?.stats.expansion;
    if (!goal) {
      return [];
    }
    const need = (key: TextKey, have: number, n: number, met: boolean) => ({
      key,
      have: this.texts.number(Math.min(have, n)),
      n: this.texts.number(n),
      met,
    });
    return [
      need('needColonists', colony.colonists, goal.colonists, goal.colonistsMet),
      need('needMorale', colony.stats.morale, goal.morale, goal.moraleMet),
      need('needDays', colony.daysWithoutShortage, goal.basicNeedsDays, goal.basicNeedsMet),
      need('needMoney', colony.money, goal.cost, goal.costMet),
    ];
  });

  protected readonly advice = computed(() => {
    const missing = this.store.mostMissing()[0];
    const type = missing && this.store.type(missing.type);
    return this.texts.get(this.adviceKey(), { name: type ? this.texts.name(type) : '' });
  });

  private adviceKey(): TextKey {
    const colony = this.store.colony()!;
    const { stats } = colony;
    const goal = stats.expansion!;
    if (stats.electricity.balance < 0) return 'adviceShortagePower';
    if (stats.water.balance < 0) return 'adviceShortageWater';
    if (goal.ready) return 'adviceReady';
    if (colony.buildings.length >= colony.grid ** 2) {
      const hall = colony.buildings.find((b) => b.type === CITY_HALL);
      return hall?.level === 1 ? 'adviceFullHall' : 'adviceFull';
    }
    if (this.store.mostMissing().length) return 'adviceMissing';
    if (stats.morale < 50) return 'adviceMorale';
    if (!goal.colonistsMet && stats.arrivalsStatus === 'NO_HOUSING') return 'adviceHousing';
    if (stats.net <= 0) return 'adviceMoney';
    if (!goal.moraleMet) return 'adviceMorale';
    return 'adviceWait';
  }
}
