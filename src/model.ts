import {blinds,gardenElectricalV1} from "./gardenElectrical";
export type Point = { x: number; y: number };
export const materials = ["Trockenbau", "Holz", "Ziegel", "Beton"] as const;
export const radios = ["Decken-AP · PoE", "UniFi U6 Pro", "UniFi U7 Pro", "FRITZ!Box 7590 AX", "FRITZ!Box 5690 Pro"] as const;
export type Wall = Point & { open?:boolean; locked?:boolean; material?: typeof materials[number]; end: Point; t: number; zone?: boolean };
export const doorFinishes = ["Anthrazit", "Weiß", "Eiche", "Nussbaum", "Salbeigrün"] as const;
export const doorColors = {
  Anthrazit: "#394249", Weiß: "#faf9f4", Eiche: "#d0aa7e", Nussbaum: "#80543b", Salbeigrün: "#869986",
};
// Only legacy rectangles have implicit outer walls. New contours store
// their edges first, clockwise, with the interior to the right in plan view.
export const exteriorCount=(p:Plan)=>p.outline?.length??4;
export const isEntrance = (o: Opening,p:Plan) => o.door && o.wall < exteriorCount(p) && !o.style;
export const doorFinish = (o: Opening,p:Plan) =>
  o.finish ?? (isEntrance(o,p)||isGate(o) ? "Anthrazit" : hasBlind(o,p) ? "Weiß" : "Eiche");
export const gates=["Sektionaltor","Rolltor","Schwingtor","Flügeltor"] as const;
export const isGate=(o:Opening)=>gates.some(g=>g===o.style);
export const roofs=["Walmdach","Flachdach","Pultdach","Satteldach","Ohne Dach"] as const;
export type Opening = {
  uid?:number;
  frosted?: boolean;
  finish?: typeof doorFinishes[number];
  wall: number;
  at: number;
  w: number;
  h: number;
  s: number;
  door: boolean;
  flip?: boolean;
  style?: typeof gates[number] | "Terrassentür" | "Doppeltür" | "Schiebetür" | "Durchgang";
  hingeRight?: boolean;
  blind?: "Rollladen" | "ZIP-Screen";
  blindClosed?: boolean;
  sash?: "Fest" | "Einflügelig" | "Zweiflügelig";
};
export type Item = Point & {
  clearance?:boolean; detached?: boolean;
  surface?: "Holz"|"Stoff"|"Lack"|"Metall"; lift?: number; finish?: string; group?: number;
  sourceName?:string;
  hood?: boolean;
  kind: string;
  w: number;
  d: number;
  h: number;
  r: number;
};
export type Label = Point & { name: string; floor: number; floorColor?:string };
export const moduleKinds = [
  "Steckdose", "Doppelsteckdose", "Netzwerkdose", "Lichtschalter", "Doppelschalter",
  "Jalousieschalter", "Markisenschalter", "TV-Dose", "USB-Steckdose", "Dimmer", "Taster",
] as const;
export type ModuleKind = typeof moduleKinds[number];
export type Frame = { modules: ModuleKind[]; vertical: boolean };
export const defaultFrame: Frame = {
  modules: ["Steckdose", "Steckdose", "Steckdose", "Netzwerkdose"], vertical: false,
};
export const electricalKinds = [
  "Kombirahmen", "Außensteckdose", "Wallbox", ...moduleKinds, "Deckenleuchte", "Wandleuchte", "Starkstrom", "WLAN-Access-Point",
] as const;
export type ElectricalKind = typeof electricalKinds[number];
export type Electrical = Point & { uid?:number; links?:{channel:string;target:number;building?:string}[]; actions?:{channel:string;note:string}[]; group?: number; amps?: number; phases?: 1|2|3; radio?: typeof radios[number]; power?: number; kind: ElectricalKind; on?: boolean; note: string; height?: number; frame?: Frame };
export function powerConnection(pt: Electrical) {
  const socket = (kind: ElectricalKind) => kind === "Steckdose" || kind === "Doppelsteckdose";
  return pt.kind==="Wallbox" || socket(pt.kind) || pt.kind === "Starkstrom" || pt.kind === "Außensteckdose" ||
    (pt.kind === "Kombirahmen" && pt.frame?.modules.some(socket));
}
export function currentLabel(pt: Electrical) {
  if (!pt.amps || !powerConnection(pt)) return "";
  return (pt.phases ? pt.phases + " × " : "") + String(pt.amps).replace(".", ",") + " A";
}

