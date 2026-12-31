import {network} from "./wifi";
import {houseRing} from "./annex";
import {housePoint as localPoint} from "./parcel";
import {inside} from "./outline";
import {slab} from "./slab";
import {useMemo,useRef,useState,type PointerEvent} from "react";
import {SidebarHeading} from "./SidebarHeading";
import {X, Plus, WandSparkles, Trash2} from "lucide-react";
import { exteriorCount, clamp,materials,radios,type Electrical,type Plan,type Point} from "./model";
import {accessPoints,bands,bandName,coverage,legend,material,profile,receiver,suggest,supports} from "./wifi";
import {bounds,deckFor} from "./deck";
import {housePoint,parcel} from "./parcel";
import {Drawing} from "./Drawing";
import type {Room} from "./rooms";

export function wifiFrame(p:Plan, garden:boolean){
  const b=bounds(p,deckFor(p));
  const outline=parcel(p).map(pt=>housePoint(p,pt));
  const xs=garden?outline.map(pt=>pt.x):[],ys=garden?outline.map(pt=>pt.y):[];
  const x=Math.min(b.left,...xs)-50,y=Math.min(b.top,...ys)-50;
  return {x,y,w:Math.max(b.right,...xs)+50-x,h:Math.max(b.bottom,...ys)+50-y,outline};
}
function raster(p:Plan,f:ReturnType<typeof wifiFrame>){
  const canvas=document.createElement("canvas"),read=receiver(p);
  const step=Math.max(12,Math.max(f.w,f.h)/220);
  canvas.width=Math.ceil(f.w/step);
  canvas.height=Math.ceil(f.h/step);
  const ctx=canvas.getContext("2d")!;
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
    const {db}=read(f.x+(x+.5)*f.w/canvas.width,f.y+(y+.5)*f.h/canvas.height);
    ctx.globalAlpha=Number.isFinite(db) ? .78+.22*clamp((-db-28)/35,0,1) : 1;
    ctx.fillStyle=legend.find(([threshold])=>db>=threshold)![1];
    ctx.fillRect(x,y,1,1);
  }
  return canvas.toDataURL();
}

export function WifiMap({p,rs,garden=false,active=-1,wall}:{p:Plan;rs:Room[];garden?:boolean;active?:number;wall?:number}){
  const f=wifiFrame(p,garden);
  const image=useMemo(()=>raster(p,wifiFrame(p,garden)),[p,garden]);
  const radius=Math.max(32,f.w/61);
  return <>
    <Drawing sel={wall===undefined?undefined:{type:"walls",i:wall}} p={p} rs={rs} print dims={false} furn={false} names={false}
      overlay={<image x={f.x} y={f.y} width={f.w} height={f.h} preserveAspectRatio="none" opacity=".8" href={image} pointerEvents="none"/>}/>
    {wall!==undefined && <line pointerEvents="none" x1={p.walls[wall].x} x2={p.walls[wall].end.x}
      y1={p.walls[wall].y} y2={p.walls[wall].end.y} stroke="#244bd1" strokeWidth="9" strokeDasharray="17 6"/>}
    {garden&&p.peers?.map((b,i)=><polygon key={i} points={houseRing(b).map(q=>localPoint(p,q)).map(q=>q.x+","+q.y).join(" ")} stroke="#294c42" strokeWidth="9" fill="none"/>)}
    {garden&&network(p).map((pt,i)=>i>=accessPoints(p).length&&<text key={i} x={pt.x} y={pt.y} fontSize="36" stroke="white" strokeWidth="8" paintOrder="stroke">AP {i+1}</text>)}
    {garden && <polygon points={f.outline.map(q=>q.x+","+q.y).join(" ")} fill="none" stroke="#173c34" strokeWidth="6" strokeDasharray="22 10"/>}
    {rs.map((r,i)=><text key={i} x={r.x} y={r.y+(accessPoints(p).some(q=>Math.abs(q.x-r.x)<95&&Math.abs(q.y-r.y)<radius*1.35)?radius*1.85:0)} fontSize={garden?33:25} fontWeight="600" textAnchor="middle" fill="#16342b" stroke="#ffffffa8" strokeWidth="6" paintOrder="stroke">{r.name}</text>)}
    {accessPoints(p).map((pt,i)=><g key={i} transform={`translate(${pt.x} ${pt.y})`} data-ap={i} style={{cursor:"grab"}}>
      {active===i && <circle r={radius*1.35} fill="none" stroke="#16382e" strokeWidth="4"/>}
      <circle r={radius} fill={supports(pt,p.band??5)?"#123e33":"#697572"} stroke="white" strokeWidth="5"/>
      <text y={radius*.36} textAnchor="middle" fontSize={radius} fill="white" fontWeight="bold">{i+1}</text>
    </g>)}
  </>;
}

