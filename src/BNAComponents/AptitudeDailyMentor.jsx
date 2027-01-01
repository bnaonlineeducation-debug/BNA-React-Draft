import {useEffect,useRef,useState} from 'react';
import BnaFormattedMessage from './BnaFormattedMessage';
import '../styles/AptitudeDailyMentor.css';
const programLabels={ECAT:'Engineering entrance preparation',MDCAT:'Medical entrance preparation'};
const statuses={pending:'Pending',submitted:'Submitted',returned:'Returned',completed:'Completed','timed-out':'Timed out',stopped:'Stopped','closed-incomplete':'Closed · incomplete'};
const completeStatus=s=>['submitted','returned','completed'].includes(s);
const dateLabel=day=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)?new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Karachi'}):'Today';
const safeDate=d=>typeof d==='string'&&d?d.slice(0,10):null;
export async function aptitudeRequest(token,path,body,signal){
 const r=await fetch('/api/student-aptitude/'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal,cache:'no-store'});
 const d=await r.json().catch(()=>({}));if(!r.ok){const e=Error(d.error||'Daily learning plan unavailable.');e.status=r.status;throw e}return d
}
function validScope(s){return s?.enabled===true&&Array.isArray(s.programs)?s.programs.filter(p=>Object.hasOwn(programLabels,p.program)&&Array.isArray(p.classes)&&p.classes.every(c=>typeof c.classCode==='string'&&typeof c.subject==='string')):[]}
function taskValid(t,classes){return t&&['quiz','assignment'].includes(t.type)&&t.id===t.type+':'+String(t.sourceId)&&classes.some(c=>c.classCode===t.classCode)&&Object.hasOwn(statuses,t.status)&&typeof t.title==='string'&&typeof t.subject==='string'&&typeof t.canOpen==='boolean'}
const refKey=q=>q.taskId+':'+q.questionId;
export default function AptitudeDailyMentor({session,scope:initialScope,openTask,api=aptitudeRequest,onExit}){
 const token=session?.token||'',student=session?.role==='student';
 const [scope,setScope]=useState(initialScope||null),[program,setProgram]=useState(''),[plan,setPlan]=useState(null),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selectedRef,setSelectedRef]=useState(''),[explanation,setExplanation]=useState(null),[quota,setQuota]=useState(null);
 const generation=useRef(0),controller=useRef(null),lock=useRef(false),dayRef=useRef(null);
 const programs=validScope(scope),current=programs.find(p=>p.program===program);
 function resetReview(){setSelectedRef('');setExplanation(null)}
 useEffect(()=>{
  const g=++generation.current;controller.current?.abort();controller.current=new AbortController();
  setScope(initialScope||null);setProgram('');setPlan(null);setQuota(null);setError('');setBusy(false);setLoading(false);lock.current=false;dayRef.current=null;resetReview();
  if(!student||!token)return;
  if(initialScope){const p=validScope(initialScope);setProgram(p[0]?.program||'');return}
  api(token,'scope',undefined,controller.current.signal).then(d=>{if(g===generation.current){setScope(d);setProgram(validScope(d)[0]?.program||'')}}).catch(e=>{if(g===generation.current&&e.name!=='AbortError')setError(e.message)});
  return ()=>{generation.current++;controller.current?.abort()};
 },[student,token,initialScope,api]);
 async function readToday(g,p){
  const d=await api(token,'today?program='+encodeURIComponent(p.program),undefined,controller.current?.signal);
  if(g!==generation.current)return;
  if(d.program!==p.program||d.timeZone!=='Asia/Karachi'||!/^\d{4}-\d{2}-\d{2}$/.test(d.day||'')||!Array.isArray(d.tasks)||d.tasks.some(t=>!taskValid(t,p.classes))||!Array.isArray(d.priorities)||!d.completion)throw Error('Today’s assigned work could not be verified.');
  const validRef=q=>q&&d.tasks.some(t=>t.id===q.taskId&&t.subject===q.subject&&t.type==='quiz')&&q.questionId!=null&&Number.isInteger(q.number)&&q.number>0&&typeof q.reviewAvailable==='boolean';
  const priorities=d.priorities.filter(validRef),reviewQuestions=(d.reviewQuestions||[]).filter(validRef);
  if(dayRef.current!==d.day){resetReview();dayRef.current=d.day}
  setPlan({...d,priorities,reviewQuestions});setQuota(d.quota||null);
 }
 useEffect(()=>{
  const p=programs.find(x=>x.program===program);if(!student||!token||!p){setLoading(false);return}const g=++generation.current;controller.current?.abort();controller.current=new AbortController();setPlan(null);setQuota(null);setError('');setBusy(false);lock.current=false;dayRef.current=null;resetReview();
  setLoading(true);readToday(g,p).catch(e=>{if(g===generation.current&&e.name!=='AbortError')setError(e.message)}).finally(()=>{if(g===generation.current)setLoading(false)});
  return ()=>{generation.current++;controller.current?.abort()};
 },[student,token,program,scope,api]);
 async function refresh(){
  if(lock.current||!current)return;lock.current=true;setLoading(true);resetReview();setError('');const g=generation.current;
  try{await readToday(g,current)}catch(e){if(g===generation.current){setError(e.message);setPlan(null)}}
  finally{if(g===generation.current){setLoading(false);lock.current=false}}
 }
 const tasks=plan?.tasks||[],total=tasks.length,completed=tasks.filter(t=>completeStatus(t.status)).length;
 const done=total>0&&completed===total&&plan?.completion?.allDone===true;
 const refs=[...(plan?.reviewQuestions||[]),...(plan?.priorities||[])].filter((q,i,a)=>a.findIndex(x=>refKey(x)===refKey(q))===i);
 const selected=refs.find(q=>refKey(q)===selectedRef&&q.reviewAvailable&&tasks.some(t=>t.id===q.taskId&&t.status==='completed'));
 async function explain(q=selected){
  if(lock.current||!current||!q?.reviewAvailable||!refs.some(x=>refKey(x)===refKey(q)&&x.reviewAvailable)||!tasks.some(t=>t.id===q.taskId&&t.status==='completed'))return;
  lock.current=true;setBusy(true);setError('');setExplanation(null);const g=generation.current;
  try{
   const d=await api(token,'explain',{program,taskId:q.taskId,questionId:q.questionId},controller.current?.signal);
   if(g!==generation.current)return;
   if(!['verified','guided','unavailable','locked'].includes(d.kind)||typeof d.reply!=='string')throw Error('Question review unavailable.');
   setExplanation({kind:d.kind,reply:d.reply,source:d.source,questionNumber:q.number});if(d.quota)setQuota(d.quota);
  }catch(e){if(g===generation.current&&e.name!=='AbortError')setError(e.message)}
  finally{if(g===generation.current){setBusy(false);lock.current=false}}
 }
 function choose(q){setSelectedRef(refKey(q));setExplanation(null);setError('')}
 const groups=tasks.reduce((a,t)=>{(a[t.subject]||=[]).push(t);return a},Object.create(null));
 const priorityGroups=(plan?.priorities||[]).reduce((a,q)=>{(a[q.subject]||=[]).push(q);return a},Object.create(null));
 const completedQuizzes=tasks.filter(t=>t.type==='quiz'&&t.status==='completed');
 const eligibleRefs=refs.filter(q=>q.reviewAvailable&&completedQuizzes.some(t=>t.id===q.taskId));
 return <section className="adm-workspace" aria-label="Aptitude daily mentor">
  <header className="adm-hero"><div><span className="adm-kicker">BNA VANGUARD · ASSIGNED LEARNING</span><h1>Today's Sprint</h1><p>{current?programLabels[current.program]:'Your assigned aptitude preparation'}. One day, one clear plan. No open-ended chat.</p></div><div className="adm-hero-actions">{onExit&&<button onClick={onExit}>← Student portal</button>}{plan&&<b>{dateLabel(plan.day)}</b>}</div></header>
  {!student||!token?<p className="adm-alert">Sign in to your enrolled student account.</p>:<>
   <div className="adm-toolbar"><label>Programme<select aria-label="Aptitude programme" disabled={loading||busy} value={program} onChange={e=>{setProgram(e.target.value);setPlan(null);resetReview()}}>{programs.length?programs.map(p=><option value={p.program} key={p.program}>{p.program}</option>):<option value="">Unavailable</option>}</select></label><button className="adm-outline" disabled={!current||loading||busy} onClick={refresh}>↻ Refresh today's plan</button>{quota&&Number.isInteger(quota.remaining)&&<span className="adm-quota">AI help remaining: {quota.remaining} / {quota.limit}</span>}</div>
   {error&&<p className="adm-alert" role="alert">{error}</p>}
   {loading&&!plan&&<p role="status">Checking published work and your verified completion…</p>}
   {!loading&&!current&&<div className="adm-empty"><h2>Daily mentor unavailable</h2><p>No eligible, enabled aptitude programme is verified for this account.</p></div>}
   {plan&&<>
    <section className="adm-progress"><div><small>YOUR ASSIGNED WORK</small><strong>{completed} of {total} complete</strong><p>{done?'Well done! You completed today’s assigned work.':total===0?'No teacher-assigned work is available for today.':completed===0?'Start with an available task when you are ready.':'Good progress. Continue with the remaining assigned work.'}</p></div><div className="adm-progress-right"><span className={'adm-pill '+(done?'adm-done':'')}>{done?'Daily session complete':total?'Today’s plan':'No tasks yet'}</span><div className="adm-bar" role="progressbar" aria-label="Assigned work complete" aria-valuemin={0} aria-valuemax={total||1} aria-valuenow={completed}><span style={{width:total?100*completed/total+'%':'0%'}}/></div></div></section>
    {done&&<div className="adm-complete" role="status"><h3>Today's task session is complete.</h3><p>No extra tasks are invented. Return tomorrow for the next teacher-assigned plan. Any released question review remains optional below.</p></div>}
    <div className="adm-grid"><section className="adm-card adm-tasks"><div className="adm-section-heading"><div><span className="adm-kicker">TODAY'S SCHEDULE</span><h2>Assigned work</h2></div><span>{total} task{total===1?'':'s'}</span></div>
     {Object.entries(groups).map(([subject,items])=><div key={subject} className="adm-subject"><h3>{subject}</h3>{items.map(t=><article key={t.id} className="adm-task"><div className="adm-task-type">{t.type==='quiz'?'Q':'A'}</div><div className="adm-task-title"><b>{t.title}</b><small>{t.type==='quiz'?'Quiz / test':'Assignment'}{safeDate(t.dueDate)?' · Due '+dateLabel(safeDate(t.dueDate)):''}</small></div><span className={'adm-status '+(completeStatus(t.status)?'is-complete':'')}>{statuses[t.status]}</span>{t.canOpen&&!completeStatus(t.status)&&!done&&typeof openTask==='function'&&<button className="adm-outline" disabled={busy||loading} onClick={()=>openTask(t)}>Open task</button>}</article>)}</div>)}
     {!total&&<p>No published work is assigned for this programme today.</p>}
    </section><aside className="adm-card adm-priorities"><span className="adm-kicker">TEACHER'S FOCUS</span><h2>Important questions</h2><p>Only selected assigned question references. Answers stay locked until the teacher’s release and a legitimate completed attempt.</p>{Object.entries(priorityGroups).map(([subject,qs])=><div key={subject}><h3>{subject}</h3>{qs.map(q=><div key={refKey(q)} className="adm-priority"><span>Question {q.number}</span><button disabled={!q.reviewAvailable||busy||loading||!completedQuizzes.some(t=>t.id===q.taskId)} className="adm-link" onClick={()=>{choose(q);document.getElementById('adm-question-review')?.scrollIntoView({block:'nearest',behavior:'smooth'})}}>{q.reviewAvailable&&completedQuizzes.some(t=>t.id===q.taskId)?'Select for review':'Locked'}</button></div>)}</div>)}{!plan.priorities.length&&<p className="adm-empty-small">No teacher-selected focus questions available yet.</p>}</aside></div>
    {completedQuizzes.length>0&&<section className="adm-card adm-review" id="adm-question-review"><span className="adm-kicker">OPTIONAL QUESTION REVIEW</span><h2>Well done! Which question did you not understand?</h2><p>Choose an exact question from a legitimately completed assigned quiz. No active or unreleased answer can be shown.</p>
     {eligibleRefs.length>0?<><label>Completed, released question<select aria-label="Assigned question to review" value={selectedRef} disabled={busy||loading} onChange={e=>{const q=eligibleRefs.find(q=>refKey(q)===e.target.value);if(q)choose(q);else resetReview()}}><option value="">Select exact question</option>{eligibleRefs.map(q=><option key={refKey(q)} value={refKey(q)}>{tasks.find(t=>t.id===q.taskId)?.title} · Q{q.number} · {q.subject}</option>)}</select></label><button className="adm-gold" disabled={!selected||busy||loading} onClick={()=>explain()}>{busy?'Checking approved review…':'Explain selected question'}</button></>:<p className="adm-empty-small">No completed question is approved for explanation yet. Teacher release is required.</p>}
     {explanation&&<div className={'adm-answer '+(['locked','unavailable'].includes(explanation.kind)?'adm-locked':'')}><strong>{explanation.kind==='verified'?'Verified review':explanation.kind==='guided'?'Guided explanation':'Review currently unavailable'} · Q{explanation.questionNumber}</strong><BnaFormattedMessage text={explanation.reply}/>{typeof explanation.source==='string'&&<small>{explanation.source}</small>}</div>}
    </section>}
    {Array.isArray(plan.gaps)&&plan.gaps.length>0&&<details className="adm-gaps"><summary>Availability notes</summary><ul>{plan.gaps.map((g,i)=><li key={i}>{String(g)}</li>)}</ul></details>}
    <footer className="adm-footer">Dates and daily plan use Pakistan time. Current task status is rechecked from the published teacher work when you refresh.</footer>
   </>}
  </>}
 </section>
}
