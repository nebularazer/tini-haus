import {publicPlan} from "./buildings";
import {unzipSync,zipSync,strFromU8,strToU8} from "fflate";
import type {Plan} from "./model";

export async function readEntry(file:File,name:string,limit:number){
  if(file.size>250*1024*1024)throw Error("Archiv größer als 250 MB.");
  let found=false;
  const data=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
    if(entry.name!==name)return false;
    if(found||entry.originalSize>limit||entry.size>limit)throw Error("Ungültige Eintragsgröße.");
    found=true;
    return true;
  }});
  if(!found||!data[name]||data[name].length>limit)throw Error("Eintrag fehlt.");
  return strFromU8(data[name]);
}

export function sharedFile(p:Plan){
  const plan=publicPlan(p);
  const bytes=zipSync({"projekt.json":strToU8(JSON.stringify({version:1,plan}))});
  return new File([new Uint8Array(bytes)],p.name.replace(/[^\p{L}\p{N} _-]/gu,"_")+".tini.zip",{type:"application/zip"});
}
export function download(file:File){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(file);
  a.download=file.name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
