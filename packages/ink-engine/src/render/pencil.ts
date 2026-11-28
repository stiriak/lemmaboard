/**
 * The pencil's grain: a small tile of speckles in the ink colour, repeated over the stroke, so it
 * looks a little rough, like graphite on paper.
 *
 * The tile is made once (with a fixed "random" sequence, so every redraw looks the same and
 * nothing flickers) and kept per colour. One speckle is one screen pixel at every zoom: the
 * pattern is scaled against the zoom, so the grain stays fine instead of growing with the page.
 */

const TILE = 48;

let grain: HTMLCanvasElement | null = null;
const patterns = new Map<string, CanvasPattern>();

/** A fill style with the pencil grain in `colour`; `pixelsPerMm` = real pixels per page mm. */
export function pencilGrain(
  ctx: CanvasRenderingContext2D,
  colour: string,
  pixelsPerMm: number,
): CanvasPattern | string {
  let pattern = patterns.get(colour);
  if (!pattern) {
    const tile = colouredTile(colour);
    const made = tile && ctx.createPattern(tile, 'repeat');
    if (!made) return colour; // no canvas support: plain ink
    pattern = made;
    patterns.set(colour, pattern);
  }
  // The drawing works in mm; this makes one tile pixel one real pixel.
  pattern.setTransform(new DOMMatrix().scale(1 / pixelsPerMm));
  return pattern;
}

function colouredTile(colour: string): HTMLCanvasElement | null {
  const tile = document.createElement('canvas');
  tile.width = TILE;
  tile.height = TILE;
  const ctx = tile.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, TILE, TILE);
  // Keep the colour only where the grain is (its see-through-ness decides how much).
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(grainTile(), 0, 0);
  return tile;
}

/** Speckles: every pixel between 45 % and 100 % covered, in a fixed pseudo-random pattern. */
function grainTile(): HTMLCanvasElement {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = TILE;
  grain.height = TILE;
  const ctx = grain.getContext('2d')!;
  const image = ctx.createImageData(TILE, TILE);
  let seed = 20261129;
  const random = () => {
    // A tiny "linear congruential" generator: the same sequence every time.
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (let i = 0; i < TILE * TILE; i++) {
    image.data[i * 4 + 3] = Math.round(255 * (0.45 + 0.55 * random()));
  }
  ctx.putImageData(image, 0, 0);
  return grain;
}
