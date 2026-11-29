/**
 * Readable own colours (Phase 3b): an ink colour you picked yourself is saved as it is, but on
 * screen it must stand out from the paper. If its contrast with the paper is below 3:1 (the
 * WCAG level for graphics, the same the palette colours were tested with), it is shown lighter
 * on dark paper or darker on light paper, just enough to reach 3:1.
 *
 * Lightness is changed in OKLCH, a colour space where "lightness" matches what eyes see and
 * the hue (h) and colourfulness (C) stay as they are. Plain RGB would shift the hue (a dark
 * yellow turns brownish-green). Colours outside what a screen can show lose some colourfulness
 * until they fit.
 *
 * The formulas are the published ones: WCAG 2 contrast, and OKLab by Björn Ottosson (2020).
 */

/** The contrast that own colours reach on their paper. */
export const MIN_INK_CONTRAST = 3;

type Rgb = [number, number, number]; // 0–1, sRGB as on screen

/** "#rrggbb" or the short "#rgb" (built CSS shortens "#ffffff" to "#fff"). */
export function parseHex(hex: string): Rgb {
  let value = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim())?.[1];
  if (!value) throw new Error(`Not a colour: ${hex}`);
  if (value.length === 3) value = [...value].map((digit) => digit + digit).join('');
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255) as Rgb;
}

/** Any "#rgb" or "#rrggbb" as lower-case "#rrggbb" (what `<input type="color">` needs). */
export function normaliseHex(hex: string): string {
  return toHex(parseHex(hex));
}

export function toHex(rgb: Rgb): string {
  return `#${rgb
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, c)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** sRGB value on screen → linear light (what the formulas work with). */
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** How bright a colour looks (WCAG "relative luminance", 0 = black, 1 = white). */
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(toLinear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two colours: 1 (same) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(parseHex(a));
  const lb = luminance(parseHex(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

interface Oklch {
  l: number;
  c: number;
  h: number;
}

export function toOklch(rgb: Rgb): Oklch {
  const [r, g, b] = rgb.map(toLinear) as Rgb;
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  return { l: L, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

/** OKLCH → sRGB; may be outside 0–1 when the screen cannot show the colour. */
function fromOklchRaw({ l, c, h }: Oklch): Rgb {
  const A = c * Math.cos(h);
  const B = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m_ = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s_ = (l - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    fromLinear(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
    fromLinear(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
    fromLinear(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707619258 * s_),
  ];
}

const inGamut = (rgb: Rgb) => rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4);

/** OKLCH → a colour the screen can show: less colourful if needed, same lightness and hue. */
export function fromOklch(colour: Oklch): Rgb {
  const rgb = fromOklchRaw(colour);
  if (inGamut(rgb)) return rgb;
  let low = 0;
  let high = colour.c;
  for (let i = 0; i < 20; i++) {
    const c = (low + high) / 2;
    if (inGamut(fromOklchRaw({ ...colour, c }))) low = c;
    else high = c;
  }
  return fromOklchRaw({ ...colour, c: low });
}

/**
 * The colour to show for ink `ink` on `paper` (both "#rrggbb"): itself when it reaches 3:1,
 * otherwise the nearest lightness (lighter on dark paper, darker on light paper) that does.
 */
export function readableInk(ink: string, paper: string, minimum = MIN_INK_CONTRAST): string {
  try {
    return shade(ink, paper, minimum);
  } catch {
    return ink; // a paper colour that is not "#rrggbb" (never expected): the colour as picked
  }
}

function shade(ink: string, paper: string, minimum: number): string {
  const target = minimum + 0.05; // a little extra, so rounding to hex never drops below
  if (contrastRatio(ink, paper) >= target) return ink.toLowerCase();
  const colour = toOklch(parseHex(ink));
  const paperIsDark = luminance(parseHex(paper)) < 0.18;
  // Search the lightness between the ink's own and the far end (white or black).
  let near = colour.l;
  let far = paperIsDark ? 1 : 0;
  const hexAt = (l: number) => toHex(fromOklch({ ...colour, l }));
  if (contrastRatio(hexAt(far), paper) < target) return hexAt(far); // the best there is
  for (let i = 0; i < 24; i++) {
    const middle = (near + far) / 2;
    if (contrastRatio(hexAt(middle), paper) >= target) far = middle;
    else near = middle;
  }
  return hexAt(far);
}
