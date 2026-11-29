/**
 * Draws the debug overlay (contact-log.ts) on its own canvas above everything: each contact as
 * an ellipse of the size the device reported, in one colour for accepted and another for
 * ignored, with a short label; and a list of the newest contacts in the top-left corner, as text
 * that can be read from a screenshot. Lifted contacts fade out.
 */
import { CONTACT_KEEP_MS, describeContact, type Contact } from '../input/contact-log.ts';

export interface DebugColours {
  accepted: string;
  rejected: string;
  /** Behind the text, so it is readable over ink and paper. */
  panel: string;
  text: string;
}

/** Contacts are drawn at least this big (px), so a 1 × 1 report is still visible. */
const MIN_DRAWN_PX = 10;
const LIST_LINES = 8;
const LINE_HEIGHT = 16;

export function drawContacts(
  ctx: CanvasRenderingContext2D,
  contacts: readonly Contact[],
  newest: readonly Contact[],
  now: number,
  colours: DebugColours,
): void {
  ctx.font = '12px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  for (const contact of contacts) {
    const age = contact.end === null ? 0 : now - contact.end;
    ctx.globalAlpha = Math.max(0.15, 1 - age / CONTACT_KEEP_MS);
    const colour = contact.decision.accepted ? colours.accepted : colours.rejected;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.setLineDash(contact.decision.accepted ? [] : [4, 3]);
    ctx.beginPath();
    ctx.ellipse(
      contact.x,
      contact.y,
      Math.max(MIN_DRAWN_PX, contact.width) / 2,
      Math.max(MIN_DRAWN_PX, contact.height) / 2,
      0,
      0,
      2 * Math.PI,
    );
    ctx.stroke();
    const label = `${contact.kind} ${Math.round(contact.width)}×${Math.round(contact.height)} ${
      contact.decision.accepted ? '✓' : '✗'
    }`;
    const right = contact.x + Math.max(MIN_DRAWN_PX, contact.width) / 2 + 4;
    drawLabel(ctx, label, right, contact.y, colours, colour);
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  newest.slice(0, LIST_LINES).forEach((contact, i) => {
    const colour = contact.decision.accepted ? colours.accepted : colours.rejected;
    drawLabel(ctx, describeContact(contact, now), 8, 14 + i * LINE_HEIGHT, colours, colour);
  });
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  colours: DebugColours,
  mark: string,
): void {
  const width = ctx.measureText(text).width;
  ctx.fillStyle = colours.panel;
  ctx.fillRect(x - 2, y - LINE_HEIGHT / 2, width + 10, LINE_HEIGHT);
  ctx.fillStyle = mark; // a small square in the decision's colour, then the text
  ctx.fillRect(x, y - 3, 6, 6);
  ctx.fillStyle = colours.text;
  ctx.fillText(text, x + 8, y);
}
