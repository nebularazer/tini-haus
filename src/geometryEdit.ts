import {angle,along,clamp,dist,exteriorCount,len,project,tvStand,type Wall,type Plan,type Point,type Item} from "./model";
import {mounting} from "./mounting";

const xy=({x,y}:Point)=>({x,y});
const tangent=(v:Wall,q:Point)=>(q.x-v.x)*Math.cos(angle(v))+(q.y-v.y)*Math.sin(angle(v));
export const normal=(v:Wall,q:Point)=>(q.y-v.y)*Math.cos(angle(v))-(q.x-v.x)*Math.sin(angle(v));
function local(v:Wall,at:number,d:number){
  const pt=along(v,at);
  return {x:pt.x-Math.sin(angle(v))*d,y:pt.y+Math.cos(angle(v))*d};
}
export function resizeWall(v:Wall,length:number,degrees=angle(v)*180/Math.PI){
  const a=degrees*Math.PI/180;
  return {...v,end:{x:v.x+length*Math.cos(a),y:v.y+length*Math.sin(a)}};
}
export function moveWall(v:Wall,delta:Point){
  const move=(q:Point)=>({x:q.x+delta.x,y:q.y+delta.y});
  return {...v,...move(v),end:move(v.end)};
}

// End joints keep their identity. A T junction keeps its distance along the
// host unless shortening the wall would put it beyond the end.
function mapped(v:Wall,w:Wall,at:number){
  if(at<.001)return 0;
  if(at>=len(v)-.001)return len(w);
  if(Math.abs(Math.sin(angle(v)-angle(w)))<1e-7&&dist(v.end,w.end)<.001)
    return clamp(tangent(w,along(v,at)),0,len(w));
  return Math.min(at,len(w));
}
export function editWall(p:Plan,index:number,next:Wall):Plan{
  const v=p.walls[index], walls=p.walls.slice();
  walls[index]=next;
  if(dist(v,next)<1e-7&&dist(v.end,next.end)<1e-7)return {...p,walls};
  for(let i=exteriorCount(p);i<walls.length;i++){
    if(i===index)continue;
    const w=walls[i];
    const join=(q:Point)=>{
      const hit=project(v,q);
      if(hit.d>.01)return xy(q);
      return along(next,mapped(v,next,hit.at));
    };
    walls[i]={...w,...join(w),end:join(w.end)};
  }
  return {...p,walls};
}

export function furnitureFace(v:Wall,f:Item){
  const a=f.r*Math.PI/180-angle(v),c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
  const d=normal(v,f),at=tangent(v,f);
  return {at,side:d>=0?1:-1,gap:Math.abs(d)-(v.t+s*f.w+c*f.d)/2,width:c*f.w+s*f.d};
}
export function nearestFace(p:Plan,f:Item){
  const candidates=p.walls.flatMap((v,i)=>{
    const face=furnitureFace(v,f);
    return v.open||v.zone||face.at<0||face.at>len(v)||face.gap< -Math.max(v.t/2,10)?[]:[{...face,i}];
  });
  return candidates.sort((a,b)=>Math.abs(a.gap)-Math.abs(b.gap))[0];
}
export function againstWall(p:Plan,f:Item){
  const face=nearestFace(p,f);
  if(!face)return;
  const v=p.walls[face.i];
  return local(v,face.at,normal(v,f)-face.side*face.gap);
}

// Reconstruct associations from exact snapped coordinates. No array indexes
// need to be persisted or rewritten after a deletion.
function anchor(p:Plan,q:Point,radius:number){
  let best=radius, result:((n:Plan)=>Point)|undefined;
  function consider(read:(n:Plan)=>Point,priority=0){
    const d=dist(q,read(p));
    if(d<=radius&&d-priority<=best){best=d-priority;result=read}
  }
  p.walls.forEach((v,i)=>{
    const {at:t,d}=project(v,q);
    if(d>radius+v.t/2)return;
    for(const side of v.zone?[0]:[-1,1,0]){
      const read=(n:Plan,at:number)=>local(n.walls[i],at,side*n.walls[i].t/2);
      consider(n=>read(n,mapped(v,n.walls[i],t)));
      for(const end of [false,true])consider(n=>read(n,end?len(n.walls[i]):0),4);
    }
  });
  p.openings.forEach((o,i)=>{
    if(project(p.walls[o.wall],q).d>radius+p.walls[o.wall].t/2)return;
    for(const edge of [-.5,0,.5])for(const side of [-1,0,1]){
      consider(n=>{
        const b=n.openings[i],w=n.walls[b.wall];
        return local(w,b.at+edge*b.w,side*w.t/2);
      },6);
    }
  });
  return result;
}
export function snapDimension(p:Plan,q:Point){
  return anchor(p,q,10)?.(p);
}
export function follows(p:Plan,q:Point){
  return !!anchor(p,q,.001);
}
export function followGeometry(p:Plan,n:Plan){
  if(p.walls===n.walls&&p.openings===n.openings)return n;
  if(n.walls.length!==p.walls.length||n.openings.length!==p.openings.length||exteriorCount(p)!==exteriorCount(n))return n;
  const changed=new Set<number>();
  p.walls.forEach((v,i)=>{
    const w=n.walls[i];
    if(v.t!==w.t||dist(v,w)>1e-7||dist(v.end,w.end)>1e-7)changed.add(i);
  });
  if(!changed.size&&!p.openings.some((o,i)=>o.at!==n.openings[i].at||o.w!==n.openings[i].w||o.wall!==n.openings[i].wall))return n;
  const result={...n};
  if(n.marks?.length)result.marks=n.marks.map(m=>{
    if(m.text!=null||m.free)return m;
    const move=(pt:Point)=>anchor(p,pt,.001)?.(n)??xy(pt);
    return {...m,...move(m),end:move(m.end)};
  });
  if(!changed.size)return result;
  // Changing the wall's length alone must not stretch its furnishings.
  function relocate(pt:Point,i:number){
    const v=p.walls[i],w=n.walls[i],d=normal(v,pt);
    const offset=d+Math.sign(d)*(w.t-v.t)/2;
    const shift=dist(v,w)<.001||dist(v.end,w.end)<.001;
    const at=shift&&Math.abs(Math.sin(angle(w)-angle(v)))<1e-7?tangent(w,pt):tangent(v,pt);
    return local(w,at,offset);
  }
  result.items=n.items.map((f,i)=>{
    const original=p.items[i];
    if(!original||dist(f,original)>.001||original.detached)return f;
    const support=tvStand(p.items,original);
    if(support?.detached)return f;
    const face=nearestFace(p,support??original);
    if(!face||Math.abs(face.gap)>3||!changed.has(face.i))return f;
    const rotation=(angle(n.walls[face.i])-angle(p.walls[face.i]))*180/Math.PI;
    return {...f,...relocate(f,face.i),r:(f.r+rotation)%360};
  });
  if(n.electrical)result.electrical=n.electrical.map((pt,i)=>{
    const old=p.electrical?.[i];
    if(!old||dist(old,pt)>.001)return pt;
    const face=mounting(p,old);
    if(!face||face.distance>1||!changed.has(face.wall))return pt;
    const moved={...pt,...relocate(old,face.wall)};
    const target=mounting(n,moved);
    if(target&&target.wall===face.wall)return {...pt,x:target.x,y:target.y};
    return moved;
  });
  return result;
}
