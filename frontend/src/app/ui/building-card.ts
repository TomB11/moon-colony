import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { GameStore } from '../game/game-store';
import { BuildingType, CITY_HALL, Plot } from '../game/model';
import { TextKey, Texts } from '../game/texts';
import { Icon, IconName } from './icon';

interface Effect {
  icon: IconName;
  label: TextKey;
  value: string;
  good: boolean;
  /** The figure after an upgrade. */
  next?: string;
}

const FIGURES = ['income', 'housing', 'electricity', 'water', 'morale'] as const;

/** What a building does: before it is built, or when the player picks one that already stands. */
@Component({
  selector: 'mc-building-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (type(); as type) {
      <section class="caption" [attr.aria-label]="texts.name(type)">
        <header>
          <h2>{{ texts.name(type) }}</h2>
          <button type="button" class="close" [attr.aria-label]="texts.get('close')" (click)="close()">
            <mc-icon name="close" />
          </button>
        </header>
        @if (standing(); as standing) {
          <p class="level">{{ texts.get('level', { n: standing.level, max: topLevel() }) }}</p>
        } @else {
          <p class="price">
            <mc-icon name="money" />{{ texts.get('cost') }} <strong>{{ texts.number(type.cost) }}</strong>
          </p>
        }
        <p class="heading">
          {{ upgradeCost() === null ? texts.get('eachDay') : texts.get('change', { n: standing()!.level + 1 }) }}
        </p>
        <ul>
          @for (effect of effects(); track effect.label) {
            <li>
              <mc-icon [name]="effect.icon" />
              <span>{{ texts.get(effect.label) }}</span>
              <strong [class.good]="effect.good" [class.bad]="!effect.good">{{ effect.value }}</strong>
              @if (effect.next) {
                <strong class="next" [class.good]="effect.good" [class.bad]="!effect.good">{{ effect.next }}</strong>
              }
            </li>
          }
        </ul>
        @if (warning(); as warning) {
          <p class="warning">{{ warning }}</p>
        }
        @if (standing(); as standing) {
          @if (upgradeCost(); as cost) {
            <button
              type="button"
              class="action main"
              [disabled]="cost > (store.colony()?.money ?? 0)"
              (click)="store.upgrade(standing)"
            >
              {{ texts.get('upgrade', { n: texts.number(cost) }) }}
            </button>
          } @else {
            <p>{{ texts.get('topLevel') }}</p>
          }
          @if (type.id === hall) {
            <p class="note">{{ texts.get('cityHallNote') }}</p>
          } @else {
            <button type="button" class="action" (click)="demolish(standing)">
              {{ sure() ? texts.get('demolishSure') : texts.get('demolish', { n: refund() }) }}
            </button>
          }
        } @else {
          <p>{{ texts.get('pickPlot') }}</p>
        }
      </section>
    }
  `,
  styles: `
    section {
      width: 286px;
      padding: 13px 15px 15px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: start;
      gap: 8px;
    }
    .close {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      margin: -5px -7px 0 0;
      border: 0;
      border-radius: 5px;
      background: none;
    }
    .close:hover {
      background: var(--raised-more);
    }
    ul {
      margin: 3px 0 10px;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 2px 0;
    }
    li span {
      flex: 1;
    }
    li mc-icon {
      width: 20px;
      height: 20px;
    }
    .good {
      color: var(--good);
    }
    .bad {
      color: var(--bad);
    }
    .warning {
      margin-bottom: 8px;
      padding: 7px 10px;
      border-radius: 5px;
      background: var(--bad-field);
    }
    .action {
      width: 100%;
      margin-top: 8px;
    }
    .price {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 4px;
    }
    .price mc-icon {
      width: 20px;
      height: 20px;
    }
    .price strong {
      margin-left: auto;
    }
    .heading {
      margin-top: 8px;
      font-size: 13px;
    }
    .next {
      min-width: 52px;
      padding: 0 7px;
      border-radius: 4px;
      background: var(--raised);
      text-align: right;
    }
    .note {
      margin-top: 10px;
    }
    @media (max-width: 760px) {
      section {
        width: auto;
      }
    }
  `,
})
export class BuildingCard {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);
  protected readonly hall = CITY_HALL;
  protected readonly sure = signal(false);

  protected readonly standing = computed(() => (this.store.blueprint() ? null : this.store.selectedBuilding()));

  protected readonly type = computed<BuildingType | null>(() => {
    const standing = this.standing();
    return this.store.blueprint() ?? (standing && this.store.type(standing.type)) ?? null;
  });

  protected readonly topLevel = computed(() => (this.type()?.upgradeCosts.length ?? 0) + 1);

  /** Null at the top level, and for a building that does not stand yet. */
  protected readonly upgradeCost = computed<number | null>(() => {
    const standing = this.standing();
    return (standing && this.type()?.upgradeCosts[standing.level - 1]) ?? null;
  });

  protected readonly effects = computed<Effect[]>(() => {
    const type = this.type();
    if (!type) {
      return [];
    }
    const level = this.standing()?.level ?? 1;
    return FIGURES.filter((key) => type[key] !== 0).map((key) => ({
      icon: key,
      label: key,
      value: this.texts.signed(type[key] * this.multiplier(level)),
      good: type[key] > 0,
      next: this.upgradeCost() === null ? undefined : this.texts.signed(type[key] * this.multiplier(level + 1)),
    }));
  });

  protected readonly refund = computed(() => {
    const type = this.type();
    const upgrades = type?.upgradeCosts.slice(0, (this.standing()?.level ?? 1) - 1) ?? [];
    const spent = upgrades.reduce((sum, cost) => sum + cost, type?.cost ?? 0);
    return this.texts.number(spent * (this.store.game()?.demolishRefund ?? 0));
  });

  /** The first thing that speaks against building or upgrading this now. */
  protected readonly warning = computed<string | null>(() => {
    const type = this.type();
    const colony = this.store.colony();
    const standing = this.standing();
    const cost = standing ? this.upgradeCost() : type?.cost;
    if (!type || !colony || cost == null) {
      return null;
    }
    if (cost > colony.money) {
      return this.texts.get('tooExpensive', { n: this.texts.number(Math.ceil(cost - colony.money)) });
    }
    const more = standing ? this.multiplier(standing.level + 1) - this.multiplier(standing.level) : 1;
    const missing = (['electricity', 'water'] as const)
      .filter((key) => type[key] < 0 && colony.stats[key].balance + type[key] * more < 0)
      .map((key) => this.texts.get(key).toLowerCase());
    return missing.length ? this.texts.get('causesShortage', { n: missing.join(', ') }) : null;
  });

  constructor() {
    effect(() => {
      this.store.selectedPlot();
      this.sure.set(false);
    });
  }

  private multiplier(level: number): number {
    return this.store.game()?.levelMultipliers[level - 1] ?? 1;
  }

  protected demolish(plot: Plot): void {
    if (this.sure()) {
      void this.store.demolish(plot);
    } else {
      this.sure.set(true);
    }
  }

  protected close(): void {
    this.store.chooseBlueprint(null);
  }
}
