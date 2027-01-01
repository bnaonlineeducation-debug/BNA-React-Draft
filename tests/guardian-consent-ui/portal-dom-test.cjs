const {buildSync}=require('esbuild'),{JSDOM,VirtualConsole}=require('jsdom'),assert=require('node:assert/strict'),{webcrypto,createHash}=require('node:crypto');
const bundle=buildSync({entryPoints:['tests/guardian-consent-ui/portal-entry.jsx'],bundle:true,write:false,format:'iife',platform:'browser',jsx:'automatic',loader:{'.css':'empty','.jpg':'dataurl','.png':'dataurl','.svg':'dataurl','.woff2':'dataurl','.otf':'dataurl'},define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].text;
const events=[],errors=[],writes=[];
const classes=[{class_code:'TEST9M',title:'Synthetic Math 9',subject:'Mathematics',grade:'9',status:'active'},{class_code:'TEST9P',title:'Synthetic Physics 9',subject:'Physics',grade:'9',status:'active'}];
const students=[{studentRef:'101',studentAccountId:'SYNTH-MINOR',ageBand:'13-17',consent:null},{studentRef:'102',studentAccountId:'SYNTH-ADULT',ageBand:'adult',consent:null},{studentRef:'103',studentAccountId:'SYNTH-UNKNOWN',ageBand:'unknown',consent:null},{studentRef:'104',studentAccountId:'SYNTH-INELIGIBLE',ageBand:'ineligible',consent:null}];
const dateNow=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),plusDays=n=>new Date(Date.parse(dateNow+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),future=plusDays(20),hash=createHash('sha256').update('synthetic proof bytes').digest('hex');let staleOnce=true;
const v=new VirtualConsole();v.on('jsdomError',e=>errors.push(e.message));const dom=new JSDOM('<!doctype html><div id="root"></div>',{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:v,url:'https://synthetic.invalid/',beforeParse(w){
 w.HTMLElement.prototype.scrollIntoView=function(){};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};Object.defineProperty(w.crypto,'subtle',{value:webcrypto.subtle});
 w.localStorage.setItem('bna_auth_session_v1',JSON.stringify({role:'teacher',accountId:'SYNTH-TEACHER',token:'SYNTH-TOKEN',fullName:'Synthetic Teacher'}));
 w.fetch=async(raw,opts={})=>{const url=new URL(String(raw),w.location.href),p=url.pathname,method=opts.method||'GET',body=opts.body?JSON.parse(opts.body):null;events.push({p,method,body,query:Object.fromEntries(url.searchParams)});
 const response=(data,status=200)=>({ok:status===200,status,headers:{get:()=> 'application/json'},json:async()=>data});
 if(p==='/api/teacher/workspace')return response({classes,roster:[],materials:[],assignments:[],submissions:[],attendance:[],marks:[],quizzes:[],quizAttempts:[]});
 if(p==='/api/teacher-academic/scope')return response({classes:[]});
 if(p==='/api/teacher-tutor-consent/scope')return response({classes:[{classCode:'TEST9M',grade:9,subject:'mathematics'}]});
 if(p==='/api/teacher-tutor-consent/roster'){assert.equal(url.searchParams.get('classCode'),'TEST9M');return response({students:structuredClone(students)})}
 if(p==='/api/teacher-tutor-consent/record'){
  assert.deepEqual(Object.keys(body).sort(),['attestation','classCode','evidenceDate','evidenceRef','evidenceSha256','expectedVersion','expiresAt','studentRef']);
  assert.equal(body.classCode,'TEST9M');assert.equal(body.studentRef,'101');assert.equal(body.attestation,'I VERIFIED THIS STUDENT AGE AND CONSENT');assert.equal(body.evidenceSha256,hash);
  assert.equal(body.evidenceDate,dateNow);assert.equal(body.expiresAt,future);assert.equal(body.evidenceRef,'SYNTHETIC-PROOF-01');
  writes.push({kind:'record',body});const row=students[0];
  if(row.consent&&staleOnce){staleOnce=false;row.consent={...row.consent,version:'b'.repeat(64)};return response({error:'Consent version changed.'},409)}
  assert.equal(body.expectedVersion,row.consent?.version||null);
  row.consent={version:'a'.repeat(64),status:'recorded',ageBand:'13-17',evidenceRef:body.evidenceRef,evidenceDate:body.evidenceDate,expiresAt:body.expiresAt,disclosed:false};return response({consent:structuredClone(row.consent)});
 }
 if(p==='/api/teacher-tutor-consent/revoke'){
  assert.deepEqual(Object.keys(body).sort(),['attestation','classCode','expectedVersion','studentRef']);
  assert.equal(body.classCode,'TEST9M');assert.equal(body.studentRef,'101');assert.equal(body.expectedVersion,'b'.repeat(64));assert.equal(body.attestation,'REVOKE THIS STUDENT CONSENT');writes.push({kind:'revoke',body});students[0].consent.status='revoked';return response({consent:structuredClone(students[0].consent)});
 }
 return response({});
 }
}});
const w=dom.window,d=w.document;w.eval(bundle);const sleep=()=>new Promise(r=>setTimeout(r,30));
async function until(fn,label){for(let i=0;i<120;i++){if(fn())return;await sleep()}throw Error('Missing '+label+' errors='+errors.join(';')+' text='+d.body.textContent.slice(0,1800))}
const review=()=>d.querySelector('.tcr-review'),button=t=>[...review().querySelectorAll('button')].find(b=>b.textContent.trim()===t),row=t=>[...review().querySelectorAll('.tcr-roster-row')].find(b=>b.textContent.includes(t));
function click(el){assert.ok(el);el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}))}
function fill(el,text){Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(el,text);el.dispatchEvent(new w.Event('input',{bubbles:true}));el.dispatchEvent(new w.Event('change',{bubbles:true}))}
const field=name=>review().querySelector('[aria-label="'+name+'"]');
async function enterEvidence(){
 await until(()=>field('Evidence reference'),'evidence form');
 fill(field('Evidence reference'),'SYNTHETIC-PROOF-01');
 fill(field('Consent evidence date'),dateNow);fill(field('Consent expiry date'),future);
 const file=field('Calculate proof hash locally');const bytes=new TextEncoder().encode('synthetic proof bytes');
 Object.defineProperty(file,'files',{configurable:true,value:[{name:'PRIVATE-SYNTHETIC-FILENAME.pdf',size:bytes.length,arrayBuffer:async()=>bytes.buffer}]});
 file.dispatchEvent(new w.Event('change',{bubbles:true}));await until(()=>field('Proof SHA-256').value===hash,'local proof digest');
}
(async()=>{
 await until(()=>[...d.querySelectorAll('button')].some(b=>b.textContent.includes('AI Consent Review')&&!b.disabled),'teacher nav');
 assert.equal(events.filter(e=>e.p.includes('teacher-tutor-consent')).length,0);
 click([...d.querySelectorAll('button')].find(b=>b.textContent.includes('AI Consent Review')&&!b.disabled));
 await until(()=>review()?.querySelectorAll('.tcr-roster-row').length===4,'exact four synthetic pilot records');assert.equal(writes.length,0);assert.equal(review().querySelectorAll('.tcr-card').length,0);
 click(row('SYNTH-UNKNOWN'));await until(()=>review().textContent.includes('Age not verified'),'unknown age blocked');assert.equal(button('Record verified consent'),undefined);
 click(row('SYNTH-INELIGIBLE'));await until(()=>review().textContent.includes('Ineligible age'),'ineligible blocked');assert.equal(button('Record verified consent'),undefined);
 click(row('SYNTH-ADULT'));await until(()=>review().textContent.includes('18+ (student’s own consent required)'),'adult self consent');assert.equal(writes.length,0);
 click(row('SYNTH-MINOR'));await until(()=>review().textContent.includes('13–17 (guardian consent required)'),'minor guardian');click(button('Record verified consent'));
 await until(()=>field('Evidence reference'),'record form');assert.equal(button('Record this student’s verified consent').disabled,true);
 await enterEvidence();assert.equal(writes.length,0);assert.ok(review().textContent.includes('No file or filename was uploaded.'));
 click(review().querySelector('.tcr-attest input'));await until(()=>!button('Record this student’s verified consent').disabled,'attestation and valid dates');
 fill(field('Evidence reference'),'name@example.com');await until(()=>button('Record this student’s verified consent').disabled,'PII reference blocked');
 fill(field('Evidence reference'),'SYNTHETIC-PROOF-01');fill(field('Consent expiry date'),plusDays(366));click(review().querySelector('.tcr-attest input'));assert.equal(button('Record this student’s verified consent').disabled,true);
 fill(field('Consent expiry date'),future);await until(()=>review().querySelector('.tcr-attest input').checked===false,'edit resets attestation');click(review().querySelector('.tcr-attest input'));await until(()=>!button('Record this student’s verified consent').disabled,'valid final evidence');
 click(button('Record this student’s verified consent'));await until(()=>review().textContent.includes('Individual consent evidence recorded'),'record verified');assert.equal(writes.length,1);assert.equal(writes[0].body.expectedVersion,null);
 assert.ok(!JSON.stringify(writes).includes('PRIVATE-SYNTHETIC-FILENAME'));assert.ok(!JSON.stringify(writes).includes('synthetic proof bytes'));
 click(button('Record renewed consent'));await enterEvidence();click(review().querySelector('.tcr-attest input'));await until(()=>!button('Record this student’s verified consent').disabled,'renewal attestation');
 click(button('Record this student’s verified consent'));await until(()=>review().textContent.includes('Consent record changed.'),'stale refresh');assert.equal(writes.length,2);assert.equal(writes[1].body.expectedVersion,'a'.repeat(64));assert.equal(review().querySelectorAll('.tcr-attest').length,0);
 click(button('Revoke consent'));await until(()=>button('Confirm individual revocation'),'revocation form');assert.equal(button('Confirm individual revocation').disabled,true);click(review().querySelector('.tcr-attest input'));await until(()=>!button('Confirm individual revocation').disabled,'revoke attestation');click(button('Confirm individual revocation'));
 await until(()=>review().textContent.includes('Individual consent revoked'),'revocation verified');assert.equal(writes.length,3);
 const physics=[...d.querySelectorAll('button')].find(b=>b.textContent.includes('Synthetic Physics 9'));click(physics);await until(()=>review().textContent.includes('No verified consent-review scope available.'),'cross-class clear');assert.equal(review().querySelectorAll('.tcr-roster-row').length,0);assert.equal(writes.length,3);
 assert.ok(!JSON.stringify({...w.localStorage,...w.sessionStorage}).includes(hash));assert.deepEqual(errors,[]);
 console.log('PASS actual TeacherPortal: exact pilot scope, no automatic consent, server immutable age, adult/minor distinctions, local-only proof hash, validation and attestation reset, exact version record/revoke, stale refresh no retry, no raw bytes/name or persisted evidence, cross-class isolation.');w.close();
})().catch(e=>{console.error(e);w.close();process.exit(1)})
