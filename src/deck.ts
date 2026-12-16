import { H, W, clamp, type Plan } from "./model";

export type Deck = {
  enabled: boolean;
  side: number;
  width: number;
  depth: number;
  offset: number;
};

export const sides = ["Oben", "Rechts", "Unten", "Links"];
export const span = (side: number) => side % 2 ? H : W;
export function deckFor(p: Plan): Deck {
  if (p.deck) return p.deck;
  // Older drafts have no deck settings. Prefer a double garden door.
  const doors = p.openings.filter(o => o.door && o.wall < 4);
  const target = doors.find(o => o.style === "Doppeltür") ?? doors[0];
  const side = target?.wall ?? 3;
  return {
    enabled: true, side, width: 320, depth: 200,
    offset: clamp((target?.at ?? span(side) / 2) - 160, 0, span(side) - 320),
  };
}
export function deckRect(d: Deck) {
  const { side, width, depth, offset } = d;
  return {
    x: side === 3 ? -depth : side === 1 ? W : offset,
    y: side === 0 ? -depth : side === 2 ? H : offset,
    w: side % 2 ? depth : width,
    h: side % 2 ? width : depth,
  };
}
export function bounds(d: Deck) {
  const extra = (side: number) => d.enabled && d.side === side ? d.depth : 0;
  const left = -extra(3), top = -extra(0), right = W + extra(1), bottom = H + extra(2);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}
