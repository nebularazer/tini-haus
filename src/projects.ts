import {stableJSON} from "./share";
import {garden,original,type Plan} from "./model";

export type Revision={name:string; time:number; plan:Plan; automatic?:boolean};
export type Project={
  id:string; revision:string; changed:number; plan:Plan;
  versions:Revision[]; trashed?:boolean;
};
export type Library={projects:Project[];active:string};
export function createProject(plan:Plan):Project{
  return {id:crypto.randomUUID(),revision:crypto.randomUUID(),changed:Date.now(),plan,versions:[]};
}
export function revise(project:Project,change:Partial<Project>):Project{
  return {...project,...change,changed:Date.now(),revision:crypto.randomUUID()};
}
export function edited(project:Project,plan:Plan):Project{
  const time=Date.now();
  let versions=project.versions;
  if(!versions.length || time-versions[0].time>=5*60*1000){
    const previous={plan:project.plan,name:"Automatische Sicherung",time:project.changed,automatic:true};
    const keep=versions.filter(v=>v.automatic).slice(0,9);
    versions=[previous,...versions.filter(v=>!v.automatic||keep.includes(v))];
  }
  return revise(project,{plan,versions});
}
export function uniqueName(plans:Plan[],name:string){
  let candidate=name;
  for(let n=2;plans.some(p=>p.name===candidate);n++){
    const suffix=" "+n;
    candidate=name.slice(0,80-suffix.length)+suffix;
  }
  return candidate;
}
let connection:Promise<IDBDatabase>|undefined;
function open(){
  return connection??=new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open("tini-projects",1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore("projects",{keyPath:"id"});
      req.result.createObjectStore("state");
    };
    req.onblocked=()=>reject(Error("Datenbank blockiert"));
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)};
  });
}
function done(tx:IDBTransaction){
  return new Promise<void>((resolve,reject)=>{
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error??Error("Versionskonflikt"));
  });
}
type Index={ids:string[];active:string};
export async function loadLibrary():Promise<Library>{
  const db=await open();
  const tx=db.transaction(["projects","state"]);
  const index=tx.objectStore("state").get("index");
  const records=tx.objectStore("projects").getAll();
  await done(tx);
  const state:Index|undefined=index.result;
  if(state){
    const rows=new Map<string,Project>(records.result.map(p=>[p.id,p]));
    const projects=state.ids.map(id=>rows.get(id)!);
    if(projects.some(p=>!p)||!projects.some(p=>!p.trashed))throw Error("Projektindex unvollständig");
    return {projects,active:state.active};
  }
  // Import once, atomically. Keep the old browser data untouched as a fallback.
  const source=localStorage.getItem("tini-1");
  let plans:Plan[]=[];
  if(source){
    const {validate}=await import("./files");
    const rows=JSON.parse(source);
    if(!Array.isArray(rows))throw Error();
    plans=rows.map(plan=>validate({version:1,plan}));
  }
  let active=Number(localStorage.getItem("tini-active"));
  if(!plans.length||!localStorage.getItem("tini-garden-v3")){
    const legacy=stableJSON({...original,name:"Entwurf 1"});
    plans=[garden,...plans.filter(p=>stableJSON(p)!==legacy)];
    active=0;
  }
  const projects=plans.map(createProject);
  const library={projects,active:(projects[active]??projects[0]).id};
  const write=db.transaction(["projects","state"],"readwrite");
  const check=write.objectStore("state").get("index");
  check.onsuccess=()=>{
    if(check.result)return;
    for(const row of projects)write.objectStore("projects").add(row);
    write.objectStore("state").add({ids:projects.map(p=>p.id),active:library.active},"index");
  };
  await done(write);
  return check.result?loadLibrary():library;
}

// Compare revisions inside the same transaction so a stale tab cannot overwrite another edit.
export async function persist(previous:Library,current:Library){
  const db=await open();
  const tx=db.transaction(["projects","state"],"readwrite");
  const store=tx.objectStore("projects"),state=tx.objectStore("state");
  const before=new Map(previous.projects.map(p=>[p.id,p]));
  const after=new Map(current.projects.map(p=>[p.id,p]));
  const added=current.projects.filter(p=>!before.has(p.id));
  const removed=previous.projects.filter(p=>!after.has(p.id));
  for (const project of previous.projects){
    const next=after.get(project.id);
    if(project===next)continue;
    const existing=store.get(project.id);
    existing.onsuccess=()=>{
      if(existing.result?.revision!==project.revision){tx.abort();return}
      if(next)store.put(next);else store.delete(project.id);
    };
  }
  for(const p of added)store.add(p);
  const req=state.get("index");
  req.onsuccess=()=>{
    const index:Index=req.result;
    index.ids=index.ids.filter(id=>!removed.some(p=>p.id===id)).concat(added.map(p=>p.id));
    if(index.ids.includes(current.active))index.active=current.active;
    state.put(index,"index");
  };
  await done(tx);
}
