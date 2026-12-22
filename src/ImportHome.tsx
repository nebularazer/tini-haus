import {useMemo,useState} from "react";
import {FileUp} from "lucide-react";
import { exteriorCount, fmt,type Plan} from "./model";
import {type Home,convert} from "./sweetHome";
import {Modal,Thumbnail} from "./ProjectPanel";
export default function ImportHome({home,blank,close,add}:{home:Home;blank:Plan;close:()=>void;add:(p:Plan)=>void}){
  const [level,setLevel]=useState((home.levels.find(l=>l.elevation===0)??home.levels[0]).id);
  const result=useMemo(()=>{
    try{return convert(home,level,blank)}catch(e){return e instanceof Error?e.message:"Import nicht möglich."}
  },[home,level,blank]);
  return <Modal title="Sweet Home 3D importieren" close={close}>
    <h3>{home.name}</h3>
    {home.levels.length>1&&<label>Ebene wählen<select value={level} onChange={e=>setLevel(e.target.value)}>
      {home.levels.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
    </select></label>}
    {typeof result==="string"?<p role="alert">{result}</p>:<div className="importGrid">
      <Thumbnail p={result.plan}/>
      <div><strong>Maßstab 1:1 · {fmt(result.W/100)} × {fmt(result.H/100)} m</strong>
        <p>{result.plan.walls.length-exteriorCount(result.plan)} zusätzliche Wände · {result.plan.openings.length} Öffnungen · {result.plan.labels.length} {result.plan.labels.length===1?"Raumangabe":"Raumangaben"} · {result.plan.items.length} Möbel</p>
        <p>{result.merged} Wandabschnitte bilden die Außenwände. {result.plan.outline?"Freie Kontur erkannt. Bitte die Ecken prüfen.":"Die rechteckige Bodenplatte folgt den Außenmaßen."}</p>
        <p>Möbel sind maßhaltige Platzhalter. Bitte Anschläge, Fenster und Raumzuordnung prüfen. Texturen und Standort werden ausgelassen.</p>
        {result.skipped.length>0&&<><strong>Ausgelassen</strong>{result.skipped.map(([reason,n])=><div key={reason}>{n} · {reason}</div>)}</>}
        <button className="active" onClick={()=>add(result.plan)}><FileUp/>Als neues Projekt öffnen</button>
      </div>
    </div>}
  </Modal>
}
