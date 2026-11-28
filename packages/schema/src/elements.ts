/**
 * The things drawn on a page ("elements"). Phase 3a has one kind: the pen stroke.
 * Later phases add shapes, equations, text, images, ... to the `elementSchema` union.
 *
 * All positions are in millimetres on the page (see paper.ts).
 */
import { z } from 'zod';
import { idSchema } from './ids.ts';
import { paletteColourSchema } from './palette.ts';
import { sortKeySchema } from './sort-keys.ts';

/** Limits that keep one broken or hostile stroke from making a page huge. */
export const MAX_STROKE_POINTS = 10_000;
export const MAX_COORDINATE_MM = 100_000;
export const MIN_STROKE_WIDTH_MM = 0.1;
export const MAX_STROKE_WIDTH_MM = 10;

const coordinate = z.number().min(-MAX_COORDINATE_MM).max(MAX_COORDINATE_MM);

/** One recorded point: x and y in mm, and the pen pressure from 0 to 1. */
export const strokePointSchema = z.tuple([coordinate, coordinate, z.number().min(0).max(1)]);
// A "tuple" is an array of fixed length where each position has its own type.

export type StrokePoint = z.infer<typeof strokePointSchema>;

export const strokeToolSchema = z.enum(['pen']); // 'pencil' and 'highlighter' follow in 3b

export const strokeSchema = z.object({
  id: idSchema,
  type: z.literal('stroke'),
  /** Sort key for the drawing order: higher keys lie on top. */
  z: sortKeySchema,
  tool: strokeToolSchema,
  /** A palette name, so dark mode can show its own shade without changing the data. */
  colour: paletteColourSchema,
  /** Base width in mm. */
  width: z.number().min(MIN_STROKE_WIDTH_MM).max(MAX_STROKE_WIDTH_MM),
  /** True when the width follows the pen pressure; false for mouse and finger (even width). */
  pressure: z.boolean(),
  /** The raw points as recorded (not the drawn outline), so smoothing can improve later. */
  points: z.array(strokePointSchema).min(1).max(MAX_STROKE_POINTS),
});

export type Stroke = z.infer<typeof strokeSchema>;

/** Any element. A discriminated union: the `type` field says which kind it is. */
export const elementSchema = z.discriminatedUnion('type', [strokeSchema]);

export type Element = z.infer<typeof elementSchema>;
