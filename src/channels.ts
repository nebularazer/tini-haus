import type {Electrical} from "./model";

export function channels(pt:Electrical){
  return (pt.frame?.modules ?? [pt.kind]).flatMap((kind,i)=>{
    const type=kind==="Jalousieschalter"?"blind":kind==="Markisenschalter"?"awning":
      ["Lichtschalter","Doppelschalter","Taster","Dimmer"].includes(kind)?"lamp":null;
    if(!type)return [];
    return (kind==="Doppelschalter"?["A","B"]:[""]).map(key=>({
      type,id:i+"-"+kind+key,label:(pt.frame?(i+1)+" · ":"")+kind+(key?" "+key:"")
    }));
  });
}
