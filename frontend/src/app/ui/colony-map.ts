import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { GameStore } from '../game/game-store';
import { Plot, buildingAt, samePlot } from '../game/model';
import { verdict } from '../game/verdict';
import { Texts } from '../game/texts';
import { MoonScene } from '../scene/moon-scene';
import { HomeBubble } from './home-bubble';

/** The 3D colony. Passes the state to the scene, and clicks and keys back to the game. */
@Component({
  selector: 'mc-colony-map',
  imports: [HomeBubble],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (broken()) {
      <p class="caption broken">{{ texts.get('noWebgl') }}</p>
    }
    <canvas
      #canvas
      tabindex="0"
      role="application"
      [attr.aria-label]="texts.get('mapLabel')"
      [class.building]="store.blueprint()"
      (keydown)="key($event)"
    ></canvas>
    <mc-home-bubble [anchor]="anchor" />
    <span class="visually-hidden" aria-live="polite">{{ spoken() }}</span>
  `,
  styles: `
    :host,
    canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    canvas {
      display: block;
      cursor: grab;
      touch-action: none;
    }
    canvas:active {
      cursor: grabbing;
    }
    canvas.building {
      cursor: crosshair;
    }
    canvas:focus-visible {
      outline-offset: -4px;
    }
    .broken {
      position: absolute;
      z-index: 1;
      top: 40%;
      left: 50%;
      width: min(420px, 90%);
      padding: 18px 20px;
      transform: translate(-50%, -50%);
    }
  `,
})
export class ColonyMap {
  protected readonly store = inject(GameStore);
  protected readonly texts = inject(Texts);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  protected readonly broken = signal(false);
  private readonly scene = signal<MoonScene | null>(null);
  protected readonly anchor = (plot: Plot) => this.scene()?.anchor(plot) ?? null;
  private readonly keyboardUsed = signal(false);

  protected readonly spoken = computed(() => {
    const plot = this.store.pointedPlot();
    const colony = this.store.colony();
    if (!plot || !colony || !this.keyboardUsed()) {
      return '';
    }
    const building = buildingAt(colony, plot);
    const type = building && this.store.type(building.type);
    const refused = this.store.pointedPreview()?.refusal;
    const what = type ? this.texts.name(type) : refused ? this.texts.refusal(refused) : this.texts.get('freePlot');
    return `${what}, ${plot.row}, ${plot.col}`;
  });

  constructor() {
    afterNextRender(() => {
      try {
        this.scene.set(
          new MoonScene(this.canvas().nativeElement, {
            hover: (plot) => {
              this.keyboardUsed.set(false);
              this.store.pointedPlot.set(plot);
            },
            use: (plot, touch) => this.press(plot, touch),
          }),
        );
      } catch {
        this.broken.set(true);
      }
    });
    inject(DestroyRef).onDestroy(() => this.scene()?.dispose());

    effect(() => {
      const scene = this.scene();
      if (this.store.game()) {
        scene?.showMenu(this.store.menu(), !this.store.colony());
      }
    });
    effect(() => {
      const colony = this.store.colony();
      if (colony && !this.store.landing()) {
        const powered = colony.stats.electricity.balance >= 0;
        this.scene()?.showColony(colony.buildings, colony.colonists, colony.grid, powered);
      }
    });
    effect(() => {
      const colony = this.store.colony();
      const blueprint = this.store.blueprint();
      const watching = this.store.landing() || this.store.menu();
      const plot = watching ? null : (this.store.pointedPlot() ?? (blueprint ? null : this.store.selectedPlot()));
      const free = !!colony && !!plot && !buildingAt(colony, plot) && !this.store.pointedPreview()?.refusal;
      const allowed = free && !!blueprint && colony.money >= blueprint.cost;
      this.scene()?.showCursor(plot, blueprint?.id ?? null, allowed);
    });
    effect(() => this.scene()?.tintPlots(this.store.plotPreviews().map((p) => ({ ...p, verdict: verdict(p) }))));
    effect(() => this.scene()?.setPace(this.store.menu() ? 1 : this.store.levelEnd() ? 0 : this.store.speed()));
    effect(() => this.scene()?.showReach(this.store.reach()));
    effect(() => {
      const scene = this.scene();
      if (!this.store.landing()) {
        return;
      }
      if (this.broken() || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.store.landingShown();
      } else {
        scene?.land(untracked(this.store.colony)!.grid, () => this.store.landingShown());
      }
    });
    effect(() => {
      if (this.store.expanding() && this.broken()) {
        this.store.expansionShown();
      } else if (this.store.expanding()) {
        this.scene()?.growDome(this.store.colony()!.grid, () => this.store.expansionShown());
      }
    });
  }

  /** A finger cannot hover, so its first tap shows what the building would do there and the second one builds. */
  private press(plot: Plot, touch: boolean): void {
    const again = samePlot(this.store.pointedPlot(), plot);
    this.keyboardUsed.set(false);
    this.store.pointedPlot.set(plot);
    if (!touch || !this.store.blueprint() || again) {
      this.use(plot);
    }
  }

  private use(plot: Plot): void {
    if (!this.store.expanding() && !this.store.landing() && !this.store.menu()) {
      void this.store.usePlot(plot);
    }
  }

  protected key(event: KeyboardEvent): void {
    const steps: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const plot = this.store.pointedPlot() ?? { row: 0, col: 0 };
    const step = steps[event.key];
    if (step) {
      const reach = ((this.store.colony()?.grid ?? 1) - 1) / 2;
      const keep = (n: number) => Math.max(-reach, Math.min(reach, n));
      this.keyboardUsed.set(true);
      this.store.pointedPlot.set({ row: keep(plot.row + step[0]), col: keep(plot.col + step[1]) });
    } else if (event.key === 'Enter' || event.key === ' ') {
      this.use(plot);
    } else {
      return;
    }
    event.preventDefault();
  }
}
