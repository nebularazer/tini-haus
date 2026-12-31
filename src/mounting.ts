import { exteriorCount, along, angle, clamp, dist, len, project, type Electrical, type Plan } from "./model";

export function modulesFor(pt: Electrical) {
  return pt.frame?.modules ?? (pt.kind === "Doppelsteckdose" || pt.kind === "Außensteckdose" ? ["Steckdose", "Steckdose"] : [pt.kind]);
}

export function mountSize(pt: Electrical, ceiling: number) {
  const count = modulesFor(pt).length;
  const vertical = !!pt.frame?.vertical;
  const overhead = pt.kind === "Deckenleuchte" || pt.kind === "WLAN-Access-Point";
  const lamp = pt.kind === "Wandleuchte" || overhead;
  const span = 8.5 + 7.1 * (count - 1);
  const width = pt.kind==="Wallbox"?34:lamp ? 20 : vertical ? 8.5 : span;
  const height = pt.kind==="Wallbox"?46:lamp ? 16 : vertical ? span : 8.5;
  const min = overhead ? 0 : Math.ceil(height / 2);
  const max = ceiling - min;
  const control = modulesFor(pt).some(k => k.endsWith("schalter") || k === "Dimmer" || k === "Taster");
  const fallback = pt.kind==="Wallbox"?120:overhead ? ceiling : lamp ? 180 : control ? 105 : 30;
  const center = clamp(pt.height ?? fallback, min, max);
  return { width, height, min, max, center, overhead };
}

// The persisted XY is the user's reference point. Find the closest usable wall
// face, excluding zones and any openings intersecting the plate at this height.
export function mounting(p: Plan, pt: Electrical) {
  const size = mountSize(pt, p.height);
  if (size.overhead) return undefined;
  const outside = pt.kind === "Außensteckdose";
  const half = size.width / 2 + 1;
  let closest: { x: number; y: number; wall: number; rotation: number; distance: number } | undefined;
  p.walls.forEach((v, wall) => {
    if ((outside && wall >= exteriorCount(p)) || v.zone || v.open || len(v) < 2 * half) return;
    const a = angle(v), center = project(v, pt);
    const side = wall < exteriorCount(p) ? (p.outline || wall < 2 ? 1 : -1) * (outside ? -1 : 1) :
      (pt.y - center.y) * Math.cos(a) - (pt.x - center.x) * Math.sin(a) >= 0 ? 1 : -1;
    const rotation = a + (side < 0 ? Math.PI : 0);
    const inset = half + (wall < exteriorCount(p) ? 16 : 0);
    let spans = [[inset, len(v) - inset]];
    for (const o of p.openings) {
      if (o.wall !== wall || size.center + size.height / 2 < o.s - 2 ||
        size.center - size.height / 2 > o.s + o.h + 2) continue;
      const left = o.at - o.w / 2 - half, right = o.at + o.w / 2 + half;
      spans = spans.flatMap(([l, r]) => [[l, Math.min(r, left)], [Math.max(l, right), r]])
        .filter(([l, r]) => r >= l);
    }
    for (const [l, r] of spans) {
      if (r < l) continue;
      const axis = along(v, clamp(center.at, l, r));
      const face = {
        x: axis.x - Math.sin(rotation) * v.t / 2,
        y: axis.y + Math.cos(rotation) * v.t / 2,
      };
      const distance = dist(pt, face);
      if (!closest || distance < closest.distance)
        closest = { ...face, wall, rotation, distance };
    }
  });
  return closest;
}

export function snapDevice(p: Plan, pt: Electrical) {
  const face = mounting(p, pt);
  if (face && (pt.kind === "Außensteckdose" || face.distance <= 35)) {
    if(p.outline && pt.kind==="Außensteckdose"){pt.x=Math.max(0,face.x);pt.y=Math.max(0,face.y);return}
    pt.x = Math.round(face.x * 10) / 10;
    pt.y = Math.round(face.y * 10) / 10;
  }
}
