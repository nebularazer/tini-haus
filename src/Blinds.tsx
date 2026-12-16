import { Blinds } from "lucide-react";
import type { Opening, Plan } from "./model";

export function BlindControls({ opening, change }: {
  opening: Opening; change: (fields: Partial<Opening>) => void;
}) {
  return <div className="blindControls">
    <label className="field">Sonnenschutz
      <select aria-label="Sonnenschutz" value={opening.blind ?? "Rollladen"} onChange={e => change({ blind: e.target.value as Opening["blind"] })}>
        <option value="Rollladen">Rollladen · blickdicht</option>
        <option value="ZIP-Screen">ZIP-Screen · teiltransparent</option>
      </select>
    </label>
    <button className={"list " + (opening.blindClosed ? "tint" : "")}
      aria-pressed={!!opening.blindClosed} onClick={() => change({ blindClosed: !opening.blindClosed })}>
      <Blinds/>{opening.blindClosed ? "Sonnenschutz öffnen" : "Sonnenschutz schließen"}
    </button>
  </div>;
}

export function AllBlinds({ p, save }: { p: Plan; save: (p: Plan) => void }) {
  const windows = p.openings.filter(o => !o.door);
  const closed = windows.length > 0 && windows.every(o => o.blindClosed);
  return <button aria-pressed={closed} disabled={!windows.length}
    title={closed ? "Sonnenschutz an allen Fenstern öffnen" : "Sonnenschutz an allen Fenstern schließen"}
    className={closed ? "active" : ""}
    onClick={() => save({ ...p, openings: p.openings.map(o => o.door ? o : { ...o, blindClosed: !closed }) })}>
    <Blinds/>{closed ? "Alle öffnen" : "Alle schließen"}
  </button>;
}
