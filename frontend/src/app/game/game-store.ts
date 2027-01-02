import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ColonyApi } from './colony-api';
import {
  BuildingType,
  CITY_HALL,
  Colony,
  Game,
  PlacedBuilding,
  Plot,
  PlotPreview,
  buildingAt,
  samePlot,
} from './model';
import { reachTints } from './reach';

const STORAGE_KEY = 'moon-colony.colony-id';
/** How long money from Earth is celebrated, in milliseconds. */
const NEWS_TIME = 3000;

/** Money that has just come from Earth. Both kinds can come on one day. */
export interface News {
  /** How many missions were done at once, and the money for them. */
  missions: number;
  money: number;
  /** Zero when no emergency delivery came. */
  emergency: number;
}

/** The state of the game in the browser. Every change goes through the backend, one at a time. */
@Injectable({ providedIn: 'root' })
export class GameStore {
  private readonly api = inject(ColonyApi);

  readonly game = signal<Game | null>(null);
  readonly colony = signal<Colony | null>(null);
  readonly offline = signal(false);
  /** A refusal code from the backend, shown to the player for a moment. */
  readonly refusal = signal<string | null>(null);

  readonly news = signal<News | null>(null);

  readonly speed = signal(1);
  /** True while the dome is growing; time stands still so the player can watch. */
  readonly expanding = signal(false);

  /** True while the start menu is open; time stands still. */
  readonly menu = signal(true);
  /** True while a new game opens with the landing; the first day starts after it. */
  readonly landing = signal(false);

  /** True while the player is being told that the level is finished; time stands still. */
  readonly levelEnd = computed(() => {
    const finish = this.colony()?.finish;
    return !!finish && !finish.seen && !this.menu() && !this.landing();
  });

  /** The building chosen in the menu, waiting for a plot. */
  readonly blueprint = signal<BuildingType | null>(null);
  readonly selectedPlot = signal<Plot | null>(null);
  /** The plot under the mouse, the keyboard or the last touch. */
  readonly pointedPlot = signal<Plot | null>(null, { equal: samePlot });

  private readonly previews = signal<{ type: string; plots: PlotPreview[] } | null>(null);

  /** What the chosen building would do on each plot; empty until the server has answered. */
  readonly plotPreviews = computed<PlotPreview[]>(() => {
    const previews = this.previews();
    return previews && previews.type === this.blueprint()?.id ? previews.plots : [];
  });
  readonly pointedPreview = computed<PlotPreview | null>(() => {
    const plot = this.pointedPlot();
    return (plot && this.plotPreviews().find((p) => samePlot(p, plot))) ?? null;
  });

  readonly selectedBuilding = computed<PlacedBuilding | null>(() => {
    const colony = this.colony();
    const plot = this.selectedPlot();
    return (colony && plot && buildingAt(colony, plot)) ?? null;
  });

  /** The ground that the picked building changes, or that the chosen one would change on the pointed plot. */
  readonly reach = computed(() => {
    const [game, colony, blueprint] = [this.game(), this.colony(), this.blueprint()];
    if (!game || !colony) {
      return [];
    }
    if (blueprint) {
      const plot = this.pointedPreview();
      return plot && !plot.refusal ? reachTints(game, colony, plot, blueprint, 1, false) : [];
    }
    const building = this.selectedBuilding();
    const type = building && this.type(building.type);
    return type ? reachTints(game, colony, building, type, building.level, true) : [];
  });

  /** What the player can choose from under the present dome. */
  readonly buildable = computed<BuildingType[]>(() => {
    const grid = this.colony()?.grid ?? 0;
    return (this.game()?.buildings ?? []).filter((b) => b.id !== CITY_HALL && b.unlock <= grid);
  });

  /** Buildings that homes ask for in vain, the most wanted first. */
  readonly mostMissing = computed(() =>
    Object.entries(this.colony()?.stats.homes.missing ?? {})
      .map(([type, homes]) => ({ type, homes }))
      .sort((a, b) => b.homes - a.homes),
  );