export function WifiPlanner({plan,rs,save,close}:{plan:Plan;rs:Room[];save:(p:Plan)=>void;close:()=>void}){
  const [p,set]=useState(plan),[garden,plot]=useState(false),[selected,pick]=useState(0),[placing,place]=useState(false);

  const {W,H}=slab(p);
  const [wall,choose]=useState(0),[count,number]=useState(2),[probe,probeAt]=useState<Point>();
  const drag=useRef<number|null>(null);
  const points=accessPoints(p),pt=points[selected],band=p.band??5;
  const f=wifiFrame(p,garden),read=receiver(p),sample=probe&&read(probe.x,probe.y);
  const percent=useMemo(()=>coverage(p),[p]);
  const other=(p.electrical??[]).filter(q=>q.kind!=="WLAN-Access-Point");
  const [notice,inform]=useState("");
  function edit(index:number,fields:Partial<Electrical>){
    inform("");
    set({...p,electrical:p.electrical?.map(q=>q===points[index]?{...q,...fields}:q)});
  }
  function pointer(e:PointerEvent<SVGSVGElement>){
    const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    const pos={x:clamp(Math.round(q.x),32,W-32),y:clamp(Math.round(q.y),32,H-32)};
    if(e.type==="pointerdown"){
      const el=e.target as Element;
      const id=el.closest("[data-ap]")?.getAttribute("data-ap");
      const hit=el.closest("[data-hit]")?.getAttribute("data-hit");
      if(placing){
        if(q.x<0||q.y<0||q.x>W||q.y>H||(p.outline&&!inside(p.outline,pos)))return inform("Bitte innerhalb der Bodenplatte platzieren.");
        set({...p,electrical:[{kind:"WLAN-Access-Point",note:"",...pos},...p.electrical??[]]});
        place(false);pick(0);return;
      }
      if(id!=null){
        drag.current=+id;pick(+id);e.currentTarget.setPointerCapture(e.pointerId);
      }else if(hit?.startsWith("walls ")&&!p.walls[+hit.split(" ")[1]].zone)choose(+hit.split(" ")[1]);
    }else if(drag.current!==null&&(!p.outline||inside(p.outline,pos)))edit(drag.current,pos);
    probeAt(q);
  }
  return <div className="radioPlan mapWorkspace">
      <div className="radioMap">
        {!!p.peers?.length&&<p>Funkabdeckung mit allen Gebäuden und {network(p).length} Access Points. Geräte im jeweiligen Gebäude bearbeiten.</p>}
        <div className="radioBar">{bands.map(b=><button key={b} className={band===b?"active":""} onClick={()=>set({...p,band:b})}>{bandName(b)}</button>)}
          <button className={garden?"active":""} onClick={()=>plot(!garden)}>Garten</button></div>
        <svg viewBox={`${f.x} ${f.y} ${f.w} ${f.h}`} onPointerDown={pointer} onPointerMove={pointer} onLostPointerCapture={()=>drag.current=null}
          style={{cursor:placing?"crosshair":"default"}}>
          <WifiMap p={p} rs={rs} garden={garden} active={selected} wall={wall}/>
        </svg>
        <div className="radioLegend">dBm{legend.map(([db,c,name])=><span key={name}><i style={{background:c}}/>{name} {isFinite(db)?'≥ '+db:'< −85'}</span>)}</div>
        <output>{placing?"Zum Platzieren ins Haus tippen":sample ? sample.index<0?"Kein Signal":`AP ${sample.index+1} · ${profile(network(p)[sample.index])} · ${Math.round(sample.db)} dBm`:"Messpunkt antippen oder Access Point verschieben"}</output>
      </div>
      <aside className="radioMenu">
        <SidebarHeading title="WLAN-Planung" back={close}/>
        <strong>{percent} % Abdeckung im Haus</strong>
        <p>Schätzung ab −67 dBm in 1,20 m Höhe. Störungen und Nachbarn sind nicht berücksichtigt.</p>
        {!!p.peers?.length&&<p>Funkabdeckung mit allen Gebäuden und {network(p).length} Access Points. Geräte im jeweiligen Gebäude bearbeiten.</p>}
        <div className="radioBar">{points.map((q,i)=><button key={i} className={i===selected?"active":""} onClick={()=>{pick(i);place(false)}}>AP {i+1}</button>)}
          <button aria-label="Access Point hinzufügen" disabled={(p.electrical?.length??0)>=500} onClick={()=>place(!placing)}>{placing?<X/>:<Plus/>}</button></div>
        {pt && <>
          <select aria-label="Geräteprofil" value={profile(pt)} onChange={e=>{
            const radio=e.target.value as Electrical["radio"];
            edit(selected,{radio,height:radio?.startsWith("FRITZ")?100:undefined});
          }}>{radios.map(r=><option key={r}>{r}</option>)}</select>
          <small>{profile(pt).startsWith("FRITZ")?"Router · Netzteil":profile(pt)==="UniFi U7 Pro"?"Decke · PoE+":"Decke · PoE"} · {supports(pt,6)?"2,4 / 5 / 6":"2,4 / 5"} GHz</small>
          {!supports(pt,band)&&<p>Dieser AP sendet nicht auf {bandName(band)}.</p>}
          <label>Höhe · {Math.min(pt.height??p.height,p.height)} cm<input type="range" min="0" max={p.height} value={pt.height??p.height} onChange={e=>edit(selected,{height:+e.target.value})}/></label>
          <label>Sendeleistung · {pt.power??17} dBm<input type="range" min="5" max="23" value={pt.power??17} onChange={e=>edit(selected,{power:+e.target.value})}/></label>
          <button className="list" onClick={()=>{set({...p,electrical:p.electrical?.filter(q=>q!==pt)});pick(0)}}><Trash2/>AP {selected+1} entfernen</button>
        </>}
        <h3>Wandmaterial</h3>
        <small>Wand auf der Karte antippen oder hier auswählen.</small>
        <select aria-label="Wand auswählen" value={wall} onChange={e=>choose(+e.target.value)}>{p.walls.map((w,i)=>!w.zone&&<option key={i} value={i}>{i < exteriorCount(p)?"Außenwand":"Innenwand"} {i+1}</option>)}</select>
        <select aria-label="Wandmaterial" value={material(p,wall)} onChange={e=>set({...p,walls:p.walls.map((w,i)=>wall===i?{...w,material:e.target.value as typeof w.material}:w)})}>{materials.map(m=><option key={m}>{m}</option>)}</select>
        <h3>Automatische Platzierung</h3>
        <p>Ersetzt die APs in der Vorschau durch Decken-APs. Haus und Terrasse werden berücksichtigt.</p>
        {!!p.peers?.length&&<p>Funkabdeckung mit allen Gebäuden und {network(p).length} Access Points. Geräte im jeweiligen Gebäude bearbeiten.</p>}
        <div className="radioBar">{[1,2,3].map(n=><button key={n} className={n===count?"active":""} onClick={()=>number(n)}>{n} AP</button>)}</div>
        <button className="list" disabled={other.length+count>500} onClick={()=>{
          const next=suggest(p,count);
          if(next.length) set({...p,electrical:[...next,...other]});
          inform(next.length===count ? "Vorschlag aktiv · "+count+" AP" : "Nur "+next.length+" geeignete Positionen gefunden.");
          pick(0);place(false);
        }}><WandSparkles/>Positionen vorschlagen</button>
        <small role="status">{notice}</small>
        <button className="active" onClick={()=>{save(p);close()}}>WLAN übernehmen</button>
      </aside>
  </div>
}
