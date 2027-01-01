import React from 'react';import{createRoot}from'react-dom/client';
import StudentMentor from '../../../src/BNAComponents/StudentMentor';
import StudentPlanPanel from '../../../src/BNAComponents/StudentPlanPanel';
import {MathText,WorkedAnswer} from '../../../src/BNAComponents/AcademicMath';
import '../../../src/styles/AcademicPractice.css';
const list=[],attempts=new Map();let seq=0,plan={classCode:'DEMO9M',intake:null,pending:null,active:null,progress:{status:'insufficient_evidence',slo:[],gaps:[]},checkIn:null};
const c={classCode:'DEMO9M',grade:9,subject:'mathematics'},session={token:'SYNTHETIC-DEMO-ONLY'};
const mcq={itemId:'demo-q1',version:'demo-only',chapter:'Sets Theory',kind:'mcq',stem:'Which of the following represents an empty set?',options:['{0}','∅','{∅}','{1, 2}'],source:{type:'source-local',label:'Original synthetic example — not an exam paper'},presentation:{blocks:[],mathSegments:[]}};
const crq={itemId:'demo-q2',version:'demo-only',chapter:'Real Numbers',kind:'crq',stem:'Simplify 3 × (2 + 4) − 5 and show your working.',options:[],source:{type:'source-local',label:'Original synthetic example — not an exam paper'},presentation:{blocks:[],mathSegments:[]}};
function copy(x){return JSON.parse(JSON.stringify(x))}
async function demoApi(token,path,body,signal,method=body===undefined?'GET':'POST'){
 if(token!==session.token)throw Error('Synthetic demonstration only');if(signal?.aborted)throw DOMException('Aborted','AbortError');const [route]=path.split('?');
 if(route==='student-tutor/scope')return{enabled:true,consentRequired:false,disclosureRequired:false,classes:[c]};
 if(route==='student-tutor/conversations'){
  if(method==='POST'){const t={id:'demo-'+(++seq),title:'New conversation',updatedAt:new Date().toISOString(),turns:[]};list.unshift(t);return{conversation:copy(t)}}
  return{conversations:list.map(({turns,...t})=>copy(t))}
 }
 if(route.startsWith('student-tutor/conversations/')){const t=list.find(t=>t.id===route.split('/').at(-1));if(!t)throw Error('Conversation unavailable');if(method==='PATCH'){t.title=body.title;return{conversation:copy(t)}}if(method==='DELETE'){list.splice(list.indexOf(t),1);return{deleted:true}}return{conversation:copy(t),turns:copy(t.turns)}}
 if(route==='student-tutor/message'){
  const t=list.find(t=>t.id===body.conversationId);if(!t)throw Error('Conversation unavailable');if(!t.turns.length)t.title=body.message.slice(0,38);t.turns.push({role:'user',text:body.message});
  const msg=body.message.toLowerCase(), isPractice=/\b(practice|question|dikhao|sawal)\b/.test(msg)&&!/\b(don.t|not|no)\b/.test(msg);
  let reply,kind='chat',practice;
  if(isPractice){kind='practice';const item=/crq|written|real number/.test(msg)?crq:mcq;const attemptId='attempt-'+(++seq);attempts.set(attemptId,{item,receipt:false});practice={item:copy(item),attemptId,expiresInSeconds:1800};reply='Here is one synthetic practice example for this preview. Try it first, then request the reviewed answer when ready.'}
  else if(/sets?|empty set/.test(msg))reply='In mathematics, a set is a collection of distinct objects. An empty set has no elements. A singleton set contains exactly one element.\n\nThink of a set as a named collection: the collection of books in an empty bag contains zero items.\n\nWould you like me to explain union and intersection, or request a practice question?';
  else if(/plan|revision/.test(msg))reply='Let’s make revision manageable. Choose the days you can study and the minutes you can realistically commit in the Study plan panel. Your proposed routine would be reviewed by a teacher before becoming active.';
  else if(/answer|solution/.test(msg))reply='First submit your own attempt on the practice card. Then select Show answer when ready. This preview does not automatically reveal solutions.';
  else if(/union|intersection/.test(msg))reply='Union combines all distinct elements from two sets. Intersection contains only the elements that belong to both sets.\n\nA useful memory cue: union means either set; intersection means both sets.';
  else reply='This is a simulated preview, not a connected AI model. In the real mentor, the response would be generated only after the verified student and guardian-consent checks. Try asking “Explain sets” or “Show a practice question” to explore the interface.';
  t.turns.push({role:'assistant',text:reply});return{kind,reply,modelCalls:0,...(practice?{practice}:{})};
 }
 if(route==='student-practice/submit'){const a=attempts.get(body.attemptId);if(!a||a.receipt||body.answer===null||body.answer==='')throw Error('Submit your own attempt.');a.receipt=true;a.answer=body.answer;return{submitted:true,modelCalls:0}}
 if(route==='student-practice/reveal'){const a=attempts.get(body.attemptId);if(!a?.receipt||body.showAnswer!==true)throw Error('Submit an attempt and explicitly request the answer.');return a.item.kind==='mcq'?{kind:'mcq',correct:a.answer===1,correctIndex:1,explanation:'The empty set contains no elements. The symbol ∅ represents that empty collection.',modelCalls:0}:{kind:'crq',solution:'2 + 4 = 6\n3 × 6 = 18\n18 − 5 = 13',marked:false,modelCalls:0}}
 if(route==='student-learning-plan/scope')return{enabled:true,classes:[c]};
 if(route==='student-learning-plan/state')return copy(plan);
 if(route==='student-learning-plan/intake'){plan.intake=copy(body.intake);plan.pending={version:'demo-plan',status:'pending',options:['A','B','C'].map((code,i)=>({code,label:['Steady study','Focused review','Balanced revision'][i],weeklyMinutes:body.intake.availableDays.length*body.intake.minutesPerDay,sessions:[],note:'Synthetic proposed routine, not teacher-approved'}))};return{pending:plan.pending,active:null}}
 if(route==='student-learning-plan/withdraw'){plan.pending=null;plan.active=null;return{withdrawn:true}}
 throw Error('This preview has no live API.');
}
function Demo(){return <><div className="demo-notice"><b>BNA AI Mentor · Interactive design preview</b><span>DEMO ONLY · SIMULATED REPLIES · NO PERSONAL DATA OR LIVE AI</span></div><StudentMentor session={session} api={demoApi} MathText={MathText} WorkedAnswer={WorkedAnswer} planPanel={p=><StudentPlanPanel {...p}/>} /></>}
createRoot(document.getElementById('root')).render(<Demo/>);
