import {useEffect,useRef,useState} from 'react';
import '../styles/TeacherLearningPlanReview.css';
const validVersion=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const labels={schedule:'Study schedule', 'topic-difficulty':'Topic difficulty','access-to-resources':'Access to resources','need-teacher-help':'Requested teacher help','prefer-not-to-say':'Prefer not to say',other:'Other'};
const goals={'exam-preparation':'Exam preparation','build-confidence':'Build confidence','consistent-revision':'Consistent revision','catch-up':'Catch up','strengthen-concepts':'Strengthen concepts'};
const base='teacher-learning-plan/';
async function request(token,path,body,signal){
 const r=await fetch('/api/'+base+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal,cache:'no-store'});
 const d=await r.json().catch(()=>({}));
 if(!r.ok){const error=Error(d.error||'Learning plan review unavailable.');error.status=r.status;throw error}return d
}
const query=(code,student)=>'?classCode='+encodeURIComponent(code)+(student?'&studentRef='+encodeURIComponent(student):'');
function PlanOption({option,selected,onSelect,disabled,active=false}){
 return <article className={'tlp-option '+(selected?'tlp-selected':'')+(active?' tlp-active':'')}>
  <header><span className="tlp-letter">{option.code}</span><div><h4>{option.label}</h4><small>{option.weeklyMinutes} minutes per week</small></div>{active?<span className="tlp-pill tlp-green">Active</span>:<label className="tlp-choice"><input type="radio" name="teacher-plan-option" checked={selected} onChange={onSelect} disabled={disabled}/> Select</label>}</header>
  {option.note&&<p>{option.note}</p>}
  {option.focusSloCodes?.length>0&&<p className="tlp-focus">Focus SLOs: {option.focusSloCodes.join(', ')}</p>}
  <ul>{(option.sessions||[]).map((s,i)=><li key={i}><b>{s.day}</b><span>{s.minutes} min{ s.preferredTime&&s.preferredTime!=='flexible'?' · '+s.preferredTime:''}</span><span>{s.activity}</span></li>)}</ul>
 </article>
}
export default function TeacherLearningPlanReview({session,classCode,classTitle,roster=[],api=request}){
 const token=session?.token||'',teacher=session?.role==='teacher';
 const [students,setStudents]=useState([]),[student,setStudent]=useState(''),[state,setState]=useState(null),[scopeState,setScopeState]=useState('idle'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[option,setOption]=useState(''),[action,setAction]=useState(''),[feedback,setFeedback]=useState(''),[attested,setAttested]=useState(false),[notesOpen,setNotesOpen]=useState(false);
 const epoch=useRef(0),readEpoch=useRef(0),controller=useRef(null),busyLock=useRef(false),stateController=useRef(null);
 const selected=students.find(s=>s.studentRef===student);
 function clearDecision(){setOption('');setAction('');setFeedback('');setAttested(false);setNotesOpen(false)}
 function clearState(){setState(null);clearDecision();setNotice('');setError('')}
 useEffect(()=>{
  const e=++epoch.current;readEpoch.current++;controller.current?.abort();stateController.current?.abort();controller.current=new AbortController();setStudents([]);setStudent('');clearState();setBusy(false);busyLock.current=false;setScopeState('idle');
  if(!teacher||!token||!classCode)return;
  setScopeState('loading');
  api(token,'scope'+query(classCode),undefined,controller.current.signal).then(d=>{
   if(e!==epoch.current)return;if(d.classCode!==classCode||!Array.isArray(d.students))throw Error('Assigned class could not be verified.');
   const valid=d.students.filter(s=>typeof s.studentRef==='string'&&typeof s.studentAccountId==='string');setStudents(valid);setScopeState('ready')
  }).catch(err=>{if(e===epoch.current&&err.name!=='AbortError'){setScopeState('error');setError(err.message)}})
  return ()=>{epoch.current++;readEpoch.current++;controller.current?.abort();stateController.current?.abort()}
 },[teacher,token,classCode,api]);
 async function load(ref,{preserveNotice=false}={}){
  if(!students.some(s=>s.studentRef===ref))return;const e=epoch.current,r=++readEpoch.current;
  stateController.current?.abort();stateController.current=new AbortController();
  setState(null);clearDecision();if(!preserveNotice)setNotice('');setError('');setBusy(true);busyLock.current=true;
  try{const d=await api(token,'state'+query(classCode,ref),undefined,stateController.current.signal);if(e!==epoch.current||r!==readEpoch.current)return;
   if(d.classCode!==classCode)throw Error('Class scope changed. Please select the class again.');setState(d)}
  catch(err){if(e===epoch.current&&r===readEpoch.current&&err.name!=='AbortError')setError(err.message)}
  finally{if(e===epoch.current&&r===readEpoch.current){setBusy(false);busyLock.current=false}}
 }
 function select(ref){if(busyLock.current)return;setStudent(ref);clearState();if(ref)load(ref)}
 function selectAction(next){setAction(next);setAttested(false);if(next!=='approve')setOption('')}
 function selectOption(code){setOption(code);setAction('approve');setAttested(false)}
 const pending=state?.pending,active=state?.active;
 const canDecide=teacher&&selected&&pending?.status==='pending'&&validVersion(pending.version)&&!state.optedOut&&!busy&&attested&&(['approve','decline','revision'].includes(action))&&(action==='approve'?pending.options?.some(o=>o.code===option):action==='revision'?!!feedback.trim():true);
 async function decide(){
  if(!canDecide||busyLock.current)return;
  const e=epoch.current,ref=student,p=pending.version,decision=action==='approve'?'approve':'reject',chosen=decision==='approve'?option:null;
  const teacherFeedback=action==='revision'?('Revision requested: '+feedback.trim()).slice(0,500):feedback.trim().slice(0,500);
  busyLock.current=true;setBusy(true);setError('');setNotice('');setAttested(false);
  try{
   const d=await api(token,'decision',{classCode,studentRef:ref,version:p,decision,selectedCode:chosen,attested:true,teacherFeedback:teacherFeedback||null},controller.current.signal);
   if(e!==epoch.current)return;
   if(d.classCode!==classCode||d.review?.version!==p||d.review?.status!==(decision==='approve'?'active':'rejected'))throw Error('Decision could not be verified. Refresh before retrying.');
   setNotice(decision==='approve'?'Selected plan approved and activated.':action==='revision'?'Revision requested; pending plan rejected. Any previous approved plan remains active.':'Pending plan declined. Any previous approved plan remains active.');
   await load(ref,{preserveNotice:true});
  }catch(err){
   if(e!==epoch.current)return;
   if(err.status===409){setNotice('Plan changed since review. The current version has been refreshed; review and attest again.');await load(ref,{preserveNotice:true})}
   else {setError(err.message);setNotice('Decision not verified. Refresh the current plan before another attempt.');setState(null);clearDecision()}
  }finally{if(e===epoch.current){setBusy(false);busyLock.current=false}}
 }
 const approved=active?.options?.find(o=>o.code===active.selectedCode);
 return <section className="tlp-review" aria-label="Teacher learning plan review">
  <div className="tlp-hero"><div><span className="tlp-kicker">FACULTY STUDIO · PRIVATE ACADEMIC SUPPORT</span><h2>Learning plan review</h2><p>Review each student’s actual routine and evidence. Only your explicit attested decision activates a proposed plan.</p></div><span className="tlp-pill">Assigned teacher only</span></div>
  {!teacher||!token?<p className="tlp-alert">Sign in with an assigned teacher account.</p>:<>
   <section className="tlp-selection"><div><small>Current class</small><strong>{classTitle||classCode||'Select your class'}</strong><p>{scopeState==='ready'?students.length+' eligible pilot student(s)':scopeState==='loading'?'Verifying assigned roster…':'No eligible roster verified.'}</p></div><label>Select student<select aria-label="Pilot student" value={student} disabled={busy||scopeState!=='ready'} onChange={e=>select(e.target.value)}><option value="">Choose one student</option>{students.map(s=><option key={s.studentRef} value={s.studentRef}>{roster.find(r=>r.class_code===classCode&&r.account_id===s.studentAccountId)?.full_name ? roster.find(r=>r.class_code===classCode&&r.account_id===s.studentAccountId).full_name+' · '+s.studentAccountId : s.studentAccountId}</option>)}</select></label>{selected&&<button type="button" className="tlp-outline" disabled={busy} onClick={()=>load(student)}>Refresh review</button>}</section>
   {notice&&<p className="tlp-notice" role="status">{notice}</p>}{error&&<p className="tlp-alert" role="alert">{error}</p>}
   {busy&&!state&&<p role="status">Loading the selected student’s plan…</p>}
   {scopeState==='ready'&&!students.length&&<p>No assigned students are enabled for the learning-plan pilot in this class.</p>}
   {state&&selected&&<>
    <div className="tlp-grid"><section className="tlp-card"><h3>Student routine</h3>{state.optedOut?<p>Student opted out of planning. No decision is available.</p>:state.intake?<dl><dt>Available days</dt><dd>{state.intake.availableDays?.join(', ')||'Not supplied'}</dd><dt>Minutes per day</dt><dd>{state.intake.minutesPerDay}</dd><dt>Preferred time</dt><dd>{state.intake.preferredTime}</dd><dt>Goals</dt><dd>{state.intake.goals?.map(x=>goals[x]||x).join(', ')||'Not supplied'}</dd></dl>:<p>No student routine submitted.</p>}</section>
     <section className="tlp-card"><h3>Verified learning evidence</h3>{state.progress?.status!=='available'?<p>Not enough verified assessment evidence to estimate mastery.</p>:<div>{state.progress.slo?.map((s,i)=><div key={i} className="tlp-evidence"><b>{s.sloCode}</b><span>{s.aggregatePercent==null?'Not established':s.aggregatePercent+'%'} · latest {s.windowDistinctTests??0} verified tests · {String(s.status||'').replace(/_/g,' ')}<br/>{s.distinctTests} total distinct tests{typeof s.historicalAggregatePercent==='number'?' · Historical average: '+s.historicalAggregatePercent+'%':''}</span></div>)}</div>}{state.progress?.activity&&<p>Last {state.progress.activity.windowDays} days: {state.progress.activity.attendanceRecords} attendance records, {state.progress.activity.teacherRecordedTests} recorded tests.</p>}<small>Evidence only, never a guessed grade or automated mastery claim.</small></section>
    </div>
    {state.checkIn&&<section className="tlp-card tlp-checkin"><h3>Optional student check-in</h3><p>{state.checkIn.hasResponse&&state.checkIn.response? 'Student voluntarily shared with the assigned teacher only.': 'No voluntary reason shared. Do not infer a reason or pressure the student to provide one.'}</p>{state.checkIn.hasResponse&&state.checkIn.response&&<><span className="tlp-pill">{labels[state.checkIn.response.category]||'Other response'}</span>{state.checkIn.response.note&&<><button type="button" className="tlp-outline" onClick={()=>setNotesOpen(v=>!v)}>{notesOpen?'Hide private note':'View private note'}</button>{notesOpen&&<p className="tlp-note">{state.checkIn.response.note}</p>}</>}</>}<small>Private support only. Do not share this reason with an AI model, parent, or another unassigned person.</small></section>}
    {approved&&<section className="tlp-card"><h3>Current approved plan</h3><PlanOption option={approved} active/><p className="tlp-muted">This plan remains active until an approved revision replaces it, or the student opts out.</p></section>}
    {pending&&!state.optedOut?<section className="tlp-card tlp-pending"><div className="tlp-section-head"><div><span className="tlp-kicker">REVIEW REQUIRED</span><h3>Proposed plans A · B · C</h3></div><span className="tlp-pill">Awaiting review</span></div><p>Review the exact proposed schedule. Selecting an option does not approve it.</p><div className="tlp-options">{pending.options?.map(o=><PlanOption key={o.code} option={o} selected={option===o.code&&action==='approve'} onSelect={()=>selectOption(o.code)} disabled={busy}/>)}</div>
     <div className="tlp-version"><small>Exact review version</small><code>{pending.version}</code></div>
     <fieldset className="tlp-decision" disabled={busy}><legend>Teacher decision</legend>{[['approve','Approve selected plan'],['revision','Request revision'],['decline','Decline pending plan']].map(([v,l])=><label key={v}><input type="radio" name="teacher-plan-decision" value={v} checked={action===v} onChange={()=>selectAction(v)}/>{l}</label>)}</fieldset>
     <label className="tlp-feedback">Academic feedback {action==='revision'?'(required for revision)':'(optional)'}<textarea aria-label="Academic feedback" value={feedback} onChange={e=>{setFeedback(e.target.value);setAttested(false)}} disabled={busy} maxLength={action==='revision'?480:500} placeholder="Keep feedback to academic routines, resources, or study goals. Do not include private health, family, or contact details."/></label>
     {action==='revision'&&<p className="tlp-muted">Requesting revision rejects this exact pending proposal with your feedback. The student can submit an updated routine; no replacement plan activates automatically.</p>}
     <label className="tlp-attest"><input type="checkbox" checked={attested} disabled={busy||!action} onChange={e=>setAttested(e.target.checked)}/> I have reviewed this exact student, class, plan version and academic evidence. I attest that this is my deliberate decision.</label>
     <div className="tlp-footer"><button type="button" className="tlp-gold" disabled={!canDecide} onClick={decide}>{busy?'Saving decision…':action==='approve'?'Approve Plan '+(option||'—'):action==='revision'?'Request revision':action==='decline'?'Decline exact pending plan':'Choose a decision'}</button><small>No automatic approvals or external communications.</small></div>
    </section>:<section className="tlp-card"><h3>No pending proposal</h3>{state.review?.status==='rejected'&&<p>Previous proposal declined or returned for revision. {state.review.teacherFeedback||''}</p>}<p>{state.optedOut?'The student has withdrawn their plan.':'Await a student-submitted routine. No approval is available.'}</p></section>}
   </>}
  </>}
 </section>
}
