import { tvStand } from "./model";
import { along, angle, doubleLeaf, flipped, len, type Plan, type Point } from "./model";

type Shape = Point[];
export type Warning = {
  title: string;
  detail: string;
  shapes: Shape[];
  gap?: number;
  item?: number;
  other?: number;
  opening?: number;
};

function local(center: Point, rotation: number) {
  const c = Math.cos(rotation), s = Math.sin(rotation);
  return (x: number, y: number) => ({
    x: center.x + x * c - y * s, y: center.y + x * s + y * c,
  });
}
function box(center: Point, rotation: number, width: number, depth: number) {
  const at = local(center, rotation), x = width / 2, y = depth / 2;
  return [at(-x, -y), at(x, -y), at(x, y), at(-x, y)];
}
function range(shape: Shape, x: number, y: number) {
  let min = Infinity, max = -Infinity;
  for (const pt of shape) {
    const n = x * pt.x + y * pt.y;
    min = Math.min(min, n);
    max = Math.max(max, n);
  }
  return { min, max };
}
// Convex separating axes, including the edges of the sampled door arc.
function overlaps(a: Shape, b: Shape) {
  for (const shape of [a, b]) {
    for (let i = 0; i < shape.length; i++) {
      const u = shape[i], v = shape[(i + 1) % shape.length];
      const x = u.y - v.y, y = v.x - u.x;
      const A = range(a, x, y), B = range(b, x, y);
      if (Math.min(A.max - B.min, B.max - A.min) <= Math.hypot(x, y) * 0.1) return false;
    }
  }
  return true;
}

export function inspectPlan(p: Plan) {
  const warnings: Warning[] = [], gaps: Warning[] = [];
  const limit = p.clearance ?? 80;
  const furniture = p.items.flatMap((f, item) => f.kind === "Teppich" ? [] : [{
    item, name: f.kind, shape: box(f, f.r * Math.PI / 180, f.w, f.d),
  }]);
  const walls = p.walls.flatMap((v, i) => v.zone ? [] : [{
    name: "Wand " + (i + 1), wall: i,
    shape: box(along(v, len(v) / 2), angle(v), len(v) + v.t, v.t),
  }]);
  const objects = [...furniture, ...walls].map(obj => ({
    ...obj, x: range(obj.shape, 1, 0), y: range(obj.shape, 0, 1),
  }));
  p.openings.forEach((o, opening) => {
    if (!o.door) return;
    const wall = p.walls[o.wall], at = local(along(wall, o.at), angle(wall));
    const swing = flipped(o) ? -1 : 1;
    const width = doubleLeaf(o) ? o.w / 2 : o.w;
    const sectors = o.style === "Durchgang" || o.style === "Schiebetür" ? [] :
      (doubleLeaf(o) ? [1, -1] : [o.hingeRight ? -1 : 1]).map(dir => {
        const hinge = -dir * o.w / 2, offset = wall.t / 2 * swing;
        return [at(hinge, offset), ...Array.from({ length: 25 }, (_, j) => {
          const a = j * Math.PI / 48;
          return at(hinge + dir * width * Math.cos(a), offset + swing * width * Math.sin(a));
        })];
      });
    const passage = box(along(wall, o.at), angle(wall), o.w, wall.t + 20);
    for (const obj of objects) {
      if ("wall" in obj && obj.wall === o.wall) continue;
      const obstruction = sectors.find(s => overlaps(obj.shape, s)) ??
        ("item" in obj && overlaps(obj.shape, passage) ? passage : undefined);
      if (obstruction) warnings.push({ title: "Tür blockiert", detail: "Tür · " + obj.name,
        shapes: [obstruction, obj.shape], opening, item: "item" in obj ? obj.item : undefined });
    }
  });

  for (let i = 0; i < objects.length; i++) {
    const a = objects[i];
    for (let j = i + 1; j < objects.length; j++) {
      const b = objects[j];
      if (Math.max(a.x.min - b.x.max, b.x.min - a.x.max,
        a.y.min - b.y.max, b.y.min - a.y.max) >= limit) continue;
      if ("item" in a && "item" in b &&
          (tvStand(p.items, p.items[a.item]) === p.items[b.item] ||
           tvStand(p.items, p.items[b.item]) === p.items[a.item])) continue;
      const kinds = [a.name, b.name];
      if (kinds.includes("Küchenzeile") && kinds.some(k => ["Spüle", "Herd"].includes(k))) continue;
      if (kinds.includes("Stuhl") && kinds.some(k => ["Schreibtisch", "Esstisch"].includes(k))) continue;
      const detail = kinds.join(" · ");
      const other = "item" in b ? b.item : undefined;
      const item = "item" in a ? a.item : undefined;
      if (overlaps(a.shape, b.shape)) {
        if (item !== undefined) warnings.push({ title: "Überschneidung", detail, item, other, shapes: [a.shape, b.shape] });
        continue;
      }
      // Only report facing edges with a useful shared span, not diagonal corners.
      const u = a.shape[0], v = a.shape[1], w = b.shape[0], z = b.shape[1];
      const rotation = Math.atan2(v.y - u.y, v.x - u.x);
      if (Math.abs(Math.sin(2 * (rotation - Math.atan2(z.y - w.y, z.x - w.x)))) > 1e-5) continue;
      for (const axis of [rotation, rotation + Math.PI / 2]) {
        const x = Math.cos(axis), y = Math.sin(axis);
        const A = range(a.shape, x, y), B = range(b.shape, x, y);
        const start = Math.min(A.max, B.max), end = Math.max(A.min, B.min);
        const gap = end - start;
        if (gap < 20 || gap >= limit - 1e-6) continue;
        const C = range(a.shape, -y, x), D = range(b.shape, -y, x);
        const low = Math.max(C.min, D.min), high = Math.min(C.max, D.max);
        if (high - low < 40) continue;
        const at = local({ x: 0, y: 0 }, axis);
        const strip = [at(start, low), at(end, low), at(end, high), at(start, high)];
        if (objects.some(o => o !== a && o !== b && overlaps(strip, o.shape))) continue;
        gaps.push({ title: Math.round(gap) + " cm Abstand", detail, gap, shapes: [strip], item, other });
      }
    }
  }
  return warnings.concat(gaps.sort((a, b) => a.gap! - b.gap!));
}
