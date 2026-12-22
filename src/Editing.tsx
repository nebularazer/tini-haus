import {nearestFace,againstWall,follows} from "./geometryEdit";
import {slab} from "./slab";
import { ArrowDown,ArrowUp,ArrowLeft,ArrowRight,Copy,Trash2,Group,Ungroup } from "lucide-react";
import { type Plan,type Point,type Item, clamp,dist,elevation } from "./model";
import type {Sel,Member} from "./Drawing";

export function entity(p:Plan,m:Member) { return p[m.type]![m.i] }
export function allMembers(p:Plan):Member[] {
  return (["items","electrical"] as const).flatMap(type=>(p[type]??[]).map((_,i)=>({type,i})));
}
export function batch(p:Plan,list:Member[]):Sel|undefined {
  const groups=new Set(list.map(m=>entity(p,m).group).filter(Boolean));
  const members=allMembers(p).filter(m=>groups.has(entity(p,m).group)||list.some(v=>same(v,m)));
  return members.length ? {...members[0],members} : undefined;
}
export function same(a:Member,b:Member){return a.type===b.type&&a.i===b.i}
const axes=["x","y"] as const;
type Axis=typeof axes[number];
function radius(f:Point,k:Axis){
  if (!("w" in f)) return 0;
  const {w,d,r}=f as Item,a=r*Math.PI/180;
  return (Math.abs(Math.cos(a))*(k==="x"?w:d)+Math.abs(Math.sin(a))*(k==="x"?d:w))/2;
}
export function translate(p:Plan,members:Member[],delta:Point){
  const {W,H}=slab(p);
  const n=structuredClone(p);
  for(const k of axes){
    const points=members.map(m=>entity(n,m)),values=points.map(f=>f[k]);
    const step=clamp(delta[k],-Math.min(...values),(k==="x"?W:H)-Math.max(...values));
    for(const f of points) f[k]+=step;
  }
  return n;
}
type Edit={p:Plan; save:(p:Plan)=>void;select:(s?:Sel)=>void;notify:(msg:string)=>void};
export function Multiple({p,save,select,notify,members}:{members:Member[]}&Edit){

  const {W,H}=slab(p);
  const points=members.map(m=>entity(p,m));
  const grouped=points[0].group && points.every(f=>f.group===points[0].group);
  const next=()=>1+Math.max(0,...allMembers(p).map(m=>entity(p,m).group??0));
  function group(id?:number){
    const n=structuredClone(p);
    for(const m of members) entity(n,m).group=id;
    save(n); if(!id)select();
  }
  function align(k:Axis,side:number){
    const n=structuredClone(p),items=members.map(m=>entity(n,m));
    const low=Math.min(...items.map(f=>f[k]-radius(f,k))),high=Math.max(...items.map(f=>f[k]+radius(f,k)));
    if(side===2){
      items.sort((a,b)=>a[k]-b[k]);
      const first=items[0],last=items.at(-1)!;
      let edge=first[k]+radius(first,k);
      const gap=(last[k]-radius(last,k)-edge-items.slice(1,-1).reduce((s,f)=>s+radius(f,k)*2,0))/(items.length-1);
      if(gap<0)return notify("Zu wenig Platz zwischen den äußeren Objekten.");
      for(const f of items.slice(1,-1)){f[k]=edge+gap+radius(f,k);edge=f[k]+radius(f,k)}
    }else for(const f of items) f[k]=side===0?(low+high)/2:side===1?high-radius(f,k):low+radius(f,k);
    if(items.some(f=>f[k]<0||f[k]>(k==="x"?W:H)))return notify("Ausrichtung außerhalb der Bodenplatte.");
    save(n);
  }
  function duplicate(){
    const n=translate(p,members,{x:40,y:40});
    const result={...p,items:[...p.items],electrical:[...p.electrical??[]]};
    const copies:Member[]=[];
    const id=next();
    for(const m of members){
      const f=entity(n,m); f.group=id;
      if(!("w" in f)){delete f.uid;delete f.links;delete f.actions}
      copies.push({type:m.type,i:result[m.type].length});
      if("kind" in f && "w" in f)result.items.push(f);else result.electrical.push(f);
    }
    if(result.items.length>500||result.electrical.length>500)return notify("Maximale Projektgröße erreicht.");
    save(result);select(batch(result,copies));
  }
  return <>
    <p>{members.length} Objekte · Zum Verschieben ein markiertes Objekt ziehen.</p>
    <div className="editRow">
      {grouped?<button onClick={()=>group()}><Ungroup/>Auflösen</button>:<button className="active" onClick={()=>group(next())}><Group/>Gruppieren</button>}
      <button onClick={duplicate}><Copy/>Kopieren</button>
    </div>
    <h3>Ausrichten</h3>
    {axes.map(k=><div className="editRow" key={k}>
      <button onClick={()=>align(k,-1)}>{k==="x"?<><ArrowLeft/>Links</>:<><ArrowUp/>Oben</>}</button>
      <button onClick={()=>align(k,0)}>{k==="x"?"Mitte X":"Mitte Y"}</button>
      <button onClick={()=>align(k,1)}>{k==="x"?<>Rechts<ArrowRight/></>:<>Unten<ArrowDown/></>}</button>
    </div>)}
    {members.length>=3&&<><h3>Gleiche Abstände</h3><div className="editRow">
      <button onClick={()=>align("x",2)}>Horizontal</button><button onClick={()=>align("y",2)}>Vertikal</button>
    </div></>}
    <h3>Einzeln bearbeiten</h3>
    {members.map(m=><button key={m.type+m.i} className="list" onClick={()=>select(m)}>{entity(p,m).kind} · {m.i+1}</button>)}
    <button className="list danger" onClick={()=>{
      const n=structuredClone(p);
      for(const m of [...members].sort((a,b)=>b.i-a.i))n[m.type]!.splice(m.i,1);
      save(n);select();
    }}><Trash2/>Auswahl löschen</button>
  </>
}
export function NumberField({name,v,set,min=0,max=2000}:{name:string;v:number;set:(n:number)=>void;min?:number;max?:number}){
  return <label className="field">{name}<input key={v} type="number" step="any" min={min} max={max} defaultValue={+v.toFixed(2)}
    onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}
    onBlur={e=>{const n=e.target.valueAsNumber;e.target.value=String(+v.toFixed(2));if(n!==+v.toFixed(2)&&n>=min&&n<=max)set(n)}}/></label>
}
export function MarkEditor({p,i,change}:{p:Plan;i:number;change:(v:object)=>void}){
  const m=p.marks![i],l=dist(m,m.end);
  return <>
    {m.text!==undefined?<label>Hinweis<input aria-label="Hinweis" key={i+m.text} maxLength={120} defaultValue={m.text}
      onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}
      onBlur={e=>{if(e.target.value.trim()&&e.target.value!==m.text)change({text:e.target.value.trim()})}}/></label>:<>
      <NumberField name="Länge (cm)" min={1} max={3000} v={l} set={n=>change({end:{x:m.x+n*(m.end.x-m.x)/l,y:m.y+n*(m.end.y-m.y)/l}})}/>
      <NumberField name="Versatz (cm)" min={-300} max={300} v={m.offset} set={offset=>change({offset})}/>
      <label className="deckCheck"><input type="checkbox" checked={!m.free} onChange={e=>change({free:!e.target.checked})}/>An Bauteilen mitführen</label>
      {!m.free&&<p>{Number(follows(p,m))+Number(follows(p,m.end))} von 2 Endpunkten verbunden. Griffe an Wand oder Öffnung ziehen.</p>}
    </>}
    <label className="deckCheck"><input type="checkbox" checked={m.print} onChange={e=>change({print:e.target.checked})}/>Im Grundriss-PDF zeigen</label>
    <p>Ziehe die Markierung oder einen ihrer beiden Griffe.</p>
  </>
}
export function ItemOptions({p,f,change}:{p:Plan;f:Item;change:(v:object)=>void}){


  const {W,H}=slab(p);
  const z=elevation(p.items,f);
  return <>
    <NumberField name="Über Boden (cm)" v={z} max={500} set={lift=>change({lift})}/>
    {z+f.h>p.height&&<p role="alert">Ragt über die Decke hinaus.</p>}
    <label className="field">Aufstellen auf<select aria-label="Aufstellen auf" value="" onChange={e=>{
      const index=e.target.value;
      if(index==="")return;
      if(index==="floor")return change({lift:0});
      if(index==="auto")return change({lift:undefined});
      const b=p.items[+index]; change({x:b.x,y:b.y,r:b.r,lift:elevation(p.items,b)+b.h});
    }}>
      <option value="">Auswählen …</option><option value="floor">Boden</option>
      {f.kind==="Flachbildfernseher"&&<option value="auto">Automatisch</option>}
      {p.items.map((b,i)=>({b,i})).filter(({b})=>b!==f&&elevation(p.items,b)+b.h<=500)
        .sort((a,b)=>dist(f,a.b)-dist(f,b.b)).map(({b,i})=><option key={i} value={i}>{b.kind} · {i+1} ({Math.round(dist(f,b))} cm)</option>)}
    </select></label>
    <small>Position und Höhe werden einmalig übernommen. Zum gemeinsamen Verschieben gruppieren.</small>
    <h3>Wandbindung</h3>
    {(()=>{const face=nearestFace(p,f);
      if(!face)return <small>Keine Wand in Reichweite.</small>;
      return Math.abs(face.gap)<=3?<label className="deckCheck"><input type="checkbox" checked={!f.detached}
        onChange={e=>change({detached:!e.target.checked})}/>Mit Wand {face.i+1} bewegen</label>:
        <button className="list tint" onClick={()=>change({...againstWall(p,f),detached:false})}>An Wand {face.i+1} stellen</button>
    })()}
    <h3>Material & Farbe</h3>
    <label className="field">Oberfläche<select aria-label="Oberfläche" value={f.surface??""} onChange={e=>change({surface:e.target.value||undefined})}>
      <option value="">Original</option>{["Holz","Stoff","Lack","Metall"].map(k=><option key={k}>{k}</option>)}
    </select></label>
    <div className="finishes">
      {Object.entries({Kreide:"#edece5",Eiche:"#c59967",Nussbaum:"#74482e",Salbei:"#82987a",Ton:"#c58062",Anthrazit:"#414746"}).map(([name,finish])=>
        <button key={name} title={name} aria-pressed={f.finish===finish} style={{background:finish}} onClick={()=>change({finish})}/>)}
      <input type="color" aria-label="Eigene Farbe" defaultValue={f.finish??"#c59967"} key={f.finish} onBlur={e=>change({finish:e.target.value})}/>
    </div>
    {(f.surface||f.finish)&&<button className="list" onClick={()=>change({finish:undefined,surface:undefined})}>Original wiederherstellen</button>}
    <details className="deckDetails"><summary>Abstand zur Wand</summary>
      {axes.map(k=>[-1,1].map(side=>{
        const half=radius(f,k),other=k==="x"?"y":"x";
        const walls=p.walls.filter(w=>!w.zone&&w[k]===w.end[k]&&Math.min(w[other],w.end[other])<=f[other]&&Math.max(w[other],w.end[other])>=f[other]&&side*(w[k]-f[k])>0);
        const edge=Math.min(...walls.map(w=>side*w[k]-w.t/2));
        if(!isFinite(edge))return null;
        return <NumberField key={k+side} name={k==="x"?(side<0?"Links":"Rechts"):(side<0?"Oben":"Unten")} v={edge-side*f[k]-half}
          max={side>0?edge-half:(k==="x"?W:H)+edge-half} set={n=>change({[k]:side*(edge-half-n)})}/>
      }))}
      <small>In cm zur nächsten achsparallelen Wand auf Höhe der Objektmitte.</small>
    </details>
  </>
}
