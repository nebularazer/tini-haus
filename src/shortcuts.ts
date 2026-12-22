import type {Sel,Member} from "./Drawing";
import {allMembers,entity,translate} from "./Editing";
import {editWall,moveWall} from "./geometryEdit";
import {angle,exteriorCount,len,tvStand,type Plan,type Point} from "./model";
import {mounting} from "./mounting";
import {slab} from "./slab";

export type Clip={source:Plan;sel:Sel;step:number};
export function copyable(p:Plan,s:Sel){
  return s.type!=="rooms"&&(s.type!=="walls"||s.i>=exteriorCount(p));
}
function members(p:Plan,s:Sel):Member[]{
  if(s.members)return s.members;
  if(s.type!=="items"&&s.type!=="electrical")return [];
  const selected:Member[]=[{type:s.type,i:s.i}];
  if(s.type==="items"&&p.items[s.i].kind==="Sideboard")
    p.items.forEach((f,i)=>{if(tvStand(p.items,f)===p.items[s.i])selected.push({type:"items",i})});
  return selected;
}

export function paste(p:Plan,{source,sel,step}:Clip):[Plan,Sel]|undefined{
  const {i,type}=sel, amount=step*30;
  const {W,H}=slab(p);
  const delta=(q:Point)=>({x:q.x+amount<=W?amount:-amount,y:q.y+amount<=H?amount:-amount});
  if(type==="openings"){
    const o=source.openings[i],v=p.walls[o.wall];
    if(!v||v.zone)return;
    const peers=p.openings.filter(b=>b.wall===o.wall);
    const candidates=[o.at,...peers.flatMap(b=>[1,-1].map(d=>b.at+d*((b.w+o.w)/2+10)))];
    const at=candidates.filter(t=>t>=o.w/2&&t+o.w/2<=len(v)&&
      peers.every(b=>Math.abs(t-b.at)>=(o.w+b.w)/2)).sort((a,b)=>Math.abs(a-o.at)-Math.abs(b-o.at))[0];
    if(at==null)return;
    return [{...p,openings:[...p.openings,{...o,at,uid:undefined}]},{type,i:p.openings.length}];
  }
  if(type==="walls"){
    const w=source.walls[i],d=delta({x:Math.max(w.x,w.end.x),y:Math.max(w.y,w.end.y)});
    if(Math.abs(w.x-w.end.x)>Math.abs(w.y-w.end.y))d.x=0;else d.y=0;
    const wall=p.walls.length;
    return [{...p,walls:[...p.walls,moveWall(w,d)],openings:[...p.openings,
      ...source.openings.filter(o=>o.wall===i).map(o=>({...o,wall,uid:undefined}))]},{type,i:wall}];
  }
  if(type==="marks"){
    const m=source.marks![i],{x,y}=delta(m);
    return [{...p,marks:[...p.marks??[],{...m,x:m.x+x,y:m.y+y,end:{x:m.end.x+x,y:m.end.y+y}}]},
      {type,i:p.marks?.length??0}];
  }
  const list=members(source,sel);
  if(!list.length)return;
  const values=list.map(m=>entity(source,m));
  const d=delta({x:Math.max(...values.map(q=>q.x)),y:Math.max(...values.map(q=>q.y))});
  const result={...p,items:[...p.items],electrical:[...p.electrical??[]]};
  const copies:Member[]=[],groups=new Map<number,number>();
  let id=Math.max(0,...allMembers(p).map(m=>entity(p,m).group??0));
  for(const m of list){
    const f=entity(source,m);
    if(f.group&&!groups.has(f.group))groups.set(f.group,++id);
    const location={x:f.x+d.x,y:f.y+d.y,group:f.group?groups.get(f.group):undefined};
    copies.push({type:m.type,i:result[m.type].length});
    if("w" in f)result.items.push({...f,...location});
    else{
      const face=mounting(source,f);
      if(list.length===1&&face&&face.distance<1){
        const a=angle(source.walls[face.wall]);
        const sign=Math.abs(Math.cos(a))>.7?Math.sign(d.x*Math.cos(a)):Math.sign(d.y*Math.sin(a));
        location.x=f.x+Math.cos(a)*sign*amount;location.y=f.y+Math.sin(a)*sign*amount;
      }
      result.electrical.push({...f,...location,uid:undefined,links:undefined,actions:undefined});
    }
  }
  return [result,copies.length===1?copies[0]:{...copies[0],members:copies}];
}

export function nudge(p:Plan,s:Sel,d:Point){
  const list=members(p,s);
  if(list.length)return translate(p,list,d);
  if(s.type==="walls"&&s.i>=exteriorCount(p))return editWall(p,s.i,moveWall(p.walls[s.i],d));
  if(s.type==="openings"){
    const openings=p.openings.slice(),o=openings[s.i],a=angle(p.walls[o.wall]);
    const step=d.x||d.y,axis=d.x?Math.cos(a):Math.sin(a);
    openings[s.i]={...o,at:o.at+(axis< -1e-6?-step:step)};
    return {...p,openings};
  }
  if(s.type==="marks"){
    const marks=p.marks!.slice(),m=marks[s.i];
    marks[s.i]={...m,x:m.x+d.x,y:m.y+d.y,end:{x:m.end.x+d.x,y:m.end.y+d.y}};
    return {...p,marks};
  }
}
