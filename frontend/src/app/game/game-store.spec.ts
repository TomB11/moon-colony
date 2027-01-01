import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Box3, Mesh, Object3D, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBuilding } from '../scene/building-models';
import { createCityHall } from '../scene/city-hall';
import { FLATTEN, PLOT_SIZE, domeRadius } from '../scene/dome';
import { CLEAR_GROUND } from '../scene/moon';
import { ColonyApi } from './colony-api';
import { GameStore } from './game-store';
import { BuildingType, Colony, Effect, Game, PlotPreview } from './model';
import { verdict } from './verdict';

const SHOP = { id: 'shop', cost: 250 } as BuildingType;
const GAME = { secondsPerDay: 5, speeds: [0, 1, 2, 4], buildings: [SHOP] } as unknown as Game;
const colony = (day: number, more: Partial<Colony> = {}) =>
  ({ id: 'moon', day, grid: 5, buildings: [{ type: 'city_hall', row: 0, col: 0 }], ...more }) as Colony;
const refusal = (status: number, code?: string) => new HttpErrorResponse({ status, error: { code } });

describe('GameStore', () => {
  const api = {
    game: vi.fn(async () => GAME),
    create: vi.fn(async () => colony(0)),
    load: vi.fn(async (_id: string) => colony(7)),
    advanceDay: vi.fn(async (_id: string, day: number) => colony(day + 1)),
    plots: vi.fn(async (): Promise<PlotPreview[]> => []),
    build: vi.fn(async () => colony(0)),
    demolish: vi.fn(async () => colony(0)),
    expand: vi.fn(async () => colony(0, { grid: 7 })),
  };
  let store: GameStore;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [{ provide: ColonyApi, useValue: api }] });
    store = TestBed.inject(GameStore);
  });
  /** A new game whose landing has been watched. */
  const startPlaying = async () => {
    await store.start();
    await store.newGame();
    store.landingShown();
  };
  afterEach(() => vi.useRealTimers());

  it('waits in the menu with the saved colony, and without one when it is gone', async () => {
    localStorage.setItem('moon-colony.colony-id', 'moon');
    await store.start();
    expect(store.menu()).toBe(true);
    expect(store.colony()?.day).toBe(7);

    api.load.mockRejectedValueOnce(refusal(404));
    await store.start();
    expect(store.colony()).toBeNull();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('runs days at the chosen speed and stops on pause', async () => {
    await startPlaying();
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.colony()?.day).toBe(1);
    store.setSpeed(4);
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.colony()?.day).toBe(5);
    store.setSpeed(0);
    await vi.advanceTimersByTimeAsync(60000);
    expect(store.colony()?.day).toBe(5);
  });

  it('opens a new game with the landing and starts the first day after it', async () => {
    await store.start();
    await store.newGame();
    expect(store.menu()).toBe(false);
    expect(store.landing()).toBe(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(api.advanceDay).not.toHaveBeenCalled();
    store.landingShown();
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.colony()?.day).toBe(1);
  });

  it('continues a saved colony without the landing, and stops time in the menu', async () => {
    localStorage.setItem('moon-colony.colony-id', 'moon');
    await store.start();
    await vi.advanceTimersByTimeAsync(20000);
    expect(store.colony()?.day).toBe(7);
    store.continueGame();
    expect(store.landing()).toBe(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.colony()?.day).toBe(8);
    store.openMenu();
    await vi.advanceTimersByTimeAsync(20000);
    expect(store.colony()?.day).toBe(8);
  });

  it('shows a refusal for a moment and keeps playing', async () => {
    await startPlaying();
    store.chooseBlueprint(SHOP);
    api.build.mockRejectedValueOnce(refusal(409, 'PLOT_TAKEN'));
    await store.usePlot({ row: 0, col: 0 });
    expect(store.refusal()).toBe('PLOT_TAKEN');
    expect(store.offline()).toBe(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.refusal()).toBeNull();
    expect(store.colony()?.day).toBe(1);
  });

  it('stops time when the server is lost and goes on after reconnecting', async () => {
    await startPlaying();
    api.advanceDay.mockRejectedValueOnce(refusal(0));
    await vi.advanceTimersByTimeAsync(20000);
    expect(store.offline()).toBe(true);
    expect(api.advanceDay).toHaveBeenCalledTimes(1);
    await store.reconnect();
    expect(store.offline()).toBe(false);
    expect(store.colony()?.day).toBe(1);
  });

  it('holds time still while the dome grows', async () => {
    await startPlaying();
    await store.expand();
    expect(store.expanding()).toBe(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(api.advanceDay).not.toHaveBeenCalled();
    store.expansionShown();
    await vi.advanceTimersByTimeAsync(5000);
    expect(api.advanceDay).toHaveBeenCalledTimes(1);
  });
});

