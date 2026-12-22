import {cleanLinks,channels,connected,targets} from "./connections";
import {inner} from "./outline";
import {drawing} from "./reference";
import {slab,validSlab} from "./slab";
import {WifiMap,wifiFrame} from "./WifiPlanner";
import {accessPoints,bandName,coverage,legend,profile} from "./wifi";
import { validParcel } from "./parcel";
import { mountSize } from "./mounting";
import { bounds, deckFor } from "./deck";
import { z } from "zod";
import { exteriorCount, currentLabel, materials, radios, doorFinishes, hasBlind, electricalKinds, moduleKinds, catalog, fits, fmt, len, along, type Plan } from "./model";
import { rooms, roomSize, type Room } from "./rooms";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Drawing } from "./Drawing";
const number = (min = 0, max = 2000) => z.number().min(min).max(max);
const point = { x: number(0, 5000), y: number(0, 5000) };
const name = z.string().min(1).max(80);
const group = z.int().positive().optional();
const anchor = {x:number(-1000,6000),y:number(-1000,6000)};
const schema = z.object({
  outline:z.array(z.object(point)).min(3).max(64).optional(),
  marks: z.array(z.object({...anchor, free:z.boolean().optional(), end:z.object(anchor), text:z.string().max(120).optional(), offset:number(-300,300), print:z.boolean()})).max(300).optional(),
  reference:z.object({id:z.string().uuid(),x:number(-50000,50000),y:number(-50000,50000),width:number(1,50000),ratio:number(.01,100),rotation:number(-360,360),opacity:number(0,1),hidden:z.boolean().optional()}).optional(),
  band: z.union([z.literal(2.4),z.literal(5),z.literal(6)]).optional(),
  awning:z.boolean().optional(),
  solar: z.boolean().optional(),
  name,
  electrical: z.array(z.object({
    uid:group, links:z.array(z.object({channel:z.string().max(64),target:z.int().nonnegative()})).max(2000).optional(),
    group, amps: number(0.01, 999).optional(), phases: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    radio: z.enum(radios).optional(), power: number(1,30).optional(),
    ...point, on: z.boolean().optional(), kind: z.enum(electricalKinds), note: z.string().max(48),
    height: number(0, 500).optional(),
    frame: z.object({ modules: z.array(z.enum(moduleKinds)).min(1).max(12), vertical: z.boolean() }).optional(),
  }).refine(pt => (pt.kind === "Kombirahmen") === !!pt.frame)).max(500).optional(),
  outdoor: z.object({
    side: z.int().min(0).max(63), offset: number(0, 5000), gap: number(0, 500),
    width: number(60, 200), depth: number(30, 100), height: number(60, 200),
  }).optional(),
  deck: z.object({
    enabled: z.boolean(), furnished: z.boolean().optional(),
    side: z.int().min(0).max(63),
    width: number(80, 5000),
    depth: number(60, 800),
    offset: number(0, 5000),
  }).optional(),
  height: number(200, 500),
  north: number(0, 360),
  plot: number(10, 32),
  area: number(1, 360000).optional(),
  boundary: z.array(z.object({x:number(-300,300),y:number(-300,300)})).min(3).max(64).refine(validParcel).optional(),
  turn: number(0,359).optional(),
  latitude: number(-89, 89).optional(),
  longitude: number(-180, 180).optional(),
  offset: number(-300, 300),
  side: number(-300, 300),
  date: z.iso.date(),
  time: number(0, 23),
  walls: z
    .array(
      z.object({
        ...point,
        end: z.object(point),
        t: number(0, 60),
        material: z.enum(materials).optional(),
        locked:z.boolean().optional(),
        zone: z.boolean().optional(),
      }),
    )
    .min(3)
    .max(200),
  items: z
    .array(
      z.object({
        ...point,
        surface:z.enum(["Holz","Stoff","Lack","Metall"]).optional(),group, lift:number(0,500).optional(), finish:z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
        detached:z.boolean().optional(),
        sourceName:name.optional(),
        hood: z.boolean().optional(),
        kind: z.string().refine((k) => Object.hasOwn(catalog, k)),
        w: number(1, 1000),
        d: number(1, 1000),
        h: number(1, 500),
        r: number(-360, 360),
      }),
    )
    .max(500),
  openings: z
    .array(
      z.object({
        uid:group,
        wall: z.int().nonnegative(),
        at: number(0,7100),
        w: number(20,5000),
        s: number(),
        h: number(20, 500),
        door: z.boolean(),
        flip: z.boolean().optional(),
        hingeRight: z.boolean().optional(),
        blind: z.enum(["Rollladen", "ZIP-Screen"]).optional(),
        blindClosed: z.boolean().optional(),
        sash: z.enum(["Fest", "Einflügelig", "Zweiflügelig"]).optional(),
        frosted: z.boolean().optional(),
        finish: z.enum(doorFinishes).optional(),
        style: z.enum(["Terrassentür", "Doppeltür", "Schiebetür", "Durchgang"]).optional(),
      }),
    )
    .max(300),
  labels: z
    .array(z.object({ ...point, name, floorColor:z.string().regex(/^#[0-9a-f]{6}$/i).optional(),floor: z.int().min(0).max(6) }))
    .max(500),
});
export async function parse(file: File) {
  if (file.size > 18000000) throw Error();
  const zipped=/\.zip$/i.test(file.name);
  const raw=JSON.parse(zipped?await (await import("./archive")).readEntry(file,"projekt.json",2000000):await file.text());
  const plan=validate(raw);
  if(plan.reference){
    if(typeof raw.image!=="string"||!raw.image.startsWith("data:image/jpeg;base64,"))throw Error();
    plan.reference.id=crypto.randomUUID();
    await drawing(plan.reference.id,raw.image);
  }
  return plan;
}
export function validate({ version, plan }: { version: unknown; plan: unknown }) {
  const p = schema.parse(plan);
  if (
    version !== 1 ||
    (!p.boundary && p.area != null && (p.area < 100 || p.area > 5000)) ||
    !validSlab(p) ||
    p.walls.some((v) => !v.zone && v.t < 4) ||
    p.openings.some((o) => !p.walls[o.wall] || p.walls[o.wall].zone) ||
    !fits(p)
  )
    throw Error();
  const ids=[...p.electrical??[],...p.openings].flatMap(t=>t.uid?[t.uid]:[]);
  if(new Set(ids).size!==ids.length)throw Error();
  rooms(p);
  return cleanLinks(p);
}
export async function json(p: Plan) {
  const image=p.reference?await drawing(p.reference.id):undefined;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ version: 1, plan: p, image }, null, 2)], {
      type: "application/json",
    }),
  );
  a.download = p.name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function pdf(p: Plan, rs: Room[]) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF("l", "mm", "a3");
  const deck = deckFor(p);
  const frame = bounds(p,deck, p.outdoor);
  const {W,H}=slab(p);
  const ratio=[50,75,100,125,150,200,250,300].find(r=>frame.width+208<=2016*r/50&&frame.height+220<=1158*r/50)??350;
  const w = 2016 * ratio / 50, hgt = 1158 * ratio / 50;
  async function renderPlan(electric: boolean, wifi=false) {
    const f=wifiFrame(p,true);
    const svg = renderToStaticMarkup(
      h(
        "svg",
        {
          xmlns: "http://www.w3.org/2000/svg",
          width: 4032,
          height: 2316,
          viewBox: wifi ? `${f.x} ${f.y} ${f.w} ${f.h}` : `${frame.left + (frame.width - w) / 2} ${frame.top + (frame.height - hgt) / 2} ${w} ${hgt}`,
        },
        wifi ? h(WifiMap,{p,rs,garden:true}) : h(Drawing, { p, rs, print: true, electric, furn: !electric, names: !electric }),
      ),
    );
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 4032;
    c.height = 2316;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    doc.addImage(c.toDataURL("image/jpeg", 0.97), "JPEG", 8.4, 28, 403.2, 231.6);
  }
  const title = (s: string) => {
    doc
      .setTextColor("#244a35")
      .setFontSize(19)
      .text(p.name.slice(0, 36) + "   /   " + s, 19, 18);
    doc
      .setFontSize(11)
      .text(
        fmt(W/100)+" × "+fmt(H/100)+" m    •    Grundrissentwurf    /    " +
          new Date().toLocaleDateString("de-DE"),
        400,
        18,
        { align: "right" },
      );
    doc.setDrawColor("#b2bfb2").line(19, 24, 401, 24).line(19, 269, 401, 269);
    doc
      .setFontSize(10)
      .text(
        "Planungsentwurf. Maße und Öffnungen vor Ort prüfen. Keine Ausführungsplanung.",
        19,
        280,
      );
    doc.text("Tini Haus     /     " + doc.getNumberOfPages(), 400, 280, {
      align: "right",
    });
  };
  title("Grundriss");
  await renderPlan(false);
  doc.text(
    "A3 quer    /    1:" + ratio + " bei 100 % Druckgröße    /    Maßketten in m bis Wandachse bzw. Außenkante    /    Raumhöhe " +
      fmt(p.height / 100) +
      " m",
    19,
    264,
  );
  doc.text("1 m", 369, 264);
  doc
    .setDrawColor("#244a35")
    .line(380, 263, 380 + 1000 / ratio, 263)
    .line(380, 261, 380, 265)
    .line(380 + 1000 / ratio, 261, 380 + 1000 / ratio, 265);
  doc.addPage();
  title("Wandplan");
  const wallRatio=Math.max(50,Math.ceil(Math.max(W/360,H/180))*10);
  doc
    .setFontSize(11)
    .text(
      "1:"+wallRatio+" auf A3 bei 100 % Druckgröße. Die Punkte markieren den Wandanfang. Gestrichelte Linien sind Raumgrenzen ohne Wand.",
      19,
      37,
    );
  if (p.outdoor) {
    const u = p.outdoor;
    doc.text(`Wärmepumpe außen an W${u.side + 1}   /   B × T × H: ${u.width} × ${u.depth} × ${u.height} cm   /   Abstand zur Wand ${u.gap} cm   /   Ab ${p.outline?"Wandanfang":u.side % 2 ? "oben" : "links"} ${u.offset} cm`, 19, 246);
  }
  if (deck.enabled)
    doc.text(`Holzterrasse an W${deck.side + 1}   /   Breite ${fmt(deck.width / 100)} m   /   Tiefe ${fmt(deck.depth / 100)} m   /   Abstand ab Wandanfang ${fmt(deck.offset / 100)} m`, 19, 255);
  const rim=p.outline&&inner(p);
  const scale=10/wallRatio,left=210-W*scale/2,top=140-H*scale/2;
  for (const [i, v] of p.walls.entries()) {
    const line = (a: number, b: number, t: number, c: string) => {
      const m = along(v, a),
        n = along(v, b);
      doc
        .setDrawColor(c)
        .setLineWidth(t * scale)
        .line(
          left + m.x * scale,
          top + m.y * scale,
          left + n.x * scale,
          top + n.y * scale,
        );
    };
    if (v.zone) {
      doc.setLineDashPattern([1, 1], 0);
      line(0, len(v), 1, "#93a694");
      doc.setLineDashPattern([], 0);
      continue;
    }
    const cap = i >= exteriorCount(p) ? v.t / 2 : 0;
    if(p.outline&&rim&&i<p.outline.length){
      const j=(i+1)%p.outline.length,quad=[p.outline[i],p.outline[j],rim[j],rim[i]];
      const steps=quad.slice(1).map((q,k)=>[(q.x-quad[k].x)*scale,(q.y-quad[k].y)*scale]);
      doc.setFillColor("#68776d").lines(steps,left+quad[0].x*scale,top+quad[0].y*scale,[1,1],"F",true);
    }else line(-cap, len(v) + cap, v.t, "#68776d");
    for (const o of p.openings.filter((o) => o.wall === i)) {
      line(o.at - o.w / 2, o.at + o.w / 2, v.t + 0.1, "#ffffff");
      if (!o.door) line(o.at - o.w / 2, o.at + o.w / 2, 4, "#91bac6");
    }
  }
  for (const r of rs)
    doc
      .setFontSize(9)
      .setTextColor("#657164")
      .text(r.name, left + r.x * scale, top + r.y * scale, { align: "center" });
  for (const [i, v] of p.walls.entries()) {
    if (v.zone) continue;
    const m = along(v, len(v) * 0.5);
    doc
      .setFillColor("#254a35")
      .circle(left + v.x * scale, top + v.y * scale, 1.3, "F");
    const x = left + m.x * scale,
      y = top + m.y * scale;
    doc.roundedRect(x - 5, y - 3.1, 10, 6.2, 1, 1, "F");
    doc
      .setFontSize(9)
      .setTextColor("#ffffff")
      .text("W" + (i + 1), x, y + 1, { align: "center" });
  }
  doc.setLineWidth(0.25);
  const rows: string[][] = [];
  p.walls.forEach((v, i) => {
    if (v.zone) return;
    rows.push([
      "W" + (i + 1),
      i < exteriorCount(p) ? "Außenwand" : "Innenwand",
      v.x + " / " + v.y,
      v.end.x + " / " + v.end.y,
      fmt(len(v)),
      String(v.t),
      "–",
      "–",
    ]);
    p.openings
      .filter((o) => o.wall === i)
      .forEach((o) =>
        rows.push([
          "W" + (i + 1),
          (o.style ?? (o.door ? "Tür" : o.frosted ? "Milchglas" : "Fenster")) + (hasBlind(o,p) ? (o.blind === "ZIP-Screen" ? " / ZIP" : " / Rollladen") : ""),
          "–",
          "–",
          String(o.w),
          String(o.h),
          String(o.at),
          String(o.s),
        ]),
      );
  });
  for (let i = 0; i < rows.length; i += 29) {
    doc.addPage();
    title("Wände und Öffnungen");
    doc
      .setFontSize(11)
      .text(
        "Alle Maße in cm ab der oberen linken Plattenecke. X nach rechts, Y nach unten. Öffnungsmitte ab Wandanfang entlang der Wandachse.",
        19,
        35,
      );
    const heads = [
      "Wand",
      "Bauteil",
      "Start X / Y",
      "Ende X / Y",
      "Länge / Breite",
      "Stärke / Höhe",
      "Mitte",
      "Brüstung",
    ];
    [heads, ...rows.slice(i, i + 29)].forEach((row, j) => {
      const y = 46 + j * 7.3;
      if (j % 2 === 0)
        doc.setFillColor("#edf2ed").rect(19, y - 5, 382, 7.3, "F");
      row.forEach((s, k) =>
        doc.text(s, 22 + [0, 30, 87, 140, 196, 250, 310, 350][k], y),
      );
    });
  }
  function schedule(heading: string, description: string, positions: number[], data: string[][]) {
    for (let i = 1; i < data.length; i += 29) {
      doc.addPage();
      title(heading);
      doc.setFontSize(11).text(description, 19, 35);
      [data[0], ...data.slice(i, i + 29)].forEach((row, j) => {
        const y = 46 + j * 7.3;
        if (!(j % 2)) doc.setFillColor("#edf2ed").rect(19, y - 5, 382, 7.3, "F");
        row.forEach((value, k) => {
          const width = (positions[k + 1] ?? 401) - positions[k] - 4;
          doc.setFontSize(10);
          const size = doc.getTextWidth(value);
          if (size > width) doc.setFontSize(10 * width / size);
          doc.text(value, positions[k], y);
        });
      });
    }
  }
  schedule("Raummaße", "Breite und Tiefe sind maximale Innenmaße. Die Kanten folgen der äußeren Raumkontur einschließlich Raumgrenzen.",
    [22, 94, 127, 159, 189], [
      ["Raum", "Fläche", "Breite", "Tiefe", "Kanten in m"],
      ...rs.flatMap(r => {
        const { width, depth, edges } = roomSize(r);
        const lines: string[][] = [];
        for (let j = 0; j < edges.length; j += 12)
          lines.push([r.name, fmt(r.area) + " m²", fmt(width / 100) + " m", fmt(depth / 100) + " m",
            edges.slice(j, j + 12).map(e => fmt(e.length / 100)).join(" / ")]);
        return lines;
      }),
    ]);
  if (p.electrical?.length) {
    doc.addPage();
    title("Elektroplan");
    await renderPlan(true);
    doc.text("1:" + ratio + " auf A3. Nummern siehe Anschlussliste. Positionen und Höhen mit der Elektrofachplanung abstimmen.", 19, 264);
    const destinations=targets(p);
    schedule("Anschlussliste", "Positionen in cm ab der oberen linken Plattenecke. X nach rechts, Y nach unten. Höhen bis zur Mitte ab Fertigfußboden. Auto = Vorschauwert.",
      [22, 43, 107, 141, 174, 215], [
        ["Nr.", "Typ", "X", "Y", "Höhe", "Strom je Phase / Notiz"],
        ...p.electrical.flatMap((pt, i) => {
          const id = String(i + 1);
          const { center } = mountSize(pt, p.height);
          const lines = [[id, pt.kind, fmt(pt.x), fmt(pt.y),
            pt.height == null ? "Auto (" + fmt(center) + ")" : fmt(center), [currentLabel(pt), pt.note].filter(Boolean).join(" · ")]];
          if (pt.frame) {
            const { vertical, modules } = pt.frame;
            for (let j = 0; j < modules.length; j += 5)
              lines.push([id, vertical ? "Oben nach unten" : "Links nach rechts", "", "", "",
                modules.slice(j, j + 5).map((kind, k) => (j + k + 1) + ". " + kind).join("   /   ")]);
          }
          if(pt.links)for(const c of channels(pt)){
            for(const t of connected(pt,c.id,destinations))
              lines.push([id,"Schaltet","","","",c.label+" > "+t.name]);
          }
          return lines;
        }),
      ]);
  }
  const aps=accessPoints(p);
  if(aps.length){
    doc.addPage();
    title("WLAN · "+bandName(p.band??5));
    await renderPlan(false,true);
    doc.setFontSize(11).text(coverage(p)+" % im Haus ab -67 dBm · Schätzung in 1,20 m Höhe",19,264);
    legend.forEach(([db,color,name],i)=>{
      const x=165+i*47;
      doc.setFillColor(color).rect(x,260,4,4,"F");
      doc.setFontSize(9).text(name+" "+(isFinite(db)?"ab "+db:"< -85"),x+6,264);
    });
    schedule("WLAN-Geräte","Position ab Plattenecke in cm. Sendeleistung und Wandverluste sind Schätzwerte.",
      [22,43,123,155,190,228],[
        ["AP","Profil","X","Y","Höhe","Leistung"],
        ...aps.map((pt,i)=>[String(i+1),profile(pt),fmt(pt.x),fmt(pt.y),String(mountSize(pt,p.height).center),(pt.power??17)+" dBm"])
      ]);
  }
  doc.save(p.name + ".pdf");
}
