const {buildSync}=require('esbuild'),{JSDOM,VirtualConsole}=require('jsdom'),assert=require('node:assert/strict');
const {schoolDashboard,aptitudeDashboard,aptitudeScope,aptitudeToday}=require('./fixtures.cjs');
const bundle=buildSync({entryPoints:['tests/academic-journal-ui/student-entry.jsx'],bundle:true,write:false,format:'iife',platform:'browser',jsx:'automatic',loader:{'.css':'empty','.jpg':'dataurl','.png':'dataurl','.svg':'dataurl','.woff2':'dataurl','.otf':'dataurl'},define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].text;
function setup(mode){
 const requests=[],errors=[];let planComplete=false,nextDay=false;
 const v=new VirtualConsole();v.on('jsdomError',e=>errors.push(e.message));
 const dom=new JSDOM('<!doctype html><div id="root"></div>',{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:v,url:'https://synthetic.invalid/',beforeParse(w){
 w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.__TEST_ROUTE__=mode==='aptitude'?'/account/student?tab=mentor':'/account/student';
 w.localStorage.setItem('bna_auth_session_v1',JSON.stringify({role:'student',accountId:'SYNTH-STUDENT',token:'SYNTH-TOKEN',fullName:'Synthetic Learner'}));
 w.fetch=async(raw,opts={})=>{const url=new URL(String(raw),w.location.href),p=url.pathname,body=opts.body?JSON.parse(opts.body):null;requests.push({p,body,method:opts.method||'GET',query:Object.fromEntries(url.searchParams)});
 const response=(data,status=200)=>({ok:status>=200&&status<300,status,headers:{get:()=> 'application/json'},json:async()=>data});
 if(p==='/api/student/dashboard')return mode==='error'?response({error:'Unavailable'},503):response(mode==='aptitude'?aptitudeDashboard:schoolDashboard);
 if(p==='/api/student-aptitude/scope')return response(mode==='aptitude'?aptitudeScope:{enabled:false,programs:[]});
 if(p==='/api/student-aptitude/today'){assert.equal(url.searchParams.get('program'),'ECAT');return response(aptitudeToday(planComplete,nextDay))}
 if(p==='/api/student-aptitude/explain'){assert.deepEqual(body,{program:'ECAT',taskId:'quiz:11',questionId:'102'});return response({kind:'verified',reply:'Synthetic verified review only.',modelCalls:0,quota:{limit:10,remaining:9}})}
 if(p==='/api/student-tutor/scope')return response({enabled:false,consentRequired:false,disclosureRequired:false,classes:[],reason:'Disabled synthetic fixture'});
 if(p==='/api/student-practice/scope')return response({classes:[]});
 return response({});
 }
 }});dom.window.eval(bundle);return {dom,w:dom.window,d:dom.window.document,requests,errors,complete:()=>planComplete=true,next:()=>nextDay=true};
}
const sleep=()=>new Promise(r=>setTimeout(r,30));
async function until(ctx,fn,label){for(let i=0;i<150;i++){if(fn())return;await sleep()}throw Error('Missing '+label+' errors='+ctx.errors.join(';')+' text='+ctx.d.body.textContent.slice(0,1600))}
function click(ctx,el){assert.ok(el);el.dispatchEvent(new ctx.w.MouseEvent('click',{bubbles:true,cancelable:true}))}
function btn(root,text){return [...root.querySelectorAll('button')].find(b=>b.textContent.trim()===text)}
function go(c,label){click(c,btn(c.d.querySelector('.aj-nav'),label))}
const journal=c=>c.d.querySelector('.aj-layout');
(async()=>{
 const c=setup('school');await until(c,()=>journal(c)?.textContent.includes('Real numbers practice'),'real-data today');
 assert.equal(c.d.querySelectorAll('.aj-header').length,1);assert.equal(c.d.querySelector('.aj-profile').textContent.trim(),'SSynthetic');assert.equal(journal(c).querySelectorAll('.aj-row').length,3);
 assert.ok(!journal(c).textContent.includes('3 questions'));assert.ok(journal(c).textContent.includes('0 of 3 complete'));
 go(c,'Courses');await until(c,()=>journal(c)?.textContent.includes('Your studies, in focus.'),'courses');assert.equal(journal(c).querySelectorAll('.aj-row').length,3);
 go(c,'Assessments');await until(c,()=>journal(c)?.textContent.includes('Make every attempt count.'),'assessment list');assert.equal(journal(c).querySelectorAll('.aj-row').length,3);
 click(c,btn(journal(c),'Open'));await until(c,()=>c.d.querySelector('.aj-detail-header')?.textContent.includes('Assessments'),'legacy assignment detail');assert.ok(c.d.body.textContent.includes('Synthetic assignment only.'));
 go(c,'Resources');await until(c,()=>journal(c)?.textContent.includes('Recorded lectures'),'resource categories');assert.equal(journal(c).querySelectorAll('.aj-row').length,3);click(c,btn(journal(c),'Browse'));await until(c,()=>journal(c)?.textContent.includes('Recorded Real Numbers lecture'),'actual shared resources');
 go(c,'Progress');await until(c,()=>journal(c)?.textContent.includes('See how far you’ve come.'),'progress');assert.ok(journal(c).textContent.includes('80%'));assert.ok(journal(c).textContent.includes('83%'));assert.ok(journal(c).textContent.includes('2Teacher-recorded tests'));
 go(c,'BNA AI Mentor');await until(c,()=>journal(c)?.textContent.includes('Meet your BNA AI mentor.'),'mentor');assert.equal(c.d.querySelectorAll('.sm-practice').length,0);assert.equal(c.requests.filter(r=>r.p.includes('/message')||r.p.includes('/reveal')).length,0);
 click(c,c.d.querySelector('.aj-hamburger'));await until(c,()=>c.d.querySelector('.aj-menu'),'mobile hamburger');assert.equal(c.d.querySelector('.aj-hamburger').getAttribute('aria-expanded'),'true');await until(c,()=>c.d.activeElement===c.d.querySelector('.aj-menu button'),'keyboard focus enters menu');c.d.dispatchEvent(new c.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await until(c,()=>!c.d.querySelector('.aj-menu'),'Escape closes menu');assert.equal(c.d.activeElement,c.d.querySelector('.aj-hamburger'));click(c,c.d.querySelector('.aj-hamburger'));await until(c,()=>c.d.querySelector('.aj-menu'),'mobile menu reopens');click(c,btn(c.d.querySelector('.aj-menu'),'Today'));await until(c,()=>journal(c)?.textContent.includes('A focused day begins.'),'mobile navigation');assert.equal(c.d.querySelectorAll('.aj-menu').length,0);assert.equal(c.d.querySelector('.aj-nav [aria-current=page]').textContent,'Today');assert.deepEqual(c.errors,[]);c.dom.window.close();
 const bad=setup('error');await until(bad,()=>journal(bad)?.textContent.includes('No sample records are shown.'),'failed authenticated dashboard');assert.equal(journal(bad).querySelectorAll('.aj-row').length,0);assert.ok(!journal(bad).textContent.includes('Areeba Fatima'));assert.deepEqual(bad.errors,[]);bad.dom.window.close();
 const a=setup('aptitude');await until(a,()=>journal(a)?.textContent.includes('Daily complex numbers test'),'task-first aptitude redirect');assert.equal(a.d.querySelectorAll('.sm-workspace').length,0);assert.equal(a.requests.filter(r=>r.p==='/api/student-aptitude/explain').length,0);assert.ok(journal(a).textContent.includes('Well done! Which question did you not understand?'));
 const selector=journal(a).querySelector('[aria-label="Assigned question to review"]');assert.equal(selector.options.length,2);assert.equal(btn(journal(a),'Explain selected question').disabled,true);selector.value='quiz:11:102';selector.dispatchEvent(new a.w.Event('change',{bubbles:true}));await until(a,()=>!btn(journal(a),'Explain selected question').disabled,'explicit question selector');click(a,btn(journal(a),'Explain selected question'));await until(a,()=>journal(a).textContent.includes('Synthetic verified review only.'),'released question explanation');assert.equal(a.requests.filter(r=>r.p==='/api/student-aptitude/explain').length,1);
 a.complete();click(a,btn(journal(a),'Refresh plan'));await until(a,()=>journal(a).textContent.includes('Today\'s task session is complete.'),'legitimate closure');assert.equal(a.requests.filter(r=>r.p==='/api/student-aptitude/explain').length,1);
 a.next();click(a,btn(journal(a),'Refresh plan'));await until(a,()=>!journal(a).textContent.includes('Synthetic verified review only.')&&journal(a).textContent.includes('No teacher-selected important questions'),'new day resets review');assert.equal(a.requests.filter(r=>r.p==='/api/student-aptitude/explain').length,1);assert.deepEqual(a.errors,[]);a.dom.window.close();
 console.log('PASS actual StudentPortal: six Academic Journal tabs, real authenticated tasks/courses/resources/progress, legacy assignment detail, no fake fallback, protected empty mentor, hamburger navigation, aptitude-only task-first redirect, completed/released explicit explanation, completion and next-day reset.');
})().catch(e=>{console.error(e);process.exit(1)})
