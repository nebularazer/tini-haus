import {isLamp,illuminated} from "./connections";
import {deviceLayer} from "./Layers";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { modulesFor, mounting, mountSize } from "./mounting";
import type { Electrical, Plan } from "./model";

function rounded(w: number, h: number, r: number, x = 0, y = 0) {
  const shape = new T.Shape();
  const l = x - w / 2, b = y - h / 2, right = l + w, top = b + h;
  shape.moveTo(l + r, b);
  shape.lineTo(right - r, b);
  shape.quadraticCurveTo(right, b, right, b + r);
  shape.lineTo(right, top - r);
  shape.quadraticCurveTo(right, top, right - r, top);
  shape.lineTo(l + r, top);
  shape.quadraticCurveTo(l, top, l, top - r);
  shape.lineTo(l, b + r);
  shape.quadraticCurveTo(l, b, l + r, b);
  return shape;
}

function circle(r: number, x = 0, y = 0) {
  const shape = new T.Shape();
  shape.absarc(x, y, r, 0, Math.PI * 2, false);
  return shape;
}

// Local +Z points into the room. All depths are measured from the wall in cm.
function deviceGeometry(pt: Electrical, ceiling: number) {
  const { width, height, overhead } = mountSize(pt, ceiling);
  const parts: T.BufferGeometry[] = [];
  const white = "#faf9f5", metal = "#acafb0", port = "#282b2d";
  let x = 0, y = 0;
  function add(shape: T.Shape, back: number, front: number, color = white, bevel = 0, segments = 3) {
    const g = new T.ExtrudeGeometry(shape, {
      depth: front - back - 2 * bevel, bevelEnabled: bevel > 0,
      bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: segments,
    });
    g.translate(x, y, back + bevel);
    const tint = new T.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    g.deleteAttribute("uv");
    parts.push(g);
  }

  if(pt.kind==="Wallbox"){
    add(rounded(34,46,6),0,13,"#39464e",1);
    add(rounded(31,43,5),13,14,"#dbe1de");
    add(rounded(18,3,1),14,15,"#479771");
    add(circle(5,0,-10),14,16,"#263039");
  } else if (pt.kind === "Deckenleuchte") {
    add(circle(10), 0, 2, metal, .2, 24);
    add(circle(9.6), 2, 4, white, .4, 24);
  } else if (pt.kind === "WLAN-Access-Point") {
    if (pt.radio?.startsWith("FRITZ")) {
      add(rounded(25,17,2),0,4,white,.4);
      add(rounded(23,3,1),4,4.4,"#ae372c",.1);
    } else {
      add(circle(10),0,3.8,white,.4,24);
      add(circle(5),3.8,4.2,"#5ba6e3",.08,24);
      add(circle(4.5),4.2,4.5,white,.06,24);
    }
  } else if (overhead || pt.kind === "Wandleuchte") {
    add(rounded(width, height, 1), 0, 0.6, white, 0.1);
    add(circle(5), 0.6, 1.4, white, 0.2, 20);
  } else {
    const frame = rounded(width - 0.18, height - 0.18, 0.32);
    const modules = modulesFor(pt);
    modules.forEach((kind, i) => {
      const offset = (i - (modules.length - 1) / 2) * 7.1;
      x = pt.frame?.vertical ? 0 : offset;
      y = pt.frame?.vertical ? -offset : 0;
      frame.holes.push(rounded(5.82, 5.82, 0.18, x, y));
      // The recess, rim and two pin openings are lit by the scene itself.
      if (pt.kind === "Außensteckdose") {
        add(rounded(6.6, 6.6, .35), .08, 1.4, "#626d73", .1);
        add(rounded(6.5, .65, .2, 0, 3), 1.35, 1.9, metal, .06);
        add(rounded(3, .45, .15, 0, -2.7), 1.35, 1.9, port, .05);
      } else if (kind === "Steckdose" || kind === "Starkstrom") {
        const insert = rounded(5.4, 5.4, 0.12);
        insert.holes.push(circle(2.03));
        add(insert, 0.06, 0.79, white, 0.06, 16);
        const well = circle(2.04);
        for (const sign of [-1, 1]) {
          well.holes.push(circle(0.255, sign * 0.95));
          add(circle(0.29, sign * 0.95), 0.01, 0.06, port, 0, 10);
          add(rounded(0.46, 0.19, 0.04, 0, sign * 1.88), 0.1, 0.68, metal, 0.025);
        }
        add(well, 0.07, 0.18, white, 0.018, 12);
      } else if (kind === "Netzwerkdose" || kind === "USB-Steckdose") {
        const insert = rounded(5.4, 5.4, 0.12);
        const usb = kind === "USB-Steckdose";
        for (const dx of [-1.12, 1.12]) {
          const h = usb ? 0.53 : 1.08;
          insert.holes.push(rounded(1.38, h, 0.06, dx, -0.65));
          add(rounded(1.58, h + 0.18, 0.06, dx, -0.65), 0.1, 0.47, port);
          add(rounded(1.1, 0.12, 0.02, dx, -0.65 + h / 4), 0.47, 0.57,
            usb ? "#527997" : "#bfa273");
        }
        add(insert, 0.06, 0.78, white, 0.055);
        add(rounded(4.0, 0.8, 0.06, 0, 1.22), 0.78, 0.84, "#e4e6e5", 0.02);
      } else if (kind === "TV-Dose" || kind === "Dimmer") {
        add(rounded(5.4, 5.4, 0.12), 0.06, 0.72, white, 0.05);
        if (kind === "Dimmer") {
          add(circle(1.87), 0.72, 1.52, white, 0.07, 16);
          add(rounded(0.1, 0.48, 0.02, 0, 1.38), 1.52, 1.55, metal);
        } else for (const dx of [-1.1, 1.1]) {
          const jack = circle(0.55, dx);
          jack.holes.push(circle(0.36, dx));
          add(jack, 0.72, 1.1, metal, 0.02, 10);
          add(circle(0.36, dx), 0.72, 0.78, port, 0, 10);
          add(circle(0.09, dx), 0.78, 1.06, metal, 0, 6);
        }
      } else {
        const arrows = kind === "Markisenschalter" || kind === "Jalousieschalter";
        const split = arrows || kind === "Doppelschalter";
        for (const side of split ? [-1, 1] : [0]) {
          const dx = side * 1.39;
          add(rounded(split ? 2.58 : 5.4, 5.4, 0.1, dx), 0.06, 0.93, white, 0.065);
          if (arrows) {
            const arrow = new T.Shape();
            arrow.moveTo(dx, -side * 0.36);
            arrow.lineTo(dx - 0.42, side * 0.26);
            arrow.lineTo(dx + 0.42, side * 0.26);
            arrow.closePath();
            add(arrow, 0.93, 0.95, "#555859");
          }
        }
      }
    });
    x = y = 0;
    add(frame, 0, 0.68, white, 0.09);
  }
  return mergeGeometries(parts);
}

