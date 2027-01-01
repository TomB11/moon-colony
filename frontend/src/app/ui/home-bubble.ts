import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { BUBBLE_EVERY, BUBBLE_FOR, nextBubble } from '../game/bubbles';
import { GameStore } from '../game/game-store';
import { Plot, buildingAt, samePlot } from '../game/model';
import { Texts } from '../game/texts';
import { Portraits } from './portraits';

/** Once in a while, a bubble above one of the homes that shows what its people miss. */
@Component({
  selector: 'mc-home-bubble',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (missing().length) {
      <div #bubble class="bubble">
        @for (item of missing(); track item.id) {
          <figure>
            @if (portraits.all()[item.id]; as picture) {
              <img [src]="picture" alt="" width="62" height="42" />
            }
            <figcaption>{{ item.name }}</figcaption>
          </figure>
        }
      </div>
    }
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
    }
    .bubble {
      position: absolute;
      top: 0;
      left: 0;
      display: flex;
      gap: 8px;
      padding: 5px 9px 6px;
      border-radius: 12px;
      background: var(--text-main);
      color: var(--ink);
      font-size: 13px;
      font-weight: 600;
      line-height: 1.15;
      text-align: center;
      visibility: hidden;
      animation: appear 0.25s ease-out;
    }
    .bubble::after {
      content: '';
      position: absolute;
      bottom: -7px;
      left: calc(50% - 8px);
      border: 8px solid transparent;
      border-top-color: var(--text-main);
      border-bottom: 0;
    }
    figure {
      margin: 0;
    }
    img {
      display: block;
      margin: 0 auto;
    }
    @keyframes appear {
      from {
        opacity: 0;
      }
    }
  `,
})
export class HomeBubble {
  /** Where the roof of a building is on the screen, or null when it cannot be seen. */
  readonly anchor = input.required<(plot: Plot) => { x: number; y: number } | null>();

  private readonly store = inject(GameStore);
  private readonly texts = inject(Texts);
  protected readonly portraits = inject(Portraits);
  private readonly bubble = viewChild<ElementRef<HTMLElement>>('bubble');

  private readonly playing = computed(
    () => !!this.store.colony() && !this.store.menu() && !this.store.landing() && !this.store.expanding(),
  );
  private readonly plot = signal<Plot | null>(null);
  private last: Plot | null = null;

  /** Empty as soon as the home is gone, has what it wants, or tells it in its card. */
  protected readonly missing = computed(() => {
    const [plot, colony] = [this.plot(), this.store.colony()];
    if (!plot || !colony || !this.playing() || samePlot(plot, this.store.selectedPlot())) {
      return [];
    }
    return (buildingAt(colony, plot)?.home?.missing ?? []).map((id) => {
      const type = this.store.type(id);
      return { id, name: type ? this.texts.name(type) : id };
    });
  });

  constructor() {
    effect((onCleanup) => {
      if (!this.playing()) {
        return;
      }
      let hide: ReturnType<typeof setTimeout>;
      const show = setInterval(() => {
        this.next();
        hide = setTimeout(() => this.plot.set(null), BUBBLE_FOR);
      }, BUBBLE_EVERY);
      onCleanup(() => {
        clearInterval(show);
        clearTimeout(hide);
        untracked(() => this.plot.set(null));
      });
    });
    effect((onCleanup) => {
      const element = this.bubble()?.nativeElement;
      const plot = this.plot();
      if (!element || !plot) {
        return;
      }
      // The camera and the dome move, so the bubble follows its home in every frame.
      let frame = 0;
      const follow = () => {
        const at = this.anchor()(plot);
        element.style.visibility = at ? 'visible' : 'hidden';
        if (at) {
          element.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, calc(-100% - 10px))`;
        }
        frame = requestAnimationFrame(follow);
      };
      untracked(follow);
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }

  private next(): void {
    const open = this.store.selectedPlot();
    const others = (this.store.colony()?.buildings ?? []).filter((b) => !samePlot(b, open));
    const next = nextBubble(others, this.last);
    this.last = next ?? this.last;
    this.plot.set(next && { row: next.row, col: next.col });
  }
}
