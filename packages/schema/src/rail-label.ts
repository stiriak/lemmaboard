/**
 * Short labels (up to 3 characters) for notebook tiles on the rail, made from the notebook's
 * name: "Algebra Y9" → "AY9", "Year 9 Maths" → "Y9M", "Physics" → "Phy". The user can change
 * them; this only makes the first suggestion.
 */
import { z } from 'zod';

export const MAX_RAIL_LABEL_LENGTH = 3;

/**
 * Splits text into what a person sees as single characters. An emoji like 👩‍🏫 is several
 * JavaScript characters but one "grapheme"; cutting it in half would show garbage.
 */
function graphemes(text: string): string[] {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

export const railLabelSchema = z
  .string()
  .trim()
  .min(1)
  .refine((label) => graphemes(label).length <= MAX_RAIL_LABEL_LENGTH, {
    message: `must be at most ${MAX_RAIL_LABEL_LENGTH} characters`,
  });

/** The label suggested for a notebook name. Never empty. */
export function makeRailLabel(name: string): string {
  const words = name.split(/[\s\-_.,:;/\\()[\]]+/).filter((word) => word.length > 0);
  if (words.length === 0) return '?';

  let label: string[];
  if (words.length === 1) {
    // One word: its first three characters, "Physics" → "Phy".
    label = graphemes(words[0] ?? '').slice(0, MAX_RAIL_LABEL_LENGTH);
  } else {
    // Several words: the first character of each, but numbers are kept whole,
    // so "Algebra Y9" gives "AY9" and "Year 10 Maths" gives "Y10".
    label = words.flatMap((word) => {
      const characters = graphemes(word);
      if (/^\d+$/.test(word)) return characters;
      const digitsAfterFirst = word.slice((characters[0] ?? '').length).match(/^\d+/)?.[0] ?? '';
      return [characters[0] ?? '', ...digitsAfterFirst];
    });
    label = label.slice(0, MAX_RAIL_LABEL_LENGTH);
  }

  const [first = '?', ...rest] = label;
  return first.toLocaleUpperCase() + rest.join('');
}
