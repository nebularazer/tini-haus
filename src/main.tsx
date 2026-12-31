import {focusPlan,migrate,writeBack} from "./buildings";
import {vehicles,roofs,gates,isGate} from "./model";
import {PdfExport} from "./PdfExport";
import {Elevation} from "./Elevation";
import {cleanLinks,reorderChannels,isLamp,illuminated} from "./connections";
import {Connections} from "./SwitchControls";
import {editWall,followGeometry,resizeWall} from "./geometryEdit";
import {copyable,paste,nudge,type Clip} from "./shortcuts";
import type {SceneView} from "./Scene";
import {NumberField} from "./Editing";
import {StartProject} from "./StartProject";
import {signedArea} from "./outline";
import {resizeSlab,slab,validSlab} from "./slab";
import {Gallery,ShareFile} from "./ProjectPanel";
import {createProject,edited,loadLibrary,persist,revise,uniqueName,type Project,type Library} from "./projects";
import type {Home} from "./sweetHome";
import { WifiPlanner } from "./WifiPlanner";
import {batch,ItemOptions,MarkEditor,Multiple} from "./Editing";
import {Blueprint} from "./Blueprint";
import { Wifi, BoxSelect, ImagePlus } from "lucide-react";
import { PlotEditor } from "./PlotEditor";
import { maxLength, readLink, shareLink } from "./share";
import { defaultUnit, type OutdoorUnit, deckFor, facades,longest, span, type Deck } from "./deck";
import React, { useEffect, useMemo, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  Fan, Lightbulb,
  CloudCheck,
  Share2,
  Undo2,
  Redo2,
  Download,
  ChevronDown,
  Box,
  Footprints,
  MousePointer2,
  Hand,
  BrickWall,
  DoorOpen,
  PanelsTopLeft,
  Sofa,
  Ruler,
  LayoutDashboard,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  X,
  Copy,
  FileUp,
  FileJson,
  FileText,
  PanelRight,
  RotateCw,
  BedDouble,
  BedSingle,
  CookingPot,
  Bath,
  Toilet,
  WashingMachine,
  Shirt,
  MapPin,
  MoveRight,
  House,
  SquareDashed,
  Plug,
  Check,
  Sun,
  TriangleAlert,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "./style.css";
import { exteriorCount, original,
  powerConnection, currentLabel,
  electricalKinds,
  defaultFrame,
  garden,
  doorColors, doorFinish, doorFinishes, hasBlind, flipped, doubleLeaf, sashType, angle, type Opening, type Wall,
  colors,
  floors,
  catalog, appliances, tvStand,
  fmt,
  len,
  fits,
  type Plan,
} from "./model";
import { BlindSettings, BlindControls } from "./Blinds";
import {initialLayers} from "./Layers";
import {SidebarHeading} from "./SidebarHeading";
import {Blinds} from "lucide-react";
import { snapDevice, mounting, mountSize } from "./mounting";
import { FrameEditor, MountHeight, ink, symbols } from "./Electrical";
import { rooms, contains, roomSize, roomCenter } from "./rooms";
import { Canvas, type Props } from "./Canvas";
import type { Sel } from "./Drawing";
const Scene = lazy(() => import("./Scene"));
const modes = [["Grundriss", LayoutDashboard], ["3D-Ansicht", Box], ["Rundgang", Footprints]] as const;
const tools = [
  ["Auswahl",MousePointer2],["Hand",Hand],["Mehrfach",BoxSelect],
  ["Wand",BrickWall],["Tür",DoorOpen],["Fenster",PanelsTopLeft],["Zone",SquareDashed],
  ["Möbel",Sofa],["Elektro",Plug],
  ["Messen",Ruler],
] as const;
const roomIcons: Record<string, typeof Sofa> = {
  Wohnen: Sofa,
  "Wohnen & Essen": Sofa,
  Schlafzimmer: BedDouble,
  Ankleide: Shirt,
  "Gäste-WC": Toilet,
  Speisekammer: CookingPot,
  Eingang: MoveRight,
  Büro: PanelsTopLeft,
  Küche: CookingPot,
  Schlafen: BedDouble,
  Bad: Bath,
  WC: Toilet,
  HWR: WashingMachine,
  Garderobe: Shirt,
  Flur: MoveRight,
};

const blank: Plan = {
  ...original,
  name: "Leerer Grundriss",
  walls: original.walls.slice(0, 4),
  openings: [],
  items: [],
  labels: [],
  deck: { ...deckFor({ ...original, openings: [] }), enabled: false },
};
const templates = [blank, garden, original];
const ImportHome=lazy(()=>import("./ImportHome"));
function Num({
  name,
  v,
  set,
  min = 0,
  max = 2000,
}: {
  name: string;
  v: number;
  set: (n: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label className="field">
      {name}
      <input
        key={v}
        type="number"
        step="any"
        min={min}
        max={max}
        defaultValue={v}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const n = e.target.valueAsNumber;
          e.target.value = String(v);
          if (n !== v && n >= min && n <= max) set(n);
        }}
      />
    </label>
  );
}
function OpeningControls({ p, o, wall, change }: { p:Plan;
  o: Opening; wall: Wall; change: (fields: Partial<Opening>) => void;
}) {
  const horizontal = Math.abs(Math.cos(angle(wall))) >= Math.abs(Math.sin(angle(wall)));
  const forward = horizontal ? wall.end.x > wall.x : wall.end.y > wall.y;
  const alongWall = horizontal ? ["Links", "Rechts"] : ["Oben", "Unten"];
  const acrossWall = horizontal ? ["Unten", "Oben"] : ["Links", "Rechts"];
  const sides = o.wall < exteriorCount(p)
    ? (p.outline || o.wall < 2 ? ["Nach innen", "Nach außen"] : ["Nach außen", "Nach innen"])
    : (forward ? acrossWall : acrossWall.reverse());
  const hinge = forward ? alongWall : alongWall.reverse();
  const sliding = o.style === "Schiebetür";
  const finishLabel = hasBlind(o,p) ? "Rahmenfarbe" : "Türfarbe";
  return <>
    {o.door ? (
      <label className="field">Türart
        <select value={o.style ?? "Tür"} onChange={e =>
          change({ style: e.target.value === "Tür" ? undefined : e.target.value as Opening["style"] })}>
          <option value="Tür">{o.wall < exteriorCount(p) ? "Haustür" : "Zimmertür"}</option>
          {[...(o.wall < exteriorCount(p) ? ["Terrassentür",...gates] : []), "Doppeltür", "Schiebetür", "Durchgang"].map(kind => <option key={kind}>{kind}</option>)}
        </select>
      </label>
    ) : (
      <>
        <Num name="Brüstung" v={o.s} set={s => change({ s })} />
        <label className="field">Verglasung
          <select value={o.frosted ? "Milchglas" : "Klarglas"} onChange={e => change({frosted:e.target.value === "Milchglas"})}>
            <option>Klarglas</option><option>Milchglas</option>
          </select>
        </label>
        <label className="field">Fensterart
          <select value={sashType(o)} onChange={e => change({ sash: e.target.value as Opening["sash"] })}>
            {["Einflügelig", "Zweiflügelig", "Fest"].map(kind => <option key={kind}>{kind}</option>)}
          </select>
        </label>
      </>
    )}
    {o.door && o.style !== "Durchgang" && <label className="field">
      {finishLabel}
      <span className="finishSelect">
        <span aria-hidden="true" style={{backgroundColor:doorColors[doorFinish(o,p)]}}/>
        <select aria-label={finishLabel} value={doorFinish(o,p)} onChange={e => change({finish: e.target.value as Opening["finish"]})}>
          {doorFinishes.map(color => <option key={color}>{color}</option>)}
        </select>
      </span>
    </label>}
    {hasBlind(o,p) && <BlindControls opening={o} change={change}/>}
    {o.style !== "Durchgang" && (!isGate(o)||o.style==="Flügeltor") && (o.door || sashType(o) !== "Fest") && <>
      <label className="field">{sliding ? "Laufseite" : "Öffnungsrichtung"}
        <select value={Number(flipped(o,p))} onChange={e => change({ flip: e.target.value === "1" })}>
          {sides.map((label, index) => <option key={label} value={index}>{label}</option>)}
        </select>
      </label>
      {!doubleLeaf(o) && <label className="field">{sliding ? "Schieberichtung" : "Anschlag"}
        <select value={Number(!!o.hingeRight)} onChange={e => change({ hingeRight: e.target.value === "1" })}>
          {(sliding ? [...hinge].reverse() : hinge).map((label, index) => <option key={label} value={index}>{label}</option>)}
        </select>
      </label>}
      <p>Links, rechts, oben und unten beziehen sich auf den Grundriss.</p>
    </>}
  </>;
}

