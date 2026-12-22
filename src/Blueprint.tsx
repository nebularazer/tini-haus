import {slab} from "./slab";
import {useEffect,useRef,useState} from "react";
import {FileUp,Move,Trash2,X} from "lucide-react";
import {dist,type Plan,type Point,type Reference} from "./model";
import {NumberField} from "./Editing";
import {drawing} from "./reference";

async function raster(file:File,page:number){
  const c=document.createElement("canvas"),ctx=c.getContext("2d")!;
  let pages=1;
  if(file.type==="application/pdf"||/\.pdf$/i.test(file.name)){
    const pdf=await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc=(await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
    const task=pdf.getDocument({data:await file.arrayBuffer(),useSystemFonts:true,enableXfa:false});
    try{
      const doc=await task.promise;pages=doc.numPages;
      const sheet=await doc.getPage(page),v=sheet.getViewport({scale:1});
      const viewport=sheet.getViewport({scale:3200/Math.max(v.width,v.height)});
      c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);
      await sheet.render({canvas:c,viewport}).promise;
    }finally{await task.destroy()}
  }else{
    const img=new Image(),url=URL.createObjectURL(file);
    try{
      img.src=url;await img.decode();
      const scale=Math.min(1,3200/Math.max(img.width,img.height));
      c.width=img.width*scale;c.height=img.height*scale;
      ctx.fillStyle="white";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
    }finally{URL.revokeObjectURL(url)}
  }
  const ratio=c.height/c.width;
  if(!c.width||!c.height||ratio<.01||ratio>100)throw Error();
  return {data:c.toDataURL("image/jpeg",.91),ratio,pages};
}
export function Underlay({r}:{r:Reference}){
  const [url,set]=useState("");
  useEffect(()=>{
    let live=true; set("");
    drawing(r.id).then(s=>{if(live)set(s)}).catch(()=>{if(live)set("error")});
    return ()=>{live=false};
  },[r.id]);
  if(!url)return null;
  if(url==="error")return <text x="50" y="-25">Vorlage fehlt. Bitte neu laden.</text>;
  return <image pointerEvents="none" href={url} x={-r.width/2} y={-r.width*r.ratio/2} width={r.width} height={r.width*r.ratio}
    transform={`translate(${r.x} ${r.y}) rotate(${r.rotation})`} opacity={r.opacity}/>;
}
export function Blueprint({p,save,setTool}:{p:Plan;save:(n:Plan)=>void;setTool:(s:string)=>void}){

  const {W,H}=slab(p);
  const [file,setFile]=useState<File>(),[page,setPage]=useState(1);
  const [image,show]=useState<Awaited<ReturnType<typeof raster>>>();
  const [pts,pick]=useState<Point[]>([]),[length,setLength]=useState(String(W)),[error,fail]=useState("");
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(!file)return;
    let live=true;
    ref.current?.showModal();show(undefined);pick([]);fail("");
    raster(file,page).then(v=>{if(live)show(v)}).catch(()=>{if(live)fail("Datei nicht lesbar. Bitte ein ungeschütztes PDF, PNG oder JPEG wählen.")});
    return ()=>{live=false};
  },[file,page]);
  const r=p.reference,edit=(fields:Partial<Reference>)=>save({...p,reference:{...r!,...fields}});
  const width=pts.length===2?+length/dist(pts[0],pts[1]):0;
  const valid=width>=1&&width<=50000;
  return <>
    <p>PDF, PNG oder JPEG maßstäblich hinter die Wände legen. Nur lokal und im JSON-Export enthalten.</p>
    <label className="upload"><FileUp/>{r?"Vorlage ersetzen":"Vorlage laden"}
      <input hidden type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e=>{
        const f=e.target.files?.[0];if(f){setPage(1);setFile(f)}e.target.value="";
      }}/>
    </label>
    {r&&<>
      <label className="deckCheck"><input type="checkbox" checked={!r.hidden} onChange={()=>edit({hidden:!r.hidden})}/>Vorlage sichtbar</label>
      <label>Deckkraft · {Math.round(r.opacity*100)} %<input type="range" min="0" max="100" value={r.opacity*100}
        onChange={e=>edit({opacity:+e.target.value/100})}/></label>
      <NumberField name="Drehung (°)" v={r.rotation} min={-360} max={360} set={rotation=>edit({rotation})}/>
      <NumberField name="Breite (cm)" v={r.width} min={1} max={50000} set={width=>edit({width})}/>
      {(["x","y"] as const).map(k=><NumberField key={k} name={"Mitte "+k.toUpperCase()+" (cm)"} v={r[k]} min={-50000} max={50000} set={n=>edit({[k]:n})}/>)}
      <button className="list" disabled={r.hidden} onClick={()=>setTool("Vorlage bewegen")}><Move/>Vorlage verschieben</button>
      <small>Beim Wechsel zu einem Zeichenwerkzeug bleibt die Vorlage fixiert.</small>
      <button className="list danger" onClick={()=>save({...p,reference:undefined})}><Trash2/>Vorlage entfernen</button>
    </>}
    {file&&<dialog className="calibrate" ref={ref} onCancel={()=>setFile(undefined)}>
      <div className="row"><h2>Planvorlage kalibrieren</h2><button title="Abbrechen" onClick={()=>setFile(undefined)}><X/></button></div>
      <p>Zwei Punkte mit bekanntem Abstand anklicken. Ein dritter Klick beginnt von vorn.</p>
      {error?<p role="alert">{error}</p>:image?<svg viewBox={`0 0 1000 ${1000*image.ratio}`} onClick={e=>{
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
        const x=p.x/1000,y=p.y/1000;
        if(x>=0&&x<=1&&y>=0&&y<=image.ratio)pick([...(pts.length===2?[]:pts),{x,y}]);
      }}>
        <image href={image.data} width="1000" height={1000*image.ratio}/>
        {pts.length===2&&<line x1={pts[0].x*1000} y1={pts[0].y*1000} x2={pts[1].x*1000} y2={pts[1].y*1000} stroke="#c04b1a" strokeWidth="3"/>}
        {pts.map((q,i)=><circle key={i} cx={1000*q.x} cy={1000*q.y} r="7" stroke="white" strokeWidth="2" fill="#c04b1a"/>)}
      </svg>:<p>Seite wird geladen …</p>}
      <div className="calibrateFoot">
        {image&&image.pages>1&&<label>Seite<select value={page} onChange={e=>setPage(+e.target.value)}>
          {Array.from({length:image.pages},(_,i)=><option key={i}>{i+1}</option>)}</select></label>}
        <label>Abstand (cm)<input type="number" value={length} onChange={e=>setLength(e.target.value)}/></label>
        <span>{valid?"Blattbreite "+(width/100).toFixed(2)+" m":pts.length+" / 2 Punkte"}</span>
        <button className="active" disabled={!valid||!image} onClick={async()=>{
          const id=crypto.randomUUID();
          try{
            await drawing(id,image!.data);
            save({...p,reference:{id,x:W/2,y:H/2,width,rotation:0,ratio:image!.ratio,opacity:.6}});
            setFile(undefined);setTool("Vorlage bewegen");
          }catch{fail("Vorlage konnte nicht lokal gespeichert werden.")}
        }}>Übernehmen</button>
      </div>
    </dialog>}
  </>
}
