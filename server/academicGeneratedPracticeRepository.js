import {createHash} from 'node:crypto';
import {canonicalScope} from './academicPrivate.js';
import {generatedStemFingerprint,verifyPracticeDraft,decidePracticeDraft,OFFICIAL_G9_MATHS_SYLLABUS_SHA} from './academicGeneratedPractice.js';
const stale=()=>Object.assign(Error('Practice scope/version changed'),{code:'STALE_GENERATED_PRACTICE'});
const sha=x=>createHash('sha256').update(x).digest('hex');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const version=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function readDraft(row){
 const draft=typeof row.draft_json==='string'?JSON.parse(row.draft_json):row.draft_json;
 verifyPracticeDraft(draft);
 if(draft.version!==row.version||draft.scope.classCode!==row.class_code||draft.request.requestId!==row.request_id||!['pending-teacher-review','teacher-reviewed-not-released','rejected'].includes(row.review_status))throw Error('Generated practice integrity');
 return {draft,reviewStatus:row.review_status};
}
export function createGeneratedPracticeRepository({queryDb,withTransaction}){
 if(typeof queryDb!=='function'||typeof withTransaction!=='function')throw Error('Protected DB transaction required');
 async function identity(q,t,lock=false){const rows=await q(`SELECT u.id,u.account_id FROM auth_sessions s JOIN users u ON u.id=s.subject_id AND UPPER(u.account_id)=UPPER(s.account_code) WHERE s.token_hash=? AND s.expires_at>NOW() AND s.subject_role='teacher' AND u.role='teacher' AND u.status='active' LIMIT 1${lock?' FOR UPDATE':''}`,[t]);return rows[0]||null;}
 async function authenticate(req){const m=/^Bearer ([A-Za-z0-9._~-]{1,4096})$/.exec(String(req.headers.authorization||''));if(!m)return null;const tokenHash=sha(m[1]),u=await identity(queryDb,tokenHash);return u?{role:'teacher',teacherRef:String(u.id),tokenHash}:null;}
 async function current(q,a,classCode,lock=false){
  if(a?.role!=='teacher'||!id(classCode)||!version(a.tokenHash))return null;
  const u=await identity(q,a.tokenHash,lock);if(!u||String(u.id)!==a.teacherRef)return null;
  const rows=await q(`SELECT c.class_code,c.grade,c.subject FROM bna_classes c WHERE c.class_code=? AND c.status='active' AND UPPER(c.teacher_account_id)=UPPER(?) AND EXISTS (SELECT 1 FROM academic_learning_plan_pilot p JOIN users st ON st.id=p.student_user_id AND st.role='student' AND st.status='active' JOIN bna_class_students cs ON cs.class_code=p.class_code AND UPPER(cs.student_account_id)=UPPER(st.account_id) WHERE p.class_code=c.class_code AND p.enabled=1) LIMIT 1${lock?' FOR UPDATE':''}`,[classCode,u.account_id]);
  const r=rows[0];if(!r)return null;const s=canonicalScope(r);if(s.grade!==9||s.subject!=='mathematics')return null;return {grade:9,subject:'mathematics',classCode:r.class_code};
 }
 async function authScope(actor,classCode){return current(queryDb,actor,classCode);}
 async function assertCurrent(q,actor,s,lock=false){const n=await current(q,actor,s.classCode,lock);if(!n||n.grade!==s.grade||n.subject!==s.subject)throw stale();return n;}
 async function keySource(q,code,lock=false){
  const rows=await q(`SELECT c.slo_code,c.syllabus_sha256,c.source_page,c.verified_by_user_id,c.verified_at,l.skill_label FROM academic_learning_slo_catalog c JOIN academic_generated_practice_slo_labels l ON l.grade=c.grade AND l.subject=c.subject AND l.slo_code=c.slo_code AND l.syllabus_sha256=c.syllabus_sha256 AND l.source_page=c.source_page WHERE c.grade=9 AND c.subject='mathematics' AND c.slo_code=? AND c.syllabus_sha256=? AND c.revoked_at IS NULL AND l.revoked_at IS NULL AND c.verified_by_user_id IS NOT NULL AND c.verified_at IS NOT NULL AND l.verified_by_user_id IS NOT NULL AND l.verified_at IS NOT NULL LIMIT 1${lock?' FOR UPDATE':''}`,[code,OFFICIAL_G9_MATHS_SYLLABUS_SHA]);
  const r=rows[0];if(!r)return null;return {grade:9,subject:'mathematics',sloCode:r.slo_code,syllabusSha256:r.syllabus_sha256,sourcePage:Number(r.source_page),skillLabel:r.skill_label,assessed:true,verifiedBy:String(r.verified_by_user_id),verifiedAt:new Date(r.verified_at).toISOString(),revokedAt:null};
 }
 async function source(actor,s,code){await assertCurrent(queryDb,actor,s);return keySource(queryDb,code);}
 async function listSlos(actor,s){await assertCurrent(queryDb,actor,s);const rows=await queryDb(`SELECT c.slo_code,l.skill_label FROM academic_learning_slo_catalog c JOIN academic_generated_practice_slo_labels l ON l.grade=c.grade AND l.subject=c.subject AND l.slo_code=c.slo_code AND l.syllabus_sha256=c.syllabus_sha256 AND l.source_page=c.source_page WHERE c.grade=9 AND c.subject='mathematics' AND c.syllabus_sha256=? AND c.revoked_at IS NULL AND l.revoked_at IS NULL AND c.verified_by_user_id IS NOT NULL AND c.verified_at IS NOT NULL AND l.verified_by_user_id IS NOT NULL AND l.verified_at IS NOT NULL ORDER BY c.slo_code`,[OFFICIAL_G9_MATHS_SYLLABUS_SHA]);await assertCurrent(queryDb,actor,s);return rows.filter(r=>/^\d{1,2}\.\d{1,2}\.\d{1,2}$/.test(r.slo_code)&&typeof r.skill_label==='string'&&r.skill_label.length<=400).map(r=>({sloCode:r.slo_code,skillLabel:r.skill_label}));}
 async function known(q){
  // Exact private scope only, no answer or question passed to provider. Read all candidate stems
  // locally, no truncating LIMIT (which silently weakens dedupe). Existing raw text may contain
  // newlines; canonicalize them before fingerprinting, fail closed on invalid excluded data.
  const rows=await q("SELECT stem FROM academic_items WHERE grade=9 AND subject='mathematics'");
  const saved=await q('SELECT fingerprint FROM academic_generated_practice_stems');
  return [...new Set([...rows.map(r=>generatedStemFingerprint(String(r.stem).replace(/\s+/gu,' '))),...saved.map(r=>r.fingerprint)])];
 }
 async function duplicateIndex(actor,s){await assertCurrent(queryDb,actor,s);return known(queryDb);}
 async function reserve(actor,s,request,policy){
  if(!Number.isSafeInteger(policy?.dailyLimitMicroUsd)||!Number.isSafeInteger(policy?.reserveMicroUsd)||!Number.isSafeInteger(policy?.monthlyLimitMicroUsd)||policy.monthlyLimitMicroUsd>5000000||policy.monthlyLimitMicroUsd<policy.reserveMicroUsd||policy.reserveMicroUsd<=0||policy.dailyLimitMicroUsd<policy.reserveMicroUsd)return false;
  return withTransaction(async q=>{
   await assertCurrent(q,actor,s,true);if(!await keySource(q,request.sloCode,true))throw stale();
   await q('INSERT IGNORE INTO academic_generated_practice_budget (budget_day) VALUES (UTC_DATE())');
   const b=(await q('SELECT reserved_micro_usd FROM academic_generated_practice_budget WHERE budget_day=UTC_DATE() FOR UPDATE'))[0];
   if(!b||!Number.isSafeInteger(Number(b.reserved_micro_usd))||Number(b.reserved_micro_usd)+policy.reserveMicroUsd>policy.dailyLimitMicroUsd)return false;
   const month=(await q("SELECT DATE_FORMAT(UTC_DATE(),'%Y-%m') AS usage_month"))[0]?.usage_month;if(!/^20\d{2}-\d{2}$/.test(String(month)))return false;
   await q('INSERT IGNORE INTO academic_tutor_monthly_budget(usage_month,reserved_micro_usd) VALUES(?,0)',[month]);const shared=(await q('SELECT reserved_micro_usd FROM academic_tutor_monthly_budget WHERE usage_month=? FOR UPDATE',[month]))[0];if(!shared||!Number.isSafeInteger(Number(shared.reserved_micro_usd))||Number(shared.reserved_micro_usd)+policy.reserveMicroUsd>policy.monthlyLimitMicroUsd)return false;
   const prior=await q('SELECT request_id FROM academic_generated_practice_requests WHERE request_id=? LIMIT 1 FOR UPDATE',[request.requestId]);if(prior.length)return false;
   await q('INSERT INTO academic_generated_practice_requests (request_id,class_code,teacher_user_id,budget_day,reserved_micro_usd) VALUES (?,?,?,UTC_DATE(),?)',[request.requestId,s.classCode,actor.teacherRef,policy.reserveMicroUsd]);
   await q('UPDATE academic_generated_practice_budget SET reserved_micro_usd=reserved_micro_usd+? WHERE budget_day=UTC_DATE()',[policy.reserveMicroUsd]);await q('UPDATE academic_tutor_monthly_budget SET reserved_micro_usd=reserved_micro_usd+? WHERE usage_month=?',[policy.reserveMicroUsd,month]);return true;
  });
 }
 function sameSource(s,d){return s&&s.sloCode===d.source.sloCode&&s.syllabusSha256===d.source.syllabusSha256&&s.sourcePage===d.source.sourcePage&&s.skillLabel.normalize('NFC').trim().replace(/\s+/gu,' ')===d.source.skillLabel;}
 async function save(actor,s,draft){
  verifyPracticeDraft(draft);if(draft.scope.classCode!==s.classCode)throw stale();
  return withTransaction(async q=>{
   await assertCurrent(q,actor,s,true);if(!sameSource(await keySource(q,draft.source.sloCode,true),draft))throw stale();
   const request=(await q('SELECT class_code,teacher_user_id FROM academic_generated_practice_requests WHERE request_id=? FOR UPDATE',[draft.request.requestId]))[0];if(!request||request.class_code!==s.classCode||String(request.teacher_user_id)!==actor.teacherRef)throw stale();
   const fingerprints=new Set(await known(q));if(draft.items.some(i=>fingerprints.has(i.fingerprint)))throw stale();
   await q('INSERT INTO academic_generated_practice_drafts (version,request_id,class_code,created_by_user_id,draft_json) VALUES (?,?,?,?,?)',[draft.version,draft.request.requestId,s.classCode,actor.teacherRef,JSON.stringify(draft)]);
   for(const i of draft.items)await q('INSERT INTO academic_generated_practice_stems (fingerprint,draft_version) VALUES (?,?)',[i.fingerprint,draft.version]);
  });
 }
 async function list(actor,s){await assertCurrent(queryDb,actor,s);const rows=await queryDb('SELECT version,request_id,class_code,draft_json,review_status FROM academic_generated_practice_drafts WHERE class_code=? ORDER BY created_at DESC,version LIMIT 50',[s.classCode]);const data=rows.map(readDraft);await assertCurrent(queryDb,actor,s);return data;}
 async function decide(actor,s,b){return withTransaction(async q=>{
  await assertCurrent(q,actor,s,true);if(!version(b.version))throw stale();
  const row=(await q('SELECT version,request_id,class_code,draft_json,review_status FROM academic_generated_practice_drafts WHERE class_code=? AND version=? FOR UPDATE',[s.classCode,b.version]))[0];if(!row||row.review_status!=='pending-teacher-review')throw stale();const {draft}=readDraft(row);
  if(!sameSource(await keySource(q,draft.source.sloCode,true),draft))throw stale();
  const receipt=decidePracticeDraft({draft,actor:{...actor,assignedClassCode:s.classCode},expectedVersion:b.version,decision:b.decision,attested:b.attested,academicCheck:b.academicCheck,duplicateCheck:b.duplicateCheck,safetyCheck:b.safetyCheck});
  const result=await q("UPDATE academic_generated_practice_drafts SET review_status=?,reviewed_by_user_id=?,reviewed_at=UTC_TIMESTAMP() WHERE version=? AND class_code=? AND review_status='pending-teacher-review'",[receipt.status,actor.teacherRef,b.version,s.classCode]);if(result.affectedRows!==1)throw stale();return {version:receipt.version,status:receipt.status,teacherApproved:receipt.teacherApproved,studentReleased:false,masteryEligible:false};
 });}
 return {authenticate,authScope,source,listSlos,duplicateIndex,reserve,save,list,decide};
}
