import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeBubble } from '../ui/home-bubble';
import { Portraits } from '../ui/portraits';
import { BUBBLE_EVERY, BUBBLE_FOR, nextBubble } from './bubbles';
import { ColonyApi } from './colony-api';
import { GameStore } from './game-store';
import { Colony, Game, PlacedBuilding } from './model';

const home = (row: number, col: number, ...missing: string[]) =>
  ({ type: 'housing_module', row, col, level: 1, home: { missing }, stars: null }) as unknown as PlacedBuilding;
const shop = { type: 'shop', row: 0, col: 1, level: 1, home: null, stars: { count: 2 } } as PlacedBuilding;

describe('nextBubble', () => {
  it('takes unhappy homes in turn', () => {
    const [a, b, c] = [home(-1, 2, 'shop'), home(1, -1, 'shop'), home(1, 1, 'park')];
    const all = [c, a, b];
    expect(nextBubble(all, null)).toBe(a);
    expect(nextBubble(all, a)).toBe(b);
    expect(nextBubble(all, b)).toBe(c);
    expect(nextBubble(all, c)).toBe(a);
  });

  it('goes on from where a home stood that is gone', () => {
    const [a, c] = [home(-1, 2, 'shop'), home(1, 1, 'park')];
    expect(nextBubble([a, c], { row: 0, col: 0 })).toBe(c);
  });

  it('skips happy homes and other buildings', () => {
    const unhappy = home(1, 1, 'shop');
    expect(nextBubble([shop, home(0, 0), unhappy], null)).toBe(unhappy);
  });

  it('returns null when every home is happy', () => {
    expect(nextBubble([shop, home(0, 0)], null)).toBeNull();
  });
});

@Component({ imports: [HomeBubble], template: `<mc-home-bubble [anchor]="anchor" />` })
class Host {
  anchor = () => ({ x: 100, y: 50 });
}

describe('HomeBubble', () => {
  let store: GameStore;
  let fixture: ComponentFixture<Host>;
  const colony = (...buildings: PlacedBuilding[]) => ({ id: 'moon', grid: 5, buildings }) as unknown as Colony;
  const wait = async (time: number) => {
    await vi.advanceTimersByTimeAsync(time);
    fixture.detectChanges();
  };
  const text = () => (fixture.nativeElement as HTMLElement).textContent?.trim();

  beforeEach(async () => {
    vi.useFakeTimers();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: ColonyApi, useValue: {} },
        { provide: Portraits, useValue: { all: () => ({}) } },
      ],
    });
    store = TestBed.inject(GameStore);
    store.game.set({ buildings: [{ id: 'shop', nameEn: 'Shop' }] } as unknown as Game);
    store.colony.set(colony(home(1, 1, 'shop')));
    store.menu.set(false);
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });
  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
  });

  it('shows what a home misses once in a while', async () => {
    await wait(BUBBLE_EVERY - 100);
    expect(text()).toBe('');
    await wait(200);
    expect(text()).toContain('Shop');
    await wait(BUBBLE_FOR);
    expect(text()).toBe('');
    await wait(BUBBLE_EVERY - BUBBLE_FOR);
    expect(text()).toContain('Shop');
  });

  it('keeps its pace while days go by', async () => {
    for (let i = 0; i < 4; i++) {
      await wait(BUBBLE_EVERY / 4 + 30);
      store.colony.set(colony(home(1, 1, 'shop')));
      fixture.detectChanges();
    }
    expect(text()).toContain('Shop');
  });

  it.each([
    ['its home is demolished', () => store.colony.set(colony())],
    ['the home gets what it wants', () => store.colony.set(colony(home(1, 1)))],
    ['the card of the home opens', () => store.selectedPlot.set({ row: 1, col: 1 })],
    ['the menu opens', () => store.menu.set(true)],
    ['the dome grows', () => store.expanding.set(true)],
  ])('hides at once when %s', async (_, change) => {
    await wait(BUBBLE_EVERY + 100);
    expect(text()).toContain('Shop');
    change();
    fixture.detectChanges();
    expect(text()).toBe('');
  });

  it('stays away during the landing', async () => {
    store.landing.set(true);
    fixture.detectChanges();
    await wait(BUBBLE_EVERY * 2);
    expect(text()).toBe('');
  });
});
