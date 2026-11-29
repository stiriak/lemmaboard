import { describe, expect, it } from 'vitest';
import {
  MIN_INK_CONTRAST,
  contrastRatio,
  fromOklch,
  parseHex,
  readableInk,
  toHex,
  toOklch,
} from './contrast.ts';

/** The paper colours in tokens.css. */
const PAPERS = ['#ffffff', '#fbf5e1', '#e6f0fa', '#e6f4e8', '#fbe9ee', '#151b22'];

/** Own colours people might pick: faint, dark, bright, grey. */
const INKS = [
  '#ffff00',
  '#fff8dc',
  '#000000',
  '#1b2430',
  '#1f6f8b',
  '#ff00ff',
  '#808080',
  '#00ff00',
];

describe('contrast', () => {
  it('measures WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });

  it('converts to OKLCH and back', () => {
    for (const hex of INKS) expect(toHex(fromOklch(toOklch(parseHex(hex))))).toBe(hex);
  });

  it('reads short colours ("#fff", as built CSS writes them)', () => {
    expect(toHex(parseHex('#fff'))).toBe('#ffffff');
    expect(readableInk('#ffff00', '#fff')).toBe(readableInk('#ffff00', '#ffffff'));
    expect(readableInk('#ffff00', 'white')).toBe('#ffff00'); // unreadable paper: as picked
  });

  it('keeps colours that are readable already', () => {
    expect(readableInk('#1f6f8b', '#ffffff')).toBe('#1f6f8b');
    expect(readableInk('#FFFF00', '#151b22')).toBe('#ffff00');
  });

  it('every own colour reaches 3:1 on every paper', () => {
    for (const paper of PAPERS) {
      for (const ink of INKS) {
        const shown = readableInk(ink, paper);
        expect(contrastRatio(shown, paper), `${ink} on ${paper}`).toBeGreaterThanOrEqual(
          MIN_INK_CONTRAST,
        );
      }
    }
  });

  it('keeps the hue: yellow on white becomes a darker yellow, not green or brown-red', () => {
    const shown = readableInk('#ffff00', '#ffffff');
    const before = toOklch(parseHex('#ffff00')).h;
    const after = toOklch(parseHex(shown)).h;
    expect(Math.abs(after - before)).toBeLessThan(0.1); // radians, about 6°
    expect(toOklch(parseHex(shown)).l).toBeLessThan(toOklch(parseHex('#ffff00')).l);
  });

  it('makes dark ink lighter on dark paper, only as much as needed', () => {
    const shown = readableInk('#1f3f8b', '#151b22');
    expect(contrastRatio(shown, '#151b22')).toBeLessThan(3.6);
    expect(toOklch(parseHex(shown)).l).toBeGreaterThan(toOklch(parseHex('#1f3f8b')).l);
  });
});
