import { describe, expect, it } from 'vitest';
import { strokeSchema } from './elements.ts';
import { customColour, inkColourSchema } from './ink-colour.ts';
import { upgradeUserSettings, userSettingsSchema } from './layout.ts';
import { notebookSchema } from './organisation.ts';
import {
  STANDARD_TOOLS,
  readToolsSettings,
  toolsFromLegacy,
  toolsSettingsSchema,
  withWidth,
} from './pen.ts';

describe('own colours', () => {
  it('accepts "custom:#" with six lower-case hex digits only', () => {
    expect(inkColourSchema.safeParse('custom:#1f6f8b').success).toBe(true);
    expect(inkColourSchema.safeParse('okabe:blue').success).toBe(true);
    for (const bad of [
      'custom:#1F6F8B',
      'custom:#123',
      'custom:#1f6f8b00',
      'custom:red',
      '#1f6f8b',
    ]) {
      expect(inkColourSchema.safeParse(bad).success).toBe(false);
    }
    expect(customColour('#1F6F8B')).toBe('custom:#1f6f8b');
  });

  it('may colour a stroke, but not a notebook', () => {
    const stroke = {
      id: '0193a1b2-c3d4-7e5f-8a9b-000000000001',
      type: 'stroke',
      z: 'a0',
      tool: 'pen',
      colour: 'custom:#1f6f8b',
      width: 0.6,
      pressure: false,
      points: [[1, 2, 0.5]],
    };
    expect(strokeSchema.safeParse(stroke).success).toBe(true);
    const colourField = notebookSchema.shape.colour;
    expect(colourField.safeParse('custom:#1f6f8b').success).toBe(false);
  });
});

describe('tool settings', () => {
  it('accepts the standard tools and refuses broken slots', () => {
    expect(toolsSettingsSchema.safeParse(STANDARD_TOOLS).success).toBe(true);
    const pen = STANDARD_TOOLS.pen;
    const broken = (change: object) =>
      toolsSettingsSchema.safeParse({ ...STANDARD_TOOLS, pen: { ...pen, ...change } }).success;
    expect(broken({ colours: [] })).toBe(false);
    expect(broken({ colours: Array(13).fill('okabe:blue') })).toBe(false);
    expect(broken({ colours: ['okabe:blue', 'okabe:blue'] })).toBe(false); // twice
    expect(broken({ widths: [0.35, 0.6] })).toBe(false); // three slots
    expect(broken({ widths: [0.35, 0.6, 5] })).toBe(false); // too wide for a pen
    expect(
      toolsSettingsSchema.safeParse({
        ...STANDARD_TOOLS,
        highlighter: { ...STANDARD_TOOLS.highlighter, colours: ['custom:#ffd700'] },
      }).success,
    ).toBe(true);
  });

  it('reads stored tools part by part: a broken part becomes the standard', () => {
    const stored = {
      ...STANDARD_TOOLS,
      pen: { ...STANDARD_TOOLS.pen, colour: 'okabe:blue' },
      highlighter: { colours: 'nonsense' },
    };
    const tools = readToolsSettings(stored);
    expect(tools.pen.colour).toBe('okabe:blue');
    expect(tools.highlighter).toEqual(STANDARD_TOOLS.highlighter);
    expect(readToolsSettings(null)).toEqual(STANDARD_TOOLS);
  });

  it('keeps the other user settings when the tools are broken', () => {
    const stored = { pen: { colour: 'okabe:blue', width: 0.6 }, tools: { pen: 5 } };
    const parsed = userSettingsSchema.safeParse(upgradeUserSettings(stored));
    expect(parsed.success).toBe(true);
    expect(parsed.data?.pen).toEqual(stored.pen);
    expect(parsed.data?.tools).toEqual(STANDARD_TOOLS);
  });
});

describe('a width not in the slots', () => {
  it('replaces the nearest slot', () => {
    const slots = withWidth(STANDARD_TOOLS.pen, 0.7);
    expect(slots.widths).toEqual([0.35, 0.7, 1]);
    expect(slots.width).toBe(0.7);
    expect(withWidth(STANDARD_TOOLS.pen, 1).widths).toEqual([0.35, 0.6, 1]);
  });
});

describe('tools from before step 5', () => {
  it('start from the old default pen, with this device’s choices on top', () => {
    const tools = toolsFromLegacy({
      defaultPen: { colour: 'okabe:blue', width: 0.7 },
      pencil: { colour: 'okabe:orange', width: 1 },
      highlighter: { colour: 'okabe:orange', width: 5 }, // not a standard highlighter colour
      eraser: { mode: 'partial', size: 'large', highlighterOnly: true },
    });
    expect(tools.pen).toMatchObject({ colour: 'okabe:blue', width: 0.7, widths: [0.35, 0.7, 1] });
    expect(tools.pencil).toMatchObject({ colour: 'okabe:orange', width: 1 });
    expect(tools.highlighter.colours).toContain('okabe:orange');
    expect(tools.eraser).toEqual({ mode: 'partial', size: 'large', highlighterOnly: true });
    expect(toolsSettingsSchema.safeParse(tools).success).toBe(true);
  });

  it('the pen chosen on this device wins over the default pen', () => {
    const tools = toolsFromLegacy({
      defaultPen: { colour: 'okabe:blue', width: 0.6 },
      pen: { colour: 'okabe:vermillion', width: 0.35 },
    });
    expect(tools.pen).toMatchObject({ colour: 'okabe:vermillion', width: 0.35 });
  });

  it('ignores anything broken', () => {
    expect(toolsFromLegacy({ defaultPen: 'x', pen: { colour: 'red' }, eraser: 3 })).toEqual(
      STANDARD_TOOLS,
    );
  });
});
