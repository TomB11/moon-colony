import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameStore } from './game/game-store';
import { Texts } from './game/texts';
import { BuildMenu } from './ui/build-menu';
import { BuildingCard } from './ui/building-card';
import { ColonyMap } from './ui/colony-map';
import { ExpansionCard } from './ui/expansion-card';
import { Hud } from './ui/hud';
import { LevelEnd } from './ui/level-end';
import { MissionPanel } from './ui/mission-panel';
import { NeedsCard } from './ui/needs-card';
import { StartMenu } from './ui/start-menu';

@Component({
  selector: 'mc-root',
  imports: [BuildMenu, BuildingCard, ColonyMap, ExpansionCard, Hud, LevelEnd, MissionPanel, NeedsCard, StartMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'escape()',
    '(document:visibilitychange)': 'store.scheduleDay()',
  },
  template: `
    <mc-colony-map [attr.inert]="store.levelEnd() ? '' : null" />
    @if (!store.game()) {
      <!-- The notice below says what is going on. -->
    } @else if (store.menu()) {
      <mc-start-menu />
    } @else if (store.landing()) {
      <div class="opening">
        <button type="button" class="action caption" (click)="store.landingShown()">{{ texts.get('skip') }}</button>
      </div>
    } @else if (store.colony()) {
      <div class="screen" [attr.inert]="store.levelEnd() ? '' : null">
        <mc-hud />
        <mc-mission-panel />
        <aside>
          <mc-expansion-card />
          <mc-needs-card />
        </aside>
        <aside class="right">
          <mc-building-card />
        </aside>
      </div>
      <mc-build-menu [attr.inert]="store.levelEnd() ? '' : null" />
      @if (store.levelEnd()) {
        <mc-level-end />
      }
    }
    <div class="notice" role="status">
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
    .screen,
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
    /* The figures on top, the mission in the middle under them, and the cards on both sides of it. */
    .screen {
      position: absolute;
      inset: 0 0 154px;
      display: grid;
      grid-template: auto minmax(0, 1fr) / 302px minmax(0, 1fr) 302px;
      column-gap: 16px;
      pointer-events: none;
    }
    mc-hud {
      grid-column: 1 / -1;
    }
    mc-mission-panel {
      grid-area: 2 / 2;
      align-self: start;
    }
    /* Long cards scroll instead of sliding under the building menu. */
    aside {
      grid-area: 2 / 1;
      align-self: start;
      max-height: 100%;
      margin-left: 16px;
      overflow-y: auto;
    }
    aside.right {
      grid-column: 3;
      margin: 0 16px 0 0;
    }
    aside > * {
      pointer-events: auto;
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
    .notice .action {
      margin-top: 10px;
    }
    @media (max-width: 760px) {
      .screen {
        grid-template: auto auto minmax(0, 1fr) / minmax(0, 1fr);
        row-gap: 6px;
      }
      mc-mission-panel {
        grid-area: 2 / 1;
        margin: 0 8px;
      }
      aside,
      aside.right {
        grid-area: 3 / 1;
        margin: 0 8px;
      }
      /* One card at a time: the goal steps aside while a building is being looked at. */
      :host:has(mc-building-card section) aside:not(.right) {
        display: none;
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
