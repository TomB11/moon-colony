import { Component, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app';
import { ColonyApi } from '../game/colony-api';
import { GameStore } from '../game/game-store';
import { BuildingType, Colony, Game } from '../game/model';
import { BuildMenu } from './build-menu';
import { BuildingCard } from './building-card';
import { ColonyMap } from './colony-map';
import { ExpansionCard } from './expansion-card';
import { Hud } from './hud';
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
        { provide: ColonyApi, useValue: { plots: async () => [] } },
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
      ['shop', 'services', 'Restaurant or park in reach'],
      ['restaurant', 'services', 'Park or offices in reach'],
      ['park', 'services', 'Shop or restaurant in reach'],
      ['office_tower', 'offices', 'Restaurant, park or shop in reach'],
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

  const flow = (income: number, upkeep: number, more: object = {}) =>
    ({
      ...largest(1),
      day: 3,
      money: 50,
      colonists: 5,
      stats: {
        electricity: { produced: 10, used: 4, balance: 6 },
        water: { produced: 10, used: 12, balance: -2 },
        morale: 60,
        homes: { missing: {} },
        income,
        upkeep,
        net: income - upkeep,
        moneyLastsDays: null,
        unpaid: false,
        ...more,
      },
    }) as unknown as Colony;
  const amounts = (element: HTMLElement) =>
    [...element.querySelectorAll('mc-amount')].map((a) => `${a.textContent!.trim()} ${a.className}`);

  it('shows the daily result with what it is made of', () => {
    const shown = amounts(open(Hud, flow(60, 36)));
    expect(shown).toEqual(['+24 gain', '+60 gain', '−36 loss', '+6 gain', '−2 loss']);
  });

  it('says how long the money lasts, and when the upkeep was not paid', () => {
    expect(open(Hud, flow(10, 20, { moneyLastsDays: 5 })).textContent).toContain('Money lasts for 5 more days');
    expect(open(Hud, flow(10, 20, { moneyLastsDays: 0, unpaid: true })).textContent).toContain('not enough money');
    expect(open(Hud, flow(20, 10)).querySelector('.alert')).toBeNull();
  });

  const SHOP = {
    id: 'shop',
    category: 'services',
    unlock: 5,
    nameEn: 'Shop',
    cost: 250,
    income: 10,
    upkeep: 5,
    electricity: -2,
    water: 0,
    housing: 0,
    upgradeCosts: [380, 500],
  };
  it('shows what a shop earns, costs and brings before it is built', () => {
    const store = TestBed.inject(GameStore);
    store.blueprint.set(SHOP as unknown as BuildingType);
    const card = open(BuildingCard, flow(0, 0), { buildings: [SHOP] } as unknown as Game);
    expect(amounts(card)).toEqual(['−250 loss', '+10 gain', '−5 loss', '+5 gain', '−2 loss']);
  });

  it('shows the same for a standing shop, now and after the upgrade', () => {
    const none = { housing: 0, electricity: 0, water: 0, morale: 0, industryTogether: 0, dustOnSolar: 0 };
    const building = {
      type: 'shop',
      row: 1,
      col: 0,
      level: 1,
      stars: null,
      home: null,
      gives: { ...none, income: 5, upkeep: -5, electricity: -2 },
      upgrade: { cost: 380, conditions: [], effect: { ...none, income: 2, upkeep: -5 }, home: null, neighbours: [] },
    };
    TestBed.inject(GameStore).selectedPlot.set({ row: 1, col: 0 });
    const colony = { ...flow(5, 5), buildings: [building] } as unknown as Colony;
    const card = open(BuildingCard, colony, { buildings: [SHOP] } as unknown as Game);
    expect(amounts(card)).toEqual([
      '+5 gain',
      '+7 gain',
      '−5 loss',
      '−10 loss',
      '0 none',
      '−3 loss',
      '−2 loss',
      '−2 loss',
    ]);
  });

  it('shows how the morale of a home changes with an upgrade', () => {
    const home = (morale: number, missing: string[]) => ({ morale, wants: ['shop', ...missing], missing });
    const type = { ...SHOP, id: 'housing_module', category: 'housing', nameEn: 'Home', income: 0 };
    const building = {
      type: 'housing_module',
      row: 1,
      col: 0,
      level: 1,
      stars: null,
      home: home(65, []),
      gives: {},
      upgrade: { cost: 100, conditions: [], effect: {}, home: home(55, ['park']), neighbours: [] },
    };
    TestBed.inject(GameStore).selectedPlot.set({ row: 1, col: 0 });
    const card = open(
      BuildingCard,
      { ...flow(0, 0), buildings: [building] } as unknown as Colony,
      {
        buildings: [type],
      } as unknown as Game,
    );
    expect(card.querySelector('.after.bad')?.textContent).toContain('55');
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
