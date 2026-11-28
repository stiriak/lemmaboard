import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PAPER_SIZE,
  PAPER_PRESETS,
  paperSizeSchema,
  presetSize,
  type PaperPreset,
} from './paper.ts';

describe('paper sizes', () => {
  it('defaults to A4 portrait', () => {
    expect(DEFAULT_PAPER_SIZE).toEqual({ kind: 'fixed', preset: 'a4', width: 210, height: 297 });
  });

  it('accepts every preset in portrait and landscape', () => {
    for (const preset of Object.keys(PAPER_PRESETS) as PaperPreset[]) {
      const portrait = presetSize(preset, 'portrait');
      const landscape = presetSize(preset, 'landscape');
      expect(paperSizeSchema.safeParse(portrait).success).toBe(true);
      expect(paperSizeSchema.safeParse(landscape).success).toBe(true);
      if (portrait.kind === 'fixed' && landscape.kind === 'fixed') {
        expect(portrait.height).toBeGreaterThanOrEqual(portrait.width);
        expect(landscape.width).toBeGreaterThanOrEqual(landscape.height);
      }
    }
  });

  it('accepts infinite pages and custom sizes within the limits', () => {
    expect(paperSizeSchema.safeParse({ kind: 'infinite' }).success).toBe(true);
    const custom = { kind: 'fixed', preset: 'custom', width: 100, height: 999 };
    expect(paperSizeSchema.safeParse(custom).success).toBe(true);
  });

  it('refuses custom sizes outside the limits', () => {
    for (const [width, height] of [
      [49, 100],
      [100, 1001],
      [0, 0],
      [-210, 297],
    ]) {
      const size = { kind: 'fixed', preset: 'custom', width, height };
      expect(paperSizeSchema.safeParse(size).success).toBe(false);
    }
  });

  it('refuses a preset whose width and height do not match it', () => {
    const size = { kind: 'fixed', preset: 'a4', width: 210, height: 300 };
    expect(paperSizeSchema.safeParse(size).success).toBe(false);
  });

  it('refuses unknown presets and kinds', () => {
    expect(
      paperSizeSchema.safeParse({ kind: 'fixed', preset: 'b5', width: 176, height: 250 }).success,
    ).toBe(false);
    expect(paperSizeSchema.safeParse({ kind: 'round' }).success).toBe(false);
  });
});

describe('paper colour', () => {
  it('"auto" follows the mode, the others keep their tone', async () => {
    const { paperTone } = await import('./paper.ts');
    expect(paperTone('auto', 'dark')).toBe('dark');
    expect(paperTone('auto', 'light')).toBe('light');
    expect(paperTone('cream', 'dark')).toBe('light');
    expect(paperTone('dark', 'light')).toBe('dark');
  });
});
