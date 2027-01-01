import {useEffect,useRef,useState} from 'react';
const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const goals=[['exam-preparation','Exam preparation'],['build-confidence','Build confidence'],['consistent-revision','Consistent revision'],['catch-up','Catch up'],['strengthen-concepts','Strengthen concepts']];
const categories=[['schedule','My study schedule'],['topic-difficulty','A difficult topic'],['access-to-resources','Access to resources'],['need-teacher-help','I need teacher help'],['prefer-not-to-say','Prefer not to say'],['other','Other']];
export default function StudentPlanPanel({token,classCode,api}){
 const [data,setData]=useState(null),[available,setAvailable]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[intake,setIntake]=useState({availableDays:[],minutesPerDay:30,preferredTime:'flexible',goals:[]}),[category,setCategory]=useState(''),[note,setNote]=useState('');
 const generation=useRef(0);
 const base='student-learning-plan/';
 async function state(signal){return api(token,base+'state?classCode='+encodeURIComponent(classCode),undefined,signal)}
 useEffect(()=>{
  const g=++generation.current,controller=new AbortController();setData(null);setAvailable(null);setError('');setBusy(false);setCategory('');setNote('');
  if(!classCode)return;
  api(token,base+'scope',undefined,controller.signal).then(d=>{
   if(g!==generation.current)return null;const ok=!!d.enabled&&d.classes?.some(c=>c.classCode===classCode);
   setAvailable(ok);if(!ok)return null;return state(controller.signal);
  }).then(d=>{if(g===generation.current&&d){setData(d);if(d.intake)setIntake(d.intake)}}).catch(e=>{if(g===generation.current&&e.name!=='AbortError')setError(e.message)});
  return ()=>{generation.current++;controller.abort()};
 },[token,classCode,api]);
 async function mutate(path,body){
  if(busy)return;const g=generation.current;setBusy(true);setError('');
  try{await api(token,base+path,{classCode,...body});const d=await state();if(g===generation.current){setData(d);setCategory('');setNote('')}}
  catch(e){if(g===generation.current)setError(e.message)}
  finally{if(g===generation.current)setBusy(false)}
 }
 function toggle(field,key,limit=7){setIntake(old=>({...old,[field]:old[field].includes(key)?old[field].filter(x=>x!==key):old[field].length<limit?[...old[field],key]:old[field]}))}
 if(error&&!data)return <p className="sm-error" role="alert">{error}</p>;
 if(available===null)return <p>Checking plan availability…</p>;
 if(!available)return <p>Study planning is not available for this class yet.</p>;
 if(!data)return <p>Loading your plan…</p>;
 const active=data.active,pending=data.pending,shown=active?.options?.find(o=>o.code===active.selectedCode);
 return <div className="sm-plan-body">
  {error&&<p className="sm-error" role="alert">{error}</p>}
  {shown&&<section className="sm-plan-section"><small>TEACHER-APPROVED PLAN</small><h3>{shown.label}</h3><p>{shown.weeklyMinutes} minutes weekly</p>{shown.focusSloCodes?.length>0&&<p>Focus SLOs: {shown.focusSloCodes.join(', ')}</p>}{shown.sessions?.map((s,i)=><div key={i} className="sm-plan-session"><b>{s.day} · {s.minutes} min</b><span>{s.activity}</span></div>)}{active.teacherFeedback&&<p>{active.teacherFeedback}</p>}</section>}
  {pending&&<section className="sm-plan-section"><small>AWAITING TEACHER REVIEW</small><p>Three possible routines are awaiting your teacher. A plan becomes active only after teacher approval.</p>{pending.options?.map(o=><div className="sm-plan-session" key={o.code}><b>{o.code} · {o.label}</b><span>{o.weeklyMinutes} minutes/week · {o.note}</span></div>)}</section>}
  <section className="sm-plan-section"><small>MY ROUTINE</small><form onSubmit={e=>{e.preventDefault();mutate('intake',{intake})}}><label>Days available</label><div className="sm-plan-days">{days.map(d=><button type="button" key={d} className={intake.availableDays.includes(d)?'selected':''} onClick={()=>toggle('availableDays',d)}>{d}</button>)}</div><label>Minutes each day<input type="number" min="10" max="120" value={intake.minutesPerDay} onChange={e=>setIntake({...intake,minutesPerDay:Number(e.target.value)})}/></label><label>Preferred time<select value={intake.preferredTime} onChange={e=>setIntake({...intake,preferredTime:e.target.value})}>{['flexible','morning','afternoon','evening'].map(v=><option value={v} key={v}>{v}</option>)}</select></label><label>Goals (choose up to 3)</label>{goals.map(([k,v])=><label className="sm-plan-check" key={k}><input type="checkbox" checked={intake.goals.includes(k)} onChange={()=>toggle('goals',k,3)}/>{v}</label>)}<button className="sm-gold" disabled={busy||!intake.availableDays.length||!intake.goals.length||intake.minutesPerDay<10||intake.minutesPerDay>120}>Request teacher-reviewed plan</button></form>{(pending||active)&&<button className="sm-outline" disabled={busy} onClick={()=>{if(window.confirm('Withdraw your learning plan and stop plan check-ins?'))mutate('withdraw',{version:(pending||active).version})}}>Withdraw plan</button>}</section>
  <section className="sm-plan-section"><small>LEARNING EVIDENCE</small>{data.progress?.status!=='available'?<p>Not enough verified assessment evidence yet to estimate mastery.</p>:<>{data.progress.slo?.map((s,i)=><div className="sm-plan-session" key={i}><b>{s.sloCode} · {s.aggregatePercent==null?'Not established':s.aggregatePercent+'%'}</b><span>Latest {s.windowDistinctTests??0} verified tests · {String(s.status||'').replace(/_/g,' ')}</span><span>{s.distinctTests} total distinct tests{typeof s.historicalAggregatePercent==='number'?' · Historical average: '+s.historicalAggregatePercent+'%':''}</span></div>)}</>}{data.progress?.activity&&<div className="sm-plan-session"><b>Last {data.progress.activity.windowDays} days</b><span>Attendance records: {data.progress.activity.attendanceRecords} · Teacher-recorded tests: {data.progress.activity.teacherRecordedTests}</span>{data.progress.activity.aggregateTestPercent!==null&&data.progress.activity.aggregateTestPercent!==undefined&&<span>Recorded test average: {data.progress.activity.aggregateTestPercent}%</span>}</div>}</section>
  {data.checkIn&&!data.checkIn.hasResponse&&<section className="sm-plan-section"><small>OPTIONAL TEACHER CHECK-IN</small><p>{data.checkIn.prompt}</p><form onSubmit={e=>{e.preventDefault();mutate('check-in',{eventId:data.checkIn.eventId,response:{category,...(note.trim()?{note:note.trim()}: {})}})}}><label>What would help?<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Choose an option</option>{categories.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Optional note (assigned teacher only — avoid sensitive health, family or contact details)<textarea maxLength={300} value={note} onChange={e=>setNote(e.target.value)}/></label><button className="sm-gold" disabled={busy||!category}>Share with my teacher</button><small>Your optional response stays with your assigned teacher; it is not shared automatically with a parent or an AI model.</small></form></section>}
 </div>
}
