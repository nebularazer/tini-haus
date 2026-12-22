import {ChevronLeft} from "lucide-react";

export function SidebarHeading({title,parent="Übersicht",back}:{
  title:string;parent?:string;back:()=>void;
}){
  return <div className="sidebarHeading">
    <button title="Zurück" onClick={back}><ChevronLeft/>{parent}</button>
    <h2>{title}</h2>
  </div>;
}
