import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeIntake,createProposal,verifyProposal,decideProposal,withdrawProposal,summarizeMastery,makeCheckIn,normalizeCheckInResponse,assertSafePlan} from '../server/academicLearningPlanDomain.js';
const scope={studentRef:'synthetic-1',classCode:'S9M',grade:9,subject:'mathematics'};
const intake={availableDays:['Wed','Mon','Sat'],minutesPerDay:40,preferredTime:'evening',goals:['build-confidence']};
const p=()=>createProposal({scope,intake,resources:{notes:true,reviewedPractice:true},proposalNonce:'synthetic-version-1'});
const teacher={role:'teacher',teacherRef:'teacher-fixture',assignedClassCode:'S9M'};
const student={role:'student',studentRef:scope.studentRef,classCode:scope.classCode};
const ev=(i,earnedPoints=91,over={})=>({...scope,distinctTestId:'test-'+i,completionDate:'2026-06-'+String(i+1).padStart(2,'0'),completionDateVerified:true,sourceAssessmentId:String(i+100),sloCode:'3.2.2',assessed:true,teacherReviewed:true,graded:true,authoritative:true,sloAttributionVerified:true,earnedPoints,possiblePoints:100,...over});
test('bounded routine, ordered distinct days, rejects identifying/freeform fields',()=>{assert.deepEqual(normalizeIntake(intake).availableDays,['Mon','Wed','Sat']);for(const x of [{...intake,minutesPerDay:500},{...intake,availableDays:['Mon','Mon']},{...intake,phone:'000'},{...intake,preferredTime:'all day'}])assert.throws(()=>normalizeIntake(x));});
test('three useful options, no invented resources, all slots within availability',()=>{const q=p();assert.equal(q.status,'pending');assert.deepEqual(q.options.map(o=>o.code),['A','B','C']);assertSafePlan(q);assert(q.options.every(o=>o.weeklyMinutes<=120));assert(q.options.flatMap(o=>o.sessions).every(s=>s.activity!=='review-lecture'));assert.equal(q.selectedCode,null);const sparse=createProposal({scope,intake,proposalNonce:'no-data',resources:{}});assert(sparse.options.every(o=>o.sessions.every(x=>x.activity==='request-reviewed-new-practice')));});
test('exact teacher version attestation, no automatic activation or unauthorized actor',()=>{const q=p();for(const a of [{...teacher,role:'admin'},{...teacher,assignedClassCode:'other'},student])assert.throws(()=>decideProposal({proposal:q,actor:a,expectedVersion:q.version,decision:'approve',selectedCode:'B',attested:true}));for(const patch of [{attested:false},{selectedCode:'D'},{expectedVersion:'0'.repeat(64)}])assert.throws(()=>decideProposal({proposal:q,actor:teacher,expectedVersion:q.version,decision:'approve',selectedCode:'B',attested:true,...patch}));const active=decideProposal({proposal:q,actor:teacher,expectedVersion:q.version,decision:'approve',selectedCode:'B',attested:true});assert.equal(active.status,'active');assert.equal(active.selectedCode,'B');assert.throws(()=>decideProposal({proposal:active,actor:teacher,expectedVersion:q.version,decision:'approve',selectedCode:'C',attested:true}));});
test('tampered proposal fails, new routine produces new pending exact version, student opt-out only own class',()=>{const q=p();assert.throws(()=>verifyProposal({...q,options:[...q.options.slice(0,2),{...q.options[2],weeklyMinutes:999}]}));const revised=createProposal({scope,intake:{...intake,minutesPerDay:15},resources:{},proposalNonce:'v2',priorActiveVersion:q.version});assert.notEqual(q.version,revised.version);assert.equal(revised.status,'pending');assert.throws(()=>withdrawProposal({proposal:q,actor:{...student,studentRef:'other'},expectedVersion:q.version}));assert.equal(withdrawProposal({proposal:q,actor:student,expectedVersion:q.version}).status,'withdrawn');});
test('mastery requires ten distinct verified tests and strictly above 90%',()=>{const run=evidence=>summarizeMastery({scope,evidence,verifiedSloCodes:['3.2.2']}).slo[0];assert.equal(run(Array.from({length:9},(_,i)=>ev(i,100))).status,'insufficient_evidence');assert.equal(run(Array.from({length:10},(_,i)=>ev(i,90))).status,'continue_practice');assert.equal(run(Array.from({length:10},(_,i)=>ev(i,90.001))).status,'mastered');assert.equal(run(Array(10).fill(ev(1,100))).distinctTests,1);});
test('aggregate points weighted by possible points; duplicates/conflicts quarantined',()=>{let all=Array.from({length:10},(_,i)=>ev(i,9,{possiblePoints:10}));all[9]=ev(9,100,{possiblePoints:100});let r=summarizeMastery({scope,evidence:all,verifiedSloCodes:['3.2.2']});assert.equal(r.slo[0].aggregatePercent,95.26);assert.equal(r.slo[0].status,'mastered');r=summarizeMastery({scope,evidence:[...all,ev(9,0,{possiblePoints:100})],verifiedSloCodes:['3.2.2']});assert.equal(r.slo[0].distinctTests,9);assert.equal(r.slo[0].status,'insufficient_evidence');});
test('cross-scope, unverified, generated not approved and multi-SLO unassigned records excluded',()=>{const evidence=[ev(1,100,{studentRef:'other'}),ev(2,100,{classCode:'S10M'}),ev(3,100,{grade:10}),ev(4,100,{subject:'physics'}),ev(5,100,{teacherReviewed:false}),ev(6,100,{sloAttributionVerified:false}),ev(7,100,{generated:true,generatedMaterialApproved:false}),ev(8,100,{sloCode:'9.9.9'}),ev(9,100,{earnedPoints:110}),ev(10,100,{authoritative:false})];const r=summarizeMastery({scope,evidence,verifiedSloCodes:['3.2.2']});assert.equal(r.slo[0].distinctTests,0);assert.equal(r.status,'insufficient_evidence');assert.equal(summarizeMastery({scope,evidence}).status,'insufficient_evidence');});
test('student check-in only real verified own events, optional/no disclosure, can skip',()=>{const a={...scope,eventId:'absence-1',verified:true,status:'absent'};assert.equal(makeCheckIn({scope,attendance:[{...a,studentRef:'other'}]}),null);const q=makeCheckIn({scope,attendance:[a]});assert.equal(q.visibility,'assigned-teacher-only');assert.equal(q.optional,true);assert.match(q.prompt,/skip/i);assert.deepEqual(normalizeCheckInResponse({category:'prefer-not-to-say',note:'not stored'}),{category:'prefer-not-to-say',note:''});assert.throws(()=>normalizeCheckInResponse({category:'health-diagnosis'}));});
test('low score prompt uses verified marks only and no inferred cause',()=>{const r={...scope,eventId:'result-1',verified:true,teacherReviewed:true,earnedPoints:6,possiblePoints:10};assert.equal(makeCheckIn({scope,results:[{...r,teacherReviewed:false}]}),null);assert.equal(makeCheckIn({scope,results:[r]}).kind,'low-score');assert.equal(makeCheckIn({scope,results:[{...r,earnedPoints:7}]}),null);});

