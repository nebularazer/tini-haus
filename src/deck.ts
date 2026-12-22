import {slab} from "./slab";
import { exteriorCount, dist,angle,project, item, clamp, type Plan } from "./model";

export type Deck = {
  enabled: boolean;
  furnished?: boolean;
  side: number;
  width: number;
  depth: number;
  offset: number;
};

export const sides = ["Oben", "Rechts", "Unten", "Links"];
export const span = (p:Plan,side: number) => p.outline?dist(p.outline[side],p.outline[(side+1)%p.outline.length]):side % 2 ? slab(p).H : slab(p).W;
export function facades(p:Plan){
  return p.outline?.map((q,i)=>`Seite ${i+1} · ${(span(p,i)/100).toFixed(2).replace(".",",")} m`)??sides;
}
export function longest(p:Plan){
  return p.outline?.reduce((best,_,i)=>span(p,i)>span(p,best)?i:best,0)??1;
}
function facade(p:Plan,i:number){
  return {...p.outline![i],end:p.outline![(i+1)%p.outline!.length],t:0};
}
function fromEdge(p:Plan,i:number,at:number,out:number){
  const v=facade(p,i),a=angle(v);
  return {x:v.x+at*Math.cos(a)+out*Math.sin(a),y:v.y+at*Math.sin(a)-out*Math.cos(a),rotation:a*180/Math.PI};
}
export function deckFor(p: Plan): Deck {
  if (p.deck) return p.deck;
  if(p.outline){
    const side=longest(p);
    return {enabled:false,side,width:Math.min(320,span(p,side)),depth:200,offset:0};
  }
  // Older drafts have no deck settings. Prefer a double garden door.
  const doors = p.openings.filter(o => o.door && o.wall < exteriorCount(p));
  const target = doors.find(o => o.style === "Doppeltür") ?? doors[0];
  const side = target?.wall ?? 3;
  return {
    enabled: true, side, width: Math.min(320,span(p,side)), depth: 200,
    offset: clamp((target?.at ?? span(p,side) / 2) - 160, 0, Math.max(0,span(p,side) - 320)),
  };
}
export function deckRect(p:Plan,d: Deck) {
  const {W,H}=slab(p);
  const { side, width, depth, offset } = d;
  if(p.outline){
    const c=fromEdge(p,side,offset+width/2,depth/2);
    return {x:c.x-width/2,y:c.y-depth/2,w:width,h:depth,rotation:c.rotation};
  }
  return {
    rotation:0,
    x: side === 3 ? -depth : side === 1 ? W : offset,
    y: side === 0 ? -depth : side === 2 ? H : offset,
    w: side % 2 ? depth : width,
    h: side % 2 ? width : depth,
  };
}
export function bounds(p:Plan,d: Deck, unit?: OutdoorUnit) {
  const {W,H}=slab(p);
  if(p.outline){
    const pts=[{x:0,y:0},{x:W,y:H}];
    for(const obj of [d.enabled?d:undefined,unit])if(obj)
      for(const at of [obj.offset,obj.offset+obj.width])
        pts.push(fromEdge(p,obj.side,at,obj.depth+("gap" in obj?obj.gap:0)));
    const xs=pts.map(q=>q.x),ys=pts.map(q=>q.y);
    const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys);
    return {left,top,right,bottom,width:right-left,height:bottom-top};
  }
  const extra = (side: number) => Math.max(d.enabled && d.side === side ? d.depth : 0,
    unit?.side === side ? unit.depth + unit.gap : 0);
  const left = -extra(3), top = -extra(0), right = W + extra(1), bottom = H + extra(2);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

export type OutdoorUnit = {
  side: number; offset: number; gap: number; width: number; depth: number; height: number;
};

export const defaultUnit: OutdoorUnit = {
  side: 1, offset: 525, gap: 45, width: 110, depth: 45, height: 95,
};

export function unitPosition(p:Plan,u: OutdoorUnit) {
  const {W,H}=slab(p);
  const offset = u.offset + u.width / 2, out = u.gap + u.depth / 2;
  if(p.outline){
    const c=fromEdge(p,u.side,offset,out);return {...c,rotation:c.rotation+180};
  }
  return {
    x: u.side === 1 ? W + out : u.side === 3 ? -out : offset,
    y: u.side === 0 ? -out : u.side === 2 ? H + out : offset,
    rotation: [180, -90, 0, 90][u.side],
  };
}

export function unitAt(p:Plan,u: OutdoorUnit, x: number, y: number) {
  const {W,H}=slab(p);
  if(p.outline){
    const best=p.outline.map((_,side)=>({...project(facade(p,side),{x,y}),side}))
      .filter(q=>span(p,q.side)>=u.width).sort((a,b)=>a.d-b.d)[0];
    return best?{...u,side:best.side,offset:clamp(best.at-u.width/2,0,span(p,best.side)-u.width),gap:clamp(best.d-u.depth/2,0,500)}:u;
  }
  const gaps = [-y, x - W, y - H, -x];
  const side = gaps.indexOf(Math.max(...gaps));
  return { ...u, side,
    offset: clamp((side % 2 ? y : x) - u.width / 2, 0, span(p,side) - u.width),
    gap: clamp(gaps[side] - u.depth / 2, 0, 500),
  };
}

export function deckFurniture(p:Plan,d: Deck) {
  if (!d.enabled || !d.furnished || d.width<740 || d.depth<330) return [];
  const b=deckRect(p,d), a=p.outline?b.rotation+180:[180,-90,0,90][d.side], t=a*Math.PI/180;
  function place(kind:string,x:number,z:number,r=0,w?:number,depth?:number) {
    return item(kind,b.x+b.w/2+x*Math.cos(t)-z*Math.sin(t),
      b.y+b.h/2+x*Math.sin(t)+z*Math.cos(t),a+r,w,depth);
  }
  const x = d.width*.26;
  return [place("Esstisch",x,15), ...[-62,0,62].flatMap(dx=>[
    place("Stuhl",x+dx,-51),place("Stuhl",x+dx,81,180)]),
    ...[-.21,-.34].map(u=>place("Liege",d.width*u,0,22)),
    ...[-1,1].map(s=>place("Pflanze",s*(d.width/2-42),d.depth/2-42,0,58,58))];
}
