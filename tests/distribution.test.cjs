const vm=require('node:vm'), assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');
const source=html.slice(html.indexOf('const releaseAttempts ='),html.indexOf('const plaqueForm =')).replace(/async function sendReleaseToAudioCom[\s\S]*?(?=releaseForm.addEventListener\('submit')/,'');
function element(name=''){return {dataset:{platform:name}, textContent:'', checked:false, disabled:false, pressed:'false', children:[], classList:{toggle(){}}, getAttribute(){return this.pressed},setAttribute(k,v){this.pressed=v},querySelector(){return this.label ||= element()},addEventListener(k,fn){this[k]=fn},insertAdjacentHTML(){},replaceChildren(){this.children=[]},append(...xs){this.children.push(...xs)}}}
function setup({audius=false, audioCom=false, result={}, errors={}}={}) {
 const buttons=['Audius','Audio.com'].map(element), wishes=['Spotify','Mirlo'].map(element);
 const els=Object.fromEntries(['releaseSubmit','releaseDraft','releasePlatforms','releaseWishes','releaseCover','releaseSuccess','audioComListed','releaseIsrcCheck','releaseIsrcStatus'].map(x=>[x,element()]));
 const audio={name:'test.mp3',size:100};els.releaseCover.files=[{}];const calls=[],saved=[];
 const form=element();form.reset=()=>form.resetHandler?.();form.addEventListener=(k,fn)=>{if(k==='reset')form.resetHandler=fn;else form[k]=fn};
 const user={uid:'u',email:'x@example.test'};
 const context={document:{querySelector:s=>els[s.slice(1)],querySelectorAll:s=>s.includes('Wishes')?wishes:buttons,createElement:()=>element()},auth:{currentUser:user},audiusUser:audius?{handle:'artist'}:null,audioComSession:audioCom?{uid:'u',token:'token'}:null,audiusStatus:element(),audioComStatus:element(),audiusConnect:element(),audioComConnect:element(),releaseForm:form,MutationObserver:class{observe(){}},onAuthStateChanged(){},releaseAudioInput:{files:[audio]},capturedReleaseFields:()=>({title:'Track',artist:'Artist'}),crypto:require('node:crypto').webcrypto,db:{},doc:()=>({id:'r'}),localReleaseId:()=> 'r',testIsrcSelection:null,rememberRelease:async()=>{},setDoc:async(ref,record)=>saved.push(record),serverTimestamp:()=>0, sendReleaseToAudius:async()=>{calls.push('Audius');if(errors.Audius)throw Error('failed');return result.Audius||{trackId:'a',audiusUserId:'u',url:'https://audius.co/a',message:'created'}},sendReleaseToAudioCom:async()=>{calls.push('Audio.com');if(errors['Audio.com'])throw Error('failed');return result['Audio.com']||{message:'confirmed',url:'https://audio.com/a/audio/b'}}};
 vm.runInNewContext(source,context);
 return {buttons,wishes,els,calls,saved,submit:(draft=false)=>form.submit({preventDefault(){},submitter:els[draft?'releaseDraft':'releaseSubmit']})};
}
(async()=>{
 let t=setup();t.wishes[0].click();await t.submit();assert.equal(t.calls.length,0);assert.equal(t.saved.length,0);assert.match(t.els.releaseSuccess.textContent,/Selecione Audius/);
 t=setup();t.buttons[0].click();await t.submit();assert.equal(t.calls.length,0);assert.match(t.els.releaseSuccess.textContent,/Conecte a conta de Audius/);assert.match(t.buttons[0].label.textContent,/Conecte a conta/);
 t=setup({audius:true,audioCom:true});t.wishes[0].click();await t.submit();assert.deepEqual(t.calls,['Audius','Audio.com']);assert.equal(JSON.stringify(t.saved[0].desiredPlatforms),'["Spotify"]');assert.equal(JSON.stringify(t.saved[0].selectedPlatforms),'["Audius","Audio.com"]');
 t=setup({audius:true,audioCom:true});t.buttons[1].click();await t.submit();assert.deepEqual(t.calls,['Audius']);
 t=setup();t.wishes[0].click();await t.submit(true);assert.equal(t.calls.length,0);assert.match(t.saved[0].status,/não distribuído/);
 t=setup({audioCom:true,result:{'Audio.com':{uncertain:true,message:'pending'}}});await t.submit();assert.equal(t.saved[0].status,'Aguardando confirmação');
 const errors={'Audio.com':true};t=setup({audius:true,audioCom:true,errors});await t.submit();assert.equal(t.saved.length,0);errors['Audio.com']=false;await t.submit();assert.deepEqual(t.calls,['Audius','Audio.com','Audio.com']);assert.equal(t.saved.length,1);
 console.log('7 distribution regression cases passed (mock providers; no publication)');
})().catch(e=>{console.error(e);process.exit(1)});
