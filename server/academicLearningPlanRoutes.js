import {randomUUID} from 'node:crypto';
import {createProposal,decideProposal,withdrawProposal,summarizeMastery,makeCheckIn,normalizeCheckInResponse} from './academicLearningPlanDomain.js';

// Integration boundary: production adapter must establish bearer identity,
// exact enrollment and active assigned teacher; independently repeat all checks
// in the same transaction as each mutation. Never accept client actor/scope.
const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(s);
const version=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const object=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k));
const error=(res,status,message)=>res.status(status).json({error:message});
const safePlan=p=>p?{version:p.version,status:p.status,intake:p.intake,options:p.options,selectedCode:p.selectedCode??null,teacherFeedback:p.teacherFeedback??null}:null;
const ownCheck=(x)=>x?{eventId:x.eventId,kind:x.kind,prompt:x.prompt,optional:true,hasResponse:x.hasResponse===true}:null;
const view=(state,progress,checkIn,teacher=false)=>({
 intake:state.pending?.intake||state.active?.intake||null,
 pending:safePlan(state.pending),active:safePlan(state.active),
 review:safePlan(state.pending||state.active||state.lastDecision),
 optedOut:state.optedOut===true,
 progress,
 checkIn:checkIn?{...ownCheck(checkIn),...(teacher&&state.checkInResponse?.eventId===checkIn.eventId?{response:{category:state.checkInResponse.category,note:state.checkInResponse.note}}:{})}:null
});

