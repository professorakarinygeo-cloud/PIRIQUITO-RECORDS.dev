import {escapeXml,normalizeISRC,validISRC,validBarcode} from "./core.mjs";
import {newCertificateId,sha256} from "./certificates.mjs";
const str=(x,max=250)=>typeof x==="string"?x.trim().slice(0,max):"";
const tag=(name,v)=>v?"<"+name+">"+escapeXml(v)+"</"+name+">":"";
export async function issueCatalogDraft(release, sender, recipient){
 const id=newCertificateId(),createdAt=new Date().toISOString();
 const title=str(release.title),artist=str(release.artist),genre=str(release.genre),releaseType=str(release.type),releaseDate=str(release.releaseDate,30);
 if(!title||!artist)throw Error("O cadastro não tem título ou artista. Corrija o lançamento original.");
 const isrc=normalizeISRC(str(release.isrc,32)),upc=str(release.upc||release.ean,32);
 const validTrack = validISRC(isrc) && releaseType==="Single";
 const validProduct = validBarcode(upc);
 const report=[
  {level:"OK",message:"Título e artista importados do lançamento cadastrado."},
  {level:"OK",message:"XML de teste criado a partir dos metadados disponíveis."},
  {level:validProduct?"OK":"Erro",message:validProduct?"Formato e dígito verificador UPC/EAN conferidos.":"UPC/EAN não cadastrado ou inválido. Informe um código realmente atribuído antes da distribuição."},
  {level:validTrack?"OK":"Erro",message:validTrack?"Formato do ISRC cadastrado conferido.":"ISRC individual das faixas não cadastrado ou não verificado. Não foi inventado nenhum código."},
  {level:recipient.dpid?"Pendente":"Erro",message:recipient.dpid?"Confirme o DPID oficial do destinatário.":"DPID oficial do destinatário não informado."},
  {level:"Erro",message:"Os arquivos originais de áudio e capa não estão neste pacote de metadados. Não foi necessário reenviá-los para emitir o certificado."},
  {level:"Pendente",message:"Direitos, créditos completos, duração, perfil, condições comerciais e metadados técnicos não confirmados neste fluxo."},
  {level:"Pendente",message:"Rascunho incompleto: validação XSD, homologação e entrega à plataforma não executadas."}
 ];
 if(releaseType!=="Single")report.push({level:"Erro",message:"O cadastro do EP/álbum precisa da lista completa de faixas e seus identificadores."});
 if(!genre)report.push({level:"Aviso",message:"Gênero não disponível no cadastro."});
 if(!releaseDate)report.push({level:"Aviso",message:"Data de lançamento não disponível no cadastro."});
 const titleXml=tag("DisplayTitleText",title)+"<DisplayTitle>"+tag("TitleText",title)+"</DisplayTitle>";
 const artistXml=tag("DisplayArtistName",artist)+"<DisplayArtist><ArtistPartyReference>P1</ArtistPartyReference><DisplayArtistRole>MainArtist</DisplayArtistRole></DisplayArtist>";
 const typeXml=({Single:"Single",EP:"EP","Álbum":"Album"})[releaseType]||"";
 const xml='<?xml version="1.0" encoding="UTF-8"?>\n<!-- Metadata-only draft, TEST ONLY: missing resources and deals; not valid for delivery. -->\n'+
 '<ern:NewReleaseMessage xmlns:ern="http://ddex.net/xml/ern/43" LanguageAndScriptCode="pt">'+
 '<MessageHeader>'+tag("MessageId",id)+'<MessageSender>'+tag("PartyId",sender.dpid)+'<PartyName>'+tag("FullName",sender.name)+'</PartyName></MessageSender>'+
 '<MessageRecipient>'+tag("PartyId",recipient.dpid)+'<PartyName>'+tag("FullName",recipient.name)+'</PartyName></MessageRecipient>'+tag("MessageCreatedDateTime",createdAt)+'<MessageControlType>TestMessage</MessageControlType></MessageHeader>\n'+
 '<PartyList><Party><PartyReference>P1</PartyReference><PartyName>'+tag("FullName",artist)+'</PartyName></Party></PartyList>\n'+
 (validTrack?'<ResourceList><SoundRecording><ResourceReference>A1</ResourceReference><Type>MusicalWorkSoundRecording</Type><SoundRecordingEdition><ResourceId>'+tag("ISRC",isrc)+'</ResourceId></SoundRecordingEdition>'+titleXml+artistXml+'</SoundRecording></ResourceList>\n':'')+
 '<ReleaseList><Release><ReleaseReference>R0</ReleaseReference>'+tag("ReleaseType",typeXml)+(validProduct?'<ReleaseId>'+tag("ICPN",upc)+'</ReleaseId>':'')+titleXml+artistXml+
 (genre?'<Genre>'+tag("GenreText",genre)+'</Genre>':'')+tag("OriginalReleaseDate",releaseDate)+
 (validTrack?'<ResourceGroup><ResourceGroupContentItem><SequenceNumber>1</SequenceNumber><ReleaseResourceReference>A1</ReleaseResourceReference></ResourceGroupContentItem></ResourceGroup>':'')+
 '</Release></ReleaseList>\n</ern:NewReleaseMessage>';
 return {id,createdAt,title,artist,releaseType:releaseType||"Não informado",releaseDate,isrc:validTrack?isrc:"",upc:validProduct?upc:"",xml,hash:await sha256(xml),results:report,mode:"catalog-metadata"};
}
