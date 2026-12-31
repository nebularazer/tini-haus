import {memo} from "react";
import {AnnexPlan} from "./AnnexPlan";
import {annexPose,corners,driveway,frontage,measureAnnex,walkway} from "./annex";
import type {bounds} from "./deck";
import {dist,fmt,type Plan,type Point} from "./model";
import {housePoint,parcel} from "./parcel";
import {slab} from "./slab";

// Keep the editing surface in house centimetres, including when the slab is rotated.
export function siteFrame(p:Plan,house:ReturnType<typeof bounds>){
  const vertices=[...parcel(p),...(p.annexes??[]).flatMap(corners)].map(q=>housePoint(p,q));
  const xs=vertices.map(q=>q.x),ys=vertices.map(q=>q.y);
  const left=Math.min(house.left,...xs),right=Math.max(house.right,...xs);
  const top=Math.min(house.top,...ys),bottom=Math.max(house.bottom,...ys);
  return {left,top,width:right-left,height:bottom-top};
}

function points(vertices:Point[]){
  return vertices.map(q=>q.x+","+q.y).join(" ");
}

export const SitePlan=memo(function SitePlan({p,dims,names,furniture,doors,electric,lamps}:{
  p:Plan;electric:boolean;lamps:boolean;dims:boolean;names:boolean;furniture:boolean;doors:boolean;
}){
  const {H}=slab(p),plot=parcel(p),boundary=plot.map(q=>housePoint(p,q));
  const path=walkway(p),buildings=p.annexes??[],road=frontage(plot);
  const a=boundary[plot.indexOf(road.a)],b=boundary[plot.indexOf(road.b)],length=dist(a,b);
  const sign=Math.sign(boundary.reduce((s,q,i)=>{
    const v=boundary[(i+1)%boundary.length];
    return s+q.x*v.y-v.x*q.y;
  },0));
  return <g data-site="">
    <defs>
      <pattern id="sitePaving" patternUnits="userSpaceOnUse" width="60" height="30">
        <rect width="60" height="30" fill="#e1dfd5" stroke="#cbc9bf" strokeWidth="1.5"/>
      </pattern>
    </defs>
    <g pointerEvents="none">
      <g transform={`translate(${a.x} ${a.y}) rotate(${road.turn-90-(p.turn??0)})`}>
        <rect width={length} height="110" y="12" rx="8" fill="#c6cbc8"/>
        <path d={`M0 67H${length}`} stroke="#fff" strokeWidth="6" strokeDasharray="64 48"/>
      </g>
      <polygon data-boundary="" points={points(boundary)} fill="#dfebd5" fillOpacity=".87" stroke="#75916f" strokeWidth="4"/>
      {path&&<rect x={path.start} y={H} width={path.end-path.start} height="150" fill="url(#sitePaving)"/>}
      {buildings.map((building,i)=>{
        const drive=driveway(p,building);
        return drive.length>0&&<polygon key={i} points={points(drive.map(q=>housePoint(p,q)))} fill="url(#sitePaving)"/>;
      })}
      {boundary.map((q,i)=>{
        const v=boundary[(i+1)%boundary.length],d=dist(q,v);
        const angle=Math.atan2(v.y-q.y,v.x-q.x)*180/Math.PI;
        const street=q===a&&v===b||q===b&&v===a;
        const label=[street&&"Straße",dims&&fmt(d/100)+" m"].filter(Boolean).join(" · ");
        if(!label||d<label.length*24)return null;
        return <g key={i} transform={`translate(${(q.x+v.x)/2} ${(q.y+v.y)/2}) rotate(${angle}) translate(0 ${-sign*(street?67:44)}) rotate(${Math.abs(angle)>90?180:0})`}>
          <text y="12" textAnchor="middle" fill="#405846" fontWeight="600" fontSize="36"
            stroke={street?"#c6cbc8":"#f8f9f5"} strokeWidth="12" paintOrder="stroke">{label}</text>
        </g>;
      })}
    </g>
    {buildings.map((building,i)=>{
      const pose=annexPose(p,building);
      return <g key={i} transform="scale(100)">
        <AnnexPlan b={{...building,x:pose.x/100,y:pose.y/100,turn:pose.turn}} index={i}
          plan={{names,furniture,doors,electric,lamps}} warning={!!measureAnnex(p,building).warnings.length}/>
      </g>;
    })}
  </g>;
});
