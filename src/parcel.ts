import clip,{type Pair} from "polygon-clipping";
import {slab} from "./slab";
import { dist, type Plan, type Point } from "./model";

// Site coordinates are metres, across and along the plot. The house plan
// remains in centimetres so moving the slab never moves individual walls.
export function parcel(p: Plan): Point[] {
  if (p.boundary) return p.boundary;
  const x = p.plot/2, y = (p.area ?? 800)/(2*p.plot);
  return [{x:-x,y:-y},{x,y:-y},{x,y},{x:-x,y}];
}
export function areaOf(points: Point[]) {
  return Math.abs(points.reduce((sum,a,i) => {
    const b = points[(i+1)%points.length];
    return sum+a.x*b.y-b.x*a.y;
  },0))/2;
}
function cross(a: Point,b: Point,c: Point) {
  return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
}
export function validParcel(points: Point[]) {
  if (points.length < 3 || points.length > 64 || areaOf(points)<1) return false;
  return points.every((a,i) => {
    const b = points[(i+1)%points.length];
    if (dist(a,b)<.1 || Math.max(Math.abs(a.x),Math.abs(a.y))>300) return false;
    return points.every((c,j) => {
      const d = points[(j+1)%points.length];
      if (j<=i || b===c || d===a) return true;
      return Math.max(a.x,b.x)<Math.min(c.x,d.x) || Math.max(c.x,d.x)<Math.min(a.x,b.x)
        || Math.max(a.y,b.y)<Math.min(c.y,d.y) || Math.max(c.y,d.y)<Math.min(a.y,b.y)
        || cross(a,b,c)*cross(a,b,d)>0 || cross(c,d,a)*cross(c,d,b)>0;
    });
  });
}
export function housePoint(p: Plan, pt: Point) {
  const {W,H}=slab(p);
  const x = pt.x+p.side, y = pt.y-p.offset, a = (90+(p.turn??0))*Math.PI/180;
  return {x: W/2+100*(x*Math.cos(a)+y*Math.sin(a)), y:H/2+100*(y*Math.cos(a)-x*Math.sin(a))};
}
export function outside(p: Plan, points: Point[]) {
  const {W,H}=slab(p);
  const local = points.map(q=>housePoint(p,q));
  if(p.outline){
    const ring=(r:Point[])=>r.map(({x,y}):Pair=>[x,y]);
    return clip.difference([ring(p.outline)],[ring(local)]).some(poly=>areaOf(poly[0].map(([x,y])=>({x,y})))>.01);
  }
  // Check for a boundary crossing the open rectangle, including concave plots.
  let inside = false;
  for (const [i,a] of local.entries()) {
    const b = local[(i+1)%local.length];
    if ((a.y>H/2)!==(b.y>H/2) && a.x+(b.x-a.x)*(H/2-a.y)/(b.y-a.y)>W/2) inside=!inside;
    let lo=0, hi=1;
    for (const [start,end,size] of [[a.x,b.x,W],[a.y,b.y,H]]) {
      if (start===end) {
        if (start<=.001 || start>=size-.001) hi=-1;
      } else {
        const u=(.001-start)/(end-start), v=(size-.001-start)/(end-start);
        lo=Math.max(lo,Math.min(u,v)); hi=Math.min(hi,Math.max(u,v));
      }
    }
    if (hi>lo) return true;
  }
  return !inside;
}
