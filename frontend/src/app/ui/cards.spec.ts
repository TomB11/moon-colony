import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ColonyApi } from '../game/colony-api';
import { GameStore } from '../game/game-store';
import { Colony, Game } from '../game/model';
import { BuildMenu } from './build-menu';
import { ExpansionCard } from './expansion-card';
import { Portraits } from './portraits';

describe('cards', () => {
  const largest = (level: number) =>
    ({
      grid: 9,
      buildings: [{ type: 'city_hall', row: 0, col: 0, level }],
      stats: { expansion: null, homes: { missing: {} } },
    }) as unknown as Colony;
  const open = (card: Type<unknown>, colony: Colony) => {
    const store = TestBed.inject(GameStore);
    store.game.set({ buildings: [{ id: 'shop', unlock: 5, nameEn: 'Shop' }] } as unknown as Game);
    store.colony.set(colony);
    const fixture = TestBed.createComponent(card);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: ColonyApi, useValue: {} },
        { provide: Portraits, useValue: { all: () => ({}) } },
      ],
    });
  });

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
});