function SlabForm({p,save,setTool}:Pick<Props,"p"|"save"|"setTool">){
  const {W,H}=slab(p);
  const [width,x]=useState(String(W)),[depth,y]=useState(String(H));
  const valid=[+width,+depth].every(n=>n>=200&&n<=5000);
  const next=valid?resizeSlab(p,+width,+depth):undefined;
  return <>
    <h3>Bodenplatte</h3>
    <button className="list tint" onClick={()=>setTool("Grundform")}><SquareDashed/>Grundform bearbeiten<ChevronRight/></button>
    {p.outline?<p>{p.outline.length} Ecken · {fmt(signedArea(p.outline)/10000)} m² · Flachdach</p>:
    <form onSubmit={e=>{e.preventDefault();if(next)save(next)}}>
    <p>Die obere linke Ecke bleibt fest. Angeschlossene Innenwände und wandgebundene Objekte folgen den Außenwänden.</p>
    <label className="field">Breite (cm)<input type="number" step="any" min={200} max={5000} value={width} onChange={e=>x(e.target.value)}/></label>
    <label className="field">Tiefe (cm)<input type="number" step="any" min={200} max={5000} value={depth} onChange={e=>y(e.target.value)}/></label>
    {next?<p>{fmt(+width*+depth/10000)} m²</p>:<p role="alert">{valid?"Zu klein für den Entwurf. Wände, Öffnungen, Terrasse und Objekte prüfen.":"Je Seite sind 2 bis 50 m möglich."}</p>}
    <button className="active" disabled={!next||(+width===W&&+depth===H)}>Bodenplatte ändern</button>
  </form>}
  </>
}
function UnitControls({ p, save }: Pick<Props, "p" | "save">) {
  const u = p.outdoor, d = deckFor(p);
  function edit(fields: Partial<OutdoorUnit>) {
    const next = { ...defaultUnit, ...u, ...fields };
    next.offset = Math.max(0,Math.min(next.offset, span(p,next.side) - next.width));
    save({ ...p, outdoor: next });
  }
  return <div className="deckControls">
    <label className="deckCheck"><input type="checkbox" checked={!!u} disabled={!u&&span(p,longest(p))<defaultUnit.width}
      onChange={e => save({ ...p, outdoor: e.target.checked ? {...defaultUnit,side:longest(p),offset:Math.min(defaultUnit.offset,span(p,longest(p))-defaultUnit.width)} : undefined })}/>Außengerät anzeigen</label>
    {u && <>
      <label className="field">Hausseite
        <select value={u.side} onChange={e => edit({ side: +e.target.value })}>
          {facades(p).map((side, i) => <option disabled={span(p,i)<(u?.width??110)} key={side} value={i}>{side}</option>)}
        </select>
      </label>
      <Num name={p.outline?"Ab Ecke (cm)":u.side % 2 ? "Von oben (cm)" : "Von links (cm)"} v={u.offset}
        max={span(p,u.side) - u.width} set={offset => edit({ offset })}/>
      <Num name="Wandabstand (cm)" v={u.gap} max={500} set={gap => edit({ gap })}/>
      <Num name="Breite (cm)" v={u.width} min={60} max={Math.min(200,span(p,u.side))} set={width => edit({ width })}/>
      <Num name="Tiefe (cm)" v={u.depth} min={30} max={100} set={depth => edit({ depth })}/>
      <Num name="Höhe (cm)" v={u.height} min={60} max={200} set={height => edit({ height })}/>
      {d.enabled && d.side === u.side && u.gap < d.depth && u.offset < d.offset+d.width &&
        d.offset < u.offset+u.width && <strong>Überschneidung mit der Terrasse</strong>}
      <p>Ziehe das Gerät im Grundriss an eine Außenwand. Maße und Abstände sind Beispielwerte.</p>
    </>}
  </div>;
}

function DeckControls({ p, save }: Pick<Props, "p" | "save">) {
  const d = deckFor(p);
  function edit(fields: Partial<Deck>) {
    const next = { ...d, ...fields };
    next.width = Math.min(next.width, span(p,next.side));
    next.offset = Math.max(0,Math.min(next.offset, span(p,next.side) - next.width));
    save({ ...p, deck: next });
  }
  return <div className="deckControls">
    <label className="deckCheck"><input type="checkbox" checked={d.enabled} disabled={!d.enabled&&span(p,d.side)<80}
      onChange={e => edit({ enabled: e.target.checked })} />Holzterrasse anzeigen</label>
    {d.enabled && <>
      <label className="deckCheck"><input type="checkbox" checked={!!d.furnished}
        onChange={e=>edit({furnished:e.target.checked})}/>Gartenmöbel</label>
      {d.furnished && (d.width < 740 || d.depth < 330) && <small>Gartenmöbel ab 7,40 × 3,30 m sichtbar.</small>}
      <strong>{fmt(d.width * d.depth / 10000)} m²</strong>
      <label className="field">Hausseite
        <select value={d.side} onChange={e => edit({ side: +e.target.value })}>
          {facades(p).map((side, i) => <option disabled={span(p,i)<80} key={side} value={i}>{side}</option>)}
        </select>
      </label>
      <Num name="Breite (cm)" v={d.width} min={80} max={span(p,d.side)} set={width => edit({ width })}/>
      <Num name="Tiefe (cm)" v={d.depth} min={60} max={800} set={depth => edit({ depth })}/>
      <Num name={p.outline?"Ab Ecke (cm)":d.side % 2 ? "Von oben (cm)" : "Von links (cm)"} v={d.offset}
        max={span(p,d.side) - d.width} set={offset => edit({ offset })} />
      <p>Im Grundriss kannst du die Terrasse an der Hauswand entlangziehen.</p>
    </>}
  </div>;
}

function RoomDimensions({ room }: { room: Props["rs"][number] }) {
  const size = roomSize(room);
  return <details className="deckDetails">
    <summary>Innenmaß {fmt(size.width / 100)} × {fmt(size.depth / 100)} m</summary>
    <p>Maximale Breite und Tiefe. Kanten der äußeren Raumkontur im Uhrzeigersinn, inklusive Raumgrenzen.</p>
    {size.edges.map((edge, i) => <div className="row edge" key={i}>
      <span>Kante {i + 1}</span><b>{fmt(edge.length / 100)} m</b>
    </div>)}
  </details>;
}