export type Mark = Point & { free?:boolean; end: Point; text?: string; offset: number; print: boolean };
export type Reference = Point & { id: string; width: number; ratio: number; rotation: number; opacity: number; hidden?: boolean };
export type Plan = {
  buildingId?:string;
  roof?:typeof roofs[number];
  peers?:Plan[]; // transient editing context, never serialized
  outline?:Point[];
  marks?: Mark[];
  reference?: Reference;
  band?: number;
  solar?: boolean;
  awning?: boolean;
  boundary?: Point[];
  annexes?: import("./annex").Annex[];
  turn?: number;
  outdoor?: import("./deck").OutdoorUnit;
  electrical?: Electrical[];
  deck?: import("./deck").Deck;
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
const W = 1608,
  H = 832;
export const floors = [
  "Eiche natur",
  "Eiche hell",
  "Nussbaum",
  "Fliesen sand",
  "Feinsteinzeug",
  "Beton",
  "Teppich", "Sichtbeton", "Epoxidharzboden", "Garagenfliesen", "Pflastersteine", "Gummiboden",
];
export const colors = [
  "#ebd6b9",
  "#f3e5cf",
  "#bd9878",
  "#e6e1d7",
  "#d6dedb",
  "#cfcfca",
  "#c9d1c0", "#bcbab3", "#94a4ae", "#878d8d", "#aa9f90", "#545858",
];
export const vehicles:Record<string,number[]>={Kleinwagen:[175,380,148],Kompaktwagen:[180,430,148],Limousine:[185,475,145],Kombi:[185,485,150],SUV:[190,470,170],Van:[200,500,190]};
export const catalog: Record<string, number[]> = {
  ...vehicles,
  Platzhalter: [60,60,80],
  Liege: [72, 187, 35],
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
  Flachbildfernseher: [124, 26, 78],
  Geschirrspüler: [60, 60, 91],
  Backofen: [60, 60, 91],
  Gefrierschrank: [60, 65, 185],
  Waschmaschine: [60, 60, 87],
  Trockner: [60, 65, 87],
  Wärmepumpe: [60, 60, 180],
  Speicher: [70, 70, 175],
  Wäscheständer: [120, 55, 100],
  Pflanze: [60, 60, 95],
};
export const appliances = ["Flachbildfernseher", "Waschmaschine", "Trockner", "Geschirrspüler",
  "Kühlschrank", "Gefrierschrank", "Backofen", "Herd", "Wärmepumpe", "Speicher"];

export function elevation(items:Item[], f:Item):number {
  const support=tvStand(items,f);
  return f.lift ?? (support ? (support.lift ?? 0)+support.h : 0);
}
export function tvStand(items: Item[], tv: Item) {
  if (tv.lift != null || tv.kind !== "Flachbildfernseher") return;
  return items.find(f => {
    if (f.kind !== "Sideboard") return false;
    const a = f.r * Math.PI / 180, x = tv.x - f.x, y = tv.y - f.y;
    return Math.abs(x*Math.cos(a) + y*Math.sin(a)) <= f.w/2 &&
      Math.abs(y*Math.cos(a) - x*Math.sin(a)) <= f.d/2;
  });
}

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
  name: "Standard",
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
    { ...win(0, 915, 110, 110, 105), frosted: true },
    win(0, 1220),
    door(1, 106, 88),
    win(2, 270, 148, 0, 215),
    win(2, 546, 145, 0, 215),
    win(2, 793, 56),
    door(2, 909, 100, true),
    { ...win(2, 1035, 56, 120, 95), frosted: true },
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

function sockets(x: number, y: number, height = 30, count = 2, ...extras: ModuleKind[]): Electrical {
  return {x, y, height, note: "", kind: "Kombirahmen",
    frame: {vertical: false, modules: [...Array<ModuleKind>(count).fill("Steckdose"), ...extras]}};
}

// Shared links reference this exact layout. Keep v1 stable when revising the template.
export const gardenSocketsV1 = [
  // Media, sofa, dining and kitchen worktops.
  sockets(548, 174, 45, 3, "Netzwerkdose", "TV-Dose"),
  sockets(109, 32), sockets(32, 292), sockets(465, 708, 115),
  sockets(32, 570, 115), sockets(357, 800, 115, 3), sockets(465, 649, 30, 1),
  sockets(677, 570, 115, 3), sockets(677, 735, 115),
  // Bedside, dressing, hall and home office.
  sockets(821, 32, 65, 2, "USB-Steckdose"), sockets(1019, 32, 65, 2, "USB-Steckdose"),
  sockets(1140, 338), sockets(675, 338), sockets(689, 695), sockets(1270, 488),
  sockets(1308, 32, 30, 3, "Netzwerkdose"), sockets(1518, 32, 30, 3),
  sockets(1576, 235), sockets(1186, 250),
  // Laundry, utility worktop and vanity.
  sockets(1576, 597, 115), sockets(1576, 496, 115), sockets(1455, 800),
  sockets(1338, 514, 115),
];

export const gardenSocketsV2: Electrical[] = [
    sockets(620, 350), sockets(910, 350), sockets(1195, 488),
    {kind: "Außensteckdose", x: 0, y: 45, height: 55, note: ""},
    {kind: "Außensteckdose", x: 0, y: 738, height: 55, note: ""},
    ...gardenSocketsV1,
];

export const gardenDevicesV1=gardenElectricalV1(gardenSocketsV2);

// Garden at left. The extra space within the fixed slab goes to the living
// area and the corridor, keeping the bedroom and dressing room clear sizes.
export const garden: Plan = {
  ...original,
  name: "Garten V3",
  north: 90,
  area: 700, plot: 20, offset: 4.7, side: 1.2,
  deck: { enabled: true, furnished: true, side: 3, width: H, depth: 400, offset: 0 },
  outdoor: { side: 1, offset: 666, gap: 35, width: 110, depth: 45, height: 95 },
  electrical: structuredClone(gardenDevicesV1),
  walls: [
    ...original.walls.slice(0, 4),
    wall(554, 16, 554, 344),    // 4 living / dressing
    wall(554, 344, 1592, 344),  // 5 corridor
    wall(796, 16, 796, 344),    // 6 dressing / bedroom
    wall(1180, 16, 1180, 344),  // 7 bedroom / office
    wall(471, 494, 471, 816),   // 8 pantry
    wall(471, 494, 683, 494),
    wall(683, 494, 683, 816),
    wall(870, 644, 870, 816),   // 11 guest WC
    wall(870, 644, 1032, 644),
    wall(864, 494, 1344, 494),  // 13 wardrobe and bath
    wall(1032, 494, 1032, 816),
    wall(1344, 344, 1344, 816), // 15 utility
    wall(548, 344, 548, 494, 0, true),
    wall(683, 494, 864, 494, 0, true),
    wall(870, 494, 870, 644, 0, true), // open wardrobe facing the entrance
  ],
  openings: [
    { ...door(3, 433, 160, true), style: "Doppeltür", uid: blinds.terrace },
    { ...win(3, 188, 245), uid: blinds.panorama },
    { ...door(0, 310, 150), style: "Doppeltür", uid: blinds.living },
    { ...win(0, 676, 83), uid: blinds.dressing },
    { ...door(0, 1100, 130), style: "Doppeltür", uid: blinds.bedroom },
    { ...win(0, 1405, 168), uid: blinds.desk },
    { ...win(1, 165, 135), uid: blinds.officeSide },
    { ...win(1, 754, 53), uid: blinds.utility },
    { ...win(2, 193, 135), uid: blinds.kitchen },
    { ...win(2, 562, 90), uid: blinds.pantry },
    door(2, 760, 100, true),
    { ...win(2, 947, 75), frosted: true, uid: blinds.wc },
    { ...win(2, 1206, 105), frosted: true, uid: blinds.bath },
    { ...door(8, 63, 88), style: "Schiebetür" },
    { ...door(11, 108, 84, true), hingeRight: true },
    // Both openings are centred at x = 1115 cm, with a clear path between.
    { ...door(5, 1115 - 554, 90, true), hingeRight: true },
    door(13, 1115 - 864),
    { ...door(6, 261, 90), style: "Durchgang" },
    door(5, 1253 - 554, 90, true),
    door(15, 63, 90, true),
  ],
  labels: [
    label("Wohnen & Essen", 407, 375),
    label("Speisekammer", 576, 587, 3),
    label("Eingang", 782, 577, 3),
    label("Gäste-WC", 944, 704, 4),
    label("Garderobe", 940, 534, 3),
    label("Flur", 1052, 420),
    label("Bad", 1207, 586, 4),
    label("Schlafzimmer", 938, 282, 1),
    label("Ankleide", 675, 235, 1),
    label("Büro", 1368, 244, 1),
    label("HWR", 1454, 492, 3),
  ],
  items: [
    // Open kitchen, six seats, corner sofa and terrace.
    item("Küchenzeile", 62, 673, -90, 254, 60),
    item("Küchenzeile", 163, 770, 180, 140, 60),
    item("Geschirrspüler", 263, 770, 180),
    item("Küchenzeile", 379, 770, 180, 172, 60),
    item("Küchenzeile", 435, 708, 90, 63, 60),
    item("Herd", 62, 643, -90),
    item("Spüle", 193, 770, 180, 84),
    item("Kühlschrank", 435, 644, 90, 64, 60),
    item("Esstisch", 236, 486),
    ...[174, 236, 298].flatMap(x => [
      item("Stuhl", x, 415), item("Stuhl", x, 557, 180),
    ]),
    item("Teppich", 245, 193, 0, 310, 236),
    item("Sofa", 134, 192, -90, 229, 86),
    item("Sessel", 224, 263, 180, 94, 88),
    item("Couchtisch", 298, 173, 0, 74),
    item("Sideboard", 527, 169, 90, 196, 40),
    item("Flachbildfernseher", 527, 169, 90),
    item("Pflanze", 64, 66, 0, 44, 44),
    item("Pflanze", 467, 64, 0, 46, 46),
    // 35 cm shelves and a 60 cm worktop leave a 105 cm aisle.
    item("Schrank", 494.5, 705, -90, 190, 35),
    item("Küchenzeile", 647, 650, 90, 300, 60),
    item("Schrank", 993, 569, 90, 137, 60),
    item("Sideboard", 915, 519, 0, 88, 36),
    item("WC", 995, 708, 90),
    item("Waschbecken", 914, 668, 0, 46, 36),
    item("Dusche", 1088, 750, 180, 100, 100),
    item("Badewanne", 1247, 762, 180),
    item("Waschbecken", 1308, 598, 90, 120, 60),
    item("WC", 1070, 624, -90),
    // Walk-in dressing room with an open connection at the foot of the bed.
    item("Schrank", 590, 185, -90, 306, 60),
    item("Schrank", 760, 122, 90, 180, 60),
    item("Doppelbett", 918, 132, 0, 174, 200),
    item("Nachttisch", 816, 55, 0, 26, 42),
    item("Nachttisch", 1020, 55, 0, 26, 42),
    item("Schrank", 1207, 125, -90, 184, 40),
    item("Schreibtisch", 1418, 70, 0, 168, 74),
    item("Stuhl", 1418, 134, 180),
    item("Sofa", 1450, 291, 180, 202, 90),
    item("Pflanze", 1542, 64),
    // Utility appliances and storage.
    item("Wärmepumpe", 1380, 770, -90, 60, 60),
    item("Speicher", 1385, 699, -90, 70, 70),
    item("Schrank", 1370, 610, -90, 94, 40),
    item("Schrank", 1370, 512, -90, 100, 40),
    item("Waschmaschine", 1544, 629, 90, 60, 64),
    item("Trockner", 1544, 568, 90, 60, 64),
    item("Sideboard", 1544, 507, 90, 60, 64),
    item("Wäscheständer", 1548, 411, 90, 120, 55),
  ],
};

// Wall coordinates run from the start to the end of the segment. Positive
// local Y points down on a horizontal wall, left on a vertical one.
export function flipped(o: Opening,p:Plan) {
  return o.flip ?? (!p.outline && (o.wall === 2 || o.wall === 3));
}
export function sashType(o: Opening) {
  return o.sash ?? (o.w > 125 ? "Zweiflügelig" : "Einflügelig");
}
export function doubleLeaf(o: Opening) {
  return o.door ? o.style === "Doppeltür" || o.style==="Flügeltor" : sashType(o) === "Zweiflügelig";
}

export function hasBlind(o: Opening,p:Plan) {
  return !o.door || (o.wall < exteriorCount(p) &&
    (o.style === "Doppeltür" || o.style === "Schiebetür" || o.style === "Terrassentür"));
}
