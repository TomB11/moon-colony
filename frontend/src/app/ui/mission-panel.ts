import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { Progress } from '../game/model';
import { TextKey, Texts } from '../game/texts';
import { Amount } from './amount';
import { Icon } from './icon';

/** Goals that say nothing new beside the text of the mission are left out. */
const PROGRESS: Partial<Record<Progress['kind'], TextKey>> = {
  HAS: 'progressHas',
  COLONISTS: 'needColonists',
  MORALE: 'needMorale',
  CITY_HALL: 'progressLevel',
  STARS: 'progressStars',
  INCOME: 'progressIncome',
  SUPPLY: 'progressSupply',
  DAYS: 'progressDays',
};

/** What Earth asks for now and how far it is, in the middle of the screen. Money from Earth is celebrated here. */
@Component({
  selector: 'mc-mission-panel',
  imports: [Amount, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.colony(); as colony) {
      <section class="caption" [class.paid]="store.news()">
        <div role="status">
          @if (store.news(); as news) {
            @if (news.missions) {
              <p class="news">
                <mc-icon name="check" />{{ texts.missionsPaid(news.missions) }}
                @if (news.money) {
                  <mc-amount [value]="news.money" />
                }
              </p>
            }
            @if (news.emergency) {
              <p class="news">{{ texts.get('emergency') }} <mc-amount [value]="news.emergency" /></p>
            }
          }
        </div>
        @if (store.news()) {
          <!-- The next mission waits until the player has seen the reward. -->
        } @else if (colony.mission; as mission) {
          <p class="number">{{ texts.get('missionNumber', { n: mission.number, all: mission.of }) }}</p>
          <h2>{{ texts.mission(mission.id) }}</h2>
          @if (mission.reward) {
            <p class="reward">{{ texts.get('reward') }} <mc-amount [value]="mission.reward" /></p>
          }
          <div
            class="bar"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            [attr.aria-valuenow]="share()"
            [attr.aria-label]="texts.get('progress')"
          >
            <i [style.width.%]="share()"></i>
          </div>
          @if (progress().length) {
            <ul>
              @for (item of progress(); track item.key) {
                <li [class.met]="item.met"><mc-icon [name]="item.met ? 'check' : 'missing'" />{{ item.text }}</li>
              }
            </ul>
          }
        } @else {
          <h2>{{ texts.get('missionsDone') }}</h2>
        }
      </section>
    }
  `,
  styles: `
    section {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 2px 18px;
      width: min(540px, 100%);
      margin: 0 auto;
      padding: 10px 18px 12px;
      border: 2px solid var(--accent);
      background: var(--panel-solid);
      box-shadow: 0 6px 26px rgb(0 0 0 / 45%);
      pointer-events: auto;
    }
    [role='status'],
    .number,
    .bar,
    ul {
      grid-column: 1 / -1;
    }
    .number {
      color: var(--accent);
      font-size: 13px;
      font-weight: 600;
    }
    h2 {
      grid-column: 1;
      font-size: 22px;
    }
    .reward {
      grid-column: 2;
      align-self: center;
      white-space: nowrap;
    }
    .reward mc-amount {
      font-size: 20px;
    }
    .bar {
      height: 8px;
      margin-top: 6px;
      border-radius: 4px;
      background: var(--raised-more);
      overflow: hidden;
    }
    .bar i {
      display: block;
      height: 100%;
      border-radius: 4px;
      background: var(--accent);
      transition: width 0.4s;
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 18px;
      margin-top: 4px;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 14px;
    }
    li mc-icon {
      width: 17px;
      height: 17px;
      color: var(--text-soft);
    }
    li.met mc-icon {
      color: var(--good);
    }
    .paid {
      border-color: var(--good);
      animation: arrive 0.5s ease-out;
    }
    .news {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 5px 0;
      font-size: 20px;
      font-weight: 600;
    }
    .news mc-icon {
      color: var(--good);
    }
    .news mc-amount {
      font-size: 26px;
    }
    @keyframes arrive {
      from {
        transform: scale(0.85);
        opacity: 0;
      }
      60% {
        transform: scale(1.05);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .paid {
        animation: none;
      }
    }
    @media (max-width: 760px) {
      section {
        gap: 0 10px;
        padding: 5px 10px 6px;
      }
      .number {
        font-size: 11px;
        line-height: 1.2;
      }
      h2 {
        font-size: 15px;
      }
      .reward {
        font-size: 12px;
      }
      .reward mc-amount {
        font-size: 15px;
      }
      .bar {
        height: 5px;
        margin-top: 3px;
      }
      ul {
        gap: 0 10px;
        margin-top: 2px;
      }
      li {
        gap: 3px;
        font-size: 12px;
      }
      li mc-icon {
        width: 14px;
        height: 14px;
      }
      .news {
        gap: 7px;
        padding: 2px 0;
        font-size: 15px;
      }
      .news mc-amount {
        font-size: 18px;
      }
    }
  `,
})
export class MissionPanel {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);

  private readonly goals = computed(() => this.store.colony()?.mission?.progress ?? []);

  /** In percent. The exam is as far as its days; anything else is the average of its goals. */
  protected readonly share = computed(() => {
    const days = this.goals().filter((goal) => goal.kind === 'DAYS');
    const counted = days.length ? days : this.goals();
    const done = counted.reduce((sum, { have, need }) => sum + Math.min(Math.max(have / need, 0), 1), 0);
    return counted.length ? Math.floor((done / counted.length) * 100) : 0;
  });

  protected readonly progress = computed(() =>
    this.goals().flatMap(({ kind, have, need }) => {
      const key = PROGRESS[kind];
      const values = { have: this.texts.number(Math.min(have, need)), n: this.texts.number(need) };
      return key ? [{ key, met: have >= need, text: this.texts.get(key, values) }] : [];
    }),
  );
}
