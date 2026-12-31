import {annexPose,driveway,frontage,relative,walkway} from "./annex";
import {vehicles,isGate} from "./model";
import {rectangle} from "./outline";
import clip,{type Pair} from "polygon-clipping";
import {slab} from "./slab";
import { basin } from "./basin";
import { parcel, housePoint } from "./parcel";
import { blindMesh } from "./blindMesh";
import { deckFurniture, deckFor, deckRect, unitPosition } from "./deck";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { exteriorCount, doorColors, doorFinish, isEntrance, elevation, hasBlind, len, angle, colors, doubleLeaf, flipped, sashType, type Plan } from "./model";
import type { Room } from "./rooms";
export function world(
  p: Plan,
  rooms: Room[],
  walk: boolean,
  site: boolean,
  roof: boolean,nested=false,
) {

  const {W,H}=slab(p);
  roof=roof&&p.roof!=="Ohne Dach";
  const scene = new T.Scene();
  scene.background = new T.Color(walk || site ? "#c5deea" : "#e9ede6");
  scene.fog = new T.FogExp2(scene.background, walk ? 0.0002 : 0.000032);
  const parts: T.BufferGeometry[] = [];
  const leaves = new Map<number, {
    open: T.Group; shut: T.Group; tilt: T.Group; outward: boolean;
    blind?: ReturnType<typeof blindMesh>;
  }>();
  let batch = parts;

  let lift=0, finish:string|undefined, itemIndex=-1;
  const surfaces=new Map<string,T.BufferGeometry[]>();
  let surface:string|undefined;
  let transform = new T.Matrix4();
  function origin(x = 0, z = 0, a = 0) {
    transform.makeRotationY(-a).setPosition(x, lift, z);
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
    const c = new T.Color(color);
    // Keep hardware and screens dark, retain the original shading of the upholstery.
    if (finish && c.getHSL({h:0,s:0,l:0}).l > .095)
      c.lerp(new T.Color(finish),.78);
    const n = g.attributes.position.count,
      arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    g.setAttribute("color", new T.BufferAttribute(arr, 3));
    if (itemIndex>=0) g.userData.item=itemIndex;
    if(surface && c.getHSL({h:0,s:0,l:0}).l>.04){
      if(!surfaces.has(surface))surfaces.set(surface,[]);
      if(!g.attributes.uv){
        const uv=new Float32Array(2*n);
        for(let i=0;i<n;i++){uv[i*2]=g.attributes.position.getX(i)/80;uv[i*2+1]=g.attributes.position.getZ(i)/80}
        g.setAttribute("uv",new T.BufferAttribute(uv,2));
      }
      surfaces.get(surface)!.push(g);
    }else{
      g.deleteAttribute("uv");
      batch.push(g);
    }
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
  function prism(points:{x:number;y:number}[],depth:number) {
    const path=new T.Shape(points.map(q=>new T.Vector2(q.x,-q.y)));
    return new T.ExtrudeGeometry(path,{depth,bevelEnabled:false}).rotateX(-Math.PI/2);
  }
  if(p.outline)add(prism(p.outline,22),"#bbb3a5",0,-22,0);
  else box(W / 2, -22, H / 2, W, 22, H, "#bbb3a5");
  const deck = deckFor(p);
  if (deck.enabled) {
    const { x, y, w, h,rotation } = deckRect(p,deck);
    origin(x + w / 2, y + h / 2, p.outline?rotation*Math.PI/180:deck.side % 2 ? Math.PI / 2 : 0);
    if(p.awning){
      const stripes=Math.ceil(deck.width/24);
      const side=p.outline||deck.side<2?1:-1;
      const depth=Math.min(350,deck.depth);
      const z=side*(deck.depth-depth)/2;
      for(let j=0;j<stripes;j++)
        box(((j+.5)/stripes-.5)*deck.width,p.height-5,z,deck.width/stripes,3,depth,j%2?"#f2e7cd":"#8caa93");
      box(0,p.height-9,z-side*depth/2,deck.width,10,5,"#556c60");
      box(0,p.height-5,side*deck.depth/2,deck.width,12,10,"#595f60");
    }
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
  function pane(parent: T.Object3D, x: number, y: number, w: number, h: number, frosted = false) {
    const glass = new T.Mesh(
      frosted ? new T.PlaneGeometry(w,h) : new T.BoxGeometry(w, h, 1),
      new T.MeshStandardMaterial({
        side: frosted ? T.DoubleSide : T.FrontSide, transparent: true, opacity: frosted ? .97 : .22, color: frosted ? "#dae8e9" : "#9ecfe6", depthWrite: false,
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
    if (!r.floorColor&&!textures.has(f)) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1024;
      const c = canvas.getContext("2d")!;
      c.fillStyle = colors[f];
      c.fillRect(0, 0, 1024, 1024);
      if (f < 5||f===9||f===10) {
        const step = f < 3 ? 64 : f===10?128:256;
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
      new T.MeshStandardMaterial(r.floorColor?{color:r.floorColor}:{map:textures.get(f)}),
    );
    mesh.position.y = 0.6;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  p.walls.forEach((v, i) => {
    if (v.zone) return;
    origin(v.x, v.y, angle(v));
    if(v.open){
      for(const x of [v.t/2,len(v)-v.t/2])box(x,0,0,v.t,p.height,v.t,"#525957");
      return;
    }
    const wall = (a: number, b: number, y = 0, h = p.height) => {
      if(p.outline&&i<p.outline.length){
        if(b<=a||h<=0)return;
        // Project each outer corner onto the wall axis. The inner corner is its mirror.
        const first=p.outline[i],last=p.outline[(i+1)%p.outline.length];
        const c=Math.cos(angle(v)),s=Math.sin(angle(v)),t=v.t/2;
        const l=a===0?(first.x-v.x)*c+(first.y-v.y)*s:0;
        const r=b===len(v)?(last.x-v.end.x)*c+(last.y-v.end.y)*s:0;
        const ring=[{x:a+l,y:-t},{x:b+r,y:-t},{x:b-r,y:t},{x:a-l,y:t}];
        add(prism(ring,h),white,0,y,0);
        if(y+h===p.height&&!walk)add(prism(ring,1),"#77796e",0,p.height,0);
        return;
      }
      box((a + b) / 2, y, 0, b - a, h, v.t, white);
      if (!y) box((a + b) / 2, 0, 0, b - a, 7, v.t + 2, "#ddd6c9");
      if (y + h === p.height && !walk)
        box((a + b) / 2, p.height, 0, b - a, 1, v.t, "#77796e");
    };
    const cap = i >= exteriorCount(p) ? v.t / 2 : 0;
    let start = -cap;
    for (const o of p.openings
      .filter((o) => o.wall === i)
      .sort((a, b) => a.at - b.at)) {
      const l = o.at - o.w / 2,
        u = l + o.w;
      wall(start, l);
      wall(l, u, o.s + o.h, p.height - o.s - o.h);
      if (o.s) wall(l, u, 0, o.s);
      const finish = doorColors[doorFinish(o,p)];
      const trim = o.door && o.style !== "Durchgang" ? finish : "#eee8db";
      const d = o.door ? v.t + 2 : 9;
      for (const x of [l + 2, u - 2]) box(x, o.s, 0, 4, o.h, d, trim);
      box(o.at, o.s + o.h - 4, 0, o.w, 4, d, trim);
      const fixed = !o.door && sashType(o) === "Fest";
      const index = p.openings.indexOf(o);
      const open = new T.Group(), shut = new T.Group(), tilt = new T.Group();
      const glazed = hasBlind(o,p);
      const exterior = !p.outline && (i === 2 || i === 3) ? 1 : -1;
      const z = exterior * Math.max(8, v.t / 2 - 2);
      const blind = glazed ? blindMesh(o, index, z, transform) : undefined;
      const outward = flipped(o,p) ? -1 : 1;
      leaves.set(index, { open, shut, tilt, outward: outward === exterior, blind });
      scene.add(open, shut, tilt);
      if(isGate(o)&&o.style!=="Flügeltor"){
        batch=[];
        const n=o.style==="Rolltor"?Math.ceil(o.h/9):o.style==="Sektionaltor"?5:1;
        const segment=(o.h-4)/n;
        for(let j=0;j<n;j++)box(o.at,j*segment,0,o.w-8,segment-.7,5,finish,1);
        box(o.at,95,exterior*3,20,4,4,"#202529");
        const gate=addLeaves(shut,batch);
        gate.userData.handle=index;
        batch=[];
        if(o.style==="Rolltor")box(o.at,o.h-11,-exterior*12,o.w,17,22,finish,4);
        else for(let j=0;j<n;j++)box(o.at,o.h-7,-exterior*((j+.5)*segment-(n===1?o.h*.26:0)),o.w-8,5,segment-.7,finish,1);
        addLeaves(open,batch).userData.handle=index;
        batch=parts;
        start=u;
        continue;
      }
      if (blind) {
        scene.add(blind.group);
        for (const x of [l + 1.6, u - 1.6]) box(x, o.s, z, 3.2, o.h, 3, o.door ? finish : "#545d60");
        box(o.at, o.s + o.h - 4, z, o.w, 4, 3.2, o.door ? finish : "#545d60");
        if (!o.door) {
          box(o.at, o.s, 0, o.w, 5, v.t + 5, white);
          if (doubleLeaf(o)) box(o.at, o.s, 0, 4, o.h, 8, white);
        } else {
          box(o.at, 0, 0, o.w, 1, v.t, wood);
        }
        const glass = pane(shut, o.at, o.s + o.h / 2, o.w, o.h, o.frosted);
        glass.userData.windowIndex = index;
        // Keep the passage selectable even when the door leaves are hidden.
        if (o.door) {
          glass.material.opacity = 0;
          if (walk) glass.visible = false;
        }
      } else {
        box(o.at, 0, 0, o.w, 1, v.t, wood);
      }
      if (!fixed && o.style !== "Durchgang") {
        const wallFrame = transform;

        const sliding = o.style === "Schiebetür";
        const count = doubleLeaf(o) ? 2 : 1;
        const width = (o.w - 8) / count, height = o.h - (o.door ? 6 : 9);
        const base = o.s + (o.door ? 2 : 5);
        const poses = o.door ? [open, shut] : [open, tilt];
        for (const pose of poses) {
          batch = [];
          for (let leaf = 0; leaf < count; leaf++) {
            const right = count === 2 ? leaf === 1 : !!o.hingeRight;
            const sign = right ? -1 : 1;
            const hinge = right ? u - 4 : l + 4;
            const radians = Math.PI / 2;
            const z = outward * (o.door ? v.t / 2 + 2 : 6);
            transform = wallFrame.clone();
            if (pose !== open) {
              transform.multiply(new T.Matrix4().makeTranslation(hinge + sign * width / 2, base, 0))
                .multiply(new T.Matrix4().makeRotationX(pose === tilt ? outward * Math.atan(14 / height) : 0))
                .multiply(new T.Matrix4().makeTranslation(0, -base, 0));
            } else if (sliding) {
              transform.multiply(new T.Matrix4().makeTranslation(o.at + sign * o.w, 0, z));
            } else {
              transform.multiply(new T.Matrix4().makeTranslation(hinge, 0, z))
                .multiply(new T.Matrix4().makeRotationY(-outward * sign * radians))
                .multiply(new T.Matrix4().makeTranslation(sign * width / 2, 0, 0));
            }
            if (glazed) {
              const rim = Math.min(5, width / 4, height / 4);
              for (const k of [-1, 1]) {
                box(k * (width - rim) / 2, base, 0, rim, height, 5, o.door ? finish : white);
                box(0, base + (k === 1 ? height - rim : 0), 0, width, rim, 5, o.door ? finish : white);
              }
              const glass = pane(pose, 0, base + height / 2, width, height, o.frosted);
              glass.userData.windowIndex = index;
            } else if (isEntrance(o,p)) {
              const outside = !p.outline && (i === 2 || i === 3) ? 1 : -1;
              const handle = sign * width * 0.37;
              const inset = -sign * width * 0.24;
              const metal = "#c2c7ca";
              box(0, base, 0, width, height, 7, finish, 0.6);
              // Satin inset, stainless pull outside and lever inside.
              box(inset, base + height * .14, 0, width * .23, height * .76, 7.4, metal);
              box(inset, base + height * .15, 0, width * .19, height * .74, 7.6, "#94b1bd");
              box(0, base, 0, width, Math.min(9, height * .08), 7.4, metal);
              for (const y of [.34, .68])
                box(handle, base + height * y, outside * 6, 3, 3, 6, metal);
              box(handle, base + height * .29, outside * 9, 3, height * .45, 3, metal, 1);
              box(handle, base + height * .5, -outside * 6, 3, 3, 6, metal);
              box(handle - sign * 5, base + height * .5, -outside * 9, 13, 2, 3, metal, .6);
            } else {
              box(0, base, 0, width, height, 4, finish);
              for (const k of [-1, 1])
                box(sign * (width / 2 - 9), base + height / 2, k * 4, 12, 2, 4, "#514b41");
            }
            if (o.door) {
              const x = sign * (isEntrance(o,p) ? width * .37 : glazed ? width / 2 - 3 : width / 2 - 9);
              if (glazed) for (const side of [-1, 1])
                box(x, base + height / 2 - 7, side * 4, 2, 15, 4, "#596264", .7);
              if (walk) {
                // A larger invisible target makes handles usable on touch screens.
                const target = new T.Mesh(new T.BoxGeometry(24, isEntrance(o,p) ? height * .54 : 26, 24),
                  new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
                target.position.set(x, base + height / 2, 0).applyMatrix4(transform);
                target.quaternion.setFromRotationMatrix(transform);
                target.userData.handle = index;
                pose.add(target);
              }
            }
          }
          const mesh = addLeaves(pose, batch);
          if (o.door && pose === shut) {
            // In plan coordinates the wall plane is dot(normal, point) = offset.
            const nx = -Math.sin(angle(v)), nz = Math.cos(angle(v));
            mesh.userData.doorPlane = new T.Vector4(nx, nz, nx*v.x + nz*v.y, v.t/2);
          }
        }
        transform = wallFrame;
        batch = parts;
      }
      start = u;
    }
    wall(start, len(v) + cap);
  });
  const furniture=new T.Group();
  scene.add(furniture);
  const furnishings:T.BufferGeometry[]=[];
  batch=furnishings;
  const counters = p.items.filter(f => f.kind === "Küchenzeile");
  const sinks = p.items.filter(f => f.kind === "Spüle");
  for (const f of [...p.items,...deckFurniture(p,deck)]) {
    itemIndex=p.items.indexOf(f);surface=f.surface;
    lift=elevation(p.items,f);
    finish=f.finish;
    const { kind: k, w, d } = f;
    const axis = f.r*Math.PI/180;
    const offset = (x: number,y: number) => (x-f.x)*Math.cos(axis)+(y-f.y)*Math.sin(axis);
    const aligned = (c: typeof f) => (c.r-f.r)%180 === 0 &&
      Math.abs((c.y-f.y)*Math.cos(axis)-(c.x-f.x)*Math.sin(axis)) < 3 &&
      Math.abs(offset(c.x,c.y)) <= (w+c.w)/2+1;
    const counter = ["Spüle","Geschirrspüler","Herd"].includes(k) ? counters.find(aligned) : undefined;
    const h = counter?.h ?? f.h;
    origin(f.x, f.y, (f.r * Math.PI) / 180);
    const legs = (top: number, inset = 0.41) => {
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          box(x * w * inset, 0.6, z * d * inset, 5, top, 5, dark);
    };
    if(vehicles[k]){
      const tall=["SUV","Van","Kombi"].includes(k),paint=finish??"#7894a4";
      finish=undefined;
      const wheel=Math.min(w*.18,h*.22);
      box(0,h*.12,0,w,h*.48,d,paint,Math.min(w,d)*.15);
      box(0,h*.48,d*.055,w*.9,h*.49,d*(tall?.72:.62),"#354853",wheel*.8);
      box(0,h*.91,d*.075,w*.79,h*.09,d*(tall?.58:.46),paint,wheel*.24);
      for(const a of [-1,1]){
        for(const z of [-1,1]){
          add(new T.CylinderGeometry(wheel,wheel,w*.12,24).rotateZ(Math.PI/2),"#22272a",a*w*.45,wheel,z*d*.316);
          add(new T.CylinderGeometry(wheel*.61,wheel*.61,w*.13,16).rotateZ(Math.PI/2),"#c9cecd",a*w*.45,wheel,z*d*.316);
          box(a*w*.29,h*.36,z*d*.49,w*.21,h*.1,d*.028,z===1?"#b64032":"#fff7dd",3);
        }
        box(a*(w/2+4),h*.58,-d*.18,16,10,14,paint,4);
        box(a*w*.445,h*.52,d*.04,w*.015,h*.36,8,paint);
      }
      continue;
    }
    switch (k) {
      case "Platzhalter":box(0,0,0,w,h,d,"#c6cfc6");break;
      case "Liege":
        legs(26);
        box(0,24,0,w,5,d,wood,2);
        box(0,29,0,w-4,9,d-4,linen,3);
        box(0,38,-d*.34,w-8,8,45,white,3);
        break;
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
        add(basin(w,d*.8,h*.56,true),white,0,h,d*.09);
        box(0, 1, 0, w*.52, h*.37, d*.48, white, 4);
        box(0, h*.45, -d*.4, w*.94, h*1.35, d*.19, white, 3);
        box(0, h*1.8, -d*.4, 10, .8, 5, "#a2aaac", .35);
        ball(0,h*.45,d*.09,w*.22,.8,d*.17,"#bbd5d9");
        break;
      case "Dusche": {
        const rail = "#556266", top = Math.min(209, p.height-3), back = -d/2+5;
        box(0, 1, 0, w, h, d, white, 2);
        box(0, h+1, 0, w*.92, .4, d*.92, "#e2e8e5");
        box(0, h+1.5, back+7, w*.58, .5, 5, rail);
        for (const side of [-1,1]) {
          const x = side*(w/2-1);
          transform.multiply(new T.Matrix4().makeTranslation(x,0,0))
            .multiply(new T.Matrix4().makeRotationY(Math.PI/2));
          pane(furniture, 0, (top+h)/2, d, top-h);
          origin(f.x, f.y, (f.r * Math.PI) / 180);
          for (const z of [-1,1]) box(x, h, z*(d/2-1), 2, top-h, 2, rail);
          box(x, top, 0, 2, 2, d, rail);
        }
        box(0, 100, back, 29, 4, 6, rail, 1);
        box(0, 102, back, 2.5, top-107, 2.5, rail);
        box(0, top-7, back+d*.17, 3, 3, d*.36, rail);
        box(0, top-10, back+d*.34, 23, 3, 20, rail, 1);
        box(0, top-10.5, back+d*.34, 21, .6, 18, "#c2cdcc");
        break;
      }
      case "Badewanne":
      case "Spüle":
      case "Waschbecken": {
        const bath = k === "Badewanne", kitchen = k === "Spüle", chrome = "#838e91";
        const drop = Math.min(h*.75, bath ? 44 : kitchen ? 19 : 14);
        const base = bath || kitchen ? 1 : 18;
        const finish = bath ? white : kitchen ? linen : "#c5a583";
        if (kitchen && counter) box(0,h-3,d/2,w,3,1,linen);
        if (!kitchen || !counter) {
          box(0,base,0,w-2,h-drop-base-1,d-2,finish,1);
          for (const side of [-1,1]) {
            box(side*(w/2-1.6),h-drop-1,0,1.4,drop-2,d-2,finish);
            box(0,h-drop-1,side*(d/2-1.6),w-2,drop-2,1.4,finish);
          }
        }
        const count = k === "Waschbecken" && w >= 110 ? 2 : 1;
        for (let j=0; j<count; j++) {
          const x = (j-(count-1)/2)*w/count;
          add(basin(w/count,d,drop),kitchen ? "#b9c3c4" : white,x,h,0);
          ball(x,h-drop,-d*.06,2,.4,2,chrome);
          box(x,h,-d*.4,4,16,4,chrome,1);
          box(x,h+13,-d*.29,4,3,d*.25,chrome,1);
          if (k === "Waschbecken") {
            box(x, h+29, -d*.47, w/count*.9, 75, 2, "#a6bbc0", 1);
            box(x, h+104, -d*.47, w/count*.9, 2, 4, white);
            for (const y of [.48,.87]) box(x, h*y, d/2, w/count*.42, 1.6, 3, chrome);
          }
        }
        break;
      }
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
        box(0, h, 0, w, .5, d, "#313633");
        for (const x of [-1, 1])
          for (const y of [-1, 1])
            ball(
              x * w * 0.23,
              h + .5,
              y * d * 0.23,
              w * 0.15,
              1,
              d * 0.15,
              "#505350",
            );
        break;
      case "Flachbildfernseher": {
        const base = 0;
        box(0, base, 0, w*.37, 1.6, d*.77, "#394349", .6);
        box(0, base+1, 0, w*.085, h*.14, 5, "#30363b");
        box(0, base+h*.1, 0, w, h*.9, 4, "#191c22", 1);
        box(0, base+h*.1+1.3, 2, w-2.6, h*.9-3, .4, "#25313c");
        box(w*.44, base+h*.1+.5, 2, 1, .4, .4, "#ed8462");
        break;
      }
      case "Waschmaschine":
      case "Trockner":
      case "Kühlschrank":
      case "Gefrierschrank":
      case "Backofen":
      case "Geschirrspüler": {
        const front = d/2;
        const dishwasher = k === "Geschirrspüler";
        if (dishwasher) box(0,h-3,0,w,3,d+1,linen);
        box(0, 1, 0, w, h-(dishwasher ? 4 : 1), d, "#e7ebe9", 1.4);
        box(0, 3, front, w-2, h-(dishwasher ? 6 : 5), 1, white, .4);
        if (k === "Kühlschrank" || k === "Gefrierschrank") {
          box(-w*.38, h*.45, front+2, 2, 39, 3, "#747d81", .7);
          box(0, h*.32, front+1, w-1, 1, .2, "#7b8182");
          break;
        }
        box(0, h-13, front+1, w-2, 10, .7, "#b8c2c1");
        box(w*.2, h-11, front+2, w*.32, 6, 1, "#394449");
        if (k === "Waschmaschine" || k === "Trockner") {
          for (const [j, tint] of ["#b2bcbd","#27353c","#52636b"].entries())
            add(new T.CylinderGeometry(w*(.34-.045*j),w*(.34-.045*j),1,32).rotateX(Math.PI/2),
              tint,0,h*.45,front+1+j);
        } else {
          if (k === "Backofen") box(0,h*.15,front+1,w-5,h*.62,1,"#303a41",1);
          box(0,h-18,front+2,w*.78,2,3,"#677171",.6);
        }
        break;
      }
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
        const kitchen = k === "Küchenzeile";
        const cuts = kitchen ? sinks.filter(aligned).map(sink => ({
          left: offset(sink.x,sink.y)-sink.w*.47, right: offset(sink.x,sink.y)+sink.w*.47,
        })).sort((a,b)=>a.left-b.left) : [];
        box(0, 1, 0, w, h - (kitchen ? 23 : 2), d, wood);
        if (kitchen) {
          let start = -w/2;
          for (const cut of [...cuts,{left:w/2,right:w/2}]) {
            const end = Math.min(w/2,cut.left);
            if (end > start) box((start+end)/2,h-22,0,end-start,22,d+1,linen);
            start = Math.max(start,cut.right);
          }
        }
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

        if (!kitchen) box(0, h - 3, 0, w + 1, 3, d + 1, wood);
      }
    }
  }
  batch=parts;
  lift=0; finish=undefined; surface=undefined;itemIndex=-1;
  origin();

  if (p.outdoor) {
    const u = p.outdoor, pos = unitPosition(p,u);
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

  const solar = new T.Group();
  solar.visible = !!p.solar;
  scene.add(solar);
  if (!roof&&p.roof!=="Ohne Dach") {
    // The cutaway hides the roof from the viewer, but the eaves still block sun.
    const cover = new T.Mesh(p.outline?prism(p.outline,8):new T.BoxGeometry(W+110, 8, H+110),
      new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, side: T.DoubleSide }));
    if(p.outline)cover.position.y=p.height+1;
    else cover.position.set(W/2, p.height + 5, H/2);
    cover.castShadow = true;
    cover.raycast = () => {};
    scene.add(cover);
  }
  if(roof&&(p.outline||(p.roof&&p.roof!=="Walmdach"))){
    const ring=p.outline??rectangle(W,H);
    const cross=W<=H;
    const rise=(x:number,z:number)=>p.roof==="Pultdach"?(1-z/H)*Math.min(125,H*.16):
      p.roof==="Satteldach"?Math.min(cross?x:z,cross?W-x:H-z)*.42:0;
    const halves=[0,1].flatMap(i=>{
      if(p.roof!=="Satteldach")return i?[]:[ring];
      const bounds=rectangle(cross?W/2:W,cross?H:H/2).map((q):Pair=>[q.x+(cross?i*W/2:0),q.y+(cross?0:i*H/2)]);
      return clip.intersection([ring.map((q):Pair=>[q.x,q.y])],[bounds]).map(poly=>poly[0].map(([x,y])=>({x,y})));
    });
    for(const half of halves)for(const panel of [false,true]){
      const geo=prism(half,12),pos=geo.attributes.position;
      for(let j=0;j<pos.count;j++)if(panel||pos.getY(j)>5)pos.setY(j,pos.getY(j)+rise(pos.getX(j),pos.getZ(j)));
      geo.computeVertexNormals();
      add(geo,panel?"#39444b":white,0,p.height+(panel?12:0),0);
    }
  }else if (roof) {
    // Equal pitches on all four sides. Dimensions are illustrative, in cm.
    const overhang = 55;
    const run = Math.min(W,H)/2+overhang;
    const rise = run*205/471;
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
    if(W!==H)cap(ridge[0],ridge[W>H?1:3]);

    // Clad flue just below the ridge, with flashing, cap and terminal.
    const slate = "#323b43", zinc = "#a8afb1";
    const flue = Math.min(H/2+65,W/2), peak = eave+rise;
    box(flue, peak-32, H/2, 45, 99, 50, slate);
    for (let y=3; y<66; y+=12) box(flue,peak+y,H/2,46,1,51,"#47515b");
    box(flue, peak+67, H/2, 52, 5, 57, zinc);
    add(new T.CylinderGeometry(11,11,19,16),zinc,flue,peak+81,H/2);
    add(new T.CylinderGeometry(7,18,6,16),slate,flue,peak+93,H/2);

    // Two staggered rows on each long slope, clear of the hips and flue.
    const pitch = Math.atan2(rise,run);
    batch = [];
    for (const sign of [-1,1]) {
      transform.makeRotationY(W>=H?0:Math.PI/2).multiply(new T.Matrix4().makeRotationX(sign*pitch)).setPosition(W/2,peak,H/2);
      for (const [distance,limit] of [[145,6],[325,9]]) {
        if(distance+92>Math.hypot(run,rise))continue;
        const count=Math.min(limit,Math.floor((Math.abs(W-H)+2*(distance-95)*Math.cos(pitch))/114));
        for (let j=0; j<count; j++) {
          const x = (j-(count-1)/2)*114, z = sign*distance;
          box(x,8,z,111,4,176,"#68727b");
          box(x,12,z,108,.5,173,"#142c45");
          for (let col=-2; col<=2; col++)
            box(x+col*18,12.5,z,.5,.15,173,"#415873");
          for (let row=-4; row<=4; row++)
            box(x,12.5,z+row*17.3,108,.15,.45,"#415873");
        }
      }
    }
    if(batch.length)addLeaves(solar,batch);
    batch = parts;

    // Open zinc channel with a folded back, rounded trough and rolled lip.
    function channel(a: T.Vector3, b: T.Vector3, side: number) {
      const along = b.clone().sub(a);
      const length = along.length();
      if (length < .1) return;
      const out = along.normalize().cross(new T.Vector3(0,1,0)).normalize().multiplyScalar(side);
      const profile = [[-7,4],[-7,-1],[-6,-4],[-4,-6],[0,-7],[4,-6],[6,-4],[7,-1],[7,2],[8,3],[9,2],[9,1]];
      const vertices: number[] = [];
      const point = (v: T.Vector3, [x,y]: number[]) => v.clone().addScaledVector(out,x).add(new T.Vector3(0,y,0));
      for (let i=1;i<profile.length;i++) {
        const lo = profile[i-1], hi = profile[i];
        const u=point(a,lo), v=point(b,lo), w=point(a,hi), t=point(b,hi);
        for (const q of [u,v,w,w,v,t]) vertices.push(q.x,q.y,q.z);
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
      g.computeVertexNormals();
      add(g,zinc,0,0,0);
      if (length>90) for (let x=40;x<length;x+=85) {
        const bracket = a.clone().lerp(b,x/length).addScaledVector(out,6.8);
        box(bracket.x,bracket.y-5,bracket.z,3,7,3,"#798589");
      }
    }
    function pipe(a: T.Vector3, b: T.Vector3, radius: number) {
      const v = b.clone().sub(a);
      if (v.length() < .1) return;
      const g = new T.CylinderGeometry(radius,radius,v.length()+1,12);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
      add(g,zinc,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
    }
    for (const [i,wall] of p.walls.slice(0,4).entries()) {
      origin(wall.x,wall.y,angle(wall));
      const sign = i < 2 ? -1 : 1;
      const edge = sign*(overhang+wall.t/2+3);
      const gutter = (x:number) => new T.Vector3(x,eave-4,edge);
      const end = len(wall)+overhang+3;
      function drain(inlet: T.Vector3) {
        const bend = inlet.clone();
        bend.y -= 17;
        const top = new T.Vector3(inlet.x,bend.y-25,sign*(wall.t/2+7));
        add(new T.CylinderGeometry(8,4.6,9,12),zinc,inlet.x,inlet.y-8,inlet.z);
        pipe(inlet,bend,4.5);
        pipe(bend,top,4.5);
        pipe(top,new T.Vector3(top.x,-21,top.z),4.5);
        for (const joint of [bend,top]) ball(joint.x,joint.y,joint.z,4.7,4.7,4.7,zinc);
        for (const y of [22, top.y-15]) box(top.x,y,sign*(wall.t/2+5),10,3,13,"#80888a");
      }
      let start = -overhang-3;
      for (const o of p.openings.filter(o=>o.wall===i && isEntrance(o,p)).sort((a,b)=>a.at-b.at)) {
        const half = Math.max(108,o.w/2+46);
        const left = Math.max(start,o.at-half), right = Math.min(end,o.at+half);
        if (right <= left) continue;
        const span = right-left, mid = (right+left)/2;
        const extension = Math.min(60, Math.max(12,(eave-o.h-14)*run/rise));
        const fall = extension*rise/run;
        // Continue the hip slope above the door with a white boxed soffit.
        const panel = (y:number, thickness:number, color:string) => {
          const g = new T.BoxGeometry(span, thickness, Math.hypot(extension,fall)+4);
          g.rotateX(sign*Math.atan2(fall,extension));
          add(g,color,mid,eave-fall/2+y,edge+sign*extension/2);
        };
        panel(-6,11,white);
        panel(1,3,slate);
        const outer = (x:number) => new T.Vector3(x,eave-fall-4,edge+sign*extension);
        channel(gutter(start),gutter(left),sign);
        channel(gutter(left),outer(left),sign);
        channel(outer(left),outer(right),sign);
        channel(outer(right),gutter(right),sign);
        const outlet = [right-14,left+14,o.at+o.w/2+17,o.at-o.w/2-17].find(x =>
          x > 10 && x < len(wall)-10 && x>left && x<right &&
          !p.openings.some(other=>other.wall===i && Math.abs(other.at-x)<other.w/2+9));
        if (outlet !== undefined) drain(outer(outlet));
        start = right;
      }
      channel(gutter(start),gutter(end),sign);
      if (i===0 || i===2) for (const x of [18,W-18]) drain(gutter(x));
    }
    origin();
  }
  if (!nested&&(site || walk)) {
    const outline = parcel(p);
    const local = outline.map(q=>housePoint(p,q));
    const lawn = new T.Shape(local.map(q=>new T.Vector2(q.x,-q.y)));
    box(W/2,-38,H/2,120000,11,120000,"#99b17d");
    add(new T.ShapeGeometry(lawn).rotateX(-Math.PI/2),"#b2c88c",0,-19,0);
    const street=frontage(outline);
    const road=housePoint(p,street);
    origin(road.x,road.y,(street.turn-90-(p.turn??0))*Math.PI/180);
    box(0,-28,340,100000,10,650,"#989993");
    for(let i=-16;i<=16;i++) box(i*560,-18,340,240,1,10,"#eee9df");
    const structures=(p.annexes??[]).map(b=>({b,pose:annexPose(p,b)}));
    for(const {b} of structures){
      const apron=driveway(p,b).map(q=>housePoint(p,q));
      if(apron.length){
        origin();
        const shape=new T.Shape(apron.map(q=>new T.Vector2(q.x,-q.y)));
        add(new T.ShapeGeometry(shape).rotateX(-Math.PI/2),"#c9c6bb",0,-15.5,0);
      }
    }
    origin();
    // Walkway from the garden past the main entrance to the frontage.
    const path=walkway(p);
    if(path){
      const {start,end}=path,edge=H+75;
      box((start+end)/2,-20,edge,end-start,3,150,"#d4d0c4");
      for(let x=start;x<Math.min(end,start+6000);x+=60) box(x,-17,edge,1,.4,150,"#a5a599");
    }
    // Sparse deciduous crowns and low clusters, with a clear street entrance.
    let seed=873;
    const random=()=>((seed=seed*16807%2147483647)/2147483647);
    function tree(x:number,z:number) {
      const h=285+random()*260, r=105+random()*73;
      const palette = random()<.5 ? ["#63814c","#759359","#90a963"] : ["#547454","#678862","#82a271"];
      add(new T.CylinderGeometry(8,16,h*.75,8),"#755841",x,h*.375-22,z);
      for(let k=0;k<5;k++) {
        const a=k*2.4, dx=Math.cos(a)*r*.53, dz=Math.sin(a)*r*.53;
        const branch = new T.Vector3(dx,h*.31,dz);
        const limb = new T.CylinderGeometry(3,8,branch.length(),6);
        limb.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),branch.clone().normalize()));
        add(limb,"#735a43",x+dx/2,h*.49-22,z+dz/2);
        const s=r*(.48+random()*.28);
        ball(x+dx,h*.72+random()*55,z+dz,s,s*1.25,s,palette[k%2],true);
      }
      ball(x,h*.89,z,r*.72,r*.85,r*.7,palette[2],true);
    }
    const sign = local.reduce((sum,a,i)=>sum+a.x*local[(i+1)%local.length].y-a.y*local[(i+1)%local.length].x,0)>0?1:-1;
    const trees: {x:number;y:number}[] = [];
    let plants = 0;
    local.forEach((a,i)=>{
      const b=local[(i+1)%local.length], dx=b.x-a.x,dz=b.y-a.y,l=Math.hypot(dx,dz);
      if((outline[i]===street.a||outline[i]===street.b)&&
        (outline[(i+1)%local.length]===street.a||outline[(i+1)%local.length]===street.b))return;
      origin((a.x+b.x)/2,(a.y+b.y)/2,Math.atan2(dz,dx));
      box(0,-20,0,l,5,8,"#708657");
      origin();
      const count=Math.min(36,Math.floor(l/115));
      for(let k=0;k<count;k++) {
        if (plants++ >= 150) break;
        const t=(k+.25+random()*.5)/count;
        const x=a.x+dx*t-sign*dz/l*40, z=a.y+dz*t+sign*dx/l*40;
        if(x>-500 && x<W+200 && z>-140 && z<H+190) continue;
        if(structures.some(({b,pose})=>{
          const q=relative({x,y:z},pose);
          return Math.abs(q.x)<b.width*50+170&&Math.abs(q.y)<b.depth*50+220;
        }))continue;
        if(k%7===2 && trees.every(q=>Math.hypot(x-q.x,z-q.y)>530)) {
          tree(x,z); trees.push({x,y:z});
        } else if(random()>.23) {
          const s=38+random()*48;
          ball(x,s*.43-12,z,s,s*.75,s*.85,random()<.5?"#819a51":"#64894a",true);
          ball(x+s*.56,s*.26-14,z+12,s*.73,s*.58,s*.62,"#8ba858",true);
          if(k%5===1) for(let j=0;j<7;j++) {
            const a = j*2.4, r = s*.34;
            add(new T.IcosahedronGeometry(10+random()*6),i%2?"#fff1c8":"#dfafba",
              x+r*Math.sin(a),s*1.12-11+random()*9,z+r*Math.cos(a));
          }
        }
      }
    });
  } else if(!nested)box(W / 2, -34, H / 2, 18000, 11, 18000, "#e2e7df");
  // Track face ranges so picking works without one draw call per piece.
  function addBatch(parts:T.BufferGeometry[],params:T.MeshStandardMaterialParameters,parent:T.Object3D){
    const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,...params}));
    let start=0;
    const ranges=parts.flatMap(g=>{
      const first=start;
      start+=g.attributes.position.count/3;
      return g.userData.item==null?[]:[{first,end:start,index:g.userData.item}];
    });
    mesh.userData.itemAt=(face:number)=>ranges.find(r=>face>=r.first&&face<r.end)?.index;
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
  }
  addBatch(parts,{},scene);
  if(furnishings.length)addBatch(furnishings,{},furniture);
  for(const [surface,list] of surfaces){
    const metal=surface==="Metall";
    const params:T.MeshStandardMaterialParameters={roughness:metal?.36:surface==="Lack"?.23:.87,metalness:metal?.55:0};
    if(surface==="Holz"||surface==="Stoff"){
      const size=256, pixels=new Uint8Array(size*size*4);
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        const wave=2*Math.PI/size;
        const tone=surface==="Holz"?221+19*Math.sin(y*wave*24+Math.sin(x*wave*2)+Math.sin(y*wave*5))+10*Math.cos(y*wave*61)
          :224+14*Math.cos(x*wave*52)+14*Math.sin(y*wave*52);
        pixels.set([tone,tone,tone,255],4*(x+y*size));
      }
      const map=new T.DataTexture(pixels,size,size);
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
      map.needsUpdate=true;params.map=map;
    }
    addBatch(list,params,furniture);
  }
  function addLeaves(group: T.Object3D, geometries: T.BufferGeometry[]) {
    const leaves = new T.Mesh(mergeGeometries(geometries),
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));
    leaves.castShadow = leaves.receiveShadow = true;
    group.add(leaves);
    return leaves;
  }

  const openDoors = new Set<number>();
  function setWindows(openings: Plan["openings"], mode: string, allOpen: boolean, exceptions: Set<number>, showDoors:boolean) {
    openDoors.clear();

    for (const [index, { open, shut, tilt, outward, blind }] of leaves) {
      const o = openings[index];
      const lowered = !!blind && !!o.blindClosed;
      if (blind) {
        blind.group.visible = lowered;
        blind.solid.visible = o.blind !== "ZIP-Screen";
        blind.screen.visible = !blind.solid.visible;
      }
      const movable = sashType(o) !== "Fest" && !(outward && lowered);
      if(o.door&&!showDoors){
        open.visible=shut.visible=tilt.visible=false;
        openDoors.add(index);
        continue;
      }
      open.visible = o.door ? (allOpen !== exceptions.has(index)) && !lowered : movable && mode === "offen";
      tilt.visible = !o.door && movable && mode === "gekippt";
      shut.visible = !open.visible && !tilt.visible;
      if (open.visible && o.door) openDoors.add(index);
    }
  }
  return { scene, furniture, openDoors, setWindows, solar };
}
