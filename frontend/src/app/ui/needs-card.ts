import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { Texts } from '../game/texts';
import { Icon } from './icon';

/** How many homes have what they ask for, and what the others miss. */
@Component({
  selector: 'mc-needs-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.colony()?.stats?.homes; as homes) {
      <section class="caption" [class.calm]="!missing().length">
        @if (!homes.total) {
          <p>{{ texts.get('homesNone') }}</p>
        } @else {
          <h2>{{ texts.get('homesTitle', { n: homes.satisfied, all: homes.total }) }}</h2>
          <ul>
            @for (item of missing(); track item.type) {
              <li><mc-icon name="missing" />{{ texts.get('homesMissing', { name: item.name, n: item.homes }) }}</li>
            } @empty {
              <li class="met"><mc-icon name="check" />{{ texts.get('homesAllHappy') }}</li>
            }
          </ul>
        }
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
    li mc-icon {
      width: 18px;
      height: 18px;
      color: var(--bad);
    }
    li.met mc-icon {
      color: var(--good);
    }
    @media (max-width: 760px) {
      section {
        width: auto;
        margin-top: 6px;
        padding: 6px 12px;
      }
      /* Good news can wait where there is little room. */
      .calm {
        display: none;
      }
      h2 {
        font-size: 13px;
      }
      ul {
        display: flex;
        flex-wrap: wrap;
        gap: 0 12px;
        margin: 0;
        font-size: 12px;
      }
      li {
        gap: 4px;
      }
    }
  `,
})
export class NeedsCard {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);

  protected readonly missing = computed(() =>
    this.store.mostMissing().map((item) => {
      const type = this.store.type(item.type);
      return { ...item, name: type ? this.texts.name(type) : item.type };
    }),
  );
}
