import * as T from "three";
import type { Opening } from "./model";

// Repeating physical-size patterns keep the slat pitch and weave independent
// of the dimensions of each opening. Mipmaps soften the weave at a distance.
function surface(width: number, height: number, zip: boolean) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 32;
  const ctx = tile.getContext("2d")!;
  if (zip) {
    ctx.fillStyle = "#344049";
    ctx.fillRect(0, 0, 32, 32);
    ctx.clearRect(6, 6, 20, 20);
    ctx.fillStyle = "#626d70";
    ctx.fillRect(0, 0, 32, 3);
    ctx.fillRect(0, 0, 3, 32);
  } else {
    const slat = ctx.createLinearGradient(0, 0, 0, 32);
    slat.addColorStop(0, "#363f43");
    slat.addColorStop(0.10, "#9fa8aa");
    slat.addColorStop(0.22, "#818b8e");
    slat.addColorStop(0.91, "#697479");
    slat.addColorStop(1, "#444f54");
    ctx.fillStyle = slat;
    ctx.fillRect(0, 0, 32, 32);
  }
  const map = new T.CanvasTexture(tile);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(zip ? width / 0.45 : 1, zip ? height / 0.45 : Math.max(1, Math.round(height / 4.5)));
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshStandardMaterial({
    map, side: T.DoubleSide, roughness: 0.86, transparent: zip, depthWrite: !zip,
  }));
  mesh.receiveShadow = true;
  mesh.castShadow = !zip;
  return mesh;
}

export function blindMesh(o: Opening, index: number, z: number, transform: T.Matrix4) {
  const group = new T.Group();
  group.position.set(o.at, o.s + o.h / 2, z).applyMatrix4(transform);
  group.quaternion.setFromRotationMatrix(transform);
  const solid = surface(o.w, o.h, false), screen = surface(o.w, o.h, true);
  solid.userData.windowIndex = screen.userData.windowIndex = index;
  screen.userData.zip = true;
  group.add(solid, screen);
  return { group, solid, screen };
}
