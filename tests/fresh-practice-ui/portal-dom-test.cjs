const {buildSync}=require('esbuild'),{JSDOM,VirtualConsole}=require('jsdom'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const bundle=buildSync({entryPoints:['tests/fresh-practice-ui/portal-entry.jsx'],bundle:true,write:false,format:'iife',platform:'browser',jsx:'automatic',loader:{'.css':'empty','.jpg':'dataurl','.png':'dataurl','.svg':'dataurl','.woff2':'dataurl','.otf':'dataurl'},define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].text;
const events=[],errors=[],creates=[],reviews=[],candidates=[];let generationFail=true,reviewStale=true;
const classes=[{class_code:'TEST9M',title:'Synthetic Math 9',subject:'Mathematics',grade:'9',status:'active'},{class_code:'TEST9P',title:'Synthetic Physics 9',subject:'Physics',grade:'9',status:'active'}];
function candidate(version,kind='mcq',count=1){
 const items=Array.from({length:count},(_,i)=>({id:String(i+1).repeat(64),kind,stem:'Synthetic practice '+(i+1)+': simplify 3² × 3³.',options:kind==='mcq'?['3⁵','3⁶','6⁵','9⁵']:[],fingerprint:'d'.repeat(64)}));
 const keys=items.map(item=>({id:item.id,answerIndex:kind==='mcq'?0:null,answer:'3⁵',explanation:'Synthetic key: add exponents 2 + 3 = 5.'}));
 return{draft:{version:version.repeat(64),scope:{classCode:'TEST9M',grade:9,subject:'mathematics'},origin:'ai-generated-practice',request:{sloCode:'1.5.1',kind,difficulty:'medium',count},source:{sloCode:'1.5.1',skillLabel:'Synthetic exponent skill label',sourcePage:10},items,keys,studentReleased:false,masteryEligible:false,status:'pending-teacher-review'},reviewStatus:'pending-teacher-review'}
}
const v=new VirtualConsole();v.on('jsdomError',e=>errors.push(e.message));const dom=new JSDOM('<!doctype html><div id="root"></div>',{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:v,url:'https://synthetic.invalid/',beforeParse(w){
 w.HTMLElement.prototype.scrollIntoView=function(){};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};Object.defineProperty(w.crypto,'randomUUID',{value:randomUUID});
 w.localStorage.setItem('bna_auth_session_v1',JSON.stringify({role:'teacher',accountId:'SYNTH-TEACHER',token:'SYNTH-TOKEN',fullName:'Synthetic Teacher'}));
 w.fetch=async(raw,opts={})=>{const url=new URL(String(raw),w.location.href),p=url.pathname,method=opts.method||'GET',body=opts.body?JSON.parse(opts.body):null;events.push({p,method,body,query:Object.fromEntries(url.searchParams)});
 const response=(data,status=200)=>({ok:status>=200&&status<300,status,headers:{get:()=> 'application/json'},json:async()=>data});
 if(p==='/api/teacher/workspace')return response({classes,roster:[],materials:[],assignments:[],submissions:[],attendance:[],marks:[],quizzes:[],quizAttempts:[]});
 if(p==='/api/teacher-academic/scope')return response({classes:[]});
 if(p==='/api/teacher-generated-practice/scope'){if(url.searchParams.get('classCode')!=='TEST9M')return response({error:'Out of scope'},404);return response({classCode:'TEST9M',grade:9,subject:'mathematics',generationEnabled:true,slos:[{sloCode:'1.5.1',skillLabel:'Synthetic exponent skill label'}]})}
 if(p==='/api/teacher-generated-practice/list'){assert.equal(url.searchParams.get('classCode'),'TEST9M');return response({classCode:'TEST9M',candidates:structuredClone(candidates),studentReleased:false,masteryEligible:false})}
 if(p==='/api/teacher-generated-practice/create'){
  assert.deepEqual(Object.keys(body).sort(),['classCode','request']);assert.equal(body.classCode,'TEST9M');
  assert.deepEqual(Object.keys(body.request).sort(),['count','difficulty','kind','requestId','sloCode']);
  assert.equal(body.request.sloCode,'1.5.1');assert.ok(body.request.requestId);creates.push(body);
  if(generationFail){generationFail=false;return response({error:'Synthetic generation unavailable'},503)}
  const c=candidate('a',body.request.kind,body.request.count);candidates.unshift(c);return response({candidate:structuredClone(c),studentReleased:false,masteryEligible:false},201);
 }
 if(p==='/api/teacher-generated-practice/review'){
  assert.deepEqual(Object.keys(body).sort(),['academicCheck','attested','classCode','decision','duplicateCheck','safetyCheck','version']);
  assert.equal(body.classCode,'TEST9M');assert.equal(body.attested,true);reviews.push(body);
  const c=candidates.find(c=>c.draft.version===body.version);assert.ok(c);if(reviewStale){reviewStale=false;c.draft.version='b'.repeat(64);return response({error:'Version changed'},409)}
  c.reviewStatus=body.decision==='approve'?'teacher-reviewed-not-released':'rejected';
  return response({version:body.version,status:c.reviewStatus,teacherApproved:body.decision==='approve',studentReleased:false,masteryEligible:false})
 }
 return response({});
 }
}});
const w=dom.window,d=w.document;w.eval(bundle);const sleep=()=>new Promise(r=>setTimeout(r,30));
async function until(fn,label){for(let i=0;i<120;i++){if(fn())return;await sleep()}throw Error('Missing '+label+' errors='+errors.join(';')+' text='+d.body.textContent.slice(0,1800))}
const review=()=>d.querySelector('.tgp-review'),button=t=>[...review().querySelectorAll('button')].find(b=>b.textContent.trim()===t),field=name=>review()?.querySelector('[aria-label="'+name+'"]');
function click(el){assert.ok(el);el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}))}
function select(el,val){el.value=val;el.dispatchEvent(new w.Event('change',{bubbles:true}))}
(async()=>{
 await until(()=>[...d.querySelectorAll('button')].some(b=>b.textContent.includes('Fresh Practice Lab')&&!b.disabled),'teacher nav');
 assert.equal(events.filter(e=>e.p.includes('teacher-generated-practice')).length,0);
 click([...d.querySelectorAll('button')].find(b=>b.textContent.includes('Fresh Practice Lab')&&!b.disabled));await until(()=>field('Approved SLO'),'approved scope');
 assert.equal(field('Approved SLO').options.length,2);assert.equal(button('Generate review-only draft').disabled,true);assert.equal(creates.length,0);
 select(field('Approved SLO'),'9.9.9');assert.equal(button('Generate review-only draft').disabled,true);
 select(field('Approved SLO'),'1.5.1');select(field('Question count'),'1');await until(()=>!button('Generate review-only draft').disabled,'intentional generation');
 click(button('Generate review-only draft'));await until(()=>review().textContent.includes('Generation outcome not confirmed'),'ambiguous request held');assert.equal(creates.length,1);assert.equal(button('Generate review-only draft').disabled,true);
 click(button('Refresh scope and drafts'));await until(()=>!button('Generate review-only draft').disabled,'explicit refresh no automatic retry');assert.equal(creates.length,1);
 click(button('Generate review-only draft'));await until(()=>review().querySelector('.tgp-questions'),'draft created');assert.equal(creates.length,2);assert.notEqual(creates[0].request.requestId,creates[1].request.requestId);
 assert.equal(review().querySelectorAll('.tgp-key').length,0);assert.ok(!review().textContent.includes('Synthetic key: add exponents'));
 click(review().querySelector('input[name="generated-draft-decision"][value="approve"]'));await until(()=>review().querySelector('.tgp-checks'),'review selection');assert.equal(button('Record reviewed, not released').disabled,true);assert.ok([...review().querySelectorAll('.tgp-checks input')].every(x=>x.disabled));
 click(button('View private answer key'));await until(()=>review().textContent.includes('Synthetic key: add exponents'),'explicit key review');
 for(const check of review().querySelectorAll('.tgp-checks input'))click(check);
 await until(()=>[...review().querySelectorAll('.tgp-checks input')].every(x=>x.checked),'all checks');
 click(review().querySelector('.tgp-attest input'));await until(()=>!button('Record reviewed, not released').disabled,'attestation');click(button('Record reviewed, not released'));
 await until(()=>review().textContent.includes('Review not confirmed'),'stale review held');assert.equal(reviews.length,1);assert.equal(review().querySelectorAll('.tgp-key').length,0);
 click([...review().querySelectorAll('.tgp-row')][0]);await until(()=>review().textContent.includes('b'.repeat(64)),'new version deliberately chosen');
 click(button('View private answer key'));await until(()=>review().querySelector('.tgp-key'),'key open');click(review().querySelector('input[name="generated-draft-decision"][value="approve"]'));await until(()=>review().querySelector('.tgp-checks'),'approve reselect');
 for(const check of review().querySelectorAll('.tgp-checks input'))click(check);click(review().querySelector('.tgp-attest input'));await until(()=>!button('Record reviewed, not released').disabled,'second attestation');
 click(button('Record reviewed, not released'));await until(()=>review().textContent.includes('Teacher review recorded.'),'review confirmed');
 assert.deepEqual(reviews[1],{classCode:'TEST9M',version:'b'.repeat(64),decision:'approve',attested:true,academicCheck:true,duplicateCheck:true,safetyCheck:true});
 assert.ok(review().textContent.includes('not released'));assert.equal(review().querySelectorAll('.tgp-review-form').length,0);
 candidates.unshift(candidate('c','short-response',1));click(button('Refresh scope and drafts'));await until(()=>review().querySelectorAll('.tgp-row').length===2,'new pending');click(review().querySelectorAll('.tgp-row')[0]);await until(()=>review().textContent.includes('c'.repeat(64)),'new candidate');
 click(review().querySelector('input[name="generated-draft-decision"][value="reject"]'));await until(()=>button('Reject exact candidate'),'reject action');assert.equal(button('Reject exact candidate').disabled,true);
 click(review().querySelector('.tgp-attest input'));await until(()=>!button('Reject exact candidate').disabled,'reject attested');click(button('Reject exact candidate'));await until(()=>review().textContent.includes('Candidate rejected.'),'reject verified');
 assert.deepEqual(reviews[2],{classCode:'TEST9M',version:'c'.repeat(64),decision:'reject',attested:true,academicCheck:false,duplicateCheck:false,safetyCheck:false});
 const physics=[...d.querySelectorAll('button')].find(b=>b.textContent.includes('Synthetic Physics 9'));click(physics);await until(()=>review().textContent.includes('No verified generation scope available.'),'cross-class fail closed');assert.equal(review().querySelectorAll('.tgp-row').length,0);
 assert.ok(!JSON.stringify({...w.localStorage,...w.sessionStorage}).includes('Synthetic key'));assert.deepEqual(errors,[]);
 console.log('PASS actual TeacherPortal fresh practice: explicit approved SLO and intentional generation; budget failure holds/no replay; separate teacher key; individual exact review checks/attestation; stale refresh; unreleased approve/reject; cross-scope clear; no local persistence.');w.close();
})().catch(e=>{console.error(e);w.close();process.exit(1)})
