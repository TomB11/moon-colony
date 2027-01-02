import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app';
import { ColonyApi } from '../game/colony-api';
import { GameStore } from '../game/game-store';
import { Colony, Game, Mission, Progress } from '../game/model';
import { ColonyMap } from './colony-map';
import { MissionPanel } from './mission-panel';
import { Portraits } from './portraits';

@Component({ selector: 'mc-colony-map', template: '' })
class NoMap {}

describe('MissionPanel', () => {
  const SHOP = { id: 'shop', category: 'services', unlock: 5, nameEn: 'Shop', cost: 250, upgradeCosts: [] };
  const supply = { produced: 1, used: 1, balance: 0 };
  const colony = (id: string, progress: Progress[], reward = 150) =>
    ({
      grid: 5,
      buildings: [{ type: 'city_hall', row: 0, col: 0, level: 1 }],
      mission: { number: 9, of: 17, id, reward, progress } satisfies Mission,
      stats: { electricity: supply, water: supply, homes: { missing: {} }, expansion: null },
    }) as unknown as Colony;
  const TWENTY: Progress[] = [
    { kind: 'COLONISTS', have: 10, need: 20 },
    { kind: 'MORALE', have: 80, need: 60 },
  ];
  let store: GameStore;

  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({
      providers: [
        { provide: ColonyApi, useValue: { plots: async () => [] } },
        { provide: Portraits, useValue: { all: () => ({}) } },
      ],
    });
    TestBed.overrideComponent(App, { remove: { imports: [ColonyMap] }, add: { imports: [NoMap] } });
    store = TestBed.inject(GameStore);
    store.game.set({ buildings: [SHOP], missions: [], speeds: [1] } as unknown as Game);
  });
  afterEach(() => vi.unstubAllGlobals());

  const open = (shown: Colony) => {
    store.colony.set(shown);
    const fixture = TestBed.createComponent(MissionPanel);
    fixture.detectChanges();
    return fixture;
  };
  const bar = (shown: Colony) => {
    const element: HTMLElement = open(shown).nativeElement;
    return element.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow');
  };

  it('fills the bar with the share of the goals that is done', () => {
    expect(bar(colony('growing_town', TWENTY))).toBe('75');
    expect(bar(colony('growing_town', [{ kind: 'COLONISTS', have: 0, need: 20 }]))).toBe('0');
  });

  it('counts the days of the exam, and never less than nothing', () => {
    const exam: Progress[] = [
      { kind: 'COLONISTS', have: 95, need: 90 },
      { kind: 'INCOME', have: -5, need: 250 },
      { kind: 'SUPPLY', have: 1, need: 1 },
      { kind: 'DAYS', have: 4, need: 10 },
    ];
    expect(bar(colony('self_reliant', exam, 0))).toBe('40');
    const text = open(colony('self_reliant', exam, 0)).nativeElement.textContent;
    expect(text).toContain('4 of 10 days in a row');
    expect(text).not.toContain('Reward');
    expect(bar(colony('growing_town', [{ kind: 'INCOME', have: -5, need: 250 }]))).toBe('0');
  });

  it('celebrates with the money first and shows the next mission afterwards', () => {
    const fixture = open(colony('growing_town', TWENTY));
    store.news.set({ missions: 2, money: 350, emergency: 300 });
    fixture.detectChanges();
    const text = () => fixture.nativeElement.textContent as string;
    expect(text()).toContain('+350');
    expect(text()).toContain('+300');
    expect(text()).not.toContain('Have 20 content colonists');
    store.news.set(null);
    fixture.detectChanges();
    expect(text()).toContain('Have 20 content colonists');
  });

  it('keeps the mission on the screen beside an open building card and tells a reward once', () => {
    store.start = () => Promise.resolve();
    store.menu.set(false);
    store.colony.set(colony('growing_town', TWENTY));
    store.chooseBlueprint(SHOP as never);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const app: HTMLElement = fixture.nativeElement;
    expect(app.querySelector('mc-building-card section')).not.toBeNull();
    expect(app.querySelector('mc-mission-panel')?.textContent).toContain('Have 20 content colonists');
    store.news.set({ missions: 1, money: 150, emergency: 0 });
    fixture.detectChanges();
    const telling = [...app.querySelectorAll('[role=status]')].filter((e) => e.textContent?.includes('+150'));
    expect(telling.length).toBe(1);
  });
});
