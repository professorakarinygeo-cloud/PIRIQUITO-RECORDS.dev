export function escapeXml(value) {
 return String(value??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[ch]));
}

export function normalizeISRC(value) { return String(value).trim().replace(/[\s-]/g,"").toUpperCase(); }

export function validISRC(value){return /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(normalizeISRC(value));}

export function validBarcode(value) {
 const n=String(value).trim();
 if(!/^(?:\d{12}|\d{13})$/.test(n))return false;
 let sum=0;for(let i=n.length-2,k=0;i>=0;i--,k++)sum+=Number(n[i])*(k%2?1:3);
 return (10-sum%10)%10===Number(n.at(-1));
}

export function parseTerritories(value){
 const v=String(value).trim();if(/^worldwide$/i.test(v))return ["Worldwide"];
 const codes=v.toUpperCase().split(/[\s,;]+/).filter(Boolean);
 if(!codes.length||codes.some(c=>!/^[A-Z]{2}$/.test(c)))throw Error("Use códigos de território de duas letras (ex.: BR, US) ou Worldwide.");
 return [...new Set(codes)];
}

export function normalizeDpid(value) {
 return String(value ?? "").trim().replace(/-/g, "");
}

export function validDpid(value) {
 return /^PADPIDA[a-zA-Z0-9]+$/.test(normalizeDpid(value));
}

export function testRecipientXml(dpid, name) {
 const officialId = validDpid(dpid);
 const id = officialId ? normalizeDpid(dpid) : "PADPIDALocalSchemaTest";
 const party = officialId ? name : "Destinatário fictício (teste local)";
 return `<MessageRecipient><PartyId>${id}</PartyId><PartyName><FullName>${escapeXml(party)}</FullName></PartyName></MessageRecipient>`;
}

