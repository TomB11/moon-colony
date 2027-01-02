import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GameStore } from '../game/game-store';
import { Texts } from '../game/texts';
import { Stars } from './stars';

/** The first screen: continue the saved colony or start a new game. */
@Component({
  selector: 'mc-start-menu',
  imports: [Stars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <h1>Moon Colony</h1>
      <p class="level">
        {{ texts.get('levelName') }}
        @if (store.colony()?.finish; as finish) {
          <mc-stars [count]="finish.stars" [of]="3" />
        }
      </p>
      <p class="tagline">{{ texts.get('tagline') }}</p>
      @if (sure()) {
        <div class="caption ask" role="alertdialog" [attr.aria-label]="texts.get('newGame')">
          <p>{{ texts.get('newGameSure') }}</p>
          <button type="button" class="action main" (click)="store.newGame()">{{ texts.get('yes') }}</button>
          <button type="button" class="action" (click)="sure.set(false)">{{ texts.get('no') }}</button>
        </div>
      } @else {
        @if (store.colony(); as colony) {
          <button type="button" class="action main" (click)="store.continueGame()">
            {{ texts.get('continueGame') }}
            <small>{{
              texts.get('savedColony', { day: texts.number(colony.day), n: texts.number(colony.colonists) })
            }}</small>
          </button>
          <button type="button" class="action glass" (click)="sure.set(true)">{{ texts.get('newGame') }}</button>
        } @else {
          <button type="button" class="action main" (click)="store.newGame()">{{ texts.get('newGame') }}</button>
        }
        <button
          type="button"
          class="action glass"
          [attr.lang]="texts.language() === 'sk' ? 'en' : 'sk'"
          (click)="texts.switchLanguage()"
        >
          {{ texts.language() === 'sk' ? 'English' : 'Slovensky' }}
        </button>
      }
    </main>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      padding: clamp(20px, 7vw, 110px);
      background: linear-gradient(90deg, rgb(0 0 0 / 62%), transparent 62%);
      pointer-events: none;
    }
    main {
      display: grid;
      gap: 10px;
      width: min(300px, 100%);
      pointer-events: auto;
    }
    h1 {
      font-size: clamp(44px, 7vw, 76px);
      font-weight: 600;
      line-height: 0.95;
      white-space: nowrap;
    }
    .level {
      color: var(--accent);
      font-size: 22px;
      font-weight: 600;
    }
    .tagline {
      margin-bottom: 18px;
      font-size: 18px;
      white-space: nowrap;
    }
    .action {
      min-height: 52px;
      font-size: 17px;
      text-align: left;
    }
    .action small {
      display: block;
      font-size: 14px;
      font-weight: 500;
    }
    .glass {
      background: var(--panel);
    }
    .glass:hover:not(:disabled) {
      background: var(--panel-solid);
    }
    .ask {
      display: grid;
      gap: 10px;
      padding: 16px;
    }
    @media (max-width: 760px) {
      :host {
        align-items: end;
        background: linear-gradient(0deg, rgb(0 0 0 / 75%), transparent 75%);
      }
      main {
        width: 100%;
      }
    }
  `,
})
export class StartMenu {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);
  /** Asking before a new game closes the saved colony. */
  protected readonly sure = signal(false);
}
