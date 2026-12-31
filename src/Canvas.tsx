import {editWall,moveWall,snapDimension,followGeometry} from "./geometryEdit";
import {inside} from "./outline";
import {slab} from "./slab";
import {Underlay} from "./Blueprint";
import {allMembers,batch,entity,same,translate} from "./Editing";
import type {Member} from "./Drawing";
import { snapDevice } from "./mounting";
import {LayerControl, deviceLayer, type LayerProps} from "./Layers";
import { bounds, deckFor, span, unitAt, unitPosition } from "./deck";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Drawing, Dim, green, type Sel } from "./Drawing";
import { exteriorCount, tvStand,
  clamp,
  dist,
  item,
  len,
  project,
  type ElectricalKind,
  type Frame,
  type Plan,
  type Point,
} from "./model";
import { contains, type Room } from "./rooms";
import {SitePlan,siteFrame} from "./SitePlan";
import { Minus, Plus, Maximize, Magnet, House, Trees } from "lucide-react";
export type Props = {
  multi:boolean; toggleMulti:()=>void;
  frameConfig: Frame;
  placementHeight?: number;
  configure: (frame: Frame) => void;

  p: Plan;
  rs: Room[];
  sel?: Sel;
  select: (s?: Sel) => void;
  save: (p: Plan) => boolean;
  tool: string;
  setTool: (s: string, placementHeight?: number) => void;
  notify: (s: string) => void;
};
type Drag = { annex?:number; rect?:boolean; outdoor?: boolean; deck?: boolean; start: Point; screen: Point; s?: Sel; end?: string; pan: Point };
export type PlanView={site:boolean;zoom:number;pan:Point;snap:boolean};
export function Canvas({
  view,openAnnex,picker,addBuilding,
  multi,toggleMulti,frameConfig,
  placementHeight,
  show,setShow,
  p,
  rs,
  sel,
  select,
  save,
  tool,
  setTool,
  notify,
}: Props & LayerProps & {view:PlanView;picker:React.ReactNode;addBuilding:()=>void;openAnnex:(i:number,site?:boolean)=>void}) {
  const {W,H}=slab(p);
  const svg = useRef<SVGSVGElement>(null),
    drag = useRef<Drag | null>(null),
    touch = useRef(new Map<number, Point>());
  const [site,setSite]=useState(view.site),
    [zoom, Z] = useState(view.zoom),
    [pan, P] = useState(view.pan),
    [preview, V] = useState<Plan>(),
    [a, A] = useState<Point>(),
    [b, B] = useState<Point>(),
    [snap, S] = useState(view.snap);
  useEffect(()=>{Object.assign(view,{site,zoom,pan,snap})},[view,site,zoom,pan,snap]);
  const pinch=useRef<{center:Point;distance:number;scale:number;pan:Point;zoom:number}|null>(null);
  const pending=useRef<Point|null>(null);
  const firstTap=useRef(false);
  const center=([a,b]:Point[])=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  function focus(old:Point,current:Point,scale:number,z:number,base:Point,next:number){
    const bounds=svg.current!.getBoundingClientRect();
    const cx=bounds.left+bounds.width/2,cy=bounds.top+bounds.height/2;
    Z(next);
    P({x:base.x+((current.x-cx)*z/next-(old.x-cx))/scale,
       y:base.y+((current.y-cy)*z/next-(old.y-cy))/scale});
  }
  const [rect,box]=useState<{a:Point;b:Point}>();
  const placing = tool.startsWith("@");
  useEffect(() => {
    const pt=sel?.type==="electrical"?p.electrical?.[sel.i]:undefined;
    const layer=pt?deviceLayer(pt):tool==="Deckenlicht"||tool==="@Deckenleuchte"||tool==="@Wandleuchte"?"Leuchten":
      placing||tool==="Elektro"?"Elektroplan":tool==="Tür"?"Türen":tool.startsWith("+")?"Möbel":undefined;
    if(layer)setShow(prev=>prev[layer]?prev:{...prev,[layer]:true});
  }, [tool, sel?.type]);
  useEffect(() => {
    A(undefined);
    B(undefined);
    if(tool==="Messen"||tool==="Hinweis")setShow(s=>({...s,Markierungen:true}));
  }, [tool]);
  const deck = deckFor(p), house = bounds(p,deck,p.outdoor);
  const frame=site?siteFrame(p,house):house;
  function fitView(whole:boolean){
    setSite(whole);
    Z(1);
    P({x:0,y:0});
  }
  const vw = (frame.width + 276) / zoom, vh = (frame.height + (p.buildingId?438:326)) / zoom;
  const line = ["Wand", "Messen", "Hinweis", "Zone"].includes(tool);
  const round = (n: number) => Math.round(n / (snap ? 5 : 1)) * (snap ? 5 : 1);
  function pos(e: PointerEvent) {
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.current!.getScreenCTM()!.inverse(),
    );
    return { x: q.x, y: q.y };
  }
  function fit(q: Point, from?: Point, moving = -1) {
    if(tool==="Messen"||tool==="Hinweis"){
      const pt={x:clamp(round(q.x),-1000,W+1000),y:clamp(round(q.y),-1000,H+1000)};
      if(snap&&from){
        if(Math.abs(q.x-from.x)<8)pt.x=from.x;
        if(Math.abs(q.y-from.y)<8)pt.y=from.y;
      }
      return snap&&tool==="Messen"?snapDimension(p,pt)??pt:pt;
    }
    let x = round(q.x),
      y = round(q.y);
    if (snap) {
      const targets = p.walls.filter((v, i) => i !== moving && (!v.zone || tool === "Zone" || tool === "Messen"));
      const corner = targets.slice(p.outline?0:4).flatMap(v => [v, v.end])
        .filter(pt => dist(q, pt) <= 14)
        .sort((a, b) => dist(q, a) - dist(q, b))[0];
      if (corner) return { x: corner.x, y: corner.y };
      if (from && Math.abs(q.x - from.x) < 14) x = from.x;
      if (from && Math.abs(q.y - from.y) < 14) y = from.y;
      const near = targets
        .map((v) => project(v, { x, y }))
        .sort((a, b) => a.d - b.d)[0];
      if (near.d < 20) return {
        x: clamp(+near.x.toFixed(6), 0, W),
        y: clamp(+near.y.toFixed(6), 0, H),
      };
    }
    return { x: clamp(x, 16, W - 16), y: clamp(y, 16, H - 16) };
  }
  const fitFree=(q:Point)=>({x:round(q.x),y:round(q.y)});
  const screen = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
  function place(kind: string, q: Point) {
    const f = item(kind, clamp(round(q.x),0,W), clamp(round(q.y),0,H));
    const stand = tvStand(p.items,f);
    if (stand) Object.assign(f,{x:stand.x,y:stand.y,r:stand.r});
    if(p.outline&&!inside(p.outline,f))return notify("Bitte innerhalb des Hauses platzieren.");
    if(save({ ...p, items: [...p.items, f] }))select({ type: "items", i: p.items.length });
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    const el = e.target as Element;
    svg.current!.setPointerCapture(e.pointerId);
    touch.current.set(e.pointerId, screen(e));
    if (touch.current.size > 1) {
      const pair=[...touch.current.values()];
      if(pair.length===2)pinch.current={center:center(pair),distance:Math.max(1,dist(pair[0],pair[1])),scale:svg.current!.getScreenCTM()!.a,pan,zoom};
      pending.current=null;
      if(firstTap.current){A(undefined);B(undefined)}
      drag.current = null;
      V(undefined);box(undefined);
      return;
    }
    const q = pos(e),
      hit = el.closest("[data-hit]")?.getAttribute("data-hit")?.split(" "),
      end = el.getAttribute("data-end") ?? undefined;
    let s:Sel|undefined = end
      ? sel
      : hit
        ? { type: hit[0] as Sel["type"], i: +hit[1] }
        : undefined;
    if(tool==="Vorlage bewegen"){drag.current={start:q,screen:screen(e),pan};return}
    const annex=el.closest("[data-annex]");
    if(annex&&(tool==="Auswahl"||tool==="Haus & Grundstück")&&!multi&&!e.shiftKey){
      drag.current={start:q,screen:screen(e),pan,annex:Number(annex.getAttribute("data-annex"))};
      return;
    }
    if(tool==="Auswahl"&&!end){
      const m=s&&(s.type==="items"||s.type==="electrical")?s as Member:undefined;
      const selected=sel?.members??(sel&&(sel.type==="items"||sel.type==="electrical")?[sel as Member]:[]);
      if(m){
        const full=batch(p,[m])!,present=selected.some(v=>same(v,m));
        if(e.shiftKey||multi){
          if(!present||e.shiftKey){
            select(batch(p,present?selected.filter(v=>!full.members!.some(a=>same(a,v))):[...selected,m]));
            return;
          }
        }
        if(present&&sel?.members)s=sel;
        else if(full.members!.length>1)s=full;
      }else if(multi||e.shiftKey){
        drag.current={start:q,screen:screen(e),pan,rect:true};
        box({a:q,b:q});return;
      }
    }
    firstTap.current=line&&!a;
    if(placing||tool==="Tür"||tool==="Fenster"||tool.startsWith("+")){
      pending.current=q;
      return;
    }
    if (el.closest("[data-outdoor]") && !line && tool !== "Hand") {
      drag.current = { start: q, screen: screen(e), outdoor: true, pan };
      return;
    }
    if (el.closest("[data-deck]") && (tool === "Auswahl" || tool === "Terrasse")) {
      drag.current = { start: q, screen: screen(e), deck: true, pan };
      return;
    }
    if (line) {
      if (!a) {
        A(fit(q));
        B(fit(q));
      }
    } else if (tool !== "Hand" && innerWidth > 1050 && e.pointerType!=="touch") select(s);
    drag.current = { start: q, screen: screen(e), s, end, pan };
  }
  function placeAt(q:Point){
    if(tool.startsWith("+"))return place(tool.slice(1),q);
    if (placing) {
      const outside = tool === "@Außensteckdose";
      if (!outside && (q.x < 0 || q.x > W || q.y < 0 || q.y > H)) return notify("Bitte innerhalb des Hauses platzieren.");
      const points = p.electrical ?? [];
      if (points.length >= 500) return notify("Maximale Anzahl erreicht.");
      const point = { kind: tool.slice(1) as ElectricalKind, height: placementHeight,
        frame: tool === "@Kombirahmen" ? frameConfig : undefined, x: clamp(round(q.x), 0, W), y: clamp(round(q.y), 0, H), note: "" };
      if (outside || snap) snapDevice(p, point);
      if(p.outline&&!inside(p.outline,point))return notify("Bitte innerhalb des Hauses platzieren.");
      if(!save({ ...p, electrical: [...points, point] }))return;
      select({ type: "electrical", i: points.length });
      return;
    }
    const near = p.walls
      .map((v, wall) => ({ ...project(v, q), wall }))
      .filter((n) => !p.walls[n.wall].zone)
      .sort((a, b) => a.d - b.d)[0];
    if (near.d > 45) return notify("Bitte direkt auf eine Wand tippen.");
    const door = tool === "Tür",
      w = door ? 90 : 110;
    if(save({
      ...p,
      openings: [
        ...p.openings,
        {
          wall: near.wall,
          at: clamp(round(near.at),w/2,len(p.walls[near.wall])-w/2),
          door,
          w,
          h: door ? 211 : 125,
          s: door ? 0 : 90,
        },
      ],
    }))select({type:"openings",i:p.openings.length});
  }
  function move(e: PointerEvent) {
    const ts = touch.current;
    if (ts.has(e.pointerId)) {
      ts.set(e.pointerId, screen(e));
      if(ts.size>1){
        const g=pinch.current,points=[...ts.values()];
        if(g&&points.length===2)focus(g.center,center(points),g.scale,g.zoom,g.pan,
          clamp(g.zoom*dist(points[0],points[1])/g.distance,.45,5));
        return;
      }
    }
    const q = pos(e),
      d = drag.current;
    if (!d) return;
    if(d.rect){box({a:d.start,b:q});return}
    if(tool==="Vorlage bewegen"&&p.reference){
      const r=p.reference;
      V({...p,reference:{...r,x:clamp(r.x+q.x-d.start.x,-50000,50000),y:clamp(r.y+q.y-d.start.y,-50000,50000)}});
      return;
    }
    if (line) {
      B(fit(q, a));
      return;
    }
    const { s, start, end } = d;
    if (d.outdoor && p.outdoor) {
      const center = unitPosition(p,p.outdoor);
      V({ ...p, outdoor: unitAt(p,p.outdoor, round(center.x + q.x - start.x), round(center.y + q.y - start.y)) });
      return;
    }
    if (d.deck) {
      const axis=p.walls[deck.side],a=Math.atan2(axis.end.y-axis.y,axis.end.x-axis.x);
      const delta = p.outline?(q.x-start.x)*Math.cos(a)+(q.y-start.y)*Math.sin(a):deck.side % 2 ? q.y - start.y : q.x - start.x;
      const offset = clamp(round(deck.offset + delta), 0, span(p,deck.side) - deck.width);
      V({ ...p, deck: { ...deck, offset } });
      return;
    }
    if (
      !s ||
      tool === "Hand" ||
      (s.type === "rooms" && !(show.Raumnamen && dist(rs[s.i], start) < 60))
    ) {
      const k = svg.current!.getScreenCTM()!.a;
      P({
        x: d.pan.x + (e.clientX - d.screen.x) / k,
        y: d.pan.y + (e.clientY - d.screen.y) / k,
      });
      return;
    }
    if (dist(d.screen, screen(e)) < 4) return;
    if(s.members?.length){
      V(translate(p,s.members,{x:round(q.x-start.x),y:round(q.y-start.y)}));return;
    }
    const n = structuredClone(p),
      i = s.i;
    const shift = (v: Point) => ({
      x: clamp(round(v.x + q.x - start.x), 16, W - 16),
      y: clamp(round(v.y + q.y - start.y), 16, H - 16),
    });
    if(s.type==="marks"){
      const mark=n.marks![i];
      const target=fitFree(q);
      const pt=snap&&!mark.free&&mark.text==null?snapDimension(p,target)??target:target;
      if(end==="1")mark.end=pt;
      else if(end==="0")Object.assign(mark,pt);
      else for(const pt of [mark,mark.end]){
        pt.x+=round(q.x-start.x);pt.y+=round(q.y-start.y);
      }
    }
    if (s.type === "electrical") {
      const pt = n.electrical![i];
      pt.x = clamp(round(pt.x + q.x - start.x), 0, W);
      pt.y = clamp(round(pt.y + q.y - start.y), 0, H);
      if (snap || pt.kind === "Außensteckdose") snapDevice(p, pt);
    }
    if (s.type === "items") {
      const moved=n.items[i];
      Object.assign(moved,shift(p.items[i]));
      const support=tvStand(p.items,moved);
      if (support && snap) Object.assign(moved,{x:support.x,y:support.y,r:support.r});
      if (moved.kind==="Sideboard") p.items.forEach((f,j)=>{
        if (tvStand(p.items,f) === p.items[i]) Object.assign(n.items[j],{x:moved.x,y:moved.y,r:moved.r});
      });
    }
    if (s.type === "rooms") {
      const r = rs[i];
      const pt = shift(r);
      if (contains(r.poly, pt)) {
        if (r.id >= 0) Object.assign(n.labels[r.id], pt);
        else n.labels.push({ ...pt, name: r.name, floor: r.floor });
      }
    }
    if (s.type === "openings") {
      const o = n.openings[i];
      o.at = clamp(
        round(project(n.walls[o.wall], q).at),
        o.w / 2,
        len(n.walls[o.wall]) - o.w / 2,
      );
    }
    if (s.type === "walls" && i >= exteriorCount(p)) {
      const v=p.walls[i];
      let next;
      if(end){
        const base=end==="1"?v:v.end;
        let pt=fit(q,base,i);
        if(v.locked){
          const sign=end==="1"?1:-1,dx=sign*(v.end.x-v.x)/len(v),dy=sign*(v.end.y-v.y)/len(v);
          const length=Math.max(10,round((pt.x-base.x)*dx+(pt.y-base.y)*dy));
          pt={x:base.x+dx*length,y:base.y+dy*length};
        }
        next=end==="1"?{...v,end:pt}:{...v,...pt};
      }else next=moveWall(v,{x:v.x===v.end.x||v.y!==v.end.y?round(q.x-start.x):0,
        y:v.y===v.end.y||v.x!==v.end.x?round(q.y-start.y):0});
      V(editWall(p,i,next));return;
    }
    V(n);
  }
  function up(e: PointerEvent) {
    touch.current.delete(e.pointerId);
    if(pinch.current){if(!touch.current.size)pinch.current=null;return}
    if(pending.current){
      const q=pending.current;pending.current=null;
      placeAt(q);return;
    }
    if (!drag.current) return;
    if(drag.current.annex!==undefined){
      if(dist(drag.current.screen,screen(e))<4)openAnnex(drag.current.annex);
      drag.current=null;
      return;
    }
    if(drag.current.rect){
      const a=drag.current.start,b=pos(e);
      const hits=allMembers(p).filter(m=>{
        const pt=entity(p,m);
        return (m.type==="items"?show.Möbel:show[deviceLayer(p.electrical![m.i])])&&(pt.x-a.x)*(pt.x-b.x)<=0&&(pt.y-a.y)*(pt.y-b.y)<=0;
      });
      select(batch(p,[...(e.shiftKey?sel?.members??[]:[]),...hits]));
      box(undefined);drag.current=null;return;
    }
    if(tool==="Vorlage bewegen"){
      if(preview)save(preview);
      V(undefined);drag.current=null;return;
    }
    if (drag.current.deck || drag.current.outdoor) {
      if (preview && dist(drag.current.screen, screen(e)) >= 4) save(preview);
      else setTool(drag.current.outdoor ? "Außengerät" : "Terrasse");
      V(undefined);
      drag.current = null;
      return;
    }
    if (
      (innerWidth <= 1050 || e.pointerType==="touch") &&
      !line &&
      tool !== "Hand" &&
      dist(drag.current.screen, screen(e)) < 4
    )
      select(drag.current.s);
    if(multi&&drag.current.s?.members&&!preview){
      const at=pos(e),hit=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-hit]")?.getAttribute("data-hit");
      const m=drag.current.s.members.find(v=>hit===v.type+" "+v.i);
      if(m&&dist(at,drag.current.start)<5){
        const group=batch(p,[m])!.members!;
        select(batch(p,drag.current.s.members.filter(v=>!group.some(a=>same(a,v)))));
      }
    }
    drag.current = null;
    if (line && a) {
      const end = fit(pos(e), a);
      B(end);
      if((tool==="Messen"||tool==="Hinweis")&&dist(a,end)>=1){
        const marks=p.marks??[];
        if(marks.length>=300)return notify("Maximal 300 Markierungen.");
        if(save({...p,marks:[...marks,{...a,end,offset:0,print:true,text:tool==="Hinweis"?"Hinweis":undefined}]}))select({type:"marks",i:marks.length});
        A(undefined);B(undefined);
      }else if (dist(a, end) >= 10 && !["Messen","Hinweis"].includes(tool)) {
        if(save({
          ...p,
          walls: [...p.walls, { ...a, end, t: 12, zone: tool === "Zone" }],
        }))select({type:"walls",i:p.walls.length});
        A(undefined);
        B(undefined);
      }
    } else if (preview) {
      save(preview);
      V(undefined);
    }
  }
  return (
    <div
      className={site?"canvas wholeSite":"canvas"}
      onWheel={e=>{
        if(e.target instanceof Element && e.target.closest(".layers"))return;
        const pt={x:e.clientX,y:e.clientY};
        focus(pt,pt,svg.current!.getScreenCTM()!.a,zoom,pan,clamp(zoom*Math.exp(-e.deltaY*.001),.45,5));
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const kind = e.dataTransfer.getData("tini");
        if (kind) place(kind, pos(e as unknown as PointerEvent));
      }}
    >
      <svg
        ref={svg}
        className={"plan " + (line || placing ? "cross" : "")}
        viewBox={`${frame.left + (frame.width - vw) / 2 - pan.x} ${frame.top + (frame.height - vh) / 2 - pan.y} ${vw} ${vh}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={(e) => {
          pending.current=null;pinch.current=null;
          box(undefined);touch.current.delete(e.pointerId);
          drag.current = null;
          V(undefined);
        }}
      >
        {site&&<SitePlan electric={show.Elektroplan} lamps={show.Leuchten} p={p} dims={show.Maße} names={show.Raumnamen} furniture={show.Möbel} doors={show.Türen}/>}
        <Drawing
          p={preview?followGeometry(p,preview):p}
          annotations={show.Markierungen}
          underlay={p.reference&&!p.reference.hidden?<Underlay r={preview?.reference??p.reference}/>:undefined}
          deckSelected={tool === "Terrasse"}
          unitSelected={tool === "Außengerät"}
          rs={
            preview
              ? rs.map((r) =>
                  r.id >= 0 ? { ...r, ...preview.labels[r.id] } : r,
                )
              : rs
          }
          sel={sel}
          dims={show.Maße}
          inside={show.Innenmaße}
          electric={show.Elektroplan} lamps={show.Leuchten} doors={show.Türen}
          zoom={zoom} overview={site}
          names={show.Raumnamen}
          furn={show.Möbel}
        />
        {rect&&<rect x={Math.min(rect.a.x,rect.b.x)} y={Math.min(rect.a.y,rect.b.y)}
          width={Math.abs(rect.a.x-rect.b.x)} height={Math.abs(rect.a.y-rect.b.y)}
          stroke={green} strokeWidth="3" fill={green} fillOpacity=".14" strokeDasharray="9 5"/>}
        {line && a && b && (
          <g stroke={green}>
            <circle cx={a.x} cy={a.y} r="9" fill={green} />
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth="8" />
            <Dim a={a} b={b} />
          </g>
        )}
      </svg>
      <div
        className="north"
        style={{ transform: "rotate(" + p.north + "deg)" }}
      >
        N
        <svg width="26" height="31" viewBox="0 0 26 31">
          <path
            d="M13 1L24 29L13 23L2 29Z"
            fill="white"
            stroke="currentColor"
          />
          <path d="M13 1L13 23L2 29Z" fill="currentColor" />
        </svg>
      </div>
      <div className="planScope float" role="group" aria-label="Planausschnitt">
        <button aria-pressed={site} title="Ganzes Grundstück anzeigen" aria-label="Grundstück" onClick={()=>p.buildingId?openAnnex(-1,true):fitView(true)}>
          <Trees/><span>Grundstück</span>
        </button>
        <button aria-pressed={!site&&!p.buildingId} title="Haupthaus fokussieren" aria-label="Haupthaus" onClick={()=>p.buildingId?openAnnex(-1,false):fitView(false)}>
          <House/><span>Haupthaus</span>
        </button>
        {picker}
        <button title="Gebäude hinzufügen" aria-label="Gebäude hinzufügen" onClick={addBuilding}><Plus/><span>Gebäude</span></button>
      </div>
      <div className="zoom float">
        <button
          title="Verkleinern"
          onClick={() => Z(Math.max(0.45, zoom / 1.2))}
        >
          <Minus />
        </button>
        {Math.round(zoom * 100)} %
        <button title="Vergrößern" onClick={() => Z(Math.min(5, zoom * 1.2))}>
          <Plus />
        </button>
        <i />
        <button
          title="Einpassen"
          onClick={() => fitView(site)}
        >
          <Maximize />
        </button>
      </div>
      <div className="layer float">
        <button
          className={snap ? "tint" : ""}
          onClick={() => S(!snap)}
          aria-label="Einrasten" title="Einrasten · 5-cm-Raster, Wandenden, Elektrogeräte an Wänden und TV auf Sideboard"
          aria-pressed={snap}
        >
          <Magnet />
        </button>
        <LayerControl show={show} setShow={setShow}/>
      </div>
      {multi&&<button className="hint" onClick={toggleMulti}>Antippen oder Rahmen ziehen · Fertig</button>}
      {tool !== "Auswahl" &&
        tool !== "Hand" &&
        tool !== "Haus" && tool !== "Sonnenstand" && tool !== "Planvorlage" &&
        tool !== "Terrasse" && tool !== "Außengerät" && tool !== "Deckenlicht" &&
        tool !== "Möbel" && tool !== "Elektro" && tool !== "Rahmen" && !["Haus & Grundstück","Licht & Schatten","Sonnenschutz"].includes(tool) && (
          <button
            className="hint"
            onClick={() => {
              setTool(tool==="Vorlage bewegen"?"Planvorlage":"Auswahl");
              A(undefined);
            }}
          >
            {tool==="Vorlage bewegen"?"Vorlage ziehen · Fixieren":line
              ? tool === "Zone"
                ? "Raumgrenze ohne Wand zeichnen"
                : "Start- und Endpunkt setzen"
              : placing || tool.startsWith("+")
                ? tool.slice(1) + " platzieren"
                : "Wand auswählen"}
            　×
          </button>
        )}
    </div>
  );
}
