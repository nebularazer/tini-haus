import {deckFor,deckRect} from "./deck";
import {channels} from "./channels";
export {channels} from "./channels";
import {along,hasBlind,type Electrical,type Plan} from "./model";

export const isLamp=(pt:Electrical)=>pt.kind==="Deckenleuchte"||pt.kind==="Wandleuchte";
export const illuminated=(pt:Electrical)=>pt.on??(pt.kind==="Deckenleuchte");
type Target={building?:string;type:string;i:number;uid?:number;name:string;x:number;y:number;active:boolean};
export function targets(p:Plan):Target[]{
  return [...localTargets(p),...(p.peers??[]).flatMap(peer=>localTargets(peer).map(t=>({
    ...t,building:peer.buildingId??"main",name:(peer.buildingId?peer.name:"Haupthaus")+" · "+t.name
  })))];
}
function owner(p:Plan,t:Target){
  return t.building?p.peers!.find(c=>(c.buildingId??"main")===t.building)!:p;
}
function localTargets(p:Plan):Target[]{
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
  const dest=owner(n,target);
  const ids=new Set([...dest.electrical??[],...dest.openings].map(t=>t.uid));
  let uid=target.uid??1;
  if(target.uid===undefined)while(ids.has(uid))uid++;
  if(target.type==="lamp")dest.electrical![target.i].uid=uid;
  if(target.type==="blind")dest.openings[target.i].uid=uid;
  const source=n.electrical![index];
  const prev=source.links??[];
  source.links=add?[...prev,{channel,target:uid,building:target.building}]:prev.filter(l=>l.channel!==channel||l.target!==uid||l.building!==target.building);
  return n;
}
// The index in a channel ID refers to the position of its module in the frame.
export function reorderChannels(pt:Electrical,order:number[]){
  function remap<T extends {channel:string}>(rows?:T[]){
    return rows?.flatMap(row=>{
      const [old,kind]=row.channel.split("-");
      const index=order.indexOf(Number(old));
      return index<0?[]:[{...row,channel:index+"-"+kind}];
    });
  }
  return {links:remap(pt.links),actions:remap(pt.actions)};
}
export function cleanLinks(p:Plan){
  if(!p.electrical?.some(pt=>pt.links||pt.actions))return p;
  const dest=new Map(targets(p).map(t=>[(t.building??"")+":"+t.uid,t.type]));
  let changed=false;
  const electrical=p.electrical.map(pt=>{
    if(!pt.links&&!pt.actions)return pt;
    const valid=channels(pt);
    const actions=pt.actions?.filter(a=>valid.some(c=>c.id===a.channel));
    const links=pt.links?.filter(l=>valid.some(c=>c.id===l.channel&&((l.building&&!p.peers)||c.type===dest.get((l.building??"")+":"+l.target))));
    if(links?.length===pt.links?.length&&actions?.length===pt.actions?.length&&links?.length!==0&&actions?.length!==0)return pt;
    changed=true;
    return {...pt,links:links?.length?links:undefined,actions:actions?.length?actions:undefined};
  });
  return changed?{...p,electrical}:p;
}
export function connected(pt:Electrical,channel:string,list:Target[]){
  return list.filter(t=>pt.links?.some(l=>l.channel===channel&&l.target===t.uid&&l.building===t.building));
}
export function operate(p:Plan,list:Target[]){
  const active=!list.every(t=>t.active);
  const n=structuredClone(p);
  for(const t of list){
    const dest=owner(n,t);
    if(t.type==="lamp")dest.electrical![t.i].on=active;
    else if(t.type==="blind")dest.openings[t.i].blindClosed=active;
    else dest.awning=active;
  }
  return n;
}