const houseGroup="Haus & Grundstück", lightGroup="Licht & Schatten";
const sections:Record<string,readonly (readonly [string,string,typeof House])[]>={
  [houseGroup]:[
    ["Haus","Hauseinstellungen",House],["Planvorlage","Planvorlage",ImagePlus],
    ["Lageplan","Lageplan bearbeiten",MapPin],["Terrasse","Terrasse",PanelsTopLeft],
    ["Außengerät","Wärmepumpe außen",Fan],
  ],
  [lightGroup]:[
    ["Sonnenstand","Sonnenstand",Sun],["Sonnenschutz","Sonnenschutz",Blinds],
    ["Deckenlicht","Deckenlicht",Lightbulb],
  ],
};
function parentSection(tool:string){
  if(tool==="Grundform")return "Haus";
  return Object.keys(sections).find(key=>sections[key].some(([name])=>name===tool));
}

function Side({
  openElevation,
  notify,frameConfig, configure,
  p,
  rs,
  sel,
  select,
  tool,
  setTool,
  save,
  close,
}: { openElevation:()=>void; close: () => void } & Props) {

  const {W,H}=slab(p);
  const i = sel?.i ?? 0,
    t = sel?.type,
    point = p.electrical?.[i],
    r = rs[i],
    o = p.openings[i],
    f = p.items[i],
    v = p.walls[i];
  const points = p.electrical ?? [];
  const lightRoom = t === "electrical" && point?.kind === "Deckenleuchte" ?
    rs.find(room => contains(room.poly, point)) : undefined;
  const face = t === "electrical" && point ? mounting(p, point) : undefined;
  const change = (fields: object) => {
    if(t==="walls")return save(editWall(p,i,{...v,...fields}));
    const n = {...p};
    if(t==="rooms")n.labels=structuredClone(p.labels);
    else if(t)Object.assign(n,{[t]:structuredClone(p[t])});
    if (t === "rooms") {
      const l = { floorColor:r.floorColor,name: r.name, x: r.x, y: r.y, floor: r.floor, ...fields };
      if (r.id < 0) n.labels.push(l);
      else n.labels[r.id] = l;
    } else if (t) {
      Object.assign(n[t]![i], fields);
      if (t === "electrical" && !powerConnection(n.electrical![i])) {
        delete n.electrical![i].amps;
        delete n.electrical![i].phases;
      }
      if (t === "electrical" && n.electrical![i].kind === "Außensteckdose")
        snapDevice(n, n.electrical![i]);
      if (t === "items" && f.kind === "Sideboard") p.items.forEach((item,j)=>{
        if (tvStand(p.items,item)===f) {
          const {x,y,r}=n.items[i];
          Object.assign(n.items[j],{x,y,r});
        }
      });
    }
    save(n);
  };
  const remove = () => {
    if (!t || t === "rooms") return;
    const n = structuredClone(p);
    n[t]!.splice(i, 1);
    if (t === "walls")
      n.openings = n.openings
        .filter((o) => o.wall !== i)
        .map((o) => ({ ...o, wall: o.wall > i ? o.wall - 1 : o.wall }));
    select();
    save(n);
  };
  const parent=parentSection(tool);
  const heading = (name:string) => <SidebarHeading title={name} parent={parent}
    back={()=>{if(parent)setTool(parent);else select()}}/>;

  const furniture = tool === "Möbel" || tool.startsWith("+");
  return (
    <aside key={t ? t+i : tool}>
      <button className="hideSide" onClick={close}>
        <X />
      </button>
      {Object.hasOwn(sections,tool)?<>
        <section className="groupTitle">{heading(tool)}</section>
        {sections[tool].map(([key,title,Icon])=>
          <button key={key} className="deckLink" onClick={()=>setTool(key)}><Icon/>{title}<ChevronRight/></button>)}
      </>:tool==="Sonnenschutz"?<section>{heading(tool)}<BlindSettings p={p} save={save}/></section>:
      sel?.members?.length ? <section>
        {heading("Mehrfachauswahl")}
        <Multiple p={p} members={sel.members} save={save} select={select} notify={notify}/>
      </section> : tool==="Planvorlage"||tool==="Vorlage bewegen"?<section>
        {heading("Planvorlage")}
        <Blueprint p={p} save={save} setTool={setTool}/>
      </section>:tool==="Messen"||tool==="Hinweis"?<section>
        {heading("Maße & Hinweise")}
        <div className="editRow">{["Messen","Hinweis"].map(k=><button key={k} className={tool===k?"active":""} onClick={()=>setTool(k)}>{k==="Messen"?"Maßlinie":"Hinweispfeil"}</button>)}</div>
        <p>{tool==="Messen"?"Start und Ende antippen oder die Strecke ziehen.":"Zuerst die Pfeilspitze und dann die Position des Textes setzen."}</p>
        {p.marks?.map((mark,j)=><button className="list" key={j} onClick={()=>select({type:"marks",i:j})}>{j+1} · {mark.text??fmt(Math.hypot(mark.x-mark.end.x,mark.y-mark.end.y)/100)+" m"}</button>)}
      </section>: t==="marks"?<section>
        {heading(p.marks![i].text===undefined?"Maßlinie":"Hinweispfeil")}
        <MarkEditor p={p} i={i} change={change}/>
        <button className="list" onClick={()=>setTool("Messen")}><Plus/>Weitere Markierung</button>
        <button className="list danger" onClick={remove}><Trash2/>Löschen</button>
      </section>:tool === "Außengerät" ? (
        <section>
          {heading("Wärmepumpe außen")}
          <UnitControls p={p} save={save}/>
        </section>
      ) : tool === "Deckenlicht" ? (
        <section>
          {heading("Deckenlicht")}
          <button className="list" onClick={() => setTool("@Deckenleuchte")}><Plus/>Frei platzieren</button>
          <p>Leuchten im Plan verschieben oder ihre Position in Zentimetern eingeben.</p>
          {points.some(pt => pt.kind === "Deckenleuchte") && <h3>Geplante Leuchten</h3>}
          {points.map((pt, j) => pt.kind === "Deckenleuchte" &&
            <button key={j} className="list" onClick={() => select({ type: "electrical", i: j })}>
              <Lightbulb/>{rs.find(room => contains(room.poly, pt))?.name ?? "Leuchte"}
              <small>{Math.round(pt.x)} / {Math.round(pt.y)} cm</small>
            </button>)}
          <h3>In Raummitte hinzufügen</h3>
          {rs.map((room, j) => <button className="list addLamp" key={j} disabled={points.length >= 500}
            onClick={() => {
              if(save({ ...p, electrical: [...points, { kind: "Deckenleuchte", ...roomCenter(room), note: "", on: true }] }))select({ type: "electrical", i: points.length });
            }}><Plus/>{room.name}<small>{fmt(room.area)} m²</small></button>)}
        </section>
      ) : tool === "Terrasse" ? (
        <section>
          {heading("Terrasse")}
          <DeckControls p={p} save={save}/>
          {deckFor(p).enabled&&<label className="deckCheck"><input type="checkbox" checked={!!p.awning}
            onChange={e=>save({...p,awning:e.target.checked})}/>Markise ausfahren</label>}
        </section>
      ) : tool === "Haus" ? (
        <section>
          {heading("Hauseinstellungen")}
          <Num
            name="Raumhöhe (cm)"
            v={p.height}
            set={(height) => save({ ...p, height })}
            min={200}
            max={500}
          />
          {p.buildingId&&<label className="field">Gebäudename<input maxLength={80} defaultValue={p.name} onBlur={e=>e.target.value.trim()&&save({...p,name:e.target.value.trim()})}/></label>}
          <label className="field">Dachform<select value={p.roof??(p.outline?"Flachdach":"Walmdach")} onChange={e=>save({...p,roof:e.target.value as Plan["roof"]})}>
            {roofs.map(r=><option key={r} disabled={!!p.outline&&r==="Walmdach"}>{r}</option>)}
          </select></label>
          <SlabForm setTool={setTool} key={W+"-"+H} p={p} save={save}/>
        </section>
      ) : tool === "Sonnenstand" ? (
        <section>
          {heading("Sonnenstand")}
          <Num
            name="Breitengrad (°)"
            v={p.latitude ?? 50}
            min={-89}
            max={89}
            set={(latitude) => save({ ...p, latitude })}
          />
          <Num
            name="Längengrad (°)"
            v={p.longitude ?? 10}
            min={-180}
            max={180}
            set={(longitude) => save({ ...p, longitude })}
          />
          <input
            aria-label="Datum" type="date"
            value={p.date}
            onChange={(e) =>
              e.target.value && save({ ...p, date: e.target.value })
            }
          />
          <label>
            {p.time} Uhr · Ortszeit
            <input
              type="range"
              min="0"
              max="23"
              value={p.time}
              onChange={(e) => save({ ...p, time: +e.target.value })}
            />
          </label>
          <p>
            Fiktive Umgebung. Die Sonnenvorschau nutzt mitteleuropäische Zeit.
            Eigene Koordinaten bleiben im Browser und in exportierten Projektdateien.
          </p>
        </section>
      ) : tool === "Rahmen" || tool === "@Kombirahmen" ? (
        <section>
          {heading("Kombirahmen")}
          <p>Steckdosen und Schalter frei kombinieren. ↑↓ steht für einen Doppeltaster für Jalousie oder Markise.</p>
          <FrameEditor frame={frameConfig} update={configure}/>
          <button className="export placeFrame" onClick={() => setTool("@Kombirahmen")}>
            <Plus/>Im Plan platzieren
          </button>
          <button className="list" onClick={() => setTool("Elektro")}><Plug/>Alle Typen</button>
        </section>
      ) : tool === "Elektro" || tool.startsWith("@") ? (
        <section>
          {heading("Elektroplan")}
          <button className="list" onClick={()=>setTool("WLAN")}><Wifi/>WLAN planen</button>
          <button className="list" onClick={() => setTool("Deckenlicht")}><Lightbulb/>Deckenlicht</button>
          <p>Nahe der gewünschten Wandseite platzieren. Die Außensteckdose sitzt als Doppeldose an der nächsten Fassade. Die Zahl am Kombirahmen zeigt die Anzahl der Einsätze.</p>
          {electricalKinds.map(kind => {
            const Icon = symbols[kind];
            return <button key={kind} className={"list device " + (tool === "@" + kind ? "tint" : "")}
              onClick={() => setTool(kind === "Kombirahmen" ? "Rahmen" : "@" + kind)}>
              <Icon style={{ color: ink(kind) }}/>{kind}
              <small>{p.electrical?.reduce((n, pt) => n + Number(pt.kind === kind) +
                (pt.frame?.modules.filter(m => m === kind).length ?? 0), 0) || "–"}</small>
            </button>;
          })}
          {!!p.electrical?.length && <details className="deckDetails">
            <summary>Anschlussliste ({p.electrical.length})</summary>
            {p.electrical.map((pt, j) => <button className="list finding" key={j}
              onClick={() => select({ type: "electrical", i: j })}>
              <b style={{color: ink(pt.kind)}}>{j + 1}</b>
              <span>{pt.kind}<small>{[currentLabel(pt), pt.note || pt.x + " / " + pt.y + " cm"].filter(Boolean).join(" · ")}</small></span>
            </button>)}
          </details>}
          <p>Positionen als Entwurf für die Elektrofachplanung. Eingerastete Anschlüsse bewegen sich mit der Wand.</p>
        </section>
      ) : t === "electrical" && point ? (
        <section>
          {heading("Elektropunkt " + (i + 1))}
          <label className="field">Typ
            <select value={point.kind} onChange={e => change({ kind: e.target.value,
              frame: e.target.value === "Kombirahmen" ? frameConfig : undefined })}>
              {electricalKinds.map(k => <option key={k}>{k}</option>)}
            </select>
          </label>
          {point.kind === "WLAN-Access-Point" && <button className="list" onClick={()=>setTool("WLAN")}><Wifi/>WLAN planen</button>}
          {isLamp(point) && <label className="deckCheck"><input type="checkbox" checked={illuminated(point)}
              onChange={e => change({ on: e.target.checked })}/>Licht eingeschaltet</label>}
          <Connections p={p} i={i} save={save} rooms={rs}/>
          {point.kind==="Deckenleuchte"&&<>
            {lightRoom && <button className="list" onClick={() => change(roomCenter(lightRoom))}>
              <Lightbulb/>In Raummitte setzen</button>}
            <button className="list" onClick={() => setTool("Deckenlicht")}><Plus/>Deckenlicht planen</button>
          </>}
          <MountHeight point={point} ceiling={p.height} set={height => change({ height })}/>
          {face ? <div className="mountInfo">
            <small>3D · Wand {face.wall + 1}{face.distance > 0.5 ? " · " + Math.round(face.distance) + " cm vom Symbol" : ""}</small>
            {face.distance > 0.5 && <button className="list" onClick={() =>
              change({ x: Math.round(face.x * 10) / 10, y: Math.round(face.y * 10) / 10 })}>
              <BrickWall/>An Wand setzen
            </button>}
          </div> : !mountSize(point, p.height).overhead && <p>Keine passende Wandfläche für die 3D-Vorschau.</p>}
          {point.frame && <FrameEditor frame={point.frame} update={(frame,order) => change({ frame, ...(order && reorderChannels(point,order)) })}/>}
          {powerConnection(point) && <details className="deckDetails" key={"amps"+i}>
            <summary>Stromstärke · {currentLabel(point) || "optional"}</summary>
            <label className="field">Ampere je Phase
              <input type="number" step="any" min="0.01" max="999" placeholder="Offen"
                defaultValue={point.amps ?? ""} key={point.amps}
                onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()}
                onBlur={e => {
                  const input = e.currentTarget;
                  if (!input.validity.valid) input.value = String(point.amps ?? "");
                  else if (!input.value && point.amps) change({ amps: undefined, phases: undefined });
                  else if (input.value && input.valueAsNumber !== point.amps) change({ amps: input.valueAsNumber });
                }}/>
            </label>
            <label className="field">Phasen
              <select aria-label="Phasen" disabled={!point.amps} value={point.phases ?? ""}
                onChange={e => change({ phases: +e.target.value || undefined })}>
                <option value="">Offen</option><option>1</option><option>2</option><option>3</option>
              </select>
            </label>
            <small>Geräteangabe für die Anschlussliste. Absicherung mit dem Elektrofachbetrieb klären.</small>
          </details>}
          <label>Notiz
            <input maxLength={48} key={i + point.note} defaultValue={point.note} placeholder="z. B. Schreibtisch"
              onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()}
              onBlur={e => e.target.value !== point.note && change({ note: e.target.value })}/>
          </label>
          <Num name="X ab links (cm)" v={point.x} max={W} set={x => change({ x })}/>
          <Num name="Y ab oben (cm)" v={point.y} max={H} set={y => change({ y })}/>
          <button className="list" onClick={() => {
            if (point.frame) configure(point.frame);
            setTool("@" + point.kind, point.height);
          }}><Plus/>Weitere platzieren</button>
          <button className="list" onClick={() => setTool("Elektro")}><Plug/>Alle Typen</button>
          <button className="list danger" onClick={remove}><Trash2/>Löschen</button>
        </section>
      ) : furniture ? (
        <section>
          {heading("Möbel")}
          <p>Auf den Plan ziehen oder auswählen und zum Platzieren tippen.</p>
          {["Elektrogeräte","Fahrzeuge","Einrichtung"].map(group => <React.Fragment key={String(group)}>
          <h3>{group}</h3>
          {group==="Elektrogeräte" && <p>Fernseher auf ein Sideboard ziehen, um ihn daraufzustellen.</p>}
          {Object.entries(catalog).filter(([k]) => (vehicles[k]?"Fahrzeuge":appliances.includes(k)?"Elektrogeräte":"Einrichtung")===group).map(([k, [w, d]]) => (
            <button
              draggable
              onDragStart={(e) => e.dataTransfer.setData("tini", k)}
              className={"list " + (tool === "+" + k ? "tint" : "")}
              key={k}
              onClick={() => setTool("+" + k)}
            >
              {k}
              <small>
                {w} × {d}
              </small>
              <Plus />
            </button>
          ))}
          </React.Fragment>)}
        </section>
      ) : sel ? (
        <section>
          {heading(
            t === "rooms"
              ? r.name
              : t === "items"
                ? f.sourceName??f.kind
                : t === "walls"
                  ? i < exteriorCount(p)
                    ? "Außenwand"
                    : v.zone
                      ? "Raumgrenze"
                      : "Innenwand"
                  : o.style ?? (o.door ? (o.wall < exteriorCount(p) ? "Haustür" : "Zimmertür") : "Fenster"),
          )}
          {t === "rooms" ? (
            <>
              <input
                aria-label="Raumname"
                key={r.name}
                maxLength={24}
                defaultValue={r.name}
                onBlur={(e) =>
                  e.target.value.trim() &&
                  change({ name: e.target.value.trim() })
                }
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
              <h3>{fmt(r.area)} m²</h3>
              <RoomDimensions room={r}/>
              <h3>Bodenbelag</h3>
              <label className="field">Bodenfarbe<input type="color" key={r.floorColor} defaultValue={r.floorColor??colors[r.floor]} onBlur={e=>{if(e.target.value!==(r.floorColor??colors[r.floor]))change({floorColor:e.target.value})}}/></label>
              {floors.map((name, j) => (
                <button
                  className="list"
                  key={name}
                  onClick={() => change({ floor: j,floorColor:undefined })}
                >
                  <span
                    className="sample"
                    style={{ backgroundColor: colors[j] }}
                  />
                  {name}
                  {!r.floorColor && j === r.floor && <Check />}
                </button>
              ))}
              <p>Ziehe den Raumnamen, um die Beschriftung zu verschieben.</p>
            </>
          ) : (
            <>
              {t==="walls"&&!v.zone&&<button className="panelAction navigate" onClick={openElevation}><PanelsTopLeft/>Wandansicht<ChevronRight/></button>}
              <p>Alle Maße in Zentimetern</p>
              {t === "items" ? (
                <>
                  {vehicles[f.kind]&&<label className="deckCheck"><input type="checkbox" checked={!!f.clearance} onChange={e=>change({clearance:e.target.checked})}/>Rangierfläche anzeigen</label>}
                  {vehicles[f.kind]&&<small>Hilfsflächen für Türen (75 cm), Spiegel (12 cm) und Kofferraum (90 cm). Maße ohne Spiegel.</small>}
                  <ItemOptions p={p} f={f} change={change}/>
                  {f.kind === "Herd" && <label className="deckCheck"><input type="checkbox"
                    checked={f.hood !== false} onChange={e => change({ hood: e.target.checked })}/>Dunstabzugshaube</label>}
                  {(["w", "d", "h", "x", "y", "r"] as const).map((k, j) => (
                    <Num
                      key={k}
                      name={
                        [
                          "Breite",
                          "Tiefe",
                          "Höhe",
                          "Mitte X",
                          "Mitte Y",
                          "Drehung (°)",
                        ][j]
                      }
                      v={f[k]}
                      min={j < 3 ? 1 : j === 5 ? -360 : 0}
                      max={[1000, 1000, 500, W, H, 360][j]}
                      set={(n) => change({ [k]: n })}
                    />
                  ))}
                  <button
                    className="list"
                    onClick={() => change({ r: (f.r + 90) % 360 })}
                  >
                    <RotateCw /> 90° drehen
                  </button>
                  <button
                    className="list"
                    onClick={() => {
                      if(save({
                        ...p,
                        items: [
                          ...p.items,
                          { ...f, group:undefined, x: Math.min(W, f.x + 45) },
                        ],
                      }))select({ type: "items", i: p.items.length });
                    }}
                  >
                    <Copy /> Duplizieren
                  </button>
                </>
              ) : t === "openings" ? (
                <>
                  <Num
                    name="Breite"
                    v={o.w}
                    min={20}
                    set={(w) => change({ w })}
                  />
                  <Num
                    name="Höhe"
                    min={20}
                    v={o.h}
                    set={(h) => change({ h })}
                  />
                  <Num
                    name="Mitte ab Wandanfang"
                    v={o.at}
                    set={(at) => change({ at })}
                  />
                  <OpeningControls p={p} o={o} wall={p.walls[o.wall]} change={change}/>
                </>
              ) : i < exteriorCount(p) ? (
                <p>
                  <label className="deckCheck"><input type="checkbox" checked={!!v.open} disabled={p.openings.some(o=>o.wall===i)} onChange={e=>change({open:e.target.checked})}/>Offene Seite mit Stützen</label>
                  {p.openings.some(o=>o.wall===i)&&<small>Zum Öffnen zuerst Türen und Fenster entfernen.</small>}
                  Bodenplatte {fmt(W/100)} × {fmt(H/100)} m · Außenwandstärke {v.t} cm. <button className="list" onClick={()=>setTool("Haus")}>Maße ändern</button>
                </p>
              ) : (
                <>
                  <NumberField name="Länge (cm)" v={len(v)} min={10} max={7100}
                    set={length=>save(editWall(p,i,resizeWall(v,length)))}/>
                  {!v.locked&&<NumberField name="Winkel (°)" v={angle(v)*180/Math.PI} min={-360} max={360}
                    set={degrees=>save(editWall(p,i,resizeWall(v,len(v),degrees)))}/>}
                  <label className="deckCheck"><input type="checkbox" checked={!!v.locked}
                    onChange={e=>change({locked:e.target.checked})}/>Winkel sperren · {+(angle(v)*180/Math.PI).toFixed(2)}°</label>
                  <small>Der Startpunkt bleibt bei Längenänderungen fest.</small>
                  {!v.zone && (
                    <Num
                      name="Stärke"
                      v={v.t}
                      min={4}
                      max={60}
                      set={(t) => change({ t })}
                    />
                  )}
                  {(["x", "y"] as const).map((k) => (
                    <React.Fragment key={k}>
                      <Num
                        name={"Start " + k.toUpperCase()}
                        v={v[k]}
                        max={k === "x" ? W : H}
                        set={(n) => change({ [k]: n })}
                      />
                      <Num
                        name={"Ende " + k.toUpperCase()}
                        v={v.end[k]}
                        max={k === "x" ? W : H}
                        set={(n) => change({ end: { ...v.end, [k]: n } })}
                      />
                    </React.Fragment>
                  ))}
                </>
              )}
              {(t !== "walls" || i >= exteriorCount(p)) && (
                <button className="list danger" onClick={remove}>
                  <Trash2 /> Löschen
                </button>
              )}
            </>
          )}
        </section>
      ) : (
        <>
          <img className="banner" src="./haus.webp" alt=""/>
          <section className="intro">
            <div className="facts">
              <div>
                <small>Grundfläche</small>
                <strong>{fmt((p.outline?signedArea(p.outline):W*H)/10000)} m²</strong>
              </div>
              <div>
                <small>Raumhöhe</small>
                <strong>{fmt(p.height / 100)} m</strong>
              </div>
            </div>
          </section>
          <button className="deckLink" onClick={()=>setTool(houseGroup)}><House/>{houseGroup}<ChevronRight/></button>
          <button className="deckLink" onClick={()=>setTool(lightGroup)}><Sun/>{lightGroup}<ChevronRight/></button>
          <button className="deckLink" onClick={()=>setTool("WLAN")}><Wifi/>WLAN-Planung<ChevronRight/></button>
          <details className="roomlist">
            <summary className="deckLink">
              <LayoutGrid/>Räume<small>{rs.length}</small><ChevronDown/>
            </summary>
            <div className="roomEntries">
              {rs.map(({ name, area }, j) => {
                const Icon = roomIcons[name] ?? BedSingle;
                return (
                  <button
                    key={j}
                    className="list"
                    onClick={() => select({ type: "rooms", i: j })}
                  >
                    <Icon />
                    {name}
                    <small>{fmt(area)} m²</small>
                    <ChevronRight />
                  </button>
                );
              })}
              <div className="row sum">
                Gesamtfläche <b>{fmt(rs.reduce((a, r) => a + r.area, 0))} m²</b>
              </div>
            </div>
          </details>
        </>
      )}
    </aside>
  );
}
function ShareMenu({ p }: { p: Plan }) {
  const [link, setLink] = useState("");
  const [status, setStatus] = useState("");
  const input = React.useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    shareLink(p).then(url => {
      if (!active) return;
      if (url.length > maxLength)
        setStatus("Entwurf zu groß für einen Link. Bitte als Projekt exportieren.");
      else setLink(url);
    }).catch(() => {
      if (active) setStatus("Link konnte nicht erstellt werden. Bitte als Projekt exportieren.");
    });
    return () => { active = false; };
  }, [p]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setStatus("Link kopiert");
    } catch {
      input.current?.select();
      setStatus("Bitte den markierten Link manuell kopieren.");
    }
  }
  return (
    <>
      <ShareFile p={p}/>
      <details className="deckDetails"><summary>Alternativ per Link</summary>
      <p>Wer den Link hat, erhält eine eigene Kopie des Entwurfs einschließlich Grundstücksform und Maßen. Standortkoordinaten und Planvorlagen bleiben privat. Hinweise sind enthalten.</p>
      {link && <>
        <input ref={input} aria-label="Freigabelink" readOnly value={link}
          onClick={e => e.currentTarget.select()} />
        <small>{link.length.toLocaleString("de-DE")} Zeichen{link.length > 8000 &&
          " · Manche Apps kürzen lange Links. Bei Problemen das Projekt exportieren."}</small>
        <button className="export" onClick={copy}><Copy />Link kopieren</button>
      </>}
      <span role="status">{status || (!link && "Link wird erstellt …")}</span></details>
    </>
  );
}
function App({initial,temporary}:{initial:Library;temporary:boolean}) {
  const [library,setLibrary]=useState(initial);
  const [wizard,start]=useState(false);
  const [printOpen,showPrint]=useState(false);
  function newProject(){showGallery(false);G("");start(true)}
  const [gallery,showGallery]=useState(false),[home,review]=useState<Home>();
  const entries=library.projects.filter(p=>!p.trashed);
  const current=entries.find(p=>p.id===library.active)??entries[0];
  const idx=entries.indexOf(current),all=entries.map(e=>e.plan),root=useMemo(()=>migrate(current.plan),[current.plan]);
  const [picked,pickBuilding]=useState(-1);
  const active=root.annexes?.[picked]?picked:-1;
  const p=useMemo(()=>focusPlan(root,active),[root,active]);
  const [whole,setWhole]=useState(true);
  function focusBuilding(i:number,site=false){
    select();toggle(false);pickBuilding(i);setWhole(site);
    if(innerWidth<=1050)D(false);
  }

  const previous=React.useRef(library);
  const [annexIndex,chooseAnnex]=useState(-1);
  const views=useMemo(()=>({plan:{site:active<0&&whole,zoom:1,pan:{x:0,y:0},snap:true},scene:{} as SceneView}),[current.id,active,whole]);
  const clipboard=React.useRef<Clip|null>(null);
  const [failure,failed]=useState(temporary);
  const [multi,toggle]=useState(false);
  function toggleMulti(){
    T("Auswahl");
    if(multi&&sel?.members?.length===1)Q({...sel.members[0]});
    toggle(!multi);
    if(innerWidth<=1050)D(multi&&!!sel);
  }
  const [placementHeight, setPlacementHeight] = useState<number>();
  const [frameConfig, configure] = useState(defaultFrame);
  const [past, U] = useState<Plan[]>([]),
    [future, F] = useState<Plan[]>([]),
    [mode, M] = useState(0),
    [tool, T] = useState("Auswahl"),
    [sel, Q] = useState<Sel>(),
    [show,setShow]=useState(initialLayers),
    [doorsOpen,setDoorsOpen]=useState(false),
    [menu, G] = useState(""),
    [msg, N] = useState(""),
    [side, D] = useState(innerWidth > 1050),
    [ok, O] = useState(true);
  const rs = useMemo(() => rooms(p), [p.walls, p.labels]);
  const elevation=tool==="Wandansicht"&&sel?.type==="walls";
  const buildingPicker=!!root.annexes?.length&&<select className="buildingPicker" aria-label="Gebäude bearbeiten" value={active} onChange={e=>focusBuilding(+e.target.value)}>
    <option value="-1">{mode===0?"Gebäude …":"Haupthaus"}</option>
    {root.annexes.map((b,i)=><option key={b.building!.buildingId} value={i}>{i+1} · {b.building!.name}</option>)}
  </select>;
  const mapActive=elevation||["WLAN","Lageplan","Grundform"].includes(tool);
  function closeMap(){if(elevation){T("Auswahl");D(true);return}setTool(parentSection(tool)??"Auswahl");D(true)}
  useEffect(()=>{
    const before=previous.current;
    if(before===library||temporary||failure)return;
    previous.current=library;
    O(false);
    persist(before,library).then(()=>{
      if(previous.current===library)O(true);
    }).catch(()=>failed(true));
  },[library,temporary,failure]);
  useEffect(()=>{
    if(ok&&!failure)return;
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[ok,failure]);
  useEffect(() => {
    const id = setTimeout(() => N(""), 3400);
    return () => clearTimeout(id);
  }, [msg]);
  function select(s?: Sel) {
    Q(s);
    T("Auswahl");
    if(s&&!s.members)toggle(false);
    if (s&&(!multi||!s.members||innerWidth>1050)) D(true);
  }
  function setTool(t: string, height?: number) {
    chooseAnnex(t==="Lageplan"?active:-1);
    if(t==="Lageplan"){pickBuilding(-1);setWhole(true)}
    toggle(false);
    if (t.startsWith("@") || t==="Planvorlage") M(0);
    setPlacementHeight(height);
    Q(undefined);
    T(t);
    if (Object.hasOwn(sections,t) || parentSection(t) || ["WLAN","Messen","Hinweis","Planvorlage","Möbel", "Haus", "Sonnenstand", "Terrasse", "Außengerät", "Deckenlicht", "Elektro", "Rahmen"].includes(t)) D(true);
    else if (innerWidth <= 1050) D(false);
  }
  function modify(row:Project){
    const projects=library.projects.map(v=>v.id===row.id?row:v);
    const active=row.trashed&&row.id===current.id?projects.find(p=>!p.trashed)!.id:current.id;
    setLibrary({projects,active});
    if(active!==current.id)resetEditor();
  }
  function update(n: Plan) {
    modify(edited(current,n));
  }
  function save(n: Plan):boolean {
    const reject=(message:string)=>{N(message);return false};
    if(p.walls.length===n.walls.length&&exteriorCount(p)===exteriorCount(n)&&
      p.walls.some((w,i)=>w.locked&&n.walls[i].locked&&Math.abs(Math.sin(angle(w)-angle(n.walls[i])))>1e-6))
      return reject("Winkel gesperrt. Zuerst die Winkelsperre der betroffenen Wand lösen.");
    n=cleanLinks(followGeometry(p,n));
    if (
      (n.marks?.length??0)>300 || n.walls.length > 200 ||
      (n.electrical?.length??0)>500 || n.items.length > 500 ||
      n.labels.length > 500 ||
      n.openings.length > 300
    )
      return reject("Maximale Projektgröße erreicht.");
    if(n.marks?.some(m=>Math.hypot(m.x-m.end.x,m.y-m.end.y)<.01||[m,m.end].some(v=>v.x< -1000||v.x>slab(n).W+1000||v.y< -1000||v.y>slab(n).H+1000)))return reject("Markierung liegt außerhalb des Zeichenbereichs oder ist zu kurz.");
    if(!validSlab(n))return reject("Objekt liegt außerhalb der Bodenplatte.");
    if(n.walls.some(w=>len(w)<10))return reject("Wände müssen mindestens 10 cm lang sein.");
    if (n.openings.some(o=>n.walls[o.wall]?.open))return reject("Offene Seiten haben keine Fenster oder Türen.");
    if (!fits(n))
      return reject("Öffnung passt nicht. Höhe, Abstand und Breite prüfen.");
    if (sel?.type === "rooms" && rs[sel.i] && n.labels !== p.labels) {
      const r = rs[sel.i];
      if (r.id >= 0 && !contains(r.poly, n.labels[r.id]))
        return reject("Beschriftung im Raum platzieren.");
    }
    if(tool==="Lageplan")Object.assign(views.plan,{site:true,zoom:1,pan:{x:0,y:0}});
    U([...past.slice(-79), root]);
    F([]);
    update(writeBack(root,n,active));
    return true;
  }
  function history(back: boolean) {
    const list = back ? past : future;
    if (!list.length) return;
    const next=list.at(-1)!;
    if(active>=0&&next.annexes?.[active]?.building?.buildingId!==p.buildingId){
      pickBuilding(-1);setWhole(true);
    }
    update(next);
    U(back ? past.slice(0, -1) : [...past, root]);
    F(back ? [...future, root] : future.slice(0, -1));
    select();
  }
  function resetEditor(){
    pickBuilding(-1);setWhole(true);
    select();setShow(initialLayers);setDoorsOpen(false);
    G("");toggle(false);
    U([]);
    F([]);
    M(0);
  }
  function activate(id:string){
    setLibrary({...library,active:id});
    showGallery(false);resetEditor();
  }
  function addPlan(plan:Plan,rename=true){
    const row=createProject(rename?{...plan,name:uniqueName(all,plan.name)}:plan);
    setLibrary({projects:[...library.projects,row],active:row.id});
    showGallery(false);review(undefined);resetEditor();
  }
  const addShared = React.useEffectEvent((plan: Plan) => {
    addPlan(plan);
    N("Geteilter Entwurf als Kopie geöffnet.");
  });
  useEffect(() => {
    let generation = 0;
    async function importHash() {
      const hash = location.hash;
      const id = ++generation;
      if (!hash.startsWith("#plan=")) return;
      const plan = await readLink(hash).catch(() => null);
      if (generation !== id || location.hash !== hash) return;
      if (plan) addShared(plan);
      else N("Ungültiger oder unvollständiger Link.");
      window.history.replaceState(window.history.state, "", location.pathname + location.search);
    }
    window.addEventListener("hashchange", importHash);
    void importHash();
    return () => {
      generation++;
      window.removeEventListener("hashchange", importHash);
    };
  }, []);
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (document.querySelector("dialog[open]")) return;
      if(mapActive){if(e.key==="Escape")closeMap();return}
      if (menu === "share") {
        if (e.key === "Escape") G("");
        return;
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLElement&&e.target.isContentEditable)) return;
      if(mode===0&&!menu){
        const cmd=e.metaKey||e.ctrlKey,k=e.key.toLowerCase();
        if(cmd&&["c","v","d"].includes(k)){
          const clip=k==="v"?clipboard.current:sel&&copyable(p,sel)?{source:p,sel,step:1}:null;
          if(!clip||k==="c"&&window.getSelection()?.toString())return;
          e.preventDefault();
          if(k==="c"){clipboard.current=clip;N("In die Planer-Zwischenablage kopiert.");return}
          const copy=paste(p,clip);
          if(!copy)return N("Kein Platz für die Kopie.");
          if(save(copy[0])){select(copy[1]);clip.step++}
          return;
        }
        if(sel&&!cmd&&!e.altKey&&k.startsWith("arrow")){
          const step=e.shiftKey?10:1;
          const moved=nudge(p,sel,{x:k==="arrowright"?step:k==="arrowleft"?-step:0,
            y:k==="arrowdown"?step:k==="arrowup"?-step:0});
          if(moved){e.preventDefault();save(moved);return}
        }
      }
      if (e.key === "Escape") {
        G("");
        if(parentSection(tool))setTool(parentSection(tool)!);
        else if(tool!=="Auswahl"||sel)select();
        else M(0);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        history(!e.shiftKey);
      }
      if (sel&&(e.key === "Delete" || e.key === "Backspace"))
        document.querySelector<HTMLButtonElement>("aside .danger:last-child")?.click();
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  useEffect(() => {
    const q = matchMedia("(max-width: 1050px)");
    const resize = () => D(!q.matches);
    q.addEventListener("change", resize);
    return () => q.removeEventListener("change", resize);
  }, []);
  const props = { multi,toggleMulti,p, rs, frameConfig, placementHeight, configure, sel, select, save, tool, setTool, notify: N };
  const fileInput=<input
                hidden
                type="file"
                accept=".json,.sh3d,.sh3x,.zip"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  e.target.value="";start(false);
                  try {
                    if(/\.sh3[dx]$/i.test(file.name)){
                      review(await (await import("./sweetHome")).readHome(file));
                    }else{
                      addPlan(await (await import("./files")).parse(file),false);
                    }
                  } catch(err) {
                    N(/\.sh3[dx]$/i.test(file.name)?(err as Error).message:"Ungültige Projektdatei. Bitte JSON, .tini.zip oder .sh3d wählen.");
                  }
                  G("");
                }}
              />;
  return (
    <>
      <header>
        <div className="left">
          <div className="logo">
            <svg
              width="37"
              height="38"
              viewBox="0 0 38 38"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinejoin="round"
            >
              <path d="M3 33V16L18 4L34 16V33H24V19L13 11M12 33V21L20 15" />
            </svg>
            Tini Haus
          </div>
          <i />
          <button disabled={mapActive} className="project" onClick={() => G("projects")}>
            {root.name}
            <ChevronDown />
          </button>
          {ok&&!failure ? (
            <CloudCheck className="cloud" aria-label="Lokal gespeichert" />
          ) : (
            <TriangleAlert aria-label="Nicht gespeichert"/>
          )}
        </div>
        {mapActive?<button onClick={closeMap}>
          {elevation?<><ChevronLeft/>Zurück zum Plan</>:"Abbrechen"}
        </button>:<>
        <nav>
          {modes.map(([label, Icon], j) => (
            <button
              key={j}
              className={j === mode ? "active" : ""}
              onClick={() => {
                M(j);
                toggle(false);
                if (!["Haus","Sonnenstand","Terrasse","Deckenlicht","Außengerät"].includes(tool)) setTool("Auswahl");
              }}
            >
              <Icon />
              {label}
            </button>
          ))}
        </nav>
        <div className="actions">
          <button
            title="Rückgängig"
            disabled={!past.length}
            onClick={() => history(true)}
          >
            <Undo2 />
          </button>
          <button
            title="Wiederholen"
            disabled={!future.length}
            onClick={() => history(false)}
          >
            <Redo2 />
          </button>
          <i />
          <button className="shareButton" title="Teilen" aria-label="Teilen" onClick={() => G("share")}>
            <Share2 /><span>Teilen</span>
          </button>
          <button className="export" aria-label="Exportieren" onClick={() => G("export")}>
            <Download /> <span>Exportieren</span>
            <ChevronDown />
          </button>
          <button
            className="toggle"
            title="Seitenleiste"
            onClick={() => D(!side)}
          >
            <PanelRight />
          </button>
        </div>
        </>}
      </header>
      {menu && (
        <>
          <div className="back" onClick={() => G("")} />
          <div className={"menu float " + menu}>
            {menu === "share" ? <ShareMenu p={root} /> : menu === "projects" ? (
              <>
                <button className="active" onClick={newProject}><Plus/>Neues Projekt</button>
                <button className="tint" onClick={()=>{G("");showGallery(true)}}><LayoutDashboard/>Projektverwaltung</button>
                <input
                  aria-label="Entwurfsname"
                  defaultValue={root.name}
                  maxLength={80}
                  onBlur={(e) =>
                    e.target.value.trim() &&
                    update({ ...root, name: e.target.value.trim() })
                  }
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                />
                {all.slice(0,5).map((v, i) => (
                  <button key={i} onClick={() => activate(entries[i].id)}>
                    {v.name}
                    {idx === i && <Check />}
                  </button>
                ))}
                <button
                  onClick={() =>
                    addPlan({
                      ...root,
                      name: root.name.slice(0, 22) + " Kopie",
                    })
                  }
                >
                  <Copy />
                  Entwurf kopieren
                </button>
                {all.length > 1 && (
                  <button
                    onClick={() => {
                      modify(revise(current,{trashed:true}));
                      N("Im Papierkorb der Projektverwaltung.");
                    }}
                  >
                    <Trash2 />
                    In den Papierkorb
                  </button>
                )}
              </>
            ) : (
              <>
                <button onClick={()=>{G("");showPrint(true)}}>
                  <FileText/>PDF exportieren · A3
                </button>
                <button
                  onClick={async () => {
                    G("");
                    try{await (await import("./files")).json(root)}catch{N("Export fehlgeschlagen. Bitte die Planvorlage prüfen.")}
                  }}
                >
                  <FileJson />
                  Projekt exportieren
                </button>
              </>
            )}
            {menu !== "share" && <label className="upload">
              <FileUp />
              <span>Projekt importieren<small>JSON · Tini ZIP · Sweet Home 3D</small></span>
              {fileInput}
            </label>}
          </div>
        </>
      )}
      <main>
        {elevation?<Elevation p={p} index={sel.i} edit={s=>{select(s);M(0)}}/>:
        tool==="Grundform"?<StartProject edit={p} close={closeMap} apply={n=>{save(n);closeMap()}}/>:
        tool==="WLAN"?<WifiPlanner plan={p} rs={rs} save={save} close={closeMap}/>:
        tool==="Lageplan"?<PlotEditor initialIndex={annexIndex} p={p} save={save} close={closeMap}/>:<>
        {mode===0&&(
            <div className="rail float">
              {tools.map(([t,Icon]) => {
                return (
                  <button
                    title={t === "Zone" ? "Raumgrenze ohne Wand" : t}
                    key={t}
                    className={(multi?t==="Mehrfach":tool===t) || (t==="Messen"&&tool==="Hinweis") || (t === "Elektro" && (tool.startsWith("@") || tool === "Rahmen" || tool === "Deckenlicht")) ? "active" : ""}
                    onClick={() => t==="Mehrfach"?toggleMulti():setTool(t)}
                  >
                    <Icon />
                    {t}
                  </button>
                );
              })}
            </div>
        )}
        {mode===0 ? <Canvas key={current.id+":"+active+whole} picker={buildingPicker} addBuilding={()=>{setTool("Lageplan");chooseAnnex(-1)}} openAnnex={focusBuilding} view={views.plan} {...props} show={show} setShow={setShow}/> :
          <Suspense fallback={<p>3D wird geladen …</p>}>
            <Scene picker={buildingPicker} memory={views.scene} selectItem={i=>{
              const m={type:"items" as const,i},group=batch(p,[m]);
              select(group?.members&&group.members.length>1?group:m);
            }} key={current.id+":"+active} p={p} rs={rs} save={save} show={show} setShow={setShow}
              doorsOpen={doorsOpen} setDoorsOpen={setDoorsOpen}
              walk={mode===2}/>
          </Suspense>}
        {side && <Side {...props} openElevation={()=>T("Wandansicht")} close={() => D(false)} />}
        </>}
      </main>
      {failure&&<div role="alert" className="storageError">Nicht gespeichert. {temporary?"Lokale Projekte konnten nicht geladen werden.":"Speicherfehler oder gleichzeitige Bearbeitung."} Bitte als JSON sichern und neu laden.</div>}
      {printOpen&&<PdfExport p={root} rs={rooms(root)} close={()=>showPrint(false)}/>}
      {wizard&&<StartProject templates={templates} close={()=>start(false)}
        upload={fileInput}
        apply={plan=>{start(false);addPlan(plan)}}/>}
      {gallery&&<Gallery newProject={newProject} projects={library.projects} current={current} close={()=>showGallery(false)}
        activate={activate} modify={modify} copy={addPlan}
        discard={id=>setLibrary({...library,projects:library.projects.filter(v=>v.id!==id)})}/>}
      {home&&<Suspense fallback={<div className="toast">Import wird vorbereitet …</div>}>
        <ImportHome home={home} blank={blank} close={()=>review(undefined)} add={addPlan}/>
      </Suspense>}
      {msg && <div className="toast">{msg}</div>}
    </>
  );
}
const root=createRoot(document.getElementById("root")!);
root.render(<p>Projekte werden geladen …</p>);
loadLibrary().then(initial=>root.render(<App initial={initial} temporary={false}/>)).catch(()=>{
  const row=createProject(garden);
  root.render(<App initial={{projects:[row],active:row.id}} temporary/>);
});
