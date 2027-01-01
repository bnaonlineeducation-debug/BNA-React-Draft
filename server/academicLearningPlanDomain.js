import {createHash} from 'node:crypto';

export const DEFAULT_MASTERY = Object.freeze({minimumDistinctTests:10, thresholdBasisPoints:9000, comparison:'strictly-greater'});
export const DAYS = Object.freeze(['Mon','Tue','Wed','Thu','Fri','Sat','Sun']);
const GOALS=new Set(['exam-preparation','build-confidence','consistent-revision','catch-up','strengthen-concepts']);
const TIMES=new Set(['morning','afternoon','evening','flexible']);
const ACTIVITIES=['review-approved-notes','review-lecture','practice-reviewed-questions','review-teacher-feedback','request-reviewed-new-practice','check-understanding'];
const id=(s)=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(s);
const bad=(msg)=>{throw new TypeError(msg)};
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const canonical=(x)=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
const digest=(x)=>createHash('sha256').update(canonical(x)).digest('hex');

export function normalizeIntake(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['availableDays','minutesPerDay','preferredTime','goals'].includes(k))) bad('Invalid routine fields');
 if(!Array.isArray(input.availableDays)||!input.availableDays.length||input.availableDays.some(d=>!DAYS.includes(d))||new Set(input.availableDays).size!==input.availableDays.length)bad('Choose one to seven distinct available days');
 if(!integer(input.minutesPerDay,10,120))bad('Daily extra-study time must be 10–120 minutes');
 if(!TIMES.has(input.preferredTime))bad('Invalid time preference');
 if(!Array.isArray(input.goals)||input.goals.length>3||new Set(input.goals).size!==input.goals.length||input.goals.some(g=>!GOALS.has(g)))bad('Choose up to three supported goals');
 return {availableDays:DAYS.filter(d=>input.availableDays.includes(d)),minutesPerDay:input.minutesPerDay,preferredTime:input.preferredTime,goals:[...input.goals].sort()};
}
function normalizeScope(s){
 if(!s||!id(s.classCode)||!id(s.studentRef)||!integer(s.grade,9,10)||!['mathematics','physics','chemistry','biology','computer-science'].includes(s.subject))bad('Invalid verified student scope');
 return {classCode:s.classCode,studentRef:s.studentRef,grade:s.grade,subject:s.subject};
}
function resourceFlags(resources={}){
 return {notes:resources.notes===true,lectures:resources.lectures===true,reviewedPractice:resources.reviewedPractice===true,feedback:resources.feedback===true};
}
function activityFor(flags,seq){
 const candidates=[flags.notes?'review-approved-notes':null,flags.lectures?'review-lecture':null,flags.reviewedPractice?'practice-reviewed-questions':null,flags.feedback?'review-teacher-feedback':null,'request-reviewed-new-practice'].filter(Boolean);
 return candidates[seq%candidates.length];
}
export function makePlanOptions(intake,resources={}){
 const x=normalizeIntake(intake),flags=resourceFlags(resources);
 const build=(code,label,count,minutes,note)=>{
  const chosen=x.availableDays.filter((_,i)=>i<count);
  const sessions=chosen.map((day,i)=>({day,minutes,activity:activityFor(flags,i),preferredTime:x.preferredTime}));
  return {code,label,weeklyMinutes:minutes*chosen.length,sessions,note};
 };
 const n=x.availableDays.length,cap=x.minutesPerDay;
 return [
  build('A','Gentle consistency',Math.max(1,Math.ceil(n*.6)),Math.max(10,Math.floor(cap*.5)),'Light routine; preserve rest and existing class commitments.'),
  build('B','Balanced revision',n,Math.max(10,Math.floor(cap*.75)),'Rotate accessible lecture, notes, reviewed practice and feedback.'),
  build('C','Focused preparation',n,cap,'Use full chosen time only; never exceed the student’s declared availability.')
 ];
}
export function createProposal({scope,intake,resources,proposalNonce,priorActiveVersion=null,focusSloCodes=[]}){
 const s=normalizeScope(scope),x=normalizeIntake(intake),r=resourceFlags(resources);
 if(!id(proposalNonce)|| priorActiveVersion!==null&&!/^[a-f0-9]{64}$/.test(priorActiveVersion))bad('Invalid version lineage');
 if(!Array.isArray(focusSloCodes)||focusSloCodes.length>3||focusSloCodes.some(k=>!sloKey(k))||new Set(focusSloCodes).size!==focusSloCodes.length)bad('Invalid teacher-reviewed focus SLO');
 const focus=[...focusSloCodes];
 const options=makePlanOptions(x,r).map(o=>({...o,focusSloCodes:focus}));
 const document={scope:s,intake:x,resources:r,options,proposalNonce,priorActiveVersion,focusSloCodes:focus,format:1};
 return {...document,version:digest(document),status:'pending',selectedCode:null,teacherFeedback:null};
}
export function verifyProposal(p){
 if(!p||!p.scope||!p.version)bad('No proposal');
 const expected=createProposal(p);
 if(expected.version!==p.version||canonical(expected.options)!==canonical(p.options))bad('Proposal version mismatch');
 return expected;
}
// Authorization and persistence belong to the server adapter: actor must derive
// from validated active bearer identity and active teacher-class assignment.
// This domain method independently requires exact version/attestation.
export function decideProposal({proposal,actor,expectedVersion,decision,selectedCode,attested,teacherFeedback=null}){
 verifyProposal(proposal);
 if(!actor||actor.role!=='teacher'||actor.assignedClassCode!==proposal.scope.classCode||!id(actor.teacherRef))bad('Assigned authenticated teacher required');
 if(proposal.status!=='pending'||expectedVersion!==proposal.version)bad('Stale or nonpending plan');
 if(!['approve','reject'].includes(decision)||attested!==true)bad('Explicit review attestation required');
 if(decision==='approve'&&!proposal.options.some(o=>o.code===selectedCode))bad('Choose an exact proposed option');
 if(decision==='reject'&&selectedCode!=null)bad('Reject must not select an option');
 if(teacherFeedback!==null&&(typeof teacherFeedback!=='string'||teacherFeedback.length>500))bad('Feedback too long');
 return {...proposal,status:decision==='approve'?'active':'rejected',selectedCode:decision==='approve'?selectedCode:null,teacherFeedback};
}
export function withdrawProposal({proposal,actor,expectedVersion}){
 verifyProposal(proposal);
 if(actor?.role!=='student'||actor.studentRef!==proposal.scope.studentRef||actor.classCode!==proposal.scope.classCode||expectedVersion!==proposal.version||!['pending','active'].includes(proposal.status))bad('Own exact active/pending plan required');
 return {...proposal,status:'withdrawn',selectedCode:null};
}
// Convert trusted decimal points to integer milli-points. No floating-point
// rounding can move a test across the 90% mastery threshold.
function points(v){
 if(typeof v!=='number'&&typeof v!=='string')return null;
 const t=String(v);
 if(!/^\d{1,8}(?:\.\d{1,3})?$/.test(t))return null;
 const [a,b='']=t.split('.');
 return BigInt(a)*1000n+BigInt(b.padEnd(3,'0'));
}
function masteryConfig(c=DEFAULT_MASTERY){
 if(!integer(c.minimumDistinctTests,10,100)||!integer(c.thresholdBasisPoints,1,9999)||c.comparison!=='strictly-greater')bad('Invalid mastery policy');
 return {...c,windowTests:c.minimumDistinctTests};
}
const sloKey=(s)=>typeof s==='string'&&/^\d{1,2}\.\d{1,2}\.\d{1,2}(?:\([a-z]\))?$/.test(s);
function validCompletionDate(s){
 if(typeof s!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(s))return null;
 const d=new Date(s+'T00:00:00Z');
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)return null;
 return s;
}
function evidenceDate(e){
 // Teacher-recorded assessment date is a day, never fabricated completion time.
 // Exact source row ID is only a stable tie-break, not proof of within-day order.
 return e.completionDateVerified===true&&id(e.sourceAssessmentId)?validCompletionDate(e.completionDate):null;
}
const weightedPercent=(list)=>{
 const total=list.reduce((a,e)=>a+e.possible,0n),earned=list.reduce((a,e)=>a+e.earned,0n);
 return {total,earned,percent:total?Number((earned*10000n+total/2n)/total)/100:null};
};
export function summarizeMastery({scope,evidence=[],verifiedSloCodes=[],config=DEFAULT_MASTERY,asOfDate=new Date().toISOString().slice(0,10)}){
 if(!validCompletionDate(asOfDate))bad('Invalid evidence as-of date');
 const s=normalizeScope(scope),policy=masteryConfig(config);
 if(!Array.isArray(verifiedSloCodes)||verifiedSloCodes.some(x=>!sloKey(x))||!Array.isArray(evidence))bad('Invalid evidence');
 const known=new Set(verifiedSloCodes),byTest=new Map(),quarantinedTests=new Set(),quarantinedSlo=new Set(),gaps=new Set();
 if(!known.size)gaps.add('No verified assessed SLO mapping available');
 for(const e of evidence){
  // Trust flags only after the server adapter establishes source/teacher provenance.
  // A single-SLO scored result (or independently attributed per-SLO score) is required.
  if(!e||e.studentRef!==s.studentRef||e.classCode!==s.classCode||e.grade!==s.grade||e.subject!==s.subject){gaps.add('Out-of-scope evidence excluded');continue;}
  const earned=points(e.earnedPoints),possible=points(e.possiblePoints);
  if(!id(e.distinctTestId)||!known.has(e.sloCode)||e.assessed!==true||e.teacherReviewed!==true||e.graded!==true||e.authoritative!==true||e.sloAttributionVerified!==true||e.generated===true&&e.generatedMaterialApproved!==true||earned===null||possible===null||possible<=0n||earned>possible){gaps.add('Incomplete, unmapped or unreviewed assessment excluded');continue;}
  const k=e.sloCode+':'+e.distinctTestId;
  const claimedDate=evidenceDate(e),completedDate=claimedDate&&claimedDate<=asOfDate?claimedDate:null;
  const sourceId=completedDate?e.sourceAssessmentId:null;
  const old=byTest.get(k);
  // Reposted canonical tests count once. Conflicting dates or marks are not
  // resolved by selecting a convenient/latest attempt; teacher must reconcile.
  if(old&&(old.earned!==earned||old.possible!==possible||old.completedDate!==completedDate)){
   quarantinedTests.add(k);quarantinedSlo.add(e.sloCode);gaps.add('Conflicting result or date for same distinct test excluded');continue;
  }
  // Identical alias across source rows does not increase test count.
  const stableId=old?.sourceId&&sourceId?[old.sourceId,sourceId].sort()[0]:sourceId;
  byTest.set(k,{sloCode:e.sloCode,distinctTestId:e.distinctTestId,earned,possible,completedDate,sourceId:stableId});
 }
 const slo=[...known].sort().map(sloCode=>{
  const valid=[...byTest].filter(([k,e])=>!quarantinedTests.has(k)&&e.sloCode===sloCode).map(([,e])=>e);
  const historical=weightedPercent(valid);
  // Missing/unverified time means a record could be in the latest ten; keep
  // historical score but do not certify any selected rolling window.
  const dated=valid.every(e=>Boolean(e.completedDate));
  const ordered=dated?[...valid].sort((a,b)=>b.completedDate.localeCompare(a.completedDate)||b.sourceId.localeCompare(a.sourceId,'en',{numeric:true})||a.distinctTestId.localeCompare(b.distinctTestId)):[];
  const n=policy.windowTests;
  const boundaryAmbiguous=ordered.length>n&&ordered[n-1].completedDate===ordered[n].completedDate;
  const windowStatus=quarantinedSlo.has(sloCode)?'conflicting_evidence':!dated?'missing_date':boundaryAmbiguous?'ambiguous_order':ordered.length<n?'insufficient_tests':'complete';
  if(windowStatus==='conflicting_evidence')gaps.add('Conflicting canonical test results require teacher reconciliation before rolling mastery.');
  if(windowStatus==='missing_date')gaps.add('Verified completion chronology is missing; rolling mastery is not calculated.');
  if(windowStatus==='ambiguous_order')gaps.add('Same-day test dates straddle the rolling window; teacher must resolve the completion order.');
  const window=['complete','insufficient_tests'].includes(windowStatus)?ordered.slice(0,n):null;
  const recent=window?weightedPercent(window):null;
  const mastered=windowStatus==='complete'&&recent.total>0n&&recent.earned*10000n>BigInt(policy.thresholdBasisPoints)*recent.total;
  return {sloCode,distinctTests:valid.length,historicalAggregatePercent:historical.percent,windowDistinctTests:window?.length??null,aggregatePercent:recent?.percent??null,windowStatus,status:windowStatus!=='complete'?'insufficient_evidence':mastered?'mastered':'continue_practice'};
 });
 if(!slo.some(x=>x.distinctTests))gaps.add('No authoritative graded SLO results available');
 return {status:slo.some(x=>x.distinctTests)?'available':'insufficient_evidence',policy,slo,gaps:[...gaps]};
}
// No parent notification, inference, or disclosure to LLM. The server may
// show kindly-worded local prompts only for actual verified records.
export function makeCheckIn({scope,attendance=[],results=[],lowMarkBasisPoints=7000}){
 const s=normalizeScope(scope);
 if(!integer(lowMarkBasisPoints,1,9999)||!Array.isArray(attendance)||!Array.isArray(results))bad('Invalid check-in source');
 const own=e=>e?.studentRef===s.studentRef&&e.classCode===s.classCode&&e.grade===s.grade&&e.subject===s.subject&&e.verified===true&&id(e.eventId);
 const absence=attendance.find(e=>own(e)&&e.status==='absent');
 const low=results.find(e=>{if(!own(e)||e.teacherReviewed!==true)return false;const a=points(e.earnedPoints),b=points(e.possiblePoints);return a!==null&&b!==null&&b>0n&&a<=b&&a*10000n<BigInt(lowMarkBasisPoints)*b;});
 if(!absence&&!low)return null;
 const event=absence||low;
 return {eventId:event.eventId,kind:absence?'absence':'low-score',prompt:absence?'We noticed a missed class. Is there a study or schedule difficulty your teacher can help with? You can skip this.':'Would you like help with the topics in this result? You can share a study difficulty with your teacher or skip.',optional:true,visibility:'assigned-teacher-only'};
}
export function normalizeCheckInResponse(input){
 const topics=new Set(['schedule','topic-difficulty','access-to-resources','need-teacher-help','prefer-not-to-say','other']);
 if(!input||!topics.has(input.category)||Object.keys(input).some(k=>!['category','note'].includes(k)))bad('Invalid check-in response');
 if(input.note!==undefined&&(typeof input.note!=='string'||input.note.length>300))bad('Note too long');
 return {category:input.category,note:input.category==='prefer-not-to-say'?'':(input.note||'').trim()};
}
export function assertSafePlan(plan){
 const x=normalizeIntake(plan.intake);
 for(const o of plan.options){if(!['A','B','C'].includes(o.code)||o.sessions.some(v=>!x.availableDays.includes(v.day)||v.minutes>x.minutesPerDay||v.minutes<10||!ACTIVITIES.includes(v.activity)))bad('Unsafe plan option');}
 return true;
}
