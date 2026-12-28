import {escapeXml,normalizeISRC,validISRC,validBarcode,parseTerritories,normalizeDpid,validDpid,testRecipientXml} from "./core.mjs?v=ern43-validation";
function safeDate(v){if(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}/.test(v))return v.slice(0,10);return "";}
function text(v){return typeof v==="string"?v.trim():"";}
function first(...v){return v.map(text).find(Boolean)||"";}
function goodCode(v){return validISRC(v||"")?normalizeISRC(v):"";}
function goodBarcode(v){return validBarcode(v||"")?text(v):"";}
export function mergeCatalog(cloud,local){
 const map=new Map();
 for(const r of local)if(r?.id)map.set(r.id,{id:r.id,data:r.fields||{},original:r,source:"local"});
 for(const r of cloud)if(r?.id){const prev=map.get(r.id);map.set(r.id,{id:r.id,data:{...(prev?.data||{}),...(r.data||{})},original:prev?.original||null,source:"catalog"});}
 return Array.from(map.values()).sort((a,b)=>String(b.original?.savedAt||b.data.releaseDate||"").localeCompare(String(a.original?.savedAt||a.data.releaseDate||"")));
}
export function normalizeCatalogRelease(item,tags={},platform={},assets={},id,created){
 const r=item.data||{},provided=Array.isArray(r.tracks)&&r.tracks.length?r.tracks:[r];
 const m={id,created,sender:"PIRIQUITO RECORDS INOVA SIMPLES (I.S.)",senderDpid:"PA-DPIDA-2026082305-2",recipient:"Spotify",recipientDpid:text(r.recipientDpid),title:first(r.title),artist:first(r.artist),type:first(r.type),genre:first(r.genre,platform.genre,tags.genre),date:safeDate(r.releaseDate||r.date||platform.release_date),label:first(r.label),upc:goodBarcode(first(r.upc,r.ean,r.barcode,tags.upc)),pline:first(r.pline,r.pLine),cline:first(r.cline,r.cLine),year:Number(r.year)||null,territories:[],authorizationDeclared:r.authorizationDeclared===true,testOnly:true,sourceReleaseId:item.id,source:item.source,cover:assets.cover||null,coverPath:assets.cover?.path||"",tracks:[]};
 try{if(Array.isArray(r.territories))m.territories=parseTerritories(r.territories.join(","));else if(text(r.territories||r.territory))m.territories=parseTerritories(r.territories||r.territory);}catch{}
 m.tracks=provided.map((t,i)=>{const only=i===0&&provided.length===1,tag=only?tags:{},f=only?assets.audio:null,p=only?platform:{};const n=Number(t.seconds||t.duration||p.duration||assets.duration);return {title:first(t.title,m.title),artist:first(t.artist,m.artist),composer:first(t.composer,tag.composer),isrc:goodCode(first(t.isrc,tag.isrc)),seconds:Number.isFinite(n)&&n>0?n:null,explicit:typeof t.explicit==="boolean"?t.explicit:null,path:f?.path||"",sourceName:f?.name||"",bytes:f?.bytes||0};});
 return m;
}
export function catalogReport(m,extra=[]){
 const a=[{level:"OK",message:"XML de rascunho gerado e sintaticamente conferido."},...extra];
 const issue=(condition,message)=>{if(condition)a.push({level:"Erro",message});};
 issue(!m.title||!m.artist,"Título ou artista não informado no cadastro.");
 issue(!m.type||!m.genre||!m.date,"Tipo, gênero ou data não informado.");
 issue(!m.upc,"UPC/EAN ausente ou inválido no registro: nenhum código foi inventado.");
 issue(!m.label,"Selo/gravadora não informado.");
 issue(!m.pline||!m.cline||!m.year,"Titulares e ano dos direitos não informados.");
 issue(!m.territories.length||!m.authorizationDeclared,"Direitos e territórios não confirmados neste registro.");
 issue(!validDpid(m.recipientDpid),"DPID oficial do destinatário ausente ou inválido. O XML usa um destinatário fictício de teste.");
 issue(!m.cover,"Capa original ou cópia autorizada indisponível.");
 if(m.cover){if(m.cover.width!==m.cover.height)issue(true,"Capa não quadrada.");if(m.cover.width<3000||m.cover.height<3000)a.push({level:"Aviso",message:"Capa inferior a 3000 × 3000; confirme os requisitos."});if(m.cover.source==="Audius")a.push({level:"Aviso",message:"Capa reaproveitada da publicação Audius (cópia disponibilizada pela plataforma, não necessariamente o original)."});}
 const seen=new Set();
 m.tracks.forEach((t,i)=>{const p="Faixa "+(i+1)+": ";issue(!t.isrc,p+"ISRC ausente ou inválido no registro/arquivo.");if(t.isrc){issue(seen.has(t.isrc),p+"ISRC duplicado.");seen.add(t.isrc);}issue(!t.composer,p+"compositor não registrado.");issue(!t.seconds,p+"duração não identificada.");issue(t.explicit===null,p+"classificação de conteúdo não registrada.");issue(!t.path,p+"arquivo original indisponível neste dispositivo.");if(/\.mp3$/i.test(t.path))a.push({level:"Aviso",message:p+"MP3: confirme formato exigido pelo parceiro."});});
 issue(m.type!=="Single"&&m.tracks.length<2,"O cadastro anterior contém somente uma faixa; o EP/álbum não está completo.");
 a.push({level:"Pendente",message:"XML de teste incompleto ou não validado por XSD; licença, credenciais, homologação e aprovação do destinatário ainda não confirmadas."});
 return a;
}
export function buildCatalogDraft(m){
 const x=escapeXml,e=(k,v)=>v===null||v===undefined||v===""?"":"<"+k+">"+x(v)+"</"+k+">";
 const title=v=>e("DisplayTitleText",v)+(v?"<DisplayTitle>"+e("TitleText",v)+"</DisplayTitle>":"");
 const label=m.label||"Selo não informado (teste)";
 const parties=[...new Set([m.artist,label,...m.tracks.flatMap(t=>[t.artist,t.composer])].filter(Boolean))];
 const ref=v=>"P"+(parties.indexOf(v)+1);
 const artist=v=>v?e("DisplayArtistName",v)+`<DisplayArtist SequenceNumber="1">${e("ArtistPartyReference",ref(v))}<DisplayArtistRole>MainArtist</DisplayArtistRole></DisplayArtist>`:"";
 const pLine=m.pline&&m.year?`<PLine>${e("Year",m.year)}${e("PLineText",m.pline)}</PLine>`:"";
 const cLine=m.cline&&m.year?`<CLine>${e("Year",m.year)}${e("CLineText",m.cline)}</CLine>`:"";
 const senderDpid=normalizeDpid(m.senderDpid);
 const sourceId=m.sourceReleaseId||m.id;
 const proprietaryId=suffix=>`<ProprietaryId Namespace="PiriquitoRecords-Test">${x(sourceId+suffix)}</ProprietaryId>`;
 const warning=value=>value==null?"Unknown":value?"Explicit":"NotExplicit";
 const releaseWarning=m.tracks.some(t=>t.explicit===true)?"Explicit":m.tracks.every(t=>t.explicit===false)?"NotExplicit":"Unknown";
 const labelRef=e("ReleaseLabelReference",ref(label));
 const genre=`<Genre>${e("GenreText",m.genre||"Não informado")}</Genre>`;
 const audio=m.tracks.map((t,i)=>{
  const number=i+1;
  const id=t.isrc?e("ISRC",t.isrc):proprietaryId("-audio-"+number);
  const file=t.path?`<TechnicalDetails>${e("TechnicalResourceDetailsReference","T"+number)}<DeliveryFile><Type>AudioFile</Type><File>${e("URI",t.path)}</File></DeliveryFile></TechnicalDetails>`:"";
  const contributor=t.composer?`<Contributor>${e("ContributorPartyReference",ref(t.composer))}<Role>Composer</Role></Contributor>`:"";
  return `<SoundRecording>${e("ResourceReference","A"+number)}<Type>MusicalWorkSoundRecording</Type><SoundRecordingEdition><ResourceId>${id}</ResourceId>${pLine}${file}</SoundRecordingEdition>${title(t.title)}${artist(t.artist)}${contributor}${t.seconds?e("Duration","PT"+t.seconds+"S"):""}${e("ParentalWarningType",warning(t.explicit))}</SoundRecording>`;
 }).join("");
 const coverRef="A"+(m.tracks.length+1);
 const cover=m.coverPath?`<Image>${e("ResourceReference",coverRef)}<Type>FrontCoverImage</Type><ResourceId>${proprietaryId("-cover")}</ResourceId><TechnicalDetails>${e("TechnicalResourceDetailsReference","T"+(m.tracks.length+1))}<File>${e("URI",m.coverPath)}</File></TechnicalDetails></Image>`:"";
 const item=(i,r)=>`<ResourceGroupContentItem>${e("SequenceNumber",i)}${e("ReleaseResourceReference",r)}</ResourceGroupContentItem>`;
 const type=({Single:"Single",EP:"EP","Álbum":"Album",Album:"Album"})[m.type]||"";
 const releaseId=m.upc?e("ICPN",m.upc):proprietaryId("-release");
 const trackReleases=m.tracks.map((t,i)=>`<TrackRelease>${e("ReleaseReference","R"+(i+1))}<ReleaseId>${proprietaryId("-track-"+(i+1))}</ReleaseId>${title(t.title)}${e("ReleaseResourceReference","A"+(i+1))}${labelRef}${genre}</TrackRelease>`).join("");
 return `<?xml version="1.0" encoding="UTF-8"?>
<!-- TEST ONLY. Internal identifiers and test recipient when official metadata is unavailable. -->
<ern:NewReleaseMessage xmlns:ern="http://ddex.net/xml/ern/43" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://ddex.net/xml/ern/43 http://ddex.net/xml/ern/43/release-notification.xsd" AvsVersionId="12" LanguageAndScriptCode="pt">
<MessageHeader>${e("MessageId",m.id)}<MessageSender>${e("PartyId",senderDpid)}<PartyName>${e("FullName",m.sender)}</PartyName></MessageSender>${testRecipientXml(m.recipientDpid,m.recipient)}${e("MessageCreatedDateTime",m.created)}<MessageControlType>TestMessage</MessageControlType></MessageHeader>
<PartyList>${parties.map((p,i)=>`<Party>${e("PartyReference","P"+(i+1))}<PartyName>${e("FullName",p)}</PartyName></Party>`).join("")}</PartyList>
<ResourceList>${audio}${cover}</ResourceList>
<ReleaseList><Release><ReleaseReference>R0</ReleaseReference>${e("ReleaseType",type)}<ReleaseId>${releaseId}</ReleaseId>${title(m.title)}${artist(m.artist)}${labelRef}${pLine}${cLine}${genre}${e("OriginalReleaseDate",m.date)}${e("ParentalWarningType",releaseWarning)}<ResourceGroup><ResourceGroup ResourceGroupType="ReleaseComponent">${m.tracks.map((_,i)=>item(i+1,"A"+(i+1))).join("")}</ResourceGroup>${cover?item(m.tracks.length+1,coverRef):""}</ResourceGroup></Release>${trackReleases}</ReleaseList>
<!-- No commercial deals asserted by this automatic draft. -->
</ern:NewReleaseMessage>`;
}
export function readId3Tags(bytes){
 const out={};if(bytes.length<10||String.fromCharCode(...bytes.slice(0,3))!=="ID3"||![3,4].includes(bytes[3])||(bytes[5]&0xc0))return out;
 const sync=(p)=>((bytes[p]&127)<<21)|((bytes[p+1]&127)<<14)|((bytes[p+2]&127)<<7)|(bytes[p+3]&127),end=Math.min(bytes.length,10+sync(6));let pos=10;
 const decode=(b,enc)=>{try{return new TextDecoder(enc===0?"windows-1252":enc===1?"utf-16":enc===2?"utf-16be":"utf-8").decode(b).replace(/\u0000+$/g,"").trim();}catch{return "";}};
 while(pos+10<=end){const id=String.fromCharCode(...bytes.slice(pos,pos+4));if(!/^[A-Z0-9]{4}$/.test(id))break;const len=bytes[3]===4?sync(pos+4):new DataView(bytes.buffer,bytes.byteOffset+pos+4,4).getUint32(0);if(!len||pos+10+len>end)break;const data=bytes.slice(pos+10,pos+10+len);if(bytes[pos+9]===0&&data[0]<=3){const v=decode(data.slice(1),data[0]);if(id==="TSRC")out.isrc=v;else if(id==="TCOM")out.composer=v;else if(id==="TCON")out.genre=v;else if(id==="TXXX"){const [k,...rest]=v.split("\u0000");if(/^(UPC|EAN|BARCODE)$/i.test(k))out.upc=rest.join("").trim();if(/^ISRC$/i.test(k)&&!out.isrc)out.isrc=rest.join("").trim();}}pos+=10+len;}
 return out;
}