import {vehicles} from "./model";
import type { Item } from "./model";
export function Furniture({ f }: { f: Item }) {
  const { kind: k, w, d } = f;
  const box = (x = 0, y = 0, a = w, b = d, color = "#fffdf6", r = 3) => (
    <rect x={x} y={y} width={a} height={b} rx={r} fill={color} />
  );
  const circle = (x: number, y: number, r: number, color = "#faf9f2") => (
    <circle cx={x} cy={y} r={r} fill={color} />
  );
  const wood = "url(#wood)",
    linen = "#ebe9df";
  function draw() {
    if(vehicles[k]){
      const paint=f.finish??"#829ba6",rear=["Kombi","SUV","Van"].includes(k)?.84:.72;
      return <g stroke="#394952" strokeWidth="1.8">
        {box(0,0,w,d,paint,w*.2)}
        <path d={`M10 ${d*.24} Q${w/2} ${d*.17} ${w-10} ${d*.24} V${d*rear} Q${w/2} ${d*(rear+.09)} 10 ${d*rear}Z`} fill="#3c505b"/>
        {box(w*.12,d*.34,w*.76,d*(rear-.42),paint,12)}
        {[false,true].map(side=><g key={String(side)} transform={side?`translate(${w} 0) scale(-1 1)`:undefined}>
          {box(-12,d*.32,18,9,paint,4)}
          {box(12,6,w*.2,10,"#fdf6cf",5)}
          {box(12,d-16,w*.21,11,"#ad5d4c",4)}
          <path d={`M10 ${d*.5}H${w*.12}M10 ${d*.24}l${w*.12-10} ${d*.1}`} stroke={paint} strokeWidth="5"/>
        </g>)}
      </g>;
    }
    switch (k) {
      case "Platzhalter":
        return <>{box(0,0,w,d,"#dbe3dc")}<path d={`M0 0L${w} ${d} M0 ${d}L${w} 0`} opacity=".35"/></>;
      case "Pflanze":
        return (
          <g strokeWidth=".55" stroke="#5d7852">
            {circle(w / 2, d / 2, w * 0.28, "#a38565")}
            {Array.from({ length: 15 }, (_, i) => (
              <g
                key={i}
                transform={
                  "translate(" +
                  w / 2 +
                  " " +
                  d / 2 +
                  ") rotate(" +
                  i * 137 +
                  ") scale(" +
                  (w * (1 - i * 0.035)) / 100 +
                  ")"
                }
              >
                <path
                  d="M0 0Q-25 -22 0 -54Q23 -23 0 0"
                  fill={["#67835c", "#849869", "#506e49", "#95a97c"][i % 4]}
                />
                <path d="M0 0L0 -47" stroke="#d7dfbd" />
              </g>
            ))}
          </g>
        );
      case "Teppich":
        return (
          <>
            {box(0, 0, w, d, "url(#rug)", 6)}
            <rect
              x={6}
              y={6}
              width={w - 12}
              height={d - 12}
              fill="none"
              stroke="#fff9ed"
              strokeWidth="4"
            />
          </>
        );
      case "Liege":
        return <>{box(0,0,w,d,wood,5)}{box(3,3,w-6,d-6,"#fffdf5",6)}{box(6,7,w-12,44,linen,5)}</>;
      case "Sofa":
      case "Sessel":
        return (
          <>
            {box(0, 0, w, d, "#9caa98", 10)}
            {Array.from({ length: k === "Sofa" ? 3 : 1 }, (_, i) => {
              const a = (w - 30) / (k === "Sofa" ? 3 : 1);
              return (
                <g key={i}>
                  {box(15 + a * i, 19, a, d - 21, "#c1cbb9", 6)}
                  {box(15 + a * i, 3, a, 21, "#d1d9ca", 6)}
                </g>
              );
            })}
            {box(1, 1, 14, d - 2, "#acbba8", 6)}
            {box(w - 15, 1, 14, d - 2, "#acbba8", 6)}
            <g transform="translate(30 12) rotate(23)">
              {box(0, 0, 29, 30, "#f8f2e5", 5)}
            </g>
            {k === "Sofa" && (
              <g transform={"translate(" + (w - 61) + " 26) rotate(-18)"}>
                {box(0, 0, 34, 32, "#d5af84", 6)}
              </g>
            )}
          </>
        );
      case "Bett":
      case "Doppelbett":
        return (
          <>
            {box(0, 0, w, d, wood, 5)}
            {box(3, 8, w - 6, d - 10, "#faf9f4", 5)}
            {box(10, 14, k === "Bett" ? w - 20 : w / 2 - 14, 38, "white", 8)}
            {k !== "Bett" && box(w / 2 + 4, 14, w / 2 - 14, 38, "white", 8)}
            {box(2, 61, w - 4, d - 64, linen, 6)}
            {box(1, 55, w - 2, 20, "#fffdf9", 5)}
            {box(1, d - 59, w - 2, 41, "#b1beaf", 3)}
            <path
              d={"M3 " + (d - 25) + "h" + (w - 6)}
              stroke="white"
              strokeDasharray="3 2"
            />
          </>
        );
      case "Stuhl":
        return (
          <>
            {box(0, 0, w, d, wood, 10)}
            {box(3, 6, w - 6, d - 8, linen, 8)}
            {box(0, 0, w, 7, wood, 4)}
          </>
        );
      case "Couchtisch":
        return (
          <>
            {circle(w / 2, d / 2, w / 2, wood)}
            {box(w * 0.24, d * 0.26, w * 0.27, d * 0.32)}
            {circle(w * 0.65, d * 0.6, w * 0.11, "#89997a")}
          </>
        );
      case "Esstisch":
        return (
          <>
            {box(0, 0, w, d, wood, 10)}
            {circle(w / 2, d / 2, 14, "#f9f4e3")}
            {circle(w / 2, d / 2, 10, "#859672")}
          </>
        );
      case "Nachttisch":
        return (
          <>
            {box(0, 0, w, d, wood)}
            {circle(w / 2, d / 2, 12)}
          </>
        );
      case "WC":
        return (
          <>
            {box(1, 0, w - 2, d, "white", w / 2)}
            {box(0, 0, w, 14)}
            {box(6, 19, w - 12, d - 26, linen, 15)}
          </>
        );
      case "Waschbecken":
        return <>
          {box()}
          {(w >= 110 ? [.25,.75] : [.5]).map(center => {
            const span = w >= 110 ? w/2 : w;
            return <g key={center} transform={`translate(${w*center} 0)`}>
              {box(-span*.41, d*.21, span*.82, d*.7, "#e1ecea", 7)}
              {circle(0, d*.53, 2, "#81918e")}
              {box(-2, 2, 4, d*.36, "#adbcba")}
            </g>
          })}
        </>;
      case "Badewanne":
      case "Spüle":
        return (
          <>
            {box()}
            {box(6, 6, w - 12, d - 12, "#e7ece9", d / 3)}
            {circle(w * 0.5, 14, 3, "#9caaa8")}
            {box(w / 2 - 3, 0, 6, 11)}
          </>
        );
      case "Dusche":
        return (
          <>
            {box()}
            {box(4, 4, w - 8, d - 8, "#e5e9e7")}
            {box(w*.21, 9, w*.58, 4, "#768985")}
            {box(w*.5-1, 0, 2, d*.4, "#697976")}
            {box(w*.5-11, d*.39-9, 22, 18, "#b8cac9")}
            <path d={`M2 0V${d} M${w-2} 0V${d}`} stroke="#516a70" strokeWidth="3" />
          </>
        );
      case "Herd":
        return (
          <>
            {box(3, 3, w - 6, d - 6, "#535756")}
            {f.hood !== false && <rect data-hood="" x="1" y="1" width={w-2} height={d * .8}
              stroke="#586b76" strokeWidth="2" fill="none" strokeDasharray="5 3"/>}
            {[0.32, 0.68].map((x) => (
              <g key={x} stroke="#dad8ce">
                {circle(x * w, d * 0.32, 9, "none")}
                {circle(x * w, d * 0.68, 8, "none")}
              </g>
            ))}
          </>
        );
      case "Schreibtisch":
        return (
          <>
            {box(0, 0, w, d, wood)}
            {box(w * 0.25, 7, w * 0.5, 6, "#464d49")}
            {box(w * 0.32, 24, w * 0.36, 15)}
          </>
        );
      case "Speicher":
        return <ellipse cx={w / 2} cy={d / 2} rx={w / 2} ry={d / 2} fill="#dce8e7" />;
      case "Wäscheständer":
        return <>{box(0, 0, w, d, "none")}{Array.from({ length: 8 }, (_, j) =>
          <path key={j} d={`M0 ${d * (j + 1) / 9}h${w}`} />)}</>;
      case "Flachbildfernseher":
        return <>{box(w*.32, d*.18, w*.36, d*.7, "#697377", 2)}
          {box(0, d*.32, w, d*.22, "#1c3038", 1)}</>;
      case "Geschirrspüler":
      case "Backofen":
      case "Kühlschrank":
      case "Gefrierschrank":
      case "Wärmepumpe":
      case "Trockner":
      case "Waschmaschine":
        return <>{box(0, 0, w, d, "#e5eeec")}
          <text x={w/2} y={d*.59} textAnchor="middle" fill="#43565c" stroke="none" fontSize={Math.min(w,d)*.29}>
            {({Waschmaschine:"WM",Trockner:"TR",Wärmepumpe:"WP",Kühlschrank:"KS",Gefrierschrank:"GS",Backofen:"BO",Geschirrspüler:"SP"})[k]}</text><path d={`M4 ${d - 6}h${w - 8}`} /></>;
      default:
        return (
          <>
            {box(0, 0, w, d, k === "Küchenzeile" ? "#f6f3eb" : wood, 1)}
            {Array.from({ length: Math.round(w / 60) }, (_, i) => (
              <g key={i}>
                {box(
                  (i * w) / Math.round(w / 60),
                  0,
                  w / Math.round(w / 60),
                  d,
                  "none",
                  1,
                )}
              </g>
            ))}
            <path d={"M0 " + (d - 5) + "h" + w} />
          </>
        );
    }
  }
  return (
    <g
      transform={"translate(" + -w / 2 + " " + -d / 2 + ")"}
      stroke="#756c5c"
      strokeWidth="1.25"
      strokeLinejoin="round"
    >
      {draw()}
    </g>
  );
}
