import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { Progress } from '../game/model';
import { TextKey, Texts } from '../game/texts';
import { Icon } from './icon';

/** Goals that say nothing new beside the text of the mission are left out. */
const PROGRESS: Partial<Record<Progress['kind'], TextKey>> = {
  HAS: 'progressHas',
  COLONISTS: 'needColonists',
  MORALE: 'needMorale',
  CITY_HALL: 'progressLevel',
  STARS: 'progressStars',
};

/** What Earth asks for now, and the money it pays. */
@Component({
  selector: 'mc-mission-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.colony(); as colony) {
      <section class="caption">
        @if (colony.mission; as mission) {
          <p class="number">{{ texts.get('missionNumber', { n: mission.number, all: mission.of }) }}</p>
          <h2>{{ texts.mission(mission.id) }}</h2>
          @if (progress().length) {
            <ul>
              @for (item of progress(); track item.key) {
                <li [class.met]="item.met"><mc-icon [name]="item.met ? 'check' : 'missing'" />{{ item.text }}</li>
              }
            </ul>
          }
          <p class="reward">
            {{ texts.get('reward') }} <mc-icon name="money" /><strong>{{ texts.number(mission.reward) }}</strong>
          </p>
        } @else {
          <h2>{{ texts.get('missionsDone') }}</h2>
        }
        <div role="status">
          @if (news(); as news) {
            <p class="news">{{ news }}</p>
          }
        </div>
      </section>
    }
  `,
  styles: `
    section {
      width: 286px;
      margin-bottom: 10px;
      padding: 12px 15px 13px;
      border-left: 3px solid var(--accent);
    }
    .number {
      color: var(--text-soft);
      font-size: 13px;
    }
    ul {
      margin: 5px 0 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 1px 0;
    }
    li mc-icon {
      width: 18px;
      height: 18px;
      color: var(--text-soft);
    }
    li.met mc-icon {
      color: var(--good);
    }
    .reward {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 6px;
    }
    .reward mc-icon {
      width: 18px;
      height: 18px;
      color: var(--accent);
    }
    .news {
      margin-top: 9px;
      padding: 7px 10px;
      border-radius: 5px;
      background: var(--accent);
      color: var(--ink);
      font-weight: 600;
      animation: arrive 0.4s ease-out;
    }
    @keyframes arrive {
      from {
        opacity: 0;
        transform: translateY(-6px);
      }
    }
    @media (max-width: 760px) {
      section {
        display: grid;
        grid-template-columns: 1fr auto;
        width: auto;
        margin-bottom: 6px;
        padding: 6px 12px;
      }
      h2 {
        grid-column: 1;
        font-size: 15px;
      }
      .reward {
        grid-row: 1;
        grid-column: 2;
        margin: 0;
        font-size: 13px;
      }
      ul {
        display: flex;
        grid-column: 1 / -1;
        gap: 0 12px;
        margin: 0;
        font-size: 12px;
      }
      li {
        gap: 4px;
      }
      [role='status'] {
        grid-column: 1 / -1;
      }
      .news {
        margin-top: 4px;
        padding: 4px 8px;
        font-size: 13px;
      }
    }
  `,
})
export class MissionCard {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);

  protected readonly progress = computed(() =>
    (this.store.colony()?.mission?.progress ?? []).flatMap(({ kind, have, need }) => {
      const key = PROGRESS[kind];
      const values = { have: this.texts.number(Math.min(have, need)), n: this.texts.number(need) };
      return key ? [{ key, met: have >= need, text: this.texts.get(key, values) }] : [];
    }),
  );

  protected readonly news = computed(() => {
    const news = this.store.news();
    if (!news) {
      return null;
    }
    const n = this.texts.number(news.money);
    if (news.kind === 'emergency') {
      return this.texts.get('emergency', { n });
    }
    return news.missions > 1
      ? this.texts.get('missionsPaid', { n, missions: news.missions })
      : this.texts.get('missionPaid', { n });
  });
}
