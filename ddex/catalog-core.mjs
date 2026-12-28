import {escapeXml,normalizeISRC,validISRC,validBarcode,parseTerritories} from "./core.mjs?v=ern43-schema";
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
 issue(!m.recipientDpid,"DPID oficial do destinatário não informado.");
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
 const parties=[...new Set([m.artist,m.label,...m.tracks.flatMap(t=>[t.artist,t.composer])].filter(Boolean))],ref=v=>"P"+(parties.indexOf(v)+1);
 const artist=v=>v?e("DisplayArtistName",v)+"<DisplayArtist SequenceNumber=\"1\">"+e("ArtistPartyReference",ref(v))+"<DisplayArtistRole>MainArtist</DisplayArtistRole></DisplayArtist>":"";
 const pLine=m.pline&&m.year?"<PLine>"+e("Year",m.year)+e("PLineText",m.pline)+"</PLine>":"",cLine=m.cline&&m.year?"<CLine>"+e("Year",m.year)+e("CLineText",m.cline)+"</CLine>":"";
 const a=m.tracks.map((t,i)=>"<SoundRecording>"+e("ResourceReference","A"+(i+1))+"<Type>MusicalWorkSoundRecording</Type><SoundRecordingEdition>"+(t.isrc?"<ResourceId>"+e("ISRC",t.isrc)+"</ResourceId>":"")+pLine+(t.path?"<TechnicalDetails>"+e("TechnicalResourceDetailsReference","T"+(i+1))+"<File>"+e("URI",t.path)+"</File></TechnicalDetails>":"")+"</SoundRecordingEdition>"+title(t.title)+artist(t.artist)+(t.composer?"<Contributor>"+e("ContributorPartyReference",ref(t.composer))+"<Role>Composer</Role></Contributor>":"")+(t.seconds?e("Duration","PT"+t.seconds+"S"):"")+(t.explicit===null?"":e("ParentalWarningType",t.explicit?"Explicit":"NotExplicit"))+"</SoundRecording>").join("");
 const coverRef="A"+(m.tracks.length+1),cover=m.coverPath?"<Image>"+e("ResourceReference",coverRef)+"<Type>FrontCoverImage</Type><ResourceId><ProprietaryId Namespace=\""+x(m.senderDpid)+"\">"+x(m.id+"-cover")+"</ProprietaryId></ResourceId><TechnicalDetails>"+e("TechnicalResourceDetailsReference","T"+(m.tracks.length+1))+"<File>"+e("URI",m.coverPath)+"</File></TechnicalDetails></Image>":"";
 const item=(i,r)=>"<ResourceGroupContentItem>"+e("SequenceNumber",i)+e("ReleaseResourceReference",r)+"</ResourceGroupContentItem>";
 const type=({Single:"Single",EP:"EP","Álbum":"Album",Album:"Album"})[m.type]||"";
 return '<?xml version="1.0" encoding="UTF-8"?>\n<!-- TEST ONLY: partial ERN-shaped draft. Missing data deliberately omitted. No production delivery. -->\n<ern:NewReleaseMessage xmlns:ern="http://ddex.net/xml/ern/43" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://ddex.net/xml/ern/43 http://ddex.net/xml/ern/43/release-notification.xsd" LanguageAndScriptCode="pt">\n<MessageHeader>'+e("MessageId",m.id)+"<MessageSender>"+e("PartyId",m.senderDpid)+"<PartyName>"+e("FullName",m.sender)+"</PartyName></MessageSender><MessageRecipient>"+e("PartyId",m.recipientDpid)+"<PartyName>"+e("FullName",m.recipient)+"</PartyName></MessageRecipient>"+e("MessageCreatedDateTime",m.created)+"<MessageControlType>TestMessage</MessageControlType></MessageHeader>\n<PartyList>"+parties.map((p,i)=>"<Party>"+e("PartyReference","P"+(i+1))+"<PartyName>"+e("FullName",p)+"</PartyName></Party>").join("")+"</PartyList>\n<ResourceList>"+a+cover+"</ResourceList>\n<ReleaseList><Release><ReleaseReference>R0</ReleaseReference>"+e("ReleaseType",type)+(m.upc?"<ReleaseId>"+e("ICPN",m.upc)+"</ReleaseId>":"")+title(m.title)+artist(m.artist)+(m.label?e("ReleaseLabelReference",ref(m.label)):"")+pLine+cLine+(m.genre?"<Genre>"+e("GenreText",m.genre)+"</Genre>":"")+e("OriginalReleaseDate",m.date)+"<ResourceGroup><ResourceGroup>"+m.tracks.map((_,i)=>item(i+1,"A"+(i+1))).join("")+"</ResourceGroup>"+(cover?item(m.tracks.length+1,coverRef):"")+"</ResourceGroup></Release></ReleaseList>\n<!-- No commercial deals asserted by this automatic draft. -->\n</ern:NewReleaseMessage>";
}
export function readId3Tags(bytes){
 const out={};if(bytes.length<10||String.fromCharCode(...bytes.slice(0,3))!=="ID3"||![3,4].includes(bytes[3])||(bytes[5]&0xc0))return out;
 const sync=(p)=>((bytes[p]&127)<<21)|((bytes[p+1]&127)<<14)|((bytes[p+2]&127)<<7)|(bytes[p+3]&127),end=Math.min(bytes.length,10+sync(6));let pos=10;
 const decode=(b,enc)=>{try{return new TextDecoder(enc===0?"windows-1252":enc===1?"utf-16":enc===2?"utf-16be":"utf-8").decode(b).replace(/\u0000+$/g,"").trim();}catch{return "";}};
 while(pos+10<=end){const id=String.fromCharCode(...bytes.slice(pos,pos+4));if(!/^[A-Z0-9]{4}$/.test(id))break;const len=bytes[3]===4?sync(pos+4):new DataView(bytes.buffer,bytes.byteOffset+pos+4,4).getUint32(0);if(!len||pos+10+len>end)break;const data=bytes.slice(pos+10,pos+10+len);if(bytes[pos+9]===0&&data[0]<=3){const v=decode(data.slice(1),data[0]);if(id==="TSRC")out.isrc=v;else if(id==="TCOM")out.composer=v;else if(id==="TCON")out.genre=v;else if(id==="TXXX"){const [k,...rest]=v.split("\u0000");if(/^(UPC|EAN|BARCODE)$/i.test(k))out.upc=rest.join("").trim();if(/^ISRC$/i.test(k)&&!out.isrc)out.isrc=rest.join("").trim();}}pos+=10+len;}
 return out;
}