import {escapeXml, normalizeISRC, validISRC, validBarcode, parseTerritories, buildDraft, zipParts, normalizeDpid, validDpid} from "./core.mjs?v=ern43-validation";
import {newCertificateId,sha256,certificatePdf,reportForPackage,storeCertificate,findCertificate} from "./certificates.mjs";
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
 const selectedRecipient=get("recipient");
 const inputDpid=get("recipientDpid");
 const candidateDpid=selectedRecipient===YOUTUBE_RECIPIENT.name?inputDpid||YOUTUBE_RECIPIENT.dpid:inputDpid===YOUTUBE_RECIPIENT.dpid?"":inputDpid;
 const meta={sender:get("sender"),senderDpid:get("senderDpid"),recipient:selectedRecipient,recipientDpid:validDpid(candidateDpid)?normalizeDpid(candidateDpid):"",title:get("title"),artist:get("artist"),label:get("label"),type:get("type"),genre:get("genre"),date:get("date"),upc:get("upc"),territories:parseTerritories(get("territory")),year:Number(get("year")),pline:get("pline"),cline:get("cline"),created:new Date().toISOString(),id:newCertificateId(),testOnly:true,authorizationDeclared:true};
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
 finally{buttons.forEach(b=>b.disabled=false);by("catalogGenerate").disabled=!by("catalogRelease").value||!catalogState.user;}
}
form.addEventListener("submit",event=>{event.preventDefault();run(true);});
by("preview").addEventListener("click",()=>run(false));
by("addTrack").addEventListener("click",()=>addTrack({artist:get("artist")}));
let preset={};
try{preset=JSON.parse(sessionStorage.getItem("pr-ddex-prefill")||"{}");sessionStorage.removeItem("pr-ddex-prefill");}catch{}
for(const k of ["title","artist","genre","date","type"])if(typeof preset[k]==="string")by(k).value=preset[k];
addTrack({title:preset.type==="Single"?preset.title:"",artist:preset.artist,isrc:preset.isrc});


/* Automatic catalog mode: signed-in user's existing release records and locally saved originals. */
import {normalizeCatalogRelease,catalogReport,buildCatalogDraft,readId3Tags,YOUTUBE_RECIPIENT} from "./catalog-core.mjs?v=youtube-art-tracks";
let catalogSource=null,catalogState={items:[],user:null},autoBusy=false,catalogWatch=null;
const selectCatalog=by("catalogRelease"),autoButton=by("catalogGenerate"),autoStatus=by("catalogStatus");
const catalogMetadataForm=by("catalogMetadataForm"),catalogTrackMetadata=by("catalogTrackMetadata");
const catalogMetadataFields={
 upc:"catalogUpc",label:"catalogLabel",pline:"catalogPline",cline:"catalogCline",year:"catalogYear",territories:"catalogTerritories"
};
let catalogEditorKey="";
let trackMetadataInputs=[];
catalogMetadataForm.addEventListener("submit",event=>event.preventDefault());

function displayCatalogMetadata(){
 const item=catalogState.items.find(entry=>entry.id===selectCatalog.value);
 const key=item&&catalogState.user?"ddex-metadata:"+JSON.stringify([catalogState.user.uid,item.id]):"";
 by("catalogMetadata").hidden=!key;
 if(key===catalogEditorKey)return;
 catalogEditorKey=key;
 trackMetadataInputs=[];
 catalogTrackMetadata.replaceChildren();
 if(!key)return;
 const base=normalizeCatalogRelease(item);
 let saved={};
 try{saved=JSON.parse(localStorage.getItem(key))||{};}catch{}
 for(const [field,id] of Object.entries(catalogMetadataFields)){
  const value=field==="territories"?base.territories.join(", "):base[field];
  by(id).value=saved[field]??value??"";
 }
 by("catalogRights").checked=saved.authorizationDeclared??base.authorizationDeclared;
 for(const [index,track] of base.tracks.entries()){
  const group=document.createElement("fieldset");
  const legend=document.createElement("legend");
  legend.textContent="Faixa "+(index+1)+(track.title?" · "+track.title:"");
  group.append(legend);
  const inputs={};
  for(const [field,labelText] of [["isrc","ISRC atribuído"],["composer","Compositor"],["explicit","Classificação de conteúdo"]]){
   const id="catalogTrack-"+index+"-"+field;
   const label=document.createElement("label");
   label.htmlFor=id;
   label.textContent=labelText;
   const input=document.createElement(field==="explicit"?"select":"input");
   input.id=id;
   if(field==="explicit")input.append(new Option("Não informada",""),new Option("Sem conteúdo explícito","false"),new Option("Conteúdo explícito","true"));
   input.value=saved.tracks?.[index]?.[field]??track[field]??"";
   inputs[field]=input;
   group.append(label,input);
  }
  trackMetadataInputs.push(inputs);
  catalogTrackMetadata.append(group);
 }
}

