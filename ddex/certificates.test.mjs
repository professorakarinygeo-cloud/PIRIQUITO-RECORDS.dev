import test from 'node:test';
import assert from 'node:assert/strict';
import {newCertificateId,sha256,certificatePdf,reportForPackage} from './certificates.mjs';
test('números PR numéricos aleatórios',()=>{const ids=new Set(Array.from({length:1000},newCertificateId));assert.equal(ids.size,1000);assert.match([...ids][0],/^PR-\d{24}$/);});
test('erros, pendências, SHA e PDF',async()=>{
 const meta={recipientDpid:'',cover:{width:1000,height:1000},tracks:[{path:'resources/a.mp3'}],date:'2026-12-27'};
 const results=reportForPackage(meta);assert.ok(results.some(x=>x.level==='Erro'&&x.message.includes('DPID')));assert.ok(results.some(x=>x.level==='Pendente'&&x.message.includes('XSD')));
 const xml='<test/>';const hash=await sha256(xml);assert.equal(hash.length,64);assert.notEqual(hash,await sha256('<test2/>'));
 const r={id:newCertificateId(),createdAt:new Date().toISOString(),title:'Título de teste',artist:'Teste',releaseType:'Single',releaseDate:meta.date,isrc:'BRABC2600001',upc:'036000291452',xml,hash,results};
 const pdf=certificatePdf(r);assert.ok(pdf.startsWith('%PDF-1.4'));assert.ok(pdf.includes('%%EOF'));const start=Number(pdf.match(/startxref\n(\d+)/)[1]);assert.equal(pdf.slice(start,start+4),'xref');
});