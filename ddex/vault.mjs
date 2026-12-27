// Originals selected by the signed-in artist; no cloud upload or stream download.
function openVault(){return new Promise((resolve,reject)=>{const req=indexedDB.open("pr-release-vault",1);req.onupgradeneeded=()=>{const s=req.result.createObjectStore("releases",{keyPath:"key"});s.createIndex("uid","uid");};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error("Arquivo local bloqueado."));});}
export async function rememberRelease(uid,id,fields,audio,cover){
 if(!uid||!id||!audio||!cover)throw Error("Lançamento incompleto.");
 const db=await openVault();
 try{await new Promise((resolve,reject)=>{const tx=db.transaction("releases","readwrite");tx.objectStore("releases").put({key:uid+":"+id,uid,id,fields,audio,cover,savedAt:new Date().toISOString()});tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});}finally{db.close();}
}
export async function listLocalReleases(uid){
 if(!uid)return [];
 const db=await openVault();try{return await new Promise((resolve,reject)=>{const req=db.transaction("releases","readonly").objectStore("releases").index("uid").getAll(uid);req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error);});}finally{db.close();}
}