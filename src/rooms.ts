import clip, { type Pair, type Polygon } from "polygon-clipping";
import polylabel from "polylabel";
import { W, H, angle, len, type Plan, type Point } from "./model";
export function contains(poly: Polygon, { x, y }: Point) {
  let inside = false;
  for (const ring of poly)
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = ring[i - 1],
        [c, d] = ring[i];
      if (b > y != d > y && x < ((c - a) * (y - b)) / (d - b) + a)
        inside = !inside;
    }
  return inside;
}
export function rooms(p: Plan) {
  const cuts = p.walls.map((v) => {
    const c = Math.cos(angle(v)),
      s = Math.sin(angle(v)),
      t = v.zone ? 0.01 : v.t / 2,
      l = len(v);
    const pt = (a: number, b: number): Pair => [
      v.x + c * a - s * b,
      v.y + s * a + c * b,
    ];
    return [[pt(-t, -t), pt(l + t, -t), pt(l + t, t), pt(-t, t), pt(-t, -t)]];
  });
  const result = clip.difference(
    [
      [
        [0, 0],
        [W, 0],
        [W, H],
        [0, H],
        [0, 0],
      ],
    ],
    ...cuts,
  );
  return result
    .map((poly) => {
      const area =
        poly.reduce(
          (n, r) =>
            n +
            r
              .slice(1)
              .reduce((a, [x, y], i) => a + r[i][0] * y - x * r[i][1], 0),
          0,
        ) / 20000;
      const id = p.labels.findIndex((b) => contains(poly, b));
      const [x, y] =
        id < 0 ? polylabel(poly, 3) : [p.labels[id].x, p.labels[id].y];
      return {
        poly,
        area,
        id,
        ...(p.labels[id] ?? { name: "Raum", floor: 0 }),
        x,
        y,
      };
    })
    .filter((r) => r.area > 0.05)
    .sort((a, b) => (a.area > b.area ? -1 : 1));
}
export type Room = ReturnType<typeof rooms>[number];
