import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Box3, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBuilding } from '../scene/building-models';
import { ColonyApi } from './colony-api';
import { GameStore } from './game-store';
import { BuildingType, Colony, Game } from './model';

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
  afterEach(() => vi.useRealTimers());

  it('opens the saved colony, or a new one when it is gone', async () => {
    localStorage.setItem('moon-colony.colony-id', 'moon');
    await store.start();
    expect(store.colony()?.day).toBe(7);

    api.load.mockRejectedValueOnce(refusal(404));
    await store.start();
    expect(store.colony()?.day).toBe(0);
  });

  it('runs days at the chosen speed and stops on pause', async () => {
    await store.start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.colony()?.day).toBe(1);
    store.setSpeed(4);
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.colony()?.day).toBe(5);
    store.setSpeed(0);
    await vi.advanceTimersByTimeAsync(60000);
    expect(store.colony()?.day).toBe(5);
  });

  it('shows a refusal for a moment and keeps playing', async () => {
    await store.start();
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
    await store.start();
    api.advanceDay.mockRejectedValueOnce(refusal(0));
    await vi.advanceTimersByTimeAsync(20000);
    expect(store.offline()).toBe(true);
    expect(api.advanceDay).toHaveBeenCalledTimes(1);
    await store.reconnect();
    expect(store.offline()).toBe(false);
    expect(store.colony()?.day).toBe(1);
  });

  it('holds time still while the dome grows', async () => {
    await store.start();
    await store.expand();
    expect(store.expanding()).toBe(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(api.advanceDay).not.toHaveBeenCalled();
    store.expansionShown();
    await vi.advanceTimersByTimeAsync(5000);
    expect(api.advanceDay).toHaveBeenCalledTimes(1);
  });
});

describe('createBuilding', () => {
  it.each(['city_hall', 'solar_plant', 'water_pump', 'housing_module', 'shop', 'restaurant', 'park', 'regolith_mine'])(
    'draws %s',
    (type) => {
      expect(createBuilding(type).object.children.length).toBeGreaterThan(0);
    },
  );
});
