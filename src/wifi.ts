import {sitePoint} from "./annex";
import {housePoint} from "./parcel";
import {inside,inner} from "./outline";
import {slab} from "./slab";
import { exteriorCount, clamp,project,radios,type Plan,type Electrical,type Point} from "./model";
import {deckFor,deckRect} from "./deck";

export const bands = [2.4,5,6];
export const bandName = (n:number) => String(n).replace(".",",")+" GHz";
export const accessPoints = (p:Plan) => (p.electrical??[]).filter(pt=>pt.kind==="WLAN-Access-Point");
export const profile = (pt:Electrical) => pt.radio ?? radios[0];
export const supports = (pt:Electrical,band:number) => band!==6 || ![radios[1],radios[3]].some(r=>r===profile(pt));
export const legend = [
  [-55,"#16976c","Sehr gut"],[-67,"#83c948","Gut"],[-75,"#ffcf49","Mittel"],
  [-85,"#f17748","Schwach"],[-Infinity,"#82334b","Sehr schwach"],
] as const;
export const material = (p:Plan,i:number) => p.walls[i].material ?? (i < exteriorCount(p)?"Holz":"Trockenbau");

// Illustrative indoor log-distance model. Coordinates and heights are cm.
// Intersect the actual path at its height, including sills and door lintels.
export function network(p:Plan){
  return [...accessPoints(p),...(p.peers??[]).flatMap(c=>accessPoints(c).map(pt=>({
    ...pt,...housePoint(p,sitePoint(c,pt)),height:pt.height??c.height
  })))];
}
export function receiver(p:Plan,points=network(p),height=120) {
  const band=p.band??5;
  const walls=[p,...p.peers??[]].flatMap(c=>c.walls.flatMap((wall,i)=>{
    const w=c===p?wall:{...wall,...housePoint(p,sitePoint(c,wall)),end:housePoint(p,sitePoint(c,wall.end))};
    const dx=w.end.x-w.x,dy=w.end.y-w.y;
    const loss={Trockenbau:4,Holz:7,Ziegel:11,Beton:18}[material(c,i)];
    return w.zone||w.open?[]:[{x:w.x,y:w.y,dx,dy,length:Math.hypot(dx,dy),loss:loss*(i < exteriorCount(c)?1.5:1),
      holes:c.openings.filter(o=>o.wall===i)}];
  }));
  const sources=points.flatMap((pt,index)=>supports(pt,band)?[{
    ...pt,index,z:clamp(pt.height??p.height,0,index<accessPoints(p).length?p.height:500),
    reference:(pt.power??17)-40-20*Math.log10(band/2.4),
  }]:[]);
  return (x:number,y:number)=>{
    let db=-Infinity,index=-1;
    for(const ap of sources){
      const dx=x-ap.x,dy=y-ap.y;
      const meters=Math.hypot(dx,dy,height-ap.z)/100;
      let signal=ap.reference-26*Math.log10(Math.max(1,meters));
      if(signal<=db) continue;
      for(const w of walls){
        const det=dx*w.dy-dy*w.dx;
        if(!det) continue;
        const ax=w.x-ap.x,ay=w.y-ap.y;
        const t=(ax*w.dy-ay*w.dx)/det;
        if(t<=0||t>=1) continue;
        const u=(ax*dy-ay*dx)/det;
        if(u<0||u>=1) continue;
        const z=ap.z+(height-ap.z)*t;
        let loss=w.loss;
        for(const o of w.holes) if(Math.abs(o.at-u*w.length)<o.w/2 && z>=o.s && z<=o.s+o.h){
          loss=o.style==="Durchgang"?0:o.door && !o.style?3:6;
          break;
        }
        signal-=loss*(band===2.4?.72:band===6?1.15:1);
        if(signal<=db) break;
      }
      if(signal>db){db=signal;index=ap.index}
    }
    return {db,index};
  };
}

export function coverage(p:Plan) {
  const {W,H}=slab(p);
  const read=receiver(p);
  const ring=p.outline&&inner(p);
  let good=0,total=0;
  for(let y=50;y<H-32;y+=40) for(let x=50;x<W-32;x+=40){
    if(ring&&!inside(ring,{x,y}))continue;
    total++;
    if(read(x,y).db>=-67) good++;
  }
  return Math.round(100*good/(total||1));
}

// Greedily improve the weakest samples, giving the terrace half weight.
export function suggest(p:Plan,count:number) {
  const {W,H}=slab(p);
  const ring=p.outline&&inner(p);
  const targets:Point[]=[];
  const step=Math.max(1,Math.sqrt(W*H/1800000));
  for(let x=70;x<W-32;x+=90*step) for(let y=70;y<H-32;y+=90*step) if(!ring||inside(ring,{x,y}))targets.push({x,y});
  const deck=deckFor(p),r=deckRect(p,deck);
  if(deck.enabled) for(let x=55;x<r.w;x+=120) for(let y=55;y<r.h;y+=120) {
    const a=r.rotation*Math.PI/180,dx=x-r.w/2,dy=y-r.h/2;
    targets.push({x:r.x+r.w/2+dx*Math.cos(a)-dy*Math.sin(a),y:r.y+r.h/2+dx*Math.sin(a)+dy*Math.cos(a)});
  }
  const candidates:Electrical[]=[];
  for(let x=100;x<W-60;x+=100*step) for(let y=80;y<H-60;y+=85*step){
    if(ring&&!inside(ring,{x,y}))continue;
    const pt:Electrical={x,y,kind:"WLAN-Access-Point",note:""};
    if(p.walls.some(w=>!w.zone&&project(w,pt).d<w.t/2+20)) continue;
    if(p.electrical?.some(l=>l.kind==="Deckenleuchte"&&Math.hypot(x-l.x,y-l.y)<45)) continue;
    candidates.push(pt);
  }
  const scores=candidates.map(pt=>{
    const read=receiver(p,[pt]);
    return targets.map(q=>clamp(read(q.x,q.y).db,-98,-56));
  });
  const best=targets.map(()=>-98);
  const result:Electrical[]=[];
  for(let i=0;i<count;i++){
    let winner=-1,gain=0;
    scores.forEach((values,j)=>{
      const sum=values.reduce((n,v,k)=>n+Math.max(0,v-best[k])*(targets[k].x<0||targets[k].x>W||targets[k].y<0||targets[k].y>H?.5:1),0);
      if(sum>gain){gain=sum;winner=j}
    });
    if(winner<0) break;
    result.push(candidates[winner]);
    scores[winner].forEach((v,k)=>best[k]=Math.max(v,best[k]));
  }
  return result;
}
