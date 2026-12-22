import {rectangle} from "./outline";
import {slab} from "./slab";
import {useEffect,useMemo,useRef,useState} from "react";
import {Plus,ArchiveRestore,Check,Copy,Download,History,Share2,Trash2,X} from "lucide-react";
import {type Plan,angle,along} from "./model";
import {type Project,revise} from "./projects";

import {download,sharedFile} from "./archive";

const date=(n:number)=>new Date(n).toLocaleString("de-DE",{dateStyle:"medium",timeStyle:"short"});
export function Thumbnail({p}:{p:Plan}){
  const {W,H}=slab(p);
  return <svg className="thumb" viewBox={`-70 -70 ${W+140} ${H+140}`} aria-label={"Vorschau "+p.name}>
    <polygon points={(p.outline??rectangle(W,H)).map(q=>q.x+","+q.y).join(" ")} fill="#fffcf5"/>
    {p.items.map((f,i)=><rect key={i} width={f.w} height={f.d} x={-f.w/2} y={-f.d/2} transform={`translate(${f.x} ${f.y}) rotate(${f.r})`} fill={f.finish??"#dcd3bd"} stroke="#ab9d86" strokeWidth="3"/>)}
    {p.walls.map((w,i)=><line key={i} x1={w.x} y1={w.y} x2={w.end.x} y2={w.end.y} stroke="#344d40" strokeWidth={w.t} strokeDasharray={w.zone?"15 15":undefined}/>)}
    {p.openings.map((o,i)=>{
      const w=p.walls[o.wall],q=along(w,o.at);
      return <path key={i} d={`M${-o.w/2} 0h${o.w}`} transform={`translate(${q.x} ${q.y}) rotate(${angle(w)*180/Math.PI})`} stroke={o.door?"#fffcf5":"#87bbcb"} strokeWidth={w.t+1}/>
    })}
  </svg>
}
export function Modal({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal()},[]);
  return <dialog ref={dialog} onCancel={close} className="library" aria-label={title}>
    <div className="row"><h2>{title}</h2><button title="Schließen" onClick={close}><X/></button></div>
    {children}
  </dialog>
}
export function Gallery({newProject,projects,current,close,activate,modify,copy,discard}:{
  newProject:()=>void;projects:Project[];current:Project;close:()=>void;activate:(s:string)=>void;modify:(p:Project)=>void;copy:(p:Plan)=>void;discard:(id:string)=>void
}){
  const [tab,setTab]=useState("Projekte"),[filter,search]=useState(""),[name,setName]=useState("");
  const trash=tab==="Papierkorb",versions=tab==="Versionen";
  const list=projects.filter(p=>!!p.trashed===trash&&p.plan.name.toLowerCase().includes(filter.toLowerCase())).sort((a,b)=>b.changed-a.changed);
  const canTrash=projects.filter(p=>!p.trashed).length>1;
  return <Modal title="Projektverwaltung" close={close}>
    <div className="libraryToolbar"><div className="editRow">{["Projekte","Versionen","Papierkorb"].map(t=>
      <button key={t} className={tab===t?"active":""} onClick={()=>{setTab(t);search("")}}>{t}</button>)}</div>
      {!versions&&!trash&&<button onClick={newProject} className="active"><Plus/>Neues Projekt</button>}
      {!versions&&<input type="search" aria-label="Projekte suchen" placeholder="Projekte suchen" value={filter} onChange={e=>search(e.target.value)}/>}
    </div>
    {versions?<><h3>{current.plan.name}</h3>
      <form className="versionForm" onSubmit={e=>{
        e.preventDefault();if(!name.trim())return;
        modify(revise(current,{versions:[{time:Date.now(),name:name.trim(),plan:current.plan},...current.versions]}));
        setName("");
      }}>
        <input aria-label="Versionsname" maxLength={70} value={name} onChange={e=>setName(e.target.value)} placeholder="z. B. Vor dem Architektentermin"/>
        <button disabled={!name.trim()} className="active"><History/>Version speichern</button>
      </form>
      <p>Bis zu zehn automatische Sicherungen und deine benannten Versionen. Beim Öffnen entsteht eine neue Projektkopie.</p>
      {current.versions.map((v,i)=><div className="versionRow" key={v.time+"-"+i}>
        <Thumbnail p={v.plan}/><div><strong>{v.name}</strong><small>{date(v.time)}</small></div>
        <button onClick={()=>copy({...v.plan,name:(v.plan.name+" · "+v.name).slice(0,80)})}><Copy/>Als Kopie öffnen</button>
        <button title="Version löschen" onClick={()=>{if(confirm("Diese Version endgültig löschen?"))modify(revise(current,{versions:current.versions.filter((_,k)=>k!==i)}))}}><Trash2/></button>
      </div>)}
    </>:<>
      <p>{trash?"Wiederherstellen behält alle Versionen.":"Auf diesem Gerät gespeichert. Für ein unabhängiges Backup das Projekt als JSON exportieren."}</p>
      {!list.length&&<p>{filter?"Keine Treffer.":"Der Papierkorb ist leer."}</p>}
      <div className="projectGrid">{list.map(row=><article key={row.id} className={current===row?"current":""}>
        <button className="projectTile" disabled={trash} onClick={()=>activate(row.id)}>
          <Thumbnail p={row.plan}/><strong>{row===current&&<Check/>}{row.plan.name}</strong>
          <small>{date(row.changed)} · {row.versions.length} Versionen</small>
        </button>
        <div className="row">{trash?
          <button onClick={()=>modify(revise(row,{trashed:false}))}><ArchiveRestore/>Wiederherstellen</button>:
          <button onClick={()=>copy({...row.plan,name:row.plan.name.slice(0,74)+" Kopie"})}><Copy/>Kopieren</button>}
          <button disabled={!trash&&!canTrash} title={trash?"Endgültig löschen":"In den Papierkorb"} onClick={()=>{
            if(trash){if(confirm("Projekt mit allen Versionen endgültig löschen?"))discard(row.id)}
            else modify(revise(row,{trashed:true}));
          }}><Trash2/></button>
        </div></article>)}</div>
    </>}
  </Modal>
}

export function ShareFile({p}:{p:Plan}){
  const file=useMemo(()=>sharedFile(p),[p]);
  const [failed,setFailed]=useState(false);
  return <>
    <strong>Projektdatei teilen</strong>
    <p>Komprimierte Kopie für „Projekt importieren“. Enthält Namen, Grundstück und Hinweise. Ohne Koordinaten, Planvorlage und Versionsverlauf.</p>
    <button className="export" onClick={()=>download(file)}><Download/>Datei laden · {Math.ceil(file.size/1024)} KB</button>
    {navigator.canShare?.({files:[file]})&&<button onClick={async()=>{
      try{await navigator.share({files:[file]})}catch(e){if((e as Error).name!=="AbortError")setFailed(true)}
    }}><Share2/>Datei teilen …</button>}
    {failed&&<small>Bitte stattdessen die Datei herunterladen.</small>}
  </>
}
