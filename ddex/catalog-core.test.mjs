import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeCatalog,normalizeCatalogRelease,catalogReport,buildCatalogDraft,readId3Tags} from './catalog-core.mjs';
test('combina registros do próprio catálogo com arquivos originais locais',()=>{
 const [r]=mergeCatalog([{id:"abc",data:{title:"Cloud",artist:"Piriquito",releaseDate:"2026-12-27",type:"Single"}}],[{id:"abc",fields:{title:"Local",isrc:"BRABC2600001"},audio:{name:"song.mp3"},cover:{name:"cover.png"}}]);
 assert.equal(r.data.title,"Cloud");assert.equal(r.data.isrc,"BRABC2600001");assert.equal(r.original.cover.name,"cover.png");assert.equal(r.source,"catalog");
});
test('não inventa códigos nem direitos em lançamento antigo incompleto',()=>{
 const r={id:"abc",data:{title:"A & B",artist:"Piriquito",type:"Single"},source:"catalog"};
 const m=normalizeCatalogRelease(r,{}, {},{}, "PR-123","2026-12-27T00:00:00Z");
 assert.equal(m.upc,"");assert.equal(m.tracks[0].isrc,"");assert.equal(m.authorizationDeclared,false);assert.equal(m.cover,null);
 const xml=buildCatalogDraft(m);assert.match(xml,/A &amp; B/);assert.doesNotMatch(xml,/<ISRC>|<ICPN>|<DealList>|<Image>/);assert.ok(catalogReport(m).some(x=>x.message.includes("ISRC ausente")));
});
test('reusa códigos de metadados e recursos quando disponíveis',()=>{
 const m=normalizeCatalogRelease({id:"abc",source:"local",data:{title:"X",artist:"Y",type:"Single",genre:"Pop",releaseDate:"2026-12-27"}},{isrc:"BR-ABC-26-00001",upc:"036000291452",composer:"Y"}, {},{duration:12,audio:{path:"resources/01-original.mp3",bytes:123,name:"song.mp3"},cover:{path:"resources/cover.jpg",width:1000,height:1000}}, "PR-123","2026-12-27T00:00:00Z");
 assert.equal(m.upc,"036000291452");assert.equal(m.tracks[0].isrc,"BRABC2600001");assert.equal(m.tracks[0].seconds,12);assert.match(buildCatalogDraft(m),/resources\/cover.jpg/);
});
test('extrai ISRC do ID3v2.3 sem gerar código',()=>{
 const payload=Buffer.concat([Buffer.from([0]),Buffer.from("BRABC2600001")]);const frame=Buffer.alloc(10);frame.write("TSRC");frame.writeUInt32BE(payload.length,4);
 const header=Buffer.from([73,68,51,3,0,0,0,0,0,frame.length+payload.length]);
 assert.deepEqual(readId3Tags(new Uint8Array(Buffer.concat([header,frame,payload]))),{isrc:"BRABC2600001"});assert.deepEqual(readId3Tags(new Uint8Array([0,1,2])),{});
});