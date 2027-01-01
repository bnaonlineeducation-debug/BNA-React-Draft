import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import StudentPortal from '../../src/pages/StudentPortal.jsx';
import fixtures from './fixtures.cjs';
import '../../src/index.css';
import '../../src/styles/variables.css';
import '../../src/styles/BnaAiWidget.css';
import '../../src/styles/Glass2027.css';
import '@fortawesome/fontawesome-free/css/all.min.css';
const {schoolDashboard,aptitudeDashboard,aptitudeScope,aptitudeToday}=fixtures;
const isAptitude=location.hash==='#aptitude';
const session={role:'student',accountId:'DEMO-STUDENT',token:'SYNTHETIC-DEMO-TOKEN',fullName:'Demo Learner'};
function memoryStore(){const map=new Map();return{getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),clear:()=>map.clear(),key:i=>[...map.keys()][i]||null,get length(){return map.size}}}
try{Object.defineProperty(window,'localStorage',{value:memoryStore()});Object.defineProperty(window,'sessionStorage',{value:memoryStore()})}catch{}
try{localStorage.setItem('bna_auth_session_v1',JSON.stringify(session))}catch{}
const d=JSON.parse(JSON.stringify(isAptitude?aptitudeDashboard:schoolDashboard));
for(const m of d.materials)m.resource_url='about:blank#synthetic-resource';
const threads=[];let seq=0;const attempts=new Map();
const practice={item:{itemId:'demo-only',version:'demo-only',kind:'mcq',chapter:'Real Numbers',stem:'Synthetic example: Simplify 3² × 3³.',options:['3⁵','3⁶','6⁵','9⁵'],source:{type:'source-local',label:'Synthetic example — not official examination content'},presentation:{blocks:[],mathSegments:[]}},attemptId:'demo-attempt',expiresInSeconds:1800};
window.fetch=async(raw,opts={})=>{
 const url=new URL(String(raw),'https://offline-preview.invalid'),p=url.pathname,method=opts.method||'GET',b=opts.body?JSON.parse(opts.body):null;
 const response=(data,status=200)=>({ok:status>=200&&status<300,status,headers:{get:()=> 'application/json'},json:async()=>JSON.parse(JSON.stringify(data))});
 if(p==='/api/student/dashboard')return response(d);
 if(p==='/api/student-aptitude/scope')return response(isAptitude?aptitudeScope:{enabled:false,programs:[]});
 if(p==='/api/student-aptitude/today')return response(aptitudeToday());
 if(p==='/api/student-aptitude/explain')return response(b.taskId==='quiz:11'&&b.questionId==='102'?{kind:'verified',reply:'Synthetic review: add exponents when multiplying powers with the same base.',modelCalls:0,quota:{limit:10,remaining:9}}:{kind:'locked',reply:'This question is locked in the demo.',modelCalls:0});
 if(p==='/api/student-tutor/scope')return response(isAptitude?{enabled:false,classes:[]}:{enabled:true,consentRequired:false,disclosureRequired:false,classes:[{classCode:'SYNTH9M',grade:9,subject:'mathematics'}]});
 if(p==='/api/student-practice/scope')return response({classes:[]});
 if(p==='/api/student-tutor/conversations'){if(method==='POST'){const t={id:'demo-'+(++seq),title:'New conversation',turns:[]};threads.unshift(t);return response({conversation:t})}return response({conversations:threads.map(({turns,...t})=>t)})}
 if(p.startsWith('/api/student-tutor/conversations/')){const t=threads.find(t=>t.id===p.split('/').at(-1));if(!t)return response({error:'Demo chat unavailable'},404);if(method==='PATCH'){t.title=b.title;return response({conversation:t})}if(method==='DELETE'){threads.splice(threads.indexOf(t),1);return response({deleted:true})}return response({conversation:t,turns:t.turns})}
 if(p==='/api/student-tutor/message'){const t=threads.find(t=>t.id===b.conversationId);if(!t)return response({error:'Demo conversation unavailable'},404);if(!t.turns.length)t.title=b.message.slice(0,38);t.turns.push({role:'user',text:b.message});const requested=/\b(?:practice question|show.*question|question dikhao)\b/i.test(b.message),reply=requested?'Here is a synthetic practice question for this offline UI preview.':'This is a simulated learning reply, not a connected AI model. Try requesting a practice question to test the interface.';t.turns.push({role:'assistant',text:reply});if(requested)attempts.set(practice.attemptId,false);return response({kind:requested?'practice':'chat',reply,modelCalls:0,...(requested?{practice}:{})})}
 if(p==='/api/student-practice/submit'){if(!attempts.has(b.attemptId))return response({error:'Attempt unavailable'},404);attempts.set(b.attemptId,true);return response({submitted:true,modelCalls:0})}
 if(p==='/api/student-practice/reveal'){if(!attempts.get(b.attemptId)||b.showAnswer!==true)return response({error:'Submit first'},404);return response({kind:'mcq',correct:true,correctIndex:0,explanation:'3² × 3³ = 3⁵. Add the exponents when the base is the same.',modelCalls:0})}
 if(p==='/api/student-learning-plan/scope')return response({enabled:false,classes:[]});
 if(p.endsWith('/submit')||p.includes('/attempts'))return response({error:'This private preview never submits real work.'},403);
 return response({});
};
function Demo(){return <><div className="preview-banner"><b>Academic Journal · Interactive design preview</b><span>SYNTHETIC CLASS DATA · NO LIVE ACCOUNT OR AI</span><button onClick={()=>{location.hash=isAptitude?'school':'aptitude';location.reload()}}>{isAptitude?'School view':'ECAT view'}</button></div><MemoryRouter initialEntries={['/account/student']}><StudentPortal/></MemoryRouter></>}
createRoot(document.getElementById('root')).render(<Demo/>);
