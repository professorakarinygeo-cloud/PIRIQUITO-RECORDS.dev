import {escapeXml, normalizeISRC, validISRC, validBarcode, parseTerritories, buildDraft, zipParts} from "./core.mjs";
import {newCertificateId,sha256,certificatePdf,reportForPackage,storeCertificate,findCertificate} from "./certificates.mjs";
import {issueCatalogDraft} from "./catalog.mjs";
const by=id=>document.getElementById(id), get=id=>by(id).value.trim(), tracks=by("tracks"), form=by("packageForm"), status=by("status");
const MAX_BYTES=250*1024*1024;
function notice(message,kind=""){status.textContent=message;status.className="status "+kind;}
function renumber(){
 const rows=[...tracks.querySelectorAll(".track")];
 rows.forEach((r,i)=>{r.querySelector("h3").textContent="Faixa "+(i+1);r.querySelector(".remove").disabled=rows.length===1;});
 by("addTrack").disabled=rows.length>=30;
}
let counter=0;
function addTrack(prefill={}){
 if(tracks.children.length>=30)return;
 const i=++counter,r=document.createElement("div");r.className="track";
 r.innerHTML='<div class="trackhead"><h3></h3><button type="button" class="secondary remove">Remover</button></div><div class="grid">'+
 '<div><label for="trackTitle'+i+'">Título da faixa</label><input id="trackTitle'+i+'" class="title" required></div>'+
 '<div><label for="trackArtist'+i+'">Artista principal</label><input id="trackArtist'+i+'" class="artist" required></div>'+
 '<div><label for="trackIsrc'+i+'">ISRC atribuído à gravação</label><input id="trackIsrc'+i+'" class="isrc" required placeholder="BR-ABC-26-00001"><small>Somente conferência de formato; não emitimos códigos.</small></div>'+
 '<div><label for="trackComposer'+i+'">Compositor / autor (nome)</label><input id="trackComposer'+i+'" class="composer" required></div>'+
 '<div><label for="trackDuration'+i+'">Duração em segundos</label><input id="trackDuration'+i+'" class="duration" type="number" min="1" max="36000" step="0.001" required placeholder="Ex.: 182.5"></div>'+
 '<div><label for="trackExplicit'+i+'">Conteúdo explícito?</label><select id="trackExplicit'+i+'" class="explicit" required><option value="">Selecione</option><option value="false">Não</option><option value="true">Sim</option></select></div>'+
 '<div class="full"><label for="trackFile'+i+'">Arquivo de áudio</label><input id="trackFile'+i+'" class="audio" type="file" accept=".wav,.flac,.mp3,audio/wav,audio/flac,audio/mpeg" required></div></div>';
 for(const k of ["title","artist","isrc"])r.querySelector("."+k).value=prefill[k]||"";
 r.querySelector(".remove").addEventListener("click",()=>{if(tracks.children.length>1){r.remove();renumber();}});
 const audio=r.querySelector(".audio");audio.addEventListener("change",()=>{
  const f=audio.files[0];if(!f)return;
  const url=URL.createObjectURL(f),player=document.createElement("audio");player.preload="metadata";
  let finished=false;const clean=()=>{if(finished)return;finished=true;URL.revokeObjectURL(url);player.removeAttribute("src");player.load();};
  player.onloadedmetadata=()=>{if(audio.files[0]===f&&Number.isFinite(player.duration)&&player.duration>0)r.querySelector(".duration").value=String(Math.round(player.duration*1000)/1000);clean();};
  player.onerror=clean;player.src=url;
  setTimeout(clean,8000);
 });
 tracks.append(r);renumber();
}
function selectedFile(input,allowed,description){
 const file=input.files[0];
 if(!file||!file.size)throw Error("Selecione "+description+".");
 const ext=file.name.split(".").pop().toLowerCase();
 if(!allowed.includes(ext))throw Error("Formato não aceito para "+description+".");
 return {file,ext:ext==="jpeg"?"jpg":ext};
}
async function coverSize(file){
 const url=URL.createObjectURL(file);
 try{const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("Não foi possível abrir a capa."));img.src=url;});return {width:img.naturalWidth,height:img.naturalHeight};}
 finally{URL.revokeObjectURL(url);}
}
async function readPackage(){
 if(!form.reportValidity())throw Error("Confira os campos obrigatórios.");
 const meta={sender:get("sender"),senderDpid:get("senderDpid"),recipient:get("recipient"),recipientDpid:get("recipientDpid"),title:get("title"),artist:get("artist"),label:get("label"),type:get("type"),genre:get("genre"),date:get("date"),upc:get("upc"),territories:parseTerritories(get("territory")),year:Number(get("year")),pline:get("pline"),cline:get("cline"),created:new Date().toISOString(),id:newCertificateId(),testOnly:true,authorizationDeclared:true};
 if(["sender","title","artist","label","genre","pline","cline","recipient"].some(k=>!meta[k]))throw Error("Preencha todos os campos de texto.");
 if(!validBarcode(meta.upc))throw Error("UPC/EAN inválido: confira o número e o dígito verificador.");
 const art=selectedFile(by("cover"),["jpg","jpeg","png"],"uma capa JPG ou PNG");meta.coverPath="resources/cover."+art.ext;
 const rows=[...tracks.querySelectorAll(".track")], seen=new Set(),files=[{name:meta.coverPath,file:art.file}];
 let size=art.file.size;
 meta.tracks=rows.map((row,i)=>{
 const val=k=>row.querySelector("."+k).value.trim();
 const isrc=normalizeISRC(val("isrc"));
 if(!validISRC(isrc))throw Error("ISRC inválido na faixa "+(i+1)+". Informe um código já atribuído.");
 if(seen.has(isrc))throw Error("O ISRC da faixa "+(i+1)+" está repetido. Confira os códigos.");
 seen.add(isrc);
 const a=selectedFile(row.querySelector(".audio"),["wav","flac","mp3"],"o áudio da faixa "+(i+1));
 const t={title:val("title"),artist:val("artist"),composer:val("composer"),isrc,seconds:Number(val("duration")),explicit:val("explicit")==="true",path:"resources/"+String(i+1).padStart(2,"0")+"_"+isrc+"."+a.ext,sourceName:a.file.name,bytes:a.file.size};
 if(!t.title||!t.artist||!t.composer||!Number.isFinite(t.seconds)||t.seconds<=0)throw Error("Confira o título, os créditos e a duração da faixa "+(i+1)+".");
 size+=a.file.size;files.push({name:t.path,file:a.file});return t;
 });
 if(size>MAX_BYTES)throw Error("O total ultrapassa 250 MiB. Use um pacote menor.");
 if(meta.type==="Single"&&meta.tracks.length!==1)throw Error("Este preparador de teste aceita apenas uma faixa para o perfil Single. Selecione EP ou Álbum para várias faixas.");
 if(meta.type!=="Single"&&meta.tracks.length<2)throw Error("Adicione pelo menos duas faixas para EP ou Álbum neste preparador.");
 const dims=await coverSize(art.file);if(dims.width!==dims.height)throw Error("A capa deve ser quadrada.");
 meta.cover={...dims,bytes:art.file.size,path:meta.coverPath,sourceName:art.file.name};return {meta,files};
}
const testReadme="PIRIQUITO RECORDS — PACOTE DE DESENVOLVIMENTO\n\nEste pacote não foi validado contra XSD nem homologado por um parceiro de distribuição. O XML é um rascunho ERN 4.3.1. Não enviar em produção. O JSON contém os dados coletados, sem credenciais. Confirme o identificador do destinatário, os perfis e códigos permitidos, as exigências de áudio e imagem, os direitos, a licença de implementação e o protocolo de entrega com o parceiro. A interface não transmite nenhum conteúdo ao Spotify.\n";
async function preflight(){
 const errors=[];
 const add=m=>{if(!errors.includes(m))errors.push(m);};
 for(const el of form.querySelectorAll("input,select")){
  if(el.validity.valid)continue;
  const label=el.labels?.[0]?.textContent.trim()||el.id;
  const row=el.closest(".track"), prefix=row?row.querySelector("h3").textContent+" — ":"";
  add(prefix+label+": "+(el.validity.valueMissing?"campo obrigatório.":el.validationMessage));
 }
 if(get("upc")&&!validBarcode(get("upc")))add("UPC/EAN inválido: confira o dígito verificador.");
 try{parseTerritories(get("territory"));}catch(e){add(e.message);}
 for(const id of ["sender","recipient","title","artist","label","genre","pline","cline"])if(!get(id))add((by(id).labels?.[0]?.textContent||id)+": preencha este campo.");
 const rows=[...tracks.querySelectorAll(".track")],seen=new Set();let size=0;
 rows.forEach((row,i)=>{
  const prefix="Faixa "+(i+1)+": ",val=k=>row.querySelector("."+k).value.trim(),isrc=normalizeISRC(val("isrc"));
  if(isrc&&!validISRC(isrc))add(prefix+"ISRC com formato inválido.");
  if(isrc&&seen.has(isrc))add(prefix+"ISRC repetido.");
  seen.add(isrc);
  if(!val("title")||!val("artist")||!val("composer"))add(prefix+"informe título, artista e compositor.");
  const f=row.querySelector(".audio").files[0];
  if(f){size+=f.size;if(!f.size||!/\.(wav|flac|mp3)$/i.test(f.name))add(prefix+"áudio vazio ou formato não aceito.");}
 });
 if(get("type")==="Single"&&rows.length!==1)add("Single: este preparador aceita apenas uma faixa.");
 if(get("type")!=="Single"&&rows.length<2)add("Adicione pelo menos duas faixas para EP ou Álbum.");
 const cover=by("cover").files[0];
 if(cover){size+=cover.size;if(!cover.size||!/\.(jpe?g|png)$/i.test(cover.name))add("Capa vazia ou formato não aceito.");
  else try{const d=await coverSize(cover);if(d.width!==d.height)add("A capa deve ser quadrada.");}catch(e){add(e.message);}
 }
 if(size>MAX_BYTES)add("O total ultrapassa 250 MiB.");
 return errors;
}
let activeCertificate=null;
function showReport(results){
 const list=by("validationResults");list.replaceChildren();
 for(const item of results){const li=document.createElement("li");li.className=({Erro:"error",OK:"success",Aviso:"warn",Pendente:"warn"})[item.level]||"";li.textContent=item.level+": "+item.message;list.append(li);}
 by("validationReport").hidden=false;
}
function showCertificate(record){
 activeCertificate=record;by("certPanel").hidden=false;
 by("certNumber").textContent=record.id;by("certMeta").textContent=(record.title||"Sem título")+" · "+record.artist+" · "+new Date(record.createdAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"});
 by("certSummary").textContent=record.results.filter(x=>x.level==="Erro").length+" erro(s) · "+record.results.filter(x=>x.level==="Aviso").length+" aviso(s) · "+record.results.filter(x=>x.level==="Pendente").length+" pendência(s)";
 by("certHash").textContent=record.hash;by("certSearch").value=record.id;showReport(record.results);
}
function saveFile(data,type,name){
 const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
by("certPdf").addEventListener("click",()=>{if(activeCertificate)saveFile(certificatePdf(activeCertificate),"application/pdf",activeCertificate.id+".pdf");});
by("certXml").addEventListener("click",()=>{if(activeCertificate)saveFile(activeCertificate.xml,"application/xml",activeCertificate.id+".xml");});
by("certFind").addEventListener("click",async()=>{
 const id=get("certSearch").toUpperCase();if(!/^PR-\d{24}$/.test(id)){by("certFindStatus").textContent="Informe o número PR completo.";return;}
 by("certFind").disabled=true;
 try{const record=await findCertificate(id);if(!record||await sha256(record.xml)!==record.hash)throw Error("Não encontrado");showCertificate(record);by("certFindStatus").textContent="Certificado encontrado neste navegador.";}
 catch{by("certFindStatus").textContent="Certificado não encontrado neste navegador ou arquivo indisponível.";}
 finally{by("certFind").disabled=false;}
});

async function run(download){
 const buttons=[by("download"),by("preview"),by("certFind"),by("catalogGenerate")];buttons.forEach(b=>b.disabled=true);
 by("xmlPreview").hidden=true;by("certPanel").hidden=true;by("validationReport").hidden=true;activeCertificate=null;notice("Conferindo dados…");
 try{
 const errors=await preflight();
 if(errors.length){showReport(errors.map(message=>({level:"Erro",message})));notice("Corrija os erros abaixo. Nenhum XML ou certificado foi gerado.","error");return;}
 const {meta,files}=await readPackage(),xml=buildDraft(meta);
 const parsed=new DOMParser().parseFromString(xml,"application/xml");
 if(parsed.querySelector("parsererror"))throw Error("O XML gerado não está bem-formado.");
 by("xmlPreview").textContent=xml;by("xmlPreview").hidden=false;
 const record={id:meta.id,createdAt:meta.created,title:meta.title,artist:meta.artist,releaseType:meta.type,releaseDate:meta.date,isrc:meta.tracks.map(t=>t.isrc).join(", "),upc:meta.upc,xml,hash:await sha256(xml),results:reportForPackage(meta)};
 let archiveWarning="";
 try { await storeCertificate(record); } catch {archiveWarning=" O arquivo local de certificados não pôde ser salvo. Baixe o PDF e o XML agora.";}
 showCertificate(record);
 if(download){
 notice("Montando o ZIP localmente…");const payload=[{name:"README-TESTE.txt",data:testReadme},{name:"metadata.json",data:JSON.stringify(meta,null,2)},{name:"rascunho-ern.xml",data:xml},{name:record.id+".pdf",data:certificatePdf(record)}];
 for(const item of files)payload.push({name:item.name,data:new Uint8Array(await item.file.arrayBuffer())});
 const blob=new Blob(zipParts(payload),{type:"application/zip"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=meta.id+".zip";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 notice((download?"ZIP de teste gerado. ":"Prévia XML gerada. ")+"Não foi enviado ao destinatário."+(meta.recipientDpid?"":" DPID do destinatário pendente.")+archiveWarning,"success");
 }catch(error){notice(error?.message||"Não foi possível preparar o pacote.","error");if(!activeCertificate)showReport([{level:"Erro",message:error?.message||"Falha na geração."}]);}
 finally{buttons.forEach(b=>b.disabled=false);by("catalogGenerate").disabled=!by("catalogRelease").value;}
}
form.addEventListener("submit",event=>{event.preventDefault();run(true);});
by("preview").addEventListener("click",()=>run(false));
by("addTrack").addEventListener("click",()=>addTrack({artist:get("artist")}));
let preset={};
try{preset=JSON.parse(sessionStorage.getItem("pr-ddex-prefill")||"{}");sessionStorage.removeItem("pr-ddex-prefill");}catch{}
for(const k of ["title","artist","genre","date","type"])if(typeof preset[k]==="string")by(k).value=preset[k];
addTrack({title:preset.type==="Single"?preset.title:"",artist:preset.artist,isrc:preset.isrc});


let catalogUser=null,catalogRecords=new Map(),catalogVersion=0;
const catalogStatus=by("catalogStatus"),catalogSelect=by("catalogRelease"),catalogGenerate=by("catalogGenerate");
function clearCatalog(){catalogRecords.clear();catalogSelect.replaceChildren(new Option("Selecione um lançamento",""));catalogGenerate.disabled=true;}
catalogSelect.addEventListener("change",()=>{catalogGenerate.disabled=!catalogRecords.has(catalogSelect.value);});
async function setupCatalog(){
 try {
  const [firebase,authSdk,dbSdk]=await Promise.all([
   import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
   import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js"),
   import("https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js")
  ]);
  const app=firebase.initializeApp({apiKey:"AIzaSyCwHx0K_0bFYVtZswH_5PUoAfya4724Lmg",authDomain:"piriquito-records-9de28.firebaseapp.com",projectId:"piriquito-records-9de28",storageBucket:"piriquito-records-9de28.firebasestorage.app",messagingSenderId:"421283155949",appId:"1:421283155949:web:e9e53e328364058e22e1e4"});
  const auth=authSdk.getAuth(app),db=dbSdk.getFirestore(app);
  async function loadCatalog(){
   const version=++catalogVersion;
   clearCatalog();catalogUser=auth.currentUser;
   if(!catalogUser){catalogStatus.textContent="Entre na sua conta pelo painel do artista para acessar seus lançamentos.";return;}
   const uid=catalogUser.uid;
   catalogStatus.textContent="Carregando seus lançamentos…";
   try{
    const q=dbSdk.query(dbSdk.collection(db,"releases"),dbSdk.where("artistUid","==",uid));
    const snap=await dbSdk.getDocs(q);
    if(version!==catalogVersion||auth.currentUser?.uid!==uid)return;
    const records=snap.docs.map(d=>({...d.data(),id:d.id})).filter(r=>r.artistUid===uid&&typeof r.title==="string"&&typeof r.artist==="string"&&r.recordType!=="ddexCertificate");
    records.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    for(const r of records){catalogRecords.set(r.id,r);catalogSelect.append(new Option(r.title+" — "+r.artist,r.id));}
    if(records.length){catalogSelect.value=records[0].id;catalogGenerate.disabled=false;catalogStatus.textContent=records.length+" lançamento(s) encontrado(s).";}
    else catalogStatus.textContent="Nenhum lançamento salvo nesta conta. Você pode usar o preparador manual abaixo.";
   }catch{if(version===catalogVersion)catalogStatus.textContent="Não foi possível carregar o catálogo. Verifique a conexão e sua conta.";}
  }
  authSdk.onAuthStateChanged(auth,()=>{loadCatalog();});
  by("catalogRefresh").addEventListener("click",loadCatalog);
 }catch{catalogStatus.textContent="Catálogo indisponível. O preparador manual continua disponível.";}
}
catalogGenerate.addEventListener("click",async()=>{
 const entry=catalogRecords.get(catalogSelect.value),uid=catalogUser?.uid,version=catalogVersion;
 if(!entry||!uid)return;
 catalogGenerate.disabled=true;by("download").disabled=true;by("preview").disabled=true;by("certFind").disabled=true;
 catalogStatus.textContent="Gerando XML preliminar e certificado PR…";
 try{
  const r=await issueCatalogDraft(entry,{name:get("sender"),dpid:get("senderDpid")},{name:get("recipient"),dpid:get("recipientDpid")});
  if(version!==catalogVersion||uid!==catalogUser?.uid)return;
  const parsed=new DOMParser().parseFromString(r.xml,"application/xml");if(parsed.querySelector("parsererror"))throw Error("XML inválido.");
  let archiveWarning="";
  try{await storeCertificate(r);}catch{archiveWarning=" Histórico local indisponível; baixe os arquivos agora.";}
  if(version!==catalogVersion||uid!==catalogUser?.uid)return;
  showCertificate(r);by("xmlPreview").textContent=r.xml;by("xmlPreview").hidden=false;
  catalogStatus.textContent="Certificado emitido. Nenhum áudio/capa foi reenviado. Confira as pendências."+archiveWarning;
  by("certPanel").scrollIntoView({behavior:"smooth",block:"start"});
 }catch(e){catalogStatus.textContent=e.message||"Não foi possível emitir o certificado.";}
 finally{catalogGenerate.disabled=!catalogRecords.has(catalogSelect.value);by("download").disabled=false;by("preview").disabled=false;by("certFind").disabled=false;}
});
setupCatalog();
