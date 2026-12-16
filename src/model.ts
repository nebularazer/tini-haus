export type Point = { x: number; y: number };
export type Wall = Point & { end: Point; t: number; zone?: boolean };
export type Opening = {
  wall: number;
  at: number;
  w: number;
  h: number;
  s: number;
  door: boolean;
  flip?: boolean;
};
export type Item = Point & {
  kind: string;
  w: number;
  d: number;
  h: number;
  r: number;
};
export type Label = Point & { name: string; floor: number };
export type Plan = {
  name: string;
  walls: Wall[];
  openings: Opening[];
  items: Item[];
  labels: Label[];
  height: number;
  north: number;
  plot: number;
  area?: number;
  latitude?: number;
  longitude?: number;
  offset: number;
  side: number;
  date: string;
  time: number;
};
export const W = 1608,
  H = 832;
export const floors = [
  "Eiche natur",
  "Eiche hell",
  "Nussbaum",
  "Fliesen sand",
  "Feinsteinzeug",
  "Beton",
  "Teppich",
];
export const colors = [
  "#ebd6b9",
  "#f3e5cf",
  "#bd9878",
  "#e6e1d7",
  "#d6dedb",
  "#cfcfca",
  "#c9d1c0",
];
export const catalog: Record<string, number[]> = {
  Sofa: [235, 95, 78],
  Sessel: [85, 82, 75],
  Couchtisch: [85, 85, 42],
  Teppich: [300, 205, 1],
  Esstisch: [180, 90, 75],
  Stuhl: [46, 48, 85],
  Doppelbett: [188, 210, 65],
  Bett: [100, 205, 60],
  Nachttisch: [44, 42, 45],
  Schrank: [180, 60, 215],
  Sideboard: [170, 40, 65],
  Schreibtisch: [130, 65, 75],
  Küchenzeile: [240, 62, 92],
  Herd: [60, 60, 94],
  Spüle: [75, 60, 94],
  Kühlschrank: [60, 65, 190],
  Waschbecken: [65, 48, 85],
  WC: [40, 62, 44],
  Badewanne: [170, 75, 60],
  Dusche: [90, 90, 6],
  Waschmaschine: [60, 60, 87],
  Pflanze: [60, 60, 95],
};
export const item = (
  kind: string,
  x: number,
  y: number,
  r = 0,
  w = catalog[kind][0],
  d = catalog[kind][1],
): Item => ({ kind, x, y, r, w, d, h: catalog[kind][2] });
const wall = (
  x: number,
  y: number,
  a: number,
  b: number,
  t = 12,
  zone = false,
): Wall => ({ x, y, end: { x: a, y: b }, t, zone });
const win = (wall: number, at: number, w = 110, s = 90, h = 125): Opening => ({
  wall,
  at,
  w,
  h,
  s,
  door: false,
});
const door = (wall: number, at: number, w = 90, flip = false): Opening => ({
  ...win(wall, at, w, 0, 211),
  door: true,
  flip,
});
const label = (name: string, x: number, y: number, floor = 0) => ({
  name,
  x,
  y,
  floor,
});
export const original: Plan = {
  name: "Entwurf 1",
  height: 250,
  north: 0,
  plot: 20,
  area: 800,
  latitude: 50,
  longitude: 10,
  offset: 0,
  side: 0,
  date: "2026-06-21",
  time: 14,
  walls: [
    wall(0, 16, W, 16, 32),
    wall(W - 16, 0, W - 16, H, 32),
    wall(0, H - 16, W, H - 16, 32),
    wall(16, 0, 16, H, 32),
    wall(16, 450, 742, 450),
    wall(420, 450, 420, 816),
    wall(742, 450, 742, 816),
    wall(810, 16, 810, 330),
    wall(810, 330, 1592, 330),
    wall(1025, 16, 1025, 330),
    wall(1360, 16, 1360, 330),
    wall(1100, 465, 1100, 816),
    wall(980, 465, 980, 816),
    wall(980, 465, 1100, 465, 0, true),
    wall(980, 535, 1100, 535),
    wall(1100, 330, 1100, 465, 0, true),
    wall(742, 330, 810, 330, 0, true),
    wall(742, 330, 742, 450, 0, true),
  ],
  openings: [
    win(0, 230),
    win(0, 365),
    win(0, 485),
    door(0, 596, 90),
    win(0, 915, 110, 110, 105),
    win(0, 1220),
    door(1, 106, 88),
    win(2, 270, 148, 0, 215),
    win(2, 546, 145, 0, 215),
    win(2, 793, 56),
    door(2, 909, 100, true),
    win(2, 1035, 56, 120, 95),
    win(2, 1300, 100, 0, 215),
    win(2, 1418, 100, 0, 215),
    door(4, 310),
    door(6, 60, 86),
    door(8, 111, 88, true),
    door(8, 361, 88, true),
    door(8, 665, 80, true),
    door(12, 170, 80),
  ],
  labels: [
    label("Wohnen", 390, 308),
    label("Küche", 1315, 424),
    label("Schlafen", 225, 665),
    label("Zimmer 1", 1170, 212, 1),
    label("Zimmer 2", 565, 605, 1),
    label("Flur", 858, 518),
    label("Bad", 897, 196, 4),
    label("HWR", 1468, 199, 3),
    label("WC", 1040, 726, 4),
    label("Garderobe", 1040, 498, 1),
  ],
  items: [
    item("Teppich", 335, 202, 0, 330, 245),
    item("Sofa", 315, 123),
    item("Couchtisch", 320, 222),
    item("Sessel", 467, 222, 115),
    item("Pflanze", 85, 84, 0, 84, 84),
    item("Sideboard", 59, 239, 90, 175),
    item("Schrank", 606, 417, 0, 210, 50),
    item("Pflanze", 746, 93, 0, 78, 78),
    item("Schreibtisch", 767, 236, 90),
    item("Stuhl", 710, 234, 90),
    item("Doppelbett", 143, 609, -90),
    item("Nachttisch", 62, 487),
    item("Nachttisch", 62, 734),
    item("Schrank", 380, 675, 90, 225),
    item("Pflanze", 311, 752),
    item("Bett", 679, 686, 180),
    item("Schrank", 474, 559, 90, 180),
    item("Schreibtisch", 466, 730, -90, 125),
    item("Stuhl", 524, 724, -90),
    item("Bett", 1300, 147),
    item("Schreibtisch", 1070, 112, -90, 145),
    item("Stuhl", 1127, 108, 90),
    item("Schrank", 1282, 292, 0, 132),
    item("Badewanne", 976, 128, 90),
    item("WC", 851, 160, -90),
    item("Waschbecken", 852, 220, -90, 50),
    item("Dusche", 865, 80),
    item("Waschmaschine", 1401, 69),
    item("Schrank", 1400, 229, 90, 175),
    item("WC", 1058, 760, 180),
    item("Waschbecken", 1064, 576, 90, 45),
    item("Schrank", 1039, 500, 0, 99, 48),
    item("Küchenzeile", 1544, 566, 90, 454),
    item("Spüle", 1543, 423, 90),
    item("Herd", 1543, 633, 90),
    item("Küchenzeile", 1141, 595, 90, 235),
    item("Esstisch", 1344, 610, 90),
    ...[551, 610, 669].flatMap((y) => [
      item("Stuhl", 1278, y, 90),
      item("Stuhl", 1410, y, -90),
    ]),
    item("Stuhl", 1344, 497),
    item("Stuhl", 1344, 723, 180),
    item("Pflanze", 1200, 386),
    item("Pflanze", 1505, 756),
  ],
};
export const len = (v: Wall) => Math.hypot(v.end.x - v.x, v.end.y - v.y);
export const angle = (v: Wall) => Math.atan2(v.end.y - v.y, v.end.x - v.x);
export const along = (v: Wall, a: number) => ({
  x: v.x + Math.cos(angle(v)) * a,
  y: v.y + Math.sin(angle(v)) * a,
});
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (n: number, a: number, b: number) =>
  Math.max(a, Math.min(n, b));
export const fmt = (n: number) => n.toFixed(2).replace(".", ",");
export function project(v: Wall, p: Point) {
  const a = clamp(
      (p.x - v.x) * Math.cos(angle(v)) + (p.y - v.y) * Math.sin(angle(v)),
      0,
      len(v),
    ),
    q = along(v, a);
  return { ...q, at: a, d: dist(p, q) };
}
export function fits(p: Plan) {
  return (
    p.walls.every((v) => len(v) >= 10) &&
    p.openings.every(
      (o, i) =>
        o.s + o.h <= p.height &&
        o.at >= o.w / 2 &&
        o.at + o.w / 2 <= len(p.walls[o.wall]) &&
        !p.openings.some(
          (b, j) =>
            j < i &&
            b.wall === o.wall &&
            Math.abs(b.at - o.at) < (b.w + o.w) / 2,
        ),
    )
  );
}
