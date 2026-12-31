import {
  Cable, EthernetPort, LampWallUp, Lightbulb, Plug, Power, Tv, Usb, Wifi, Zap, Columns3,
  ToggleLeft, ArrowUpDown, ChevronsUpDown, Sun, CircleDot, Plus, X, ArrowUp, ArrowDown,
  MoveHorizontal, MoveVertical,
} from "lucide-react";
import { mountSize } from "./mounting";
import { moduleKinds, type Electrical, type ElectricalKind, type Frame, type ModuleKind } from "./model";

export const symbols: Record<ElectricalKind, typeof Plug> = {
  Außensteckdose: Plug, Steckdose: Plug, Doppelsteckdose: Cable, Netzwerkdose: EthernetPort,
  Lichtschalter: Power, Deckenleuchte: Lightbulb, Wandleuchte: LampWallUp,
  "TV-Dose": Tv, "USB-Steckdose": Usb, Wallbox: Zap, Starkstrom: Zap, "WLAN-Access-Point": Wifi,
  Kombirahmen: Columns3, Doppelschalter: ToggleLeft, Jalousieschalter: ArrowUpDown,
  Markisenschalter: ChevronsUpDown, Dimmer: Sun, Taster: CircleDot,
};
export function ink(kind: ElectricalKind) {
  if (kind === "Außensteckdose") return "#287154";
  if (["Netzwerkdose", "TV-Dose", "WLAN-Access-Point"].includes(kind)) return "#6545a0";
  if (kind.endsWith("schalter") || ["Deckenleuchte", "Wandleuchte", "Dimmer", "Taster"].includes(kind)) return "#a7520a";
  return "#115d9c";
}

export function FrameEditor({ frame, update }: { frame: Frame; update: (next: Frame, order?: number[]) => void }) {
  const { modules, vertical } = frame;
  function move(i: number, step?: number) {
    const order = modules.map((_, j) => j);
    order.splice(i, 1);
    if (step !== undefined) order.splice(i + step, 0, i);
    update({ ...frame, modules: order.map(j => modules[j]) }, order);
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
        onClick={() => move(i)}><X/></button>
    </div>)}
    <button className="list" disabled={modules.length >= 12}
      onClick={() => update({ ...frame, modules: [...modules, "Steckdose"] })}><Plus/>Modul hinzufügen</button>
  </div>;
}

export function MountHeight({ point, ceiling, set }: {
  point: Electrical; ceiling: number; set: (height?: number) => void;
}) {
  const { center, min, max } = mountSize(point, ceiling);
  return <div className="mountHeight">
    <label className="field">Höhe (cm)
      <input type="number" key={point.height + "/" + center} min={min} max={max} step="any"
        defaultValue={center} onInput={e => { e.currentTarget.dataset.edited = "1"; }} onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()}
        onBlur={e => {
          const value = e.currentTarget.valueAsNumber;
          e.currentTarget.value = String(center);
          if (!Number.isFinite(value)) set(undefined);
          else if (value !== center || e.currentTarget.dataset.edited) set(Math.min(max, Math.max(min, value)));
        }}/>
    </label>
    <small>Mitte ab Fußboden{point.height == null ? " · Vorschauwert" : ""}</small>
    <div>{(point.kind === "Deckenleuchte" ? [ceiling-60, ceiling-30, ceiling] : [30, 75, 105, 120]).filter(h => h >= min && h <= max).map(h =>
      <button key={h} className={h === center ? "tint" : ""} onClick={() => set(h)}>{h}</button>)}
      <button title="Vorschauwert verwenden" onClick={() => set(undefined)}>Auto</button>
    </div>
  </div>;
}

export function Marker({ point, i, active, print, zoom }: {
  point: Electrical; i: number; active: boolean; print: boolean; zoom: number;
}) {
  const Icon = symbols[point.kind], color = ink(point.kind);
  const frame = point.frame;
  const expanded = !print && zoom >= 2.2 && frame;
  const count = frame?.modules.length ?? 1;
  const step = Math.max(9, 15 / Math.max(1, zoom / 2.2));
  const span = expanded ? step * count : 0;
  const width = frame?.vertical ? step : span, height = frame?.vertical ? span : step;
  const radius = print ? 13 : Math.max(6, Math.min(12, 21 / zoom));
  return <g transform={`translate(${point.x} ${point.y})`} data-hit={"electrical " + i}>
    <title>{frame ? frame.modules.join(" · ") : point.kind} {point.note}</title>
    {!print && <circle r={Math.max(radius, 21 / zoom)} fill="transparent"/>}
    {expanded ? <>
      <rect x={-width/2-1} y={-height/2-1} width={width+2} height={height+2}
        fill={active ? "#e1f1fc" : "#fff"} stroke={color} strokeWidth={active ? 2 : 1} rx="2"/>
      {frame.modules.map((kind, j) => {
        const Symbol = symbols[kind], d = step * (j - (count - 1) / 2);
        return <g key={j} transform={`translate(${frame.vertical ? 0 : d} ${frame.vertical ? d : 0}) scale(${step / 32})`}>
          <Symbol x="-13" y="-13" size={26} color={ink(kind)}/>
        </g>;
      })}
    </> : <g transform={`scale(${radius / 12})`}>
      <circle r="12" fill={active ? color : "white"} stroke={color} strokeWidth={active ? 2.5 : 1.8}/>
      {print || frame ? <text textAnchor="middle" y="5" fontSize={print && i >= 99 ? 10 : 14}
        fontWeight="bold" fill={active ? "white" : color}>{print ? i + 1 : count}</text>
        : <Icon x="-9" y="-9" size={18} color={active ? "white" : color} />}
    </g>}
  </g>;
}
