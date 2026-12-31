import {illuminated,isLamp} from "./connections";
import {mounting} from "./mounting";
import {slab} from "./slab";
import * as T from "three";
import { exteriorCount, angle, along, hasBlind, type Electrical, type Plan } from "./model";
import { contains, type Room } from "./rooms";

// Relative daylight, not lux. Bake the room and aperture positions once per
// layout. Only update the small light map when a blind actually changes.
export function daylightMap(p: Plan, rooms: Room[], scene: T.Object3D, walk: boolean, toLocal=new T.Matrix4()) {

  const {W,H}=slab(p);
  const sources = p.openings.flatMap((o, index) => {
    if (o.wall >= exteriorCount(p) || !hasBlind(o,p)) return [];
    const pt = along(p.walls[o.wall], o.at);
    const v=p.walls[o.wall],a=angle(v),step=v.t/2+2;
    const inside = p.outline?{x:pt.x-step*Math.sin(a),y:pt.y+step*Math.cos(a)}:{ x: T.MathUtils.clamp(pt.x, 35, W - 35), y: T.MathUtils.clamp(pt.y, 35, H - 35) };
    return [{ ...pt, index, room: rooms.findIndex(r => contains(r.poly, inside)), area: o.w * o.h }];
  });
  const area = sources.reduce((sum, s) => sum + s.area, 0);
  const local = rooms.map((_, i) => sources.filter(s => s.room === i));
  const cellSize = 8; // cm per texel
  const center = (i: number) => (i + 0.5) * cellSize;
  const width = Math.ceil(W / cellSize), height = Math.ceil(H / cellSize);
  const count = width * height;
  const daylight = new Uint8Array(2 * width * height).fill(255);
  const map = new T.DataTexture(daylight, width, height, T.RGFormat);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;

  // Extend the interior to the wall faces so the ceiling, walls and furniture
  // share a continuous field. The roof and exterior stay in outdoor light.
  const cells = new Int16Array(count);
  for (let i = 0; i < count; i++) {
    const x = T.MathUtils.clamp(center(i % width), 33, W - 33);
    const y = T.MathUtils.clamp(center(Math.floor(i / width)), 33, H - 33);
    cells[i] = rooms.findIndex(r => contains(r.poly, { x, y }));
  }
  // A second, room-masked field keeps the cost independent of the number of
  // fixtures while walking. Recompute it only after editing the lighting.
  const glow = new Uint8Array(count);
  const lampMap = new T.DataTexture(glow, width, height, T.RedFormat);
  lampMap.minFilter = lampMap.magFilter = T.LinearFilter;
  function lamps(points: Electrical[]) {
    glow.fill(0);
    for (const lamp of points) {
      if (!isLamp(lamp) || !illuminated(lamp)) continue;
      const face=lamp.kind==="Wandleuchte"?mounting(p,lamp):undefined;
      const pt=face?{x:face.x-Math.sin(face.rotation)*12,y:face.y+Math.cos(face.rotation)*12,height:lamp.height??180}:lamp;
      const room = rooms.findIndex(r => contains(r.poly, pt));
      if (room < 0) continue;
      const reach = Math.max(100, pt.height ?? p.height);
      const radius = reach * 1.65;
      for (let j = Math.max(0, Math.floor((pt.y-radius)/cellSize)); j < Math.min(height, (pt.y+radius)/cellSize); j++)
        for (let i = Math.max(0, Math.floor((pt.x-radius)/cellSize)); i < Math.min(width, (pt.x+radius)/cellSize); i++) {
          const k = j * width + i;
          if (cells[k] !== room) continue;
          const d2 = ((center(i)-pt.x)**2 + (center(j)-pt.y)**2) / (radius*radius);
          glow[k] = Math.min(255, glow[k] + 175 * Math.max(0, 1-d2)**3);
        }
    }
    lampMap.needsUpdate = true;
  }
  lamps(p.electrical ?? []);
  scene.traverse(obj => {
    if (!(obj instanceof T.Mesh) || !(obj.material instanceof T.MeshStandardMaterial) ||
        obj.material.transparent) return;
    const doorPlane: T.Vector4 | undefined = obj.userData.doorPlane;
    if (walk) obj.material.defines = { ...obj.material.defines, WALKTHROUGH: 1 };
    if (doorPlane) obj.material.defines = { ...obj.material.defines, CLOSED_DOOR: 1 };
    obj.material.customProgramCacheKey=()=>[W,H,p.height,cellSize].join("/");
    obj.material.onBeforeCompile = shader => {
      shader.uniforms.buildingLocal={value:toLocal};
      if (doorPlane) shader.uniforms.doorPlane = { value: doorPlane };
      shader.uniforms.roomLight = { value: map };
      shader.uniforms.lampLight = { value: lampMap };
      shader.vertexShader = `uniform mat4 buildingLocal; varying vec3 housePosition;
        #ifdef CLOSED_DOOR
          uniform vec4 doorPlane;
        #endif
      ` + shader.vertexShader.replace(
        "#include <project_vertex>", `#include <project_vertex>
        housePosition = (buildingLocal * modelMatrix * vec4(transformed, 1.0)).xyz;
        #ifdef CLOSED_DOOR
          // A closed leaf and its hardware lie in the wall's unlit cells.
          // Sample one cell past the visible wall face, without blending
          // light through the door from the room on the opposite side.
          vec2 axis = doorPlane.xy;
          float sideSign = sign(dot((buildingLocal * vec4(cameraPosition,1.0)).xz, axis) - doorPlane.z);
          float offset = doorPlane.z + sideSign * (doorPlane.w + ${cellSize.toFixed(1)});
          housePosition.xz += axis * (offset - dot(housePosition.xz, axis));
        #endif`);
      shader.fragmentShader = "uniform mat4 buildingLocal; varying vec3 housePosition; uniform sampler2D roomLight, lampLight;\n" +
        shader.fragmentShader.replace("#include <opaque_fragment>", `
          vec2 floorUV = housePosition.xz / vec2(${(width*cellSize).toFixed(1)}, ${(height*cellSize).toFixed(1)});
          vec2 margin = min(housePosition.xz, vec2(${W.toFixed(4)}, ${H.toFixed(4)}) - housePosition.xz);
          if (housePosition.y >= 0.0 && housePosition.y < float(${p.height + 2.0}) && min(margin.x, margin.y) > 0.0) {
            // The recess and inside face of a shutter receive room light.
            // From the street its outside face remains exposed to the sky.
            vec2 inwardView = ((buildingLocal * vec4(cameraPosition,1.0)).xz - housePosition.xz) * sign(vec2(0.5) - floorUV);
            float facing = margin.x < margin.y ? inwardView.x : inwardView.y;
            float depth = min(margin.x, margin.y);
            float interior = facing > 0.0 ? smoothstep(0.0, 3.0, depth) : smoothstep(18.0, 30.0, depth);
            // Approximate sky fill from the room's windows, leaving the
            // shadow-mapped solar beam and electric lights intact.
            #ifdef WALKTHROUGH
              float access = texture2D(roomLight, floorUV).g;
              vec3 fill = mix(vec3(.33,.31,.29),vec3(1.45,1.49,1.58),access);
              outgoingLight += reflectedLight.indirectDiffuse * (fill-1.) * interior;
            #endif
            // Blinds dim incoming daylight, leaving light emitted by the fixture intact.
            float daylightFactor = mix(1.0, texture2D(roomLight, floorUV).r, interior);
            outgoingLight = mix(totalEmissiveRadiance, outgoingLight, daylightFactor);
            vec3 localNormal = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
            float bounce = 0.55 + 0.45 * localNormal.y;
            outgoingLight += diffuseColor.rgb * vec3(1.0, 0.79, 0.55) * bounce * interior * texture2D(lampLight, floorUV).r;
          }
          #include <opaque_fragment>`);
    };
  });

  let previous = "";

  function update(openings: Plan["openings"]) {
    if (!area) return;
    const transmission = sources.map(s => {
      const o = openings[s.index];
      return !o.blindClosed ? 1 : o.blind === "ZIP-Screen" ? 0.32 : 0.035;
    });
    const key = transmission.join(",");
    if (key === previous) return;
    previous = key;
    const house = sources.reduce((sum, s, j) => sum + s.area * transmission[j], 0) / area;
    const light = new Map(sources.map((s, j) => [s, transmission[j]]));
    for (let i = 0; i < count; i++) {
      const x = center(i % width), y = center(Math.floor(i / width));
      let total = 0, passed = 0;
      for (const s of local[cells[i]] ?? []) {
        const weight = s.area / (180 ** 2 + (x - s.x) ** 2 + (y - s.y) ** 2);
        total += weight;
        passed += weight * light.get(s)!;
      }
      // A little spill from adjacent spaces avoids completely black interiors.
      daylight[2*i] = Math.round(255 * (total ? 0.93 * passed / total + 0.07 * house : house));
      daylight[2*i+1] = Math.round(255 * (1 - Math.exp(-1.25 * total)));
    }
    map.needsUpdate = true;
  }
  return { update, lamps, dispose() { map.dispose(); lampMap.dispose(); } };
}
