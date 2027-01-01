import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Texts } from './texts';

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

  it('remembers a language the player switched to', () => {
    open().switchLanguage();
    expect(open().get('money')).toBe('Peniaze');
  });
});
