import {fmt,type Point} from "./model";
import {layout,type Annex} from "./annex";

export function AnnexPlan({b,index,selected,warning,plan}:{b:Annex;index:number;selected?:boolean;warning?:boolean;plan?:{names:boolean;furniture:boolean;doors:boolean}}){
  const {half,front,rear,split,side,sideDoors}=layout(b);
  const c=warning?"#aa3d23":selected?"#225b44":"#475d57";
  const length=b.depth-b.storage,parking=b.kind!=="Schuppen";
  const angle=((b.turn+90)%180)-90;
  function caption(y:number,name:string,n:number){
    if(plan&&!plan.names)return null;
    const size=plan?Math.min(.46,b.width/6,n/4):Math.min(.48,b.width/8,n/4);
    return <g transform={`translate(0 ${y}) rotate(${plan?-b.turn:angle-b.turn})`} fontSize={size} textAnchor="middle" fill="#243f33">
      {plan&&<rect x={-2.55*size} y={-size*1.12} width={5.1*size} height={size*2.52} rx={size*.3} fill="#fffcf5" fillOpacity=".94"/>}
      <text y={-size*.1} fontWeight="700">{name}</text>
      <text y={size} fontSize={size*.88}>{plan?fmt(n*b.width)+" m²":fmt(n)+" m"}</text>
    </g>;
  }
  return <g data-annex={index} transform={`translate(${b.x} ${b.y}) rotate(${b.turn})`} cursor={plan?"pointer":"move"}>
    {plan&&<title>{b.kind} {index+1} im Lageplan bearbeiten</title>}
    <rect x={-half} y={rear} width={b.width} height={b.depth} fill={warning?"#fbe1d8":"#fdfaf3"}/>
    {b.storage>0&&<>
      <rect x={-half} y={rear} width={b.width} height={b.storage} fill="#e1eadc"/>
      <path d={`M${-half} ${split}h${b.width}`} stroke={c} strokeWidth=".13"/>
      {caption(rear+b.storage/2,"HWR 2",b.storage)}
    </>}
    {parking&&(!plan||plan.furniture)&&length>=4.8&&<g transform={`translate(0 ${front-length/2})`} fill="#dce4e5" stroke="#859a9e" strokeWidth=".045">
      <rect x="-.91" y="-2.25" width="1.82" height="4.5" rx=".38"/>
      <path d="M-.7 -1.6 Q0 -1.85 .7 -1.6 L.61 -1.1 H-.61Z M-.65 .82H.65L.75 1.48Q0 1.7-.75 1.48Z" fill="#93a7aa"/>
    </g>}
    <rect x={-half+.08} y={rear+.08} width={b.width-.16} height={b.depth-.16} fill="none"
      stroke={c} strokeWidth=".16" strokeDasharray={b.kind==="Carport"?".3 .18":undefined}/>
    {b.kind==="Garage"&&<path d={`M${-b.gate/2} ${front-.08}h${b.gate}`} stroke="#83a4b2" strokeWidth=".2"/>}
    {sideDoors.map(y=><g key={y} transform={`translate(${side*(half-.08)} ${y-.45}) scale(${-side} 1)`}>
      <path d="M0 0v.9" stroke="#fffaf1" strokeWidth=".2"/>
      {(!plan||plan.doors)&&<path d="M0 0h.9A.9 .9 0 0 1 0 .9" fill="none" stroke={c} strokeWidth=".045"/>}
    </g>)}
    {parking&&<path d={`M-.24 ${front+.4}l.24 -.26 .24 .26`} stroke={c} strokeWidth=".08" fill="none"/>}
    {caption(front-length/2,b.kind,length)}
    {selected&&<rect x={-half-.14} y={rear-.14} width={b.width+.28} height={b.depth+.28} stroke={c} strokeWidth=".06" rx=".12" fill="none"/>}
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
