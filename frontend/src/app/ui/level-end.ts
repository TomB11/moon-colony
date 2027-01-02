import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { GameStore } from '../game/game-store';
import { Texts } from '../game/texts';
import { Amount } from './amount';
import { Stars } from './stars';

/** Shown once, when the last mission is done. The player leaves it only by choosing what comes next. */
@Component({
  selector: 'mc-level-end',
  imports: [Amount, Stars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.colony(); as colony) {
      <section class="caption" role="dialog" aria-modal="true" aria-labelledby="level-end" tabindex="-1">
        <h2 id="level-end">{{ texts.get('levelDone') }}</h2>
        <mc-stars [count]="colony.finish?.stars ?? 0" [of]="3" />
        <p>{{ texts.get('levelDoneText') }}</p>
        <dl>
          <div>
            <dt>{{ texts.get('finishedDay') }}</dt>
            <dd>{{ texts.number(colony.finish?.day ?? colony.day) }}</dd>
          </div>
          <div>
            <dt>{{ texts.get('colonists') }}</dt>
            <dd>{{ texts.number(colony.colonists) }}</dd>
          </div>
          <div>
            <dt>{{ texts.get('morale') }}</dt>
            <dd>{{ texts.number(colony.stats.morale) }}</dd>
          </div>
          <div>
            <dt>{{ texts.get('net') }}</dt>
            <dd><mc-amount [value]="colony.stats.net" /></dd>
          </div>
        </dl>
        <p class="soft">{{ limits() }}</p>
        <p class="soft">{{ texts.get('levelNext') }}</p>
        @if (sure()) {
          <p role="alert">{{ texts.get('newGameSure') }}</p>
          <div class="choices">
            <button type="button" class="action main" (click)="store.newGame()">{{ texts.get('yes') }}</button>
            <button type="button" class="action" (click)="sure.set(false)">{{ texts.get('no') }}</button>
          </div>
        } @else {
          <div class="choices">
            <button type="button" class="action main" (click)="store.finishSeen()">{{ texts.get('playOn') }}</button>
            <button type="button" class="action" (click)="sure.set(true)">{{ texts.get('newGame') }}</button>
          </div>
        }
      </section>
    }
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      padding: 16px;
      overflow-y: auto;
      background: rgb(0 0 0 / 55%);
    }
    section {
      display: grid;
      justify-items: center;
      gap: 10px;
      width: min(480px, 100%);
      padding: 24px 28px 26px;
      border: 2px solid var(--accent);
      background: var(--panel-solid);
      text-align: center;
      animation: arrive 0.5s ease-out;
    }
    section:focus {
      outline: none;
    }
    h2 {
      font-size: 32px;
    }
    mc-stars {
      zoom: 2.2;
    }
    dl {
      display: grid;
      grid-template-columns: repeat(4, auto);
      gap: 6px 24px;
      margin: 6px 0;
    }
    dl div {
      display: flex;
      flex-direction: column;
    }
    dt {
      color: var(--text-soft);
      font-size: 13px;
    }
    dd {
      margin: 0;
      font-size: 24px;
      font-weight: 600;
    }
    .soft {
      color: var(--text-soft);
      font-size: 14px;
    }
    .choices {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      margin-top: 8px;
    }
    .action {
      min-width: 150px;
    }
    @keyframes arrive {
      from {
        transform: scale(0.9);
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      section {
        animation: none;
      }
    }
    @media (max-width: 760px) {
      section {
        padding: 18px 16px 20px;
      }
      h2 {
        font-size: 26px;
      }
      dl {
        grid-template-columns: 1fr 1fr;
      }
    }
  `,
})
export class LevelEnd {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);
  protected readonly sure = signal(false);

  protected readonly limits = computed(() => {
    const level = this.store.game()?.level;
    return this.texts.get('starLimits', {
      three: this.texts.number(level?.threeStarsDay ?? 0),
      two: this.texts.number(level?.twoStarsDay ?? 0),
    });
  });

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const before = document.activeElement;
    afterNextRender(() => element.querySelector<HTMLElement>('[role=dialog]')?.focus());
    // The rest of the page can take the focus again only after it stops being inert.
    inject(DestroyRef).onDestroy(() => setTimeout(() => before instanceof HTMLElement && before.focus()));
  }
}
