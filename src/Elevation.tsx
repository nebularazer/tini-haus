import {useState} from "react";
import {ZoomIn, ZoomOut, Pencil} from "lucide-react";
import {angle,doorColors,doorFinish,elevation,exteriorCount,len,project,type Plan} from "./model";
import {slab} from "./slab";
import {mounting,mountSize,modulesFor} from "./mounting";
import {furnitureFace} from "./geometryEdit";
import type {Sel} from "./Drawing";

type Entry={type:"openings"|"items"|"electrical";i:number;label:string;x:number;y:number;w:number;h:number};
const cm=(n:number)=>String(+n.toFixed(1)).replace(".",",");
function entries(p:Plan,i:number,side:number){
  const v=p.walls[i],list:Entry[]=[];
  const fromLeft=(at:number)=>side===1?at:len(v)-at;
  p.openings.forEach((o,j)=>{
    if(o.wall===i)list.push({type:"openings",i:j,label:o.style??(o.door?"Tür":"Fenster"),
      x:fromLeft(o.at),y:o.s,w:o.w,h:o.h});
  });
  p.items.forEach((f,j)=>{
    const face=furnitureFace(v,f);
    if(face.side!==side||face.at<0||face.at>len(v)||face.gap>40||face.gap< -15)return;
    list.push({type:"items",i:j,label:f.sourceName??f.kind,x:fromLeft(face.at),
      y:elevation(p.items,f),w:face.width,h:f.h});
  });
  p.electrical?.forEach((pt,j)=>{
    const face=mounting(p,pt);
    if(!face||face.wall!==i||Math.cos(face.rotation-angle(v))*side<0)return;
    const size=mountSize(pt,p.height);
    list.push({type:"electrical",i:j,label:pt.kind,x:fromLeft(project(v,face).at),
      y:size.center-size.height/2,w:size.width,h:size.height});
  });
  return list;
}
function SymbolView({p,row:e}:{p:Plan;row:Entry}){
  const {w,h,i}=e;
  if(e.type==="electrical"){
    const pt=p.electrical![i],modules=modulesFor(pt),vertical=pt.frame?.vertical;
    return <>
      <rect width={w} height={h} rx="1" fill="#fffdf8" stroke="#985826" strokeWidth="1.1"/>
      {modules.map((kind,k)=>{
        const x=vertical?w/2:w/2+(k-(modules.length-1)/2)*7.1,y=vertical?h/2+(k-(modules.length-1)/2)*7.1:h/2;
        return kind.includes("steckdose")||kind==="Steckdose"?
          <circle key={k} cx={x} cy={y} r="2.4" fill="#dfb983"/>:
          <rect key={k} x={x-2.4} y={y-2.4} width="4.8" height="4.8" fill="#d08c43"/>
      })}
    </>;
  }
  if(e.type==="openings"){
    const o=p.openings[i],glass=!o.door||!!o.style;
    return <>
      <rect width={w} height={h} fill={glass?"#dcecef":doorColors[doorFinish(o,p)]} stroke="#475b59" strokeWidth="2"/>
      <rect x="5" y="5" width={w-10} height={h-10} fill="none" stroke="#526662"/>
      {glass?<path d={`M5 ${h-5} L${w/2} 5 L${w-5} ${h-5}`} fill="none" stroke="#89a8af" strokeDasharray="4 3"/>:
        <path d={`M10 ${h-103} h12`} stroke="#324940" strokeWidth="3"/>}
    </>;
  }
  const f=p.items[i],count=Math.max(1,Math.round(w/60));
  if(f.kind==="Pflanze")return <g>
    <path d={`M${w/2} ${h}V${h*.32}`} stroke="#85755c" strokeWidth="2"/>
    <ellipse cx={w/2} cy={h*.36} rx={w/2} ry={h*.36} fill="#95ab84" stroke="#667b5d"/>
    <path d={`M${w*.2} ${h*.75}h${w*.6}l${-w*.1} ${h*.25}h${-w*.4}Z`} fill="#ba8973"/>
  </g>;
  return <g stroke="#85755c" strokeWidth=".95">
    <rect width={w} height={h} fill={f.finish??(f.kind==="Flachbildfernseher"?"#34423f":"#eadbc1")}/>
    {h>40&&f.kind!=="Flachbildfernseher"&&Array.from({length:count},(_,j)=>
      <path key={j} d={`M${j*w/count} 0v${h}m${w/count/2-5} ${10-h}h10`}/>)}
  </g>;
}
export function Elevation({p,index,edit}:{p:Plan;index:number;edit:(s:Sel)=>void}){
  const wall=p.walls[index],w=len(wall),h=p.height,{W,H}=slab(p);
  const [reverse,flip]=useState(false),[selected,pick]=useState<Entry>();
  const outside=index<exteriorCount(p);
  const side=(outside&&!p.outline&&index>=2?-1:1)*(reverse?-1:1);
  const list=entries(p,index,side),sorted=[...list].sort((a,b)=>a.x-b.x);
  const [detail,zoom]=useState(false);
  const active=selected??sorted.find(e=>e.type==="electrical")??sorted[0];
  const detailWidth=active?Math.max(400,active.w+100):w;
  const canZoom=w>500&&detailWidth<w;
  const width=detail&&canZoom?detailWidth:w;
  const left=active?Math.max(0,Math.min(w-width,active.x-width/2)):0;
  const unit=Math.max(width/85,h/36,6),pad=unit*6,green="#295940";
  const cy=active?h-active.y-(active.type==="electrical"?active.h/2:0):0;
  const start=side===1?wall:wall.end,end=side===1?wall.end:wall;
  return <div className="mapWorkspace elevation">
    <div className="elevationPaper">
      <svg viewBox={`${left-pad} ${-pad} ${width+pad*2} ${h+pad*2}`} aria-label="Wandansicht">
        <defs>
          <pattern id="wallGrid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M50 0H0V50" stroke="#dae1d9" strokeWidth="1" fill="none"/>
          </pattern>
          <clipPath id="wallCrop"><rect width={w} height={h}/></clipPath>
        </defs>
        <rect width={w} height={h} fill="#fffefa" stroke="#63776d" strokeWidth="1.4"/>
        <rect width={w} height={h} fill="url(#wallGrid)"/>
        <g clipPath="url(#wallCrop)">
          {list.map(e=><g key={e.type+e.i} transform={`translate(${e.x-e.w/2} ${h-e.y-e.h})`} onClick={()=>pick(e)} style={{cursor:"pointer"}}>
            <title>{e.label} · {cm(e.w)} × {cm(e.h)} cm</title>
            <SymbolView row={e} p={p}/>
            {e.type==="electrical"&&<rect x="-4" y="-4" width={e.w+8} height={e.h+8} fill="transparent"/>}
          </g>)}
        </g>
        <g fontSize={unit*1.35} textAnchor="middle" fill={green} pointerEvents="none">
          <path d={`M0 ${h}H${w}`} stroke="#34413b" strokeWidth="3"/>
          <path d={`M0 0v${-unit*3}m0 ${unit}H${w}M${w} 0v${-unit*3} M0 0h${-unit*3}m${unit} 0V${h}M0 ${h}h${-unit*3}`} stroke="#788b81"/>
          <text x={left+width/2} y={-unit*2.7}>{width<w?"Ausschnitt · ":""}{cm(w)} cm</text>
          <text transform={`translate(${-unit*2.7} ${h/2}) rotate(-90)`}>{cm(h)} cm</text>
          {active&&<>
            <rect x={active.x-active.w/2} y={h-active.y-active.h} width={active.w} height={active.h}
              fill="#247a501a" stroke={green} strokeWidth={unit*.24}/>
            <path d={`M${active.x} ${h+unit*2}V${cy}H${left+width+unit*2}`} stroke={green} strokeWidth={unit*.14} strokeDasharray="5 3" fill="none"/>
            <circle cx={active.x} cy={cy} r={unit*.34} fill={green}/>
            <text x={active.x} y={h+unit*3.8}>{cm(active.x)}</text>
            <text x={left+width+unit*3} y={cy} paintOrder="stroke" stroke="white" strokeWidth={unit*.4} dominantBaseline="middle">{cm(h-cy)}</text>
          </>}
        </g>
      </svg>
    </div>
    <aside>
      <h2>Wandansicht · W{index+1}</h2>
      <svg className="elevationMini" viewBox={`-60 -60 ${W+120} ${H+120}`}>
        {p.walls.map((v,j)=>!v.zone&&<line key={j} x1={v.x} y1={v.y} x2={v.end.x} y2={v.end.y} stroke="#c3cec6" strokeWidth={v.t}/>)}
        <g transform={`translate(${start.x} ${start.y}) rotate(${Math.atan2(end.y-start.y,end.x-start.x)*180/Math.PI})`}>
          <path d={`M0 0H${w}`} stroke={green} strokeWidth="32"/>
          <path d={`M${w/2} 28l-38 62h76Z`} fill={green}/>
        </g>
      </svg>
      <div className="orientation" role="group" aria-label="Wandseite">
        {(outside?["Innenseite","Außenseite"]:["Seite A","Seite B"]).map((label,i)=>{
          const current=reverse===(i===1);
          return <button key={label} aria-pressed={current} className={current?"active":""}
            onClick={()=>{if(!current){flip(i===1);pick(undefined);zoom(false)}}}>{label}</button>;
        })}
      </div>
      {active&&<div className="wallReadout">
        <h3>{active.label} · {active.i+1}</h3>
        <div className="row">Mitte ab links <b>{cm(active.x)} cm</b></div>
        <div className="row">{active.type==="electrical"?"Mitte":"Unterkante"} ab Boden <b>{cm(h-cy)} cm</b></div>
        <div className="row">Breite × Höhe <b>{cm(active.w)} × {cm(active.h)} cm</b></div>
        <div className="wallActions">
          {canZoom&&<button className="panelAction" onClick={()=>zoom(!detail)}>
            {detail?<><ZoomOut/>Ganze Wand zeigen</>:<><ZoomIn/>Detail vergrößern</>}
          </button>}
          <button className="panelAction" onClick={()=>edit({type:active.type,i:active.i})}><Pencil/>Im Plan bearbeiten</button>
        </div>
      </div>}
      <p>Raster 50 cm · Möbel bis 40 cm Wandabstand. Höhen ab Fertigfußboden.</p>
      {sorted.map(e=><button key={e.type+e.i} className="list" aria-pressed={active?.type===e.type&&active.i===e.i} onClick={()=>pick(e)}>
        {e.label} · {e.i+1}<small>{cm(e.x)} cm</small></button>)}
    </aside>
  </div>
}