test('rolling latest ten recover from early failure and historical score remains visible',()=>{
 const old=ev(0,0);
 const improved=Array.from({length:10},(_,j)=>ev(j+1,95));
 const r=summarizeMastery({scope,evidence:[...improved.reverse(),old],verifiedSloCodes:['3.2.2'],asOfDate:'2026-12-31'}).slo[0];
 assert.equal(r.distinctTests,11);assert.equal(r.windowDistinctTests,10);assert.equal(r.aggregatePercent,95);assert.equal(r.historicalAggregatePercent,86.36);assert.equal(r.windowStatus,'complete');assert.equal(r.status,'mastered');
});
test('latest ten strictly above 90; earlier success cannot conceal recent deterioration',()=>{
 const prior=ev(0,100),recent=Array.from({length:10},(_,j)=>ev(j+1,90));
 const r=summarizeMastery({scope,evidence:[prior,...recent],verifiedSloCodes:['3.2.2'],asOfDate:'2026-12-31'}).slo[0];
 assert.equal(r.aggregatePercent,90);assert.equal(r.historicalAggregatePercent,90.91);assert.equal(r.status,'continue_practice');
});
test('missing or impossible date and same-day window boundary never invent chronology',()=>{
 const valid=Array.from({length:10},(_,i)=>ev(i,95));
 for(const over of [{completionDate:null},{completionDate:'2026-02-30'},{completionDate:'2027-01-01'},{completionDateVerified:false},{sourceAssessmentId:null}]){
  const r=summarizeMastery({scope,evidence:[...valid,ev(11,95,over)],verifiedSloCodes:['3.2.2'],asOfDate:'2026-12-31'}).slo[0];
  assert.equal(r.distinctTests,11);assert.equal(r.historicalAggregatePercent,95);assert.equal(r.aggregatePercent,null);assert.equal(r.windowDistinctTests,null);assert.equal(r.windowStatus,'missing_date');assert.equal(r.status,'insufficient_evidence');
 }
 const sameDay=summarizeMastery({scope,evidence:[...valid,ev(11,99,{completionDate:'2026-06-01'})],verifiedSloCodes:['3.2.2'],asOfDate:'2026-12-31'}).slo[0];
 assert.equal(sameDay.windowStatus,'ambiguous_order');assert.equal(sameDay.aggregatePercent,null);assert.equal(sameDay.status,'insufficient_evidence');
});
test('same-day ties within the entire chosen window are safe; canonical duplicate date conflict excluded',()=>{
 const valid=Array.from({length:10},(_,i)=>ev(i,95,{completionDate:'2026-06-01'}));
 const r=summarizeMastery({scope,evidence:valid,verifiedSloCodes:['3.2.2'],asOfDate:'2026-12-31'}).slo[0];
 assert.equal(r.status,'mastered');
 const conflict=summarizeMastery({scope,evidence:[...valid,ev(0,95,{completionDate:'2026-06-02'})],verifiedSloCodes:['3.2.2'],asOfDate:'2026-12-31'}).slo[0];
 assert.equal(conflict.distinctTests,9);assert.equal(conflict.status,'insufficient_evidence');
});

test('conflicting test cannot be discarded to manufacture mastery from ten remaining tests',()=>{const clean=Array.from({length:11},(_,i)=>ev(i,95));const r=summarizeMastery({scope,evidence:[...clean,ev(10,20)],verifiedSloCodes:['3.2.2'],asOfDate:'2026-12-31'}).slo[0];assert.equal(r.distinctTests,10);assert.equal(r.historicalAggregatePercent,95);assert.equal(r.windowStatus,'conflicting_evidence');assert.equal(r.aggregatePercent,null);assert.equal(r.status,'insufficient_evidence');});
