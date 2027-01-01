import {useEffect,useState} from 'react';
import AcademicBulkReview from './AcademicBulkReview';
import {Blocks} from './AcademicPractice';
import {MathText,WorkedAnswer} from './AcademicMath';
import '../styles/AcademicPractice.css';
export default function AcademicReview({session}){
 const token=session?.token||'';
 const [classes,setClasses]=useState([]),[classCode,setClassCode]=useState(''),[items,setItems]=useState([]),[next,setNext]=useState(null),[selected,setSelected]=useState(null),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function api(path,body){
  const r=await fetch('/api/teacher-academic/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Review unavailable.');return d;
 }
 useEffect(()=>{let alive=true;api('scope').then(d=>{if(alive){setClasses(d.classes);setClassCode(d.classes[0]?.classCode||'');}}).catch(e=>{if(alive)setError(e.message);});return()=>{alive=false;};},[token]);
 useEffect(()=>{let alive=true;setItems([]);setSelected(null);setChecked(false);setNext(null);if(classCode)api('items?classCode='+encodeURIComponent(classCode)).then(d=>{if(alive){setItems(d.items);setNext(d.next);}}).catch(e=>{if(alive)setError(e.message);});return()=>{alive=false;};},[classCode,token]);
 async function run(fn){if(busy)return;setBusy(true);setError('');try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function select(id){setChecked(false);setSelected(await api('item/'+encodeURIComponent(id)));}
 const x=selected?.item;
 function decision(value){return run(async()=>{
  await api('item/'+encodeURIComponent(x.itemId)+'/decision',{version:x.version,decision:value,attested:checked});
  const fresh=await api('item/'+encodeURIComponent(x.itemId));setSelected(fresh);setChecked(false);
  setItems(old=>old.map(i=>i.itemId===x.itemId?{...i,approvalState:fresh.approvalState,releaseState:fresh.releaseState}:i));
 });}
 return <section className="bna-academic-panel">
  <div className="bna-academic-hero"><p>FACULTY · PRIVATE REVIEW</p><h2>Academic Content Review</h2><p>Review the exact source, answer, and presentation. Approval alone keeps a question locked. Release is a separate deliberate decision; the global student feature must also be enabled.</p></div>
  {error&&<p role="alert" className="bna-academic-alert">{error}</p>}
  <label>My active class<select disabled={busy} value={classCode} onChange={e=>setClassCode(e.target.value)}>{classes.map(c=><option key={c.classCode} value={c.classCode}>Grade {c.grade} · {c.subject} · {c.classCode}</option>)}</select></label>
  {classes.some(c=>c.classCode===classCode&&c.grade===9&&c.subject==='mathematics')&&<AcademicBulkReview key={classCode} token={token} classCode={classCode} onChanged={()=>{setSelected(null);setChecked(false);api('items?classCode='+encodeURIComponent(classCode)).then(d=>{setItems(d.items);setNext(d.next);}).catch(e=>setError(e.message));}}/>}
  {x?<article className="bna-academic-card"><small>{x.chapter} · {x.slo} · {x.kind.toUpperCase()} · {selected.approvalState} / {selected.releaseState}</small><h3><MathText text={x.stem} segments={x.presentation.mathSegments}/></h3><Blocks item={x} token={token} teacher/>
   {x.kind==='mcq'&&x.options.map((o,i)=><div className="bna-academic-option" key={i}><strong>{'ABCD'[i]}.</strong><span><MathText text={o} field={'ABCD'[i]} segments={x.presentation.mathSegments}/><Blocks item={x} token={token} teacher position={'ABCD'[i]}/></span></div>)}
   <p className="bna-academic-source">{x.source.type==='original-exam'?'Original exam: ':'Blueprint source-local: '}{[x.source.year,x.source.paper,x.source.question,x.source.label,x.source.edition].filter(Boolean).join(' · ')}</p>
   <div className="bna-academic-feedback"><h3>Reviewed answer</h3>{x.kind==='mcq'&&<p>Correct option {'ABCD'[x.answer.correctIndex]}</p>}<WorkedAnswer answer={x.answer}/></div>
   <small>Version {x.version}</small>
   <label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)} disabled={busy}/> I personally verified this exact question, answer, source and presentation before making this decision.</label>
   <div className="bna-academic-review-actions">
    <button className="bna-btn bna-btn-gold" disabled={busy||!checked} onClick={()=>decision('approve')}>Approve exact version (locked)</button>
    <button className="bna-btn bna-btn-gold" disabled={busy||!checked||selected.approvalState!=='approved'} onClick={()=>decision('release')}>Release approved question</button>
    <button className="bna-btn" disabled={busy} onClick={()=>decision('lock')}>Lock</button>
    <button className="bna-btn" disabled={busy} onClick={()=>decision('revoke')}>Revoke approval</button>
    <button className="bna-btn" disabled={busy} onClick={()=>{setSelected(null);setChecked(false);}}>Back to queue</button>
   </div>
  </article>:<><h3>Independently reviewed queue</h3>{!items.length&&<p>No review candidates available for this class.</p>}<div className="bna-academic-list">{items.map(i=><button key={i.itemId} className="bna-academic-card" disabled={busy} onClick={()=>run(()=>select(i.itemId))}><small>{i.chapter} · {i.kind.toUpperCase()} · {i.approvalState} / {i.releaseState}</small><MathText text={i.stem} segments={i.mathSegments}/></button>)}</div>{next&&<button className="bna-btn" disabled={busy} onClick={()=>run(async()=>{const d=await api('items?classCode='+encodeURIComponent(classCode)+'&after='+encodeURIComponent(next));setItems(d.items);setNext(d.next);})}>Next review items</button>}</>}
 </section>;
}
