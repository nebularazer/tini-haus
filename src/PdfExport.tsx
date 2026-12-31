import {buildings,focusPlan} from "./buildings";
import {rooms} from "./rooms";
import {useState} from "react";
import {BookOpen,BrickWall,DraftingCompass,Download,Plug,Wifi,Check} from "lucide-react";
import {Modal} from "./ProjectPanel";
import {availableSheets,networkDevice,preset,presets,sheets,type Sheet} from "./pdfOptions";
import {channels} from "./connections";
import type {Plan} from "./model";
import type {Room} from "./rooms";

const icons=[BookOpen,DraftingCompass,BrickWall,Plug,Wifi];
const groups:[string,Sheet[]][]=[
  ["Gebäude",["plan","site","walls","openings","rooms"]],
  ["Elektro",["electric","devices","switching","controls"]],
  ["Netzwerk",["wifi","aps"]],
];
export function PdfExport({p,rs,close}:{p:Plan;rs:Room[];close:()=>void}){
  const plans=buildings(p);
  const [selected,choose]=useState(()=>plans.map((_,i)=>i));
  const available=[...new Set(selected.flatMap(i=>availableSheets(focusPlan(p,i-1),i?rooms(plans[i]).length:rs.length)))];
  const [options,set]=useState(()=>preset("Gesamtplan",available));
  const [busy,working]=useState(false),[error,fail]=useState(false);
  const {included,name}=options;
  const base=preset(name,available);
  const network=selected.some(i=>plans[i].electrical?.some(networkDevice));
  const hasDevices=included.includes("electric")||included.includes("devices");
  const custom=hasDevices&&options.networkOnly!==base.networkOnly||available.some(k=>included.includes(k)!==base.included.includes(k))||
    included.includes("plan")&&(!options.annotations||options.furniture!==base.furniture);
  const switches=selected.flatMap(i=>plans[i].electrical??[]).flatMap(pt=>channels(pt).map(c=>pt.links?.some(l=>l.channel===c.id)));
  const assigned=switches.filter(Boolean).length;
  const hasMarks=selected.some(i=>plans[i].marks?.some(m=>m.print));
  function toggle(key:Sheet){
    set({...options,included:included.includes(key)?included.filter(k=>k!==key):[...included,key]});
  }
  async function download(){
    working(true);fail(false);
    try{
      const {pdf}=await import("./files");
      await pdf(p,rs,{...options,selected,name:custom?"Auswahl":name});
      close();
    }catch(err){
      console.error(err);working(false);fail(true);
    }
  }
  return <Modal title="PDF exportieren" close={()=>{if(!busy)close()}}>
    <fieldset className="printSetup" disabled={busy}>
      <div className="printPresets">
        {plans.length>1&&<><h3>Gebäude</h3>{plans.map((c,i)=><label className="deckCheck" key={i}>
          <input type="checkbox" checked={selected.includes(i)} onChange={()=>choose(selected.includes(i)?selected.filter(v=>v!==i):[...selected,i].sort((a,b)=>a-b))}/>
          {i?i+" · "+c.name:"Haupthaus"}
        </label>)}</>}
        <h3>Vorlage</h3>
        {Object.keys(presets).map((label,i)=>{
          const Icon=icons[i];
          return <button key={label} disabled={label==="Netzwerk"&&!network} aria-pressed={name===label} onClick={()=>set({...preset(label,available),revision:options.revision})}>
            <Icon/>{label}{name===label&&<Check/>}
          </button>
        })}
        <label>Planstand <small>optional</small>
          <input value={options.revision} placeholder="z. B. Entwurf 3" maxLength={36}
            onChange={e=>set({...options,revision:e.target.value})}/>
        </label>
      </div>
      <div className="printSheets">
        <div className="row"><h3>Inhalte{custom?" · angepasst":""}</h3>
          <button onClick={()=>set({...options,included:included.length===available.length?[]:available})}>
            {included.length===available.length?"Auswahl löschen":"Alle auswählen"}
          </button>
        </div>
        {groups.map(([label,keys])=><div className="sheetGroup" key={label}>
          <strong>{label}</strong>
          <div className="sheetChoices">{keys.map(key=>
            <label key={key} title={available.includes(key)?undefined:"Keine Daten im Projekt"}>
              <input type="checkbox" checked={available.includes(key)&&included.includes(key)} disabled={!available.includes(key)}
                onChange={()=>toggle(key)}/>{sheets[key]}
            </label>)}
          </div>
          {label==="Gebäude"&&included.includes("plan")&&<div className="sheetChoices planOptions">
            <label><input type="checkbox" checked={options.furniture} onChange={()=>set({...options,furniture:!options.furniture})}/>Möbel</label>
            <label><input type="checkbox" disabled={!hasMarks} checked={!!hasMarks&&options.annotations}
              onChange={()=>set({...options,annotations:!options.annotations})}/>Maßlinien & Hinweise</label>
          </div>}
          {label==="Elektro"&&hasDevices&&network&&<div className="sheetChoices planOptions">
            <label style={{gridColumn:"1/-1"}}><input type="checkbox" checked={options.networkOnly}
              onChange={()=>set({...options,networkOnly:!options.networkOnly})}/>Elektroplan & Anschlussliste nur für Netzwerk, TV und WLAN</label>
          </div>}
          {label==="Elektro"&&(included.includes("controls")||included.includes("switching"))&&
            <small className="switchCount">{switches.length?
              assigned+" von "+switches.length+" Schaltkanälen mit Ziel.":"Noch keine Schalter platziert."}
              {" "}Fehlende Zuordnungen sind im PDF markiert.</small>}
        </div>)}
      </div>
    </fieldset>
    {error&&<p role="alert">Das PDF konnte nicht erstellt werden. Bitte erneut versuchen.</p>}
    <div className="printFooter">
      <span>A3 quer · {included.filter(k=>available.includes(k)).length} von {available.length} Inhalten</span>
      <button className="active" disabled={!included.some(k=>available.includes(k))||busy} onClick={download}><Download/>{busy?"PDF wird erstellt …":"PDF herunterladen"}</button>
    </div>
  </Modal>;
}
