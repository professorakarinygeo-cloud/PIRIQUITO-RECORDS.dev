import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut, reload, getIdToken } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
const firebaseConfig = {
  apiKey: "AIzaSyCwHx0K_0bFYVtZswH_5PUoAfya4724Lmg",
  authDomain: "piriquito-records-9de28.firebaseapp.com",
  projectId: "piriquito-records-9de28",
  storageBucket: "piriquito-records-9de28.firebasestorage.app",
  messagingSenderId: "421283155949",
  appId: "1:421283155949:web:e9e53e328364058e22e1e4",
  measurementId: "G-0DEKBM37M5"
};
const app=initializeApp(firebaseConfig), auth=getAuth(app), db=getFirestore(app);
const $=id=>document.getElementById(id);
const roles=new Map([["distribution","Distribuição musical"],["support","Suporte ao artista"],["design","Design gráfico"],["dev","Desenvolvimento"],["marketing","Marketing digital"],["rights","Direitos autorais"],["qa","Testes de sistemas"],["awards","Premiações"],["analytics","Análise de streams"],["talent","Recrutamento de artistas"]]);
const states={pending:"Pendente",shortlisted:"Aprovada para banco",declined:"Não selecionada"};
let enabled=false, user=null, admin=false, version=0, rows=[];
const message=(text)=>{$("feedback").textContent=text;};
const show=(id,visible)=>{$(id).hidden=!visible;};
const ref=uid=>doc(db,"careersApplications",uid);
const errorMessages={
  "permission-denied":"Acesso indisponível. Verifique a configuração ou sua autorização.",
  "auth/email-already-in-use":"Este e-mail já tem uma conta. Entre com sua senha.",
  "auth/invalid-credential":"E-mail ou senha inválidos.",
  "auth/too-many-requests":"Muitas tentativas. Aguarde antes de solicitar outro e-mail.",
  "auth/quota-exceeded":"O limite de envio de e-mails foi atingido. Tente mais tarde.",
  "auth/network-request-failed":"Falha de conexão. Confira sua internet e tente novamente.",
  "auth/operation-not-allowed":"Este método de autenticação não está habilitado.",
  "auth/unauthorized-domain":"O domínio não está autorizado na configuração do Firebase.",
  "auth/invalid-continue-uri":"O endereço de retorno da verificação é inválido.",
  "auth/unauthorized-continue-uri":"O endereço de retorno da verificação não está autorizado.",
  "auth/user-token-expired":"Sua sessão expirou. Saia e entre novamente."
};
const safeError=e=>{const code=typeof e?.code==="string"&&/^(auth\/|firestore\/)?[a-z][a-z-]{2,79}$/.test(e.code)?e.code:"";return (Object.hasOwn(errorMessages,code)?errorMessages[code]:"Não foi possível concluir. Tente novamente.")+(code?" ("+code+")":"");};
function node(tag,text){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;}
function action(text,run){const b=node("button",text);b.className="secondary";b.type="button";b.addEventListener("click",async()=>{b.disabled=true;try{await run();}catch(e){message(safeError(e));}finally{b.disabled=false;}});return b;}
async function availability(){
  enabled=false;
  try{const snap=await getDoc(doc(db,"careersConfig","public"));enabled=snap.exists()&&snap.data().applicationsEnabled===true;}catch{}
  $("availability").textContent=enabled?"Banco de talentos aberto para registros de interesse.":"Candidaturas ainda não abertas. Aguarde a ativação do banco de talentos.";
  $("register").disabled=!enabled;
}
async function refreshSession(next){
  const current=++version;user=next;admin=false;rows=[];
  $("myApplication").replaceChildren();$("applications").replaceChildren();$("adminCount").textContent="";
  show("authForm",!next);show("session",!!next);show("applicationForm",false);show("myApplication",false);show("adminPanel",false);
  $("adminMessage").textContent="Entre com uma conta administrativa autorizada.";
  if(!next)return;
  $("account").textContent="Conta: "+(next.email||"");
  show("verify",!next.emailVerified);show("refresh",!next.emailVerified);
  if(!next.emailVerified){message("Verifique seu e-mail para continuar.");return;}
  let own=null, isAdmin=false;
  try{const snap=await getDoc(ref(next.uid));if(snap.exists())own=snap.data();}catch(e){if(enabled&&current===version)message(safeError(e));}
  try{const member=await getDoc(doc(db,"careersAdmins",next.uid));isAdmin=member.exists()&&member.data().active===true;}catch{}
  if(current!==version)return;
  if(own)renderOwn(own,next.uid);else show("applicationForm",enabled);
  admin=isAdmin;
  if(admin){show("adminPanel",true);$("adminMessage").textContent="Área restrita. Aprovar significa selecionar para o banco, não contratar.";await loadApplications();}
}
function renderOwn(data,uid){
  const area=$("myApplication");area.replaceChildren(node("h3","Sua candidatura"),node("p","Área: "+(roles.get(data.role)||data.role)),node("p","Situação: "+(states[data.status]||"Desconhecida")),node("p","Esta é uma manifestação de interesse, sem vínculo de emprego."));
  area.append(action("Retirar candidatura",async()=>{if(!confirm("Retirar e excluir sua candidatura?"))return;if(user?.uid!==uid)return;await deleteDoc(ref(uid));if(user?.uid===uid){await refreshSession(user);message("Candidatura retirada.");}}));
  show("myApplication",true);show("applicationForm",false);
}
async function loadApplications(){
  if(!admin||!user)return;
  const current=version;
  try{const snaps=await getDocs(collection(db,"careersApplications"));if(current!==version||!admin)return;rows=snaps.docs.map(s=>({id:s.id,...s.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));renderAdmin();}
  catch(e){if(current===version)$("adminCount").textContent=safeError(e);}
}
function renderAdmin(){
  if(!admin)return;
  const filter=$("filter").value;const visible=rows.filter(r=>filter==="all"||r.status===filter);const list=$("applications");list.replaceChildren();
  $("adminCount").textContent=visible.length+" candidatura(s)";
  if(!visible.length)list.append(node("p","Nenhuma candidatura nesta situação."));
  for(const r of visible){
    const item=node("article");item.className="entry";item.append(node("h3",r.name),node("p",r.email),node("p",roles.get(r.role)||r.role),node("p",r.experience),node("p","Situação: "+(states[r.status]||"Desconhecida")));
    const actions=node("div");actions.className="actions";
    for(const [status,label] of [["shortlisted","Aprovar para banco"],["declined","Não selecionar"],["pending","Voltar a pendente"]]){
      if(r.status===status)continue;actions.append(action(label,async()=>{if(!admin||!user)return;await updateDoc(ref(r.id),{status,updatedAt:serverTimestamp()});await loadApplications();}));
    }
    actions.append(action("Excluir registro",async()=>{if(!admin||!user||!confirm("Excluir definitivamente esta candidatura?"))return;await deleteDoc(ref(r.id));await loadApplications();}));item.append(actions);list.append(item);
  }
}
$("authForm").addEventListener("submit",async e=>{e.preventDefault();try{message("");await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);e.target.reset();}catch(err){message(safeError(err));}});
$("register").addEventListener("click",async()=>{if(!enabled||!$("authForm").reportValidity())return;try{const result=await createUserWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);await sendEmailVerification(result.user);$("authForm").reset();message("Verifique o e-mail enviado para ativar sua conta.");}catch(e){message(safeError(e));}});
$("reset").addEventListener("click",async()=>{if(!$("email").reportValidity())return;try{await sendPasswordResetEmail(auth,$("email").value.trim());message("Se a conta existir, você receberá instruções.");}catch(e){message(safeError(e));}});
$("logout").addEventListener("click",async()=>{await signOut(auth);message("");});
$("verify").addEventListener("click",async()=>{const button=$("verify");if(!user||button.disabled)return;button.disabled=true;message("Enviando verificação...");try{await sendEmailVerification(user);message("Verificação enviada. Confira a caixa de entrada e o spam.");}catch(e){message(safeError(e));}finally{button.disabled=false;}});
$("refresh").addEventListener("click",async()=>{try{if(!user)return;await reload(user);await getIdToken(user,true);message(user.emailVerified?"E-mail verificado.":"Verificação ainda pendente.");await refreshSession(user);}catch(e){message(safeError(e));}});
$("applicationForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!user?.emailVerified||!enabled)return;
  const form=e.target, data=new FormData(form), uid=user.uid, button=form.querySelector("button");button.disabled=true;
  try{await setDoc(ref(uid),{uid,email:user.email,name:String(data.get("name")).trim(),role:String(data.get("role")),experience:String(data.get("experience")).trim(),consent:data.get("consent")==="on",status:"pending",createdAt:serverTimestamp()});if(user?.uid===uid){form.reset();await refreshSession(user);message("Candidatura registrada no banco de talentos.");}}
  catch(err){message(safeError(err));}finally{button.disabled=false;}
});
document.querySelectorAll("[data-role]").forEach(a=>a.addEventListener("click",()=>{$("applicationForm").elements.role.value=a.dataset.role;}));
$("filter").addEventListener("change",renderAdmin);$("reload").addEventListener("click",loadApplications);
availability().then(()=>onAuthStateChanged(auth,async u=>{message("");await refreshSession(u);}));
