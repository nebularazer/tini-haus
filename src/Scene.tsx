import {rooms as findRooms} from "./rooms";
import type {Annex} from "./annex";
import {Connections} from "./SwitchControls";
import {illuminated,isLamp} from "./connections";
import {slab} from "./slab";
import {LayerControl,deviceLayer,type LayerProps} from "./Layers";
import {annexPose,blocks,relative,rotatePoint,corners} from "./annex";
import { parcel, housePoint } from "./parcel";
import { bounds, deckFor, deckRect } from "./deck";
import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import SunCalc from "suncalc";
import {
  X,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  House,
  Grid3X3,
  DoorOpen,
  Lightbulb,
  PanelsTopLeft,
  Trees,
  Hand, Plus, Minus, Maximize,
} from "lucide-react";
import { contactShadows } from "./contactShadows";
import { AllBlinds, BlindControls } from "./Blinds";
import { devices3d } from "./devices3d";
import { MountHeight } from "./Electrical";
import { daylightMap } from "./daylight";
import { world } from "./world";
import { exteriorCount, hasBlind, along, angle, clamp, project, type Plan } from "./model";
import { contains, type Room } from "./rooms";
function solar(p: Plan) {
  const stamp = Date.parse(
    p.date + "T" + String(p.time).padStart(2, "0") + ":00:00Z",
  );
  const local = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "numeric",
    hourCycle: "h23",
  }).format(stamp);
  const offset = (parseInt(local) - p.time + 24) % 24;
  return SunCalc.getPosition(
    new Date(stamp - offset * 3600000),
    p.latitude ?? 50,
    p.longitude ?? 10,
  );
}
export type SceneView={
  orbit?:{aspect:number;site:boolean;roof:boolean;position:T.Vector3;target:T.Vector3};
  walk?:{position:T.Vector3;yaw:number;pitch:number};
  fov?:number;
};
export default function Scene({picker,
  memory,
  p,
  rs,
  walk,
  save,selectItem,show,setShow,doorsOpen,setDoorsOpen,
}: LayerProps & {
  memory:SceneView;
  doorsOpen:boolean;
  setDoorsOpen:(open:boolean)=>void;
  selectItem?:(i:number)=>void;
  save: (p: Plan) => void;
  picker:React.ReactNode; p: Plan;
  rs: Room[];
  walk: boolean;
}) {

  const {W,H}=slab(p);
  const choose=useRef(selectItem);choose.current=selectItem;
  const [pan,setPan]=useState(false);
  const orbitRef=useRef<OrbitControls|null>(null);
  const display=useRef(show);
  display.current=show;
  function zoomBy(factor:number){
    const orbit=orbitRef.current;
    if(!orbit)return;
    const pos=orbit.object.position;
    pos.sub(orbit.target).multiplyScalar(factor).add(orbit.target);
    orbit.update();
  }
  function panMode(enabled:boolean){
    const orbit=orbitRef.current;
    if(!orbit)return;
    orbit.mouseButtons.LEFT=enabled?T.MOUSE.PAN:T.MOUSE.ROTATE;
    orbit.touches.ONE=enabled?T.TOUCH.PAN:T.TOUCH.ROTATE;
  }
  const gpu=useRef<T.WebGLRenderer|null>(null);
  const ref = useRef<HTMLDivElement>(null),
    keys = useRef(new Set<string>()),
    moveDevices = useRef<(p: Plan) => void>(() => {}),
    light = useRef<(p: Plan) => void>(() => {}),
    solarChange = useRef((_: boolean) => {}),
    fovChange = useRef((_: number) => {}),
    visibility = useRef((_: boolean, __: string, ___: Plan["openings"]) => {}),
    reset = useRef(() => {}),
    jump = useRef((_?: Room | "deck" | number) => {});
  const [site, S] = useState(memory.orbit?.site??false),
    [roofEnabled, R] = useState(memory.orbit?.roof??false),
    [showWindows, setShowWindows] = useState("zu"),
    [fov, setFov] = useState(memory.fov??73),
    [error, E] = useState(false);
  const [deviceIndex, pickDevice] = useState<number>();
  const device = deviceIndex == null ? undefined : p.electrical?.[deviceIndex];
  const deviceKey = JSON.stringify(p.electrical?.map(pt => [pt.kind, pt.frame, pt.radio]));
  const [picked, pick] = useState<number>();
  const selected = picked == null ? undefined : p.openings[picked];
  // Blind adjustments update the existing scene without resetting the camera.
  const geometryKey = JSON.stringify(p.openings, (key, value) =>
    key === "blind" || key === "blindClosed" ? undefined : value);
  const lamps = p.electrical?.filter(pt => pt.kind === "Deckenleuchte") ?? [];
  const lit = lamps.some(pt => pt.on !== false);
  const roof = walk || roofEnabled;
  useEffect(() => {
    const el = ref.current!;
    let renderer: T.WebGLRenderer;
    try {
      renderer = gpu.current ??= new T.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      E(true);
      return;
    }
    const { scene, furniture, openDoors, setWindows, solar: panels } = world(p, rs, walk, site, roof);
    const deck = deckFor(p);
    const footprint = bounds(p,deck, p.outdoor);
    const {move,fixtures} = devices3d(scene, p);
    move(p);
    const daylightField = daylightMap(p, rs, scene, walk);
    const others:Annex[]=p.annexes??(p.peers??[]).map(building=>{
      const {W,H}=slab(building);
      return {building,kind:"Schuppen",width:W/100,depth:H/100,height:building.height/100,
        gate:0,right:true,storage:0,x:-building.side,y:building.offset,turn:((building.turn??0)+90)%360};
    });
    const structures=(walk||site?others:[]).map(b=>{
      const pose=annexPose(p,b),c=b.building!;
      const rooms=findRooms(c);
      const other=world(c,rooms,walk,false,roof,true);
      const devices=devices3d(other.scene,c);
      devices.move(c);
      const group=new T.Group(),local=new T.Group();
      local.add(...other.scene.children.slice());

      local.position.set(-b.width*50,0,-b.depth*50);
      group.add(local);
      group.position.set(pose.x,0,pose.y);
      group.rotation.y=-pose.turn*Math.PI/180;
      scene.add(group);
      local.updateWorldMatrix(true,false);
      const light=daylightMap(c,rooms,local,walk,local.matrixWorld.clone().invert());
      light.update(c.openings);
      // Picking belongs to the active editor. Keep the rendered siblings read-only.
      local.traverse(m=>{m.userData={}});
      return {b,pose,other,devices,light};
    });
    let currentMode = showWindows;
    let currentOpenings = p.openings;
    const exceptions = new Set<number>();
    let previousDoors = doorsOpen;
    visibility.current = (allOpen, windowOpen, openings) => {
      currentOpenings = openings;
      currentMode = windowOpen;
      if (previousDoors !== allOpen) exceptions.clear();
      previousDoors = allOpen;
      const layers=display.current;
      furniture.visible=layers.Möbel;
      fixtures.Leuchten.visible=layers.Leuchten;
      fixtures.Elektroplan.visible=layers.Elektroplan;
      setWindows(openings, windowOpen, allOpen, exceptions, layers.Türen);
      for(const {b,other,devices} of structures){
        other.furniture.visible=layers.Möbel;
        devices.fixtures.Leuchten.visible=layers.Leuchten;
        devices.fixtures.Elektroplan.visible=layers.Elektroplan;
        other.setWindows(b.building!.openings,windowOpen,allOpen,new Set(),layers.Türen);
      }
      daylightField.update(openings);
      contact?.invalidate();
      renderer.shadowMap.needsUpdate = true;
      render();
    };
    const camera = new T.PerspectiveCamera(walk ? fov : 39, 1, 2, 35000);
    renderer.setPixelRatio(Math.min(1.7, devicePixelRatio));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    const contact = contactShadows(renderer, scene, camera, walk);
    const canvas = renderer.domElement;
    el.append(canvas);
    canvas.style.touchAction = "none";
    const sun = new T.DirectionalLight(),
      sky = new T.HemisphereLight("#e4edff", "#e7d2b9");
    sun.target.position.set(footprint.left + footprint.width / 2, 100,
      footprint.top + footprint.height / 2);
    scene.add(sun, sky, sun.target);
    sun.castShadow = true;
    const resolution = Math.min(2048, renderer.capabilities.maxTextureSize);
    sun.shadow.mapSize.set(resolution, resolution);
    const size = site ? 2700 : Math.max(1150,
      Math.hypot(footprint.width / 2, footprint.height / 2, p.height + 130) + 100);
    const shadowTexel = 2 * size / resolution;
    Object.assign(sun.shadow.camera, {
      left: -size,
      right: size,
      top: size,
      bottom: -size,
      near: 1,
      far: 7600,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.95 * shadowTexel;
    sun.shadow.bias = -0.00010;
    sun.shadow.radius = site ? 1.35 : 1.85;
    const orbit = walk ? null : new OrbitControls(camera, canvas);
    orbitRef.current=orbit;
    panMode(pan);
    let yaw = 0,
      pitch = 0,
      dirty = true;
    function render() {
      dirty = true;
    }
    solarChange.current = enabled => {
      panels.visible = enabled;
      renderer.shadowMap.needsUpdate = true;
      contact?.invalidate();
      render();
    };
    fovChange.current = value => {
      camera.fov = value;
      contact?.invalidate();
      camera.updateProjectionMatrix();
      render();
    };
    moveDevices.current = plan => {
      move(plan);
      daylightField.lamps(plan.electrical ?? []);
      contact?.invalidate();
      render();
    };
    visibility.current(doorsOpen, showWindows, p.openings);
    if (orbit) {
      orbit.maxPolarAngle = Math.PI * 0.49;
      orbit.minDistance = 120;
      orbit.maxDistance = site ? 30000 : 9500;
      orbit.addEventListener("change", render);
    }
    light.current = (plan) => {
      const { azimuth, altitude } = solar(plan),
        a = azimuth + (plan.north * Math.PI) / 180;
      const k = Math.cos(altitude);
      sun.position
        .set(-Math.sin(a) * k, Math.sin(altitude), Math.cos(a) * k)
        .multiplyScalar(3600)
        .add(sun.target.position);
      const daylight = T.MathUtils.smoothstep(altitude, -0.12, 0.4);
      const direct = T.MathUtils.smoothstep(altitude, 0, 0.24);
      sun.color.set("#ffb87a").lerp(new T.Color("#fff3de"), daylight);
      sun.intensity = direct * (walk ? 3.25 : 2.75);
      sky.intensity = T.MathUtils.lerp(0.55, walk ? 1.95 : 1.35, daylight);
      if (walk || site)
        scene.background = new T.Color(altitude > 0 ? "#c5deea" : "#303950");
      renderer.shadowMap.needsUpdate = true;
      render();
    };
    light.current(p);
    // Keep the framing and the user's zoom relative to the pane as it resizes.
    const fitDistance=(aspect:number)=>Math.max(2100,3040/aspect);
    let sized=false;
    function resize() {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      contact?.resize(w, h);
      if(orbit&&sized){
        const scale=fitDistance(w/h)/fitDistance(camera.aspect);
        camera.position.sub(orbit.target).multiplyScalar(scale).add(orbit.target);
        orbit.update();
      }
      sized=true;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    }
    resize();
    const siteCorners=[...parcel(p),...structures.flatMap(({b})=>corners(b))];
    reset.current = () => {
      if (orbit) {
        const corners = siteCorners.map(pt=>housePoint(p,pt));
        const xs = corners.map(pt=>pt.x), zs = corners.map(pt=>pt.y);
        const cx=(Math.min(...xs)+Math.max(...xs))/2, cz=(Math.min(...zs)+Math.max(...zs))/2;
        const reach = Math.max(...corners.map(pt=>Math.hypot(pt.x-cx,pt.y-cz)));
        const d = fitDistance(camera.aspect) * (site ? Math.max(1.35,reach/(structures.length?722:880)) :
          Math.max(footprint.width / 1608, footprint.height / 832));
        orbit.target.set(site ? cx : footprint.left + footprint.width / 2, roof ? 185 : 70, site ? cz : footprint.top + footprint.height / 2);
        const direction = roof
          ? new T.Vector3(-0.4, site ? 0.62 : 0.36, 0.85)
          : new T.Vector3(-0.14, 0.86, 0.54);
        camera.position
          .copy(orbit.target)
          .add(direction.normalize().multiplyScalar(d * (roof && !site ? 1.16 : 1)));
        orbit.update();
      } else {
        // Find an open starting point in the living area for both templates.
        const living = rs.find((r) => r.name === "Wohnen & Essen");
        camera.position.set(living?.x ?? rs[0]?.x ?? W/2, 160, living?.y ?? rs[0]?.y ?? H/2);
        yaw = 1.09;
        pitch = -0.2;
      }
      render();
    };
    reset.current();
    const view=memory.orbit;
    if(orbit&&view&&view.site===site&&view.roof===roof){
      orbit.target.copy(view.target);
      camera.position.copy(view.position).sub(view.target)
        .multiplyScalar(fitDistance(camera.aspect)/fitDistance(view.aspect)).add(view.target);
      orbit.update();
    }else if(walk&&memory.walk){
      const previous=memory.walk;
      if(free(previous.position.x,previous.position.z)){
        camera.position.copy(previous.position);
        yaw=previous.yaw;pitch=previous.pitch;
      }
    }
    jump.current = (r) => {
      if(typeof r==="number"){
        const {b,pose}=structures[r];
        const angle=pose.turn+(b.kind==="Schuppen"?(b.right?-90:90):0);
        const start=rotatePoint({x:0,y:b.kind==="Schuppen"?b.width*50+120:b.depth*50+370},angle);
        camera.position.set(pose.x+start.x,150,pose.y+start.y);
        yaw=-angle*Math.PI/180;
        pitch=-.12;
      }else if (r === "deck") {
        const rect = deckRect(p,deck);
        camera.position.set(rect.x + rect.w / 2, 160, rect.y + rect.h / 2);
        yaw = p.outline?Math.PI-rect.rotation*Math.PI/180:[Math.PI, Math.PI / 2, 0, -Math.PI / 2][deck.side];
        pitch = -0.5;
      } else if (r) {
        camera.position.set(r.x, 160, r.y);
        yaw = Math.atan2(r.x - W/2, r.y - H/2);
        pitch = -0.18;
        // Look along a straight route through two facing interior doors.
        const doors = p.openings.filter(o => o.door && o.wall >= exteriorCount(p) && !o.style);
        for (const door of doors) {
          const wall = p.walls[door.wall];
          const center = along(wall, door.at);
          const nx = -Math.sin(angle(wall)), ny = Math.cos(angle(wall));
          const point = (d: number) => ({ x: center.x + nx * d, y: center.y + ny * d });
          const side = contains(r.poly, point(20)) ? 1 : -1;
          const start = point(side * 115);
          if (!contains(r.poly, point(side * 20)) || !contains(r.poly, start)) continue;
          const opposite = doors.some(other => {
            if (other.wall === door.wall) return false;
            const target = along(p.walls[other.wall], other.at);
            const dx = target.x - center.x, dy = target.y - center.y;
            const gap = -side * (dx * nx + dy * ny);
            return gap > 50 && gap < 300 && Math.abs(dx * ny - dy * nx) < 10;
          });
          if (opposite) {
            camera.position.set(start.x, 160, start.y);
            yaw = Math.atan2(side * nx, side * ny);
            break;
          }
        }
      } else {
        camera.position.set(W/2, 160, H+528);
        yaw = 0;
        pitch = 0.07;
      }
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    let pointer: PointerEvent | undefined;
    let tap: PointerEvent | undefined;
    canvas.onpointerdown = (e) => {
      tap = e.isPrimary ? e : undefined;
      if (walk) {
        pointer = e;
        canvas.setPointerCapture(e.pointerId);
      }
    };
    canvas.onpointermove = (e) => {
      if (tap && Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) > 5) tap = undefined;
      if (pointer && pointer.pointerId === e.pointerId) {
        yaw -= (e.clientX - pointer.clientX) * 0.005;
        pitch = clamp(
          pitch - (e.clientY - pointer.clientY) * 0.005,
          -1.45,
          1.45,
        );
        pointer = e;
        render();
      }
    };
    canvas.onpointerup = canvas.onpointercancel = (e) => {
      pointer = undefined;
      if (e.type === "pointerup" && tap && e.pointerId === tap.pointerId) {
        const bounds = canvas.getBoundingClientRect();
        const ray = new T.Raycaster();
        ray.setFromCamera(new T.Vector2(
          2 * (e.clientX - bounds.left) / bounds.width - 1,
          1 - 2 * (e.clientY - bounds.top) / bounds.height,
        ), camera);
        const targets: T.Mesh[] = [];
        scene.traverseVisible(obj => { if (obj instanceof T.Mesh) targets.push(obj); });
        const intersection=ray.intersectObjects(targets,false)[0];
        const hit=intersection?.object.userData;
        const item=hit?.itemAt?.(intersection.faceIndex);
        if(item!=null&&!walk)choose.current?.(item);
        if (walk && hit?.handle !== undefined) {
          const index = hit.handle;
          if (!(hasBlind(currentOpenings[index],p) && currentOpenings[index].blindClosed)) {
            if (exceptions.has(index)) exceptions.delete(index);
            else exceptions.add(index);
            visibility.current(previousDoors, currentMode, currentOpenings);
          }
        }
        pick(hit?.windowIndex);
        pickDevice(hit?.deviceIndex);
      }
      tap = undefined;
    };
    const press = (e: KeyboardEvent) => {
      if (walk && !document.querySelector("dialog[open]") && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement))
        keys.current.add(e.code);
    };
    const release = (e: KeyboardEvent) => keys.current.delete(e.code),
      clear = () => keys.current.clear();
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", clear);
    function free(x: number, y: number) {
      return (
        x > -3500 &&
        x < 5000 &&
        y > -3500 &&
        y < 4200 &&
        !structures.some(({b,pose})=>blocks(b,relative({x,y},pose),previousDoors||!display.current.Türen))&&
        !p.walls.some((v, i) => {
          if (v.zone) return false;
          if(v.open)return [v,v.end].some(q=>Math.hypot(q.x-x,q.y-y)<20);
          const q = project(v, { x, y });
          return (
            q.d < v.t / 2 + 13 &&
            !currentOpenings.some(
              (o, index) =>
                o.wall === i && o.door && (o.style === "Durchgang" || openDoors.has(index)) && !(hasBlind(o,p) && o.blindClosed) && Math.abs(q.at - o.at) < o.w / 2 - 13,
            )
          );
        })
      );
    }
    let frame = 0,
      last = 0;
    function tick(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (walk) {
        const key = (a: string, b: string) =>
          Number(keys.current.has(a) || keys.current.has(b));
        const x = key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"),
          z = key("KeyS", "ArrowDown") - key("KeyW", "ArrowUp");
        if (x || z) {
          const m = new T.Vector3(x, 0, z)
              .normalize()
              .applyAxisAngle(new T.Vector3(0, 1, 0), yaw)
              .multiplyScalar(dt * 185),
            v = camera.position;
          if (free(v.x + m.x, v.z)) v.x += m.x;
          if (free(v.x, v.z + m.z)) v.z += m.z;
          render();
        }
        camera.rotation.set(pitch, yaw, 0, "YXZ");
      }
      if (dirty) {
        renderer.render(scene, camera);
        contact?.draw();
        dirty = false;
      }
      frame = requestAnimationFrame(tick);
    }
    tick(0);
    return () => {
      cancelAnimationFrame(frame);
      clear();
      ro.disconnect();
      if(orbit)memory.orbit={aspect:camera.aspect,site,roof,position:camera.position.clone(),target:orbit.target.clone()};
      else memory.walk={position:camera.position.clone(),yaw,pitch};
      orbitRef.current=null;
      orbit?.dispose();
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", clear);
      scene.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.geometry.dispose();
          m.material.map?.dispose();
          m.material.dispose();
        }
      });
      for(const s of structures)s.light.dispose();
      daylightField.dispose();
      contact?.dispose();
      sun.shadow.dispose();
      renderer.renderLists.dispose();
      canvas.remove();
    };
  }, [
    walk,
    site,
    roof,
    p.walls,p.roof,p.peers,
    p.items,
    geometryKey,
    deviceKey,
    p.height,
    p.plot, p.turn, p.boundary, p.annexes,
    p.deck,p.awning,
    p.outdoor,
    p.area,
    p.offset,
    p.side,
    rs,
  ]);
  useEffect(()=>()=>{gpu.current?.dispose();gpu.current=null},[]);
  useEffect(() => solarChange.current(!!p.solar), [p.solar]);
  useEffect(() => { memory.fov=fov; if (walk) fovChange.current(fov); }, [walk, fov]);
  useEffect(() => moveDevices.current(p), [p.electrical]);
  useEffect(() => light.current(p), [p]);
  useEffect(() => {
    visibility.current(doorsOpen, showWindows, p.openings);
    if(device&&!show[deviceLayer(device)])pickDevice(undefined);
  }, [doorsOpen, showWindows, p.openings,show.Möbel,show.Türen,show.Leuchten,show.Elektroplan]);
  return (
    <div className={"scene"+(pan&&!walk?" panning":"")} ref={ref}>
      {error ? (
        <p>
          WebGL 2 ist nicht verfügbar. Bitte Hardwarebeschleunigung aktivieren.
        </p>
      ) : (
        <>
          <div className="sceneTools float">
            <LayerControl show={show} setShow={setShow} scene/>
          </div>
          <div className="openingTools float">
            <button title={doorsOpen?"Türen schließen":"Türen öffnen"} aria-label={doorsOpen?"Türen schließen":"Türen öffnen"} disabled={!show.Türen} aria-pressed={doorsOpen} className={doorsOpen ? "active" : ""}
              onClick={() => setDoorsOpen(!doorsOpen)}><DoorOpen/><span>{doorsOpen?"Türen schließen":"Türen öffnen"}</span></button>
            <label className="windowMode"><PanelsTopLeft/>
              <select aria-label="Fensterstellung" value={showWindows} onChange={e => setShowWindows(e.target.value)}>
                <option value="zu">Fenster zu</option>
                <option value="gekippt">Gekippt</option>
                <option value="offen">Offen · 90°</option>
              </select>
            </label>
            <AllBlinds p={p} save={save}/>
            {lamps.length > 0 && <button aria-label="Licht" title="Licht" className={lit ? "active" : ""} aria-pressed={lit}
              onClick={() => save({ ...p, electrical: p.electrical?.map(pt =>
                pt.kind === "Deckenleuchte" ? { ...pt, on: !lit } : pt) })}><Lightbulb/><span>Licht</span></button>}
          </div>
          {device && <div className="windowPanel float">
            <div className="row"><strong>{device.kind}</strong>
              <button title="Schließen" onClick={() => pickDevice(undefined)}><X/></button>
            </div>
            <Connections p={p} i={deviceIndex!} save={save}/>
            {isLamp(device) && <button className="list" onClick={() =>
              save({ ...p, electrical: p.electrical?.map((pt, i) => i === deviceIndex ?
                { ...pt, on: !illuminated(pt) } : pt) })}>
              <Lightbulb/>{illuminated(device) ? "Ausschalten" : "Einschalten"}
            </button>}
            <MountHeight point={device} ceiling={p.height} set={height =>
              save({ ...p, electrical: p.electrical?.map((pt, i) => i === deviceIndex ? { ...pt, height } : pt) })}/>
          </div>}
          {selected && hasBlind(selected,p) && <div className="windowPanel float">
            <div className="row"><strong>{selected.door ? "Terrassentür" : "Fenster"} · {selected.w} × {selected.h} cm</strong>
              <button title="Schließen" onClick={() => pick(undefined)}><X/></button>
            </div>
            <BlindControls opening={selected} change={fields => save({ ...p,
              openings: p.openings.map((o, i) => i === picked ? { ...o, ...fields } : o),
            })}/>
          </div>}
          <div className="walktools float">{picker}
            {walk ? (
              <>
                <select
                  aria-label="Standort"
                  value=""
                  onChange={(e) => jump.current(e.target.value.startsWith("annex-") ? Number(e.target.value.slice(6)) : e.target.value === "outside" ? undefined : e.target.value === "deck" ? "deck" : rs[+e.target.value])}
                >
                  <option value="" disabled>
                    Standort …
                  </option>
                  {deckFor(p).enabled && <option value="deck">Terrasse</option>}
                  <option value="outside">Vor dem Haus</option>
                  {p.annexes?.map((b,i)=><option key={"annex-"+i} value={"annex-"+i}>{b.building?.name??b.kind} {i+1}</option>)}
                  {rs.map((r, j) => (
                    <option key={j} value={j}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <select aria-label="Sichtfeld" value={fov} onChange={e => setFov(+e.target.value)}>
                  {[50, 60, 73, 85, 100].map(n => <option key={n} value={n}>Sichtfeld {n}°</option>)}
                </select>
                {[ArrowLeft, ArrowUp, ArrowDown, ArrowRight].map((Icon, i) => {
                  const code = ["KeyA", "KeyW", "KeyS", "KeyD"][i];
                  return (
                    <button
                      key={i} aria-label={["Nach links","Vorwärts","Rückwärts","Nach rechts"][i]}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        keys.current.add(code);
                      }}
                      onLostPointerCapture={() => keys.current.delete(code)}
                    >
                      <Icon />
                    </button>
                  );
                })}
              </>
            ) : (
              <>
                <button title="Ansicht verschieben" aria-pressed={pan} className={pan?"active":""}
                  onClick={()=>{panMode(!pan);setPan(!pan)}}><Hand/></button>
                <button title="Verkleinern" onClick={()=>zoomBy(1.25)}><Minus/></button>
                <button title="Vergrößern" onClick={()=>zoomBy(.8)}><Plus/></button>
                <button
                  className={site ? "active" : ""}
                  title="Grundstück" aria-label="Grundstück" aria-pressed={site}
                  onClick={() => S(!site)}
                >
                  <Trees /><span>Grundstück</span>
                </button>
                <button
                  className={roof ? "active" : ""}
                  title="Dach" aria-label="Dach" aria-pressed={roof}
                  onClick={() => R(!roof)}
                >
                  <House /><span>Dach</span>
                </button>
                {roof && !p.outline && (!p.roof||p.roof==="Walmdach") && <button className={p.solar ? "active" : ""} title="Solarmodule" aria-label="Solarmodule" aria-pressed={!!p.solar}
                  onClick={() => save({...p, solar: !p.solar})}>
                  <Grid3X3/><span>Solarmodule</span>
                </button>}
              </>
            )}
            <button
              title="Ansicht zurücksetzen"
              onClick={() => reset.current()}
            >
              <Maximize />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
