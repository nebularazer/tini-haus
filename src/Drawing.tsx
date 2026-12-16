import { W, H, angle, len, colors, fmt, type Plan, type Point } from "./model";
import type { Room } from "./rooms";
import { Furniture } from "./Furniture";
export type Sel = { type: "items" | "openings" | "walls" | "rooms"; i: number };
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
        fill="#404941"
      >
        {text ?? fmt(l / 100) + " m"}
      </text>
    </g>
  );
}
export function Drawing({
  p,
  rs,
  sel,
  dims = true,
  furn = true,
  names = true,
  print = false,
}: {
  p: Plan;
  rs: Room[];
  sel?: Sel;
  dims?: boolean;
  furn?: boolean;
  names?: boolean;
  print?: boolean;
}) {
  const active = (type: string, i: number) => sel?.type === type && sel.i === i;
  const stack = p.items.map((f, i) => ({ f, i })).sort((a, b) => a.f.h - b.f.h);
  const selected = sel?.type === "walls" ? p.walls[sel.i] : null;
  return (
    <g fontFamily="'DM Sans Variable',Arial,sans-serif">
      <defs>
        {[...colors, "#dfbe95"].map((c, i) => (
          <pattern
            id={i === 7 ? "wood" : "floor" + i}
            key={i}
            width={i < 3 ? 360 : i === 7 ? 90 : 60}
            height={i < 3 ? 72 : 60}
            patternUnits="userSpaceOnUse"
          >
            <rect width="100%" height="100%" fill={c} />
            {i < 3 || i === 7 ? (
              Array.from({ length: i === 7 ? 6 : 4 }, (_, j) => (
                <g
                  key={j}
                  transform={"translate(0 " + j * (i === 7 ? 10 : 18) + ")"}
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
      </defs>
      <rect
        width={W}
        height={H}
        fill="#ede7dd"
        style={print ? {} : { filter: "drop-shadow(3px 9px 10px #35251323)" }}
      />
      {rs.map((r, i) => (
        <path
          key={i}
          data-hit={"rooms " + i}
          d={r.poly.map((ring) => "M" + ring.join("L") + "Z").join("")}
          fill={"url(#floor" + r.floor + ")"}
          stroke={active("rooms", i) ? green : "none"}
          strokeWidth={10}
        />
      ))}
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
                fill="transparent"
                stroke={active("items", i) ? green : "none"}
                strokeWidth="5"
              />
            </g>
          ))}
        </g>
      )}
      {p.walls.map((v, i) => (
        <g
          key={i}
          data-hit={"walls " + i}
          transform={`translate(${v.x} ${v.y}) rotate(${(angle(v) * 180) / Math.PI})`}
        >
          <path
            d={"M0 0H" + len(v)}
            stroke={active("walls", i) ? green : v.zone ? "#807057" : "#393d39"}
            strokeWidth={v.zone ? 2 : v.t}
            strokeDasharray={v.zone ? "7 6" : undefined}
          />
          <path
            d={"M0 0H" + len(v)}
            stroke="transparent"
            strokeWidth={Math.max(28, v.t)}
          />
        </g>
      ))}
      {p.openings.map(({ wall, at, w, door, flip, style, hingeRight }, i) => {
        const v = p.walls[wall],
          t = v.t,
          leaf = style === "Doppeltür" ? w / 2 : w;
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
            {style === "Durchgang" ? null : style === "Schiebetür" ? (
              <path d={`M0 ${t / 2 + 4}h${w * 2}m-8 -5l8 5-8 5`} fill="none" />
            ) : door ? (
              (style === "Doppeltür" ? [false, true] : [hingeRight]).map((right, j) => (
                <g key={j} transform={right ? `translate(${w} 0) scale(-1 1)` : undefined}>
                  <path
                    d={`M0 ${t / 2 + leaf}a${leaf} ${leaf} 0 0 0 ${leaf} ${-leaf}`}
                    fill="none"
                  />
                  <rect y={t / 2} width={5} height={leaf} fill="white" />
                </g>
              ))
            ) : (
              <>
                <rect y="-6" width={w} height="12" fill="#dfefef" />
                <path
                  d={"M0 0H" + w + (w > 125 ? " M" + w / 2 + " -7v14" : "")}
                />
              </>
            )}
          </g>
        );
      })}
      {names &&
        rs.map((r, i) => {
          const s = r.name === "Garderobe" ? 0.57 : r.area < 3 ? 0.84 : 1;
          return (
            <g
              key={i}
              transform={`translate(${r.x} ${r.y}) scale(${s})`}
              textAnchor="middle"
              data-hit={"rooms " + i}
            >
              <rect
                x={-Math.max(66, r.name.length * 7 + 10)}
                y="-34"
                width={Math.max(132, r.name.length * 14 + 20)}
                height="68"
                rx="9"
                fill={active("rooms", i) ? green : "#fffcf5"}
                fillOpacity={active("rooms", i) ? 1 : 0.88}
              />
              <text
                fontSize={24}
                fontWeight={650}
                y="-5"
                fill={active("rooms", i) ? "white" : "#2e3730"}
              >
                {r.name}
              </text>
              <text
                y="22"
                fontSize="21"
                fill={active("rooms", i) ? "white" : "#54594f"}
              >
                {fmt(r.area)} m²
              </text>
            </g>
          );
        })}
      {dims && (
        <>
          <Dim a={{ x: 0, y: -73 }} b={{ x: W, y: -73 }} />
          <Dim a={{ x: -67, y: H }} b={{ x: -67, y: 0 }} />
          <path
            d={`M0 -10V-80M${W} -10V-80 M-10 0H-74M-10 ${H}H-74`}
            stroke="#848780"
            strokeWidth="1.2"
          />
          {[false, true].map((vertical) => {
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
              vertical ? { x: W + 70, y: H - n } : { x: n, y: H + 70 };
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
      {selected && sel!.i >= 4 && (
        <g>
          {[selected, selected.end].map((q, i) => (
            <circle
              key={i}
              data-end={i}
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
