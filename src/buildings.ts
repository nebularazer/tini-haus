import {item,isGate,type Plan,type Opening} from "./model";
import type {Annex} from "./annex";
import {shell,slab} from "./slab";
import {cleanLinks} from "./connections";

export function template(b:Annex,buildingId:string,name:string=b.kind):Plan{
  const W=Math.round(b.width*100),H=Math.round(b.depth*100),split=Math.round(b.storage*100);
  const garage=b.kind==="Garage",open=b.kind==="Carport";
  const walls=shell(W,H,[16,16,16,16]),openings:Opening[]=[];
  if(open)walls.forEach(w=>w.open=true);
  if(split)walls.push({x:8,y:split,end:{x:W-8,y:split},t:14});
  if(garage)openings.push({wall:2,at:W/2,w:Math.round(b.gate*100),h:Math.min(225,Math.round(b.height*100)-10),s:0,door:true,style:"Sektionaltor"});
  if(!open)for(const at of split?[split/2,split+100]:[garage?100:H/2])
    openings.push({wall:b.right?1:3,at,w:90,h:210,s:0,door:true,flip:b.right});
  const labels:Plan["labels"]=[{name:b.kind,x:W/2,y:(H+split)/2,floor:garage?8:open?10:7}];
  if(split)labels.push({name:"HWR 2",x:W/2,y:split/2,floor:7});
  const car=(garage||open)&&H-split>=540&&W>=300;
  const spaces=W>=600?[W*.27,W*.73]:[W/2];
  const electrical:Plan["electrical"]=labels.map((l,i)=>({kind:"Deckenleuchte",x:l.x,y:l.y,on:true,note:"",uid:i+1}));
  for(const [i,l] of labels.entries()){
    if(!open)electrical.push({kind:"Lichtschalter",x:b.right?W-16:16,y:i===0&&garage?split+165:l.y+58,
      height:105,note:"",links:[{channel:"0-Lichtschalter",target:i+1}]});
    l.y-=Math.min(67,(i?split:H-split)*.24);
  }
  return {buildingId,name,roof:"Flachdach",walls,openings,labels,
    items:car?spaces.map((x,i)=>({...item(i?"Kompaktwagen":"Kombi",x,(H+split)/2),finish:i?"#d3d4d1":"#7894a4"})):[],
    electrical,
    deck:{enabled:false,width:W,side:0,offset:0,depth:200},
    height:Math.round(b.height*100),north:0,plot:18,side:0,offset:0,date:"2026-06-21",time:12};
}

function located(root:Plan,b:Annex,c:Plan):Plan{
  return {...c,side:-b.x,offset:b.y,turn:(b.turn+270)%360,
    north:(root.north+(root.turn??0)+810-b.turn)%360,plot:root.plot,area:root.area,
    boundary:root.boundary,date:root.date,time:root.time,band:root.band};
}
export function migrate(root:Plan){
  if(!root.annexes?.length)return root;
  const ids=new Set(["main"]);
  const annexes=root.annexes.map((b,i)=>{
    const c=b.building??template(b,"legacy-"+i);
    if(!c.buildingId||ids.has(c.buildingId))throw Error("Ungültige Gebäude-ID");
    ids.add(c.buildingId);
    const {W,H}=slab(c);
    return {...b,width:W/100,depth:H/100,height:c.height/100,
      building:located(root,b,c)};
  });
  return {...root,annexes};
}
// Editors operate in local centimetres. Only the site owns placement and climate.
export function buildings(root:Plan){
  const {annexes,peers,...house}=root;
  return [house,...(annexes??[]).map(b=>b.building!)];
}
export function focusPlan(root:Plan,index:number):Plan{
  if(!root.annexes?.length)return root;
  const list=buildings(root);
  return {...(index<0?root:list[index+1]),peers:list.filter((_,i)=>i!==index+1),
    latitude:root.latitude,longitude:root.longitude};
}
export function writeBack(root:Plan,edit:Plan,index:number):Plan{
  const {peers,...active}=edit;
  if(index<0&&!active.annexes?.length){
    if(!peers)return active;
    const {peers:_,...clean}=cleanLinks({...active,peers:[]});
    return clean;
  }
  const list=[active,...peers??[]];
  const main=index<0?active:{...list.find(b=>!b.buildingId)!,annexes:root.annexes,
    date:edit.date,time:edit.time,band:edit.band,latitude:edit.latitude,longitude:edit.longitude,
    north:(edit.north+(edit.turn??0)-(root.turn??0)+360)%360};
  const placed=migrate({...main,annexes:main.annexes?.map(b=>{
    if(!b.building)return {...b,building:template(b,crypto.randomUUID())};
    const c=list.find(c=>c.buildingId===b.building!.buildingId)??b.building;
    const {latitude,longitude,...building}=c;
    const gate=c.openings.find(o=>isGate(o)&&o.wall===2);
    return {...b,gate:gate?gate.w/100:b.gate,building};
  })});
  const all=buildings(placed);
  const cleaned=all.map((c,i)=>cleanLinks({...c,peers:all.filter((_,j)=>i!==j)}).electrical);
  return {...placed,electrical:cleaned[0],annexes:placed.annexes?.map((b,i)=>({...b,building:{...b.building!,electrical:cleaned[i+1]}}))};
}
export function publicPlan(p:Plan):Plan{
  const {latitude,longitude,reference,peers,...safe}=p;
  if(safe.annexes)safe.annexes=safe.annexes.map(b=>({...b,building:b.building&&publicPlan(b.building)}));
  return safe;
}
