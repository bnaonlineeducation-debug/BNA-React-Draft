import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerAcademicLearningPlan} from '../server/academicLearningPlanRoutes.js';
const scope={studentRef:'student-1',classCode:'S9M',grade:9,subject:'mathematics',pilotEnabled:true};
const student={role:'student',studentRef:'student-1'},teacher={role:'teacher',teacherRef:'teacher-1'};
const intake={availableDays:['Mon','Thu'],minutesPerDay:30,preferredTime:'evening',goals:['consistent-revision']};
function harness({enabled=true}={}){
 const route=new Map(), app={get:(p,f)=>route.set('GET '+p,f),post:(p,f)=>route.set('POST '+p,f)};
 let state={pending:null,active:null,optedOut:false},checkIn=null,scopeActive=true;
 const repository={
  authenticate:async(req,role)=>req.actor?.role===role?req.actor:null,
  authorizePilotScope:async(actor,classCode,studentRef)=>scopeActive&&classCode===scope.classCode&&(actor.role==='student'?actor.studentRef===scope.studentRef:actor.teacherRef===teacher.teacherRef&&studentRef===scope.studentRef)?scope:null,
  listPilotClasses:async actor=>scopeActive&&actor.studentRef===scope.studentRef?[scope]:[],
  readState:async()=>({...state,checkInResponse:checkIn}),
  readAcademicEvidence:async()=>({verifiedSloCodes:[],evidence:[],resources:{notes:true},attendance:[{...scope,eventId:'att-1',verified:true,status:'absent'}],results:[]}),
  createPending:async(_s,_actor,v)=>{state={...state,pending:v.proposal,optedOut:false}},
  decidePending:async(_s,_actor,v)=>{state={...state,pending:null,lastDecision:v.decided,active:v.decided.status==='active'?v.decided:state.active}},
  withdraw:async()=>{state={...state,pending:null,active:null,optedOut:true}},
  saveCheckIn:async(_s,_a,v)=>{checkIn={eventId:v.eventId,...v.response}}
 };
 registerAcademicLearningPlan(app,{repository,enabled:()=>enabled});
 async function call(method,path,actor,body={},query={}){
  let status=200,data,headers={};
  const res={set:(k,v)=>headers[k]=v,status:n=>{status=n;return res},json:o=>{data=o;return res}};
  await route.get(method+' /api/'+path)({actor,body,query},res);
  return {status,data,headers};
 }
 return {call,getstate:()=>state,revoke:()=>scopeActive=false};
}
test('only eligible pilot classes and authenticated roles; error/no private data',async()=>{const h=harness();assert.equal((await h.call('GET','student-learning-plan/scope',teacher)).status,401);assert.equal((await h.call('GET','student-learning-plan/scope',{role:'student',studentRef:'other'})).data.classes.length,0);const r=await h.call('GET','student-learning-plan/scope',student);assert.deepEqual(r.data.classes,[{classCode:'S9M',grade:9,subject:'mathematics'}]);assert.equal(r.headers['Cache-Control'],'private, no-store');assert.equal((await harness({enabled:false}).call('GET','student-learning-plan/scope',student)).status,503);});
test('student intake and teacher approval exact version, no auto activation, revise pending preserves active',async()=>{const h=harness();let r=await h.call('POST','student-learning-plan/intake',student,{classCode:'S9M',intake});assert.equal(r.data.active,null);let v=r.data.pending.version;assert.equal(r.data.pending.status,'pending');assert(!JSON.stringify(r.data).includes('student-1'));const body={classCode:'S9M',studentRef:'student-1',version:v,decision:'approve',selectedCode:'B',attested:true};assert.equal((await h.call('POST','teacher-learning-plan/decision',student,body)).status,401);assert.equal((await h.call('POST','teacher-learning-plan/decision',{...teacher,teacherRef:'other'},body)).status,404);assert.equal((await h.call('POST','teacher-learning-plan/decision',teacher,{...body,attested:false})).status,400);r=await h.call('POST','teacher-learning-plan/decision',teacher,body);assert.equal(r.data.review.status,'active');assert.equal((await h.call('POST','teacher-learning-plan/decision',teacher,body)).status,409);r=await h.call('POST','student-learning-plan/intake',student,{classCode:'S9M',intake:{...intake,minutesPerDay:20}});assert.equal(r.data.active.version,v);assert.notEqual(r.data.pending.version,v);assert.equal(r.data.pending.status,'pending');});
test('opt-out, private check-in response only assigned teacher and data gaps',async()=>{const h=harness();let r=await h.call('GET','student-learning-plan/state',student,{}, {classCode:'S9M'});assert.equal(r.data.progress.status,'insufficient_evidence');assert.equal(r.data.checkIn.kind,'absence');const answer={classCode:'S9M',eventId:'att-1',response:{category:'schedule',note:'Synthetic private reason'}};assert.equal((await h.call('POST','student-learning-plan/check-in',student,answer)).status,200);r=await h.call('GET','student-learning-plan/state',student,{}, {classCode:'S9M'});assert.equal(r.data.checkIn.hasResponse,true);assert(!JSON.stringify(r.data).includes('Synthetic private reason'));r=await h.call('GET','teacher-learning-plan/state',teacher,{}, {classCode:'S9M',studentRef:'student-1'});assert.equal(r.data.checkIn.response.note,'Synthetic private reason');assert.equal((await h.call('GET','teacher-learning-plan/state',{...teacher,teacherRef:'other'}, {},{classCode:'S9M',studentRef:'student-1'})).status,404);r=await h.call('POST','student-learning-plan/intake',student,{classCode:'S9M',intake});assert.equal((await h.call('POST','student-learning-plan/withdraw',student,{classCode:'S9M',version:r.data.pending.version})).data.optedOut,true);assert.equal((await h.call('POST','student-learning-plan/check-in',student,answer)).status,404);h.revoke();assert.equal((await h.call('GET','student-learning-plan/state',student,{}, {classCode:'S9M'})).status,404);});
