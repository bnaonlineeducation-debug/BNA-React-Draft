import {useEffect,useState,useRef} from 'react';
import {Blocks} from './AcademicPractice';
import {MathText,WorkedAnswer} from './AcademicMath';

export default function AcademicBulkReview({token,classCode,onChanged}) {
 const [batch,setBatch]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState(''),[flaggedOnly,setFlaggedOnly]=useState(false),[page,setPage]=useState(0),[attested,setAttested]=useState(false),[typed,setTyped]=useState('');
 const epoch=useRef(0);
 useEffect(()=>{epoch.current++;setBatch(null);setError('');setStatus('');setBusy(false);setPage(0);setFlaggedOnly(false);setAttested(false);setTyped('');},[token,classCode]);
 async function request(path,body){
  const r=await fetch('/api/teacher-academic/bulk/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(data.error||'Bulk review unavailable.');
  return data;
 }
 async function run(fn){
  if(busy)return;
  const e=epoch.current;setBusy(true);setError('');setStatus('');
  try{await fn(()=>epoch.current===e);}catch(err){if(epoch.current===e)setError(err.message);}
  finally{if(epoch.current===e)setBusy(false);}
 }
 const load=()=>run(async active=>{
  const data=await request('manifest?classCode='+encodeURIComponent(classCode));
  if(active()){setBatch(data);setPage(0);setTyped('');setAttested(false);}
 });
 const decision=batch?.canApprove?'approve':batch?.canRelease?'release':null;
 const phrase=decision==='approve'?batch?.approvalPhrase:batch?.releasePhrase;
 const text=decision==='approve'?batch?.approvalAttestation:batch?.releaseAttestation;
 function submit(){
  if(!batch||!decision||!attested||typed!==phrase)return;
  run(async active=>{
   const result=await request('decision',{classCode,decision,manifestHash:batch.manifestHash,attested:true,confirmation:typed});
   if(!active())return;
   // After success, disable decisions immediately; fetch authoritative current status before any next action.
   setBatch(null);setTyped('');setAttested(false);setStatus(result.decision==='approve'?'All exact versions approved and still locked. Release is a separate decision.':'All exact versions released. Availability begins only when the student feature is enabled and remains while students are eligible.');
   onChanged?.();
   const fresh=await request('manifest?classCode='+encodeURIComponent(classCode));
   if(active()){setBatch(fresh);setPage(0);}
  });
 }
 const list=batch?.items.filter(row=>!flaggedOnly||row.reviewFlags)||[], pages=Math.ceil(list.length/12);
 const shown=list.slice(page*12,page*12+12);
 return <article className="bna-academic-card" aria-label="Grade 9 Mathematics exact bulk review">
  <h3>Grade 9 Mathematics · 433 exact-version review</h3>
  <p>Private, class-authorized review of this fixed manifest only. Held records and other subjects are excluded. Approval keeps all items locked; release is separate and never enables the global student feature.</p>
  {!batch&&<button className="bna-btn bna-btn-gold" disabled={busy} onClick={load}>{busy?'Loading exact manifest…':'Load exact 433-item manifest'}</button>}
  {error&&<p role="alert" className="bna-academic-alert">{error}</p>}
  {status&&<p role="status">{status}</p>}
  {batch&&<>
   <p><strong>{batch.count} exact versions · {batch.flagged} review-sensitive flags · {batch.expectedAssets} linked question assets</strong></p>
   <p>Manifest SHA-256: <code style={{overflowWrap:'anywhere'}}>{batch.manifestHash}</code></p>
   <p>The questions and worked answers below are the exact protected current versions. Personally review all, including the flagged items, before you attest. Release makes these questions durably available to all authorized enrolled Grade 9 Mathematics students when the separate student feature is on. It does not release the 293 holds.</p>
   <label><input type="checkbox" checked={flaggedOnly} disabled={busy} onChange={e=>{setFlaggedOnly(e.target.checked);setPage(0);}}/> Show only review-sensitive items ({batch.flagged})</label>
   <p><strong>Page {page+1} of {Math.max(1,pages)}</strong> · {list.length} items</p>
   <div className="bna-academic-review-actions"><button className="bna-btn" disabled={busy||page===0} onClick={()=>setPage(x=>x-1)}>Previous</button><button className="bna-btn" disabled={busy||page+1>=pages} onClick={()=>setPage(x=>x+1)}>Next</button></div>
   {shown.map(({item:x,reviewFlags,approvalState,releaseState})=><details key={x.itemId} className="bna-academic-card">
    <summary><strong>{x.chapter} · {x.kind.toUpperCase()}</strong> · {x.itemId} · {approvalState}/{releaseState} {reviewFlags?' · REVIEW FLAG':''}</summary>
    {reviewFlags&&<p role="note" className="bna-academic-alert">Review-sensitive: {reviewFlags}</p>}
    <h4><MathText text={x.stem} segments={x.presentation.mathSegments}/></h4><Blocks item={x} token={token} teacher/>
    {x.kind==='mcq'&&x.options.map((o,i)=><div className="bna-academic-option" key={i}><strong>{'ABCD'[i]}.</strong><span><MathText text={o} field={'ABCD'[i]} segments={x.presentation.mathSegments}/><Blocks item={x} token={token} teacher position={'ABCD'[i]}/></span></div>)}
    <p className="bna-academic-source">{x.source.type==='original-exam'?'Original exam: ':'Blueprint source-local: '}{[x.source.year,x.source.paper,x.source.question,x.source.label,x.source.edition].filter(Boolean).join(' · ')}</p>
    <div className="bna-academic-feedback"><h4>Reviewed answer</h4>{x.kind==='mcq'&&<p>Correct option {'ABCD'[x.answer.correctIndex]}</p>}<WorkedAnswer answer={x.answer}/></div>
    <small style={{overflowWrap:'anywhere'}}>Exact version {x.version}</small>
   </details>)}
   <div className="bna-academic-review-actions"><button className="bna-btn" disabled={busy||page===0} onClick={()=>setPage(x=>x-1)}>Previous</button><button className="bna-btn" disabled={busy||page+1>=pages} onClick={()=>setPage(x=>x+1)}>Next</button></div>
   {batch.released?<p role="status">The batch has been released. Enrollment and the student feature remain separate gates.</p>:decision?<fieldset disabled={busy}>
    <legend>{decision==='approve'?'Approve all exact versions (locked)':'Release this same approved manifest'}</legend>
    <label><input type="checkbox" checked={attested} onChange={e=>setAttested(e.target.checked)}/> {text}</label>
    <label>Type <strong>{phrase}</strong><input type="text" autoComplete="off" value={typed} onChange={e=>setTyped(e.target.value)}/></label>
    <button className="bna-btn bna-btn-gold" disabled={busy||!attested||typed!==phrase} onClick={submit}>{decision==='approve'?'Approve 433 exact versions (locked)':'Release 433 exact approved versions'}</button>
   </fieldset>:<p role="note">A mixed, changed, or differently assigned batch cannot be approved or released in bulk.</p>}
   <button className="bna-btn" disabled={busy} onClick={load}>Refresh exact manifest and status</button>
  </>}
 </article>;
}