function applyCatalogMetadata(meta){
 const edits=Object.fromEntries(Object.entries(catalogMetadataFields).map(([field,id])=>[field,by(id).value.trim()]));
 for(const field of ["label","pline","cline"])if(edits[field])meta[field]=edits[field];
 if(edits.upc){
  if(!validBarcode(edits.upc))throw Error("Confira o UPC/EAN e seu dígito verificador.");
  meta.upc=edits.upc;
 }
 if(edits.year)meta.year=Number(edits.year);
 if(edits.territories)meta.territories=parseTerritories(edits.territories);
 meta.authorizationDeclared=by("catalogRights").checked;
 edits.authorizationDeclared=meta.authorizationDeclared;
 edits.tracks=trackMetadataInputs.map((inputs,index)=>{
  const values=Object.fromEntries(Object.entries(inputs).map(([field,input])=>[field,input.value.trim()]));
  const track=meta.tracks[index];
  if(values.isrc){
   if(!validISRC(values.isrc))throw Error("Confira o ISRC da faixa "+(index+1)+".");
   track.isrc=normalizeISRC(values.isrc);
  }
  if(values.composer)track.composer=values.composer;
  if(values.explicit)track.explicit=values.explicit==="true";
  return values;
 });
 try{localStorage.setItem(catalogEditorKey,JSON.stringify(edits));}catch{}
}

