import type { Plan } from "./model";

export const maxLength = 65536;
const prefix = "#plan=1.";

// The column order is part of link format 1. Omitted optional fields become null.
const columns = {
  walls: ["x", "y", "end", "t", "zone"],
  items: ["kind", "x", "y", "w", "d", "h", "r", "hood"],
  openings: ["wall", "at", "w", "h", "s", "door", "flip", "style", "hingeRight", "sash", "blind", "blindClosed"],
  labels: ["name", "x", "y", "floor"],
} as const;

export async function shareLink(p: Plan) {
  const { latitude, longitude, ...data } = p;
  const compact: Record<string, unknown> = { ...data };
  for (const [key, fields] of Object.entries(columns)) {
    const rows: Record<string, unknown>[] = data[key as keyof typeof columns];
    compact[key] = rows.map(row => fields.map(field => row[field]));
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
  delete plan.latitude;
  delete plan.longitude;
  for (const [key, fields] of Object.entries(columns)) {
    if (!Array.isArray(plan[key]) || plan[key].length > 500) throw Error();
    plan[key] = plan[key].map((row: unknown) => {
      // Earlier links predate blinds and the extractor hood.
      if (!Array.isArray(row) || (row.length !== fields.length &&
          !(key === "openings" && row.length === 10) && !(key === "items" && row.length === 7))) throw Error();
      return Object.fromEntries(fields.map((field, i) => [field, row[i] ?? undefined]));
    });
  }
  return (await import("./files")).validate({ version: 1, plan });
}
