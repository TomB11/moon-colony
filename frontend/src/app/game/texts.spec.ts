import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Texts } from './texts';

const MISSIONS = [
  'two_homes',
  'power_and_water',
  'happy_home',
  'first_mine',
  'ten_colonists',
  'city_hall_2',
  'happy_home_2',
  'four_stars',
  'growing_town',
  'dome_7',
  'first_office',
  'office_stars',
  'fifty_colonists',
  'dome_9',
  'city_hall_3',
  'happy_home_3',
  'self_reliant',
];

describe('Texts', () => {
  const open = () => {
    TestBed.resetTestingModule();
    const texts = TestBed.inject(Texts);
    TestBed.tick();
    return texts;
  };
  beforeEach(() => localStorage.clear());

  it('starts in English, also for players who saw the first version in Slovak', () => {
    localStorage.setItem('moon-colony.language', 'sk');
    expect(open().get('money')).toBe('Money');
    expect(document.documentElement.lang).toBe('en');
  });

  it('has a text in both languages for every mission', () => {
    const texts = open();
    const english = MISSIONS.map((id) => texts.mission(id));
    texts.switchLanguage();
    const slovak = MISSIONS.map((id) => texts.mission(id));
    expect(new Set([...english, ...slovak]).size).toBe(2 * MISSIONS.length);
    expect(() => texts.mission('unknown')).toThrow();
  });

  it('remembers a language the player switched to', () => {
    open().switchLanguage();
    expect(open().get('money')).toBe('Peniaze');
  });
});
