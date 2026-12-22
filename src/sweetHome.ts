import polylabel from "polylabel";
import { readEntry } from "./archive";
import { validate } from "./files";
import {boundsOf,inset,inside as inRing,normalized,edges,simple,signedArea} from "./outline";
import {shell} from "./slab";
import { dist,angle, fits, len, project, type Plan, type Point, type Wall } from "./model";
import { contains, rooms } from "./rooms";

function num(e:Element,key:string,fallback=NaN){
  const value=e.getAttribute(key);
  return value?.trim()?Number(value):fallback;
}
const degrees=(r:number)=>((r*180/Math.PI)%360+360)%360;

const color=(value:string|null)=>value&&/^(?:[0-9a-f]{2})?[0-9a-f]{6}$/i.test(value)?"#"+value.slice(-6):undefined;
const inRange=(v:number,min:number,max:number)=>v>=min&&v<=max;

export async function readHome(file:File){
  const xml=await readEntry(file,"Home.xml",8_000_000).catch(()=>{
    throw Error("Home.xml fehlt oder ist zu groß. Bitte in Sweet Home 3D als aktuelle .sh3d-Datei speichern.");
  });
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error("XML-Deklarationen mit externen Inhalten werden nicht unterstützt.");
  const root=new DOMParser().parseFromString(xml,"application/xml").documentElement;
  if(root.tagName!=="home"||root.querySelector("parsererror")||root.getElementsByTagName("*").length>100000)
    throw Error("Home.xml ist ungültig oder zu umfangreich.");
  const levels=Array.from(root.querySelectorAll("level"),e=>({id:e.id,name:e.getAttribute("name")||e.id,elevation:num(e,"elevation",0)}));
  if(!levels.length)levels.push({id:"",name:"Grundriss",elevation:0});
  return {root,levels,name:file.name.replace(/\.sh3[dx]$/i,"").slice(0,80)||"Import"};
}
export type Home=Awaited<ReturnType<typeof readHome>>;

