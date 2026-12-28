const assert=require('node:assert/strict');
const handler=require('../api/audiocom.js');
const origin='https://piriquitorecords.pp.ua';
const request={headers:{origin,authorization:'Bearer sample-token'},method:'POST',body:{action:'upload',data:'YQ==',title:'Test',name:'test.mp3'}};
async function run(request, outcomes){
 const calls=[];const original=global.fetch;let status=200,body;
 global.fetch=async(url,opts)=>{calls.push([String(url),opts.method]);const result=outcomes.shift();if(!result)throw Error('Unexpected fetch');return result};
 const response={setHeader(){},status(n){status=n;return this},json(value){body=value;return this},end(){return this}};
 try{await handler(request,response);return {calls,status,body}}finally{global.fetch=original}
}
const created=()=>({ok:true,json:async()=>({url:'https://storage.example.test/upload',success:'/confirm',fail:'/fail',audio:{username:'artist',slug:'track'}})});
(async()=>{
 let r=await run({...request,headers:{origin}},[]);assert.equal(r.status,401);assert.equal(r.calls.length,0);
 r=await run(request,[created(),{ok:true},{ok:true}]);assert.equal(r.body.confirmed,true);assert.equal(r.calls.length,3);assert.deepEqual(r.calls.map(x=>x[1]),['POST','PUT','POST']);
 r=await run(request,[created(),{ok:true},{ok:false}]);assert.equal(r.status,502);assert.equal(r.body.confirmed,undefined);assert.match(r.body.message,/confirmação falhou/);
 r=await run(request,[created(),{ok:false},{ok:true}]);assert.equal(r.status,502);assert.equal(r.body.confirmed,undefined);assert.equal(r.calls[2][1],'DELETE');
 console.log('4 Audio.com API regression cases passed (mock network; no publication)');
})().catch(e=>{console.error(e);process.exit(1)});
