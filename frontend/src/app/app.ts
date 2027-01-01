import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GameStore } from './game/game-store';
import { Texts } from './game/texts';
import { BuildMenu } from './ui/build-menu';
import { BuildingCard } from './ui/building-card';
import { ColonyMap } from './ui/colony-map';
import { ExpansionCard } from './ui/expansion-card';
import { Hud } from './ui/hud';

@Component({
  selector: 'mc-root',
  imports: [BuildMenu, BuildingCard, ColonyMap, ExpansionCard, Hud],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'store.chooseBlueprint(null)',
    '(document:visibilitychange)': 'store.scheduleDay()',
  },
  template: `
    <mc-colony-map />
    @if (store.colony()) {
      <mc-hud />
      <aside>
        <mc-expansion-card />
      </aside>
      <aside class="right">
        <mc-building-card />
      </aside>
      <mc-build-menu />
    }
    <div class="notice" role="status">
      @if (store.offline()) {
        <div class="caption">
          <p>{{ texts.get('offline') }}</p>
          <button type="button" class="action main" (click)="store.reconnect()">{{ texts.get('retry') }}</button>
        </div>
      } @else if (!store.colony()) {
        <p class="caption">{{ texts.get('loading') }}</p>
      } @else if (store.refusal(); as code) {
        <p class="caption">{{ texts.refusal(code) }}</p>
      }
    </div>
  `,
  styles: `
    aside {
      position: absolute;
      top: 112px;
      left: 16px;
    }
    aside.right {
      top: 100px;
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
    .notice .action {
      margin-top: 10px;
    }
    @media (max-width: 1300px) {
      aside,
      aside.right {
        top: 150px;
      }
    }
    @media (max-width: 760px) {
      aside,
      aside.right {
        top: 196px;
        right: 8px;
        left: 8px;
      }
      /* One card at a time: the goal steps aside while a building is being looked at. */
      :host:has(mc-building-card section) mc-expansion-card {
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
}
