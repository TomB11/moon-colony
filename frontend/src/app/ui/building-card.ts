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
}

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
        <ul>
          @for (effect of effects(); track effect.label) {
            <li>
              <mc-icon [name]="effect.icon" />
              <span>{{ texts.get(effect.label) }}</span>
              <strong [class.good]="effect.good" [class.bad]="!effect.good">{{ effect.value }}</strong>
            </li>
          }
        </ul>
        @if (store.blueprint()) {
          @if (warning(); as warning) {
            <p class="warning">{{ warning }}</p>
          }
          <p>{{ texts.get('pickPlot') }}</p>
        } @else if (type.id === hall) {
          <p>{{ texts.get('cityHallNote') }}</p>
        } @else if (store.selectedPlot(); as plot) {
          <button type="button" class="action" (click)="demolish(plot)">
            {{ sure() ? texts.get('demolishSure') : texts.get('demolish', { n: refund() }) }}
          </button>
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
      border-radius: 9px;
      background: none;
    }
    .close:hover {
      background: var(--caption-deep);
    }
    ul {
      margin: 7px 0 10px;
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
      color: #0b6b61;
    }
    .bad {
      color: var(--red);
    }
    .warning {
      margin-bottom: 8px;
      padding: 7px 10px;
      border-radius: 9px;
      background: #ffd3d3;
    }
    .action {
      width: 100%;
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

  protected readonly type = computed<BuildingType | null>(() => {
    const standing = this.store.selectedBuilding();
    return this.store.blueprint() ?? (standing && this.store.type(standing.type)) ?? null;
  });

  protected readonly effects = computed<Effect[]>(() => {
    const type = this.type();
    if (!type) {
      return [];
    }
    return (['income', 'housing', 'electricity', 'water', 'morale'] as const)
      .filter((key) => type[key] !== 0)
      .map((key) => ({ icon: key, label: key, value: this.texts.signed(type[key]), good: type[key] > 0 }));
  });

  protected readonly refund = computed(() =>
    this.texts.number((this.type()?.cost ?? 0) * (this.store.game()?.demolishRefund ?? 0)),
  );

  /** The first thing that speaks against building this now. */
  protected readonly warning = computed<string | null>(() => {
    const type = this.store.blueprint();
    const colony = this.store.colony();
    if (!type || !colony) {
      return null;
    }
    if (type.cost > colony.money) {
      return this.texts.get('tooExpensive', { n: this.texts.number(Math.ceil(type.cost - colony.money)) });
    }
    const missing = (['electricity', 'water'] as const)
      .filter((key) => type[key] < 0 && colony.stats[key].balance + type[key] < 0)
      .map((key) => this.texts.get(key).toLowerCase());
    return missing.length ? this.texts.get('causesShortage', { n: missing.join(', ') }) : null;
  });

  constructor() {
    effect(() => {
      this.store.selectedPlot();
      this.sure.set(false);
    });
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
