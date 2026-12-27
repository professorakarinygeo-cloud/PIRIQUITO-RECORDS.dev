export function newCertificateId() {
  let digits = '';
  while (digits.length < 24) {
    for (const n of crypto.getRandomValues(new Uint8Array(32))) {
      if (n < 250) digits += n % 10;
      if (digits.length === 24) break;
    }
  }
  return 'PR-' + digits;
}
export async function sha256(text) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
}
function wrap(text, width=80) {
  const lines=[]; let line='';
  for (const word of String(text).split(/\s+/)) {
    if (line && line.length+word.length+1>width) { lines.push(line);line=''; }
    if (word.length>width) { if(line){lines.push(line);line='';} for(let i=0;i<word.length;i+=width) lines.push(word.slice(i,i+width)); }
    else line+=(line?' ':'')+word;
  }
  if(line) lines.push(line);
  return lines;
}
function pdfHex(text) {
  return Array.from(String(text).replace(/[–—]/g,'-').replace(/…/g,'...').replace(/[‘’]/g,"'").replace(/[“”]/g,'"'), c=>(c.charCodeAt(0)<=255?c.charCodeAt(0):63).toString(16).padStart(2,'0')).join('');
}
export function certificatePdf(r) {
  const lines = [
    'CERTIFICADO INTERNO DE GERAÇÃO DDEX',
    r.id,
    'Emissão: '+new Date(r.createdAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}),
    'Lançamento: '+(r.title||'(sem título)'),
    'Artista: '+(r.artist||'(não informado)'),
    'Tipo: '+r.releaseType+' | Data: '+(r.releaseDate||'não informada'),
    'ISRC: '+(r.isrc||'não informado')+' | UPC/EAN: '+(r.upc||'não informado'),
    'Status: RASCUNHO XML GERADO - ENTREGA NÃO VALIDADA',
    'SHA-256 do XML: '+r.hash,
    'RELATÓRIO DE PRÉ-VALIDAÇÃO',
    ...r.results.map(x=>x.level.toUpperCase()+': '+x.message),
    'Certificado interno da Piriquito Records. Não é certificação oficial da DDEX, aprovação de plataforma ou prova de distribuição. O XML é de teste, sem validação XSD.'
  ].flatMap(s=>wrap(s));
  const pages=[]; for(let i=0;i<lines.length;i+=35)pages.push(lines.slice(i,i+35));
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  const kids=[];
  pages.forEach((rows,i)=>{
    const page=objects.length+1, stream=page+1;kids.push(page+' 0 R');
    const data='0.12 0.09 0.20 rg 0 745 595 97 re f\nBT /F1 21 Tf 1 1 1 rg 42 795 Td <'+pdfHex('PIRIQUITO RECORDS')+'> Tj ET\nBT /F1 10 Tf 1 1 1 rg 42 768 Td <'+pdfHex('RELATÓRIO DE GERAÇÃO | '+r.id)+'> Tj ET\nBT /F1 10 Tf 0.13 0.12 0.18 rg 42 717 Td 18 TL\n'+rows.map(s=>'<'+pdfHex(s)+'> Tj T*').join('\n')+'\nET\nBT /F1 9 Tf 0.4 0.4 0.4 rg 42 34 Td <'+pdfHex('Piriquito Records | Página '+(i+1)+' de '+pages.length)+'> Tj ET\n';
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+stream+' 0 R >>','<< /Length '+data.length+' >>\nstream\n'+data+'endstream');
  });
  objects[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>';
  let pdf='%PDF-1.4\n', offsets=[0];
  objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
  const start=pdf.length;
  pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
  return pdf;
}

export function reportForPackage(m) {
 const results=[{level:'OK',message:'XML gerado e verificado quanto à formação sintática.'},
 {level:'OK',message:'ISRC(s) com formato conferido, sem duplicatas no pacote.'},
 {level:'OK',message:'UPC/EAN com dígito verificador conferido.'},
 {level:'OK',message:'Arquivos presentes e capa quadrada; créditos e metadados básicos preenchidos.'},
 {level:'OK',message:'Autorização declarada pelo usuário; não verificada externamente.'}];
 if(!m.recipientDpid)results.push({level:'Erro',message:'DPID oficial do destinatário ausente. Solicite ao parceiro antes da entrega.'});
 else results.push({level:'Pendente',message:'Confirme o DPID do destinatário no cadastro oficial.'});
 if(m.cover.width<3000||m.cover.height<3000)results.push({level:'Aviso',message:'Capa inferior a 3000 x 3000 px; confira a exigência do parceiro.'});
 if(m.tracks.some(t=>/\.mp3$/i.test(t.path)))results.push({level:'Aviso',message:'Há faixa em MP3. Confirme o formato e qualidade exigidos pelo parceiro.'});
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
 if(m.date<today)results.push({level:'Aviso',message:'Data anterior a hoje: confirme se é catálogo anterior ou ajuste a data.'});
 results.push({level:'Pendente',message:'Validação XSD e regras do perfil ERN não executadas. O XML é um rascunho de teste.'},
 {level:'Pendente',message:'Confirmar atribuição dos códigos e DPIDs, direitos e territórios, requisitos técnicos e licença de implementação.'},
 {level:'Pendente',message:'Credenciais, transporte, homologação e aceitação pelo destinatário não confirmados. Nenhuma entrega realizada.'});
 return results;
}
function openArchive(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('pr-ddex-certificates',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('certificates',{keyPath:'id'});
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  req.onblocked=()=>reject(new Error('Banco local bloqueado'));
 });
}
export async function storeCertificate(record){
 const db=await openArchive();
 try{await new Promise((resolve,reject)=>{
  const tx=db.transaction('certificates','readwrite');
  tx.objectStore('certificates').add(record);
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
 });}finally{db.close();}
}
export async function findCertificate(id){
 const db=await openArchive();
 try{return await new Promise((resolve,reject)=>{
  const req=db.transaction('certificates','readonly').objectStore('certificates').get(id);
  req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);
 });}finally{db.close();}
}
