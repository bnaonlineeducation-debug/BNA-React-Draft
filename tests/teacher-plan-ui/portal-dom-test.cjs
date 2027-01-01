const {buildSync}=require('esbuild'),{JSDOM,VirtualConsole}=require('jsdom'),assert=require('node:assert/strict');
const bundle=buildSync({entryPoints:['tests/teacher-plan-ui/portal-entry.jsx'],bundle:true,write:false,format:'iife',platform:'browser',jsx:'automatic',loader:{'.css':'empty','.jpg':'dataurl','.png':'dataurl','.svg':'dataurl','.woff2':'dataurl','.otf':'dataurl'},define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].text;
const events=[],errors=[],decisions=[];
const classes=[{class_code:'TEST9M',title:'Synthetic Math 9',subject:'Mathematics',grade:'9',status:'active'},{class_code:'TEST9P',title:'Synthetic Physics 9',subject:'Physics',grade:'9',status:'active'}];
const students=[{studentRef:'101',studentAccountId:'SYNTH-01'},{studentRef:'102',studentAccountId:'SYNTH-02'}];
const intake={availableDays:['Mon','Wed'],minutesPerDay:30,preferredTime:'evening',goals:['exam-preparation']};
const options=['A','B','C'].map((code,i)=>({code,label:['Steady','Focused','Balanced'][i],weeklyMinutes:60,sessions:[{day:'Mon',minutes:30,activity:'Review concept',preferredTime:'evening'}],note:'Synthetic plan '+code,focusSloCodes:[]}));
const makeState=(v,opts={})=>({classCode:'TEST9M',intake,pending:{version:v.repeat(64),status:'pending',options,intake},active:null,optedOut:false,progress:{status:'insufficient_evidence',slo:[],gaps:[]},checkIn:{eventId:'synthetic-check',kind:'support',prompt:'Optional help',hasResponse:true,response:{category:'schedule',note:'Synthetic private check-in note'}},...opts});
const states={'101':makeState('a'),'102':makeState('c',{optedOut:true,pending:null,checkIn:null})};let staleOnce=true;
const v=new VirtualConsole();v.on('jsdomError',e=>errors.push(e.message));const dom=new JSDOM('<!doctype html><div id="root"></div>',{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:v,url:'https://synthetic.invalid/',beforeParse(w){
 w.HTMLElement.prototype.scrollIntoView=function(){};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.confirm=()=>true;
 w.localStorage.setItem('bna_auth_session_v1',JSON.stringify({role:'teacher',accountId:'SYNTH-TEACHER',token:'SYNTH-TOKEN',fullName:'Synthetic Teacher'}));
 w.fetch=async(raw,opts={})=>{const url=new URL(String(raw),w.location.href),p=url.pathname,method=opts.method||'GET',body=opts.body?JSON.parse(opts.body):null;events.push({p,method,body,query:Object.fromEntries(url.searchParams)});
 const response=(data,status=200)=>({ok:status===200,status,headers:{get:()=> 'application/json'},json:async()=>data});
 if(p==='/api/teacher/workspace')return response({classes,roster:[],materials:[],assignments:[],submissions:[],attendance:[],marks:[],quizzes:[],quizAttempts:[]});
 if(p==='/api/teacher-academic/scope')return response({classes:[]});
 if(p==='/api/teacher-learning-plan/scope')return response({classCode:url.searchParams.get('classCode'),students:url.searchParams.get('classCode')==='TEST9M'?students:[]});
 if(p==='/api/teacher-learning-plan/state'){const ref=url.searchParams.get('studentRef');assert.ok(states[ref]);assert.equal(url.searchParams.get('classCode'),'TEST9M');return response(structuredClone(states[ref]))}
 if(p==='/api/teacher-learning-plan/decision'){
  assert.deepEqual(Object.keys(body).sort(),['attested','classCode','decision','selectedCode','studentRef','teacherFeedback','version']);
  assert.equal(body.classCode,'TEST9M');assert.equal(body.studentRef,'101');assert.equal(body.attested,true);assert.ok(!JSON.stringify(body).includes('Synthetic private check-in note'));
  decisions.push(body);if(staleOnce){staleOnce=false;assert.equal(body.version,'a'.repeat(64));states['101']=makeState('b');return response({error:'Plan changed.'},409)}
  const s=states['101'];assert.equal(body.version,s.pending.version);
  const review={...s.pending,status:body.decision==='approve'?'active':'rejected',selectedCode:body.selectedCode,teacherFeedback:body.teacherFeedback};states['101']={...s,pending:null,active:body.decision==='approve'?review:s.active,review};return response({classCode:'TEST9M',review});
 }
 return response({});
 }
}});
const w=dom.window,d=w.document;w.eval(bundle);const sleep=()=>new Promise(r=>setTimeout(r,30));
async function until(fn,label){for(let i=0;i<100;i++){if(fn())return;await sleep()}throw Error('Missing '+label+' errors='+errors.join(';')+' text='+d.body.textContent.slice(0,1800))}
const review=()=>d.querySelector('.tlp-review'),button=t=>[...review().querySelectorAll('button')].find(b=>b.textContent.trim()===t);
function click(el){assert.ok(el);el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}))}
function select(el,val){el.value=val;el.dispatchEvent(new w.Event('change',{bubbles:true}))}
function fill(el,text){Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(el,text);el.dispatchEvent(new w.Event('input',{bubbles:true}))}
(async()=>{
 await until(()=>[...d.querySelectorAll('button')].some(b=>b.textContent.includes('Learning Plan Review')&&!b.disabled),'teacher nav');
 assert.equal(events.filter(e=>e.p.includes('teacher-learning-plan')).length,0);
 const nav=[...d.querySelectorAll('button')].find(b=>b.textContent.includes('Learning Plan Review')&&!b.disabled);click(nav);
 await until(()=>review()?.querySelectorAll('select option').length===3,'verified roster');
 assert.equal(events.filter(e=>e.p.endsWith('/state')).length,0);assert.equal(decisions.length,0);
 select(review().querySelector('select'),'101');await until(()=>review().textContent.includes('Proposed plans A'),'student selected');
 assert.equal(review().querySelectorAll('.tlp-option').length,3);assert.ok(!review().textContent.includes('Synthetic private check-in note'));
 click(button('View private note'));await until(()=>review().textContent.includes('Synthetic private check-in note'),'deliberate private note');
 click(review().querySelectorAll('.tlp-choice input')[1]);await until(()=>button('Approve Plan B'),'option B');
 assert.equal(button('Approve Plan B').disabled,true);assert.equal(decisions.length,0);
 click(review().querySelector('.tlp-attest input'));await until(()=>!button('Approve Plan B').disabled,'attested B');
 click(review().querySelectorAll('.tlp-choice input')[2]);await until(()=>button('Approve Plan C'),'changed option');assert.equal(button('Approve Plan C').disabled,true);
 click(review().querySelector('.tlp-attest input'));await until(()=>!button('Approve Plan C').disabled,'attested C');
 click(button('Approve Plan C'));await until(()=>review().textContent.includes('Plan changed since review'),'stale refresh');
 await until(()=>review().textContent.includes('b'.repeat(64)),'new exact version');assert.equal(decisions.length,1);assert.equal(review().querySelector('.tlp-attest input').checked,false);
 assert.equal(review().querySelectorAll('.tlp-choice input:checked').length,0);
 click(review().querySelectorAll('.tlp-choice input')[1]);click(review().querySelector('.tlp-attest input'));await until(()=>!button('Approve Plan B').disabled,'new attestation');
 fill(review().querySelector('textarea'),'Academic revision feedback');await until(()=>button('Approve Plan B').disabled,'feedback invalidates attestation');
 click(review().querySelector('.tlp-attest input'));click(button('Approve Plan B'));
 await until(()=>review().textContent.includes('Current approved plan'),'approval confirmed');
 assert.equal(decisions.length,2);assert.deepEqual(decisions[1],{classCode:'TEST9M',studentRef:'101',version:'b'.repeat(64),decision:'approve',selectedCode:'B',attested:true,teacherFeedback:'Academic revision feedback'});
 assert.equal(review().querySelectorAll('.tlp-pending').length,0);
 select(review().querySelector('select'),'102');await until(()=>review().textContent.includes('Student opted out'),'opt-out');
 assert.ok(!review().textContent.includes('Synthetic private check-in note'));assert.equal(review().querySelectorAll('.tlp-pending').length,0);
 assert.equal(decisions.length,2);
 // New pending version: request revision via exact reject, null option, explicit feedback and attestation.
 states['101']={...makeState('d'),active:states['101'].active};
 select(review().querySelector('select'),'101');await until(()=>review().textContent.includes('d'.repeat(64)),'fresh proposal');
 click(review().querySelector('input[name="teacher-plan-decision"][value="revision"]'));await until(()=>button('Request revision'),'revision mode');
 click(review().querySelector('.tlp-attest input'));assert.equal(button('Request revision').disabled,true);
 fill(review().querySelector('textarea'),'Please propose shorter sessions');await until(()=>review().querySelector('.tlp-attest input').checked===false,'feedback resets attestation');
 click(review().querySelector('.tlp-attest input'));await until(()=>!button('Request revision').disabled,'revision attested');
 click(button('Request revision'));await until(()=>review().textContent.includes('Revision requested; pending plan rejected.'),'revision result');
 assert.deepEqual(decisions[2],{classCode:'TEST9M',studentRef:'101',version:'d'.repeat(64),decision:'reject',selectedCode:null,attested:true,teacherFeedback:'Revision requested: Please propose shorter sessions'});
 assert.ok(review().textContent.includes('Current approved plan'));assert.equal(decisions.length,3);
 // Explicit decline remains a distinct UI action, with no selected option.
 states['101']={...makeState('e'),active:states['101'].active};click(button('Refresh review'));
 await until(()=>review().textContent.includes('e'.repeat(64)),'fresh decline proposal');
 click(review().querySelector('input[name="teacher-plan-decision"][value="decline"]'));
 await until(()=>button('Decline exact pending plan'),'decline mode');assert.equal(button('Decline exact pending plan').disabled,true);
 click(review().querySelector('.tlp-attest input'));await until(()=>!button('Decline exact pending plan').disabled,'decline attested');
 click(button('Decline exact pending plan'));await until(()=>review().textContent.includes('Pending plan declined.'),'decline result');
 assert.deepEqual(decisions[3],{classCode:'TEST9M',studentRef:'101',version:'e'.repeat(64),decision:'reject',selectedCode:null,attested:true,teacherFeedback:null});
 assert.ok(review().textContent.includes('Current approved plan'));
 // Switching to another assigned class must clear previous student and evidence. No pilot roster means no state/decision.
 const physics=[...d.querySelectorAll('button')].find(b=>b.textContent.includes('Synthetic Physics 9'));assert.ok(physics);click(physics);
 await until(()=>review().textContent.includes('No assigned students are enabled'),'class-switch empty scope');
 assert.equal(review().querySelectorAll('.tlp-option').length,0);assert.ok(!review().textContent.includes('Synthetic private check-in note'));
 assert.equal(decisions.length,4);
 assert.ok(!JSON.stringify({...w.localStorage,...w.sessionStorage}).includes('Synthetic private check-in note'));
 assert.deepEqual(errors,[]);console.log('PASS actual TeacherPortal: no automatic review, scoped roster, note deliberate, exact version/option/feedback attestation, 409 one attempt + refresh, active plan preserved on revision, opt-out blocked, no sensitive payload/local persistence.');
 w.close();
})().catch(e=>{console.error(e);w.close();process.exit(1)})
