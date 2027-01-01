import {useEffect,useRef,useState} from 'react';
import '../styles/TeacherTutorConsent.css';
const root='teacher-tutor-consent/';
const empty=()=>({evidenceRef:'',evidenceSha256:'',evidenceDate:'',expiresAt:''});
const RECORD='I VERIFIED THIS STUDENT AGE AND CONSENT',REVOKE='REVOKE THIS STUDENT CONSENT';
const shaValid=s=>/^[a-f0-9]{64}$/.test(s)&&!/^0+$/.test(s);
const refValid=s=>/^[A-Za-z0-9][A-Za-z0-9_.:-]{5,95}$/.test(s)&&!/^\+?\d{8,}$/.test(s)&&!s.includes('://');
const knownAge=x=>['13-17','adult'].includes(x);
const dateOnly=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const daysBetween=(a,b)=>(Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000;
async function request(token,path,body,signal){
 const r=await fetch('/api/'+root+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal,cache:'no-store'});
 const d=await r.json().catch(()=>({}));if(!r.ok){const e=Error(d.error||'Consent review is unavailable.');e.status=r.status;throw e}return d;
}
export default function TeacherTutorConsent({session,classCode,classTitle,roster=[],api=request}){
 const token=session?.token||'',teacher=session?.role==='teacher';
 const [rows,setRows]=useState([]),[eligible,setEligible]=useState(false),[selected,setSelected]=useState(''),[form,setForm]=useState(empty),[mode,setMode]=useState(''),[attest,setAttest]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[hashStatus,setHashStatus]=useState('');
 const generation=useRef(0),fileGeneration=useRef(0),controller=useRef(null),lock=useRef(false),fileInput=useRef(null);
 const person=rows.find(s=>s.studentRef===selected),consent=person?.consent;
 function clearEdit(){fileGeneration.current++;if(fileInput.current)fileInput.current.value='';setForm(empty());setMode('');setAttest(false);setHashStatus('')}
 async function readRoster(g,{keepSelection=false,verify=null}={}){
  const d=await api(token,'roster?classCode='+encodeURIComponent(classCode),undefined,controller.current?.signal);
  if(g!==generation.current)return false;
  if(!Array.isArray(d.students))throw Error('Could not verify the eligible roster.');
  const valid=d.students.filter(s=>typeof s.studentRef==='string'&&typeof s.studentAccountId==='string');
  if(verify){const row=valid.find(s=>s.studentRef===verify.ref);if(!row?.consent||row.consent.version!==verify.version||row.consent.status!==verify.status)throw Error('Saved decision could not be confirmed. Refresh before trying again.')}
  setRows(valid);if(!keepSelection||!valid.some(s=>s.studentRef===selected))setSelected('');return true;
 }
 useEffect(()=>{
  const g=++generation.current;controller.current?.abort();controller.current=new AbortController();setRows([]);setEligible(false);setSelected('');clearEdit();setError('');setNotice('');setBusy(false);lock.current=false;setLoading(false);
  if(!teacher||!token||!classCode)return;
  setLoading(true);api(token,'scope',undefined,controller.current.signal).then(async d=>{
   if(g!==generation.current)return;
   if(!Array.isArray(d.classes)||!d.classes.some(c=>c.classCode===classCode&&Number(c.grade)===9&&c.subject==='mathematics'))return;
   setEligible(true);await readRoster(g);
  }).catch(e=>{if(g===generation.current&&e.name!=='AbortError')setError(e.message)}).finally(()=>{if(g===generation.current)setLoading(false)});
  return ()=>{generation.current++;fileGeneration.current++;controller.current?.abort()};
 },[teacher,token,classCode,api]);
 function changeStudent(ref){if(busy||loading)return;setSelected(rows.some(s=>s.studentRef===ref)?ref:'');clearEdit();setError('');setNotice('')}
 function change(field,val){if(field==='evidenceSha256')fileGeneration.current++;setForm(old=>({...old,[field]:val}));setAttest(false);setHashStatus('')}
 function setDecision(next){clearEdit();setMode(next);setError('');setNotice('')}
 async function hashLocal(file){
  if(!file)return;const g=generation.current,f=++fileGeneration.current;setAttest(false);setForm(old=>({...old,evidenceSha256:''}));setHashStatus('Calculating locally…');
  if(file.size>20*1024*1024||!globalThis.crypto?.subtle){setHashStatus('Local hashing unavailable for this file. Paste a verified SHA-256 digest instead.');return}
  try{const bytes=await file.arrayBuffer(),digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
   if(g!==generation.current||f!==fileGeneration.current)return;
   const hex=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');setForm(old=>({...old,evidenceSha256:hex}));setHashStatus('SHA-256 calculated on this device. No file or filename was uploaded.');
  }catch{if(g===generation.current&&f===fileGeneration.current)setHashStatus('Could not calculate locally. Paste a verified SHA-256 digest instead.')}
  finally{if(fileInput.current)fileInput.current.value=''}
 }
 const dateNow=today();
 const canRecord=teacher&&eligible&&person&&knownAge(person.ageBand)&&(!consent||shaValid(consent.version||''))&&mode==='record'&&attest&&!busy&&!loading&&refValid(form.evidenceRef.trim())&&shaValid(form.evidenceSha256.trim().toLowerCase())&&dateOnly(form.evidenceDate)&&dateOnly(form.expiresAt)&&form.evidenceDate<=dateNow&&daysBetween(form.evidenceDate,dateNow)<=366&&form.expiresAt>dateNow&&daysBetween(dateNow,form.expiresAt)<=365;
 const canRevoke=teacher&&eligible&&person&&shaValid(consent?.version||'')&&consent.status!=='revoked'&&mode==='revoke'&&attest&&!busy&&!loading;
 async function submit(){
  if(lock.current||!(canRecord||canRevoke))return;
  lock.current=true;setBusy(true);setError('');setNotice('');setAttest(false);const g=generation.current,ref=selected,record=mode==='record',version=consent?.version||null;
  const payload=record?{classCode,studentRef:ref,expectedVersion:version,evidenceRef:form.evidenceRef.trim(),evidenceSha256:form.evidenceSha256.trim().toLowerCase(),evidenceDate:form.evidenceDate,expiresAt:form.expiresAt,attestation:RECORD}:{classCode,studentRef:ref,expectedVersion:version,attestation:REVOKE};
  try{
   const d=await api(token,record?'record':'revoke',payload,controller.current?.signal);if(g!==generation.current)return;
   if(!d.consent||!shaValid(d.consent.version)||d.consent.status!==(record?'recorded':'revoked'))throw Error('Consent result could not be verified. Refresh before trying again.');
   clearEdit();await readRoster(g,{keepSelection:true,verify:{ref,version:d.consent.version,status:d.consent.status}});
   if(g===generation.current)setNotice(record?'Individual consent evidence recorded and verified in the roster. Student disclosure and all separate tutor safety gates still apply.':'Individual consent revoked and verified in the roster. No AI access is authorized by this consent.');
  }catch(e){
   if(g!==generation.current)return;clearEdit();setError(e.message);setNotice('Consent change not confirmed. Review the current roster before any new decision.');
   if(e.status===409){try{await readRoster(g,{keepSelection:true});if(g===generation.current)setNotice('Consent record changed. Current version refreshed; review and attest again.')}catch{setRows([]);setSelected('')}}
   else{setRows([]);setSelected('')}
  }finally{if(g===generation.current){setBusy(false);lock.current=false}}
 }
 async function refresh(){
  if(lock.current||!eligible)return;lock.current=true;setLoading(true);clearEdit();setNotice('');setError('');const g=generation.current;
  try{await readRoster(g,{keepSelection:true})}catch(e){if(g===generation.current){setRows([]);setSelected('');setError(e.message)}}finally{if(g===generation.current){setLoading(false);lock.current=false}}
 }
 function label(s){const name=roster.find(r=>r.class_code===classCode&&r.account_id===s.studentAccountId)?.full_name;return name?name+' · '+s.studentAccountId:s.studentAccountId}
 return <section className="tcr-review" aria-label="Guardian consent review">
  <header className="tcr-hero"><div><small>FACULTY STUDIO · RESTRICTED AI PILOT</small><h2>Consent evidence review</h2><p>Record permission only after checking authoritative enrollment age and genuine consent evidence for one eligible student. No bulk consent, no assumed permission.</p></div><span>Assigned teacher only</span></header>
  {!teacher||!token?<p className="tcr-alert">Sign in with the authorized assigned teacher account.</p>:<>
   <div className="tcr-class"><div><small>Current class</small><strong>{classTitle||classCode||'Select your class'}</strong><p>{loading?'Verifying assigned pilot roster…':eligible?rows.length+' eligible pilot student(s)':'No verified consent-review scope available.'}</p></div><button className="tcr-outline" disabled={!eligible||busy||loading} onClick={refresh}>Refresh roster</button></div>
   {error&&<p className="tcr-alert" role="alert">{error}</p>}{notice&&<p className="tcr-notice" role="status">{notice}</p>}
   {eligible&&<div className="tcr-roster"><h3>Individual pilot students</h3><p>Choose a student. Status is taken from the protected server; selection does not grant permission.</p>{rows.map(s=><button className={'tcr-roster-row '+(selected===s.studentRef?'tcr-selected':'')} key={s.studentRef} disabled={busy||loading} onClick={()=>changeStudent(s.studentRef)}><span>{label(s)}</span><span className="tcr-pill">{s.consent?.status||'Not recorded'}</span></button>)}</div>}
   {person&&<section className="tcr-card"><h3>{label(person)}</h3><div className="tcr-meta"><div><small>Age band · enrollment verified by server</small><strong>{person.ageBand==='13-17'?'13–17 (guardian consent required)':person.ageBand==='adult'?'18+ (student’s own consent required)':person.ageBand==='ineligible'?'Ineligible age':'Age not verified'}</strong></div><div><small>Evidence status</small><strong>{consent?.status||'Not recorded'}</strong></div><div><small>Student AI disclosure</small><strong>{consent?.disclosed?'Acknowledged':'Not acknowledged'}</strong></div></div>
    {consent&&<dl><dt>Evidence reference</dt><dd>{consent.evidenceRef||'Not supplied'}</dd><dt>Evidence date</dt><dd>{consent.evidenceDate||'—'}</dd><dt>Expiry</dt><dd>{consent.expiresAt||'—'}</dd></dl>}
    {!knownAge(person.ageBand)&&<p className="tcr-alert">Do not record permission without a verified eligible age. Ask the administrator to reconcile authoritative enrollment details; this interface cannot override age.</p>}
    <div className="tcr-actions">{knownAge(person.ageBand)&&<button className="tcr-outline" disabled={busy||loading} onClick={()=>setDecision('record')}>{consent?'Record renewed consent':'Record verified consent'}</button>}{consent?.version&&consent.status!=='revoked'&&<button className="tcr-revoke" disabled={busy||loading} onClick={()=>setDecision('revoke')}>Revoke consent</button>}</div>
    {mode==='record'&&knownAge(person.ageBand)&&<div className="tcr-form"><h4>{person.ageBand==='13-17'?'Verified guardian’s permission':'Verified adult student’s permission'}</h4><p>Use the actual previously received permission. Store only an opaque internal evidence reference and SHA-256 digest; no private proof file is uploaded, and no sensitive details are sent to Luna.</p><label>Opaque evidence reference<input aria-label="Evidence reference" value={form.evidenceRef} onChange={e=>change('evidenceRef',e.target.value)} maxLength={96} placeholder="CONSENT-20270101-01" disabled={busy}/></label><small>Do not use names, phone numbers, emails, message content or shared links.</small>
     <label>Private proof SHA-256<input aria-label="Proof SHA-256" value={form.evidenceSha256} onChange={e=>change('evidenceSha256',e.target.value)} maxLength={64} placeholder="64 hexadecimal characters" disabled={busy}/></label>
     <label className="tcr-file">Or calculate SHA-256 locally from a private evidence file<input type="file" ref={fileInput} aria-label="Calculate proof hash locally" disabled={busy} onChange={e=>hashLocal(e.target.files?.[0])}/></label>{hashStatus&&<p role="status">{hashStatus}</p>}
     <div className="tcr-dates"><label>Actual consent evidence date<input type="date" aria-label="Consent evidence date" value={form.evidenceDate} max={dateNow} onChange={e=>change('evidenceDate',e.target.value)} disabled={busy}/></label><label>Consent expiry date (maximum 365 days ahead)<input type="date" aria-label="Consent expiry date" value={form.expiresAt} min={dateNow} onChange={e=>change('expiresAt',e.target.value)} disabled={busy}/></label></div>
     <p className="tcr-policy">By recording evidence, the assigned teacher confirms that the correct student and consenting person were verified; permission specifically covers this restricted AI pilot and its data handling, and the evidence remains available privately for audit. Student disclosure is separately acknowledged by the student. School/owner settings, privacy protections and safety checks still control access.</p>
     <label className="tcr-attest"><input type="checkbox" checked={attest} disabled={busy} onChange={e=>setAttest(e.target.checked)}/> I verified this student’s authoritative age and the genuine, dated consent covering this AI pilot. I attest this evidence is accurate and not fabricated.</label>
     <button className="tcr-gold" disabled={!canRecord} onClick={submit}>{busy?'Recording…':'Record this student’s verified consent'}</button></div>}
    {mode==='revoke'&&<div className="tcr-form"><h4>Revoke this individual consent</h4><p>This withdraws permission for the exact selected student and current consent version. It does not change any other student record.</p><label className="tcr-attest"><input type="checkbox" checked={attest} disabled={busy} onChange={e=>setAttest(e.target.checked)}/> I confirm that I am revoking this student’s current consent.</label><button className="tcr-revoke" disabled={!canRevoke} onClick={submit}>Confirm individual revocation</button></div>}
   </section>}
  </>}
 </section>
}
