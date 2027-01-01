import React,{useEffect,useRef,useState} from 'react';
import '../styles/StudentMentor.css';

const uid=()=>globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2);
const MAX_TURNS=50;
function validQuota(q){return q&&Number.isInteger(q.limit)&&q.limit>0&&q.limit<=10&&Number.isInteger(q.remaining)&&q.remaining>=0&&q.remaining<=q.limit&&q.timeZone==='Asia/Karachi'&&typeof q.resetAt==='string'&&Number.isFinite(Date.parse(q.resetAt));}
const quotaResetLabel=q=>new Intl.DateTimeFormat('en-PK',{timeZone:'Asia/Karachi',hour:'numeric',minute:'2-digit',day:'numeric',month:'short'}).format(new Date(q.resetAt));
function shortClass(c){return 'Grade '+c.grade+' • '+String(c.subject).replace(/-/g,' ');}
export async function mentorRequest(token,path,body,signal,method=body===undefined?'GET':'POST'){
 const r=await fetch('/api/'+path,{method,headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal,cache:'no-store'});
 const data=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(data.error||'Learning support is temporarily unavailable. Please try again.');if(r.status===429&&validQuota(data.quota))e.quota=data.quota;throw e;}return data;
}
const DefaultText=({text})=><div className="sm-prose">{text}</div>;

// Integrator supplies the existing vetted mathematical components through renderers.
// No raw HTML, browser storage, external model calls or local student records.
function PracticeCard({entry,token,api,MathText,Blocks,WorkedAnswer}){
 const [answer,setAnswer]=useState(null),[receipt,setReceipt]=useState(false),[solution,setSolution]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const it=entry.item; const generation=useRef(0);
 useEffect(()=>()=>{generation.current++},[]);
 async function action(reveal){
  const key=generation.current;if(busy)return;setBusy(true);setError('');
  try {const d=await api(token,reveal?'student-practice/reveal':'student-practice/submit',reveal?{attemptId:entry.attemptId,showAnswer:true}:{attemptId:entry.attemptId,answer});
   if(generation.current!==key)return;
   if(reveal){if(!d.kind)throw Error('Solution unavailable.');setSolution(d);}
   else {if(d.submitted!==true)throw Error('Attempt not confirmed.');setReceipt(true);}
  }catch(e){if(generation.current===key)setError(e.message)}finally{if(generation.current===key)setBusy(false)}
 }
 return <section className="sm-practice">
  <div className="sm-practice-meta"><span>Reviewed practice</span><span>{it.kind?.toUpperCase()} · {it.chapter}</span></div>
  <MathText text={it.stem} segments={it.presentation?.mathSegments}/>{Blocks&&<Blocks item={it} token={token}/>}
  {it.kind==='mcq'?<fieldset disabled={receipt||busy}><legend>Choose your answer</legend>{it.options.map((o,i)=><label key={i} className={'sm-choice '+(answer===i?'is-selected':'')}><input type="radio" name={'sm-choice-'+entry.attemptId} checked={answer===i} onChange={()=>setAnswer(i)}/><b>{'ABCD'[i]}</b><span><MathText text={o} field={'ABCD'[i]} segments={it.presentation?.mathSegments}/>{Blocks&&<Blocks item={it} token={token} position={'ABCD'[i]}/>}</span></label>)}</fieldset>:<label className="sm-written">Your working<textarea value={answer??''} disabled={receipt||busy} onChange={e=>setAnswer(e.target.value)} maxLength={6000} placeholder="Write your attempt here."/></label>}
  <small className="sm-source">{it.source?.type==='original-exam'?'Original exam':'Blueprint source'}: {[it.source?.year,it.source?.paper,it.source?.question,it.source?.label,it.source?.edition].filter(Boolean).join(' · ')}</small>
  {error&&<p role="alert" className="sm-error">{error}</p>}
  {!receipt?<button className="sm-gold" disabled={busy||answer===null||(typeof answer==='string'&&!answer.trim())} onClick={()=>action(false)}>Submit attempt</button>:!solution?<div className="sm-receipt"><span>Attempt submitted. Your answer is not revealed automatically.</span><button className="sm-outline" onClick={()=>action(true)} disabled={busy}>Show answer</button></div>:<div className="sm-solution"><h4>{solution.kind==='mcq'?(solution.correct?'Correct!':'Review the solution'):'Worked solution'}</h4>{solution.kind==='mcq'&&<p>Correct answer: <b>{'ABCD'[solution.correctIndex]}</b></p>}{WorkedAnswer?<WorkedAnswer answer={solution}/>:<DefaultText text={solution.solution||solution.explanation}/>}</div>}
 </section>;
}

