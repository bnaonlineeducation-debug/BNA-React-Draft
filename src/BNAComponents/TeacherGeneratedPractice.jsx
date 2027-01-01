import {useEffect,useRef,useState} from 'react';
import '../styles/TeacherGeneratedPractice.css';
const root='teacher-generated-practice/';
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const slo=x=>typeof x==='string'&&/^\d{1,2}\.\d{1,2}\.\d{1,2}$/.test(x);
const pending='pending-teacher-review',reviewed='teacher-reviewed-not-released';
const statuses={ [pending]:'Pending teacher review',[reviewed]:'Teacher reviewed · not released',rejected:'Rejected'};
const uid=()=>globalThis.crypto?.randomUUID?.()||null;
async function request(token,path,body,signal){
 const r=await fetch('/api/'+root+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal,cache:'no-store'});
 const d=await r.json().catch(()=>({}));if(!r.ok){const e=Error(d.error||'Generated practice unavailable.');e.status=r.status;throw e}return d;
}
function validCandidate(c,classCode){
 const d=c?.draft;
 if(!d||!sha(d.version)||d.scope?.classCode!==classCode||Number(d.scope.grade)!==9||d.scope.subject!=='mathematics'||d.origin!=='ai-generated-practice'||!['mcq','short-response'].includes(d.request?.kind)||!slo(d.source?.sloCode)||typeof d.source?.skillLabel!=='string'||!Array.isArray(d.items)||!Array.isArray(d.keys)||d.items.length!==d.keys.length||d.items.length!==d.request.count||d.items.length<1||d.items.length>5||d.studentReleased!==false||d.masteryEligible!==false||!Object.hasOwn(statuses,c.reviewStatus))return false;
 return d.items.every((item,i)=>item&&sha(item.id)&&typeof item.stem==='string'&&item.kind===d.request.kind&&Array.isArray(item.options)&&item.options.every(x=>typeof x==='string')&&item.options.length===(item.kind==='mcq'?4:0)&&d.keys[i]?.id===item.id&&typeof d.keys[i].answer==='string'&&typeof d.keys[i].explanation==='string'&&(item.kind==='mcq'?Number.isInteger(d.keys[i].answerIndex)&&d.keys[i].answerIndex>=0&&d.keys[i].answerIndex<=3:d.keys[i].answerIndex===null));
}
export default function TeacherGeneratedPractice({session,classCode,classTitle,api=request}){
 const teacher=session?.role==='teacher',token=session?.token||'';
 const [scope,setScope]=useState(null),[candidates,setCandidates]=useState([]),[selected,setSelected]=useState(''),[sloCode,setSloCode]=useState(''),[difficulty,setDifficulty]=useState('medium'),[kind,setKind]=useState('mcq'),[count,setCount]=useState(3),[keysOpen,setKeysOpen]=useState(false),[decision,setDecision]=useState(''),[attested,setAttested]=useState(false),[checks,setChecks]=useState({academic:false,duplicate:false,safety:false}),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[hold,setHold]=useState(false);
 const generation=useRef(0),controller=useRef(null),lock=useRef(false);
 const candidate=candidates.find(c=>c.draft.version===selected),draft=candidate?.draft;
 function resetReview(){setKeysOpen(false);setDecision('');setAttested(false);setChecks({academic:false,duplicate:false,safety:false})}
 function clearForm(){setSloCode('');setDifficulty('medium');setKind('mcq');setCount(3)}
 async function list(g,verify=null){
  const data=await api(token,'list?classCode='+encodeURIComponent(classCode),undefined,controller.current?.signal);
  if(g!==generation.current)return null;
  if(data.classCode!==classCode||data.studentReleased!==false||data.masteryEligible!==false||!Array.isArray(data.candidates)||data.candidates.some(c=>!validCandidate(c,classCode)))throw Error('Generated candidate scope or release status could not be verified.');
  if(verify&&!data.candidates.some(c=>c.draft.version===verify.version&&c.reviewStatus===verify.status))throw Error('Candidate state could not be confirmed. Refresh without retrying.');
  setCandidates(data.candidates);return data.candidates;
 }
 async function readScope(g){
  const s=await api(token,'scope?classCode='+encodeURIComponent(classCode),undefined,controller.current?.signal);
  if(g!==generation.current)return null;
  if(s.classCode!==classCode||Number(s.grade)!==9||s.subject!=='mathematics'||!Array.isArray(s.slos))throw Error('Approved Grade 9 Mathematics SLO scope unavailable.');
  const verified=s.slos.filter(x=>slo(x.sloCode)&&typeof (x.skillLabel||x.label)==='string');
  if(new Set(verified.map(x=>x.sloCode)).size!==verified.length)throw Error('Duplicate SLO labels require review.');
  const data={...s,slos:verified};setScope(data);return data;
 }
 useEffect(()=>{
  const g=++generation.current;controller.current?.abort();controller.current=new AbortController();setScope(null);setCandidates([]);setSelected('');resetReview();clearForm();setError('');setNotice('');setHold(false);setBusy(false);setLoading(false);lock.current=false;
  if(!teacher||!token||!classCode)return;
  setLoading(true);readScope(g).then(s=>s?list(g):null).catch(e=>{if(g===generation.current&&e.name!=='AbortError')setError(e.message)}).finally(()=>{if(g===generation.current)setLoading(false)});
  return ()=>{generation.current++;controller.current?.abort()};
 },[teacher,token,classCode,api]);
 const generatedAllowed=scope?.generationEnabled===true;
 const canCreate=teacher&&generatedAllowed&&!hold&&!busy&&!loading&&scope.slos.some(s=>s.sloCode===sloCode)&&['easy','medium','challenging'].includes(difficulty)&&['mcq','short-response'].includes(kind)&&Number.isInteger(count)&&count>=1&&count<=5;
 async function refresh(){
  if(lock.current||!teacher||!classCode)return;
  lock.current=true;setLoading(true);setNotice('');setError('');setSelected('');resetReview();const g=generation.current;
  try{const s=await readScope(g);if(s&&await list(g)){setHold(false);setNotice('Current private candidates refreshed. No generation was retried.');if(!s.slos.some(x=>x.sloCode===sloCode))setSloCode('')}}
  catch(e){if(g===generation.current){setError(e.message);setScope(null);setCandidates([])}}
  finally{if(g===generation.current){setLoading(false);lock.current=false}}
 }
 async function create(){
  if(lock.current||!canCreate)return;
  const requestId=uid();if(!requestId){setError('A secure request ID could not be created. No generation requested.');return}
  const g=generation.current;lock.current=true;setBusy(true);setError('');setNotice('');setSelected('');resetReview();
  try{const d=await api(token,'create',{classCode,request:{requestId,sloCode,difficulty,kind,count}},controller.current?.signal);
   if(g!==generation.current)return;
   if(d.studentReleased!==false||d.masteryEligible!==false||!validCandidate(d.candidate,classCode)||d.candidate.reviewStatus!==pending)throw Error('Candidate creation not verified.');
   await list(g,{version:d.candidate.draft.version,status:pending});if(g!==generation.current)return;
   setSelected(d.candidate.draft.version);setNotice('Fresh draft generated for private teacher review. No answer or candidate was released to students.');
  }catch(e){if(g===generation.current){setError(e.message);setHold(true);setNotice('Generation outcome not confirmed. Refresh the candidate list before intentionally starting a different request. No automatic retry.')}}
  finally{if(g===generation.current){setBusy(false);lock.current=false}}
 }
 function select(version){if(busy||loading)return;setSelected(candidates.some(c=>c.draft.version===version)?version:'');resetReview();setError('');setNotice('')}
 function changeDecision(v){setDecision(v);setAttested(false);setChecks({academic:false,duplicate:false,safety:false})}
 function changeCheck(k,v){setChecks(old=>({...old,[k]:v}));setAttested(false)}
 const canReview=teacher&&candidate?.reviewStatus===pending&&sha(draft.version)&&!busy&&!loading&&attested&&['approve','reject'].includes(decision)&&(decision==='reject'||keysOpen&&checks.academic&&checks.duplicate&&checks.safety);
 async function review(){
  if(lock.current||!canReview)return;
  const g=generation.current,version=draft.version,chosen=decision;lock.current=true;setBusy(true);setError('');setNotice('');setAttested(false);
  try{const d=await api(token,'review',{classCode,version,decision:chosen,attested:true,academicCheck:chosen==='approve'&&checks.academic,duplicateCheck:chosen==='approve'&&checks.duplicate,safetyCheck:chosen==='approve'&&checks.safety},controller.current?.signal);
   if(g!==generation.current)return;
   const expected=chosen==='approve'?reviewed:'rejected';if(d.version!==version||d.status!==expected||d.studentReleased!==false||d.masteryEligible!==false)throw Error('Review decision could not be verified.');
   await list(g,{version,status:expected});if(g!==generation.current)return;resetReview();setNotice(chosen==='approve'?'Teacher review recorded. Candidate remains unreleased and is not mastery evidence.':'Candidate rejected. No student access or grade changed.');
  }catch(e){if(g===generation.current){resetReview();setSelected('');setError(e.message);setNotice('Review not confirmed. Refresh the current version before a new decision.');try{await list(g)}catch{setCandidates([])}}}
  finally{if(g===generation.current){setBusy(false);lock.current=false}}
 }
 return <section className="tgp-review" aria-label="Generated practice candidate review">
  <header className="tgp-hero"><div><small>FACULTY STUDIO · PRIVATE AI PRACTICE LAB</small><h2>Fresh practice candidates</h2><p>Create new original Grade 9 Mathematics exercises from approved SLO labels. Independently verify each question and key before recording a review. Generated practice is never an official past paper.</p></div><span>Review only · not released</span></header>
  {!teacher||!token?<p className="tgp-alert">Sign in with your assigned teacher account.</p>:<>
   <div className="tgp-class"><div><small>Current assigned class</small><strong>{classTitle||classCode||'Select your class'}</strong><p>{loading?'Verifying class and SLO scope…':scope?scope.slos.length+' approved SLO label(s)':'No verified generation scope available.'}</p></div><button className="tgp-outline" disabled={busy||loading||!classCode} onClick={refresh}>Refresh scope and drafts</button></div>
   {error&&<p className="tgp-alert" role="alert">{error}</p>}{notice&&<p className="tgp-notice" role="status">{notice}</p>}
   {scope&&<section className="tgp-card"><div className="tgp-heading"><div><h3>Generate a private draft</h3><p>Only approved, current assessed SLOs. No freeform prompts, names, marks, or student data.</p></div><span className="tgp-pill">{generatedAllowed?'Generation available':'Generation disabled'}</span></div>
    {!generatedAllowed&&<p className="tgp-alert">Provider, safety, or budget approval is not currently verified. Existing private draft review may still be available.</p>}
    <div className="tgp-fields"><label>Approved SLO<select aria-label="Approved SLO" disabled={!generatedAllowed||busy||loading||hold} value={sloCode} onChange={e=>setSloCode(e.target.value)}><option value="">Choose verified skill</option>{scope.slos.map(s=><option key={s.sloCode} value={s.sloCode}>{s.sloCode} · {s.skillLabel||s.label}{Number.isInteger(s.sourcePage)?' (p. '+s.sourcePage+')':''}</option>)}</select></label><label>Difficulty<select aria-label="Difficulty" value={difficulty} onChange={e=>setDifficulty(e.target.value)} disabled={!generatedAllowed||busy||hold}><option value="easy">Easy</option><option value="medium">Medium</option><option value="challenging">Challenging</option></select></label><label>Question type<select aria-label="Question type" value={kind} onChange={e=>setKind(e.target.value)} disabled={!generatedAllowed||busy||hold}><option value="mcq">MCQ</option><option value="short-response">Short response</option></select></label><label>Count<select aria-label="Question count" value={count} onChange={e=>setCount(Number(e.target.value))} disabled={!generatedAllowed||busy||hold}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}</option>)}</select></label></div><button className="tgp-gold" disabled={!canCreate} onClick={create}>{busy?'Working…':'Generate review-only draft'}</button><small>One deliberate generation request. No automatic retry, student publishing, marks or mastery.</small>
   </section>}
   {scope&&<section className="tgp-card"><h3>Private draft library</h3><p>Choose one exact candidate to review. Approval records a teacher review only, never release.</p>{candidates.length===0?<p>No verified candidates in this class.</p>:<div className="tgp-list">{candidates.map(c=><button className={'tgp-row '+(selected===c.draft.version?'tgp-selected':'')} key={c.draft.version} disabled={busy||loading} onClick={()=>select(c.draft.version)}><span><b>{c.draft.source.sloCode} · {c.draft.source.skillLabel}</b><small>{c.draft.request.difficulty} · {c.draft.request.kind} · {c.draft.items.length} question(s)</small></span><span className="tgp-pill">{statuses[c.reviewStatus]}</span></button>)}</div>}</section>}
   {draft&&<section className="tgp-card tgp-draft"><div className="tgp-heading"><div><small>AI-GENERATED · NOT OFFICIAL EXAM CONTENT</small><h3>{draft.source.sloCode} · {draft.source.skillLabel}</h3><p>Verified SLO source page {draft.source.sourcePage} · Original AI practice · {draft.request.difficulty}{typeof draft.providerModel==='string'?' · Model: '+draft.providerModel:''}</p></div><span className="tgp-pill">{statuses[candidate.reviewStatus]}</span></div><div className="tgp-version"><small>Exact immutable candidate version</small><code>{draft.version}</code></div>
    <ol className="tgp-questions">{draft.items.map((item,i)=><li key={item.id}><h4>Q{i+1}. {item.stem}</h4>{item.options.length>0&&<div className="tgp-options">{item.options.map((o,j)=><div key={j}><b>{'ABCD'[j]}.</b> {o}</div>)}</div>}</li>)}</ol>
    <button className="tgp-outline" disabled={busy} onClick={()=>{setKeysOpen(v=>!v);setAttested(false);setChecks({academic:false,duplicate:false,safety:false})}}>{keysOpen?'Hide private answer key':'View private answer key'}</button>
    {keysOpen&&<div className="tgp-key"><h4>Assigned-teacher answer key · independently solve before approval</h4><ol>{draft.keys.map((k,i)=><li key={k.id}><b>Q{i+1}: {Number.isInteger(k.answerIndex)?'ABCD'[k.answerIndex]+'. ':''}{k.answer}</b><p>{k.explanation}</p></li>)}</ol></div>}
    {candidate.reviewStatus===pending&&<div className="tgp-review-form"><h4>Record a review decision</h4><fieldset disabled={busy}><legend>Decision</legend>{[['approve','Approve as reviewed, not released'],['reject','Reject this draft']].map(([v,l])=><label key={v}><input type="radio" name="generated-draft-decision" value={v} checked={decision===v} onChange={()=>changeDecision(v)}/>{l}</label>)}</fieldset>
     {decision==='approve'&&<div className="tgp-checks"><p>Independently verify every question and answer. Open the private key before attesting.</p>{[['academic','Every question, option, solution and SLO alignment has been independently checked and is mathematically correct.'],['duplicate','I checked novelty and verified this is not copied or misleadingly attributed to an official paper.'],['safety','I checked the material is age-appropriate and contains no personal or unsafe information.']].map(([k,l])=><label key={k}><input type="checkbox" checked={checks[k]} disabled={busy||!keysOpen} onChange={e=>changeCheck(k,e.target.checked)}/>{l}</label>)}</div>}
     <label className="tgp-attest"><input type="checkbox" checked={attested} disabled={busy||!decision} onChange={e=>setAttested(e.target.checked)}/> I reviewed this exact candidate version and deliberately record this decision. I understand it remains unavailable to students and does not count towards mastery or marks.</label>
     <button className="tgp-gold" disabled={!canReview} onClick={review}>{decision==='approve'?'Record reviewed, not released':decision==='reject'?'Reject exact candidate':'Choose a review decision'}</button></div>}
   </section>}
  </>}
 </section>
}
