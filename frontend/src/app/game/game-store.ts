import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { ColonyApi } from './colony-api';
import { BuildingType, Colony, Game, PlacedBuilding, Plot, buildingAt } from './model';

const STORAGE_KEY = 'moon-colony.colony-id';

/** The state of the game in the browser. Every change goes through the backend, one at a time. */
@Injectable({ providedIn: 'root' })
export class GameStore {
  private readonly api = inject(ColonyApi);

  readonly game = signal<Game | null>(null);
  readonly colony = signal<Colony | null>(null);
  readonly offline = signal(false);
  /** A refusal code from the backend, shown to the player for a moment. */
  readonly refusal = signal<string | null>(null);

  readonly speed = signal(1);
  /** True while the dome is growing; time stands still so the player can watch. */
  readonly expanding = signal(false);

  /** True while the start menu is open; time stands still. */
  readonly menu = signal(true);
  /** True while a new game opens with the landing; the first day starts after it. */
  readonly landing = signal(false);

  /** The building chosen in the menu, waiting for a plot. */
  readonly blueprint = signal<BuildingType | null>(null);
  readonly selectedPlot = signal<Plot | null>(null);

  readonly selectedBuilding = computed<PlacedBuilding | null>(() => {
    const colony = this.colony();
    const plot = this.selectedPlot();
    return (colony && plot && buildingAt(colony, plot)) ?? null;
  });

  private queue: Promise<unknown> = Promise.resolve();
  private clock?: ReturnType<typeof setTimeout>;
  private refusalTimer?: ReturnType<typeof setTimeout>;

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
    await this.change((id) => this.api.expand(id));
    if (this.colony()?.grid !== gridBefore) {
      this.expanding.set(true);
      this.scheduleDay();
    }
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

  private change(action: (id: string, colony: Colony) => Promise<Colony>): Promise<void> {
    return this.enqueue(async () => {
      const colony = this.colony();
      if (colony) {
        this.colony.set(await action(colony.id, colony));
      }
    });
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
