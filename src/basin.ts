import { BufferGeometry, Float32BufferAttribute } from "three";

// Loft successive horizontal contours, from the outside wall over the rim
// and down to the bowl floor. The open centre remains empty at every depth.
export function basin(width: number, depth: number, drop: number, toilet = false) {
  const vertices: number[] = [];
  let previous: number[][] = [];
  function ring(w: number, d: number, y: number, exponent: number, offset = 0) {
    const power = (v: number) => Math.sign(v) * Math.pow(Math.abs(v) < 1e-8 ? 0 : Math.abs(v), exponent);
    const points = Array.from({length: 40}, (_, i) => {
      const a = i * Math.PI / 20;
      return [power(Math.cos(a))*width*w/2, y, power(Math.sin(a))*depth*d/2 + offset];
    });
    if (previous.length) points.forEach((v, i) => {
      const j = (i+1) % points.length;
      vertices.push(...previous[i], ...v, ...points[j], ...previous[i], ...points[j], ...previous[j]);
    });
    previous = points;
  }
  if (toilet) {
    ring(.54,.65,-drop-5,1);
    ring(.94,.94,-6,1);
    ring(1,1,-2,1);
    ring(.96,.96,0,1);
  } else {
    ring(1,1,-4,.04);
    ring(1,1,0,.04);
  }
  const curve = toilet ? 1 : .45, offset = toilet ? 0 : depth*.055;
  const w = toilet ? .69 : .84, d = toilet ? .68 : .71;
  ring(w,d,0,curve,offset);
  ring(w-.04,d-.04,-1,curve,offset);
  ring(w*.82,d*.8,-drop*.86,curve,offset);
  ring(w*.68,d*.65,-drop,curve,offset);
  previous.forEach((pt,i) => vertices.push(...pt,0,-drop,offset,...previous[(i+1)%previous.length]));
  const g = new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(vertices,3));
  g.computeVertexNormals();
  return g;
}
