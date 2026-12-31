import {channels,targets} from "./connections";
import {accessPoints} from "./wifi";
import {modulesFor} from "./mounting";
import type {Electrical,Plan} from "./model";

export const sheets={
  plan:"Grundriss", site:"Lageplan", walls:"Wandplan", openings:"Wände und Öffnungen", rooms:"Raummaße",
  electric:"Elektroplan", devices:"Anschlussliste", switching:"Schaltübersicht", controls:"Schaltliste",
  wifi:"WLAN-Abdeckung", aps:"WLAN-Geräte"
};
export type Sheet=keyof typeof sheets;
export const allSheets=Object.keys(sheets) as Sheet[];
export const presets:Record<string,Sheet[]>={
  Gesamtplan:allSheets,
  Architektur:["plan","site","walls","openings","rooms"],
  Trockenbau:["plan","walls","openings","rooms"],
  Elektro:["plan","walls","electric","devices","switching","controls"],
  Netzwerk:["plan","electric","devices","wifi","aps"],
};
export function switchTargets(p:Plan){
  const hasAwning=p.awning||p.electrical?.some(pt=>channels(pt).some(c=>c.type==="awning"));
  return targets(p).filter(t=>(t.type!=="awning"||hasAwning)&&(!t.building||p.electrical?.some(d=>d.links?.some(l=>l.building===t.building&&l.target===t.uid))));
}
export function availableSheets(p:Plan,roomCount:number){
  const radio=!!accessPoints(p).length;
  const switches=p.electrical?.flatMap(pt=>channels(pt))??[];
  const switching=switches.length>0||switchTargets(p).length>0;
  return allSheets.filter(key=>{
    if(key==="site")return !!p.annexes?.length;
    if(key==="rooms")return roomCount>0;
    if(key==="wifi")return radio||!!p.peers?.some(c=>accessPoints(c).length);
    if(key==="aps")return radio;
    if(key==="devices"||key==="electric")return !!p.electrical?.length;
    if(key==="switching"||key==="controls")return switching;
    return true;
  });
}
export function networkDevice(pt:Electrical){
  return modulesFor(pt).some(k=>k==="Netzwerkdose"||k==="TV-Dose"||k==="WLAN-Access-Point");
}
export type PdfOptions={selected?:number[];networkOnly:boolean; included:Sheet[]; furniture:boolean; annotations:boolean; revision:string; name:string};
export function preset(name:string,available:Sheet[]):PdfOptions{
  return {networkOnly:name==="Netzwerk",included:presets[name].filter(k=>available.includes(k)),furniture:name!=="Trockenbau"&&name!=="Netzwerk",
    annotations:true,revision:"",name};
}
