/**
 * Checks the colour tokens against WCAG AA in light and dark mode:
 * normal text needs a contrast of at least 4.5:1, field outlines and focus rings 3:1.
 * Also checks that no other file writes a colour of its own.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTE_COLOURS, paletteCssName } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';

const themeDir = fileURLToPath(new URL('.', import.meta.url));
const srcDir = join(themeDir, '..');
const css = readFileSync(join(themeDir, 'tokens.css'), 'utf8');

/** Reads `--color-x: #abcdef;` lines from one block of tokens.css. */
function tokensIn(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`${selector} not found in tokens.css`);
  const block = css.slice(start, css.indexOf('}', start));
  const tokens: Record<string, string> = {};
  for (const match of block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/gi)) {
    tokens[match[1]!] = match[2]!;
  }
  return tokens;
}

const light = tokensIn(':root');
// Dark mode starts from the light values and changes what it lists.
const dark = { ...light, ...tokensIn(":root[data-theme='dark']") };

/** Relative luminance, as defined by WCAG 2. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
}

// [foreground, background, minimum contrast]
const PAIRS: [string, string, number][] = [
  ['text', 'bg', 4.5],
  ['text', 'surface', 4.5],
  ['text', 'surface-hover', 4.5],
  ['text-muted', 'bg', 4.5],
  ['text-muted', 'surface', 4.5],
  ['accent', 'bg', 4.5],
  ['accent', 'surface', 4.5],
  ['on-accent', 'accent', 4.5],
  ['on-accent', 'accent-hover', 4.5],
  ['danger', 'danger-bg', 4.5],
  ['danger', 'surface', 4.5],
  ['success', 'success-bg', 4.5],
  ['text', 'highlight', 4.5],
  ['text-muted', 'highlight', 4.5],
  ['accent', 'highlight', 3],
  ['border-strong', 'surface', 3],
  ['border-strong', 'bg', 3],
  ['focus', 'surface', 3],
  ['focus', 'bg', 3],
  // Text on notebook, section and tag colours.
  ...PALETTE_COLOURS.map((colour): [string, string, number] => {
    const name = paletteCssName(colour);
    return [`on-palette-${name}`, `palette-${name}`, 4.5];
  }),
  // Pen ink on every paper colour of its set (graphics: 3:1).
  ...['white', 'cream', 'blue', 'green', 'pink'].flatMap((paper) =>
    PALETTE_COLOURS.map((colour): [string, string, number] => [
      `ink-on-light-${paletteCssName(colour)}`,
      `paper-${paper}`,
      3,
    ]),
  ),
  ...PALETTE_COLOURS.map((colour): [string, string, number] => [
    `ink-on-dark-${paletteCssName(colour)}`,
    'paper-dark',
    3,
  ]),
];

describe.each([
  ['light', light],
  ['dark', dark],
])('colour contrast in %s mode', (_mode, tokens) => {
  it.each(PAIRS)('%s on %s is at least %s:1', (foreground, background, minimum) => {
    const fg = tokens[foreground];
    const bg = tokens[background];
    expect(fg, `--color-${foreground} missing`).toBeDefined();
    expect(bg, `--color-${background} missing`).toBeDefined();
    expect(contrast(fg!, bg!)).toBeGreaterThanOrEqual(minimum);
  });
});

describe('colours only in tokens.css', () => {
  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return /\.(css|tsx?)$/.test(entry.name) && !entry.name.endsWith('.test.ts') ? [path] : [];
    });
  }

  it('no component writes a colour of its own', () => {
    const offenders = sourceFiles(srcDir)
      .filter((file) => !file.endsWith('tokens.css'))
      .filter((file) => /#[0-9a-f]{3,8}\b|\b(rgb|hsl)a?\(/i.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