describe('plot previews', () => {
  it('asks the server about every plot for the chosen building, again after each change', async () => {
    localStorage.clear();
    const taken: PlotPreview = { row: 0, col: 0, refusal: 'PLOT_TAKEN', tooCloseTo: null, effect: null };
    const api = {
      game: async () => GAME,
      create: async () => colony(0),
      build: async () => colony(0),
      plots: vi.fn(async () => [taken]),
    };
    TestBed.configureTestingModule({ providers: [{ provide: ColonyApi, useValue: api }] });
    const store = TestBed.inject(GameStore);
    await store.start();
    await store.newGame();
    store.chooseBlueprint(SHOP);
    store.pointedPlot.set({ row: 0, col: 0 });
    await TestBed.inject(ApplicationRef).whenStable();
    await vi.waitFor(() => expect(store.pointedPreview()).toBe(taken));

    await store.usePlot({ row: 1, col: 1 });
    TestBed.tick();
    expect(api.plots).toHaveBeenCalledTimes(2);
    store.chooseBlueprint(null);
    expect(store.pointedPreview()).toBeNull();
  });

  it('lets one bad neighbour outweigh the good ones', () => {
    const on = (effect: Partial<Effect>) => verdict({ refusal: null, effect: effect as Effect });
    expect(on({ homesNearTown: 1, homesNearIndustry: -2 })).toBe('worse');
    expect(on({ industryTogether: 2 })).toBe('better');
    expect(on({ income: 20, morale: -3 })).toBe('plain');
    expect(verdict({ refusal: 'TOO_CLOSE', effect: null })).toBe('banned');
  });
});

describe('createBuilding', () => {
  const types = [
    'solar_plant',
    'water_pump',
    'housing_module',
    'shop',
    'restaurant',
    'park',
    'regolith_mine',
    'school',
    'small_office',
    'office_tower',
    'company_hq',
  ];
  const size = (object: Object3D) => new Box3().setFromObject(object).getSize(new Vector3());

  it.each(types)('draws %s taller at every level, within its plot', (type) => {
    const sizes = [1, 2, 3].map((level) => size(createBuilding(type, level).object));
    expect(sizes[1].y).toBeGreaterThan(sizes[0].y);
    expect(sizes[2].y).toBeGreaterThan(sizes[1].y);
    for (const { x, z } of sizes) {
      expect(Math.max(x, z)).toBeLessThan(2);
    }
  });

  it('draws offices as the tallest buildings, each taller than the last', () => {
    for (const level of [1, 2, 3]) {
      const heights = ['housing_module', 'small_office', 'office_tower', 'company_hq'].map(
        (type) => size(createBuilding(type, level).object).y,
      );
      expect(heights).toEqual([...heights].sort((a, b) => a - b));
      expect(new Set(heights).size).toBe(4);
    }
  });

  it.each([7, 9])('keeps level 3 towers under a dome of %i × %i, also in the corner', (grid) => {
    const radius = domeRadius(grid);
    const corner = ((grid - 1) / 2) * PLOT_SIZE;
    for (const type of ['small_office', 'office_tower', 'company_hq', 'school']) {
      createBuilding(type, 3).object.traverse((part) => {
        const position = (part as Mesh).geometry?.getAttribute('position');
        for (let i = 0; i < (position?.count ?? 0); i++) {
          const [x, y, z] = [position.getX(i) + corner, position.getY(i) / FLATTEN, position.getZ(i) + corner];
          // A little less than the glass itself, for the ribs.
          if (Math.hypot(x, y, z) > radius - 0.1) {
            throw new Error(`${type} breaks the glass at ${x}, ${y}, ${z}`);
          }
        }
      });
    }
  });

  it('leaves room around the largest dome', () => {
    expect(CLEAR_GROUND).toBeGreaterThan(domeRadius(9) + 0.35);
  });

  it('draws the town hall taller at every level, beside the same rocket', () => {
    const halls = [1, 2, 3].map((level) => createCityHall(level).parts);
    const heights = halls.map(({ hall }) => size(hall).y);
    expect(heights[1]).toBeGreaterThan(heights[0]);
    expect(heights[2]).toBeGreaterThan(heights[1]);
    expect(size(halls[2].rocket).y).toBeCloseTo(size(halls[0].rocket).y);
  });
});
