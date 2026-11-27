/**
 * Paper for pages: the background pattern ("template") and the size.
 *
 * Sizes are in millimetres, the unit of all page coordinates (so A4 is exactly 210 × 297 and
 * the ruler can show real centimetres). Width and height are always stored, not just the
 * preset name, so a page keeps its size even if a preset changes later. Landscape is simply
 * width > height.
 */
import { z } from 'zod';

export const PAPER_TEMPLATES = [
  'blank',
  'lined',
  'grid',
  'dotted',
  'graph',
  'isometric',
  'cornell',
] as const;

export const paperTemplateSchema = z.enum(PAPER_TEMPLATES);
export type PaperTemplate = z.infer<typeof paperTemplateSchema>;

export const PAPER_TEMPLATE_LABELS: Readonly<Record<PaperTemplate, string>> = {
  blank: 'Blank',
  lined: 'Lined',
  grid: 'Grid (5 mm)',
  dotted: 'Dotted',
  graph: 'Graph (mm)',
  isometric: 'Isometric',
  cornell: 'Cornell',
};

/** Limits for custom sizes, in millimetres. */
export const MIN_PAPER_MM = 50;
export const MAX_PAPER_MM = 1000;

/**
 * The presets, in portrait (projector shapes: their natural landscape) orientation.
 * Projector shapes have no real paper size; they are about as big as A4 in landscape,
 * so handwriting looks the same size, and fill a projector of that shape exactly.
 */
export const PAPER_PRESETS = {
  a4: { label: 'A4', group: 'paper', width: 210, height: 297 },
  a5: { label: 'A5', group: 'paper', width: 148, height: 210 },
  a3: { label: 'A3', group: 'paper', width: 297, height: 420 },
  letter: { label: 'US Letter', group: 'paper', width: 216, height: 279 },
  legal: { label: 'US Legal', group: 'paper', width: 216, height: 356 },
  'screen-16-9': { label: 'Projector 16:9', group: 'screen', width: 320, height: 180 },
  'screen-16-10': { label: 'Projector 16:10', group: 'screen', width: 320, height: 200 },
  'screen-4-3': { label: 'Projector 4:3', group: 'screen', width: 280, height: 210 },
} as const;

export type PaperPreset = keyof typeof PAPER_PRESETS;
// `keyof typeof X` = the names of X's fields as a type: 'a4' | 'a5' | ...

const presetNames = Object.keys(PAPER_PRESETS) as [PaperPreset, ...PaperPreset[]];

const millimetres = z.number().min(MIN_PAPER_MM).max(MAX_PAPER_MM);

/**
 * A page size. `preset` is 'custom' for sizes typed in by hand. For presets, width and height
 * must match the preset (in either orientation), so a stored size is never half-changed.
 */
export const paperSizeSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('fixed'),
      preset: z.enum([...presetNames, 'custom']),
      width: millimetres,
      height: millimetres,
    })
    .refine(
      (size) => {
        if (size.preset === 'custom') return true;
        const preset = PAPER_PRESETS[size.preset];
        return (
          (size.width === preset.width && size.height === preset.height) ||
          (size.width === preset.height && size.height === preset.width)
        );
      },
      { message: 'width and height do not match the preset' },
    ),
  z.object({ kind: z.literal('infinite') }),
]);
// A "discriminated union" is one of several shapes, told apart by one field (`kind` here).

export type PaperSize = z.infer<typeof paperSizeSchema>;

export type Orientation = 'portrait' | 'landscape';

/** The size of a preset in the wanted orientation. */
export function presetSize(preset: PaperPreset, orientation: Orientation): PaperSize {
  const { width, height } = PAPER_PRESETS[preset];
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  return orientation === 'portrait'
    ? { kind: 'fixed', preset, width: short, height: long }
    : { kind: 'fixed', preset, width: long, height: short };
}

/** The default for new notebooks and pages: A4 portrait. */
export const DEFAULT_PAPER_SIZE: PaperSize = presetSize('a4', 'portrait');
export const DEFAULT_PAPER_TEMPLATE: PaperTemplate = 'blank';
