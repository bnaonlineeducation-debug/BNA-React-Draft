/* Synthetic-only UI smoke test. Run with local Vite dev server; no live credentials or provider. */
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
const faults=[],calls=[],threads=[]; let disclosed=false;
const practice={item:{itemId:'synthetic-item',version:'test-version',kind:'mcq',chapter:'Sets Theory',stem:'Synthetic question: Which is an empty set?',options:['{0}','∅','{1}','{2}'],source:{type:'source-local',label:'Synthetic test only'},presentation:{blocks:[],mathSegments:[]}},attemptId:'synthetic-attempt',expiresInSeconds:1800};
const scope=()=>({enabled:true,consentRequired:false,disclosureRequired:!disclosed,disclosureVersion:'bna-tutor-disclosure-v1',classes:[{classCode:'TEST9M',grade:9,subject:'mathematics'}]});
page.on('pageerror',e=>faults.push(String(e)));
await page.addInitScript(()=>localStorage.setItem('bna_auth_session_v1',JSON.stringify({role:'student',accountId:'SYNTHETIC-STUDENT',token:'SYNTHETIC-TOKEN',fullName:'Synthetic Learner'})));
await page.route('**/api/**',async route=>{
 const req=route.request(),url=new URL(req.url()),p=url.pathname,method=req.method(),body=req.postDataJSON?.()||null;
 calls.push({p,method,body});
 const respond=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 if(p==='/api/student-tutor/scope')return respond(scope());
 if(p==='/api/student-tutor/disclosure'){assert.ok(body.accepted&&body.version==='bna-tutor-disclosure-v1');disclosed=true;return respond({accepted:true})}
 if(p==='/api/student-practice/scope')return respond({classes:scope().classes});
 if(p==='/api/student-tutor/conversations'){
  if(method==='POST'){const t={id:String(threads.length+1),title:'New conversation',updatedAt:'2027-01-01T00:00:00Z',turns:[]};threads.unshift(t);return respond({conversation:t})}
  return respond({conversations:threads.map(({turns,...t})=>t)})
 }
 if(p.startsWith('/api/student-tutor/conversations/')){
  const t=threads.find(t=>t.id===p.split('/').at(-1));assert.ok(t);
  if(method==='GET')return respond({conversation:t,turns:t.turns});
  if(method==='PATCH'){t.title=body.title;return respond({conversation:t})}
  if(method==='DELETE'){threads.splice(threads.indexOf(t),1);return respond({deleted:true})}
 }
 if(p==='/api/student-tutor/message'){
  assert.deepEqual(Object.keys(body).sort(),['classCode','conversationId','message']);
  const t=threads.find(t=>t.id===body.conversationId);assert.ok(t); if(!t.turns.length)t.title=body.message.slice(0,38);
  t.turns.push({role:'user',text:body.message});
  const kind=body.message.includes('practice')?'practice':'chat',reply=kind==='practice'?'Here is your requested reviewed practice question.':'An empty set contains no elements.';
  t.turns.push({role:'assistant',text:reply});
  return respond({kind,reply,modelCalls:kind==='chat'?1:0,...(kind==='practice'?{practice}:{})})
 }
 if(p==='/api/student-practice/submit'){assert.deepEqual(body,{attemptId:'synthetic-attempt',answer:1});return respond({submitted:true,modelCalls:0})}
 if(p==='/api/student-practice/reveal'){assert.deepEqual(body,{attemptId:'synthetic-attempt',showAnswer:true});return respond({kind:'mcq',correct:true,correctIndex:1,explanation:'The empty set has no members.',modelCalls:0})}
 if(p.includes('/dashboard'))return respond({classes:[],materials:[],assignments:[],attendance:[],marks:[],quizzes:[],quizAttempts:[]});
 return respond({});
});
const origin=process.env.MENTOR_UI_ORIGIN||'http://127.0.0.1:4178';
await page.goto(origin+'/account/student?tab=mentor'); 
const mentor=page.getByRole('region',{name:'BNA Student Mentor'});
await mentor.getByText('Before you begin').waitFor();
assert.equal(calls.filter(c=>c.p.includes('/message')).length,0);
assert.equal(calls.filter(c=>c.p==='/api/student-tutor/conversations').length,0);
await mentor.getByRole('checkbox').check();
await mentor.getByRole('button',{name:'Continue to mentor'}).click();
await mentor.getByRole('textbox',{name:'Message BNA Mentor'}).waitFor();
await mentor.getByRole('textbox',{name:'Message BNA Mentor'}).fill('Explain empty sets');
await mentor.getByRole('button',{name:'Send message'}).click();
await mentor.getByText('An empty set contains no elements.').waitFor();
assert.equal(await mentor.getByText('Synthetic question: Which is an empty set?').count(),0);
await page.screenshot({path:'/tmp/bna-mentor-desktop.png',fullPage:true});
await mentor.getByRole('textbox',{name:'Message BNA Mentor'}).fill('Show practice question');
await mentor.getByRole('button',{name:'Send message'}).click();
await mentor.getByText('Synthetic question: Which is an empty set?').waitFor();
assert.equal(await mentor.getByText('Correct answer:',{exact:false}).count(),0);
await mentor.getByRole('radio').nth(1).check();
await mentor.getByRole('button',{name:'Submit attempt'}).click();
await mentor.getByRole('button',{name:'Show answer'}).waitFor();
assert.equal(calls.filter(c=>c.p.includes('/reveal')).length,0);
assert.equal(await mentor.getByText('The empty set has no members.').count(),0);
await page.screenshot({path:'/tmp/bna-mentor-attempt.png',fullPage:true});
await mentor.getByRole('button',{name:'Show answer'}).click();
await mentor.getByText('The empty set has no members.').waitFor();
assert.equal(calls.filter(c=>c.p.includes('/reveal')).length,1);
await mentor.getByRole('button',{name:'New chat'}).click();
assert.equal(await mentor.getByText('Synthetic question: Which is an empty set?').count(),0);
await mentor.getByRole('button',{name:'◫ Explain empty sets'}).click();
await mentor.getByText('An empty set contains no elements.').waitFor();
assert.equal(await mentor.getByText('Synthetic question: Which is an empty set?').count(),0);
assert.equal(await mentor.getByText('The empty set has no members.').count(),0);
const localText=await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}));assert.ok(!localText.includes('An empty set contains no elements.'));
assert.equal(calls.filter(c=>c.p==='/api/student-practice/items').length,0);
await page.setViewportSize({width:390,height:844});await mentor.getByRole('button',{name:'Toggle conversation sidebar'}).waitFor();
await page.screenshot({path:'/tmp/bna-mentor-mobile.png',fullPage:true});
const width=await mentor.evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth}));assert.ok(width.scroll<=width.client+1,'Mentor panel horizontal overflow');
assert.deepEqual(faults,[]);
console.log('PASS: actual StudentPortal route, disclosed gate, no preload, conversational history, request-only practice, submit receipt/no auto reveal, explicit reveal, no local persistence, mobile width; calls',calls.length);
await browser.close();
