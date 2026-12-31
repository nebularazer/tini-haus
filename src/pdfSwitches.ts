import type {jsPDF} from "jspdf";
import {channels,connected} from "./connections";
import {switchTargets} from "./pdfOptions";
import {angle,exteriorCount,project,type Plan,type Point} from "./model";
import {mounting,mountSize} from "./mounting";
import {contains,type Room} from "./rooms";
import {deckFor} from "./deck";

const cm=(n:number)=>String(+n.toFixed(1)).replace(".",",");
const xy=(q:Point)=>"X/Y "+cm(q.x)+" / "+cm(q.y);
const green="#25583f", ochre="#93480e", grey="#5c6a63";
type Target=ReturnType<typeof switchTargets>[number];

export function electricalLocations(p:Plan,rooms:Room[]){
  const room=(q:Point)=>rooms.find(r=>contains(r.poly,q))?.name;
  return (p.electrical??[]).map(pt=>{
    const {overhead,center}=mountSize(pt,p.height);
    const height=cm(center)+(pt.height==null?" (Auto)":pt.height!==center?" (angepasst)":"");
    const face=mounting(p,pt);
    if(!face||face.distance>.5)return {
      room:room(pt)??"Raum offen", height,
      wall:overhead?"Decke":"Wandposition offen",
    };
    const w=p.walls[face.wall],a=face.rotation;
    const inside={x:face.x-Math.sin(a)*3,y:face.y+Math.cos(a)*3};
    const outside=pt.kind==="Außensteckdose";
    const side=outside?"außen":face.wall<exteriorCount(p)?"innen":
      Math.cos(a-angle(w))>0?"rechts":"links";
    return {
      room:outside?"Außen":room(inside)??"Raum offen",height,
      wall:"W"+(face.wall+1)+" "+side+" · "+cm(project(w,face).at)+" cm",
    };
  });
}
export function switchingData(p:Plan,rooms:Room[],locations:ReturnType<typeof electricalLocations>){
  const devices=p.electrical??[],list=switchTargets(p);
  const stations=devices.flatMap((pt,i)=>channels(pt).map(c=>{
    const group=connected(pt,c.id,list);
    const label="E"+(i+1);
    const action=pt.actions?.find(a=>a.channel===c.id)?.note;
    const operation=c.type==="awning"?"Ausfahren / Einfahren":c.type==="blind"?"Auf / Ab":
      c.label.includes("Dimmer")?"Ein / Aus und Dimmen":c.label.includes("Taster")?"Tasten · Ein / Aus":"Ein / Aus";
    const location=locations[i];
    return {pt,label,group,channel:c,
      source:[label+"  "+location.room,location.wall,xy(pt)+" · H "+location.height,pt.note],
      key:[c.label,pt.frame?(pt.frame.vertical?"Reihe von oben":"Reihe von links"):"Einzeleinsatz"],
      action:[action||operation,action?"Bedienwunsch":"Standardfunktion"]};
  }));
  function id(t:Target){
    return t.type==="awning"?"M1":(t.type==="lamp"?"E":"Ö")+(t.i+1);
  }
  function destination(t:Target){
    if(t.building)return [t.name,id(t)+" · "+xy(t)];
    if(t.type==="lamp"){
      const pt=devices[t.i],loc=locations[t.i];
      return [id(t)+"  "+t.name.replace(/ \d+$/,"")+" · "+loc.room,loc.wall,xy(pt)+" · H "+loc.height,pt.note];
    }
    if(t.type==="awning")return ["M1  Terrassenmarkise","Terrasse · W"+(deckFor(p).side+1)];
    const o=p.openings[t.i],v=p.walls[o.wall],a=angle(v);
    const d=(v.t/2+3)*(p.outline||o.wall<2?1:-1);
    const room=rooms.find(r=>contains(r.poly,{x:t.x-d*Math.sin(a),y:t.y+d*Math.cos(a)}));
    return [id(t)+"  "+(o.door?"Terrassentür":"Fenster")+" · "+(room?.name??"Raum offen"),
      "W"+(o.wall+1)+" · Mitte "+cm(o.at)+" cm · "+(o.blind??"Rollladen"),xy(t)];
  }
  const sources=new Map<Target,Set<string>>();
  for(const s of stations)for(const t of s.group){
    if(!sources.has(t))sources.set(t,new Set());
    sources.get(t)!.add(s.label);
  }
  for(const other of p.peers??[])for(const [i,pt] of (other.electrical??[]).entries()){
    for(const t of list)if(!t.building&&pt.links?.some(l=>l.building===(p.buildingId??"main")&&l.target===t.uid)){
      if(!sources.has(t))sources.set(t,new Set());
      sources.get(t)!.add((other.buildingId?other.name:"Haupthaus")+" E"+(i+1));
    }
  }
  const pending=list.filter(t=>!t.building&&!sources.has(t));
  return {rooms,list,stations,pending,sources,id,destination};
}
type Data=ReturnType<typeof switchingData>;
type Page=(title:string)=>void;

