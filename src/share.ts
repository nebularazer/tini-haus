import {publicPlan} from "./buildings";
import { gardenDevicesV1, gardenSocketsV1, gardenSocketsV2, type Plan } from "./model";

export const maxLength = 65536;
const prefix = "#plan=1.";

// The column order is part of link format 1. Omitted optional fields become null.
const columns = {
  walls: ["x", "y", "end", "t", "zone", "material","locked","open"],
  items: ["kind", "x", "y", "w", "d", "h", "r", "hood", "lift", "finish", "group", "surface","sourceName","detached","clearance"],
  openings: ["wall", "at", "w", "h", "s", "door", "flip", "style", "hingeRight", "sash", "blind", "blindClosed", "finish", "frosted","uid"],
  labels: ["name", "x", "y", "floor","floorColor"],
} as const;

// Append only. Existing links store the names directly.
const itemNames = ["Sofa","Sessel","Couchtisch","Teppich","Esstisch","Stuhl","Doppelbett",
  "Bett","Nachttisch","Schrank","Sideboard","Schreibtisch","Küchenzeile","Herd","Spüle",
  "Kühlschrank","Waschbecken","WC","Badewanne","Dusche","Waschmaschine","Trockner",
  "Wärmepumpe","Speicher","Wäscheständer","Pflanze","Flachbildfernseher","Geschirrspüler",
  "Backofen","Gefrierschrank"];

// Validation can reorder keys. Preserve array order, especially the order of frame modules.
export function stableJSON(value:unknown){
  return JSON.stringify(value,(_,v)=>v && typeof v==="object"&&!Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
}

export async function shareLink(p: Plan) {
  const data=publicPlan(p);
  const compact: Record<string, unknown> = { ...data };
  for (const [key, fields] of Object.entries(columns)) {
    const rows: Record<string, unknown>[] = data[key as keyof typeof columns];
    compact[key] = rows.map(row => fields.slice(0,key==="walls"&&row.locked==null&&row.open==null?6:key==="openings"&&!row.uid?14:key==="labels"&&!row.floorColor?4:key==="items" && row.clearance==null&&row.detached==null && !row.sourceName && !row.surface && !row.group && !row.finish && row.lift==null ? 8 : fields.length).map(field => {
      if (key === "items" && field === "kind") {
        const id = itemNames.indexOf(String(row.kind));
        if (id >= 0) return id;
      }
      return row[field];
    }));
  }
  if (p.electrical?.length===gardenDevicesV1.length && stableJSON(p.electrical)===stableJSON(gardenDevicesV1)) {
    compact.devicesV1=true;
    delete compact.electrical;
  } else if (p.electrical) {
    const rows = p.electrical.map(pt =>
      pt.kind === "Deckenleuchte" && !pt.uid && !pt.group && !pt.note && pt.on === false && pt.height === undefined ?
        [pt.x,pt.y] : pt);
    const start = rows.length - gardenSocketsV2.length;
    if (start >= 0 && stableJSON(rows.slice(start)) === stableJSON(gardenSocketsV2)) {
      rows.length = start;
      compact.socketsV2 = true;
    }
    compact.electrical = rows;
  }
  const stream = new Blob([JSON.stringify(compact)]).stream()
    .pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const encoded = btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return location.origin + location.pathname + prefix + encoded;
}

export async function readLink(hash: string) {
  if (!hash.startsWith(prefix) || hash.length > maxLength) throw Error();
  const encoded = hash.slice(prefix.length);
  if (!/^[\w-]+$/.test(encoded)) throw Error();
  const binary = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  const reader = new Blob([bytes]).stream()
    .pipeThrough(new DecompressionStream("deflate")).getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, json = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1000000) {
      await reader.cancel();
      throw Error();
    }
    json += decoder.decode(value, { stream: true });
  }
  const plan = JSON.parse(json + decoder.decode());
  if(Array.isArray(plan.annexes))for(const b of plan.annexes){
    if(b?.building){delete b.building.reference;delete b.building.latitude;delete b.building.longitude}
  }
  delete plan.reference;
  delete plan.latitude;
  delete plan.longitude;
  if (Array.isArray(plan.electrical)) {
    if (plan.electrical.length>500) throw Error();
    plan.electrical = plan.electrical.map((pt: unknown) => Array.isArray(pt) ?
      {kind:"Deckenleuchte", x:pt[0], y:pt[1], note:"", on:false} : pt);
  }
  if (plan.devicesV1 === true) plan.electrical=structuredClone(gardenDevicesV1);
  else if (plan.socketsV2 === true) plan.electrical.push(...structuredClone(gardenSocketsV2));
  else if (plan.socketsV1 === true) plan.electrical.push(...structuredClone(gardenSocketsV1));
  for (const [key, fields] of Object.entries(columns)) {
    if (!Array.isArray(plan[key]) || plan[key].length > 500) throw Error();
    plan[key] = plan[key].map((row: unknown) => {
      // Earlier links predate blinds and the extractor hood.
      if (!Array.isArray(row) || (row.length !== fields.length &&
          !(key === "walls" && [5,6,7].includes(row.length)) && !(key === "openings" && [10, 12, 13, 14].includes(row.length)) && !(key === "labels" && row.length===4) && !(key === "items" && [7,8,12,13,14].includes(row.length)))) throw Error();
      if (key === "items" && typeof row[0] === "number") row[0] = itemNames[row[0]];
      return Object.fromEntries(fields.map((field, i) => [field, row[i] ?? undefined]));
    });
  }
  return (await import("./files")).validate({ version: 1, plan });
}
