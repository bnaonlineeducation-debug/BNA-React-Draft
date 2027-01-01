const {buildSync}=require('esbuild'),{JSDOM,VirtualConsole}=require('jsdom'),assert=require('node:assert/strict');
const bundle=buildSync({entryPoints:['tests/mentor-ui/portal-dom-entry.jsx'],bundle:true,write:false,format:'iife',platform:'browser',jsx:'automatic',loader:{'.css':'empty','.jpg':'dataurl','.png':'dataurl','.svg':'dataurl','.woff2':'dataurl','.otf':'dataurl'},define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].text;
const events=[],errors=[],threads=[];let disclosed=false,seq=0,remaining=1;const quota=()=>({limit:1,remaining,resetAt:new Date(Date.now()+3600000).toISOString(),timeZone:'Asia/Karachi'});const c={classCode:'TEST9M',grade:9,subject:'mathematics'};
const practice={item:{itemId:'synthetic-only',version:'synthetic-v',kind:'mcq',stem:'Synthetic question: Which is an empty set?',chapter:'Sets Theory',options:['{0}','∅','{1}','{2}'],source:{type:'source-local',label:'Synthetic only'},presentation:{blocks:[],mathSegments:[]}},attemptId:'synthetic-attempt',expiresInSeconds:1800};
const v=new VirtualConsole();v.on('jsdomError',e=>errors.push(e.message));const dom=new JSDOM('<!doctype html><div id="root"></div>',{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:v,url:'https://synthetic.invalid/',beforeParse(w){
 w.HTMLElement.prototype.scrollIntoView=function(){};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});w.ResizeObserver=class{observe(){}disconnect(){}};w.confirm=()=>true;w.prompt=()=> 'Renamed';
 w.localStorage.setItem('bna_auth_session_v1',JSON.stringify({role:'student',accountId:'SYNTHETIC',token:'SYNTHETIC-TOKEN',fullName:'Synthetic Learner'}));
 w.fetch=async (raw,opts={})=>{
 const p=new URL(String(raw),w.location.href).pathname,method=opts.method||'GET',body=opts.body?JSON.parse(opts.body):null;events.push({p,method,body});
 const ok=data=>({ok:true,status:200,json:async()=>data});
 if(p==='/api/student-tutor/scope')return ok({enabled:true,consentRequired:false,disclosureRequired:!disclosed,disclosureVersion:'bna-tutor-disclosure-v1',classes:[c],quota:quota()});
 if(p==='/api/student-tutor/disclosure'){assert.equal(body.version,'bna-tutor-disclosure-v1');assert.equal(body.accepted,true);disclosed=true;return ok({accepted:true})}
 if(p==='/api/student-tutor/conversations'){
  if(method==='POST'){const t={id:'t'+(++seq),title:'New conversation',turns:[],updatedAt:'test'};threads.unshift(t);return ok({conversation:t})}
  return ok({conversations:threads.map(({turns,...t})=>t)})}
 if(p.startsWith('/api/student-tutor/conversations/')){const t=threads.find(x=>x.id===p.split('/').at(-1));assert.ok(t);return ok({conversation:t,turns:t.turns})}
 if(p==='/api/student-tutor/message'){
  assert.deepEqual(Object.keys(body).sort(),['classCode','conversationId','message']);const t=threads.find(x=>x.id===body.conversationId);assert.ok(t);
  const kind=body.message.includes('practice')||body.message==='2025 Sets'?'practice':'chat';if(kind==='chat'&&remaining===0)return{ok:false,status:429,json:async()=>({error:'Today’s AI chat limit is reached. Verified practice remains available.',quota:quota()})};if(kind==='chat')remaining--;if(!t.turns.length)t.title=body.message;t.turns.push({role:'user',text:body.message});const reply=kind==='practice'?'Requested practice':'A set is a collection of distinct objects.';t.turns.push({role:'assistant',text:reply});return ok({kind,reply,quota:quota(),modelCalls:kind==='practice'?0:3,...(kind==='practice'?{practice}:{})})}
 if(p==='/api/student-practice/submit'){assert.deepEqual(body,{attemptId:'synthetic-attempt',answer:1});return ok({submitted:true,modelCalls:0})}
 if(p==='/api/student-practice/reveal'){assert.deepEqual(body,{attemptId:'synthetic-attempt',showAnswer:true});return ok({kind:'mcq',correct:true,correctIndex:1,explanation:'∅ has no members.',modelCalls:0})}
 if(p==='/api/student-practice/scope')return ok({classes:[c]});
 if(p==='/api/student-learning-plan/scope')return ok({enabled:true,classes:[c]});
 if(p==='/api/student-learning-plan/state')return ok({pending:null,active:null,intake:null,progress:{status:'insufficient_evidence',slo:[]},checkIn:null});
 if(p.includes('/dashboard'))return ok({classes:[],materials:[],assignments:[],attendance:[],marks:[],quizzes:[],quizAttempts:[]});
 return ok({});
 }
}});
const w=dom.window,d=w.document;w.eval(bundle);
const sleep=()=>new Promise(r=>setTimeout(r,30));
async function until(fn,label){for(let i=0;i<100;i++){if(fn())return;await sleep()}throw Error('Missing '+label+' errors='+errors.join(';')+' text='+d.body.textContent.slice(0,1400))}
const mentor=()=>d.querySelector('.sm-workspace'),buttons=()=>[...mentor().querySelectorAll('button')],byText=t=>buttons().find(b=>b.textContent.trim()===t),send=()=>mentor().querySelector('[aria-label="Send message"]');
function click(el){assert.ok(el);el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}))}
function type(el,text){Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(el,text);el.dispatchEvent(new w.Event('input',{bubbles:true}))}
(async()=>{
 await until(()=>mentor()?.textContent.includes('Before you begin'),'portal mentor disclosure');
 assert.equal(events.filter(x=>x.p==='/api/student-tutor/message').length,0);
 assert.equal(events.filter(x=>x.p==='/api/student-tutor/conversations').length,0);
 assert.equal(mentor().querySelectorAll('.sm-practice').length,0);
 click(mentor().querySelector('.sm-disclosure input'));await until(()=>!byText('Continue to mentor').disabled,'disclosure enabled');click(byText('Continue to mentor'));
 await until(()=>mentor().querySelector('.sm-examples'),'ready after disclosure');await until(()=>mentor().textContent.includes('1 of 1 AI messages left today'),'authenticated quota');
 let composer=mentor().querySelector('[aria-label="Message BNA Mentor"]');type(composer,'Explain sets');await until(()=>!send().disabled,'composer enabled');click(send());await until(()=>mentor().textContent.includes('A set is a collection of distinct objects.'),'reply');
 await until(()=>mentor().textContent.includes('0 of 1 AI messages left today'),'quota reaches zero');type(composer,'Explain union');await until(()=>!send().disabled,'funded message not locally disabled');click(send());await until(()=>mentor().textContent.includes('Today’s AI chat limit is reached.'),'friendly limit reached');click(byText('Request a verified question'));await until(()=>composer.value==='2025 Sets'&&!send().disabled,'free practice remains enabled');click(send());await until(()=>mentor().querySelector('.sm-practice'),'explicit practice');
 click(mentor().querySelectorAll('.sm-choice input')[1]);await until(()=>!byText('Submit attempt').disabled,'attempt');click(byText('Submit attempt'));await until(()=>byText('Show answer'),'receipt');
 assert.equal(events.filter(x=>x.p.includes('/reveal')).length,0);assert.equal(mentor().querySelectorAll('.sm-solution').length,0);
 click(byText('Show answer'));await until(()=>mentor().textContent.includes('∅ has no members.'),'revealed answer');assert.equal(events.filter(x=>x.p.includes('/reveal')).length,1);
 click(buttons().find(b=>b.textContent.includes('New chat')));await until(()=>!mentor().querySelector('.sm-practice'),'new empty');
 click(buttons().find(b=>b.textContent.includes('Explain sets')));await until(()=>mentor().textContent.includes('A set is a collection of distinct objects.'),'user-selected history');assert.equal(mentor().querySelectorAll('.sm-practice').length,0);
 click(buttons().find(b=>b.textContent.includes('Study plan')));await until(()=>mentor().textContent.includes('Not enough verified assessment evidence'),'honest plan evidence');
 assert.ok(!JSON.stringify({...w.localStorage,...w.sessionStorage}).includes('A set is a collection'));
 assert.equal(events.filter(e=>e.p==='/api/student-practice/items').length,0);
 assert.deepEqual(errors,[]);console.log('PASS: actual StudentPortal component and router, synthetic authenticated scope/disclosure; explicit chat/card/submit/reveal; history and plan; no transcript local storage.');
 w.close();
})().catch(e=>{console.error(e);w.close();process.exit(1)})
