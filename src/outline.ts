import {exteriorCount,along,angle,dist,fits,len,project,type Plan,type Point,type Wall} from "./model";

export function shell(W:number,H:number,[top,right,bottom,left]:number[]=[32,32,32,32]):Wall[]{
  return [
    {x:0,y:top/2,end:{x:W,y:top/2},t:top},
    {x:W-right/2,y:0,end:{x:W-right/2,y:H},t:right},
    {x:0,y:H-bottom/2,end:{x:W,y:H-bottom/2},t:bottom},
    {x:left/2,y:0,end:{x:left/2,y:H},t:left},
  ];
}
export const signedArea=(r:Point[])=>r.reduce((s,a,i)=>{
  const b=r[(i+1)%r.length];return s+a.x*b.y-a.y*b.x;
},0)/2;
export const rectangle=(w:number,h:number)=>[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}];
export const boundsOf=(r:Point[])=>{
  const xs=r.map(q=>q.x),ys=r.map(q=>q.y),x=Math.min(...xs),y=Math.min(...ys);
  return {x,y,W:Math.max(...xs)-x,H:Math.max(...ys)-y};
};
export function normalized(r:Point[]){
  const {x,y}=boundsOf(r);
  const pts=r.map(q=>({x:q.x-x,y:q.y-y}));
  return signedArea(pts)<0?pts.reverse():pts;
}
export function edges(r:Point[],t:number[]):Wall[]{
  return r.map((q,i)=>({...q,end:r[(i+1)%r.length],t:t[i]}));
}
const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
export function simple(r:Point[]){
  if(r.length<3||r.length>64||signedArea(r)<1)return false;
  return r.every((a,i)=>{
    const b=r[(i+1)%r.length];
    if(dist(a,b)<10)return false;
    return r.every((c,j)=>{
      const d=r[(j+1)%r.length];
      return j<=i||j===i+1||(i===0&&j===r.length-1)||
        Math.max(a.x,b.x)<Math.min(c.x,d.x)||Math.max(a.y,b.y)<Math.min(c.y,d.y)||
        Math.max(c.x,d.x)<Math.min(a.x,b.x)||Math.max(c.y,d.y)<Math.min(a.y,b.y)||
        cross(a,b,c)*cross(a,b,d)>0||cross(c,d,a)*cross(c,d,b)>0;
    });
  });
}
// Intersect adjacent parallel offsets to get mitred corners, including re-entrant angles.
export function inset(r:Point[],distances:number[]){
  const normals=r.map((a,i)=>{
    const b=r[(i+1)%r.length],l=dist(a,b);
    return {x:(a.y-b.y)/l,y:(b.x-a.x)/l};
  });
  return r.map((q,i)=>{
    const j=(i+r.length-1)%r.length,a=normals[j],b=normals[i],u=distances[j],v=distances[i];
    const det=a.x*b.y-b.x*a.y;
    if(Math.abs(det)<1e-7)return {x:q.x+b.x*v,y:q.y+b.y*v};
    return {x:q.x+(b.y*u-a.y*v)/det,y:q.y+(a.x*v-b.x*u)/det};
  });
}
export function inner(p:Plan){
  return inset(p.outline!,p.walls.map(v=>v.t));
}
export function inside(r:Point[],q:Point){
  let hit=false;
  for(let i=0;i<r.length;i++){
    const a=r[i],b=r[(i+1)%r.length];
    if((a.y>q.y)!==(b.y>q.y)&&q.x<a.x+(b.x-a.x)*(q.y-a.y)/(b.y-a.y))hit=!hit;
    if(Math.abs(cross(a,b,q))<.001&&(q.x-a.x)*(q.x-b.x)<=.001&&(q.y-a.y)*(q.y-b.y)<=.001)return true;
  }
  return hit;
}
function within(r:Point[],w:Wall){
  if(!inside(r,w)||!inside(r,w.end))return false;
  const stops=[0,len(w)];
  for(let i=0;i<r.length;i++){
    const a=r[i],b=r[(i+1)%r.length];
    if(cross(w,w.end,a)*cross(w,w.end,b)<0&&cross(a,b,w)*cross(a,b,w.end)<0)return false;
    const q=project(w,a);if(q.d<.001)stops.push(q.at);
  }
  stops.sort((a,b)=>a-b);
  return stops.slice(1).every((n,i)=>inside(r,along(w,(n+stops[i])/2)));
}
export function validOutline(p:Plan){
  const r=p.outline!;
  if(!simple(r)||p.walls.length<r.length)return false;
  const t=p.walls.slice(0,r.length).map(w=>w.t);
  const mid=inset(r,t.map(v=>v/2)),room=inset(r,t);
  if(!simple(room)||!simple(mid))return false;
  const expected=edges(mid,t);
  if(!expected.every((v,i)=>{
    const w=p.walls[i],a=room[i],b=room[(i+1)%r.length];
    return !w.zone&&dist(w,v)<.001&&dist(w.end,v.end)<.001&&inside(r,a)&&
      (v.end.x-v.x)*(b.x-a.x)+(v.end.y-v.y)*(b.y-a.y)>0&&
      (b.x-a.x)*(r[(i+1)%r.length].x-r[i].x)+(b.y-a.y)*(r[(i+1)%r.length].y-r[i].y)>0;
  }))return false;
  for(const o of p.openings){
    if(o.wall>=r.length)continue;
    const i=o.wall,w=expected[i],j=(i+1)%r.length,c=Math.cos(angle(w)),s=Math.sin(angle(w));
    const margin=(a:Point,b:Point)=>Math.abs((a.x-b.x)*c+(a.y-b.y)*s);
    if(o.at-o.w/2<margin(w,r[i])-.001||o.at+o.w/2>len(w)-margin(w.end,r[j])+.001)return false;
  }
  return p.walls.slice(r.length).every(w=>within(r,w))&&
    [...p.labels,...p.items,...p.electrical??[]].every(q=>inside(r,q));
}
export function reshape(p:Plan,raw:Point[],thickness:number){
  const r=normalized(raw),{W,H}=boundsOf(r);
  if(W<200||H<200||W>5000||H>5000||!simple(r)||!(thickness>=4&&thickness<=60))return;
  const count=exteriorCount(p);
  const oldRing=p.outline??rectangle(p.walls[0].end.x,p.walls[1].end.y);
  const oldEdges=edges(oldRing,oldRing.map(()=>0)),nextEdges=edges(r,r.map(()=>0));
  const rect=rectangle(W,H);
  const isRect=r.length===4&&r.every((q,i)=>dist(q,rect[i])<.001);
  const t=r.map((_,i)=>r.length===count?p.walls[i].t:thickness);
  const outer=isRect?shell(W,H,t):edges(inset(r,t.map(v=>v/2)),t);
  outer.forEach((v,i)=>{
    const source=oldEdges.findIndex(w=>project(w,along(nextEdges[i],len(nextEdges[i])/2)).d<.01);
    if(source>=0){v.material=p.walls[source].material;v.open=p.walls[source].open}
  });
  const result:Plan={...p,outline:isRect?undefined:r,walls:[...outer,...p.walls.slice(count)],openings:[]};
  for(const o of p.openings){
    if(o.wall>=count){result.openings.push({...o,wall:o.wall-count+r.length});continue}
    const old=p.walls[o.wall],q=along(old,o.at);
    const match=outer.map((v,wall)=>({...project(v,q),wall,v}))
      .filter(m=>m.d<Math.max(old.t,thickness)&&Math.abs(Math.sin(angle(m.v)-angle(old)))<.02)
      .sort((a,b)=>a.d-b.d)[0];
    if(!match)return;
    const reverse=Math.cos(angle(old)-angle(match.v))<0;
    result.openings.push({...o,wall:match.wall,at:match.at,
      flip:(o.flip??(!p.outline&&[2,3].includes(o.wall)))!==reverse,hingeRight:!!o.hingeRight!==reverse});
  }
  // Keep outdoor attachments on the same physical frontage even after
  // inserting a corner or reversing the direction of an old rectangle edge.
  if(result.deck&&!result.deck.enabled)result.deck=undefined;
  for(const key of ["deck","outdoor"] as const){
    const d=result[key];if(!d)continue;
    const edge=oldEdges[d.side],offset=d.offset+d.width/2;
    const q=along(edge,!p.outline&&d.side>=2?len(edge)-offset:offset);
    const match=nextEdges.map((v,side)=>({...project(v,q),side,v}))
      .find(m=>m.d<.01&&m.at>=d.width/2-.001&&m.at<=len(m.v)-d.width/2+.001);
    if(!match)return;
    const at=isRect&&match.side>=2?len(match.v)-match.at:match.at;
    Object.assign(result,{[key]:{...d,side:match.side,offset:Math.max(0,at-d.width/2)}});
  }
  if(!result.deck)result.deck={enabled:false,side:0,offset:0,depth:200,width:Math.min(W,320)};
  if(!isRect&&!p.deck?.enabled)result.deck=undefined;
  if(result.walls.length>200||(!isRect&&!validOutline(result))||!fits(result))return;
  return result;
}
