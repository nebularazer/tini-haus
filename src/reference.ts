// Keep the full drawing out of localStorage, undo entries and share links.
export async function drawing(id:string,data?:string){
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open("tini-drawings",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("images");
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  try {
    return await new Promise<string>((resolve,reject)=>{
      const tx=db.transaction("images",data?"readwrite":"readonly"),store=tx.objectStore("images");
      const req=data?store.put(data,id):store.get(id);
      tx.oncomplete=()=>req.result?resolve(data??req.result):reject(Error());
      tx.onabort=()=>reject(tx.error);
    });
  } finally {db.close()}
}
