import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app';
import { ColonyApi } from '../game/colony-api';
import { GameStore } from '../game/game-store';
import { Colony, Game } from '../game/model';
import { ColonyMap } from './colony-map';
import { Portraits } from './portraits';

@Component({ selector: 'mc-colony-map', template: '' })
class NoMap {}

describe('the end of the level', () => {
  const supply = { produced: 1, used: 1, balance: 0 };
  const colony = (finish: Colony['finish'], day = 170) =>
    ({
      id: 'moon',
      day,
      money: 900,
      colonists: 96,
      grid: 9,
      missionsDone: 17,
      emergencyUsed: false,
      mission: null,
      finish,
      buildings: [{ type: 'city_hall', row: 0, col: 0, level: 3 }],
      stats: {
        electricity: supply,
        water: supply,
        morale: 81,
        homes: { missing: {} },
        income: 600,
        upkeep: 260,
        net: 340,
        moneyLastsDays: null,
        expansion: null,
      },
    }) as unknown as Colony;
  const UNSEEN = { day: 170, stars: 3, seen: false };
  const api = {
    game: async () =>
      ({
        buildings: [],
        missions: [],
        speeds: [0, 1],
        secondsPerDay: 5,
        level: { threeStarsDay: 175, twoStarsDay: 260 },
      }) as unknown as Game,
    load: vi.fn(async () => colony(UNSEEN)),
    create: vi.fn(async () => colony(null, 0)),
    finishSeen: vi.fn(async () => colony({ ...UNSEEN, seen: true })),
    advanceDay: vi.fn(async (_id: string, day: number) => colony({ ...UNSEEN, seen: true }, day + 1)),
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('moon-colony.colony-id', 'moon');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({
      providers: [
        { provide: ColonyApi, useValue: api },
        { provide: Portraits, useValue: { all: () => ({}) } },
      ],
    });
    TestBed.overrideComponent(App, { remove: { imports: [ColonyMap] }, add: { imports: [NoMap] } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  /** The page with the saved colony, after Continue. */
  const visit = async () => {
    const fixture = TestBed.createComponent(App);
    const app: HTMLElement = fixture.nativeElement;
    document.body.append(app);
    const settle = async () => {
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(0);
    };
    await settle();
    const click = async (name: string) => {
      const button = [...app.querySelectorAll('button')].find((b) => b.textContent?.includes(name));
      expect(button, name).toBeTruthy();
      button!.click();
      await settle();
    };
    const dialog = () => app.querySelector<HTMLElement>('mc-level-end [role=dialog]');
    return { app, settle, click, dialog };
  };

  it('tells the result with the limits of the stars, and holds time still', async () => {
    const { app, click, dialog } = await visit();
    expect(app.textContent).toContain('Level 1');
    expect(app.querySelector('mc-start-menu mc-stars')).not.toBeNull();
    expect(dialog()).toBeNull();
    await click('Continue');
    const text = dialog()!.textContent!;
    for (const part of ['Level 1 complete', '170', '96', '81', '+340', 'day 175', 'day 260', 'Level 2']) {
      expect(text).toContain(part);
    }
    expect(dialog()!.contains(document.activeElement)).toBe(true);
    expect(app.querySelector('.screen')!.hasAttribute('inert')).toBe(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(api.advanceDay).not.toHaveBeenCalled();
  });

  it('is shown once: playing on marks it seen and time goes on', async () => {
    const { app, settle, click, dialog } = await visit();
    await click('Continue');
    await click('Play on');
    expect(api.finishSeen).toHaveBeenCalledWith('moon');
    expect(dialog()).toBeNull();
    expect(app.querySelector('mc-hud mc-stars')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(5000);
    await settle();
    expect(api.advanceDay).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
  });

  it('asks before a new game replaces the colony', async () => {
    const { click, dialog } = await visit();
    await click('Continue');
    await click('New game');
    expect(api.create).not.toHaveBeenCalled();
    await click('No');
    expect(dialog()!.textContent).toContain('Level 1 complete');
    await click('New game');
    await click('Yes, start');
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
  });

  it('stays open after Escape', async () => {
    const { settle, click, dialog } = await visit();
    await click('Continue');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
    expect(dialog()).not.toBeNull();
    expect(api.finishSeen).not.toHaveBeenCalled();
  });
});
