import * as T from "three";
import { modulesFor, mounting, mountSize } from "./mounting";
import type { Electrical, Plan } from "./model";

// One shared, generated face texture for each distinct module layout.
function faceTexture(point: Electrical) {
  const modules = modulesFor(point);
  const vertical = point.frame?.vertical;
  const canvas = document.createElement("canvas");
  canvas.width = 96 * (vertical ? 1 : modules.length);
  canvas.height = 96 * (vertical ? modules.length : 1);
  const c = canvas.getContext("2d")!;
  const dark = "#282a2d", edge = "#aaa9a1", white = "#faf9f2";
  c.fillStyle = white;
  c.fillRect(0, 0, canvas.width, canvas.height);
  function circle(x: number, y: number, r: number, color: string) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  modules.forEach((kind, j) => {
    c.save();
    c.translate(48 + (vertical ? 0 : j * 96), 48 + (vertical ? j * 96 : 0));
    rect(-39, -39, 78, 78, edge);
    rect(-37, -37, 74, 74, "#efeee8");
    if (kind === "Steckdose" || kind === "Starkstrom") {
      circle(0, 0, 32, "#777873");
      circle(0, 2, 29, "#d7d6cf");
      for (const sign of [-1, 1]) {
        circle(sign * 14, 0, 5, dark);
        rect(-4, sign * 24 - 5, 8, 10, "#878880");
      }
    } else if (kind === "Netzwerkdose" || kind === "USB-Steckdose") {
      for (const x of [-16, 16]) {
        const usb = kind === "USB-Steckdose";
        rect(x - 12, 0, 24, usb ? 10 : 18, dark);
        if (!usb) rect(x - 6, 16, 12, 6, dark);
        rect(x - 9, 3, 18, 3, usb ? "#6096b9" : "#c5a45e");
      }
      rect(-29, -26, 58, 12, white);
    } else if (kind === "TV-Dose") {
      for (const x of [-16, 16]) {
        circle(x, 0, 11, "#8b8b88");
        circle(x, 0, 7, dark);
        circle(x, 0, 3, white);
      }
    } else if (kind === "Dimmer" || kind.endsWith("leuchte") || kind === "WLAN-Access-Point") {
      circle(0, 0, 29, edge);
      circle(0, -2, 27, white);
      if (kind === "Dimmer") rect(-2, -24, 4, 10, dark);
    } else {
      rect(-34, -35, 68, 66, white);
      rect(-34, 31, 68, 4, "#cac9c1");
      if (kind === "Doppelschalter" || kind === "Markisenschalter" || kind === "Jalousieschalter")
        rect(-1, -35, 2, 69, edge);
      if (kind === "Markisenschalter" || kind === "Jalousieschalter") {
        c.fillStyle = dark;
        c.font = "bold 21px sans-serif";
        c.textAlign = "center";
        c.fillText("▲", -17, 7);
        c.fillText("▼", 17, 7);
      }
    }
    c.restore();
  });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function devices3d(scene: T.Scene, plan: Plan) {
  const textures = new Map<string, T.CanvasTexture>();
  const surfaces = (plan.electrical ?? []).map((pt, index) => {
    const key = JSON.stringify([pt.kind, pt.frame]);
    if (!textures.has(key)) textures.set(key, faceTexture(pt));
    const { width, height } = mountSize(pt, plan.height);
    const plate = new T.Mesh(new T.BoxGeometry(width, height, 1.4),
      new T.MeshStandardMaterial({ map: textures.get(key), roughness: 0.6 }));
    plate.userData.deviceIndex = index;
    plate.receiveShadow = true;
    scene.add(plate);
    return plate;
  });
  return (p: Plan) => {
    surfaces.forEach((plate, i) => {
      const pt = p.electrical![i];
      const { overhead, center } = mountSize(pt, p.height);
      const face = mounting(p, pt);
      plate.visible = overhead || !!face;
      if (face) {
        plate.rotation.y = -face.rotation;
        plate.position.set(face.x - Math.sin(face.rotation) * 0.86, center,
          face.y + Math.cos(face.rotation) * 0.86);
      } else if (overhead) {
        plate.rotation.x = Math.PI / 2;
        plate.position.set(pt.x, center - 0.75, pt.y);
      }
    });
  };
}
