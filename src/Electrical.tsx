import {
  Cable, EthernetPort, LampWallUp, Lightbulb, Plug, Power, Tv, Usb, Wifi, Zap, Columns3,
  ToggleLeft, ArrowUpDown, ChevronsUpDown, Sun, CircleDot, Plus, X, ArrowUp, ArrowDown,
  MoveHorizontal, MoveVertical,
} from "lucide-react";
import { moduleKinds, type Electrical, type ElectricalKind, type Frame, type ModuleKind } from "./model";

export const symbols: Record<ElectricalKind, typeof Plug> = {
  Steckdose: Plug, Doppelsteckdose: Cable, Netzwerkdose: EthernetPort,
  Lichtschalter: Power, Deckenleuchte: Lightbulb, Wandleuchte: LampWallUp,
  "TV-Dose": Tv, "USB-Steckdose": Usb, Starkstrom: Zap, "WLAN-Access-Point": Wifi,
  Kombirahmen: Columns3, Doppelschalter: ToggleLeft, Jalousieschalter: ArrowUpDown,
  Markisenschalter: ChevronsUpDown, Dimmer: Sun, Taster: CircleDot,
};
export function ink(kind: ElectricalKind) {
  if (["Netzwerkdose", "TV-Dose", "WLAN-Access-Point"].includes(kind)) return "#6545a0";
  if (kind.endsWith("schalter") || ["Deckenleuchte", "Wandleuchte", "Dimmer", "Taster"].includes(kind)) return "#a7520a";
  return "#115d9c";
}

export function FrameEditor({ frame, update }: { frame: Frame; update: (next: Frame) => void }) {
  const { modules, vertical } = frame;
  function move(i: number, step: number) {
    const next = [...modules];
    next.splice(i + step, 0, ...next.splice(i, 1));
    update({ ...frame, modules: next });
  }
  return <div className="frameEditor">
    <div className="orientation">
      {[false, true].map(v => <button key={String(v)} aria-pressed={vertical === v}
        className={vertical === v ? "active" : ""} onClick={() => update({ ...frame, vertical: v })}>
        {v ? <MoveVertical/> : <MoveHorizontal/>}{v ? "Vertikal" : "Horizontal"}
      </button>)}
    </div>
    <div className="framePreview">
      <div style={{ flexDirection: vertical ? "column" : "row" }}>
        {modules.map((kind, i) => {
          const Icon = symbols[kind];
          return <span key={i} title={kind}><Icon style={{ color: ink(kind) }}/></span>;
        })}
      </div>
    </div>
    <small>{vertical ? "Von oben nach unten" : "Von links nach rechts"} · {modules.length} / 12</small>
    {modules.map((kind, i) => <div key={i} className="moduleRow">
      <b>{i + 1}</b>
      <select aria-label={"Modul " + (i + 1)} value={kind}
        onChange={e => update({ ...frame, modules: modules.map((m, j) => i === j ? e.target.value as ModuleKind : m) })}>
        {moduleKinds.map(m => <option key={m} value={m}>{m === "Jalousieschalter" ? "Jalousie ↑↓" : m === "Markisenschalter" ? "Markise ↑↓" : m}</option>)}
      </select>
      <button title={"Modul " + (i + 1) + " vorziehen"} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp/></button>
      <button title={"Modul " + (i + 1) + " nach hinten"} disabled={i === modules.length - 1} onClick={() => move(i, 1)}><ArrowDown/></button>
      <button title={"Modul " + (i + 1) + " entfernen"} disabled={modules.length === 1}
        onClick={() => update({ ...frame, modules: modules.filter((_, j) => j !== i) })}><X/></button>
    </div>)}
    <button className="list" disabled={modules.length >= 12}
      onClick={() => update({ ...frame, modules: [...modules, "Steckdose"] })}><Plus/>Modul hinzufügen</button>
  </div>;
}

export function Marker({ point, i, active, print }: {
  point: Electrical; i: number; active: boolean; print: boolean;
}) {
  const Icon = symbols[point.kind], color = ink(point.kind);
  const frame = point.frame;
  const step = frame ? Math.min(37, 240 / frame.modules.length) : 0;
  const span = frame ? step * frame.modules.length : 0;
  const width = frame?.vertical ? step : span, height = frame?.vertical ? span : step;
  return <g transform={`translate(${point.x} ${point.y})`} data-hit={"electrical " + i}>
    <title>{frame ? frame.modules.join(" · ") : point.kind} {point.note}</title>
    {frame && <>
      <rect x={-width/2-4} y={-height/2-4} width={width+8} height={height+8}
        fill={active ? "#e1f1fc" : "#fff"} stroke={color} strokeWidth={active ? 6 : 3} rx="9"/>
      {!print && frame.modules.map((kind, j) => {
        const Symbol = symbols[kind], d = step * (j - (frame.modules.length - 1) / 2);
        return <g key={j} transform={`translate(${frame.vertical ? 0 : d} ${frame.vertical ? d : 0}) scale(${step / 37})`}>
          <rect x="-17" y="-17" width="34" height="34" rx="5" fill="#f3f6f9" stroke="#cfdae2"/>
          <Symbol x="-13" y="-13" size={26} color={ink(kind)}/>
        </g>;
      })}
    </>}
    {(!frame || print) && <>
      <circle r="23" fill={active ? color : "white"} stroke={color} strokeWidth={active ? 6 : 3}/>
      {print ? <text textAnchor="middle" y="7" fontSize="21" fontWeight="bold" fill={color}>{i + 1}</text>
        : <Icon x="-15" y="-15" size={30} color={active ? "white" : color} />}
    </>}
  </g>;
}