// Each channel is repeated on every row so grouped and multi-location
// switching stay unambiguous across page breaks.
export function switchSchedule(doc:jsPDF,data:Data,page:Page){
  const {stations,pending,sources,destination}=data;
  const cols=[19,109,170,248,345,401];
  function header(){
    page("Schaltliste");
    doc.setFontSize(10).setTextColor(grey)
      .text("cm ab Plattenecke oben links · X nach rechts, Y nach unten · H bis Rahmen- oder Leuchtenmitte über Fertigfußboden · Auto = Vorschauwert",19,34)
      .text("W = Wand, Abstand ab Anfangspunkt. Links / rechts in Richtung Wandende. E = Elektropunkt, Ö = Öffnung, M = Markise. Gleiche Taste = gemeinsame Bedienung.",19,40);
    doc.setFillColor(green).rect(19,46,382,10,"F");
    doc.setFont("helvetica","bold").setTextColor("#ffffff");
    ["Schaltstelle","Einsatz / Taste","Funktion","Ziel","Bedienung"].forEach((v,i)=>doc.text(v,cols[i]+3,52.5));
    doc.setFont("helvetica","normal");
    doc.setTextColor(grey).setFontSize(9).text("Funktionswünsche zur Abstimmung. Schaltungsart, Leitungswege und Ausführung legt der Elektrofachbetrieb fest.",19,264);
  }
  let y=260,index=0;
  function row(cells:string[][],unresolved=false){
    const lines=cells.map((cell,i)=>cell.filter(Boolean).flatMap((text,j)=>{
      doc.setFont("helvetica",j?"normal":"bold").setFontSize(j?9:10);
      return (doc.splitTextToSize(text,cols[i+1]-cols[i]-7) as string[]).map(s=>({text:s,strong:j===0}));
    }));
    const h=5+4.4*Math.max(...lines.map(cell=>cell.length));
    if(y+h>258){header();y=56}
    if(index++%2===0)doc.setFillColor("#eff4ef").rect(19,y,382,h,"F");
    lines.forEach((cell,i)=>cell.forEach(({text,strong},j)=>{
      doc.setFont("helvetica",strong?"bold":"normal").setFontSize(strong?10:9)
        .setTextColor(unresolved&&i===4?ochre:strong?green:"#39493f")
        .text(text,cols[i]+3,y+5.6+4.4*j);
    }));
    y+=h;
  }
  for(const s of stations){
    if(!s.group.length)row([s.source,s.key,s.action,["Kein Ziel zugeordnet"],["Offen"]],true);
    for(const t of s.group){
      const count=sources.get(t)!.size;
      row([s.source,s.key,s.action,destination(t),[
        s.group.length>1?s.group.length+" Ziele gemeinsam":"Einzelziel",
        count>1?count+" Schaltstellen":"Eine Schaltstelle",
      ]]);
    }
  }
  for(const t of pending)row([["Nicht zugeordnet"],["–"],["–"],destination(t),["Zu klären"]],true);
  doc.setFont("helvetica","normal");
}

export function switchMap(doc:jsPDF,data:Data,position:(q:Point)=>Point){
  const {stations,list,sources,id}=data;
  const nodes=new Map(stations.map(s=>[s.label,s]));
  doc.setLineWidth(.48).setDrawColor(green).setLineDashPattern([1.5,1.3],0);
  for(const s of stations){
    const a=position(s.pt);
    for(const t of s.group){
      if(t.building)continue;
      const b=position(t);
      doc.line(a.x,a.y,b.x,b.y);
    }
  }
  doc.setLineDashPattern([],0).setFont("helvetica","bold").setFontSize(9);
  const placed:Point[]=[];
  function badge(q:Point,label:string,source:boolean,open:boolean){
    const a=position(q);
    let b=a;
    // Keep numbers readable even for adjacent or vertically stacked devices.
    for(let i=0;i<80;i++){
      const radius=1+Math.floor(i/8),ang=i*Math.PI/4;
      if(b.x>16&&b.x<404&&b.y>32&&b.y<254&&!placed.some(c=>Math.abs(c.x-b.x)<14&&Math.abs(c.y-b.y)<8))break;
      b={x:a.x+radius*15*Math.cos(ang),y:a.y+radius*9*Math.sin(ang)};
    }
    if(b.x<16||b.x>404||b.y<32||b.y>254)b=a;
    placed.push(b);
    const color=open?ochre:source?green:"#225681";
    doc.setDrawColor(color).setLineWidth(.38).setFillColor(source?color:"#ffffff");
    if(b!==a)doc.line(a.x,a.y,b.x,b.y).circle(a.x,a.y,.7,"F");
    doc.roundedRect(b.x-6.5,b.y-3.5,13,7,source?1:3.5,source?1:3.5,"FD");
    doc.setTextColor(source?"#ffffff":color).text(label,b.x,b.y+1.1,{align:"center"});
  }
  for(const s of nodes.values())badge(s.pt,s.label,true,stations.some(c=>c.label===s.label&&!c.group.length));
  for(const t of list)if(!t.building)badge(t,id(t),false,!sources.has(t));
  // Reserve the badges first. Keep each caption inside its room, shifting
  // away from centred ceiling fixtures and omitting it if space is tight.
  doc.setFont("helvetica","bold").setFontSize(9).setTextColor("#42574b");
  for(const r of data.rooms){
    const half=doc.getTextWidth(r.name)/2+1;
    const offsets=[0,-8,8,-16,16,-24,24];
    const center=position(r);
    const scale=position({x:r.x+1,y:r.y}).x-center.x;
    for(const dy of offsets){
      const x=center.x,y=center.y+dy;
      if(placed.some(c=>Math.abs(x-c.x)<half+7&&Math.abs(y-c.y)<7))continue;
      if(![-half,half].every(dx=>contains(r.poly,{x:r.x+dx/scale,y:r.y+dy/scale})))continue;
      doc.setFillColor("#fffdf8").roundedRect(x-half,y-2.7,2*half,5.4,1,1,"F");
      doc.text(r.name,x,y+1.1,{align:"center"});
      break;
    }
  }
  doc.setTextColor(green).setLineWidth(.25).setFont("helvetica","normal").setFontSize(10)
    .text("Gefüllt = Schaltstelle · Weiß = Ziel · Braun = Zuordnung offen · E = Elektropunkt · Ö = Öffnung · M = Markise · Gestrichelt = Funktion, kein Leitungsweg",19,264);
}
