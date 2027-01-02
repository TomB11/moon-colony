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
import { BuildingType, Colony, Game, PlotPreview } from './model';
import { verdict } from './verdict';

const SHOP = { id: 'shop', cost: 250, unlock: 5 } as BuildingType;
const OFFICE = { id: 'small_office', cost: 600, unlock: 7 } as BuildingType;
const GAME = {
  secondsPerDay: 5,
  speeds: [0, 1, 2, 4],
  buildings: [{ id: 'city_hall', unlock: 5 }, SHOP, OFFICE],
  emergency: 300,
  missions: [
    { id: 'two_homes', reward: 150 },
    { id: 'power_and_water', reward: 200 },
  ],
} as unknown as Game;
const colony = (day: number, more: Partial<Colony> = {}) =>
  ({
    id: 'moon',
    day,
    grid: 5,
    missionsDone: 0,
    emergencyUsed: false,
    buildings: [{ type: 'city_hall', row: 0, col: 0 }],
    ...more,
  }) as Colony;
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

  it('offers offices only once the dome is large enough', async () => {
    await startPlaying();
    expect(store.buildable()).toEqual([SHOP]);
    await store.expand();
    expect(api.expand).toHaveBeenCalledWith('moon', 5);
    expect(store.buildable()).toEqual([SHOP, OFFICE]);
  });

  it('tells about paid missions for a moment', async () => {
    await startPlaying();
    store.chooseBlueprint(SHOP);
    api.build.mockResolvedValueOnce(colony(0, { missionsDone: 2 }));
    await store.usePlot({ row: 1, col: 1 });
    expect(store.news()).toEqual({ missions: 2, money: 350, emergency: 0 });
    store.setSpeed(0);
    await vi.advanceTimersByTimeAsync(2900);
    expect(store.news()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(200);
    expect(store.news()).toBeNull();
  });

  it('tells about the emergency delivery once', async () => {
    await startPlaying();
    api.advanceDay.mockResolvedValueOnce(colony(1, { money: 300, emergencyUsed: true }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.news()).toEqual({ missions: 0, money: 0, emergency: 300 });
    api.advanceDay.mockResolvedValue(colony(2, { emergencyUsed: true }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.news()).toBeNull();
    api.advanceDay.mockImplementation(async (_id: string, day: number) => colony(day + 1));
  });

  it('tells about a mission and the emergency delivery of the same day', async () => {
    await startPlaying();
    api.advanceDay.mockResolvedValueOnce(colony(1, { missionsDone: 1, emergencyUsed: true }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.news()).toEqual({ missions: 1, money: 150, emergency: 300 });
  });

  it('says nothing when a saved game is loaded', async () => {
    localStorage.setItem('moon-colony.colony-id', 'moon');
    api.load.mockResolvedValueOnce(colony(7, { missionsDone: 5, emergencyUsed: true }));
    await store.start();
    expect(store.colony()?.missionsDone).toBe(5);
    expect(store.news()).toBeNull();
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
    const taken = { row: 0, col: 0, refusal: 'PLOT_TAKEN', effect: null } as PlotPreview;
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

  describe('verdict', () => {
    const on = (more: object) =>
      verdict({
        refusal: null,
        effect: {},
        home: null,
        stars: null,
        neighbours: [],
        ...more,
      } as unknown as PlotPreview);
    const home = (moraleFrom: number, moraleTo: number) => ({ moraleFrom, moraleTo, starsFrom: null, starsTo: null });
    const shop = (starsFrom: number, starsTo: number) => ({ moraleFrom: null, moraleTo: null, starsFrom, starsTo });

    it.each([
      ['worse', 'dust on the panels', { effect: { dustOnSolar: -5 } }],
      ['worse', 'a mine beside the new home', { home: { wants: ['shop'], missing: [], industry: -15 } }],
      ['worse', 'a mine beside the new shop', { stars: { count: 4, industry: -1 } }],
      ['worse', 'one neighbour off worse, another better', { neighbours: [home(65, 50), home(40, 65)] }],
      ['worse', 'a neighbour losing a star', { neighbours: [shop(3, 2)] }],
      ['better', 'mines together', { effect: { industryTogether: 2 } }],
      ['better', 'a neighbour off better', { neighbours: [home(40, 65)] }],
      ['better', 'a neighbour gaining a star', { neighbours: [shop(2, 3)] }],
      ['better', 'a home that gets something', { home: { wants: ['shop'], missing: [], industry: 0 } }],
      ['better', 'a shop with three stars', { stars: { count: 3, industry: 0 } }],
      ['plain', 'a home that misses everything', { home: { wants: ['shop'], missing: ['shop'], industry: 0 } }],
      ['plain', 'a shop with two stars', { stars: { count: 2, industry: 0 } }],
      ['banned', 'a ban', { refusal: 'TOO_CLOSE', effect: null }],
      ['taken', 'a building in the way', { refusal: 'PLOT_TAKEN', effect: null }],
    ])('is %s with %s', (expected, _, more) => {
      expect(on(more)).toBe(expected);
    });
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
