import {layout,type Annex} from "./annex";

type Box=(x:number,y:number,z:number,w:number,h:number,d:number,color:string)=>void;

// Local dimensions in cm. Solids and closing panels use separate geometry
// batches, so opening the doors doesn't require rebuilding the site.
export function annex3d(b:Annex,roof:boolean,box:Box,panel:Box){
  const w=b.width*100,d=b.depth*100,h=b.height*100-14;
  const {side,split,sideDoors}=layout(b),x=w/2-8,z=d/2;
  const plaster="#f3eee1",trim="#424a4d",metal="#616a6e";
  box(0,-19,0,w,4,d,"#bdb9ac");
  if(b.kind==="Carport"){
    for(const i of [-1,1])for(const j of [-1,1])box(i*x,-15,j*(z-8),16,h,16,trim);
    for(const i of [-1,1])box(i*x,h-30,0,16,15,d,metal);
  }else{
    box(0,-15,-z+8,w,h,16,plaster);
    box(-side*x,-15,0,16,h,d-32,plaster);
    if(b.storage)box(0,-15,split*100,w-32,h,14,plaster);
    let at=-z+16;
    for(const m of [...sideDoors].sort((a,b)=>a-b)){
      const center=m*100;
      box(side*x,-15,(at+center-45)/2,16,h,center-45-at,plaster);
      box(side*x,195,center,16,h-210,90,plaster);
      panel(side*x,-15,center,6,210,90,metal);
      panel(side*(x+5),79,center+29,6,4,16,"#c7c9c4");
      for(const sign of [-1,1])box(side*x,-15,center+sign*44,18,210,3,trim);
      at=center+45;
    }
    box(side*x,-15,(z-16+at)/2,16,h,z-16-at,plaster);
    if(b.kind==="Garage"){
      const gate=b.gate*100;
      for(const i of [-1,1]){
        box(i*(w+gate)/4,-15,z-8,(w-gate)/2,h,16,plaster);
        box(i*gate/2,-15,z-8,4,210,17,trim);
      }
      box(0,195,z-8,gate,h-210,16,plaster);
      panel(0,-15,z-10,gate,210,5,trim);
      for(let j=0;j<7;j++)panel(0,-14+j*30,z-6,gate-5,28,4,metal);
      box(0,-19,z+16,gate,4,32,"#bcb8ad");
    }else box(0,-15,z-8,w,h,16,plaster);
  }
  if(roof){
    box(0,h-15,0,w+8,12,d+8,trim);
    box(0,h-3,0,w,1,d,"#737b79");
    for(const i of [-1,1]){
      box(i*(w/2+2),h-3,0,4,3,d+8,trim);
      box(0,h-3,i*(z+2),w,3,4,trim);
    }
  }
}
