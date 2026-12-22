import {useEffect,useRef,useState,type Dispatch,type SetStateAction} from "react";
import {Layers} from "lucide-react";
import type {Electrical} from "./model";

export const initialLayers = {
  Möbel:true, Türen:true, Leuchten:true, Elektroplan:true,
  Maße:true, Innenmaße:false, Raumnamen:true, Markierungen:true,
};
export type LayersState=typeof initialLayers;
export type LayerProps={show:LayersState;setShow:Dispatch<SetStateAction<LayersState>>};
export function deviceLayer(pt:Electrical){
  return pt.kind==="Deckenleuchte"||pt.kind==="Wandleuchte"?"Leuchten":"Elektroplan";
}
export function LayerControl({show,setShow,scene=false}:LayerProps&{scene?:boolean}){
  const [open,toggle]=useState(false);
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!open)return;
    const dismiss=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))toggle(false)};
    const escape=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){e.stopPropagation();toggle(false)}
    };
    document.addEventListener("pointerdown",dismiss);
    document.addEventListener("keydown",escape);
    return ()=>{
      document.removeEventListener("pointerdown",dismiss);
      document.removeEventListener("keydown",escape);
    };
  },[open]);
  const keys:(keyof LayersState)[]=scene?["Möbel","Türen","Leuchten","Elektroplan"]:
    ["Möbel","Türen","Leuchten","Elektroplan","Maße","Innenmaße","Raumnamen","Markierungen"];
  return <div ref={ref} className="layerControl">
    <button title={scene?"Darstellung 3D":"Darstellung"} aria-expanded={open} className={open?"tint":""}
      onClick={()=>toggle(!open)}><Layers/></button>
    {open&&<div className="layers float" role="group" aria-label="Sichtbare Ebenen">
      {keys.map(s=><label key={s}><input type="checkbox" checked={show[s]}
        onChange={()=>setShow(prev=>({...prev,[s]:!prev[s]}))}/>{s}</label>)}
      <small>Gemeinsam für Grundriss und 3D</small>
    </div>}
  </div>
}
