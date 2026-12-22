import {SidebarHeading} from "./SidebarHeading";
import {useRef,useState} from "react";
import {ArrowLeft,ArrowRight,Check,FileUp,Plus,Trash2,Undo2} from "lucide-react";
import {clamp,dist,fits,fmt,type Plan,type Point} from "./model";
import {rectangle,reshape,signedArea,boundsOf} from "./outline";
import {resizeSlab,slab,validSlab} from "./slab";
import {Modal,Thumbnail} from "./ProjectPanel";

type Props={close:()=>void;apply:(plan:Plan)=>void} & (
  {edit:Plan;templates?:never;upload?:never} |
  {templates:Plan[];edit?:never;upload:React.ReactNode}
);
type Shape="Rechteck"|"L-Form"|"Frei zeichnen";
function preset(kind:Shape,w:number,h:number){
  if(kind==="Frei zeichnen")return [];
  if(kind==="Rechteck")return rectangle(w,h);
  const x=Math.round(w*.6),y=Math.round(h*.5);
  return [{x:0,y:0},{x:w,y:0},{x:w,y},{x,y},{x,y:h},{x:0,y:h}];
}

export function StartProject({edit,templates,close,apply,upload}:Props){
  const [step,go]=useState(edit?1:0),[choice,choose]=useState(0);
  const base=edit??templates![choice],custom=!!edit||choice===0;
  const [name,rename]=useState(base.name),[height,setHeight]=useState(String(base.height));
  const [furn,furnish]=useState(true),[power,wire]=useState(true);
  const {W,H}=slab(edit??templates![0]);
  const [width,setWidth]=useState(String(W)),[depth,setDepth]=useState(String(H));
  const [points,set]=useState(edit?.outline??rectangle(W,H));
  const [kind,pick]=useState<Shape>(edit?.outline?"Frei zeichnen":"Rechteck");
  const [open,draw]=useState(false),[selected,select]=useState(0);
  const dragging=useRef<number|undefined>(undefined);
  const sizeOK=[+width,+depth].every(n=>n>=200&&n<=5000);
  const w=sizeOK?+width:W,h=sizeOK?+depth:H;
  const scale=Math.max(w/490,h/325);
  const fields=points[selected],area=Math.abs(signedArea(points))/10000;
  const result=!custom?{...base,items:furn?base.items:[],electrical:power?base.electrical:[],
    deck:base.deck&&{...base.deck,furnished:furn&&base.deck.furnished}}:
    open||!sizeOK||points.length<3?undefined:
    kind==="Rechteck"&&!base.outline?resizeSlab(base,w,h):reshape(base,points,base.walls[0].t);
  const candidate=result&&validSlab(result)?result:undefined;
  const final=candidate&&name.trim()&&+height>=200&&+height<=500&&fits({...candidate,height:+height})?
    {...candidate,name:name.trim(),height:+height}:undefined;
  function reset(k:Shape){
    pick(k);set(preset(k,w,h));draw(k==="Frei zeichnen");select(0);
  }
  function resize(x:string,y:string){
    setWidth(x);setDepth(y);
    if(+x>=200&&+y>=200&&+x<=5000&&+y<=5000){
      if(kind==="Rechteck")set(rectangle(+x,+y));
      else set(points.map(q=>({x:Math.round(q.x*+x/w),y:Math.round(q.y*+y/h)})));
    }
  }
  function move(i:number,q:Point){
    set(points.map((v,j)=>i===j?q:v));pick("Frei zeichnen");
  }
  function remove(i:number){
    set(points.filter((_,j)=>j!==i));select(Math.max(0,i-1));
  }
  const corner=(index:number)=>points[(index+1)%points.length];
  const dims=points.length?boundsOf(points):undefined;
  const summary=custom&&dims?`${fmt(dims.W/100)} × ${fmt(dims.H/100)} m · ${fmt(area)} m²`:base.name;
  const shapeModes=<div className="shapeModes">{(["Rechteck","L-Form","Frei zeichnen"] as Shape[]).map(k=>
          <button key={k} className={kind===k?"active":""} onClick={()=>reset(k)}>{k==="Frei zeichnen"&&kind===k?"Neu zeichnen":k}</button>)}</div>;
  const pad=<svg className="shapePad" aria-label="Umriss der Bodenplatte" viewBox={`${-30*scale} ${-30*scale} ${w+60*scale} ${h+60*scale}`}
            onPointerDown={e=>{
              if(!open||points.length>=64||e.button!==0||!e.isPrimary)return;
              const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
              set([...points,{x:clamp(Math.round(q.x/10)*10,0,w),y:clamp(Math.round(q.y/10)*10,0,h)}]);select(points.length);
            }}
            onPointerMove={e=>{
              if(dragging.current===undefined)return;
              const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
              move(dragging.current,{x:clamp(Math.round(q.x/10)*10,0,w),y:clamp(Math.round(q.y/10)*10,0,h)});
            }} onLostPointerCapture={()=>dragging.current=undefined}>
            <defs><pattern id="metres" width={100} height={100} patternUnits="userSpaceOnUse">
              <path d="M100 0H0V100" fill="none" stroke="#bccbc1" strokeWidth={scale*1.6}/>
            </pattern></defs>
            <rect width={w} height={h} fill="url(#metres)" stroke="#b6c8ba" strokeWidth={scale}/>
            <path d={points.length?"M"+points.map(q=>q.x+" "+q.y).join("L")+(open?"":"Z"):""}
              fill={open?"none":"#8bb89955"} stroke={!candidate&&!open?"#b04b30":"#295940"} strokeWidth={3*scale} strokeLinejoin="round"/>
            {points.map((a,i)=>{
              const b=corner(i),length=dist(a,b),angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
              return (i!==points.length-1||!open)&&length>scale*65&&
                <text key={i} transform={`translate(${(a.x+b.x)/2} ${(a.y+b.y)/2}) rotate(${Math.abs(angle)>90?angle+180:angle})`} y={-7*scale} textAnchor="middle" fontSize={13*scale} fill="#234533">{fmt(length/100)} m</text>
            })}
            {points.map((a,i)=><g key={i} transform={`translate(${a.x} ${a.y}) scale(${scale})`} style={{cursor:"grab"}}
              onPointerDown={e=>{
                e.stopPropagation();if(e.button!==0||!e.isPrimary)return;
                if(open&&i===0&&points.length>=3){draw(false);select(0);return}
                select(i);dragging.current=i;e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId);
              }}>
              <circle r={17} fill="transparent"/>
              <circle r={10} stroke="#295940" strokeWidth="2" fill={i===selected?"#295940":"white"}/>
              <text fontSize={11} y={4} textAnchor="middle" fill={i===selected?"white":"#295940"}>{i+1}</text>
            </g>)}
          </svg>;
  const dimensions=<div>
            <h3>{kind==="Rechteck"?"Außenmaße":"Zeichenfläche"} in cm</h3>
            <div className="wizardPair">
              <label>Breite<input type="number" min={200} max={5000} value={width} onChange={e=>resize(e.target.value,depth)}/></label>
              <label>Tiefe<input type="number" min={200} max={5000} value={depth} onChange={e=>resize(width,e.target.value)}/></label>
            </div>
            <p>{open?"Ecken nacheinander antippen. Am Startpunkt schließen.":"Ecken ziehen oder ihre Position eingeben. Das Raster zeigt Meter."}</p>
            {fields&&<>
              <h3>Ecke {selected+1} in cm</h3>
              <div className="wizardPair">{(["x","y"] as const).map(axis=>
                <label key={axis}>{axis.toUpperCase()}<input type="number" step="any" min={0} max={axis==="x"?w:h} value={fields[axis]} onChange={e=>move(selected,{...fields,[axis]:clamp(+e.target.value,0,axis==="x"?w:h)})}/></label>)}</div>
            </>}
            <div className="wizardPair">{open?
              <><button disabled={points.length<3} className="tint" onClick={()=>draw(false)}>Schließen</button>
                <button disabled={!points.length} onClick={()=>remove(points.length-1)}><Undo2/>Letzte Ecke</button></>:
              <><button className="tint" disabled={points.length>=64} onClick={()=>{
                const b=corner(selected),copy=points.slice();
                copy.splice(selected+1,0,{x:(fields.x+b.x)/2,y:(fields.y+b.y)/2});set(copy);select(selected+1);pick("Frei zeichnen");
              }}><Plus/>Ecke danach</button>
              <button disabled={points.length<=3} onClick={()=>{remove(selected);pick("Frei zeichnen")}}><Trash2/>Entfernen</button></>}
            </div>
            {candidate?.outline&&<small>Freie Konturen erhalten ein Flachdach ohne Solarmodule.</small>}
          </div>;
  const error=!candidate&&!open&&<p role="alert">{!sizeOK?"Breite und Tiefe zwischen 200 und 5000 cm wählen.":"Kontur prüfen. Die Außenwände brauchen ausreichend Platz und dürfen sich nicht kreuzen."}{edit&&" Bestehende Öffnungen, Anbauten und Einrichtung müssen weiterhin passen."}</p>;
  if(edit)return <div className="mapWorkspace wizard editSlab">
    {pad}
    <aside>
      <SidebarHeading title="Grundform bearbeiten" parent="Hauseinstellungen" back={close}/>
      {shapeModes}{dimensions}{error}
      <p>{open?points.length+" Ecken":summary}</p>
      <button className="active" disabled={!candidate} onClick={()=>candidate&&apply(candidate)}>Übernehmen</button>
    </aside>
  </div>;
  return <Modal title="Neues Projekt" close={close}>
    <div className="wizard">
      <ol>{["Start","Grundform","Details"].map((title,i)=>
        <li key={title} aria-current={step===i?"step":undefined}><b>{step>i?<Check size={15}/>:i+1}</b>{title}</li>)}</ol>
      {step===0&&<><h3>Wie möchtest du starten?</h3>
        <div className="starts">{templates!.map((t,i)=><button key={t.name} onClick={()=>{
          choose(i);rename(t.name);setHeight(String(t.height));go(1);
        }}>
          <Thumbnail p={t}/>
          <strong>{t.name}<ArrowRight/></strong>
          <small>{["Eigene Maße und Außenform","Eingerichtet mit Elektroplan","Grundriss nach Hausvorlage"][i]}</small>
        </button>)}</div>
        <label className="wizardFile upload"><FileUp/>Datei importieren <small>JSON · Tini ZIP · Sweet Home 3D</small>{upload}</label>
      </>}
      {step===1&&custom&&<>
        {shapeModes}<div className="shapeGrid">{pad}{dimensions}</div>{error}
      </>}
      {(step===2||step===1&&!custom)&&<div className="shapeGrid">
        <Thumbnail p={candidate??base}/>
        {step===1?<div><h3>{base.name}</h3>
          <p>16,08 × 8,32 m · Walmdach</p>
          <label className="deckCheck"><input type="checkbox" checked={furn} onChange={e=>furnish(e.target.checked)}/>Möbel übernehmen</label>
          {!!base.electrical?.length&&<label className="deckCheck"><input type="checkbox" checked={power} onChange={e=>wire(e.target.checked)}/>Elektro und WLAN übernehmen</label>}
        </div>:<div>
          <label>Projektname<input maxLength={80} value={name} onChange={e=>rename(e.target.value)}/></label>
          <label>Raumhöhe (cm)<input type="number" min={200} max={500} value={height} onChange={e=>setHeight(e.target.value)}/></label>
          {name.trim()&&!final&&<p role="alert">200 bis 500 cm wählen und Öffnungshöhen beachten.</p>}
          <p>Das Projekt wird auf diesem Gerät gespeichert. Alle Einstellungen lassen sich später ändern.</p>
        </div>}
      </div>}
      {step>0&&<div className="wizardActions">
        <button onClick={()=>go(step-1)}><ArrowLeft/>Zurück</button>
        <strong>{open?points.length+" Ecken":summary}</strong>
        <button className="active" disabled={step===2?!final:!candidate} onClick={()=>{
          if(step===1)go(2);else if(final)apply(final);
        }}>{step===1?"Weiter":"Projekt erstellen"}<ArrowRight/></button>
      </div>}
    </div>
  </Modal>
}
