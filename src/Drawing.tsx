import {vehicles,isGate} from "./model";
import {Clearance} from "./Clearance";
import {targets} from "./connections";
import {deviceLayer} from "./Layers";
import {inner,rectangle} from "./outline";
import {slab} from "./slab";
import { deckFurniture, deckFor, deckRect, bounds, unitPosition } from "./deck";
import { exteriorCount, elevation, isEntrance, doorColors, doorFinish, hasBlind, flipped, doubleLeaf, sashType, angle, len, colors, fmt, type Plan, type Point, type Electrical } from "./model";
import { Marker } from "./Electrical";
import { contains, roomSize, type Room } from "./rooms";
import { Furniture } from "./Furniture";
export type Member={type:"items"|"electrical";i:number};
export type Sel = { type: "items" | "openings" | "walls" | "rooms" | "electrical" | "marks"; i: number; members?: Member[] };
export const green = "#28674f";
export function Dim({ a, b, text }: { a: Point; b: Point; text?: string }) {
  const l = Math.hypot(a.x - b.x, a.y - b.y);
  return (
    <g
      transform={`translate(${a.x} ${a.y}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI})`}
      pointerEvents="none"
    >
      <path
        stroke="#606960"
        strokeWidth="1.6"
        d={`M-8 0H${l + 8} M0 -14V14 M-7 7L7 -7 M${l} -14V14 m-7 -7l14 -14`}
      />
      <text
        x={l / 2}
        y="-12"
        fontWeight="500"
        fontSize="22"
        textAnchor="middle"
        stroke="#fff" strokeWidth="5" paintOrder="stroke"
        fill="#404941"
      >
        {text ?? fmt(l / 100) + " m"}
      </text>
    </g>
  );
}
function roomLabelScale(room:Room,base:number,limit:number){
  const half=Math.max(66,room.name.length*7+10);
  // Only enlarge a label if its corners stay inside the room.
  for(let scale=limit;scale>base;scale-=.15){
    if([-1,1].every(dx=>[-1,1].every(dy=>contains(room.poly,{
      x:room.x+dx*(half*scale+4),y:room.y+dy*(34*scale+4),
    }))))return scale;
  }
  return base;
}
function AreaLabel({name,area,names,size,selected}:{
  name:string; area:number; names:boolean; size?:{width:number;depth:number}; selected:boolean;
}){
  if(!names&&!size)return null;
  const half=Math.max(size?95:66,names?name.length*7+10:0);
  return <g textAnchor="middle">
    <rect x={-half} y={names?-34:-19} width={half*2} height={names?(size?94:68):38}
      rx="9" fill={selected?green:"#fffcf5"} fillOpacity={selected?1:.9}/>
    {names&&<>
      <text fontSize="24" fontWeight="650" y="-5" fill={selected?"white":"#2e3730"}>{name}</text>
      <text fontSize="21" y="22" fill={selected?"white":"#54594f"}>{fmt(area)} m²</text>
    </>}
    {size&&<text fontSize={names?19:21} y={names?47:7} fill={selected?"white":green}>
      {fmt(size.width/100)} × {fmt(size.depth/100)} m
    </text>}
  </g>;
}
function EdgeLengths({ room, names }: { room: Room; names: boolean }) {
  const size = roomSize(room);
  return size.edges.map(({ x, y, rotation, length }, j) => {
    if (length < 84) return null;
    const a = rotation * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    // Slide along the edge to leave the room label unobstructed.
    const max = length / 2 - 42;
    const offset = [0, -max, max].find(d => !names ||
      Math.abs(x + c * d - s * 19 - room.x) > Math.max(95, room.name.length * 7 + 10) + 40 * Math.abs(c) + 15 * Math.abs(s) ||
      Math.abs(y + s * d + c * 19 - room.y - 13) > 47 + 40 * Math.abs(s) + 15 * Math.abs(c));
    if (offset == null) return null;
    return <g key={j} pointerEvents="none"
      transform={`translate(${x} ${y}) rotate(${rotation}) translate(${offset} 19) rotate(${Math.abs(rotation) > 90 ? 180 : 0})`}>
      <rect x="-39" y="-14" width="78" height="28" rx="6" fill={green}/>
      <text textAnchor="middle" fill="white" y="7" fontSize="20">{fmt(length / 100)}</text>
    </g>;
  });
}