export function buildDraft(m) {
 const x=escapeXml, e=(tag,value)=>`<${tag}>${x(value)}</${tag}>`;
 const title=v=>e("DisplayTitleText",v)+`<DisplayTitle>${e("TitleText",v)}</DisplayTitle>`;
 const artist=(name,p)=>e("DisplayArtistName",name)+`<DisplayArtist SequenceNumber="1">${e("ArtistPartyReference",p)}<DisplayArtistRole>MainArtist</DisplayArtistRole></DisplayArtist>`;
 const parties=[m.artist,m.label,...m.tracks.map(t=>t.artist),...m.tracks.map(t=>t.composer)].filter(Boolean);
 const unique=[...new Set(parties)], ref=v=>"P"+(unique.indexOf(v)+1);
 const pline=`<PLine>${e("Year",m.year)}${e("PLineText",m.pline)}</PLine>`;
 const cline=`<CLine>${e("Year",m.year)}${e("CLineText",m.cline)}</CLine>`;
 const label=e("ReleaseLabelReference",ref(m.label));
 const genre=`<Genre>${e("GenreText",m.genre)}</Genre>`;
 const warning=m.tracks.some(t=>t.explicit)?"Explicit":"NotExplicit";
 const party=(name,i)=>`<Party>${e("PartyReference","P"+(i+1))}<PartyName>${e("FullName",name)}</PartyName></Party>`;
 const coverRef="A"+(m.tracks.length+1);
 const resource=(t,i)=>`<SoundRecording>${e("ResourceReference","A"+(i+1))}<Type>MusicalWorkSoundRecording</Type><SoundRecordingEdition><ResourceId>${e("ISRC",t.isrc)}</ResourceId>${pline}<TechnicalDetails>${e("TechnicalResourceDetailsReference","T"+(i+1))}<DeliveryFile><Type>AudioFile</Type><File>${e("URI",t.path)}</File></DeliveryFile></TechnicalDetails></SoundRecordingEdition>${title(t.title)}${artist(t.artist,ref(t.artist))}${t.composer?`<Contributor>${e("ContributorPartyReference",ref(t.composer))}<Role>Composer</Role></Contributor>`:""}${e("Duration","PT"+t.seconds+"S")}${e("ParentalWarningType",t.explicit?"Explicit":"NotExplicit")}</SoundRecording>`;
 const image=`<Image>${e("ResourceReference",coverRef)}<Type>FrontCoverImage</Type><ResourceId><ProprietaryId Namespace="${x(m.senderDpid)}">${x(m.id+"-cover")}</ProprietaryId></ResourceId><TechnicalDetails>${e("TechnicalResourceDetailsReference","T"+(m.tracks.length+1))}<File>${e("URI",m.coverPath)}</File></TechnicalDetails></Image>`;
 const item=(i,r)=>`<ResourceGroupContentItem>${e("SequenceNumber",i)}${e("ReleaseResourceReference",r)}</ResourceGroupContentItem>`;
 const main=`<Release><ReleaseReference>R0</ReleaseReference>${e("ReleaseType",m.type==="Single"?"Single":m.type==="EP"?"EP":"Album")}<ReleaseId>${e("ICPN",m.upc)}</ReleaseId>${title(m.title)}${artist(m.artist,ref(m.artist))}${label}${pline}${cline}${genre}${e("ParentalWarningType",warning)}<ResourceGroup><ResourceGroup ResourceGroupType="ReleaseComponent">${m.tracks.map((_,i)=>item(i+1,"A"+(i+1))).join("")}</ResourceGroup>${item(m.tracks.length+1,coverRef)}</ResourceGroup></Release>`;
 const trackReleases=m.tracks.map((t,i)=>`<TrackRelease>${e("ReleaseReference","R"+(i+1))}<ReleaseId><ProprietaryId Namespace="${x(m.senderDpid)}">${x(t.isrc)}</ProprietaryId></ReleaseId>${e("ReleaseResourceReference","A"+(i+1))}${label}${genre}</TrackRelease>`).join("");
 const deals=["R0",...(m.tracks.length>1?m.tracks.map((_,i)=>"R"+(i+1)):[])].map(r=>`<ReleaseDeal>${e("DealReleaseReference",r)}<Deal><DealTerms>${m.territories.map(t=>e("TerritoryCode",t)).join("")}<ValidityPeriod>${e("StartDateTime",m.date+"T00:00:00")}</ValidityPeriod><CommercialModelType>SubscriptionModel</CommercialModelType><CommercialModelType>AdvertisementSupportedModel</CommercialModelType><UseType>Stream</UseType></DealTerms></Deal></ReleaseDeal>`).join("");
 return `<?xml version="1.0" encoding="UTF-8"?>
<!-- TEST ONLY. Draft; no XSD validation or DSP authorization. Do not deliver. -->
<ern:NewReleaseMessage xmlns:ern="http://ddex.net/xml/ern/43" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://ddex.net/xml/ern/43 http://ddex.net/xml/ern/43/release-notification.xsd" ReleaseProfileVersionId="${m.tracks.length===1&&m.type==="Single"?"SimpleAudioSingle":"Audio"}" AvsVersionId="12" LanguageAndScriptCode="pt">
<MessageHeader>${e("MessageId",m.id)}<MessageSender>${e("PartyId",normalizeDpid(m.senderDpid))}<PartyName>${e("FullName",m.sender)}</PartyName></MessageSender>${testRecipientXml(m.recipientDpid,m.recipient)}${e("MessageCreatedDateTime",m.created)}<MessageControlType>TestMessage</MessageControlType></MessageHeader>
<PartyList>${unique.map(party).join("")}</PartyList>
<ResourceList>${m.tracks.map(resource).join("")}${image}</ResourceList>
<ReleaseList>${main}${trackReleases}</ReleaseList>
<DealList>${deals}</DealList>
</ern:NewReleaseMessage>`;
}

export function crc32(data){
 let c=0xffffffff;
 for(const b of data){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}
 return (c^0xffffffff)>>>0;
}

export function zipParts(files){
 const parts=[],cd=[],enc=new TextEncoder();let offset=0,totalCD=0;
 for(const f of files){
 const name=enc.encode(f.name),data=f.data instanceof Uint8Array?f.data:enc.encode(f.data);
 const crc=crc32(data),h=new Uint8Array(30+name.length),v=new DataView(h.buffer);
 v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);h.set(name,30);
 const d=new Uint8Array(46+name.length),w=new DataView(d.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,name.length,true);w.setUint32(42,offset,true);d.set(name,46);
 parts.push(h,data);cd.push(d);offset+=h.length+data.length;totalCD+=d.length;
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,totalCD,true);v.setUint32(16,offset,true);
 return [...parts,...cd,end];
}