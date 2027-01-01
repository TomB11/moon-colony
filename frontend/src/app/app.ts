import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameStore } from './game/game-store';
import { Texts } from './game/texts';
import { BuildMenu } from './ui/build-menu';
import { BuildingCard } from './ui/building-card';
import { ColonyMap } from './ui/colony-map';
import { ExpansionCard } from './ui/expansion-card';
import { Hud } from './ui/hud';
import { MissionCard } from './ui/mission-card';
import { NeedsCard } from './ui/needs-card';
import { StartMenu } from './ui/start-menu';

@Component({
  selector: 'mc-root',
  imports: [BuildMenu, BuildingCard, ColonyMap, ExpansionCard, Hud, MissionCard, NeedsCard, StartMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'escape()',
    '(document:visibilitychange)': 'store.scheduleDay()',
  },
  template: `
    <mc-colony-map />
    @if (!store.game()) {
      <!-- The notice below says what is going on. -->
    } @else if (store.menu()) {
      <mc-start-menu />
    } @else if (store.landing()) {
      <div class="opening">
        <button type="button" class="action caption" (click)="store.landingShown()">{{ texts.get('skip') }}</button>
      </div>
    } @else if (store.colony()) {
      <mc-hud />
      <aside>
        <mc-mission-card />
        <mc-expansion-card />
        <mc-needs-card />
      </aside>
      <aside class="right">
        <mc-building-card />
      </aside>
      <mc-build-menu />
    }
    <div class="notice" role="status">
      @if (store.news(); as news) {
        <p class="caption news">{{ texts.news(news) }}</p>
      }
      @if (store.offline()) {
        <div class="caption">
          <p>{{ texts.get('offline') }}</p>
          <button type="button" class="action main" (click)="store.reconnect()">{{ texts.get('retry') }}</button>
        </div>
      } @else if (!store.game()) {
        <p class="caption">{{ texts.get('loading') }}</p>
      } @else if (store.refusal(); as code) {
        <p class="caption">{{ texts.refusal(code) }}</p>
      }
    </div>
  `,
  styles: `
    mc-hud,
    aside,
    mc-build-menu,
    mc-start-menu {
      animation: appear 0.6s ease-out;
    }
    @keyframes appear {
      from {
        opacity: 0;
      }
    }
    .opening {
      position: absolute;
      inset: auto 0 0;
      display: flex;
      justify-content: end;
      padding: 28px 32px;
      pointer-events: none;
    }
    .opening button {
      pointer-events: auto;
    }
    aside {
      --top: 112px;
      position: absolute;
      top: var(--top);
      left: 16px;
      /* Long cards scroll instead of sliding under the building menu. */
      max-height: calc(100vh - var(--top) - 154px);
      overflow-y: auto;
    }
    aside.right {
      --top: 100px;
      right: 16px;
      left: auto;
    }
    .notice {
      position: absolute;
      bottom: 210px;
      left: 50%;
      width: max-content;
      max-width: min(440px, 92vw);
      transform: translateX(-50%);
    }
    .notice > * {
      padding: 12px 18px;
      font-weight: 500;
    }
    /* The mission card tells the news, unless it has stepped aside. */
    .notice .news {
      display: none;
      margin-bottom: 8px;
      background: var(--accent);
      color: var(--ink);
    }
    .notice .action {
      margin-top: 10px;
    }
    @media (max-width: 1300px) {
      aside,
      aside.right {
        --top: 150px;
      }
    }
    @media (max-width: 760px) {
      aside,
      aside.right {
        --top: 196px;
        right: 8px;
        left: 8px;
      }
      /* One card at a time: the goal steps aside while a building is being looked at. */
      :host:has(mc-building-card section) aside:not(.right) {
        display: none;
      }
      :host:has(mc-building-card section) .notice .news {
        display: block;
      }
      .notice {
        bottom: 170px;
      }
    }
  `,
})
export class App {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);

  constructor() {
    void this.store.start();
  }

  protected escape(): void {
    if (this.store.landing()) {
      this.store.landingShown();
    } else {
      this.store.chooseBlueprint(null);
    }
  }
}
