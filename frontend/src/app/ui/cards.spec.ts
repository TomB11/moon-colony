import { Component, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app';
import { ColonyApi } from '../game/colony-api';
import { GameStore } from '../game/game-store';
import { Colony, Game } from '../game/model';
import { BuildMenu } from './build-menu';
import { BuildingCard } from './building-card';
import { ColonyMap } from './colony-map';
import { ExpansionCard } from './expansion-card';
import { Portraits } from './portraits';

@Component({ selector: 'mc-colony-map', template: '' })
class NoMap {}

describe('cards', () => {
  const largest = (level: number) =>
    ({
      grid: 9,
      buildings: [{ type: 'city_hall', row: 0, col: 0, level }],
      stats: { expansion: null, homes: { missing: {} } },
    }) as unknown as Colony;
  const shops = { buildings: [{ id: 'shop', unlock: 5, nameEn: 'Shop' }] } as unknown as Game;
  const open = (card: Type<unknown>, colony: Colony, game = shops) => {
    const store = TestBed.inject(GameStore);
    store.game.set(game);
    store.colony.set(colony);
    const fixture = TestBed.createComponent(card);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({
      providers: [
        { provide: ColonyApi, useValue: {} },
        { provide: Portraits, useValue: { all: () => ({}) } },
      ],
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks for the last City Hall upgrade only until it is done', () => {
    expect(open(ExpansionCard, largest(2)).textContent).toContain('Upgrade City Hall');
    TestBed.inject(GameStore).colony.set(largest(3));
    expect(open(ExpansionCard, largest(3)).textContent).not.toContain('Upgrade City Hall');
  });

  it('moves the building menu sideways with an ordinary mouse wheel', () => {
    const menu = open(BuildMenu, largest(1));
    menu.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 }));
    expect(menu.scrollLeft).toBe(120);
  });

  it('names the neighbours that really give the building its star', () => {
    const neighbours: [string, string, string][] = [
      ['shop', 'services', 'Restaurant or park next door'],
      ['restaurant', 'services', 'Park or offices next door'],
      ['park', 'services', 'Shop or restaurant next door'],
      ['office_tower', 'offices', 'Restaurant, park or shop next door'],
    ];
    for (const [id, category, text] of neighbours) {
      const stars = { count: 3, homes: 0, companions: 1, industry: 0, earning: 1 };
      const building = { type: id, row: 1, col: 0, level: 1, stars, home: null, upgrade: null, gives: {} };
      const store = TestBed.inject(GameStore);
      store.selectedPlot.set({ row: 1, col: 0 });
      const colony = { ...largest(1), buildings: [building] } as unknown as Colony;
      const game = { buildings: [{ id, category, unlock: 5, nameEn: id, upgradeCosts: [] }] } as unknown as Game;
      expect(open(BuildingCard, colony, game).textContent).toContain(text);
    }
  });

  it('tells a reward outside the mission card too, which a phone hides behind a building card', () => {
    TestBed.overrideComponent(App, { remove: { imports: [ColonyMap] }, add: { imports: [NoMap] } });
    const store = TestBed.inject(GameStore);
    store.start = () => Promise.resolve();
    store.news.set({ kind: 'mission', missions: 1, money: 150 });
    const app = TestBed.createComponent(App);
    app.detectChanges();
    expect(app.nativeElement.querySelector('.notice').textContent).toContain('Earth sent 150');
  });
});
