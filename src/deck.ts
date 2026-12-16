import { H, W, item, clamp, type Plan } from "./model";

export type Deck = {
  enabled: boolean;
  furnished?: boolean;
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
export function bounds(d: Deck, unit?: OutdoorUnit) {
  const extra = (side: number) => Math.max(d.enabled && d.side === side ? d.depth : 0,
    unit?.side === side ? unit.depth + unit.gap : 0);
  const left = -extra(3), top = -extra(0), right = W + extra(1), bottom = H + extra(2);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

export type OutdoorUnit = {
  side: number; offset: number; gap: number; width: number; depth: number; height: number;
};

export const defaultUnit: OutdoorUnit = {
  side: 1, offset: 525, gap: 45, width: 110, depth: 45, height: 95,
};

export function unitPosition(u: OutdoorUnit) {
  const offset = u.offset + u.width / 2, out = u.gap + u.depth / 2;
  return {
    x: u.side === 1 ? W + out : u.side === 3 ? -out : offset,
    y: u.side === 0 ? -out : u.side === 2 ? H + out : offset,
    rotation: [180, -90, 0, 90][u.side],
  };
}

export function unitAt(u: OutdoorUnit, x: number, y: number) {
  const gaps = [-y, x - W, y - H, -x];
  const side = gaps.indexOf(Math.max(...gaps));
  return { ...u, side,
    offset: clamp((side % 2 ? y : x) - u.width / 2, 0, span(side) - u.width),
    gap: clamp(gaps[side] - u.depth / 2, 0, 500),
  };
}

export function deckFurniture(d: Deck) {
  if (!d.enabled || !d.furnished || d.width<740 || d.depth<330) return [];
  const b=deckRect(d), a=[180,-90,0,90][d.side], t=a*Math.PI/180;
  function place(kind:string,x:number,z:number,r=0,w?:number,depth?:number) {
    return item(kind,b.x+b.w/2+x*Math.cos(t)-z*Math.sin(t),
      b.y+b.h/2+x*Math.sin(t)+z*Math.cos(t),a+r,w,depth);
  }
  const x = d.width*.26;
  return [place("Esstisch",x,15), ...[-62,0,62].flatMap(dx=>[
    place("Stuhl",x+dx,-51),place("Stuhl",x+dx,81,180)]),
    ...[-.21,-.34].map(u=>place("Liege",d.width*u,0,22)),
    ...[-1,1].map(s=>place("Pflanze",s*(d.width/2-42),d.depth/2-42,0,58,58))];
}
