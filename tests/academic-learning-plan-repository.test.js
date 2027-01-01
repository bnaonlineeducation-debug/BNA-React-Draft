import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLearningPlanRepository} from '../server/academicLearningPlanRepository.js';
import {createProposal} from '../server/academicLearningPlanDomain.js';
const classScope={studentRef:'21',classCode:'S9M',grade:9,subject:'mathematics'};
const intake={availableDays:['Mon'],minutesPerDay:30,preferredTime:'evening',goals:[]};
function harness(){
 const calls=[];let head=null,active=true,failEvent=false;let plans=new Map(),events=[];
 const q=async(sql,p=[])=>{
  calls.push({sql,p});
  if(sql.includes('FROM auth_sessions'))return active?[{id:p[1]==='teacher'?31:21,account_id:p[1]==='teacher'?'TEACHER-FIXTURE':'STUDENT-FIXTURE'}]:[];
  if(sql.includes('FROM academic_learning_plan_pilot p')&&sql.includes('stu.account_id AS student_account_id'))return p[0]==='21'&&p[1]==='S9M'?[{student_user_id:21,class_code:'S9M',grade:'SSC I',subject:'Mathematics',student_account_id:'STUDENT-FIXTURE'}]:[];
  if(sql.includes('FROM academic_learning_plan_heads'))return head?[{...head}]:[];
  if(sql.includes('INSERT IGNORE INTO academic_learning_plan_heads')){head??={pending_version:null,active_version:null,opted_out:0};return{affectedRows:1};}
  if(sql.startsWith('INSERT INTO academic_learning_plan_versions')){plans.set(p[0],JSON.parse(p[3]));return{affectedRows:1};}
  if(sql.startsWith('INSERT INTO academic_learning_plan_events')){if(failEvent)throw Error('Synthetic event failure');events.push(p);return{affectedRows:1};}
  if(sql.startsWith('UPDATE academic_learning_plan_heads SET pending_version=?,opted_out=0')){head.pending_version=p[0];head.opted_out=0;return{affectedRows:1};}
  if(sql.startsWith('SELECT DATE_FORMAT(CURDATE()'))return [{as_of_date:'2026-12-31'}];
  if(sql.startsWith('SELECT s.id,r.status'))return [{id:120,status:'absent'},{id:121,status:'present'},{id:122,status:'excused'}];
  if(sql.startsWith('SELECT a.id,sc.obtained_marks'))return [{id:42,obtained_marks:'7',total_marks:'10'}];
  if(sql.startsWith('SELECT DISTINCT material_type'))return [{material_type:'PDF Notes'}];
  if(sql.startsWith('SELECT 1 AS available FROM academic_items'))return [{available:1}];
  if(sql.startsWith('SELECT 1 AS available FROM portal_assignment_submissions'))return [];
  if(sql.startsWith('SELECT slo_code FROM academic_learning_slo_catalog'))return [];
  if(sql.includes('FROM academic_learning_assessed_test_map m'))return [];
  throw Error('Unexpected query: '+sql);
 };
 const repo=createLearningPlanRepository({queryDb:q,withTransaction:async fn=>{
  const before={head:head&&{...head},plans:new Map(plans),events:[...events]};
  try{return await fn(q)}catch(e){head=before.head;plans=before.plans;events=before.events;throw e}
 }});
 return {repo,calls,getState:()=>({head,plans,events}),revoke:()=>active=false,failEvent:()=>failEvent=true};
}
test('repository actual grade9 subject scope, source metadata and honest missing SLO mappings',async()=>{const h=harness();const actor=await h.repo.authenticate({headers:{authorization:'Bearer test-token'}},'student');assert.equal(actor.studentRef,'21');assert(!JSON.stringify(actor).includes('test-token'));const s=await h.repo.authorizePilotScope(actor,'S9M');assert.equal(s.subject,'mathematics');assert.equal(await h.repo.authorizePilotScope(actor,'OTHER'),null);const e=await h.repo.readAcademicEvidence(s,actor);assert.deepEqual(e.verifiedSloCodes,[]);assert.deepEqual(e.evidence,[]);assert.equal(e.resources.notes,true);assert.equal(e.resources.lectures,false);assert.equal(e.activity.excused,1);assert.equal(e.activity.aggregateTestPercent,70);assert.equal(e.attendance[0].verified,true);assert(!JSON.stringify(e).includes('STUDENT-FIXTURE'));assert(h.calls.some(x=>x.sql.includes('a.source_type=\'test\'')));assert(h.calls.some(x=>x.sql.includes('SHA2(a.title,256)')));});
test('repository transaction checks current bearer and pilot, locks head, event error rolls back plan',async()=>{const h=harness(),actor=await h.repo.authenticate({headers:{authorization:'Bearer test-token'}},'student'),s=await h.repo.authorizePilotScope(actor,'S9M');const proposal=createProposal({scope:classScope,intake,proposalNonce:'test-1'});h.failEvent();await assert.rejects(h.repo.createPending(s,actor,{proposal,expectedPending:null,expectedActive:null}),/Synthetic event failure/);assert.equal(h.getState().head,null);assert.equal(h.getState().plans.size,0);assert.equal(h.getState().events.length,0);assert(h.calls.some(x=>x.sql.includes('FROM auth_sessions')&&x.sql.includes('FOR UPDATE')));assert(h.calls.some(x=>x.sql.includes('FROM academic_learning_plan_heads')&&x.sql.includes('FOR UPDATE')));h.revoke();await assert.rejects(h.repo.createPending(s,actor,{proposal,expectedPending:null,expectedActive:null}),e=>e.code==='STALE_PLAN');});
