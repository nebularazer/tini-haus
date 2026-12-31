import type {Item,Plan} from "./model";
import {rotatePoint} from "./annex";

// Intersection of a vehicle centre ray with each wall's two faces and end caps.
function gap(p:Plan,f:Item,bearing:number,start:number){
  let nearest=Infinity;
  for(const w of p.walls){
    if(w.zone||w.open)continue;
    const a=rotatePoint({x:w.x-f.x,y:w.y-f.y},-bearing);
    const b=rotatePoint({x:w.end.x-f.x,y:w.end.y-f.y},-bearing);
    const scale=w.t/2/Math.hypot(b.x-a.x,b.y-a.y);
    const dx=(b.y-a.y)*scale,dy=(a.x-b.x)*scale;
    const corners=[{x:a.x+dx,y:a.y+dy},{x:b.x+dx,y:b.y+dy},{x:b.x-dx,y:b.y-dy},{x:a.x-dx,y:a.y-dy}];
    corners.forEach((v,i)=>{
      const u=corners[(i+1)%4];
      if((u.y>0)===(v.y>0))return;
      const x=v.x-v.y*(u.x-v.x)/(u.y-v.y);
      if(x>=0)nearest=Math.min(nearest,x-start);
    });
  }
  return nearest;
}
export function Clearance({p,f}:{p:Plan;f:Item}){
  const {w,d}=f;
  return <g transform={`translate(${f.x} ${f.y}) rotate(${f.r})`} pointerEvents="none">
    <g fill="#e69f31" fillOpacity=".22" stroke="#92510e" strokeWidth="2" strokeDasharray="7 5">
      <rect x={-w/2-75} y={-d*.28} width="75" height={d*.62}/>
      <rect x={w/2} y={-d*.28} width="75" height={d*.62}/>
      <rect x={-w/2} y={d/2} width={w} height="90"/>
    </g>
    {[0,90,180,270].map(a=>{
      const start=a%180?d/2:w/2,free=gap(p,f,a+f.r,start);
      if(!Number.isFinite(free))return null;
      const color=free<0?"#ae3924":"#18533c";
      return <g key={a} transform={`rotate(${a}) translate(${start} 0)`}>
        <path d={`M0 0H${free}`} stroke={color} strokeWidth="2"/>
        <text transform={`translate(${free/2} -8) rotate(${-a-f.r})`} textAnchor="middle" fill={color} fontSize="18" stroke="white" strokeWidth="6" paintOrder="stroke">{Math.round(free)} cm</text>
      </g>;
    })}
  </g>;
}