export function registerAcademicLearningPlan(app,{repository,enabled=()=>false}){
 if(!repository)throw Error('Missing protected repository');
 const guard=(role,handler)=>async(req,res)=>{
  res.set('Cache-Control','private, no-store');res.set('X-Content-Type-Options','nosniff');
  try{
   const actor=await repository.authenticate(req,role);
   if(!actor||actor.role!==role)return error(res,401,'Sign in with your authorized account.');
   if(!enabled())return error(res,503,'Personalized study plans are not enabled.');
   return await handler(req,res,actor);
  }catch(e){
   if(e?.code==='STALE_PLAN')return error(res,409,'This plan changed. Refresh and review the current version.');
   if(e instanceof TypeError)return error(res,400,'Please check the plan fields or review the exact version.');
   return error(res,503,'Plan service is unavailable. Please try again.');
  }
 };
 async function getScope(actor,classCode,studentRef){
  if(!validId(classCode)||actor.role==='teacher'&&!validId(studentRef))return null;
  const s=await repository.authorizePilotScope(actor,classCode,studentRef);
  // Server adapter returns only current student membership, exact scope and
  // pilot enablement. Student cannot select another student's identity.
  if(!s||s.classCode!==classCode||s.pilotEnabled!==true||actor.role==='student'&&s.studentRef!==actor.studentRef||actor.role==='teacher'&&s.studentRef!==studentRef)return null;
  return s;
 }
 async function readView(s,actor,teacher=false){
  const state=await repository.readState(s,actor);
  const data=await repository.readAcademicEvidence(s,actor);
  const progress=summarizeMastery({scope:s,verifiedSloCodes:data.verifiedSloCodes||[],evidence:data.evidence||[],...(data.asOfDate?{asOfDate:data.asOfDate}:{})});
  if(data.activity)progress.activity=data.activity;
  progress.gaps=[...new Set([...progress.gaps,...(Array.isArray(data.gaps)?data.gaps:[])])];
  const prompt=state.optedOut?null:makeCheckIn({scope:s,attendance:data.attendance||[],results:data.results||[]});
  if(prompt){state.checkInResponse=repository.readCheckIn?await repository.readCheckIn(s,actor,prompt.eventId):state.checkInResponse;prompt.hasResponse=state.checkInResponse?.eventId===prompt.eventId;}
  if(!await getScope(actor,s.classCode,teacher?s.studentRef:undefined))throw Object.assign(Error('Stale class'),{code:'STALE_PLAN'});
  return {...view(state,progress,prompt,teacher),classCode:s.classCode};
 }
 app.get('/api/student-learning-plan/scope',guard('student',async(_req,res,actor)=>{
  const classes=await repository.listPilotClasses(actor);
  return res.json({enabled:true,classes:classes.map(c=>({classCode:c.classCode,grade:c.grade,subject:c.subject})),reason:classes.length?null:'Study-plan pilot is not enabled for your active class.'});
 }));
 app.get('/api/student-learning-plan/state',guard('student',async(req,res,actor)=>{
  const s=await getScope(actor,req.query?.classCode);
  if(!s)return error(res,404,'Study plan unavailable for this class.');
  return res.json(await readView(s,actor));
 }));
 app.post('/api/student-learning-plan/intake',guard('student',async(req,res,actor)=>{
  const b=req.body;
  if(!object(b,['classCode','intake']))return error(res,400,'Invalid routine request.');
  const s=await getScope(actor,b.classCode);
  if(!s)return error(res,404,'Study plan unavailable for this class.');
  const current=await repository.readState(s,actor),data=await repository.readAcademicEvidence(s,actor);
  const progress=summarizeMastery({scope:s,verifiedSloCodes:data.verifiedSloCodes||[],evidence:data.evidence||[],...(data.asOfDate?{asOfDate:data.asOfDate}:{})});
  const focusSloCodes=progress.slo.filter(x=>x.status==='continue_practice').slice(0,3).map(x=>x.sloCode);
  const proposal=createProposal({scope:s,intake:b.intake,resources:data.resources||{},proposalNonce:randomUUID(),priorActiveVersion:current.active?.version||null,focusSloCodes});
  // Transaction verifies active session + membership/pilot, locks unique head,
  // compare expected pointers, supersedes old pending only, adds immutable
  // version + event; prior approved active stays until teacher approves revision.
  await repository.createPending(s,actor,{proposal,expectedPending:current.pending?.version||null,expectedActive:current.active?.version||null});
  return res.json({classCode:s.classCode,pending:safePlan(proposal),active:safePlan(current.active)});
 }));
 app.post('/api/student-learning-plan/withdraw',guard('student',async(req,res,actor)=>{
  const b=req.body;
  if(!object(b,['classCode','version'])||!version(b.version))return error(res,400,'Exact plan version required.');
  const s=await getScope(actor,b.classCode);
  if(!s)return error(res,404,'Study plan unavailable for this class.');
  const state=await repository.readState(s,actor),p=[state.pending,state.active].find(x=>x?.version===b.version);
  if(!p)return error(res,409,'Refresh and choose the current plan.');
  withdrawProposal({proposal:p,actor:{role:'student',studentRef:actor.studentRef,classCode:s.classCode},expectedVersion:b.version});
  // Withdrawal is opt-out for this class, clearing both active and pending.
  // History is retained only according to BNA's reviewed retention schedule.
  await repository.withdraw(s,actor,{expectedPending:state.pending?.version||null,expectedActive:state.active?.version||null});
  return res.json({classCode:s.classCode,withdrawn:true,active:null,pending:null,optedOut:true});
 }));
 app.post('/api/student-learning-plan/check-in',guard('student',async(req,res,actor)=>{
  const b=req.body;
  if(!object(b,['classCode','eventId','response'])||!validId(b.eventId))return error(res,400,'Invalid check-in.');
  const s=await getScope(actor,b.classCode);
  if(!s)return error(res,404,'Study plan unavailable for this class.');
  const state=await repository.readState(s,actor);
  if(state.optedOut)return error(res,404,'Check-in unavailable.');
  const data=await repository.readAcademicEvidence(s,actor);
  const prompt=makeCheckIn({scope:s,attendance:data.attendance||[],results:data.results||[]});
  if(!prompt||prompt.eventId!==b.eventId)return error(res,404,'Check-in unavailable.');
  const response=normalizeCheckInResponse(b.response);
  // In transaction revalidate event ownership + current opt-in + uniqueness,
  // save only in private assigned-teacher store. No provider or parent send.
  await repository.saveCheckIn(s,actor,{eventId:prompt.eventId,kind:prompt.kind,response});
  return res.json({saved:true,visibility:'assigned-teacher-only'});
 }));
 app.get('/api/teacher-learning-plan/scope',guard('teacher',async(req,res,actor)=>{
  const classCode=req.query?.classCode;if(!validId(classCode)||!repository.listTeacherPilotStudents)return error(res,404,'Study plan unavailable for this class.');
  const students=await repository.listTeacherPilotStudents(actor,classCode);
  return res.json({classCode,students:students.map(r=>({studentRef:r.studentRef,studentAccountId:r.studentAccountId}))});
 }));
 app.get('/api/teacher-learning-plan/state',guard('teacher',async(req,res,actor)=>{
  const s=await getScope(actor,req.query?.classCode,req.query?.studentRef);
  if(!s)return error(res,404,'Study plan unavailable for this class.');
  return res.json(await readView(s,actor,true));
 }));
 app.post('/api/teacher-learning-plan/decision',guard('teacher',async(req,res,actor)=>{
  const b=req.body;
  if(!object(b,['classCode','studentRef','version','decision','selectedCode','attested','teacherFeedback'])||!version(b.version))return error(res,400,'Exact plan version required.');
  const s=await getScope(actor,b.classCode,b.studentRef);
  if(!s)return error(res,404,'Study plan unavailable for this class.');
  const state=await repository.readState(s,actor);
  if(state.optedOut||state.pending?.version!==b.version)return error(res,409,'Refresh and review the current pending plan.');
  const decided=decideProposal({proposal:state.pending,actor:{role:'teacher',teacherRef:actor.teacherRef,assignedClassCode:s.classCode},expectedVersion:b.version,decision:b.decision,selectedCode:b.selectedCode,attested:b.attested,teacherFeedback:b.teacherFeedback??null});
  // Transaction must revalidate authorization and attestation, compare both
  // head pointers, append one event, atomically activate/supersede previous
  // approved version on approve, or keep old active on reject.
  await repository.decidePending(s,actor,{decided,expectedPending:b.version,expectedActive:state.active?.version||null,attested:true});
  return res.json({classCode:s.classCode,review:safePlan(decided)});
 }));
}
