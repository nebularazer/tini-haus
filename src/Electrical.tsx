import { Cable, EthernetPort, LampWallUp, Lightbulb, Plug, Power, Tv, Usb, Wifi, Zap } from "lucide-react";
import type { Electrical, ElectricalKind } from "./model";

export const symbols: Record<ElectricalKind, typeof Plug> = {
  Steckdose: Plug, Doppelsteckdose: Cable, Netzwerkdose: EthernetPort,
  Lichtschalter: Power, Deckenleuchte: Lightbulb, Wandleuchte: LampWallUp,
  "TV-Dose": Tv, "USB-Steckdose": Usb, Starkstrom: Zap, "WLAN-Access-Point": Wifi,
};
export function ink(kind: ElectricalKind) {
  if (["Netzwerkdose", "TV-Dose", "WLAN-Access-Point"].includes(kind)) return "#6545a0";
  if (["Deckenleuchte", "Wandleuchte", "Lichtschalter"].includes(kind)) return "#a7520a";
  return "#115d9c";
}
export function Marker({ point, i, active, print }: {
  point: Electrical; i: number; active: boolean; print: boolean;
}) {
  const Icon = symbols[point.kind], color = ink(point.kind);
  return <g transform={`translate(${point.x} ${point.y})`} data-hit={"electrical " + i}>
    <title>{point.kind} {point.note}</title>
    <circle r="23" fill={active ? color : "white"} stroke={color} strokeWidth={active ? 6 : 3}/>
    {print ? <text textAnchor="middle" y="7" fontSize="21" fontWeight="bold" fill={color}>{i + 1}</text>
      : <Icon x="-15" y="-15" size={30} color={active ? "white" : color} />}
  </g>;
}
