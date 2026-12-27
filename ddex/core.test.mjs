import test from 'node:test';
import assert from 'node:assert/strict';
import {escapeXml,validISRC,validBarcode,parseTerritories,crc32,zipParts,buildDraft} from './core.mjs';
test('valida formatos sem emitir códigos',()=>{
 assert.ok(validISRC('BR-ABC-26-00001'));assert.ok(!validISRC('invalid'));assert.ok(validBarcode('036000291452'));assert.ok(!validBarcode('036000291453'));assert.deepEqual(parseTerritories('br, US, BR'),['BR','US']);assert.throws(()=>parseTerritories('Brasil'));assert.equal(escapeXml('<&'),'&lt;&amp;');
});
test('ZIP tem cabeçalhos, CRC e diretório central',()=>{
 const data=new TextEncoder().encode('123456789');assert.equal(crc32(data),0xcbf43926);const parts=zipParts([{name:'a.txt',data}]);const b=Buffer.concat(parts.map(p=>Buffer.from(p)));assert.equal(b.readUInt32LE(0),0x04034b50);assert.equal(b.readUInt32LE(b.length-22),0x06054b50);assert.equal(b.readUInt32LE(b.length-22+16),44);assert.equal(b.readUInt32LE(14),0xcbf43926);
});
test('rascunho contém seções e arquivos sem XML injection',()=>{
 const m={id:'PR-TEST-1',created:'2026-12-27T00:00:00Z',sender:'Piriquito',senderDpid:'PA-DPIDA-TEST',recipient:'Spotify',recipientDpid:'',title:'A & B',artist:'Artist',label:'Label',type:'Single',upc:'036000291452',genre:'Pop',date:'2027-01-01',year:2026,pline:'Artist',cline:'Artist',territories:['BR'],coverPath:'resources/cover.png',tracks:[{title:'A & B',artist:'Artist',composer:'Composer',isrc:'BRABC2600001',seconds:60,explicit:false,path:'resources/01.mp3'}]};
 const xml=buildDraft(m);assert.match(xml,/A &amp; B/);assert.match(xml,/resources\/01\.mp3/);assert.match(xml,/Official recipient DPID pending/);assert.match(xml,/TestMessage/);assert.match(xml,/<DealList>/);
});