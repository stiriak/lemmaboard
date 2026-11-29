import type { Stroke } from '@lemmaboard/schema';
import { describe, expect, it } from 'vitest';
import { copyStrokes, strokesFromText, useInkClipboard } from './inkClipboard.ts';

const stroke: Stroke = {
  id: '0193a1b2-c3d4-7e5f-8a9b-000000000001',
  type: 'stroke',
  z: 'a0',
  tool: 'pen',
  colour: 'okabe:blue',
  width: 0.6,
  pressure: false,
  points: [[1, 2, 0.5]],
};

describe('ink clipboard', () => {
  it('keeps copied strokes for Paste and reads them back from the clipboard text', () => {
    const text = copyStrokes([stroke]);
    expect(useInkClipboard.getState().elements).toEqual([stroke]);
    expect(JSON.parse(text)).toMatchObject({ 'lemmaboard-ink': { schemaVersion: 1 } });
    expect(strokesFromText(text)).toEqual([stroke]);
  });

  it('ignores other text and anything broken', () => {
    expect(strokesFromText('hello')).toBeNull();
    expect(strokesFromText('{"lemmaboard-ink": 5}')).toBeNull();
    expect(strokesFromText('{"lemmaboard-ink": {"schemaVersion": 1, "elements": []}}')).toBeNull();
    // A stroke without points is refused by the schema.
    const broken = JSON.stringify({
      'lemmaboard-ink': { schemaVersion: 1, elements: [{ ...stroke, points: [] }] },
    });
    expect(strokesFromText(broken)).toBeNull();
    // From a newer Lemmaboard: refused, not half-read.
    expect(strokesFromText('{"lemmaboard-ink": {"schemaVersion": 99, "elements": []}}')).toBeNull();
  });
});