function displayCatalog(){
 const previousSelection=selectCatalog.value;
 selectCatalog.replaceChildren(new Option("Selecione um lançamento",""));
 for(const item of catalogState.items){const r=item.data||{};selectCatalog.append(new Option((r.title||"Sem título")+" — "+(r.artist||"Artista não informado")+(item.source==="local"?" (rascunho local)":""),item.id));}
 const requested=new URLSearchParams(location.search).get("release");
 if(previousSelection&&catalogState.items.some(x=>x.id===previousSelection))selectCatalog.value=previousSelection;
 else if(requested&&catalogState.items.some(x=>x.id===requested))selectCatalog.value=requested;
 else if(catalogState.items.length>=1)selectCatalog.value=catalogState.items[0].id;
 selectCatalog.disabled=!catalogState.user||!catalogState.items.length||autoBusy;
 autoButton.disabled=!selectCatalog.value||autoBusy;
 displayCatalogMetadata();
 by("catalogLogin").hidden=!!catalogState.user;
 const {user,items,loading,cloudError,localError,authError}=catalogState;
 if(authError)autoStatus.textContent="Não foi possível confirmar sua sessão. Abra o painel do artista e tente atualizar o catálogo.";
 else if(!user)autoStatus.textContent="Entre na mesma conta do painel de artista para consultar seu catálogo.";
 else if(items.length)autoStatus.textContent=items.length+" lançamento(s) disponível(is)."+(loading?" Consultando o restante do catálogo…":cloudError?" O catálogo online está indisponível. Exibindo os lançamentos deste navegador.":localError?" Não foi possível consultar os arquivos deste navegador.":" Selecione um para gerar o pacote.");
 else if(loading)autoStatus.textContent="Carregando seus lançamentos…";
 else if(cloudError||localError)autoStatus.textContent="Não foi possível carregar todo o catálogo. Toque em Atualizar catálogo para tentar novamente.";
 else autoStatus.textContent="Nenhum lançamento encontrado nesta conta.";
}
selectCatalog.addEventListener("change",()=>{displayCatalogMetadata();autoButton.disabled=!selectCatalog.value||autoBusy;});
async function audioDuration(file){
 const url=URL.createObjectURL(file),player=document.createElement("audio");player.preload="metadata";
 try{return await new Promise(resolve=>{let done=false;const end=v=>{if(done)return;done=true;clearTimeout(timer);resolve(v);};const timer=setTimeout(()=>end(null),5000);player.onloadedmetadata=()=>end(Number.isFinite(player.duration)?player.duration:null);player.onerror=()=>end(null);player.src=url;});}finally{player.removeAttribute("src");player.load();URL.revokeObjectURL(url);}
}
async function autoAssets(item){
 const files=[],assets={},extra=[];let tags={},platform={};let audio=item.original?.audio,cover=item.original?.cover;
 if(audio&&(!Array.isArray(item.data?.tracks)||item.data.tracks.length<=1)){
  try {tags=readId3Tags(new Uint8Array(await audio.slice(0,2*1024*1024).arrayBuffer()));}catch{}
  if(audio.size&&audio.size<MAX_BYTES&&/\.(wav|flac|mp3)$/i.test(audio.name||"")){
   assets.audio={path:"resources/01-original."+audio.name.split(".").pop().toLowerCase(),name:audio.name,bytes:audio.size};files.push({name:assets.audio.path,file:audio});
   assets.duration=await audioDuration(audio);
  }else extra.push({level:"Erro",message:"Original local disponível, mas vazio, grande demais ou em formato não aceito neste preparador."});
 }
 let coverSource="Arquivo original";
 if(item.data?.audiusTrackId&&(!cover||!assets.duration)){
  try{platform=await catalogSource.recoverAudiusMetadata(item.data);
   if(!cover){cover=await catalogSource.recoverCover(platform);if(cover)coverSource="Audius";}
  }catch{extra.push({level:"Aviso",message:"Não foi possível recuperar os metadados ou a capa publicada do Audius. Nenhum áudio externo foi baixado."});}
 }
 if(cover?.size&&cover.size<=20*1024*1024&&/\.(jpe?g|png)$/i.test(cover.name||"")){
  try{const dims=await coverSize(cover);const ext=cover.name.toLowerCase().endsWith(".png")?"png":"jpg";if(files.reduce((n,f)=>n+f.file.size,0)+cover.size<=MAX_BYTES){assets.cover={...dims,path:"resources/cover."+ext,bytes:cover.size,source:coverSource};files.push({name:assets.cover.path,file:cover});}}catch{}
 }
 return {files,assets,tags,platform,extra};
}
async function generateCatalog(){
 if(autoBusy||!catalogSource||!catalogState.user)return;
 if(!catalogMetadataForm.reportValidity())return;
 const uid=catalogState.user.uid,item=catalogState.items.find(x=>x.id===selectCatalog.value);if(!item)return;
 autoBusy=true;autoButton.disabled=true;selectCatalog.disabled=true;by("download").disabled=true;by("preview").disabled=true;by("certFind").disabled=true;by("catalogRefresh").disabled=true;by("certPanel").hidden=true;by("validationReport").hidden=true;activeCertificate=null;by("autoXML").textContent="";by("autoPreview").hidden=true;
 autoStatus.textContent="Reaproveitando os dados e arquivos disponíveis…";
 try{
  const {files,assets,tags,platform,extra}=await autoAssets(item);
  if(catalogSource.currentUid()!==uid)throw Error("A conta mudou. Entre novamente.");
  const m=normalizeCatalogRelease(item,tags,platform,assets,newCertificateId(),new Date().toISOString());const recipient=get("recipient");
  const recipientDpid=get("recipientDpid");
  if(recipient&&recipient!==YOUTUBE_RECIPIENT.name){m.recipient=recipient;m.recipientDpid=recipientDpid===YOUTUBE_RECIPIENT.dpid?"":recipientDpid;}
  else if(recipientDpid)m.recipientDpid=recipientDpid;
  applyCatalogMetadata(m);
  const xml=buildCatalogDraft(m);if(new DOMParser().parseFromString(xml,"application/xml").querySelector("parsererror"))throw Error("XML inválido sintaticamente.");
  const results=catalogReport(m,extra);
  const record={id:m.id,createdAt:m.created,title:m.title,artist:m.artist,releaseType:m.type,releaseDate:m.date,isrc:m.tracks.map(t=>t.isrc).filter(Boolean).join(", "),upc:m.upc,xml,hash:await sha256(xml),results};
  if(catalogSource.currentUid()!==uid)throw Error("A conta mudou. Entre novamente.");
  let archiveWarning="";try{await storeCertificate(record);}catch{archiveWarning=" Não foi possível guardar o certificado neste navegador.";}
  showCertificate(record);by("autoXML").textContent=xml;by("autoPreview").hidden=false;
  const payload=[{name:"README-TESTE.txt",data:testReadme+"\nOs dados ausentes são listados no certificado. Este pacote pode estar incompleto e não deve ser enviado para uma plataforma."},{name:"metadata.json",data:JSON.stringify(m,null,2)},{name:"rascunho-ern.xml",data:xml},{name:record.id+".pdf",data:certificatePdf(record)}];
  for(const f of files)payload.push({name:f.name,data:new Uint8Array(await f.file.arrayBuffer())});
  if(catalogSource.currentUid()!==uid)throw Error("A conta mudou. Entre novamente.");
  saveFile(new Blob(zipParts(payload),{type:"application/zip"}),"application/zip",record.id+".zip");
  autoStatus.textContent="ZIP e certificado PR gerados. "+results.filter(x=>x.level==="Erro"||x.level==="Pendente").length+" pendência(s) estão no relatório. Nenhuma entrega realizada."+archiveWarning;
  by("certPanel").scrollIntoView({behavior:"smooth",block:"start"});
 }catch(error){autoStatus.textContent=error?.message||"Falha ao preparar o lançamento.";showReport([{level:"Erro",message:autoStatus.textContent}]);}
 finally{autoBusy=false;autoButton.disabled=!selectCatalog.value||!catalogState.user;selectCatalog.disabled=!catalogState.user;by("download").disabled=false;by("preview").disabled=false;by("certFind").disabled=false;by("catalogRefresh").disabled=false;}
}
autoButton.addEventListener("click",generateCatalog);
by("catalogRefresh").addEventListener("click",()=>catalogWatch?.refresh());
import("./catalog-source.js?v=1107893").then(source=>{catalogSource=source;catalogWatch=source.watchCatalog(state=>{if(catalogState.user?.uid!==state.user?.uid){activeCertificate=null;by("certPanel").hidden=true;by("validationReport").hidden=true;by("autoPreview").hidden=true;by("autoXML").textContent="";}catalogState=state;displayCatalog();});}).catch(()=>{autoStatus.textContent="Não foi possível conectar ao cadastro de artistas. Tente novamente com internet ou use o modo manual.";});