// Follow the outside face of a network of joined wall axes, independent
// of the direction and order in which the source walls were drawn.
function footprint(walls:Wall[]){
  const points:Point[]=[];
  function vertex(q:Point){
    const i=points.findIndex(a=>dist(a,q)<1);
    return i>=0?i:points.push({x:q.x,y:q.y})-1;
  }
  const graph=walls.flatMap(w=>{
    const a=vertex(w),b=vertex(w.end);
    return [{a,b,w},{a:b,b:a,w}];
  });
  const neighbours=points.map((q,i)=>graph.filter(e=>e.a===i).sort((a,b)=>
    Math.atan2(points[a.b].y-q.y,points[a.b].x-q.x)-Math.atan2(points[b.b].y-q.y,points[b.b].x-q.x)));
  const seen=new Set<typeof graph[number]>();
  for(const start of graph){
    if(seen.has(start))continue;
    const loop:typeof graph=[];
    let e=start;
    while(!seen.has(e)){
      seen.add(e);loop.push(e);
      const exits=neighbours[e.b],back=exits.findIndex(n=>n.w===e.w);
      e=exits[(back+exits.length-1)%exits.length];
    }
    if(e!==start||loop.length<3)continue;
    // Remove dead ends from the walk but keep their partitions in the project.
    for(let i=0;i<loop.length;){
      const j=(i+1)%loop.length;
      if(loop[i].w!==loop[j].w){i++;continue}
      if(j===0){loop.pop();loop.shift()}else loop.splice(i,2);
      i=0;
    }
    const reversed=loop.reverse(),axis=reversed.map(e=>points[e.b]);
    if(signedArea(axis)<=0||!simple(axis))continue;
    const t=reversed.map(e=>e.w.t),outer=inset(axis,t.map(d=>-d/2));
    if(!simple(outer)||!points.every(q=>inRing(outer,q)))continue;
    const {x,y,W,H}=boundsOf(outer),outline=normalized(outer);
    const exterior=edges(inset(outline,t.map(d=>d/2)),t);
    return {outline,exterior,source:new Set(loop.map(e=>e.w)),x,y,W,H};
  }
}
export function convert(home:Home,level:string,blank:Plan){
  const {root}=home;
  const elements=(selector:string)=>Array.from(root.querySelectorAll(selector)).filter(e=>{
    const assigned=e.closest("[level]")?.getAttribute("level");
    return assigned?assigned===level:home.levels[0].id===level;
  });
  const skipped=new Map<string,number>();
  function skip(reason:string){skipped.set(reason,1+(skipped.get(reason)??0))}
  const walls=elements("wall").flatMap(e=>{
    const wall={x:num(e,"xStart"),y:num(e,"yStart"),end:{x:num(e,"xEnd"),y:num(e,"yEnd")},t:num(e,"thickness")};
    if(num(e,"arcExtent",0)!==0){skip("Gebogene Wände");return []}
    if(!inRange(len(wall),10,100000)||!inRange(wall.t,4,60)){skip("Ungültige Wandmaße");return []}
    return [wall];
  });
  if(!walls.length||walls.length>200)throw Error("Bitte eine Ebene mit 1 bis 200 geraden Wänden wählen.");
  const ends=walls.flatMap(v=>[v,v.end]);
  const xs=ends.map(q=>q.x),ys=ends.map(q=>q.y);
  let x0=Math.min(...xs),y0=Math.min(...ys),dx=Math.max(...xs)-x0,dy=Math.max(...ys)-y0;
  // Sweet Home 3D coordinates describe wall centre lines, in centimetres.
  const sides=[
    walls.filter(w=>Math.max(w.y,w.end.y)-y0<1),
    walls.filter(w=>x0+dx-Math.min(w.x,w.end.x)<1),
    walls.filter(w=>y0+dy-Math.min(w.y,w.end.y)<1),
    walls.filter(w=>Math.max(w.x,w.end.x)-x0<1)
  ];
  // A joined partition can overshoot the outer wall axis by a few millimetres.
  const xmax=sides[1][0]?.x??x0+dx,ymax=sides[2][0]?.y??y0+dy;
  x0=sides[3][0]?.x??x0;y0=sides[0][0]?.y??y0;
  dx=xmax-x0;dy=ymax-y0;
  const thickness=sides.map(side=>side[0]?.t??20);
  const [top,right,bottom,left]=thickness;
  const incomplete=sides.some((side,i)=>side.reduce((s,w)=>s+len(w),0)<(i%2?dy:dx)-1);
  const traced=incomplete?footprint(walls):undefined;
  const W=traced?.W??dx+(left+right)/2,H=traced?.H??dy+(top+bottom)/2;
  if(W<200||H<200||W>5000||H>5000)throw Error("Für den Import muss jede Seite zwischen 2 und 50 m lang sein.");
  const inside=(v:Point)=>traced?inRing(traced.outline,v):v.x>=0&&v.x<=W&&v.y>=0&&v.y<=H;
  const point=(x:number,y:number):Point=>traced?{x:x-traced.x,y:y-traced.y}:({x:x-x0+left/2,y:y-y0+top/2});
  const height=num(root,"wallHeight",250);
  const p:Plan={...blank,name:home.name,outline:traced?.outline,walls:traced?.exterior??shell(W,H,thickness),items:[],labels:[],openings:[],
    deck:{enabled:false,side:0,depth:200,width:Math.min(W,320),offset:0},
    height:inRange(height,200,500)?height:250,north:degrees(num(root.querySelector("compass")??root,"northDirection",0)),
    latitude:undefined,longitude:undefined};
  if(traced)p.deck=undefined;
  const merged=traced?.source.size??sides.flat().length;
  if(!traced)for(const [i,side] of sides.entries()){
    if(side.reduce((s,w)=>s+len(w),0)<(i%2?dy:dx)-1)skip("Außenseiten zum Rechteck ergänzt");
    if(side.some(w=>w.t!==thickness[i]))skip("Unterschiedliche Außenwandstärken vereinheitlicht");
  }
  for(const w of walls){
    if(traced?traced.source.has(w):sides.some(s=>s.includes(w)))continue;
    const snap=(q:Point)=>traced?point(q.x,q.y):point(Math.abs(q.x-x0)<1?x0:Math.abs(q.x-xmax)<1?xmax:q.x,
      Math.abs(q.y-y0)<1?y0:Math.abs(q.y-ymax)<1?ymax:q.y);
    p.walls.push({...snap(w),end:snap(w.end),t:w.t});
  }
  if(p.walls.length>200)throw Error("Mehr als 200 Wände einschließlich Außenwänden.");
  const objects=elements("doorOrWindow,pieceOfFurniture,light");
  if(objects.length>4000)throw Error("Zu viele Objekte in einer Ebene.");
  for(const e of objects){
    if(e.closest('[visible="false"]')){skip("Ausgeblendete Objekte");continue}
    const pos=point(num(e,"x"),num(e,"y")),a=num(e,"angle",0);
    const w=num(e,"width"),d=num(e,"depth"),h=num(e,"height"),lift=num(e,"elevation",0);
    const name=e.getAttribute("name")?.trim().slice(0,80)||"Möbel";
    if(!inside(pos)||!isFinite(a)||!inRange(w,1,1000)||!inRange(d,1,1000)||!inRange(h,1,500)||!inRange(lift,0,500)){
      skip("Objekte außerhalb der Grenzen");continue;
    }
    if(e.tagName==="doorOrWindow"||e.getAttribute("doorOrWindow")==="true"){
      // Open door models can include the swing in their depth and width.
      const fraction=num(e,"wallWidth",1);
      const shift=w*(num(e,"wallLeft",0)+fraction/2-.5)*(e.getAttribute("modelMirrored")==="true"?-1:1);
      const inset=d*(num(e,"wallDistance",0)+num(e,"wallThickness",1)/2-.5);
      const center={x:pos.x+shift*Math.cos(a)-inset*Math.sin(a),y:pos.y+shift*Math.sin(a)+inset*Math.cos(a)};
      const target=p.walls.map((v,wall)=>({...project(v,center),wall,v}))
        .filter(t=>t.d<=t.v.t/2+12&&Math.abs(Math.sin(a-angle(t.v)))<.12)
        .sort((a,b)=>a.d-b.d)[0];
      const door=lift<5&&!/window|fenster|fenêtre/i.test(name);
      const opening={door,w:w*fraction,h,s:lift,wall:target?.wall,at:target?.at};
      if(!target||!inRange(opening.w,20,1000)||h<20||p.openings.length>=300||!fits({...p,openings:[...p.openings,opening]})){
        skip("Nicht zuordenbare Öffnungen");continue
      }
      p.openings.push(opening);
    }else if(p.items.length<500){
      p.items.push({...pos,kind:"Platzhalter",sourceName:name,w,d,h,lift,r:degrees(a)});
    }else skip("Möbel über dem Limit");
  }
  const available=rooms(p);
  for(const e of elements("room")){
    const polygon=Array.from(e.querySelectorAll("point"),v=>point(num(v,"x"),num(v,"y")));
    if(polygon.length<3||polygon.length>2000||polygon.some(v=>!inside(v))){skip("Ungültige Räume");continue}
    const ring:[number,number][]=polygon.map(v=>[v.x,v.y]);
    const [x,y]=polylabel([ring],1);
    const center={x:x+num(e,"nameXOffset",0),y:y+num(e,"nameYOffset",0)};
    const index=available.findIndex(r=>contains(r.poly,{x,y}));
    if(index<0){skip("Räume ohne eigene Wandgrenze");continue}
    const [room]=available.splice(index,1);
    const label=contains(room.poly,center)?center:{x,y};
    p.labels.push({...label,name:e.getAttribute("name")?.trim().slice(0,80)||"Raum",floor:0,floorColor:color(e.getAttribute("floorColor"))});
  }
  return {plan:validate({version:1,plan:p}),W,H,merged,skipped:[...skipped]};
}
