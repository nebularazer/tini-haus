import {template} from "./buildings";
import {rectangle as slabRect} from "./outline";
import {slab} from "./slab";
import {useRef, useState, type PointerEvent} from "react";
import {AnnexPlan,Gap} from "./AnnexPlan";
import {driveway,frontage,measureAnnex,newAnnex,walkway,type Annex} from "./annex";
import {Pencil, Plus, Undo2, Warehouse, Trash2, Check} from "lucide-react";
import {areaOf, outside, parcel, validParcel} from "./parcel";
import { exteriorCount, clamp,dist,fmt,type Plan,type Point} from "./model";
import {deckFurniture,deckFor,deckRect,unitPosition} from "./deck";
import type {Props} from "./Canvas";

import {SidebarHeading} from "./SidebarHeading";
export function PlotEditor({initialIndex,p,save,close}:Pick<Props,"p"|"save">&{close:()=>void;initialIndex:number}) {
  const drag=useRef<{i:number,start:Point,at:Point}|null>(null);

  const {W,H}=slab(p);
  const [buildings,setBuildings]=useState(p.annexes??[]);
  const [index,choose]=useState(initialIndex);
  const building=buildings[index];
  function update(i:number,values:Partial<Annex>){
    setBuildings(list=>list.map((b,j)=>j===i?{...b,...values}:b));
  }
  const [outline,setOutline]=useState(p.boundary);
  const [width,setWidth]=useState(p.plot), [size,setSize]=useState(clamp(p.area??800,100,5000));
  const [north,orient]=useState((p.north+90+(p.turn??0))%360);
  const points=outline??parcel({...p,boundary:undefined,plot:width,area:size});
  function rectangle(w:number,a:number) {
    setOutline(undefined); pick(0); setWidth(w); setSize(a);
    fit(Math.max(14,w/2,a/w/2,Math.abs(center.x)+5,Math.abs(center.y)+8)+4);
  }
  function dimension(label:string,value:number,min:number,max:number,apply:(n:number)=>void) {
    return <label>{label}<input type="number" key={value} min={min} max={max} step=".01"
      defaultValue={value} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}
      onBlur={e=>{
        const n=e.target.valueAsNumber;
        e.target.value=String(value);
        if(Number.isFinite(n)&&n!==value)apply(clamp(n,min,max));
      }}/></label>;
  }
  const [drawing,draw]=useState(false), [selected,pick]=useState(0);
  const [center,move]=useState({x:-p.side,y:p.offset}), [turn,rotate]=useState(p.turn??0);
  const [extent,fit]=useState(()=>Math.max(14,...points.flatMap(q=>[Math.abs(q.x),Math.abs(q.y)]),
    Math.abs(p.offset)+8,Math.abs(p.side)+5)+4);
  const good=validParcel(points), area=areaOf(points);
  const next:Plan={...p,annexes:buildings.length?buildings:undefined,offset:center.y,side:-center.x,boundary:outline,plot:width,turn,area:outline?+area.toFixed(2):size,
    north:(north-90-turn+720)%360};
  const escaped=good && outside(next,points);
  const deck=deckFor(p), terrace=deckRect(p,deck), unit=p.outdoor, u=unit && unitPosition(p,unit);
  const path=good&&!drawing&&buildings.length?walkway(next):undefined;
  const street=good?frontage(points):null;
  const reports=good&&!drawing?buildings.map(b=>measureAnnex(next,b)):[];
  const report=reports[index];
  function add(kind:Annex["kind"],variant=""){
    const b=newAnnex(next,kind);
    if(variant==="Einzelgarage"){b.storage=0;b.depth=6}
    if(variant==="Doppelgarage"){b.width=6.5;b.gate=5.5;b.depth=6;b.storage=0}
    if(variant==="Gartenhaus"){
      b.building=template(b,crypto.randomUUID(),"Gartenhaus");
      b.building.labels[0].name="Gartenhaus";
      b.building.roof="Satteldach";
    }
    if(variant==="Leere Bodenplatte"){
      b.building=template(b,crypto.randomUUID(),"Nebengebäude");
      Object.assign(b.building,{labels:[],openings:[],electrical:[],roof:"Ohne Dach"});
    }
    setBuildings([...buildings,b]);choose(buildings.length);
    fit(Math.max(extent,Math.abs(b.x)+b.width/2+2,Math.abs(b.y)+b.depth/2+2));
  }
  function focus(i:number){
    choose(i);
    const b=buildings[i];
    if(b)fit(Math.max(extent,Math.abs(b.x)+2,Math.abs(b.y)+2));
  }
  const text=extent*.058, radius=extent*.039;
  function setCorner(i:number,pt:Point) {
    setOutline(points.map((q,j)=>i===j?pt:q));
  }
  function position(e:PointerEvent<SVGSVGElement>) {
    return new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
  }
  const snap=(n:number)=>clamp(Math.round(n*10)/10,-300,300);
  function down(e:PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary) return;
    const q=position(e), hit=(e.target as Element).closest("[data-corner],[data-house],[data-annex]");
    if (drawing) {
      if (points.length>=3 && hit?.getAttribute("data-corner")==="0" && good) { draw(false); return; }
      if(points.length<64) {pick(points.length);setOutline([...points,{x:snap(q.x),y:snap(q.y)}]);}
    } else if(hit) {
      const j=hit.getAttribute("data-annex");
      const i=j===null?Number(hit.getAttribute("data-corner")??-1):-2-Number(j);
      choose(i<=-2?-2-i:-1);
      if(i>=0) pick(i);
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current={i,start:q,at:i<=-2?buildings[-2-i]:i<0?center:points[i]};
    }
  }
  function edit(e:PointerEvent<SVGSVGElement>) {
    if(!drag.current || !e.isPrimary) return;
    const {i,start,at}=drag.current, pt=position(e);
    const q={x:snap(at.x+pt.x-start.x),y:snap(at.y+pt.y-start.y)};
    if(i<=-2)update(-2-i,q);
    else if(i<0)move(q);else setCorner(i,q);
  }
  function coords(q:Point, change:(v:Point)=>void, label:string) {
    return <div className="plotXY">{(["x","y"] as const).map(k=><label key={k}>{k.toUpperCase()} (m)
      <input type="number" step=".01" aria-label={label+" "+k.toUpperCase()} key={q[k]}
        defaultValue={+q[k].toFixed(3)} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}
        onBlur={e=>{const n=e.target.valueAsNumber;e.target.value=String(q[k]);
          if(Number.isFinite(n))change({...q,[k]:clamp(n,-300,300)})}}/></label>)}</div>;
  }
  const corner=points[selected], after=points[(selected+1)%points.length];
  return <div className="plotBody mapWorkspace">
      <svg className="parcel" viewBox={[-extent,-extent,2*extent,2*extent].join(" ")}
        onPointerDown={down} onPointerMove={edit} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>
        <defs><pattern id="landGrid" width="1" height="1" patternUnits="userSpaceOnUse">
          <path d="M1 0H0V1" fill="none" stroke="#718a77" strokeWidth=".025" opacity=".5"/></pattern></defs>
        <rect x={-2*extent} y={-extent} width={4*extent} height={extent*2} fill="url(#landGrid)"/>
        {street && !drawing && <g pointerEvents="none" transform={`translate(${street.x} ${street.y}) rotate(${street.turn})`}>
          <rect x={-2*extent} y=".15" width={4*extent} height={6.5} fill="#959a94"/>
          <text x="0" y="2" textAnchor="middle" fill="white" fontSize={text}>Straße</text>
        </g>}
        <path d={points.length?"M"+points.map(q=>q.x+","+q.y).join("L")+(drawing?"":"Z"):""}
          fill={drawing?"none":"#b9d1a1"} fillOpacity=".56" stroke={good||drawing?"#436c4e":"#ae422f"}
          strokeWidth={extent*.006} strokeDasharray={drawing?".3 .2":undefined}/>
        {good&&!drawing&&buildings.map((b,i)=><polygon key={i} points={driveway(next,b).map(q=>q.x+","+q.y).join(" ")} fill="#d4d0c4"/>)}
        <g transform={`translate(${center.x} ${center.y}) rotate(${90+turn}) scale(.01) translate(${-W/2} ${-H/2})`}
          data-house="" cursor="move" opacity={drawing ? .35 : 1}>
          {path&&<rect x={path.start} y={H} width={path.end-path.start} height="150" fill="#d4d0c4"/>}
          {deck.enabled && <rect transform={`rotate(${terrace.rotation} ${terrace.x+terrace.w/2} ${terrace.y+terrace.h/2})`} x={terrace.x} y={terrace.y} width={terrace.w} height={terrace.h} fill="#d2a577" stroke="#936537" strokeWidth={6}/>}
          {deckFurniture(p,deck).map((f,i)=><rect key={i} width={f.w} height={f.d}
            transform={`translate(${f.x} ${f.y}) rotate(${f.r})`} rx={f.kind==="Pflanze"?30:5}
            x={-f.w/2} y={-f.d/2} fill={f.kind==="Pflanze"?"#66824b":"#fdf5e5"} stroke="#997548" strokeWidth="3"/>)}
          {unit && u && <rect transform={`translate(${u.x} ${u.y}) rotate(${u.rotation})`} x={-unit.width/2} y={-unit.depth/2} width={unit.width} height={unit.depth} fill="#54727c"/>}
          <polygon points={(p.outline??slabRect(W,H)).map(q=>q.x+","+q.y).join(" ")} fill={escaped?"#ffd6c9":"#fffaf1"}/>
          {p.walls.map((v,i)=>!v.zone&&<line key={i} x1={v.x} y1={v.y} x2={v.end.x} y2={v.end.y} stroke={escaped?"#ab3a24":"#364940"} strokeWidth={v.t} strokeLinecap={i >= exteriorCount(p) ? "square" : "butt"}/>)}
          {p.openings.map((o,i)=>{const v=p.walls[o.wall],a=Math.atan2(v.end.y-v.y,v.end.x-v.x);
            return <path key={i} transform={`translate(${v.x} ${v.y}) rotate(${a*180/Math.PI})`} d={`M${o.at-o.w/2} 0h${o.w}`} stroke={o.door?"#fffaf1":"#79b3c5"} strokeWidth={v.t+1}/>})}
          {p.labels.map((l,i)=><text key={i} x={l.x} y={l.y} textAnchor="middle" fill="#334239"
            transform={`rotate(-90 ${l.x} ${l.y})`} fontSize={l.name.length>7?32:38}>{l.name}</text>)}
        </g>
        {!drawing&&buildings.map((b,i)=><AnnexPlan key={i} b={b} index={i} selected={i===index} warning={!!reports[i]?.warnings.length}/>)}
        {report&&!report.warnings.length&&<><Gap line={report.building}/><Gap line={report.boundary}/></>}
        {points.map((q,i)=>{
          const b=points[(i+1)%points.length], a=Math.atan2(b.y-q.y,b.x-q.x)*180/Math.PI;
          return <g key={i}>
            {(!drawing || i<points.length-1) && <text pointerEvents="none" transform={`translate(${(q.x+b.x)/2} ${(q.y+b.y)/2}) rotate(${Math.abs(a)>90?a+180:a})`}
              y={-text*.4} textAnchor="middle" fontSize={text} stroke="#fbfcf8" strokeWidth={text*.26} paintOrder="stroke" fill="#254735">{building?"G"+(i+1)+" · ":""}{fmt(dist(q,b))} m</text>}
            <g data-corner={i} cursor="grab">
              <circle cx={q.x} cy={q.y} r={radius} fill="transparent"/>
              <circle cx={q.x} cy={q.y} r={radius*.52} stroke="#265741" strokeWidth={radius*.18} fill={i===selected?"#265741":"white"}/>
            </g>
          </g>})}
        <g transform={`translate(${-extent*.83} ${-extent*.78}) rotate(${north})`} fill="#244a35">
          <text y={-text} transform={`rotate(${-north} 0 ${-text})`} fontSize={text} textAnchor="middle">N</text>
          <path transform={`scale(${text})`} d="M0 -.8L.45 .65 0 .4 -.45 .65Z"/>
        </g>
      </svg>
      <aside className="plotControls">
        <SidebarHeading title="Lageplan" parent="Haus & Grundstück" back={close}/>
        <strong>{good&&!drawing?fmt(area)+" m²":points.length+" Eckpunkte"}</strong>
        <p>Raster 1 m · X nach rechts, Y nach unten. Bezugspunkt ist die Rastermitte.</p>
        <div className="row"><button onClick={()=>fit(extent*.8)} disabled={extent<6}>Vergrößern</button>
          <button onClick={()=>fit(extent*1.25)} disabled={extent>330}>Verkleinern</button></div>
        {!drawing&&<div className="annexTools">
          <h3><Warehouse/>Nebengebäude</h3>
          {buildings.length>0&&<select aria-label="Nebengebäude wählen" value={index} onChange={e=>focus(+e.target.value)}>
            <option value="-1">Haus & Grundstück</option>
            {buildings.map((b,i)=><option key={i} value={i}>{i+1} · {b.building?.name??b.kind} · {fmt(b.width)} × {fmt(b.depth)} m</option>)}
          </select>}
          {!building?<div className="addBuildings">{(["Garage","Carport","Schuppen"] as const).map(kind=>
            <button key={kind} disabled={!good||buildings.length>=16} onClick={()=>add(kind)}><Plus/>{kind}</button>)}
            {["Einzelgarage","Doppelgarage","Gartenhaus","Leere Bodenplatte"].map(v=><button key={v} disabled={!good||buildings.length>=16} onClick={()=>add(v==="Leere Bodenplatte"||v==="Gartenhaus"?"Schuppen":"Garage",v)}><Plus/>{v}</button>)}
            <small>Garage enthält einen HWR. Nach dem Übernehmen im Grundriss das Gebäude antippen und frei ausbauen.</small></div>:
          <div key={index}>
            <p>{building.building?.name??building.kind} · {fmt(building.width)} × {fmt(building.depth)} m. Gebäude ziehen oder Mittelpunkt eingeben.</p>
            {report&&<div className="gapReadout">
              <div className="row">Zum Haus <b>{report.houseText}</b></div>
              <div className="row">Nächste Grenze <b>{report.edgeText}</b></div>
              {!report.warnings.length&&<details><summary>Alle Grenzabstände</summary>
                {report.setbacks.map((d,i)=><div className="row" key={i}>G{i+1}<b>{fmt(d)} m</b></div>)}
              </details>}
            </div>}
            {building.building?<p>Maße, Grundform und Dach im Grundriss unter Hauseinstellungen bearbeiten.</p>:<>
            <div className="plotXY">
              {dimension("Breite (m)",building.width,2.5,15,n=>update(index,{width:n,gate:Math.min(building.gate,n-.4)}))}
              {dimension("Länge (m)",building.depth,building.storage?building.storage+3:3,25,n=>update(index,{depth:n}))}
              {dimension("Höhe (m)",building.height,2.3,5,n=>update(index,{height:n}))}
              {building.kind==="Garage"&&dimension("Torbreite (m)",building.gate,2,building.width-.4,n=>update(index,{gate:n}))}
            </div>
            {building.kind==="Garage"&&<>
              {dimension("HWR 2 / Schuppen (m)",building.storage,0,Math.max(0,building.depth-3),n=>update(index,{storage:n<1.5?0:n}))}
              <small>Stellplatz · {fmt(building.depth-building.storage)} m lang. Abteil ab 1,50 m, 0 m ohne Trennwand.</small>
            </>}
            {building.kind!=="Carport"&&<label>Seitentür{building.storage?"en":""}
              <select value={+building.right} onChange={e=>update(index,{right:!!+e.target.value})}>
                <option value="1">Rechte Seite</option><option value="0">Linke Seite</option>
              </select>
            </label>}
            </>}
            {coords(building,q=>update(index,q),"Nebengebäude")}
            {dimension("Drehung (°)",building.turn,0,359,n=>update(index,{turn:n}))}
            <div className="row">
              <button className="danger" onClick={()=>{setBuildings(buildings.filter((_,i)=>i!==index));choose(-1)}}><Trash2/>Entfernen</button>
              <button className="tint" onClick={()=>choose(-1)}><Check/>Fertig</button>
            </div>
          </div>}
        </div>}
        {building?null:drawing?<><p>Grenze Punkt für Punkt antippen. Zum Abschluss den Startpunkt wählen.</p>
          <button disabled={!points.length} onClick={()=>{pick(Math.max(0,points.length-2));setOutline(points.slice(0,-1))}}><Undo2/>Letzter Punkt</button>
          <button disabled={!good} onClick={()=>draw(false)}>Umriss schließen</button></>:<>
          {outline ? <button className="list" onClick={()=>rectangle(width,clamp(area,100,5000))}>Rechteck verwenden</button> :
            <div className="plotXY">
              {dimension("Fläche (m²)",size,100,5000,n=>rectangle(width,n))}
              {dimension("Breite (m)",width,10,32,n=>rectangle(n,size))}
            </div>}
          <button className="tint" onClick={()=>{setOutline([]);pick(0);draw(true)}}><Pencil/>Neu zeichnen</button>
          {corner && <><h3>Eckpunkt {selected+1} · zum Ändern ziehen</h3>
            {coords(corner,q=>setCorner(selected,q),"Eckpunkt")}
            <div className="row"><button disabled={points.length>=64} onClick={()=>{
              const list=points.slice();list.splice(selected+1,0,{x:(corner.x+after.x)/2,y:(corner.y+after.y)/2});
              setOutline(list);pick(selected+1);
            }}><Plus/>Punkt danach</button>
            <button disabled={points.length<=3} onClick={()=>{setOutline(points.filter((_,i)=>i!==selected));pick(0)}}>Entfernen</button></div></>}
          <label>Norden im Lageplan · {north}°<input aria-label="Norden im Lageplan" type="range" min="0" max="359" value={north} onChange={e=>orient(+e.target.value)}/></label>
          <h3>Bodenplatte · {fmt(W/100)} × {fmt(H/100)} m</h3>
          <p>Haus ziehen oder Mittelpunkt eingeben.</p>
          {coords(center,move,"Haus")}
          <label>Drehung · {turn}°<input type="range" min="0" max="359" value={turn} onChange={e=>rotate(+e.target.value)}/></label>
        </>}
        {!good&&points.length>=3 && <p role="alert">Grenze prüfen. Kanten dürfen sich nicht kreuzen.</p>}
        {reports.map((r,i)=>r.warnings.length?<p role="alert" key={i}>{buildings[i].building?.name??buildings[i].kind} {i+1} · {r.warnings.join(" · ")}</p>:null)}
        {escaped && !drawing && <p role="alert">Bodenplatte ragt über die Grenze hinaus.</p>}
        <button className="active" disabled={!good||drawing} onClick={()=>{save(next);close()}}>Lageplan übernehmen</button>
      </aside>
    </div>
}