export function devices3d(scene: T.Scene, plan: Plan) {
  const fixtures={Elektroplan:new T.Group(),Leuchten:new T.Group()};
  scene.add(fixtures.Elektroplan,fixtures.Leuchten);
  const layouts = new Map<string, T.BufferGeometry>();
  const finish = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.43 });
  const surfaces = (plan.electrical ?? []).map((pt, index) => {
    const key = JSON.stringify([pt.kind, pt.frame, pt.radio]);
    if (!layouts.has(key)) layouts.set(key, deviceGeometry(pt, plan.height));
    const plate = new T.Mesh(layouts.get(key)!, isLamp(pt) ? finish.clone() : finish);
    plate.userData.deviceIndex = index;
    plate.receiveShadow = true;
    const group=fixtures[deviceLayer(pt)];
    group.add(plate);
    const cord = pt.kind === "Deckenleuchte" ? new T.Mesh(
      new T.CylinderGeometry(.25, .25, 1, 6), new T.MeshStandardMaterial({ color: "#565650" })) : undefined;
    if (cord) group.add(cord);
    return { plate, cord };
  });
  function move(p: Plan) {
    surfaces.forEach(({ plate, cord }, i) => {
      const pt = p.electrical![i];
      const { overhead, center } = mountSize(pt, p.height);
      if (isLamp(pt))
        plate.material.emissive.setHex(illuminated(pt) ? 0xffe6bd : 0);
      if (cord) {
        cord.visible = center < p.height;
        cord.scale.y = p.height - center;
        cord.position.set(pt.x, (center + p.height) / 2, pt.y);
      }
      const face = mounting(p, pt);
      plate.visible = overhead || !!face;
      if (face) {
        plate.rotation.y = -face.rotation;
        plate.position.set(face.x, center, face.y);
      } else if (overhead) {
        plate.rotation.x = Math.PI / 2;
        plate.position.set(pt.x, center, pt.y);
      }
    });
  }
  return {move,fixtures};
}
