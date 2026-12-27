import {initializeApp} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {getFirestore,collection,query,where,getDocs} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import {listLocalReleases} from "./vault.mjs?v=pr-catalog-2";
import {mergeCatalog} from "./catalog-core.mjs?v=pr-catalog-2";
const app=initializeApp({
  apiKey: "AIzaSyCwHx0K_0bFYVtZswH_5PUoAfya4724Lmg",
  authDomain: "piriquito-records-9de28.firebaseapp.com",
  projectId: "piriquito-records-9de28",
  storageBucket: "piriquito-records-9de28.firebasestorage.app",
  messagingSenderId: "421283155949",
  appId: "1:421283155949:web:e9e53e328364058e22e1e4",
  measurementId: "G-0DEKBM37M5"
}),auth=getAuth(app),db=getFirestore(app);
function withTimeout(promise, milliseconds){
 let timer;
 const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Tempo de consulta esgotado.")),milliseconds);});
 return Promise.race([promise,timeout]).finally(()=>clearTimeout(timer));
}
export function watchCatalog(callback){
 let request=0;
 let disposed=false;
 let authSettled=false;
 const load=async user=>{
  authSettled=true;
  clearTimeout(authTimer);
  const current=++request;
  if(!user){callback({user:null,items:[]});return;}
  const uid=user.uid;
  const state={user,items:[],loading:true};
  callback({...state});
  let local=[],cloud=[];
  const publish=()=>{
   if(disposed||current!==request||auth.currentUser?.uid!==uid)return;
   callback({...state,items:mergeCatalog(cloud,local)});
  };
  const readLocal=withTimeout(listLocalReleases(uid),4000)
   .then(records=>{local=records;},()=>{state.localError=true;})
   .finally(publish);
  const readCloud=withTimeout(getDocs(query(collection(db,"releases"),where("artistUid","==",uid))),10000)
   .then(snapshot=>{
    cloud=snapshot.docs.map(d=>({id:d.id,data:d.data()})).filter(r=>r.data.artistUid===uid&&r.data.recordType!=="ddexCertificate");
   }).catch(()=>{state.cloudError=true;}).finally(publish);
  await Promise.all([readLocal,readCloud]);
  state.loading=false;
  publish();
 };
 const showAuthError=()=>callback({user:null,items:[],authError:true});
 const authTimer=setTimeout(showAuthError,10000);
 const unsubscribe=onAuthStateChanged(auth,load,()=>{
  clearTimeout(authTimer);
  ++request;
  showAuthError();
 });
 return {
  refresh:()=>authSettled?load(auth.currentUser):auth.authStateReady().then(()=>{if(!disposed)return load(auth.currentUser);},showAuthError),
  unsubscribe:()=>{disposed=true;clearTimeout(authTimer);unsubscribe();}
 };
}
export function currentUid(){return auth.currentUser?.uid||null;}
export async function recoverAudiusMetadata(data){
 // Only a recording already linked to this authenticated catalog entry, with matching public artist ID.
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(String(data.audiusTrackId||""))||!data.audiusUserId)return {};
 const result=await fetch("https://api.audius.co/v1/tracks/"+encodeURIComponent(data.audiusTrackId)+"?app_name=PiriquitoRecords",{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)});
 if(!result.ok)throw Error("Metadados do Audius indisponíveis.");
 const body=await result.json(),track=body.data;
 if(String(track?.id)!==String(data.audiusTrackId)||String(track?.user?.id)!==String(data.audiusUserId))throw Error("Não foi possível confirmar que a faixa está vinculada à conta Audius registrada.");
 return track;
}
export async function recoverCover(track){
 const art=track.artwork||{},raw=art["1000x1000"]||art["480x480"]||art["150x150"];
 if(!raw)return null;
 const u=new URL(raw);if(u.protocol!=="https:"||u.username||u.password)return null;
 const response=await fetch(u,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)});
 if(!response.ok)return null;
 const b=await response.blob();if(!["image/jpeg","image/png"].includes(b.type)||!b.size||b.size>20*1024*1024)return null;
 return new File([b],"cover-audius."+(b.type==="image/png"?"png":"jpg"),{type:b.type});
}