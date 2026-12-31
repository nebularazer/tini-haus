import clip,{type Pair} from "polygon-clipping";
import {isGate,project,clamp,dist,fmt,type Plan,type Point} from "./model";
import {rectangle} from "./outline";
import {areaOf,parcel,housePoint} from "./parcel";
import {slab} from "./slab";
import {deckFor,deckRect,unitPosition} from "./deck";

// Metres on the plot, clockwise from a gate facing the bottom of the map.
export type Annex=Point & {
  building?:Plan; kind:"Garage"|"Carport"|"Schuppen"; width:number; depth:number;
  storage:number; height:number; turn:number; gate:number; right:boolean;
};
export function rotatePoint(q:Point,degrees:number){
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return {x:q.x*c-q.y*s,y:q.x*s+q.y*c};
}
export function sitePoint(p:Plan,q:Point){
  const {W,H}=slab(p);
  const a=rotatePoint({x:(q.x-W/2)/100,y:(q.y-H/2)/100},90+(p.turn??0));
  return {x:a.x-p.side,y:a.y+p.offset};
}
export function houseRing(p:Plan){
  const {W,H}=slab(p);
  return (p.outline??rectangle(W,H)).map(q=>sitePoint(p,q));
}
export function corners(b:Pick<Annex,"x"|"y"|"width"|"depth"|"turn"|"building">){
  const child=b.building;
  return (child?.outline?.map(q=>({x:q.x/100,y:q.y/100}))??rectangle(b.width,b.depth)).map(pt=>{
    const d=rotatePoint({x:pt.x-b.width/2,y:pt.y-b.depth/2},b.turn);
    return {x:b.x+d.x,y:b.y+d.y};
  });
}
function toRing(points:Point[]){return [points.map(({x,y}):Pair=>[x,y])]}
const overlaps=(a:Point[],b:Point[])=>clip.intersection(toRing(a),toRing(b)).length>0;
function edgeDistance(pt:Point,a:Point,b:Point){
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((pt.x-a.x)*dx+(pt.y-a.y)*dy)/(dx*dx+dy*dy||1)));
  const end={x:a.x+dx*t,y:a.y+dy*t};
  return {pt,end,d:dist(pt,end)};
}
function gap(a:Point[],b:Point[]){
  const cases=(u:Point[],v:Point[])=>u.flatMap(pt=>v.map((q,i)=>edgeDistance(pt,q,v[(i+1)%v.length])));
  return [...cases(a,b),...cases(b,a)].reduce((best,q)=>q.d<best.d?q:best);
}
export function terraceRing(p:Plan){
  const deck=deckFor(p),r=deckRect(p,deck);
  return deck.enabled?corners({x:r.x+r.w/2,y:r.y+r.h/2,width:r.w,depth:r.h,turn:r.rotation}).map(q=>sitePoint(p,q)):[];
}
function obstructions(p:Plan,b:Annex,foot:Point[]){
  const warnings:string[]=[];
  if(p.annexes?.some(q=>q!==b&&overlaps(foot,corners(q))))warnings.push("Überschneidung mit Nebengebäude");
  const terrace=terraceRing(p);
  if(terrace.length&&overlaps(foot,terrace))warnings.push("Überschneidung mit Terrasse");
  if(p.outdoor){
    const u=unitPosition(p,p.outdoor);
    if(overlaps(foot,corners({...u,width:p.outdoor.width,depth:p.outdoor.depth,turn:u.rotation}).map(q=>sitePoint(p,q))))warnings.push("Überschneidung mit Wärmepumpe");
  }
  return warnings;
}
export function measureAnnex(p:Plan,b:Annex){
  const house=houseRing(p),plot=parcel(p),foot=corners(b);
  const outside=clip.difference(toRing(foot),toRing(plot)).length>0;
  const conflict=overlaps(foot,house);
  const warnings:string[]=[];
  if(outside)warnings.push("Außerhalb der Grundstücksgrenze");
  if(conflict)warnings.push("Überschneidung mit dem Haus");
  warnings.push(...obstructions(p,b,foot));
  const building=gap(foot,house),boundary=gap(foot,plot);
  const setbacks=plot.map((q,i)=>gap(foot,[q,plot[(i+1)%plot.length]]).d);
  return {warnings,building,boundary,setbacks,houseText:conflict?"Überlappt":fmt(building.d)+" m",
    edgeText:outside?"Außerhalb":fmt(boundary.d)+" m"};
}
export function newAnnex(p:Plan,kind:Annex["kind"]):Annex {
  const {W,H}=slab(p);
  const width=kind==="Schuppen"?3:4,depth=kind==="Garage"?9:kind==="Carport"?6:3;
  const initial={kind,width,depth,storage:kind==="Garage"?3:0,height:2.6,turn:p.turn??0,gate:Math.min(3,width-.4),right:true};
  const candidates=[1,-1].flatMap(sign=>[0,1,-1].map(n=>{
    const x=W-depth*50+150-n*depth*100;
    const q=sitePoint(p,{x,y:H/2+sign*(H/2+150+width*50)});
    return {...initial,x:clamp(q.x,-300,300),y:clamp(q.y,-300,300),right:sign===1};
  }));
  return candidates.find(q=>!measureAnnex(p,q).warnings.length)??candidates[0];
}
// Paving on the entrance side, in local house centimetres.
export function walkway(p:Plan){
  if(p.outline||!p.openings.some(o=>o.wall===2&&o.door))return;
  const {W,H}=slab(p),deck=deckFor(p),local=parcel(p).map(q=>housePoint(p,q));
  const start=deck.enabled&&deck.side===3?-deck.depth:0;
  let end=Infinity;
  for(const [i,a] of local.entries()){
    const b=local[(i+1)%local.length];
    if((a.y>H+75)!==(b.y>H+75)){
      const x=a.x+(H+75-a.y)*(b.x-a.x)/(b.y-a.y);
      if(x>W)end=Math.min(end,x);
    }
  }
  if(Number.isFinite(end))return {start,end};
}
// Street follows the lowermost frontage instead of a horizontal bounding box.
export function frontage(points:Point[]){
  const edges=points.map((a,i)=>({a,b:points[(i+1)%points.length]}));
  const flat=edges.filter(({a,b})=>Math.abs(a.x-b.x)>=Math.abs(a.y-b.y));
  const edge=(flat.length?flat:edges).sort((a,b)=>b.a.y+b.b.y-a.a.y-a.b.y)[0];
  const [a,b]=edge.a.x<edge.b.x?[edge.a,edge.b]:[edge.b,edge.a];
  return {a,b,x:(a.x+b.x)/2,y:(a.y+b.y)/2,turn:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI};
}
// Project both gate edges onto the street in the building's local axes.
// A bend or an obstructed route needs a separate driveway design.
export function driveway(p:Plan,b:Annex){
  const child=b.building;
  const gate=child?.openings.find(o=>o.wall===2&&isGate(o));
  if(child?child.outline||(!gate&&!child.walls[2].open):b.kind==="Schuppen")return [];
  const plot=parcel(p),road=frontage(plot);
  const a=relative(road.a,b),z=relative(road.b,b);
  const shift=gate?gate.at/100-b.width/2:0;
  a.x-=shift;z.x-=shift;
  const half=gate?gate.w/200:!child&&b.kind==="Garage"?b.gate/2:b.width/2-.16;
  if(z.x-a.x<.01||a.x>-half||z.x<half)return [];
  const front=b.depth/2;
  const end=(x:number)=>a.y+(x-a.x)*(z.y-a.y)/(z.x-a.x);
  if(Math.min(end(-half),end(half))<front)return [];
  const ring=[[-half,front],[half,front],[half,end(half)],[-half,end(-half)]].map(([x,y])=>{
    const v=rotatePoint({x:x+shift,y},b.turn);
    return {x:v.x+b.x,y:v.y+b.y};
  });
  const excess=clip.difference(toRing(ring),toRing(plot));
  if(excess.some(poly=>areaOf(poly[0].map(([x,y])=>({x,y})))>.001)
    ||overlaps(ring,houseRing(p))||obstructions(p,b,ring).length)return [];
  return ring;
}
export function annexPose(p:Plan,b:Annex){
  return {...housePoint(p,b),turn:b.turn-90-(p.turn??0)};
}
export function relative(q:Point,pose:Point & {turn:number}){
  return rotatePoint({x:q.x-pose.x,y:q.y-pose.y},-pose.turn);
}

export function blocks(b:Annex,q:Point,open:boolean){
  if(b.building){
    const c=b.building,pt={x:q.x+b.width*50,y:q.y+b.depth*50};
    return c.walls.some((w,i)=>{
      if(w.zone)return false;
      if(w.open)return Math.min(dist(pt,w),dist(pt,w.end))<20;
      const hit=project(w,pt);
      return hit.d<w.t/2+13&&!c.openings.some(o=>o.wall===i&&o.door&&(open||o.style==="Durchgang")&&Math.abs(hit.at-o.at)<o.w/2-13);
    });
  }
  return false;
}
