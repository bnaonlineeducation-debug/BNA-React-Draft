import {useEffect,useRef,useState} from 'react';
import '../styles/AptitudeDailyMentor.css';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const refKey=q=>q.taskId+':'+q.questionId;
const taskValid=t=>t&&['quiz','assignment'].includes(t.type)&&t.id===t.type+':'+String(t.sourceId)&&Array.isArray(t.questions)&&typeof t.title==='string'&&t.questions.every(q=>q.questionId!=null&&Number.isInteger(q.number)&&typeof q.prompt==='string'&&Array.isArray(q.options)&&q.options.length===4&&q.options.every(x=>typeof x==='string'&&x.trim())&&Number.isInteger(q.correctIndex)&&q.correctIndex>=0&&q.correctIndex<=3);
export async function teacherAptitudeRequest(token,path,body,signal){
 const r=await fetch('/api/teacher-aptitude/'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal,cache:'no-store'});
 const d=await r.json().catch(()=>({}));if(!r.ok){const e=Error(d.error||'Aptitude planning unavailable.');e.status=r.status;throw e}return d;
}
export default function TeacherAptitudePlanner({session,classCode,classTitle,scope,api=teacherAptitudeRequest}){
 const teacher=session?.role==='teacher',token=session?.token||'',eligible=scope?.enabled===true&&scope.classes?.some(c=>c.classCode===classCode&&['ECAT','MDCAT'].includes(c.program));
 const [day,setDay]=useState(today()),[state,setState]=useState(null),[taskIds,setTaskIds]=useState([]),[priorities,setPriorities]=useState([]),[attested,setAttested]=useState(false),[selectedQuestion,setSelectedQuestion]=useState(''),[solution,setSolution]=useState(''),[allowModel,setAllowModel]=useState(false),[reviewAttested,setReviewAttested]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const epoch=useRef(0),ctrl=useRef(null),lock=useRef(false);
 function clearReview(){setSelectedQuestion('');setSolution('');setAllowModel(false);setReviewAttested(false)}
 function resetForm(){setTaskIds([]);setPriorities([]);setAttested(false);clearReview()}
 async function read(g,{preserveNotice=false}={}){
  const d=await api(token,'plan?classCode='+encodeURIComponent(classCode)+'&day='+encodeURIComponent(day),undefined,ctrl.current?.signal);
  if(g!==epoch.current)return null;
  if(d.classCode!==classCode||d.day!==day||!Array.isArray(d.tasks)||d.tasks.some(t=>!taskValid(t))||d.plan&&!hash(d.plan.version))throw Error('Day plan scope or exact version could not be verified.');
  setState(d);setTaskIds((d.plan?.taskIds||[]).filter(id=>d.tasks.some(t=>t.id===id)));setPriorities((d.plan?.priorities||[]).filter(q=>d.tasks.some(t=>t.id===q.taskId&&t.questions.some(x=>String(x.questionId)===String(q.questionId)))));setAttested(false);clearReview();if(!preserveNotice)setNotice('');return d
 }
 useEffect(()=>{
  const g=++epoch.current;ctrl.current?.abort();ctrl.current=new AbortController();setState(null);resetForm();setBusy(false);lock.current=false;setError('');setNotice('');
  if(!teacher||!token||!eligible)return;
  setBusy(true);lock.current=true;read(g).catch(e=>{if(g===epoch.current&&e.name!=='AbortError')setError(e.message)}).finally(()=>{if(g===epoch.current){setBusy(false);lock.current=false}});
  return()=>{epoch.current++;ctrl.current?.abort()};
 },[teacher,token,eligible,classCode,day,api]);
 function toggleTask(id){setTaskIds(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);if(taskIds.includes(id))setPriorities(old=>old.filter(q=>q.taskId!==id));setAttested(false)}
 function togglePriority(q){setPriorities(old=>old.some(x=>refKey(x)===refKey(q))?old.filter(x=>refKey(x)!==refKey(q)):old.length<3?[...old,q]:old);setAttested(false)}
 const questions=(state?.tasks||[]).flatMap(t=>t.questions.map(q=>({...q,taskId:t.id,taskTitle:t.title})));
 const currentQuestion=questions.find(q=>refKey(q)===selectedQuestion),canPlan=teacher&&eligible&&state&&!busy&&attested&&taskIds.length>0&&priorities.length<=3&&priorities.every(q=>taskIds.includes(q.taskId)&&questions.some(x=>refKey(x)===refKey(q)));
 const canReview=teacher&&eligible&&currentQuestion&&(!allowModel||state?.modelGuidanceAvailable===true)&&!busy&&reviewAttested&&solution.trim().length>0&&solution.trim().length<=4000&&(!currentQuestion.reviewVersion||hash(currentQuestion.reviewVersion));
 async function save(which){
  if(lock.current||which==='plan'&&!canPlan||which==='review'&&!canReview)return;
  lock.current=true;setBusy(true);setError('');setNotice('');setAttested(false);setReviewAttested(false);const g=epoch.current;
  try{
   const body=which==='plan'?{classCode,day,expectedVersion:state.plan?.version||null,taskIds,priorities,attestation:'APPROVE THIS DAILY PLAN'}:{classCode,taskId:currentQuestion.taskId,questionId:currentQuestion.questionId,expectedVersion:currentQuestion.reviewVersion||null,solutionText:solution.trim(),allowModel,attestation:'VERIFY THIS EXACT QUESTION AND RELEASE AFTER COMPLETION'};
   const d=await api(token,which,body,ctrl.current?.signal);if(g!==epoch.current)return;
   const refreshed=await read(g,{preserveNotice:true});if(!refreshed)return;
   if(which==='plan'){if(!refreshed.plan||!hash(refreshed.plan.version)||JSON.stringify([...refreshed.plan.taskIds].sort())!==JSON.stringify([...body.taskIds].sort())||JSON.stringify(refreshed.plan.priorities.map(refKey).sort())!==JSON.stringify(body.priorities.map(refKey).sort()))throw Error('Saved exact plan could not be verified.')}
   else{if(!hash(d.reviewVersion)||!refreshed.tasks.some(t=>t.id===body.taskId&&t.questions.some(q=>String(q.questionId)===String(body.questionId)&&q.reviewed===true&&q.reviewVersion===d.reviewVersion)))throw Error('Reviewed release could not be verified.')}
   setNotice(which==='plan'?'Exact daily plan saved and verified.':'Exact question review saved. Explanation remains locked until a legitimate completed attempt and closed quiz.');
  }catch(e){if(g===epoch.current){setError(e.message);setNotice('Change not confirmed. Refresh the current day before another deliberate decision.');resetForm();setState(null)}}
  finally{if(g===epoch.current){setBusy(false);lock.current=false}}
 }
 async function refresh(){if(lock.current||!eligible)return;const g=epoch.current;lock.current=true;setBusy(true);setError('');resetForm();try{await read(g)}catch(e){if(g===epoch.current){setError(e.message);setState(null)}}finally{if(g===epoch.current){setBusy(false);lock.current=false}}}
 return <section className="adm-workspace adm-teacher" aria-label="Teacher aptitude daily planner">
  <header className="adm-hero"><div><span className="adm-kicker">FACULTY STUDIO · VANGUARD DAY PLANNER</span><h1>Plan the next sprint</h1><p>Schedule actual assigned tasks and choose up to three important question references for this subject. No generic tasks or automatically revealed answers.</p></div></header>
  {!teacher||!eligible?<p className="adm-alert">This active class is not enabled for teacher aptitude planning.</p>:<>
   <section className="adm-card adm-toolbar"><label>Assigned class<strong className="adm-class-name">{classTitle||classCode}</strong></label><label>Plan date<input aria-label="Plan date" type="date" value={day} onChange={e=>{if(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value))setDay(e.target.value)}} disabled={busy}/></label><button className="adm-outline" disabled={busy} onClick={refresh}>Refresh exact day</button></section>
   {error&&<p role="alert" className="adm-alert">{error}</p>}{notice&&<p role="status" className="adm-complete">{notice}</p>}
   {state&&<><section className="adm-card"><span className="adm-kicker">EXACT PUBLISHED WORK</span><h2>Daily assignments and tests</h2><p>Select only real class tasks. Select up to three important quiz questions from these tasks. Assignments without native question references have no question selector.</p>
    {state.tasks.map(t=><div key={t.id} className="adm-plan-task"><label><input type="checkbox" checked={taskIds.includes(t.id)} disabled={busy} onChange={()=>toggleTask(t.id)}/><b>{t.title}</b><span>{t.type} · {t.status}</span></label>{taskIds.includes(t.id)&&t.questions.length>0&&<div className="adm-plan-questions">{t.questions.map(q=>{const ref={taskId:t.id,questionId:q.questionId},selected=priorities.some(x=>refKey(x)===refKey(ref));return <label key={q.questionId}><input type="checkbox" disabled={busy||!selected&&priorities.length>=3} checked={selected} onChange={()=>togglePriority(ref)}/> Q{q.number}. {q.prompt}</label>})}</div>}</div>)}
    {!state.tasks.length&&<p>No verified class tasks available to plan.</p>}<p>{taskIds.length} selected tasks · {priorities.length}/3 selected focus questions</p>
    {state.plan&&<p className="adm-plan-version">Current exact version: <code>{state.plan.version}</code></p>}
    <label className="adm-attest"><input type="checkbox" checked={attested} disabled={busy||!taskIds.length} onChange={e=>setAttested(e.target.checked)}/> I reviewed the exact assigned class, date, tasks and selected questions. I deliberately approve this daily plan.</label><button className="adm-gold" disabled={!canPlan} onClick={()=>save('plan')}>Approve exact daily plan</button>
   </section>
   <section className="adm-card"><span className="adm-kicker">TEACHER VERIFIED QUESTION HELP</span><h2>Review exact question for later release</h2><p>Write the independently checked solution for one real quiz question. It remains inaccessible to students until the quiz is closed and their own legitimate completed attempt is verified.</p><label>Exact quiz question<select aria-label="Exact quiz question" value={selectedQuestion} disabled={busy} onChange={e=>{clearReview();setSelectedQuestion(e.target.value)}}><option value="">Select assigned question</option>{questions.map(q=><option key={refKey(q)} value={refKey(q)}>{q.taskTitle} · Q{q.number}{q.reviewed?' · reviewed':''}</option>)}</select></label>
    {currentQuestion&&<><div className="adm-plan-original"><b>Q{currentQuestion.number}</b><p>{currentQuestion.prompt}</p><ol type="A">{currentQuestion.options.map((option,i)=><li key={i}>{option}</li>)}</ol><p><strong>Current native answer key (teacher only): {'ABCD'[currentQuestion.correctIndex]}</strong>. Verify the key and independently checked solution before releasing.</p>{currentQuestion.reviewVersion&&<small>Current review version: {currentQuestion.reviewVersion}</small>}</div><label>Teacher-verified solution<textarea aria-label="Teacher-verified solution" maxLength={4000} value={solution} disabled={busy} onChange={e=>{setSolution(e.target.value);setReviewAttested(false)}} placeholder="Enter independently checked academic solution only. No student or private personal details."/></label><label className="adm-attest"><input type="checkbox" checked={allowModel} disabled={busy||state?.modelGuidanceAvailable!==true} onChange={e=>{setAllowModel(e.target.checked);setReviewAttested(false)}}/> Permit limited model-assisted explanation of this exact verified question, subject to all separate safety and quota gates (optional). {state?.modelGuidanceAvailable!==true?'Model guidance is currently disabled.':''}</label><label className="adm-attest"><input type="checkbox" checked={reviewAttested} disabled={busy} onChange={e=>setReviewAttested(e.target.checked)}/> I verified this exact question and solution and release it only after legitimate completion and quiz closure.</label><button className="adm-gold" disabled={!canReview} onClick={()=>save('review')}>Verify exact question for later release</button></>}
   </section></>}
  </>}
 </section>
}