export default function StudentMentor({session,api=mentorRequest,MathText=DefaultText,Blocks,WorkedAnswer,FormattedReply=DefaultText,planPanel=null,shortcuts=[],onExit}){
 const token=session?.token||'';
 const [scope,setScope]=useState(null),[threads,setThreads]=useState([]),[active,setActive]=useState(null),[turns,setTurns]=useState([]),[classCode,setClassCode]=useState(''),[input,setInput]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[mobileMenu,setMobileMenu]=useState(false),[planOpen,setPlanOpen]=useState(false),[ack,setAck]=useState(false);
 const stop=useRef(null),epoch=useRef(0),tail=useRef(null),locked=useRef(false);
 const selected=threads.find(t=>t.id===active),cls=scope?.classes?.find(c=>c.classCode===classCode);
 const ready=scope?.enabled&&!scope?.consentRequired&&!scope?.disclosureRequired&&!!classCode;
 const quota=ready&&validQuota(scope?.quota)?scope.quota:null;
 const path='student-tutor/conversations';
 const q=code=>'?classCode='+encodeURIComponent(code);
 const threadPath=id=>path+'/'+encodeURIComponent(id);
 const current=()=>epoch.current;
 function resetView(){setThreads([]);setActive(null);setTurns([]);setInput('');setPlanOpen(false);}
 function begin(){if(locked.current)return null;locked.current=true;setBusy(true);setError('');return current();}
 function finish(k){if(k===current()){locked.current=false;setBusy(false);}}
 function updateQuota(q){if(validQuota(q))setScope(s=>s?{...s,quota:q}:s)}
 function failure(k,e){if(k===current()&&e.name!=='AbortError'){if(e.quota)updateQuota(e.quota);setError(e.message)}}
 useEffect(()=>{
  const k=++epoch.current;stop.current?.abort();const controller=new AbortController();stop.current=controller;
  resetView();setScope(null);setClassCode('');setError('');setBusy(false);setAck(false);locked.current=false;
  if(!token){setScope({enabled:false,classes:[],reason:'Sign in to your student portal.'});return}
  api(token,'student-tutor/scope',undefined,controller.signal).then(d=>{if(k===current()){setScope(d);setClassCode(d.classes?.[0]?.classCode||'')}}).catch(e=>failure(k,e));
  return ()=>{++epoch.current;controller.abort();stop.current?.abort()};
 },[token,api]);
 useEffect(()=>{
  // Only list titles/metadata on open; never load old conversation content automatically.
  let alive=true; const controller=new AbortController(); resetView();
  if(ready)api(token,path+q(classCode),undefined,controller.signal).then(d=>{if(alive)setThreads(d.conversations||[])}).catch(e=>{if(alive&&e.name!=='AbortError')setError(e.message)});
  return ()=>{alive=false;controller.abort()};
 },[token,api,classCode,ready]);
 useEffect(()=>{if(!quota||!token)return;const k=current(),wait=Math.max(1000,Date.parse(quota.resetAt)-Date.now()+1000);const timer=setTimeout(()=>{api(token,'student-tutor/scope',undefined,stop.current?.signal).then(d=>{if(k===current())setScope(d)}).catch(()=>{})},wait);return()=>clearTimeout(timer)},[quota?.resetAt,token,api]);
 useEffect(()=>{tail.current?.scrollIntoView({behavior:'smooth',block:'end'})},[turns.length,busy]);
 async function acceptDisclosure(){
  if(!ack||!classCode||!scope?.enabled||scope.consentRequired)return;
  const k=begin();if(k===null)return;
  try{await api(token,'student-tutor/disclosure',{classCode,version:scope.disclosureVersion,accepted:true},stop.current?.signal);
   const d=await api(token,'student-tutor/scope',undefined,stop.current?.signal);if(k===current()){setScope(d);setAck(false)}
  }catch(e){failure(k,e)}finally{finish(k)}
 }
 function resetChat(){if(busy)return;setActive(null);setTurns([]);setInput('');setMobileMenu(false);setError('')}
 function selectClass(code){if(busy)return;setClassCode(code);setAck(false);setError('');resetView();setMobileMenu(false)}
 async function create(){
  const d=await api(token,path,{classCode},stop.current?.signal);
  if(!d.conversation?.id)throw Error('Unable to create conversation.');
  setThreads(t=>[d.conversation,...t.filter(x=>x.id!==d.conversation.id)]);setActive(d.conversation.id);return d.conversation.id;
 }
 async function selectThread(thread){
  if(!ready)return;const k=begin();if(k===null)return;
  setTurns([]);setInput('');setActive(null);setMobileMenu(false);
  try{const d=await api(token,threadPath(thread.id)+q(classCode),undefined,stop.current?.signal);
   if(k===current()){setActive(thread.id);setTurns((d.turns||[]).filter(t=>['user','assistant'].includes(t.role)&&typeof t.text==='string').map(t=>({id:uid(),role:t.role,text:t.text})));}}
  catch(e){failure(k,e)}finally{finish(k)}
 }
 async function renameChat(){
  if(!ready||!active||busy)return;const title=window.prompt('Rename this conversation',selected?.title||'New conversation')?.trim();if(!title)return;
  const k=begin();if(k===null)return;
  try{const d=await api(token,threadPath(active),{classCode,title:title.slice(0,100)},stop.current?.signal,'PATCH');if(k===current())setThreads(list=>list.map(t=>t.id===active?{...t,...d.conversation,title:d.conversation?.title||title}:t))}
  catch(e){failure(k,e)}finally{finish(k)}
 }
 async function deleteChat(){
  if(!ready||!active||busy||!window.confirm('Delete this conversation?'))return;
  const k=begin();if(k===null)return;
  try{await api(token,threadPath(active),{classCode},stop.current?.signal,'DELETE');if(k===current()){setThreads(list=>list.filter(t=>t.id!==active));setActive(null);setTurns([]);setInput('')}}
  catch(e){failure(k,e)}finally{finish(k)}
 }
 async function send(text=input){
  text=text.trim();if(!text||!ready||busy)return;const k=begin();if(k===null)return;setInput('');
  const turn={id:uid(),role:'user',text};setTurns(t=>[...t,turn].slice(-MAX_TURNS));
  try{
   const id=active||await create();if(k!==current())return;
   const r=await api(token,'student-tutor/message',{classCode,conversationId:id,message:text},stop.current?.signal);
   if(k!==current())return;
   updateQuota(r.quota);
   if(!['chat','clarify','practice','safety'].includes(r.kind)||typeof r.reply!=='string')throw Error('Unexpected response; please try again.');
   const p=r.kind==='practice'&&r.practice?.item&&r.practice?.attemptId?r.practice:null;
   setTurns(t=>[...t,{id:uid(),role:'assistant',text:r.reply,practice:p}].slice(-MAX_TURNS));
   // Use server-provided title metadata, not localStorage or inferred identity.
   try{const d=await api(token,path+q(classCode),undefined,stop.current?.signal);if(k===current())setThreads(d.conversations||[])}catch{}
  }catch(e){if(k===current()&&e.name!=='AbortError'){if(e.quota)updateQuota(e.quota);setError(e.message);setInput(text);}}
  finally{finish(k)}
 }
 const empty=!turns.length;
 return <section className="sm-workspace" aria-label="BNA Student Mentor">
  <aside className={'sm-sidebar '+(mobileMenu?'sm-sidebar-open':'')} aria-label="Conversation list">
   <div className="sm-brand"><span className="sm-mark">BN</span><div><strong>BNA AI</strong><small>LEARNING STUDIO</small></div></div>
   <button className="sm-new" onClick={resetChat} disabled={busy||!ready}><span>＋</span> New chat</button>
   <div className="sm-side-label">YOUR CONVERSATIONS</div>
   <nav className="sm-thread-list">{threads.map(t=><button className={t.id===active?'is-active':''} key={t.id} onClick={()=>selectThread(t)} disabled={busy||!ready}><span>◫</span><span>{t.title||'New conversation'}</span></button>)}</nav>
   <div className="sm-side-bottom"><div className="sm-side-label">YOUR LEARNING</div>{onExit&&<button onClick={onExit}>← &nbsp; Student portal</button>}{planPanel&&<button onClick={()=>{setPlanOpen(x=>!x);setMobileMenu(false)}}>◎ &nbsp; Study plan</button>}{shortcuts.filter(s=>s.label&&(s.href||typeof s.onClick==='function')).map(s=>s.onClick?<button key={s.label} onClick={s.onClick}>{s.label} ↗</button>:<a href={s.href} key={s.href}>{s.label} ↗</a>)}<small>Private account conversations. Review and delete your own chats at any time.</small></div>
  </aside>
  <section className="sm-main">
   <header className="sm-header"><button className="sm-mobile-toggle" aria-label="Toggle conversation sidebar" onClick={()=>setMobileMenu(!mobileMenu)}>☰</button><div><h1>Learning mentor</h1><span>Verified student workspace</span></div><div className="sm-header-end">{onExit&&<button className="sm-exit" onClick={onExit} aria-label="Back to student portal">← Portal</button>}{active&&<div className="sm-thread-actions"><button aria-label="Rename chat" onClick={renameChat} disabled={busy}>✎</button><button aria-label="Delete chat" onClick={deleteChat} disabled={busy}>×</button></div>}{scope?.classes?.length>0&&<select aria-label="Active class" value={classCode} onChange={e=>selectClass(e.target.value)} disabled={busy}>{scope.classes.map(c=><option key={c.classCode} value={c.classCode}>{shortClass(c)}</option>)}</select>}<span className={'sm-status '+(ready?'is-ready':'')}>{ready?'Ready':'Unavailable'}</span></div></header>
   <div className="sm-thread" aria-live="polite">
    {empty&&<div className="sm-empty"><span className="sm-kicker">YOUR PERSONAL LEARNING SPACE</span><h2>What would you like<br/>to explore today?</h2><p>{ready?'Ask a question, revisit a concept, or request practice from your enrolled subject. We can work through it together.':scope?.consentRequired?'Your mentor access requires verified guardian consent. Please contact your teacher.':scope?.disclosureRequired?'Before beginning, review how the learning mentor works.':scope?.reason||(!scope?'Checking mentor availability…':'The learning mentor is not enabled for this account yet.')}</p>{cls&&<span className="sm-class-pill">{shortClass(cls)}</span>}{ready&&<div className="sm-examples"><button onClick={()=>setInput('Explain a topic I find difficult')}>Understand a concept <span>↗</span></button><button onClick={()=>setInput('Help me plan my revision')}>Plan a study session <span>↗</span></button><button onClick={()=>setInput('I want to practise a question')}>Ask for practice <span>↗</span></button></div>}{scope?.enabled&&!scope.consentRequired&&scope.disclosureRequired&&<div className="sm-disclosure"><h3>Before you begin</h3><p>This is an AI learning assistant, not a human teacher. It may make mistakes. Your conversation may be stored privately for learning support. Learning text that passes privacy checks is sent to an AI provider; do not share names, addresses, phone numbers, private reasons or other personal details. Suspected private information is blocked locally, but no automatic filter is perfect. Ask your teacher or a trusted adult if you need help beyond learning.</p><label><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/> I understand these limitations and privacy guidance.</label><button className="sm-gold" disabled={!ack||busy} onClick={acceptDisclosure}>Continue to mentor</button></div>}</div>}
    {turns.map(turn=><article key={turn.id} className={'sm-turn sm-'+turn.role}><div className="sm-turn-label">{turn.role==='user'?'You':'BNA Mentor'}</div><FormattedReply text={turn.text}/>{turn.practice&&<PracticeCard key={turn.practice.attemptId} entry={turn.practice} token={token} api={api} MathText={MathText} Blocks={Blocks} WorkedAnswer={WorkedAnswer}/>}</article>)}
    {busy&&<div className="sm-thinking"><i/><i/><i/> <span>Working on your request…</span></div>}{error&&<div role="alert" className="sm-error">{error}</div>}<div ref={tail}/>
   </div>
   <footer className="sm-compose-area">{quota&&<div className={'sm-quota '+(quota.remaining===0?'is-exhausted':'')} role="status"><strong>{quota.remaining} of {quota.limit} AI messages left today</strong><span>Resets {quotaResetLabel(quota)} Pakistan time. Verified practice, attempts, answer reveals after submission and study plans do not use this limit.</span>{quota.remaining===0&&<button type="button" onClick={()=>setInput('2025 Sets')} disabled={busy}>Request a verified question</button>}</div>}<form className="sm-composer" onSubmit={e=>{e.preventDefault();send()}}><textarea aria-label="Message BNA Mentor" value={input} disabled={!ready||busy} onChange={e=>setInput(e.target.value)} placeholder={ready?'Message BNA Mentor…':'Mentor unavailable'} maxLength={4000} rows={2} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send()}}}/><div><small>Academic support · Reviewed questions on request</small><button aria-label="Send message" type="submit" disabled={!ready||busy||!input.trim()}>↑</button></div></form><p className="sm-disclaimer">AI may make mistakes. Check important work with your teacher.</p></footer>
  </section>
  {planPanel&&planOpen&&<aside className="sm-plan"><div><b>Your study plan</b><button aria-label="Close study plan" onClick={()=>setPlanOpen(false)}>×</button></div>{typeof planPanel==='function'?planPanel({token,classCode,api}):planPanel}</aside>}
 </section>
}
