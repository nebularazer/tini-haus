import { blindMesh } from "./blindMesh";
import { deckFor, deckRect, unitPosition } from "./deck";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { hasBlind, W, H, len, angle, colors, doubleLeaf, flipped, sashType, type Plan } from "./model";
import type { Room } from "./rooms";
export function world(
  p: Plan,
  rooms: Room[],
  walk: boolean,
  site: boolean,
  roof: boolean,
) {
  const scene = new T.Scene();
  scene.background = new T.Color(walk || site ? "#c5deea" : "#e9ede6");
  scene.fog = new T.FogExp2(scene.background, walk ? 0.0002 : 0.000032);
  const parts: T.BufferGeometry[] = [];
  const doors = new T.Group();
  scene.add(doors);
  const windows: Array<{
    index: number; open: T.Group; shut: T.Group; outward: boolean;
    blind: ReturnType<typeof blindMesh>;
  }> = [];
  let batch = parts;
  const doorParts: T.BufferGeometry[] = [];

  let transform = new T.Matrix4();
  function origin(x = 0, z = 0, a = 0) {
    transform.makeRotationY(-a).setPosition(x, 0, z);
  }
  function add(
    g: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
  ) {
    if (g.index) g = g.toNonIndexed();
    g.translate(x, y, z).applyMatrix4(transform);
    const c = new T.Color(color),
      n = g.attributes.position.count,
      arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    g.setAttribute("color", new T.BufferAttribute(arr, 3));
    g.deleteAttribute("uv");
    batch.push(g);
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    r = 0,
  ) {
    if (w <= 0 || h <= 0 || d <= 0) return;
    add(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y + h / 2,
      z,
    );
  }
  function ball(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    rough = false,
  ) {
    const g = rough
      ? new T.DodecahedronGeometry(1, 1)
      : new T.SphereGeometry(1, 14, 9);
    add(g.scale(w, h, d), c, x, y, z);
  }
  const white = "#fbf8ee",
    wood = "#c29b70",
    dark = "#504539",
    sage = "#879984",
    linen = "#e9e3d6";
  box(W / 2, -22, H / 2, W, 22, H, "#bbb3a5");
  const deck = deckFor(p);
  if (deck.enabled) {
    const { x, y, w, h } = deckRect(deck);
    origin(x + w / 2, y + h / 2, deck.side % 2 ? Math.PI / 2 : 0);
    box(0, -23, 0, deck.width - 1, 16, deck.depth - 1, "#93643e");
    const count = Math.ceil(deck.depth / 14);
    const step = deck.depth / count;
    for (let i = 0; i < count; i++) {
      const z = (i + 0.5) * step - deck.depth / 2;
      box(0, -7, z, deck.width, 5, step - 0.55,
        ["#c89462", "#c89c6d", "#bf8b5e", "#d0a478"][i % 4]);
    }
    origin();
  }
  function pane(parent: T.Object3D, x: number, y: number, w: number, h: number) {
    const glass = new T.Mesh(
      new T.BoxGeometry(w, h, 1),
      new T.MeshStandardMaterial({
        transparent: true, opacity: 0.22, color: "#9ecfe6", depthWrite: false,
      }),
    );
    glass.position.set(x, y, 0).applyMatrix4(transform);
    glass.quaternion.setFromRotationMatrix(transform);
    parent.add(glass);
    return glass;
  }
  const textures = new Map<number, T.CanvasTexture>();
  for (const r of rooms) {
    const f = r.floor;
    if (!textures.has(f)) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1024;
      const c = canvas.getContext("2d")!;
      c.fillStyle = colors[f];
      c.fillRect(0, 0, 1024, 1024);
      if (f < 5) {
        const step = f < 3 ? 64 : 256;
        for (let y = 0; y < 1024; y += step)
          for (
            let x = f < 3 ? -((y / 64) * 201) % 512 : 0;
            x < 1024;
            x += f < 3 ? 512 : 256
          ) {
            const w = f < 3 ? 512 : 256;
            c.fillStyle = "rgba(100,50,12," + Math.random() * 0.11 + ")";
            c.fillRect(x, y, w, step);
            c.strokeStyle = f < 3 ? "#85664e66" : "#ffffffae";
            c.lineWidth = f < 3 ? 2 : 5;
            c.strokeRect(x, y, w, step);
            if (f < 3)
              for (let j = 0; j < 20; j++) {
                c.fillStyle = "#7755330d";
                c.fillRect(
                  x + Math.random() * 180,
                  y + Math.random() * step,
                  Math.random() * 300,
                  2,
                );
              }
          }
      }
      const map = new T.CanvasTexture(canvas);
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.repeat.setScalar(1 / 288);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      textures.set(f, map);
    }
    const paths = r.poly.map((ring) =>
      ring.map(([x, y]) => new T.Vector2(x, -y)),
    );
    const shape = new T.Shape(paths[0]);
    shape.holes = paths.slice(1).map((a) => new T.Path(a));
    const mesh = new T.Mesh(
      new T.ShapeGeometry(shape).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ map: textures.get(f) }),
    );
    mesh.position.y = 0.6;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  p.walls.forEach((v, i) => {
    if (v.zone) return;
    origin(v.x, v.y, angle(v));
    const wall = (a: number, b: number, y = 0, h = p.height) => {
      box((a + b) / 2, y, 0, b - a, h, v.t, white);
      if (!y) box((a + b) / 2, 0, 0, b - a, 7, v.t + 2, "#ddd6c9");
      if (y + h === p.height && !walk)
        box((a + b) / 2, p.height, 0, b - a, 1, v.t, "#77796e");
    };
    let start = 0;
    for (const o of p.openings
      .filter((o) => o.wall === i)
      .sort((a, b) => a.at - b.at)) {
      const l = o.at - o.w / 2,
        u = l + o.w;
      wall(start, l);
      wall(l, u, o.s + o.h, p.height - o.s - o.h);
      if (o.s) wall(l, u, 0, o.s);
      const d = o.door ? v.t + 2 : 9;
      for (const x of [l + 2, u - 2]) box(x, o.s, 0, 4, o.h, d, "#eee8db");
      box(o.at, o.s + o.h - 4, 0, o.w, 4, d, "#eee8db");
      const fixed = !o.door && sashType(o) === "Fest";
      const index = p.openings.indexOf(o);
      const open = new T.Group(), shut = new T.Group();
      const windowParts: T.BufferGeometry[] = [];
      const glazed = hasBlind(o);
      if (glazed) {
        const exterior = i === 2 || i === 3 ? 1 : -1;
        const z = exterior * Math.max(8, v.t / 2 - 2);
        const blind = blindMesh(o, index, z, transform);
        const outward = (flipped(o) ? -1 : 1) === exterior;
        windows.push({ index, open, shut, outward, blind });
        scene.add(open, shut, blind.group);
        for (const x of [l + 1.6, u - 1.6]) box(x, o.s, z, 3.2, o.h, 3, "#545d60");
        box(o.at, o.s + o.h - 4, z, o.w, 4, 3.2, "#545d60");
        if (!o.door) {
          box(o.at, o.s, 0, o.w, 5, v.t + 5, white);
          if (doubleLeaf(o)) box(o.at, o.s, 0, 4, o.h, 8, white);
        } else {
          box(o.at, 0, 0, o.w, 1, v.t, wood);
        }
        const glass = pane(shut, o.at, o.s + o.h / 2, o.w, o.h);
        glass.userData.windowIndex = index;
        // Keep the passage selectable even when the door leaves are hidden.
        if (o.door) glass.material.opacity = 0;
      } else {
        box(o.at, 0, 0, o.w, 1, v.t, wood);
      }
      if (!fixed && o.style !== "Durchgang") {
        const wallFrame = transform;
        const outward = flipped(o) ? -1 : 1;
        const sliding = o.style === "Schiebetür";
        const count = doubleLeaf(o) ? 2 : 1;
        const width = (o.w - 8) / count, height = o.h - (o.door ? 6 : 9);
        const base = o.s + (o.door ? 2 : 5);
        batch = glazed ? windowParts : doorParts;
        for (let leaf = 0; leaf < count; leaf++) {
          const right = count === 2 ? leaf === 1 : !!o.hingeRight;
          const sign = right ? -1 : 1;
          const hinge = right ? u - 4 : l + 4;
          const radians = o.door ? Math.PI / 2 : Math.PI / 6;
          const z = outward * (o.door ? v.t / 2 + 2 : 6);
          transform = wallFrame.clone();
          if (sliding) {
            transform.multiply(new T.Matrix4().makeTranslation(o.at + sign * o.w, 0, z));
          } else {
            transform.multiply(new T.Matrix4().makeTranslation(hinge, 0, z))
              .multiply(new T.Matrix4().makeRotationY(-outward * sign * radians))
              .multiply(new T.Matrix4().makeTranslation(sign * width / 2, 0, 0));
          }
          if (glazed) {
            const rim = Math.min(5, width / 4, height / 4);
            for (const k of [-1, 1]) {
              box(k * (width - rim) / 2, base, 0, rim, height, 5, white);
              box(0, base + (k === 1 ? height - rim : 0), 0, width, rim, 5, white);
            }
            const glass = pane(open, 0, base + height / 2, width, height);
            glass.userData.windowIndex = index;
          } else {
            box(0, base, 0, width, height, 4, "#d0aa7e");
            for (const k of [-1, 1])
              box(sign * (width / 2 - 9), base + height / 2, k * 4, 12, 2, 4, "#514b41");
          }
        }
        transform = wallFrame;
        if (windowParts.length) addLeaves(open, windowParts);
        batch = parts;
      }
      start = u;
    }
    wall(start, len(v));
  });
  for (const f of p.items) {
    const { kind: k, w, d, h } = f;
    origin(f.x, f.y, (f.r * Math.PI) / 180);
    const legs = (top: number, inset = 0.41) => {
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          box(x * w * inset, 0.6, z * d * inset, 5, top, 5, dark);
    };
    switch (k) {
      case "Teppich":
        box(0, 1, 0, w, h, d, "#d5c9b5");
        break;
      case "Sofa":
      case "Sessel": {
        legs(h * 0.2);
        box(0, h * 0.15, 0, w, h * 0.3, d, sage, 6);
        box(0, h * 0.35, -d * 0.4, w, h * 0.65, d * 0.2, sage, 7);
        for (const x of [-1, 1])
          box(x * w * 0.45, h * 0.25, 0, w * 0.1, h * 0.5, d, sage, 6);
        const n = k === "Sofa" ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const a = (w * 0.8) / n,
            x = (i - (n - 1) / 2) * a;
          box(x, h * 0.4, d * 0.09, a, h * 0.18, d * 0.8, "#a4b29c", 5);
          box(x, h * 0.54, -d * 0.25, a, h * 0.46, d * 0.2, "#adbba6", 7);
        }
        box(-w * 0.27, h * 0.55, 0, w * 0.18, h * 0.39, 17, linen, 7);
        break;
      }
      case "Bett":
      case "Doppelbett":
        box(0, 1, 0, w, h * 0.52, d, wood, 3);
        box(0, 0, -d * 0.48, w, h * 1.35, d * 0.05, wood, 3);
        box(0, h * 0.5, 0, w, h * 0.32, d, white, 8);
        box(0, h * 0.75, d * 0.13, w, h * 0.22, d * 0.74, linen, 6);
        box(0, h * 0.96, d * 0.28, w, h * 0.06, d * 0.24, sage, 2);
        for (const a of k === "Bett" ? [0] : [-0.24, 0.24])
          box(
            w * a,
            h * 0.79,
            -d * 0.34,
            k === "Bett" ? w * 0.72 : w * 0.4,
            h * 0.24,
            d * 0.21,
            white,
            7,
          );
        break;
      case "Stuhl":
        legs(h * 0.5);
        box(0, h * 0.48, 0, w, h * 0.09, d, linen, 3);
        box(0, h * 0.49, -d * 0.45, w, h * 0.51, d * 0.1, wood, 2);
        break;
      case "Schreibtisch":
      case "Esstisch":
        legs(h - 4);
        box(0, h - 4, 0, w, 5, d, wood, 2);
        break;
      case "Couchtisch":
        legs(h - 2, 0.27);
        add(
          new T.CylinderGeometry(w / 2, w / 2, 5, 32).scale(1, 1, d / w),
          wood,
          0,
          h,
          0,
        );
        break;
      case "Pflanze":
        add(
          new T.CylinderGeometry(w * 0.28, w * 0.19, h * 0.37, 14),
          linen,
          0,
          h * 0.185,
          0,
        );
        for (let i = 0; i < 13; i++)
          add(
            new T.SphereGeometry(1, 8, 6)
              .scale(w * 0.12, h * 0.31, d * 0.1)
              .rotateZ(0.75)
              .translate(-w * 0.21, h * (0.54 + i * 0.017), 0)
              .rotateY(i * 2.4),
            ["#63824d", "#79945b", "#426945"][i % 3],
            0,
            0,
            0,
          );
        break;
      case "WC":
        ball(0, h * 0.55, 0, w / 2, h * 0.45, d / 2, white);
        box(0, h * 0.45, -d * 0.36, w, h, d * 0.25, white, 4);
        ball(0, h, d * 0.05, w * 0.33, 2, d * 0.31, "#ccd5d4");
        break;
      case "Dusche":
      case "Badewanne":
      case "Waschbecken":
      case "Spüle":
        box(0, 1, 0, w, h, d, white, 3);
        box(0, h, 0, w * 0.83, 2, d * 0.73, "#c7d6d5", 1);
        box(0, h, -d * 0.42, 4, 16, 5, "#929994");
        box(0, h + 14, -d * 0.32, 4, 3, d * 0.2, "#929994");
        break;
      case "Herd":
        if (f.hood !== false && h + 18 < p.height) {
          const base = Math.min(p.height - 14, h + 72);
          const depth = d * .8, back = -d/2;
          box(0, base + 6, back + depth*.25, w*.5, p.height-base-6, depth*.5, "#a9afaf", 1);
          box(0, base, back + depth/2, w, 7, depth, "#bfc5c4", 1);
          box(0, base + 1, back + depth, w-1, 4, .6, "#343b3c");
          for (let j = 0; j < 4; j++) box(w*.32 + j*2, base+2, back+depth+.4, 1, 1, .2, white);
          box(0, base-.3, back + depth*.46, w*.84, .5, depth*.65, "#555d60");
          for (let j = -5; j <= 5; j++)
            box(j*w*.07, base-.6, back+depth*.46, 1.5, .4, depth*.62, "#909999");
          box(0, base-.5, back + depth*.9, w*.76, 1, 2, "#fff5d5");
        }
        box(0, h - 1, 0, w, 3, d, "#313633");
        for (const x of [-1, 1])
          for (const y of [-1, 1])
            ball(
              x * w * 0.23,
              h + 2,
              y * d * 0.23,
              w * 0.15,
              1,
              d * 0.15,
              "#505350",
            );
        break;
      case "Speicher":
        add(new T.CylinderGeometry(w / 2, w / 2, h, 24).scale(1, 1, d / w), white, 0, h / 2, 0);
        break;
      case "Wäscheständer":
        legs(h);
        for (let i = 0; i <= 9; i++)
          box(0, h, d * (i / 9 - 0.5), w, 1, 1, white);
        for (const x of [-1, 1])
          box(x * w * 0.41, h, 0, 2, 2, d, white);
        break;
      default: {
        box(0, 1, 0, w, h - 2, d, k === "Waschmaschine" ? white : wood);
        const n = Math.max(1, Math.round(w / 60));
        for (let i = 0; i < n; i++)
          box(
            ((i + 0.5) * w) / n - w / 2,
            6,
            d / 2,
            w / n - 1,
            h - 8,
            2,
            k === "Schrank" ? linen : white,
          );
        if (k === "Waschmaschine" || k === "Trockner")
          ball(0, h * 0.46, d / 2, w * 0.33, w * 0.33, 4, "#596161");
        box(0, h - 3, 0, w + 1, 3, d + 1, k === "Küchenzeile" ? linen : wood);
      }
    }
  }
  origin();

  if (p.outdoor) {
    const u = p.outdoor, pos = unitPosition(u);
    origin(pos.x, pos.y, pos.rotation * Math.PI / 180);
    const w = u.width, h = u.height, d = u.depth;
    const steel = "#c8cfcd", charcoal = "#394248", base = -12;
    for (const sign of [-1, 1]) box(sign*w*.36, -22, 0, 9, 10, d, charcoal, 1);
    box(0, base, 0, w, h, d, steel, 2);
    box(0, base+h-3, 0, w+1, 3, d+1, "#e4e6e1", 1);
    box(w*.22, base+2, d/2, .8, h-6, 1, "#788380");
    box(w*.36, base+h*.77, d/2, w*.16, 5, 1, charcoal);
    const radius = Math.min(h*.41, w*.31), cx = -w*.14, cy = base+h*.49;
    add(new T.CylinderGeometry(radius, radius, 2, 40).rotateX(Math.PI/2), charcoal, cx, cy, d/2);
    for (let j = 1; j <= 7; j++)
      add(new T.TorusGeometry(radius*j/7, .43, 4, 36), "#7b8586", cx, cy, d/2+1.3);
    for (let j = 0; j < 4; j++) add(new T.BoxGeometry(radius*2, .85, .7).rotateZ(j*Math.PI/4),
      "#7b8586", cx, cy, d/2+1.7);
    add(new T.CylinderGeometry(radius*.2, radius*.2, 3, 20).rotateX(Math.PI/2), "#646e70", cx, cy, d/2+1);
    for (let j = 0; j < 10; j++) box(0, base+6+j*(h-12)/10, -d/2, w-8, 2, .8, charcoal);
    origin();
  }

  if (!roof) {
    // The cutaway hides the roof from the viewer, but the eaves still block sun.
    const cover = new T.Mesh(new T.BoxGeometry(W+110, 8, H+110),
      new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, side: T.DoubleSide }));
    cover.position.set(W/2, p.height + 5, H/2);
    cover.castShadow = true;
    cover.raycast = () => {};
    scene.add(cover);
  }
  if (roof) {
    // Equal pitches on all four sides. Dimensions are illustrative, in cm.
    const overhang = 55;
    const run = H / 2 + overhang;
    const rise = 205;
    const eave = p.height + 13;
    const width = W + 2 * overhang;
    const depth = H + 2 * overhang;
    box(W / 2, p.height + 1, H / 2, width - 8, 8, depth - 8, white);
    box(W / 2, eave - 4, H / 2, width, 4, depth, "#353c42");

    // Form overlapping tile courses around the shrinking roof perimeter.
    const corners = (t: number, lip: number) => {
      const inset = run * t - overhang;
      const y = eave + rise * t + lip;
      return [
        new T.Vector3(inset, y, inset),
        new T.Vector3(W - inset, y, inset),
        new T.Vector3(W - inset, y, H - inset),
        new T.Vector3(inset, y, H - inset),
      ];
    };
    const vertices: number[] = [];
    function strip(lo: T.Vector3[], hi: T.Vector3[]) {
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        for (const pt of [lo[i], hi[i], lo[j], lo[j], hi[i], hi[j]])
          vertices.push(pt.x, pt.y, pt.z);
      }
    }
    const rows = 16;
    for (let i = 0; i < rows; i++) {
      const base = corners(i / rows, 0);
      const edge = corners(i / rows, 2.5);
      strip(base, edge);
      strip(edge, corners((i + 1) / rows, 0));
    }
    const tiles = new T.BufferGeometry();
    tiles.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    tiles.computeVertexNormals();
    add(tiles, "#484f56", 0, 0, 0);

    const hips = corners(0, 2);
    const ridge = corners(1, 2);
    function cap(a: T.Vector3, b: T.Vector3) {
      const axis = b.clone().sub(a);
      const mid = a.clone().lerp(b, 0.5);
      const tile = new T.CylinderGeometry(6, 6, axis.length(), 10);
      tile.applyQuaternion(new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0), axis.normalize(),
      ));
      add(tile, "#3b4249", mid.x, mid.y, mid.z);
    }
    hips.forEach((point, i) => cap(point, ridge[i]));
    cap(ridge[0], ridge[1]);
  }
  if (site || walk) {
    const l = ((p.area ?? 800) * 100) / p.plot,
      d = p.plot * 100;
    origin(W / 2 - p.offset * 100, H / 2 - p.side * 100);
    box(0, -37, 0, 30000, 10, 30000, "#96ac77");
    box(0, -27, 0, l, 8, d, "#aec28b");
    box(l / 2 + 360, -26, 0, 610, 8, 28000, "#99988c");
    for (const s of [-1, 1]) {
      box(0, -21, (s * d) / 2, l, 40, 18, "#798c59");
      for (let j = 0; j < 12; j++) {
        const x = (j - 5.5) * 375,
          z = s * (d / 2 + 230 + Math.sin(j * 31) * 145),
          h = 420 + 150 * Math.sin(j * 45 + s);
        box(x, -30, z, 29, h, 29, "#79614a");
        for (let i = 0; i < 6; i++)
          ball(
            x + 100 * Math.cos(i * 5),
            h + i * 26,
            z + 100 * Math.sin(i * 5),
            160,
            180,
            158,
            ["#65814b", "#779451", "#97aa61"][i % 3],
            true,
          );
      }
      for (let j = 0; j < 3; j++) {
        box(
          j * 1530 - 1580,
          -28,
          s * (d / 2 + 1200),
          1050,
          390,
          780,
          "#e1d6be",
        );
        box(j * 1530 - 1580, 360, s * (d / 2 + 1200), 1110, 90, 850, "#756359");
      }
    }
  } else box(W / 2, -34, H / 2, 18000, 11, 18000, "#e2e7df");
  const mesh = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  function addLeaves(group: T.Group, geometries: T.BufferGeometry[]) {
    const leaves = new T.Mesh(mergeGeometries(geometries),
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));
    leaves.castShadow = leaves.receiveShadow = true;
    group.add(leaves);
  }
  if (doorParts.length) addLeaves(doors, doorParts);
  function setWindows(openings: Plan["openings"], opened: boolean) {
    for (const { index, open, shut, outward, blind } of windows) {
      const o = openings[index];
      const lowered = !!o.blindClosed;
      blind.group.visible = lowered;
      blind.solid.visible = o.blind !== "ZIP-Screen";
      blind.screen.visible = !blind.solid.visible;
      open.visible = o.door ? doors.visible && !lowered :
        opened && sashType(o) !== "Fest" && !(outward && lowered);
      shut.visible = !open.visible || o.door;
    }
  }
  return { scene, doors, setWindows };
}
