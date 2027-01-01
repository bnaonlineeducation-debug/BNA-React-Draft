import {createHash} from 'node:crypto';
import {canonicalScope} from './academicPrivate.js';
import {verifyProposal} from './academicLearningPlanDomain.js';

const hash=s=>createHash('sha256').update(s).digest('hex');
const stale=()=>Object.assign(new Error('Stale learning plan'),{code:'STALE_PLAN'});
const asJson=x=>typeof x==='string'?JSON.parse(x):x;
const allowedRole=(role)=>role==='student'||role==='teacher';
const userRef=x=>String(x);
function decode(row){
 if(!row)return null;
 const proposal=asJson(row.proposal_json);
 verifyProposal(proposal);
 if(proposal.version!==row.version||proposal.scope.studentRef!==userRef(row.student_user_id)||proposal.scope.classCode!==row.class_code)throw Error('Plan integrity');
 return {...proposal,status:row.status,selectedCode:row.selected_code,teacherFeedback:row.teacher_feedback};
}
export function createLearningPlanRepository({queryDb,withTransaction}){
 if(typeof queryDb!=='function'||typeof withTransaction!=='function')throw Error('Learning plan requires DB transaction adapter');
 async function liveIdentity(q,tokenHash,role,lock=false){
  const r=await q(`SELECT u.id,u.account_id FROM auth_sessions s INNER JOIN users u ON u.id=s.subject_id AND UPPER(u.account_id)=UPPER(s.account_code) WHERE s.token_hash=? AND s.expires_at>NOW() AND s.subject_role=? AND u.role=? AND u.status='active' LIMIT 1${lock?' FOR UPDATE':''}`,[tokenHash,role,role]);
  return r[0]||null;
 }
 async function authenticate(req,role){
  if(!allowedRole(role))return null;
  const m=/^Bearer ([A-Za-z0-9._~-]{1,4096})$/.exec(String(req.headers.authorization||''));
  if(!m)return null;
  const tokenHash=hash(m[1]),u=await liveIdentity(queryDb,tokenHash,role);
  if(!u)return null;
  return {role,tokenHash,userId:userRef(u.id),studentRef:role==='student'?userRef(u.id):undefined,teacherRef:role==='teacher'?userRef(u.id):undefined};
 }
 async function authorize(q,actor,classCode,studentRef,lock=false){
  if(!allowedRole(actor?.role))return null;
  const u=await liveIdentity(q,actor.tokenHash,actor.role,lock);
  if(!u||userRef(u.id)!==actor.userId)return null;
  const sid=actor.role==='student'?actor.userId:studentRef;
  if(!/^\d{1,20}$/.test(String(sid)))return null;
  const args=[sid,classCode,...(actor.role==='teacher'?[u.account_id]:[])];
  const rows=await q(`SELECT p.student_user_id,c.class_code,c.grade,c.subject,stu.account_id AS student_account_id
    FROM academic_learning_plan_pilot p
    JOIN users stu ON stu.id=p.student_user_id AND stu.role='student' AND stu.status='active'
    JOIN bna_class_students cs ON UPPER(cs.student_account_id)=UPPER(stu.account_id) AND cs.class_code=p.class_code
    JOIN bna_classes c ON c.class_code=p.class_code AND c.status='active'
    WHERE p.student_user_id=? AND p.class_code=? AND p.enabled=1${actor.role==='teacher'?' AND UPPER(c.teacher_account_id)=UPPER(?)':''}
    LIMIT 1${lock?' FOR UPDATE':''}`,args);
  const r=rows[0];if(!r)return null;
  const scope=canonicalScope(r);
  if(!scope.grade||!scope.subject)return null;
  return {...scope,classCode:r.class_code,studentRef:userRef(r.student_user_id),studentAccountId:r.student_account_id,pilotEnabled:true};
 }
 async function assertCurrent(q,s,actor,lock=false){
  const fresh=await authorize(q,actor,s.classCode,s.studentRef,lock);
  if(!fresh||fresh.studentRef!==s.studentRef||fresh.grade!==s.grade||fresh.subject!==s.subject)throw stale();
  return fresh;
 }
 async function listPilotClasses(actor){
  const u=await liveIdentity(queryDb,actor.tokenHash,'student');
  if(!u||userRef(u.id)!==actor.userId)return [];
  const rows=await queryDb(`SELECT p.class_code,c.grade,c.subject FROM academic_learning_plan_pilot p
   JOIN bna_class_students cs ON cs.class_code=p.class_code AND UPPER(cs.student_account_id)=UPPER(?)
   JOIN bna_classes c ON c.class_code=p.class_code AND c.status='active'
   WHERE p.student_user_id=? AND p.enabled=1 ORDER BY p.class_code`,[u.account_id,u.id]);
  return rows.map(r=>({...canonicalScope(r),classCode:r.class_code})).filter(r=>r.grade&&r.subject);
 }
 async function listTeacherPilotStudents(actor,classCode){
  const u=await liveIdentity(queryDb,actor.tokenHash,'teacher');
  if(!u||userRef(u.id)!==actor.userId)return [];
  const rows=await queryDb(`SELECT p.student_user_id,stu.account_id
   FROM academic_learning_plan_pilot p JOIN users stu ON stu.id=p.student_user_id AND stu.role='student' AND stu.status='active'
   JOIN bna_class_students cs ON cs.class_code=p.class_code AND UPPER(cs.student_account_id)=UPPER(stu.account_id)
   JOIN bna_classes c ON c.class_code=p.class_code AND c.status='active'
   WHERE p.class_code=? AND p.enabled=1 AND UPPER(c.teacher_account_id)=UPPER(?) ORDER BY p.student_user_id`,[classCode,u.account_id]);
  return rows.map(r=>({studentRef:userRef(r.student_user_id),studentAccountId:r.account_id}));
 }
 const head=(q,s,lock=false)=>q(`SELECT * FROM academic_learning_plan_heads WHERE student_user_id=? AND class_code=?${lock?' FOR UPDATE':''}`,[s.studentRef,s.classCode]).then(rows=>rows[0]||null);
 async function readState(s,actor){
  await assertCurrent(queryDb,s,actor);
  const h=await head(queryDb,s),out={active:null,pending:null,lastDecision:null,optedOut:h?.opted_out===1||h?.opted_out===true};
  if(h){
   for(const [key,col] of [['active','active_version'],['pending','pending_version'],['lastDecision','last_decision_version']]){
    if(!h[col])continue;
    const rows=await queryDb('SELECT * FROM academic_learning_plan_versions WHERE student_user_id=? AND class_code=? AND version=? LIMIT 1',[s.studentRef,s.classCode,h[col]]);
    out[key]=decode(rows[0]);
   }
  }
  if(out.active&&out.active.status!=='active'||out.pending&&out.pending.status!=='pending')throw Error('Plan head integrity');
  return out;
 }
 async function readCheckIn(s,actor,eventId){
  await assertCurrent(queryDb,s,actor);
  const rows=await queryDb('SELECT event_id,category,private_note FROM academic_learning_checkins WHERE student_user_id=? AND class_code=? AND event_id=? LIMIT 1',[s.studentRef,s.classCode,eventId]);
  const r=rows[0];
  return r?{eventId:r.event_id,category:r.category,...(actor.role==='teacher'?{note:r.private_note}:{})}:null;
 }
 async function readAcademicEvidence(s,actor){
  const fresh=await assertCurrent(queryDb,s,actor),gaps=[];
  const nowRows=await queryDb("SELECT DATE_FORMAT(CURDATE(),'%Y-%m-%d') AS as_of_date");
  const asOfDate=nowRows[0]?.as_of_date;if(typeof asOfDate!=='string')throw Error('Assessment reference date unavailable');
  // Existing real portal source tables; fetch only required status/score/metadata,
  // never recordings, notes bodies, answers, submissions, names or feedback text.
  const attendance=await queryDb(`SELECT s.id,r.status FROM portal_attendance_records r
    JOIN portal_attendance_sessions s ON s.id=r.session_id AND s.class_code=r.class_code
    WHERE r.class_code=? AND UPPER(r.student_account_id)=UPPER(?) AND s.session_date>=DATE_SUB(CURDATE(),INTERVAL 14 DAY)
    AND LOWER(r.status) IN ('present','late','absent','excused') ORDER BY s.session_date DESC,s.id DESC LIMIT 50`,[s.classCode,fresh.studentAccountId]);
  const results=await queryDb(`SELECT a.id,sc.obtained_marks,a.total_marks FROM portal_assessments a
    JOIN portal_assessment_scores sc ON sc.assessment_id=a.id
    WHERE a.class_code=? AND UPPER(sc.student_account_id)=UPPER(?) AND a.source_type='test'
    AND a.assessment_date>=DATE_SUB(CURDATE(),INTERVAL 14 DAY) ORDER BY a.assessment_date DESC,a.id DESC LIMIT 20`,[s.classCode,fresh.studentAccountId]);
  const resourceRows=await queryDb('SELECT DISTINCT material_type FROM portal_materials WHERE class_code=?',[s.classCode]);
  // Only explicit resource type; no text/URL content read or returned.
  const available=new Set(resourceRows.map(r=>String(r.material_type||'').toLowerCase()));
  const practice=await queryDb(`SELECT 1 AS available FROM academic_items WHERE grade=? AND subject=? AND academic_review='verified' AND presentation_review='verified' AND approval_state='approved' AND approved_version=version AND release_state='released' LIMIT 1`,[s.grade,s.subject]);
  const feedback=await queryDb(`SELECT 1 AS available FROM portal_assignment_submissions s JOIN portal_assignments a ON a.id=s.assignment_id WHERE a.class_code=? AND UPPER(s.student_account_id)=UPPER(?) AND s.teacher_feedback IS NOT NULL AND s.teacher_feedback<>'' LIMIT 1`,[s.classCode,fresh.studentAccountId]);
  const catalogue=await queryDb('SELECT slo_code FROM academic_learning_slo_catalog WHERE grade=? AND subject=? AND revoked_at IS NULL',[s.grade,s.subject]);
  // No source field currently maps portal assessment totals to a specific SLO.
  // Only explicit, teacher-reviewed mapping with fingerprint and canonical test ID qualifies.
  const mapped=await queryDb(`SELECT m.slo_code,m.canonical_test_id,m.material_origin,sc.obtained_marks,a.total_marks,CAST(a.id AS CHAR) AS source_assessment_id,DATE_FORMAT(a.assessment_date,'%Y-%m-%d') AS completion_date
   FROM academic_learning_assessed_test_map m
   JOIN academic_learning_slo_catalog cat ON cat.grade=m.grade AND cat.subject=m.subject AND cat.slo_code=m.slo_code AND cat.revoked_at IS NULL
   JOIN portal_assessments a ON a.id=m.assessment_id AND a.class_code=m.class_code AND a.source_type='test'
     AND SHA2(a.title,256)=m.expected_title_sha256 AND a.total_marks=m.expected_total_marks AND a.assessment_date=m.expected_assessment_date AND a.assessment_date<=CURDATE()
   JOIN portal_assessment_scores sc ON sc.assessment_id=a.id
   WHERE m.class_code=? AND m.grade=? AND m.subject=? AND m.revoked_at IS NULL AND UPPER(sc.student_account_id)=UPPER(?)`,[s.classCode,s.grade,s.subject,fresh.studentAccountId]);
  const own={studentRef:s.studentRef,classCode:s.classCode,grade:s.grade,subject:s.subject};
  if(!catalogue.length)gaps.push('No approved assessed syllabus mapping; SLO mastery remains unavailable.');
  if(!mapped.length)gaps.push('Existing marks/quiz totals are not attributed to a teacher-reviewed assessed SLO; no mastery claimed.');
  const counts={present:0,late:0,absent:0,excused:0};
  for(const r of attendance){const status=String(r.status).toLowerCase();if(Object.hasOwn(counts,status))counts[status]++;}
  const scored=results.filter(r=>r.obtained_marks!=null&&r.total_marks!=null&&Number.isFinite(Number(r.obtained_marks))&&Number.isFinite(Number(r.total_marks))&&Number(r.total_marks)>0&&Number(r.obtained_marks)>=0&&Number(r.obtained_marks)<=Number(r.total_marks));
  const total=scored.reduce((n,r)=>n+Number(r.total_marks),0),earned=scored.reduce((n,r)=>n+Number(r.obtained_marks),0);
  return {
   asOfDate,
   activity:{windowDays:14,attendanceRecords:attendance.length,...counts,teacherRecordedTests:scored.length,aggregateTestPercent:total?Math.round(earned/total*10000)/100:null},
   resources:{notes:[...available].some(x=>['notes','pdf notes','formula sheet','pdf','document','study material','lecture guide'].includes(x)),lectures:[...available].some(x=>['video','lecture','recording'].includes(x)),reviewedPractice:practice.length>0,feedback:feedback.length>0},
   verifiedSloCodes:catalogue.map(r=>r.slo_code),
   evidence:mapped.map(r=>({...own,distinctTestId:r.canonical_test_id,completionDate:r.completion_date,completionDateVerified:true,sourceAssessmentId:String(r.source_assessment_id),sloCode:r.slo_code,assessed:true,teacherReviewed:true,graded:true,authoritative:true,sloAttributionVerified:true,earnedPoints:r.obtained_marks,possiblePoints:r.total_marks,generated:r.material_origin==='teacher_reviewed_generated',generatedMaterialApproved:r.material_origin==='teacher_reviewed_generated'})),
   attendance:attendance.map(r=>({...own,eventId:'attendance-'+r.id,status:String(r.status).toLowerCase(),verified:true})),
   results:results.map(r=>({...own,eventId:'assessment-'+r.id,earnedPoints:r.obtained_marks,possiblePoints:r.total_marks,verified:true,teacherReviewed:true})),gaps
  };
 }
 async function lockHead(q,s,actor){
  await assertCurrent(q,s,actor,true);
  await q('INSERT IGNORE INTO academic_learning_plan_heads (student_user_id,class_code) VALUES (?,?)',[s.studentRef,s.classCode]);
  const h=await head(q,s,true);if(!h)throw stale();return h;
 }
 function compare(h,v){if((h.pending_version||null)!==v.expectedPending||(h.active_version||null)!==v.expectedActive)throw stale();}
 async function event(q,s,actor,action,v,selected=null,attested=false){
  await q('INSERT INTO academic_learning_plan_events (student_user_id,class_code,actor_user_id,action,version,selected_code,attested) VALUES (?,?,?,?,?,?,?)',[s.studentRef,s.classCode,actor.userId,action,v,selected,attested?1:0]);
 }
 async function transition(q,s,v,from,to){
  const r=await q('UPDATE academic_learning_plan_versions SET status=? WHERE student_user_id=? AND class_code=? AND version=? AND status=?',[to,s.studentRef,s.classCode,v,from]);if(r.affectedRows!==1)throw stale();
 }
 async function createPending(s,actor,v){
  if(actor.role!=='student')throw stale();
  verifyProposal(v.proposal);
  return withTransaction(async q=>{
   const h=await lockHead(q,s,actor);compare(h,v);
   if(v.proposal.scope.studentRef!==s.studentRef||v.proposal.scope.classCode!==s.classCode||v.proposal.priorActiveVersion!==(h.active_version||null))throw stale();
   if(h.pending_version){await transition(q,s,h.pending_version,'pending','superseded');await event(q,s,actor,'supersede',h.pending_version);}
   await q('INSERT INTO academic_learning_plan_versions (version,student_user_id,class_code,proposal_json) VALUES (?,?,?,?)',[v.proposal.version,s.studentRef,s.classCode,JSON.stringify(v.proposal)]);
   await event(q,s,actor,'propose',v.proposal.version);
   await q('UPDATE academic_learning_plan_heads SET pending_version=?,opted_out=0 WHERE student_user_id=? AND class_code=?',[v.proposal.version,s.studentRef,s.classCode]);
  });
 }
 async function decidePending(s,actor,v){
  if(actor.role!=='teacher'||v.attested!==true)throw stale();
  verifyProposal(v.decided);
  return withTransaction(async q=>{
   const h=await lockHead(q,s,actor);compare(h,v);
   if(h.opted_out||v.decided.version!==h.pending_version||!['active','rejected'].includes(v.decided.status))throw stale();
   const r=await q(`UPDATE academic_learning_plan_versions SET status=?,selected_code=?,teacher_feedback=?,decision_by_user_id=?,decided_at=NOW()
     WHERE student_user_id=? AND class_code=? AND version=? AND status='pending'`,[v.decided.status,v.decided.selectedCode,v.decided.teacherFeedback,actor.userId,s.studentRef,s.classCode,v.decided.version]);
   if(r.affectedRows!==1)throw stale();
   if(v.decided.status==='active'&&h.active_version){await transition(q,s,h.active_version,'active','superseded');await event(q,s,actor,'supersede',h.active_version);}
   await event(q,s,actor,v.decided.status==='active'?'approve':'reject',v.decided.version,v.decided.selectedCode,true);
   await q('UPDATE academic_learning_plan_heads SET pending_version=NULL,active_version=?,last_decision_version=? WHERE student_user_id=? AND class_code=?',[v.decided.status==='active'?v.decided.version:h.active_version,v.decided.version,s.studentRef,s.classCode]);
  });
 }
 async function withdraw(s,actor,v){
  if(actor.role!=='student')throw stale();
  return withTransaction(async q=>{
   const h=await lockHead(q,s,actor);compare(h,v);
   for(const [key,from] of [['pending_version','pending'],['active_version','active']])if(h[key]){await transition(q,s,h[key],from,'withdrawn');await event(q,s,actor,'withdraw',h[key]);}
   await q('UPDATE academic_learning_plan_heads SET pending_version=NULL,active_version=NULL,last_decision_version=NULL,opted_out=1 WHERE student_user_id=? AND class_code=?',[s.studentRef,s.classCode]);
  });
 }
 async function saveCheckIn(s,actor,v){
  if(actor.role!=='student')throw stale();
  return withTransaction(async q=>{
   const h=await lockHead(q,s,actor);if(h.opted_out)throw stale();
   // Exact current event ownership verified within same transaction. Source
   // query uses only grades/attendance, never asks the student to prove cause.
   const id=v.eventId.match(/^(attendance|assessment)-(\d+)$/);
   if(!id)throw stale();
   const fresh=await assertCurrent(q,s,actor,true);
   const rows=id[1]==='attendance'&&v.kind==='absence'
    ?await q(`SELECT 1 FROM portal_attendance_records r JOIN portal_attendance_sessions s ON s.id=r.session_id AND s.class_code=r.class_code
       WHERE s.id=? AND r.class_code=? AND UPPER(r.student_account_id)=UPPER(?) AND LOWER(r.status)='absent' AND s.session_date>=DATE_SUB(CURDATE(),INTERVAL 14 DAY) LIMIT 1 FOR UPDATE`,[id[2],s.classCode,fresh.studentAccountId])
    :id[1]==='assessment'&&v.kind==='low-score'?await q(`SELECT 1 FROM portal_assessments a JOIN portal_assessment_scores sc ON sc.assessment_id=a.id
       WHERE a.id=? AND a.class_code=? AND UPPER(sc.student_account_id)=UPPER(?) AND a.source_type='test' AND a.total_marks>0 AND sc.obtained_marks>=0 AND sc.obtained_marks*100<a.total_marks*70 AND a.assessment_date>=DATE_SUB(CURDATE(),INTERVAL 14 DAY) LIMIT 1 FOR UPDATE`,[id[2],s.classCode,fresh.studentAccountId]):[];
   if(!rows.length)throw stale();
   // Allow student correction of their own response. Never overwrite on behalf of teacher.
   await q(`INSERT INTO academic_learning_checkins (student_user_id,class_code,event_id,event_kind,category,private_note)
    VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE category=VALUES(category),private_note=VALUES(private_note)`,[s.studentRef,s.classCode,v.eventId,v.kind,v.response.category,v.response.note]);
  });
 }
 return {authenticate,authorizePilotScope:(a,c,s)=>authorize(queryDb,a,c,s),listPilotClasses,listTeacherPilotStudents,readState,readCheckIn,readAcademicEvidence,createPending,decidePending,withdraw,saveCheckIn};
}
