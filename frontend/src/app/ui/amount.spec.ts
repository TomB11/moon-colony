import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Amount } from './amount';

type Files = { readFileSync(path: string, encoding: string): string };
const { process } = globalThis as unknown as { process: { getBuiltinModule(name: string): Files } };
const styles = process.getBuiltinModule('node:fs').readFileSync('src/styles.scss', 'utf8');

describe('Amount', () => {
  beforeEach(() => localStorage.clear());

  it.each([
    [24, '+24', 'gain'],
    [-8, '−8', 'loss'],
    [0, '0', 'none'],
  ])('shows %i as %s in the colour of a %s', (value, text, kind) => {
    const fixture = TestBed.createComponent(Amount);
    fixture.componentRef.setInput('value', value);
    fixture.detectChanges();
    const shown = fixture.nativeElement as HTMLElement;
    expect(shown.textContent?.trim()).toBe(text);
    expect(shown.classList.contains(kind)).toBe(true);
  });

  const color = (name: string) => {
    const hex = new RegExp(`--${name}: #([0-9a-f]{6})`).exec(styles)![1];
    const [r, g, b] = [0, 2, 4].map((i) => {
      const part = parseInt(hex.slice(i, i + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  it.each(['good', 'bad'])('keeps the %s colour readable on a panel', (name) => {
    expect((color(name) + 0.05) / (color('panel-solid') + 0.05)).toBeGreaterThan(4.5);
  });
});
