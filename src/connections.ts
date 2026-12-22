import {deckFor,deckRect} from "./deck";
import {modulesFor} from "./mounting";
import {along,hasBlind,type Electrical,type Plan} from "./model";

export const isLamp=(pt:Electrical)=>pt.kind==="Deckenleuchte"||pt.kind==="Wandleuchte";
export const illuminated=(pt:Electrical)=>pt.on??(pt.kind==="Deckenleuchte");
export function channels(pt:Electrical){
  return modulesFor(pt).flatMap((kind,i)=>{
    const type=kind==="Jalousieschalter"?"blind":kind==="Markisenschalter"?"awning":
      ["Lichtschalter","Doppelschalter","Taster","Dimmer"].includes(kind)?"lamp":null;
    if(!type)return [];
    return (kind==="Doppelschalter"?["A","B"]:[""]).map(key=>({
      type,id:i+"-"+kind+key,label:(pt.frame?(i+1)+" · ":"")+kind+(key?" "+key:"")
    }));
  });
}
type Target={type:string;i:number;uid?:number;name:string;x:number;y:number;active:boolean};
export function targets(p:Plan):Target[]{
  const lamps=(p.electrical??[]).flatMap((q,i)=>isLamp(q)?
    [{type:"lamp",uid:q.uid,i,name:q.kind+" "+(i+1),x:q.x,y:q.y,active:illuminated(q)}]:[]);
  const blinds=p.openings.flatMap((o,i)=>hasBlind(o,p)?[{
    type:"blind",uid:o.uid,i,name:(o.door?"Terrassentür ":"Fenster ")+(i+1),
    ...along(p.walls[o.wall],o.at),active:!!o.blindClosed}]:[]);
  const deck=deckFor(p),rect=deckRect(p,deck);
  const canopy={type:"awning",uid:0,i:0,name:"Terrassenmarkise",x:rect.x+rect.w/2,y:rect.y+rect.h/2,active:!!p.awning};
  return deck.enabled?[...lamps,...blinds,canopy]:[...lamps,...blinds];
}
// Only linked destinations need a stable ID. Neither AP reordering nor
// removing another device should ever redirect a switch.
export function connect(p:Plan,index:number,channel:string,target:Target,add:boolean){
  const n=structuredClone(p);
  const ids=new Set([...p.electrical??[],...p.openings].map(t=>t.uid));
  let uid=target.uid??1;
  if(target.uid===undefined)while(ids.has(uid))uid++;
  if(target.type==="lamp")n.electrical![target.i].uid=uid;
  if(target.type==="blind")n.openings[target.i].uid=uid;
  const source=n.electrical![index];
  const prev=source.links??[];
  source.links=add?[...prev,{channel,target:uid}]:prev.filter(l=>l.channel!==channel||l.target!==uid);
  return n;
}
export function cleanLinks(p:Plan){
  if(!p.electrical?.some(pt=>pt.links))return p;
  const dest=new Map(targets(p).map(t=>[t.uid,t.type]));
  let changed=false;
  const electrical=p.electrical.map(pt=>{
    if(!pt.links)return pt;
    const valid=channels(pt);
    const links=pt.links.filter(l=>valid.some(c=>c.id===l.channel&&c.type===dest.get(l.target)));
    if(links.length===pt.links.length&&links.length)return pt;
    changed=true;
    return {...pt,links:links.length?links:undefined};
  });
  return changed?{...p,electrical}:p;
}
export function connected(pt:Electrical,channel:string,list:Target[]){
  return list.filter(t=>pt.links?.some(l=>l.channel===channel&&l.target===t.uid));
}
export function operate(p:Plan,list:Target[]){
  const active=!list.every(t=>t.active);
  const n={...p};
  for(const t of list){
    if(t.type==="lamp"){
      if(n.electrical===p.electrical)n.electrical=p.electrical!.slice();
      n.electrical![t.i]={...p.electrical![t.i],on:active};
    }else if(t.type==="blind"){
      if(n.openings===p.openings)n.openings=p.openings.slice();
      n.openings[t.i]={...p.openings[t.i],blindClosed:active};
    }else n.awning=active;
  }
  return n;
}
