import {useState} from "react";
import {Power} from "lucide-react";
import {channels,connect,connected,operate,targets} from "./connections";
import {dist,type Plan} from "./model";
import {contains,type Room} from "./rooms";

export function Connections({p,i,save,rooms}:{p:Plan;i:number;save:(n:Plan)=>void;rooms?:Room[]}){
  const [selected,choose]=useState("");
  const pt=p.electrical![i],controls=channels(pt);
  if(!controls.length)return null;
  const list=targets(p);
  const channel=controls.find(c=>c.id===selected)??controls[0];
  const choices=list.filter(t=>t.type===channel.type).sort((a,b)=>Number(!!a.building)-Number(!!b.building)||dist(pt,a)-dist(pt,b));
  const buttons=(rooms?[channel]:controls).map(c=>{
    const group=connected(pt,c.id,list);
    if(!group.length)return null;
    const all=group.every(t=>t.active);
    const label=c.type==="lamp"?(all?"Ausschalten":"Einschalten"):c.type==="blind"?(all?"Öffnen":"Schließen"):(all?"Einfahren":"Ausfahren");
    const name=pt.actions?.find(a=>a.channel===c.id)?.note||c.label;
    return <button key={c.id} className="list tint" onClick={()=>save(operate(p,group))}>
      <Power/><span>{!rooms&&controls.length>1&&<>{name}<br/></>}{label} ({group.length})</span></button>
  });
  if(!rooms)return <div className="switchTest">{buttons}</div>;
  const action=pt.actions?.find(a=>a.channel===channel.id)?.note??"";
  function describe(value:string){
    const note=value.trim();
    if(note===action)return;
    const actions=(pt.actions??[]).filter(a=>a.channel!==channel.id);
    if(note)actions.push({channel:channel.id,note});
    save({...p,electrical:p.electrical!.map((q,j)=>j===i?{...q,actions}:q)});
  }
  return <div className="connections">
    <h3>Verbindungen</h3>
    {controls.length>1&&<select aria-label="Schalter wählen" value={channel.id} onChange={e=>choose(e.target.value)}>
      {controls.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
    </select>}
    {!choices.length?<p>{channel.type==="lamp"?"Zuerst eine Leuchte platzieren.":channel.type==="blind"?"Keine Öffnung mit Sonnenschutz.":"Zuerst die Terrasse aktivieren."}</p>:
    <div className="targets">
      {choices.map(t=>{
        const room=!t.building&&rooms.find(r=>contains(r.poly,t));
        return <label key={(t.building??"")+":"+t.i} className="deckCheck">
          <input type="checkbox" checked={connected(pt,channel.id,[t]).length>0}
            onChange={e=>save(connect(p,i,channel.id,t,e.target.checked))}/>
          <span>{t.name}{t.type!=="awning"&&<small>{room?room.name+" · ":""}{Math.round(t.x)} / {Math.round(t.y)} cm</small>}</span>
        </label>
      })}
    </div>}
    {buttons}
    <label>Bedienwunsch im PDF
      <input key={channel.id+action} maxLength={100} defaultValue={action}
        placeholder={channel.type==="lamp"?"z. B. kurz ein/aus, lang dimmen":"z. B. oben auf, unten ab"}
        onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}
        onBlur={e=>describe(e.target.value)}/>
    </label>
    <small>Mehrere Ziele möglich. Im Rundgang den Schalter antippen und bedienen.</small>
  </div>
}