  private queue: Promise<unknown> = Promise.resolve();
  private clock?: ReturnType<typeof setTimeout>;
  private refusalTimer?: ReturnType<typeof setTimeout>;
  private newsTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      const colony = this.colony();
      const blueprint = this.blueprint();
      if (colony && blueprint) {
        void this.loadPreviews(colony, blueprint.id);
      }
    });
  }

  type(id: string): BuildingType | undefined {
    return this.game()?.buildings.find((b) => b.id === id);
  }

  /** Loads the game and the saved colony, if there is one, and waits in the menu. */
  async start(): Promise<void> {
    await this.enqueue(async () => {
      const game = await this.api.game();
      const id = localStorage.getItem(STORAGE_KEY);
      this.colony.set(id ? await this.loadSaved(id) : null);
      this.game.set(game);
    });
  }

  /** Starts a new colony, which opens with the landing. */
  async newGame(): Promise<void> {
    await this.enqueue(async () => {
      const colony = await this.api.create();
      localStorage.setItem(STORAGE_KEY, colony.id);
      this.news.set(null);
      this.chooseBlueprint(null);
      this.expanding.set(false);
      this.speed.set(1);
      this.landing.set(true);
      this.menu.set(false);
      this.colony.set(colony);
    });
  }

  continueGame(): void {
    this.menu.set(false);
    this.scheduleDay();
  }

  openMenu(): void {
    this.chooseBlueprint(null);
    this.menu.set(true);
    this.scheduleDay();
  }

  setSpeed(speed: number): void {
    this.speed.set(speed);
    this.scheduleDay();
  }

  chooseBlueprint(type: BuildingType | null): void {
    this.blueprint.set(type);
    this.selectedPlot.set(null);
  }

  /** What a click on a plot means: build the chosen building there, or look at what stands there. */
  async usePlot(plot: Plot): Promise<void> {
    const blueprint = this.blueprint();
    if (!blueprint) {
      const colony = this.colony();
      this.selectedPlot.set(colony && buildingAt(colony, plot) ? plot : null);
      return;
    }
    await this.change((id) => this.api.build(id, blueprint.id, plot));
  }

  async upgrade(building: PlacedBuilding): Promise<void> {
    await this.change((id) => this.api.upgrade(id, building, building.level));
  }

  async demolish(plot: Plot): Promise<void> {
    await this.change((id) => this.api.demolish(id, plot));
    this.selectedPlot.set(null);
  }

  async expand(): Promise<void> {
    const gridBefore = this.colony()?.grid;
    this.chooseBlueprint(null);
    await this.change((id, colony) => this.api.expand(id, colony.grid));
    if (this.colony()?.grid !== gridBefore) {
      this.expanding.set(true);
      this.scheduleDay();
    }
  }

  async finishSeen(): Promise<void> {
    await this.change((id) => this.api.finishSeen(id));
    this.scheduleDay();
  }

  expansionShown(): void {
    this.expanding.set(false);
    this.scheduleDay();
  }

  landingShown(): void {
    this.landing.set(false);
    this.scheduleDay();
  }

  async reconnect(): Promise<void> {
    this.offline.set(false);
    await (this.game() ? this.nextDay() : this.start());
  }

  /** Starts the wait for the next day again, or stops it when time should stand still. Called whenever something changes how long it should be. */
  scheduleDay(): void {
    clearTimeout(this.clock);
    const game = this.game();
    if (
      !game ||
      !this.speed() ||
      this.offline() ||
      this.menu() ||
      this.expanding() ||
      this.landing() ||
      this.levelEnd() ||
      document.hidden
    ) {
      return;
    }
    this.clock = setTimeout(() => this.nextDay(), (game.secondsPerDay * 1000) / this.speed());
  }

  private async nextDay(): Promise<void> {
    await this.change((id, colony) => this.api.advanceDay(id, colony.day));
    this.scheduleDay();
  }

  private async loadPreviews(colony: Colony, type: string): Promise<void> {
    try {
      const plots = await this.api.plots(colony.id, type);
      if (this.colony() === colony) {
        this.previews.set({ type, plots });
      }
    } catch (error) {
      // The next day tells the player when the server is lost.
      if (!(error instanceof HttpErrorResponse)) {
        throw error;
      }
    }
  }

  private change(action: (id: string, colony: Colony) => Promise<Colony>): Promise<void> {
    return this.enqueue(async () => {
      const colony = this.colony();
      if (colony) {
        const next = await action(colony.id, colony);
        this.colony.set(next);
        this.tellNews(colony, next);
      }
    });
  }

  private tellNews(before: Colony, after: Colony): void {
    const paid = this.game()?.missions.slice(before.missionsDone, after.missionsDone) ?? [];
    const emergency = after.emergencyUsed && !before.emergencyUsed ? (this.game()?.emergency ?? 0) : 0;
    if (!paid.length && !emergency) {
      return;
    }
    const money = paid.reduce((sum, mission) => sum + mission.reward, 0);
    this.news.set({ missions: paid.length, money, emergency });
    clearTimeout(this.newsTimer);
    this.newsTimer = setTimeout(() => this.news.set(null), NEWS_TIME);
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const run = this.queue.then(task).catch((error: unknown) => this.failed(error));
    this.queue = run;
    return run;
  }

  private failed(error: unknown): void {
    if (!(error instanceof HttpErrorResponse)) {
      throw error;
    }
    if (error.status === 409) {
      this.refusal.set(error.error?.code ?? 'UNKNOWN');
      clearTimeout(this.refusalTimer);
      this.refusalTimer = setTimeout(() => this.refusal.set(null), 3500);
    } else {
      this.offline.set(true);
      this.scheduleDay();
    }
  }

  /** The saved colony, or null when the server no longer has it. */
  private async loadSaved(id: string): Promise<Colony | null> {
    try {
      return await this.api.load(id);
    } catch (error) {
      if (error instanceof HttpErrorResponse && (error.status === 404 || error.status === 400)) {
        return null;
      }
      throw error;
    }
  }
}
