import type {jsPDF} from "jspdf";
import {corners,driveway,terraceRing,frontage,houseRing,layout,measureAnnex,rotatePoint,sitePoint,walkway} from "./annex";
import {areaOf,parcel} from "./parcel";
import {dist,fmt,type Plan,type Point} from "./model";
import {slab} from "./slab";

export function sitePdf(doc:jsPDF,p:Plan,title:(s:string)=>void){
  const plot=parcel(p),house=houseRing(p),buildings=p.annexes??[],street=frontage(plot);
  const {W,H}=slab(p),path=walkway(p),terrace=terraceRing(p);
  const pts=[...plot,...house,...terrace,...buildings.flatMap(corners)];
  const xs=pts.map(q=>q.x),ys=pts.map(q=>q.y);
  const left=Math.min(...xs),top=Math.min(...ys);
  const w=Math.max(...xs)-left,h=Math.max(...ys)-top;
  const scale=[100,125,150,200,250,300,400,500,750,1000,2000,3000,4000,5000].find(n=>Math.max(w,h)*1000/n<=195)??5000;
  const k=1000/scale;
  const X=(x:number)=>125+(x-left-w/2)*k,Y=(y:number)=>145+(y-top-h/2)*k;
  const ink="#264b3a";
  const label=(s:string,x:number,y:number,n=11,bold=false,align:"left"|"center"|"right"="left")=>
    doc.setFont("helvetica",bold?"bold":"normal").setFontSize(n).setTextColor(ink).text(s,x,y,{align});
  function polygon(points:Point[],fill:string,stroke=ink){
    const [a,...rest]=points;
    const steps=rest.map((q,i)=>[(q.x-points[i].x)*k,(q.y-points[i].y)*k]);
    doc.setFillColor(fill).setLineWidth(.38).setDrawColor(stroke).lines(steps,X(a.x),Y(a.y),[1,1],"FD",true);
  }
  function line(a:Point,b:Point,c:string,size:number){
    doc.setLineWidth(size).setDrawColor(c).line(X(a.x),Y(a.y),X(b.x),Y(b.y));
  }
  for(let first=0;first<buildings.length;first++){
    title("Lageplan");
    label("Grundstück   /   "+fmt(areaOf(plot))+" m²",19,35,13,true);
    label("1 : "+scale+" bei A3",232,35,11,false,"right");
    polygon(plot,"#e7efdf");
    if(path)polygon([{x:path.start,y:H},{x:path.end,y:H},{x:path.end,y:H+150},{x:path.start,y:H+150}].map(q=>sitePoint(p,q)),"#d1cec5","#aaa89f");
    for(const b of buildings){
      const apron=driveway(p,b);
      if(apron.length)polygon(apron,"#d1cec5","#aaa89f");
    }
    if(terrace.length)polygon(terrace,"#ecd5b0");
    polygon(house,"#fffaf0");
    if(Math.min(W,H)*k>2000)label("Haus",X(-p.side),Y(p.offset)+1,10,true,"center");
    buildings.forEach((b,i)=>{
      const {half,front,rear,side,sideDoors,split}=layout(b);
      function pt(x:number,y:number){
        const q=rotatePoint({x,y},b.turn);
        return {x:q.x+b.x,y:q.y+b.y};
      }
      polygon(corners(b),"#f6dfbd");
      if(b.storage)polygon([pt(-half,rear),pt(half,rear),pt(half,split),pt(-half,split)],"#b8d5bd");
      if(b.kind==="Garage")line(pt(-b.gate/2,front),pt(b.gate/2,front),"#407398",1.3);
      for(const y of sideDoors)line(pt(side*half,y-.45),pt(side*half,y+.45),"#407398",.9);
      const q=pt(0,b.storage/2);
      label(String(i+1),X(q.x),Y(q.y)+1,10,true,"center");
    });
    const winding=Math.sign(plot.reduce((sum,a,i)=>{
      const b=plot[(i+1)%plot.length];
      return sum+a.x*b.y-b.x*a.y;
    },0));
    plot.forEach((a,i)=>{
      const b=plot[(i+1)%plot.length],len=dist(a,b);
      const road=(a===street.a&&b===street.b)||(a===street.b&&b===street.a);
      let angle=Math.atan2(a.y-b.y,b.x-a.x)*180/Math.PI;
      if(angle>90)angle-=180;
      if(angle<=-90)angle+=180;
      const text="G"+(i+1)+(len*k>35?"   "+fmt(len)+" m":"")+(road&&len*k>60?"   Straße":"");
      if(len*k>9){
        doc.setFont("helvetica","bold").setFontSize(10);
        const half=doc.getTextWidth(text)/2;
        doc.text(text,X((a.x+b.x)/2)+winding*4*(b.y-a.y)/len-Math.cos(angle*Math.PI/180)*half,
          Y((a.y+b.y)/2)-winding*4*(b.x-a.x)/len+1+Math.sin(angle*Math.PI/180)*half,{angle});
      }
    });
    const arrow=rotatePoint({x:0,y:-7},p.north+90+(p.turn??0));
    doc.setDrawColor(ink).setLineWidth(.7).line(27,54,27+arrow.x,54+arrow.y);
    label("N",27+1.6*arrow.x,55+1.6*arrow.y,11,true,"center");
    label("Flachdächer   /   Maße in Metern",248,35,13,true);
    label("Haus   "+fmt(W/100)+" × "+fmt(H/100)+" m",400,35,11,false,"right");
    {
      const b=buildings[first],m=measureAnnex(p,b),y=45;
      doc.setFillColor("#eaf1e9").roundedRect(248,y,153,13,1,1,"F");
      label((first+1)+"    "+b.kind,252,y+8.5,14,true);
      label(fmt(b.width*b.depth)+" m²",397,y+8.5,12,true,"right");
      const row=(s:string,val:string,n:number)=>{
        label(s,252,y+22+8*n);label(val,397,y+22+8*n,11,true,"right");
      };
      row("Breite × Länge × Höhe",[b.width,b.depth,b.height].map(fmt).join(" × "),0);
      row("Zum Haus",m.houseText,1);
      row("Nächste Grenze",m.edgeText,2);
      if(b.kind==="Garage"){
        row("Stellplatz / Torbreite",fmt(b.depth-b.storage)+" m / "+fmt(b.gate)+" m",3);
        if(b.storage)row("HWR 2 / Schuppen",fmt(b.width)+" × "+fmt(b.storage)+" m",4);
      }
      if(m.warnings.length){
        doc.setTextColor("#973822").text(doc.splitTextToSize(m.warnings.join(" · "),140),252,y+65);
      }else{
        const nearest=m.setbacks.map((d,i)=>({d,i})).sort((a,b)=>a.d-b.d).slice(0,8).sort((a,b)=>a.i-b.i);
        label("Grenzabstände"+(m.setbacks.length>8?" · 8 nächste Kanten":""),252,y+66,11,true);
        nearest.forEach(({i,d},l)=>label("G"+(i+1)+"   "+fmt(d)+" m",252+l%4*37,y+75+Math.floor(l/4)*8,10));
      }
      const ratio=[50,75,100,125,150,200,250,300].find(n=>b.depth*1000/n<=91&&b.width*1000/n<=120)??300;
      const d=1000/ratio,bw=b.width*d,bh=b.depth*d,storage=b.storage*d;
      const x=324-bw/2,t=191-bh/2;
      label("Grundriss   /   "+b.kind,252,139,11,true);
      label("1 : "+ratio,397,139,10,false,"right");
      doc.setFillColor("#f6dfbd").setDrawColor(ink).setLineWidth(.55).rect(x,t,bw,bh,"FD");
      if(storage){
        doc.setFillColor("#b8d5bd").rect(x,t,bw,storage,"FD");
        if(storage>6)label("HWR 2",324,t+storage/2+1,9,true,"center");
      }
      if(bw>14&&bh-storage>6)label(b.kind==="Schuppen"?"Lager":"Parken",324,t+(bh+storage)/2+1,9,true,"center");
      doc.setDrawColor("#407398").setLineWidth(1.3);
      if(b.kind==="Garage")doc.line(324-b.gate*d/2,t+bh,324+b.gate*d/2,t+bh);
      const side=b.right?x+bw:x;
      for(const at of layout(b).sideDoors){
        const door=t+bh/2+at*d;
        doc.line(side,door-.45*d,side,door+.45*d);
      }
      label(fmt(b.width)+" m",324,t+bh+5,10,false,"center");
      if(storage)label(fmt(b.storage)+" m",x+bw+4,t+storage/2+1,10);
      label(fmt(b.depth-b.storage)+" m",x+bw+4,t+(bh+storage)/2+1,10);
    }
    label("Blau markiert Tore und Seitentüren. Abstände ab Außenwand.",248,249,10);
    label("Straßenverlauf schematisch. Grenzabstände vor Ort prüfen.",248,256,10);
  }
}
