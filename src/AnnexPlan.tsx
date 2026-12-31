import {Drawing} from "./Drawing";
import {rooms} from "./rooms";
import {rectangle} from "./outline";
import {fmt,type Point} from "./model";
import {template} from "./buildings";
import {type Annex} from "./annex";

export function AnnexPlan({b,index,selected,warning,plan}:{b:Annex;index:number;selected?:boolean;warning?:boolean;plan?:{names:boolean;furniture:boolean;doors:boolean;electric:boolean;lamps:boolean}}){
  const half=b.width/2,rear=-b.depth/2;
  const c=warning?"#aa3d23":selected?"#225b44":"#475d57";
  const child=b.building??template(b,"preview");
  const ring=child.outline??rectangle(b.width*100,b.depth*100);
  return <g data-annex={index} transform={`translate(${b.x} ${b.y}) rotate(${b.turn}) translate(${-half} ${rear}) scale(.01)`} cursor={plan?"pointer":"move"}>
    <title>{child.name} bearbeiten</title>
    <g pointerEvents="none">
      <Drawing p={child} rs={rooms(child)} dims={false} names={plan?.names??true} furn={plan?.furniture??false} electric={plan?.electric} lamps={plan?.lamps} doors={plan?.doors} labelAngle={-b.turn}/>
    </g>
    <polygon points={ring.map(q=>q.x+","+q.y).join(" ")} fill="transparent" stroke={selected||warning?c:"none"} strokeWidth={8}/>
  </g>;
}

export function Gap({line}:{line:{pt:Point;end:Point;d:number}}){
  const {pt,end,d}=line;
  if(d<.05)return null;
  const a=Math.atan2(end.y-pt.y,end.x-pt.x)*180/Math.PI;
  return <g pointerEvents="none" transform={`translate(${pt.x} ${pt.y}) rotate(${a})`}>
    <path d={`M0 -.18V.18M0 0H${d}m0 -.18V.18`} stroke="#1b5844" strokeWidth=".055"/>
    <text transform={`translate(${d/2} 0) rotate(${a>90||a<=-90?180:0})`} y="-.17" textAnchor="middle"
      fontSize=".43" fontWeight="700" fill="#194b35" stroke="#f3f6ed" strokeWidth=".14" paintOrder="stroke">{fmt(d)} m</text>
  </g>;
}