export function Drawing({
  p,
  rs,
  sel,
  labelAngle=0,dims = true,
  inside = false,
  electric = false, deviceFilter, lamps=electric, doors=true,
  zoom = 1, overview = false,
  furn = true,
  names = true,
  print = false,
  deckSelected = false,
  overlay, underlay, annotations=true,
  unitSelected = false,
}: {
  p: Plan;
  rs: Room[];
  sel?: Sel;
  labelAngle?:number; dims?: boolean;
  inside?: boolean;
  deviceFilter?:(pt:Electrical)=>boolean;
  electric?: boolean; lamps?:boolean; doors?:boolean;
  zoom?: number; overview?:boolean;
  furn?: boolean;
  names?: boolean;
  print?: boolean;
  deckSelected?: boolean;
  underlay?:React.ReactNode; annotations?:boolean;
  overlay?: React.ReactNode;
  unitSelected?: boolean;
}) {

  const {W,H}=slab(p);
  const rim=p.outline&&inner(p);
  const active = (type: string, i: number) => (sel?.type === type && sel.i === i) || !!sel?.members?.some(m=>m.type===type&&m.i===i);
  const deck = deckFor(p), rect = deckRect(p,deck), frame = bounds(p,deck, p.outdoor);
  const labelScale=overview?Math.max(1,Math.min(1.6,1.9/zoom)):1;
  const deckSize=inside || (dims && (print || (names && deckSelected))) ? deck : undefined;
  const unit = p.outdoor, pos = unit && unitPosition(p,unit);
  const stack = p.items.map((f, i) => ({ f, i })).sort((a, b) => elevation(p.items,a.f)+a.f.h - elevation(p.items,b.f)-b.f.h);
  const selected = sel?.type === "walls" ? p.walls[sel.i] : null;
  return (
    <g fontFamily="'DM Sans Variable',Arial,sans-serif">
      <defs>
        {[...colors, "#dfbe95"].map((c, i) => (
          <pattern
            id={i === colors.length ? "wood" : "floor" + i}
            key={i}
            width={i < 3 ? 360 : i === colors.length ? 90 : 60}
            height={i < 3 ? 72 : 60}
            patternUnits="userSpaceOnUse"
          >
            <rect width="100%" height="100%" fill={c} />
            {i < 3 || i === colors.length ? (
              Array.from({ length: i === colors.length ? 6 : 4 }, (_, j) => (
                <g
                  key={j}
                  transform={"translate(0 " + j * (i === colors.length ? 10 : 18) + ")"}
                >
                  <rect
                    width="360"
                    height="18"
                    fill={j % 2 ? "#fff" : "#9b682b"}
                    opacity={j % 2 ? 0.13 : 0.05}
                  />
                  <path
                    d={`M0 0H360M${j * 83 + 21} 0v18m180 0v-18`}
                    stroke="#77542a"
                    opacity=".19"
                  />
                  <path
                    d="M0 6Q82 3 163 6T360 6 M50 10H126 M160 13H300"
                    stroke="#916439"
                    opacity=".11"
                    fill="none"
                  />
                </g>
              ))
            ) : i < 5 ? (
              <path d="M0 60V0H60" fill="none" stroke="#fff" strokeWidth="3" />
            ) : null}
          </pattern>
        ))}
        <pattern id="rug" width="9" height="9" patternUnits="userSpaceOnUse">
          <rect width="9" height="9" fill="#e1daca" />
          <path d="M0 0L9 9M9 0L0 9" stroke="#fdf9f1" strokeWidth="1.5" />
        </pattern>
        <pattern id="boards" width="100" height="30" patternUnits="userSpaceOnUse"
          patternTransform={!p.outline && deck.side % 2 ? "rotate(90)" : undefined}>
          <rect width="100" height="30" fill="#c99561" />
          <rect y="1" width="100" height="14" fill="#d5aa78" />
          <path d="M0 0H100M0 15H100" stroke="#815f42" strokeWidth="1.5" />
          <path d="M0 5Q25 7 50 5T100 5M0 22H100" stroke="#855736" opacity=".23" fill="none" />
          <circle cx="7" cy="8" r="1" fill="#956d4a"/>
          <circle cx="7" cy="23" r="1" fill="#956d4a"/>
        </pattern>
      </defs>
      {deck.enabled && (
        <g data-deck="true" transform={`translate(${rect.x} ${rect.y}) rotate(${rect.rotation} ${rect.w/2} ${rect.h/2})`}>
          <rect width={rect.w} height={rect.h} fill="url(#boards)"
            stroke={deckSelected ? green : "#956c46"} strokeWidth={deckSelected ? 7 : 3} />
          <rect x={6} y={6} width={rect.w - 12} height={rect.h - 12} fill="none" stroke="#936640" strokeWidth="2"/>
          {furn && deckFurniture(p,deck).map((f,i)=><g key={i} pointerEvents="none"
            transform={`rotate(${-rect.rotation} ${rect.w/2} ${rect.h/2}) translate(${f.x-rect.x} ${f.y-rect.y}) rotate(${f.r})`}><Furniture f={f}/></g>)}
          <g transform={`translate(${rect.w/2} ${rect.h/2}) rotate(${-rect.rotation}) scale(${Math.min(labelScale,rect.w/200,rect.h/120)})`}>
            <AreaLabel name="Terrasse" area={deck.width*deck.depth/10000} names={names} size={deckSize} selected={deckSelected}/>
          </g>
        </g>
      )}
      {unit && pos && <g data-outdoor="true" transform={`translate(${pos.x} ${pos.y})`}>
        <g transform={`rotate(${pos.rotation}) translate(${-unit.width/2} ${-unit.depth/2})`}>
          <rect rx="4" width={unit.width} height={unit.depth} fill="#e1e6e5"
            stroke={unitSelected ? green : "#52615e"} strokeWidth={unitSelected ? 5 : 2}/>
          <rect x={5} y={unit.depth-7} width={unit.width-10} height="5" rx="2" fill="#43504e"/>
          <path d={`M${unit.width*.72} 1v${unit.depth-8}`} stroke="#a1adac" strokeWidth="2"/>
        </g>
        <text transform={`rotate(${unit.side % 2 ? -90 : 0})`} y="6" textAnchor="middle" fill="#253b36" fontSize="18" fontWeight="bold">WP</text>
      </g>}
      <polygon points={(p.outline??rectangle(W,H)).map(q=>q.x+","+q.y).join(" ")}
        fill={p.outline&&!p.walls.some(w=>w.open)?"#393d39":"#ede7dd"}
        style={print ? {} : { filter: "drop-shadow(3px 9px 10px #35251323)" }}
      />
      {rs.map((r, i) => (
        <path
          key={i}
          data-hit={"rooms " + i}
          d={r.poly.map((ring) => "M" + ring.join("L") + "Z").join("")}
          fill={r.floorColor??"url(#floor" + r.floor + ")"}
          stroke={active("rooms", i) ? green : "none"}
          strokeWidth={10}
        />
      ))}
      {underlay}
      {furn && (
        <g
          style={print ? {} : { filter: "drop-shadow(2px 4px 4px #38261240)" }}
        >
          {stack.map(({ f, i }) => (
            <g
              key={i}
              transform={`translate(${f.x} ${f.y}) rotate(${f.r})`}
              data-hit={"items " + i}
            >
              <Furniture f={f} />
              <rect
                x={-f.w / 2}
                y={-f.d / 2}
                width={f.w}
                height={f.d}
                fill={vehicles[f.kind]?"transparent":f.finish??"transparent"} fillOpacity=".53"
                stroke={active("items", i) ? green : "none"}
                strokeWidth="5"
              />
            </g>
          ))}
        </g>
      )}
      {furn&&p.items.map((f,i)=>vehicles[f.kind]&&(f.clearance||active("items",i))&&<Clearance key={i} f={f} p={p}/>)}
      {overlay}
      {p.outline?.map((q,i)=>{
        const j=(i+1)%p.outline!.length;
        if(p.walls[i].open)return null;
        return <polygon key={i} data-hit={"walls "+i} points={[q,p.outline![j],rim![j],rim![i]].map(v=>v.x+","+v.y).join(" ")}
          fill={active("walls",i)?green:"#393d39"}/>;
      })}
      {Array.from(p.walls.entries()).sort(([,a], [,b]) => Number(!!b.zone) - Number(!!a.zone)).map(([i,v]) => (
        <g
          key={i}
          data-hit={"walls " + i}
          transform={`translate(${v.x} ${v.y}) rotate(${(angle(v) * 180) / Math.PI})`}
        >
          {(v.open||!p.outline||i>=p.outline.length)&&<path
            d={"M0 0H" + len(v)}
            stroke={active("walls", i) ? green : v.zone ? "#807057" : "#393d39"}
            strokeWidth={v.zone||v.open ? 2 : v.t}
            strokeLinecap={i >= exteriorCount(p) && !v.zone ? "square" : "butt"}
            strokeDasharray={v.zone||v.open ? "7 6" : undefined}
          />}
          {v.open&&[0,len(v)-v.t].map((x,j)=><rect key={j} x={x} y={-v.t/2} width={v.t} height={v.t} fill="#393d39"/>)}
          <path
            d={"M0 0H" + len(v)}
            stroke="transparent"
            strokeWidth={Math.max(28, v.t)}
          />
        </g>
      ))}
      {p.openings.map((o, i) => {
        const { wall, at, w, door, style, hingeRight } = o;
        const flip = flipped(o,p);
        const v = p.walls[wall],
          t = v.t,
          leaf = doubleLeaf(o) ? w / 2 : w;
        return (
          <g
            key={i}
            data-hit={"openings " + i}
            stroke={active("openings", i) ? green : "#444a43"}
            strokeWidth={active("openings", i) ? 5 : 2}
            transform={`translate(${v.x} ${v.y}) rotate(${(angle(v) * 180) / Math.PI}) translate(${at - w / 2} 0) scale(1 ${flip ? -1 : 1})`}
          >
            <rect
              width={w}
              height={t + 1}
              y={-t / 2 - 0.5}
              fill={door ? "#f2e7d5" : "#f9fcfb"}
            />
            {hasBlind(o,p) && o.blindClosed && <path d={`M0 ${(!p.outline && (wall === 2 || wall === 3) ? 1 : -1) * (flip ? -1 : 1) * (t/2+2)}H${w}`} strokeWidth="7" stroke="#394a55"
              strokeDasharray={o.blind === "ZIP-Screen" ? "8 4" : undefined}/>}
            {(door&&!doors)||style === "Durchgang" ? null : isGate(o)&&style!=="Flügeltor"? <g fill={doorColors[doorFinish(o,p)]}><rect y={-4} width={w} height="8"/><path d={`M0 10h${w}M${w/2-12} 28l12 -12 12 12`} fill="none"/></g> : style === "Schiebetür" ? (
              <g transform={hingeRight ? `translate(${w} 0) scale(-1 1)` : undefined}>
                <rect y={t / 2 + 2} width={w} height={5} fill={doorColors[doorFinish(o,p)]}/>
                <path d={`M${w} ${t / 2 + 4}h${w}m-8 -5l8 5-8 5`} fill="none" />
              </g>
            ) : door ? (
              (doubleLeaf(o) ? [false, true] : [hingeRight]).map((right, j) => (
                <g key={j} transform={right ? `translate(${w} 0) scale(-1 1)` : undefined}>
                  <path
                    d={`M0 ${t / 2 + leaf}a${leaf} ${leaf} 0 0 0 ${leaf} ${-leaf}`}
                    fill="none"
                  />
                  <rect y={t / 2} width={isEntrance(o,p) ? 8 : 5} height={leaf} fill={doorColors[doorFinish(o,p)]} />
                </g>
              ))
            ) : (
              <>
                <rect y="-6" width={w} height="12" fill={o.frosted ? "#a3bbc4" : "#dfefef"} />
                <path
                  d={"M0 0H" + w + (doubleLeaf(o) ? " M" + w / 2 + " -7v14" : "")}
                />
                {sashType(o) !== "Fest" && (doubleLeaf(o) ? [false, true] : [hingeRight]).map((right, j) => (
                  <g key={j} pointerEvents="none" transform={`translate(${right ? w : 0} 6) scale(${right ? -1 : 1} 1)`}
                    stroke={active("openings", i) ? green : "#487579"} fill="none" strokeWidth={active("openings", i) ? 4 : 2}>
                    <path d={`M0 0L${leaf * 0.866} ${leaf / 2}`} />
                    <path d={`M${leaf} 0A${leaf} ${leaf} 0 0 1 ${leaf * 0.866} ${leaf / 2}`} strokeDasharray="5 4"/>
                    <circle r="3" fill="#487579"/>
                  </g>
                ))}
              </>
            )}
          </g>
        );
      })}
      {(names || inside) && rs.map((r,i)=>{
        const selected=active("rooms",i);
        const size=inside || (dims && selected) ? roomSize(r) : undefined;
        const base=!names ? 1 : r.name==="Garderobe" ? .57 : r.area<3 ? .84 : 1;
        const scale=names&&!size&&labelScale>1?roomLabelScale(r,base,labelScale):base;
        return <g key={i} transform={`translate(${r.x} ${r.y}) rotate(${labelAngle}) scale(${scale})`}
          data-hit={names?"rooms "+i:undefined} pointerEvents={names?undefined:"none"}>
          <AreaLabel name={r.name} area={r.area} names={names} size={size} selected={selected}/>
        </g>;
      })}
      {dims && (
        <>
          <Dim a={{ x: 0, y: frame.top - 73 }} b={{ x: W, y: frame.top - 73 }} />
          <Dim a={{ x: frame.left - 67, y: H }} b={{ x: frame.left - 67, y: 0 }} />
          <path
            d={`M0 -10V${frame.top - 80}M${W} -10V${frame.top - 80} M-10 0H${frame.left - 74}M-10 ${H}H${frame.left - 74}`}
            stroke="#848780"
            strokeWidth="1.2"
          />
          {p.outline?.map((q,i)=>{
            const b=p.outline![(i+1)%p.outline!.length],a=Math.atan2(b.y-q.y,b.x-q.x);
            if(Math.hypot(b.x-q.x,b.y-q.y)<100)return null;
            const x=(q.x+b.x)/2+25*Math.sin(a),y=(q.y+b.y)/2-25*Math.cos(a);
            return <text key={i} transform={`translate(${x} ${y}) rotate(${a*180/Math.PI+(Math.cos(a)<-.001?180:0)})`}
              y="6" textAnchor="middle" fill="#404941" stroke="white" paintOrder="stroke" strokeWidth="5" fontSize="18">{fmt(Math.hypot(b.x-q.x,b.y-q.y)/100)} m</text>;
          })}
          {!p.outline && [false, true].map((vertical) => {
            const spans = [
              0,
              ...p.walls
                .slice(4)
                .filter((v) =>
                  vertical
                    ? v.end.x > W - 34 && v.y === v.end.y
                    : v.end.y > H - 34 && v.x === v.end.x,
                )
                .map((v) => (vertical ? v.y : v.x)),
              vertical ? H : W,
            ].sort((a, b) => a - b);
            const pt = (n: number) =>
              vertical ? { x: frame.right + 70, y: H - n } : { x: n, y: frame.bottom + 70 };
            return spans
              .slice(1)
              .map((b, j) =>
                b - spans[j] > 90 ? (
                  <Dim
                    key={+vertical + "-" + j}
                    a={pt(vertical ? H - b : spans[j])}
                    b={pt(vertical ? H - spans[j] : b)}
                  />
                ) : null,
              );
          })}
        </>
      )}
      {dims && sel?.type === "rooms" && rs[sel.i] &&
        <EdgeLengths room={rs[sel.i]} names={names}/>}
      {dims && selected && <Dim a={selected} b={selected.end}/>}
      {electric&&sel?.type==="electrical"&&!sel.members&&(()=>{
        const source=p.electrical?.[sel.i];
        if(!source?.links)return null;
        return targets(p).filter(t=>!t.building&&source.links!.some(l=>!l.building&&l.target===t.uid)).map(t=>
          <g key={t.uid} pointerEvents="none" stroke="#14634c" fill="none" strokeWidth="2.5">
            <line x1={source.x} y1={source.y} x2={t.x} y2={t.y} strokeDasharray="7 6"/>
            <circle cx={t.x} cy={t.y} r="18"/>
          </g>);
      })()}
      {p.electrical?.map((point, i) => (!deviceFilter||deviceFilter(point))&&(deviceLayer(point)==="Leuchten"?lamps:electric)&&
        <Marker zoom={zoom} key={i} point={point} i={i} print={print} active={active("electrical", i)} />)}
      {annotations && p.marks?.map((m,i)=>{
        if(print && (!m.print || electric)) return null;
        const dx=m.end.x-m.x,dy=m.end.y-m.y,l=Math.hypot(dx,dy)||1;
        const x=-dy*m.offset/l,y=dx*m.offset/l, color=active("marks",i)?green:"#185786";
        const lines=m.text?.match(/.{1,24}(?:\s|$)|.{1,24}/g)??[];
        const width=Math.max(70,...lines.map(s=>s.length*12+24));
        const left=dx<0?-width:0;
        return <g key={i} data-hit={"marks "+i} stroke={color} strokeWidth="2.5" fill={color}>
          <path d={`M${m.x+x} ${m.y+y}l${dx} ${dy}`} stroke="transparent" strokeWidth="26"/>
          {m.text!==undefined ? <>
            <path d={`M${m.x} ${m.y}l${dx} ${dy}`}/>
            <path transform={`translate(${m.x} ${m.y}) rotate(${Math.atan2(dy,dx)*180/Math.PI})`} d="M0 0L17 -5V5Z"/>
            <g transform={`translate(${m.end.x} ${m.end.y})`}>
              <rect x={left} y="-18" width={width} height={lines.length*25+12} rx="7" fill="#f3f9ff"/>
              {lines.map((s,j)=><text key={j} stroke="none" fontSize="20" x={left+10} y={7+j*25}>{s}</text>)}
            </g>
          </> : <>
            <path fill="none" d={`M${m.x} ${m.y}l${x} ${y}l${dx} ${dy}l${-x} ${-y}`}/>
            {dx<0?<Dim b={{x:m.x+x,y:m.y+y}} a={{x:m.end.x+x,y:m.end.y+y}}/>:<Dim a={{x:m.x+x,y:m.y+y}} b={{x:m.end.x+x,y:m.end.y+y}}/>}
          </>}
          {active("marks",i)&&[m,m.end].map((v,j)=><circle key={j} className="grip" data-end={j} cx={v.x} cy={v.y} r="12" fill="white" strokeWidth="5"/>)}
        </g>
      })}
      {selected && sel!.i >= exteriorCount(p) && (
        <g>
          {[selected, selected.end].map((q, i) => (
            <circle
              key={i}
              className="grip" data-end={i}
              cx={q.x}
              cy={q.y}
              r={14}
              fill="white"
              stroke={green}
              strokeWidth={5}
            />
          ))}
        </g>
      )}
    </g>
  );
}
