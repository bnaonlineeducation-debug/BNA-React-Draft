import { useEffect, useState } from 'react';
import '../styles/AcademicPractice.css';
import {MathText,WorkedAnswer} from './AcademicMath';

function Asset({itemId, version, assetId, alt, token,teacher=false}) {
 const [url,setUrl]=useState('');
 useEffect(()=>{
  let cancelled=false, blobUrl;
  setUrl('');
  const controller=new AbortController();
  fetch('/api/'+(teacher?'teacher-academic':'student-practice')+'/assets/'+encodeURIComponent(itemId)+'/'+encodeURIComponent(assetId)+'?version='+encodeURIComponent(version),{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
   .then(r=>{if(!r.ok)throw Error();return r.blob();})
   .then(b=>{if(cancelled)return;blobUrl=URL.createObjectURL(b);setUrl(blobUrl);}).catch(()=>{});
  return ()=>{cancelled=true;controller.abort();if(blobUrl)URL.revokeObjectURL(blobUrl);};
 },[itemId,version,assetId,token,teacher]);
 return url?<img className="bna-academic-figure" src={url} alt={alt}/>:<div role="status">Figure loading or unavailable.</div>;
}
export function Blocks({item,token,position='stem',teacher=false}) {
 return item.presentation.blocks.filter(b=>b.type==='table'?position==='stem':b.position===position).map((b,i)=>b.type==='image'?
  <Asset key={item.version+':'+i} itemId={item.itemId} version={item.version} assetId={b.assetId} alt={b.alt} token={token} teacher={teacher}/>:
  <div className="bna-academic-table-wrap" key={i}><table><tbody>{b.rows.map((r,j)=><tr key={j}>{r.map((cell,k)=>b.header&&j===0?<th key={k}>{cell}</th>:<td key={k}>{cell}</td>)}</tr>)}</tbody></table></div>);
}
export default function AcademicPractice({session,compact=false}) {
 const [classes,setClasses]=useState([]),[classCode,setClassCode]=useState(''),[question,setQuestion]=useState(''),[attempt,setAttempt]=useState(null),[answer,setAnswer]=useState(null),[receipt,setReceipt]=useState(null),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const token=session?.token||'';
 async function api(path,body) {
  const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(d.error||'Practice is unavailable.');
  return d;
 }
 function clearAttempt(){setAttempt(null);setAnswer(null);setReceipt(null);setResult(null);}
 useEffect(()=>{
  let alive=true;setClasses([]);setClassCode('');setQuestion('');clearAttempt();
  // Only scope is fetched on initial opening. Never fetch or display a question until a request.
  api('student-practice/scope').then(d=>{if(alive){setClasses(d.classes);setClassCode(d.classes[0]?.classCode||'');}}).catch(e=>{if(alive)setError(e.message);});
  return ()=>{alive=false;};
 },[token]);
 function changeClass(code){setClassCode(code);setQuestion('');clearAttempt();setError('');}
 async function run(fn){
  if(busy)return;
  setBusy(true);setError('');
  try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 function start(){
  const text=question.trim();if(!text||!classCode)return;
  return run(async()=>{clearAttempt();const d=await api('student-practice/start',{classCode,question:text});setAttempt(d);});
 }
 const item=attempt?.item;
 return <section className={'bna-academic-panel'+(compact?' bna-academic-chat-compact':'')}>
  {!compact&&<div className="bna-academic-hero"><p>STUDENT LEARNING STUDIO · PROTECTED PRACTICE</p><h2>BNA AI Practice</h2><p>Ask for a topic or exact question in an enrolled subject. Solutions appear only after you submit and select Show Answer.</p></div>}
  {error&&<p role="alert" className="bna-academic-alert">{error}</p>}
  {!classes.length?<p>Practice is unavailable until a class and its reviewed content are enabled.</p>:<>
   <label>My active class <select disabled={busy} value={classCode} onChange={e=>changeClass(e.target.value)}>{classes.map(c=><option key={c.classCode} value={c.classCode}>Grade {c.grade} · {c.subject} · {c.classCode}</option>)}</select></label>
   {!item&&<p role="status">Ask for a reviewed question when you are ready. For example, “Sets ka 2025 wala question dikhao”.</p>}
   <form className="bna-academic-search" onSubmit={e=>{e.preventDefault();start();}}><label htmlFor={compact?'academic-chat-request':'academic-request'}>Ask BNA AI</label><textarea id={compact?'academic-chat-request':'academic-request'} value={question} onChange={e=>setQuestion(e.target.value)} maxLength={12000} placeholder="Ask for a chapter and year or paste an exact question…" disabled={busy}/><button className="bna-btn bna-btn-gold" disabled={busy||!question.trim()}>Send request</button></form>
   {item&&<article className="bna-academic-card" key={item.itemId}>
    <p>Grade {item.grade} · {item.subject} · {item.kind.toUpperCase()} · {item.chapter}</p><h3><MathText text={item.stem} segments={item.presentation.mathSegments}/></h3><Blocks item={item} token={token}/>
    {item.kind==='mcq'?<fieldset disabled={busy||!!receipt}><legend>Your answer</legend>{item.options.map((opt,i)=><label className="bna-academic-option" key={i}><input type="radio" name={compact?"academic-chat-choice":"academic-choice"} checked={answer===i} onChange={()=>setAnswer(i)}/><strong>{'ABCD'[i]}.</strong><span><MathText text={opt} field={'ABCD'[i]} segments={item.presentation.mathSegments}/><Blocks item={item} token={token} position={'ABCD'[i]}/></span></label>)}</fieldset>:<label>Your working<textarea disabled={busy||!!receipt} maxLength={6000} value={answer??''} onChange={e=>setAnswer(e.target.value)}/></label>}
    <p className="bna-academic-source">{item.source.type==='original-exam'?'Original exam: ':'Blueprint source-local: '}{[item.source.year,item.source.paper,item.source.question,item.source.label,item.source.edition].filter(Boolean).join(' · ')}</p>
    {!receipt?<button disabled={busy||answer===null||(typeof answer==='string'&&!answer.trim())} className="bna-btn bna-btn-gold" onClick={()=>run(async()=>{const d=await api('student-practice/submit',{attemptId:attempt.attemptId,answer});if(d.submitted!==true)throw Error('Attempt was not confirmed.');setReceipt(d);})}>Submit attempt</button>:!result?<div role="status" className="bna-academic-feedback"><p>Attempt submitted. Show the reviewed answer only when you are ready.</p><button className="bna-btn bna-btn-gold" disabled={busy} onClick={()=>run(async()=>setResult(await api('student-practice/reveal',{attemptId:attempt.attemptId,showAnswer:true})))}>Show Answer</button></div>:<div role="status" className="bna-academic-feedback"><h3>{result.kind==='mcq'?(result.correct?'Correct!':'Review the answer'):'Worked solution (not automatically marked)'}</h3>{result.kind==='mcq'&&<p>Correct option: {'ABCD'[result.correctIndex]}</p>}<WorkedAnswer answer={result}/></div>}
    <button className="bna-btn" disabled={busy} onClick={()=>{clearAttempt();setQuestion('');}}>New request</button>
   </article>}
  </>}
 </section>;
}
