import { Blinds, ArrowUp, ArrowDown } from "lucide-react";
import { hasBlind, type Opening, type Plan } from "./model";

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
    <div className="orientation" role="group" aria-label="Stellung des Sonnenschutzes">
      {[false,true].map(closed=>
        <button key={String(closed)} aria-pressed={!!opening.blindClosed===closed}
          className={!!opening.blindClosed===closed?"active":""}
          onClick={()=>{if(!!opening.blindClosed!==closed)change({blindClosed:closed})}}>
          {closed?<><ArrowDown/>Geschlossen</>:<><ArrowUp/>Offen</>}
        </button>)}
    </div>
  </div>;
}

export function AllBlinds({ p, save }: { p: Plan; save: (p: Plan) => void }) {
  const windows = p.openings.filter(o=>hasBlind(o,p));
  const closed = windows.length > 0 && windows.every(o => o.blindClosed);
  return <button aria-label={closed?"Alle öffnen":"Alle schließen"} aria-pressed={closed} disabled={!windows.length}
    title={closed ? "Sonnenschutz an Fenstern und Terrassentüren öffnen" : "Sonnenschutz an Fenstern und Terrassentüren schließen"}
    className={closed ? "active" : ""}
    onClick={() => save({ ...p, openings: p.openings.map(o => !hasBlind(o,p) ? o : { ...o, blindClosed: !closed }) })}>
    <Blinds/><span>{closed ? "Alle öffnen" : "Alle schließen"}</span>
  </button>;
}

export function BlindSettings({ p, save }: { p: Plan; save: (p: Plan) => void }) {
  const types = new Set(p.openings.filter(o=>hasBlind(o,p)).map(o => o.blind ?? "Rollladen"));
  const type = types.size === 1 ? [...types][0] : "";
  return <>
    <p>Für Fenster und Terrassentüren. Einzelne Elemente im Grundriss oder in 3D auswählen.</p>
    <AllBlinds p={p} save={save}/>
    <label className="field">Typ für alle
      <select aria-label="Sonnenschutz für alle" value={type} disabled={!types.size}
        onChange={e => save({ ...p, openings: p.openings.map(o => !hasBlind(o,p) ? o :
          { ...o, blind: e.target.value as Opening["blind"] }) })}>
        <option disabled value="">{types.size ? "Gemischt" : "Keine"}</option>
        <option>Rollladen</option><option>ZIP-Screen</option>
      </select>
    </label>
    <p>Die Vorschau schätzt den Tageslichteinfall. Rollläden verdunkeln, ZIP-Screens lassen gedämpftes Licht durch.</p>
  </>;
}
