import {type Plan,clamp,fits,len} from "./model";

import {shell,boundsOf,validOutline} from "./outline";
// Legacy rectangles keep their original wall order and coordinate system.
export function slab(p:Plan){
  if(p.outline)return boundsOf(p.outline);
  return {W:p.walls[0].end.x,H:p.walls[1].end.y};
}
export {shell} from "./outline";
export function validSlab(p:Plan){
  const {W,H}=slab(p);
  if(W<200||H<200||W>5000||H>5000)return false;
  if(p.outline){
    const {x,y}=boundsOf(p.outline);
    return x===0&&y===0&&validOutline(p)&&[p.deck,p.outdoor].every(d=>{
      if(!d)return true;
      const a=p.outline![d.side],b=p.outline![(d.side+1)%p.outline!.length];
      return a&&d.offset>=0&&d.offset+d.width<=Math.hypot(a.x-b.x,a.y-b.y)+.000001;
    });
  }
  if(p.walls.length<4||[p.deck,p.outdoor].some(d=>d&&d.side>3))return false;
  const outer=shell(W,H,p.walls.slice(0,4).map(v=>v.t));
  if(!outer.every((v,i)=>{
    const w=p.walls[i];
    return !w.zone&&v.x===w.x&&v.y===w.y&&v.end.x===w.end.x&&v.end.y===w.end.y;
  }))return false;
  if([p.deck,p.outdoor].some(d=>d&&d.width+d.offset>(d.side%2?H:W)+.000001))return false;
  return [...p.labels,...p.items,...p.electrical??[],...p.walls.flatMap(v=>[v,v.end])]
    .every(q=>q.x>=0&&q.y>=0&&q.x<=W&&q.y<=H);
}
export function resizeSlab(p:Plan,W:number,H:number){
  if(p.outline)return;
  const old=slab(p);
  const next=structuredClone(p);
  const outer=p.walls.slice(0,4);
  const resized=shell(W,H,outer.map(w=>w.t));
  resized.forEach((v,i)=>Object.assign(next.walls[i],v));
  for(const w of next.walls.slice(4)){
    for(const q of [w,w.end]){
      if(Math.abs(q.x-outer[1].x)<.1)q.x=resized[1].x;
      if(Math.abs(q.y-outer[2].y)<.1)q.y=resized[2].y;
    }
  }
  for(const q of next.electrical??[]){
    if(Math.abs(q.x-old.W)<.1||Math.abs(q.x-old.W+outer[1].t)<.1)q.x+=W-old.W;
    if(Math.abs(q.y-old.H)<.1||Math.abs(q.y-old.H+outer[2].t)<.1)q.y+=H-old.H;
  }
  for(const d of [next.deck,next.outdoor]){
    if(!d)continue;
    const limit=d.side%2?H:W;
    if(d.width===(d.side%2?old.H:old.W)&&d===next.deck)d.width=limit;
    if(d===next.deck&&!next.deck?.enabled)d.width=Math.min(d.width,limit);
    d.offset=clamp(d.offset,0,Math.max(0,limit-d.width));
  }
  if(!validSlab(next)||!fits(next)||next.walls.slice(4).some((w,i)=>{
    const was=p.walls[i+4];
    return (w.end.x-w.x)*(was.end.x-was.x)+(w.end.y-w.y)*(was.end.y-was.y)<=0||len(w)<10;
  }))return;
  return next;
}
