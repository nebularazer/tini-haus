import type {Electrical,ModuleKind} from "./model";
import {channels} from "./channels";

// Stable IDs, independent of the order of the devices and openings in the editor.
export const blinds = {
  terrace:101, panorama:102, living:103, dressing:104, bedroom:105,
  desk:106, officeSide:107, utility:108, kitchen:109, pantry:110, wc:112, bath:113,
};

type FunctionKey = {note:string; targets:number[]};
type Insert = {kind:ModuleKind; keys:FunctionKey[]};
const light=(name:string,...targets:number[]):FunctionKey=>({note:name+" ein / aus",targets});
const single=(key:FunctionKey):Insert=>({kind:"Lichtschalter",keys:[key]});
const double=(left:FunctionKey,right:FunctionKey):Insert=>({kind:"Doppelschalter",keys:[
  {...left,note:"Links · "+left.note},{...right,note:"Rechts · "+right.note},
]});
const button=(key:FunctionKey):Insert=>({kind:"Taster",keys:[key]});
const shade=(name:string,id:number):Insert=>({kind:"Jalousieschalter",keys:[{note:name+" auf / ab",targets:[id]}]});

function controls(point:Electrical,keys:FunctionKey[]):Electrical {
  const switches=channels(point);
  return {...point,
    links:switches.flatMap((c,i)=>keys[i].targets.map(target=>({channel:c.id,target}))),
    actions:switches.map((c,i)=>({channel:c.id,note:keys[i].note})),
  };
}

function station(x:number,y:number,note:string,inserts:Insert[],height=105):Electrical {
  const point={x,y,note,height};
  return controls(inserts.length===1 ? {...point,kind:inserts[0].kind} : {
    ...point,kind:"Kombirahmen",frame:{vertical:true,modules:inserts.map(m=>m.kind)},
  },inserts.flatMap(m=>m.keys));
}

const kitchen=light("Küche",1,2,3);
const living=double(light("Wohnen",5),light("Essen",4));
const entrance=double(light("Eingang",8),light("Garderobe",10));
const bedroom=button(light("Schlafzimmer",12));
const hall=button(light("Flur",16,17,18));

// Part of the link format. Keep this snapshot intact when changing the template.
export function gardenElectricalV1(sockets:Electrical[]):Electrical[] {
  const lamp=(uid:number,x:number,y:number):Electrical=>({kind:"Deckenleuchte",uid,x,y,note:"",on:false});
  const outlets=structuredClone(sockets);
  // Add a button to each nightstand frame, towards the bed. The third
  // bedroom outlet moves to the uninterrupted wall left of the door.
  for(const pt of outlets){
    if(pt.x===1140&&pt.y===338)pt.x=955;
    if(pt.frame&&pt.y===32&&(pt.x===821||pt.x===1019)){
      const left=pt.x===821;
      pt.x=left?822:1016;
      pt.note=left?"Nachttisch links":"Nachttisch rechts";
      if(left)pt.frame.modules.push(bedroom.kind);
      else pt.frame.modules.unshift(bedroom.kind);
      Object.assign(pt,controls(pt,bedroom.keys));
    }
  }
  return [
    lamp(1,123,635),lamp(2,235,699),lamp(3,362,640),lamp(4,240,486),lamp(5,282,181),
    lamp(6,570,566),lamp(7,570,729),lamp(8,776,650),lamp(9,945,735),lamp(10,951,581),
    lamp(11,1190,647),lamp(12,988,180),lamp(13,675,191),lamp(14,1382,185),lamp(15,1463,558),
    lamp(16,680,419),lamp(17,946,419),lamp(18,1212,419),
    {kind:"WLAN-Access-Point",x:350,y:295,note:""},
    {kind:"WLAN-Access-Point",x:1100,y:420,note:""},
    ...outlets,
    station(835,800,"Haustür · Griffseite",[entrance,hall]),
    station(689,531,"Übergang zum Flur",[entrance]),
    station(581,350,"Flur · Wohnbereich",[hall]),
    station(1010,350,"Flur · Schlafzimmer und Bad",[hall]),
    station(1338,472,"Flur · vor dem HWR",[hall,single(light("HWR",15)),shade("HWR",blinds.utility)]),
    station(548,307,"Zugang vom Flur",[living,single(kitchen)]),
    station(32,332,"Terrassentür",[living,shade("Terrassentür",blinds.terrace),shade("Panoramafenster",blinds.panorama),
      {kind:"Markisenschalter",keys:[{note:"Markise aus- / einfahren",targets:[0]}]}]),
    station(410,32,"Seitliche Terrassentür",[shade("Seitentür",blinds.living)]),
    station(324,800,"Über der Arbeitsplatte",[single(kitchen),shade("Küche",blinds.kitchen)],115),
    station(524,500,"Neben der Schiebetür",[single(light("Speisekammer",6,7)),shade("Speisekammer",blinds.pantry)]),
    station(864,685,"Vor dem Gäste-WC",[single(light("Gäste-WC",9)),shade("Gäste-WC",blinds.wc)]),
    station(1186,500,"Bad · Griffseite",[single(light("Bad",11)),shade("Bad",blinds.bath)]),
    station(1043,338,"Schlafzimmer · Griffseite",[bedroom,shade("Schlafzimmer",blinds.bedroom)]),
    station(753,338,"Am Durchgang zur Ankleide",[single(light("Ankleide",13)),shade("Ankleide",blinds.dressing)]),
    station(1321,338,"Büro · Griffseite",[single(light("Büro",14)),shade("Schreibtisch",blinds.desk),shade("Seitenfenster",blinds.officeSide)]),
  ];
}
