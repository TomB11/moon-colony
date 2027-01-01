import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { MoraleParts } from '../game/model';
import { TextKey, Texts } from '../game/texts';
import { Icon } from './icon';

const PARTS: [keyof MoraleParts, TextKey][] = [
  ['base', 'partBase'],
  ['buildings', 'partBuildings'],
  ['surroundings', 'partSurroundings'],
  ['needs', 'partNeeds'],
  ['expectations', 'partExpectations'],
  ['shortage', 'partShortage'],
];

/** Which needs of the colonists are met, and what their morale is made of. */
@Component({
  selector: 'mc-needs-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.colony(); as colony) {
      <section class="caption">
        <h2>{{ texts.get('needsTitle') }}</h2>
        <ul>
          @for (need of colony.stats.needs; track need.id) {
            <li [class.met]="!need.moraleLoss">
              <mc-icon [name]="need.moraleLoss ? 'missing' : 'check'" />
              <span>{{ texts.need(need.id) }}</span>
              @if (colony.colonists < need.startsAt) {
                <small>{{ texts.get('startsAt', { n: need.startsAt }) }}</small>
              } @else {
                <small>{{ served(need.served, colony.colonists) }}</small>
              }
            </li>
          }
        </ul>
        <details>
          <summary>{{ texts.get('moraleTitle', { n: texts.number(colony.stats.morale) }) }}</summary>
          <ul>
            @for (part of parts(); track part.key) {
              <li>
                <span>{{ texts.get(part.key) }}</span>
                <strong [class.bad]="part.bad">{{ part.value }}</strong>
              </li>
            }
          </ul>
        </details>
      </section>
    }
  `,
  styles: `
    section {
      width: 286px;
      margin-top: 10px;
      padding: 12px 15px;
    }
    h2 {
      font-size: 16px;
    }
    ul {
      margin: 5px 0 6px;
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
      width: 18px;
      height: 18px;
      color: var(--bad);
    }
    li.met mc-icon {
      color: var(--good);
    }
    small {
      color: var(--text-soft);
      font-size: 13px;
    }
    summary {
      cursor: pointer;
    }
    details ul {
      margin-bottom: 0;
      font-size: 14px;
    }
    .bad {
      color: var(--bad);
    }
    @media (max-width: 760px) {
      section {
        width: auto;
        margin-top: 6px;
        padding: 6px 12px;
      }
      h2 {
        display: none;
      }
      section > ul {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0 12px;
        margin: 0;
        font-size: 12px;
      }
      li {
        gap: 4px;
      }
      small {
        font-size: 12px;
      }
      details {
        font-size: 13px;
      }
    }
  `,
})
export class NeedsCard {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);

  protected readonly parts = computed(() => {
    const parts = this.store.colony()?.stats.moraleParts;
    return PARTS.flatMap(([part, key]) => {
      const amount = parts?.[part] ?? 0;
      return amount
        ? [{ key, value: part === 'base' ? this.texts.number(amount) : this.texts.signed(amount), bad: amount < 0 }]
        : [];
    });
  });

  protected served(places: number, colonists: number): string {
    return this.texts.get('servedOf', {
      n: this.texts.number(Math.min(places, colonists)),
      all: this.texts.number(colonists),
    });
  }
}
