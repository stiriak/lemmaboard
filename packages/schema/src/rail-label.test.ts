import { describe, expect, it } from 'vitest';
import { makeRailLabel, railLabelSchema } from './rail-label.ts';

describe('makeRailLabel', () => {
  it.each([
    ['Algebra Y9', 'AY9'],
    ['Year 9 Maths', 'Y9M'],
    ['Year 10 Maths', 'Y10'],
    ['Physics', 'Phy'],
    ['physics', 'Phy'],
    ['Maths', 'Mat'],
    ['A', 'A'],
    ['Geometry and Trigonometry Year 11', 'GaT'],
    ['  Lots   of  spaces  ', 'Los'],
    ['Q3-revision', 'Q3r'],
    ['Übungen', 'Übu'],
    ['📐 Geometry', '📐G'],
    ['👩‍🏫', '👩‍🏫'],
    ['', '?'],
    ['   ', '?'],
    ['---', '?'],
  ])('%j → %j', (name, label) => {
    expect(makeRailLabel(name)).toBe(label);
  });

  it('always makes a valid label', () => {
    for (const name of ['x', 'Year 123456 Maths', 'α β γ δ', '12345', 'a'.repeat(500)]) {
      expect(railLabelSchema.safeParse(makeRailLabel(name)).success).toBe(true);
    }
  });
});

describe('railLabelSchema', () => {
  it('allows up to three characters, counting an emoji as one', () => {
    expect(railLabelSchema.safeParse('AY9').success).toBe(true);
    expect(railLabelSchema.safeParse('👩‍🏫ab').success).toBe(true);
    expect(railLabelSchema.safeParse('ABCD').success).toBe(false);
    expect(railLabelSchema.safeParse('  ').success).toBe(false);
  });
});
