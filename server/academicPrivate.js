import crypto from 'node:crypto';
import {registerBulkTeacherReview} from './academicBulkReview.js';
import {parsePracticeRequest} from './academicStudentRequest.js';
import {validateMathSegments,validateMathSteps} from '../shared/academicMath.js';

export const digest = (value) => crypto.createHash('sha256').update(value).digest('hex');
// Preserve mathematical operators/case/numbers; only trim/normalize whitespace.
export const sessionAttemptHash = (sessionToken,ticket) => digest('bna-attempt-v2:'+digest(sessionToken)+':'+ticket);
const attemptHash=(req,ticket)=>sessionAttemptHash(String(req.headers.authorization||'').slice(7),ticket);
export const exactHash = (stem) => digest(String(stem).normalize('NFC').trim().replace(/\s+/gu, ' '));
const idRx = /^[A-Za-z0-9_-]{1,128}$/;
const hashRx = /^[0-9a-f]{64}$/;
const subjects = new Map([
 ['physics','physics'], ['mathematics','mathematics'], ['math','mathematics'], ['maths','mathematics'],
 ['biology','biology'], ['chemistry','chemistry'], ['computer science','computer-science'],
 ['computer-science','computer-science'], ['cs','computer-science'],
]);
export function canonicalScope(row) {
 const grade = String(row.grade ?? '').trim().toLowerCase().replace(/[-_]/g,' ').replace(/\s+/g,' ');
 return {grade: ['9','grade 9','class 9','ssc i','ssc 1'].includes(grade) ? 9 : ['10','grade 10','class 10','ssc ii','ssc 2'].includes(grade) ? 10 : null,
 subject: subjects.get(String(row.subject ?? '').trim().toLowerCase()) || null};
}
const json = (v) => typeof v === 'string' ? JSON.parse(v) : v;
const safeText = (v,max=12000) => typeof v === 'string' && v.length <= max ? v : null;
const release = "academic_review='verified' AND presentation_review='verified' AND approval_state='approved' AND approved_version=version AND release_state='released'";
const noStore = (res) => {res.set('Cache-Control','private, no-store'); res.set('X-Content-Type-Options','nosniff');};
const deny = (res,status=404) => res.status(status).json({error:status===401?'Sign in to your student or teacher portal.':status===403?'This learning content is not available for your active class.':status===503?'Protected academic practice is currently unavailable.':'This learning item is unavailable.'});
function citation(raw) {
 const s=json(raw);
 if(!s || !['original-exam','source-local'].includes(s.type)) throw new Error('source');
 const out={type:s.type};
 for(const key of ['year','paper','question','label','edition']) {
  if(s[key]!==undefined && (typeof s[key]==='string'||typeof s[key]==='number')) out[key]=String(s[key]).slice(0,200);
 }
 if(s.type==='original-exam' && (!out.year || !out.paper || !out.question)) throw new Error('citation');
 return out;
}
function presentation(raw,stem,options,budget) {
 const p=json(raw);
 if(!p || !Array.isArray(p.blocks) || p.blocks.length>24) throw new Error('presentation');
 const blocks=p.blocks.map(b=>{
  if(b.type==='table' && Array.isArray(b.rows) && b.rows.length>0 && b.rows.length<=40 &&
   b.rows.every(r=>Array.isArray(r)&&r.length>0&&r.length<=12&&r.every(x=>safeText(x,2000)!==null))) return {type:'table',rows:b.rows,header:b.header===true};
  if(b.type==='image' && idRx.test(b.assetId) && hashRx.test(b.sha256) && safeText(b.alt,500)!==null && ['stem','A','B','C','D'].includes(b.position)) return {type:'image',assetId:b.assetId,sha256:b.sha256,alt:b.alt,position:b.position};
  throw new Error('block');
 });
 const result={blocks};
 if(Object.keys(p).some(k=>!['blocks','math_segments_proposal'].includes(k)))throw new Error('presentation');
 if(Object.hasOwn(p,'math_segments_proposal'))result.mathSegments=validateMathSegments(p.math_segments_proposal,stem,options,budget);
 return result;
}
function canonicalJson(v) {
 if(Array.isArray(v))return '['+v.map(canonicalJson).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonicalJson(v[k])).join(',')+'}';
 return JSON.stringify(v);
}
export function itemVersion(r) {
 const doc={};
 for(const k of ['item_id','grade','subject','chapter','slo','kind','stem','options_json','answer_json','source_json','presentation_json','exact_hash','academic_review','presentation_review']) {
  doc[k]=k==='grade'?Number(r[k]):k.endsWith('_json')?json(r[k]):r[k];
 }
 return digest(canonicalJson(doc));
}
export function normalizeItem(r) {
 if(!r || !idRx.test(r.item_id)||!hashRx.test(r.version)||!['mcq','crq','erq'].includes(r.kind)||!safeText(r.stem)||r.exact_hash!==exactHash(r.stem)) throw new Error('item');
 const scope=canonicalScope(r);
 if(!scope.grade||scope.subject!==r.subject) throw new Error('scope');
 const o=json(r.options_json), a=json(r.answer_json), budget={left:2048};
 if(!Array.isArray(o)||!a||typeof a!=='object'||Array.isArray(a))throw new Error('answer');
 const p=presentation(r.presentation_json,r.stem,o,budget);
 if(r.kind==='mcq' && (!Array.isArray(o)||o.length!==4||!o.every(x=>safeText(x,4000)!==null)||!Number.isInteger(a?.correctIndex)||a.correctIndex<0||a.correctIndex>3||!safeText(a.explanation))) throw new Error('answer');
 if(r.kind==='mcq' && o.some((x,i)=>!x.trim()&&!p.blocks.some(b=>b.type==='image'&&b.position==='ABCD'[i])))throw new Error('missing option');
 if(r.kind!=='mcq' && (!Array.isArray(o)||o.length||!safeText(a?.solution))) throw new Error('written answer');
 const answer=r.kind==='mcq'?{correctIndex:a.correctIndex,explanation:a.explanation}:{solution:a.solution};
 const answerFields=r.kind==='mcq'?['correctIndex','explanation','steps_proposal']:['solution','steps_proposal'];
 if(Object.keys(a).some(k=>!answerFields.includes(k)))throw new Error('answer fields');
 if(Object.hasOwn(a,'steps_proposal'))answer.steps=validateMathSteps(a.steps_proposal,budget);
 if(itemVersion(r)!==r.version)throw new Error('version');
 return {itemId:r.item_id,version:r.version,grade:scope.grade,subject:scope.subject,chapter:String(r.chapter||'').slice(0,160),slo:String(r.slo||'').slice(0,160),kind:r.kind,stem:r.stem,options:o,source:citation(r.source_json),presentation:p,answer};
}
const visible=({answer,...rest})=>rest;
async function identity(q,req,role,lock=false) {
 const m=/^Bearer ([A-Za-z0-9._~-]{1,4096})$/.exec(String(req.headers.authorization||''));
 if(!m)return null;
 const rows=await q(`SELECT u.id,u.account_id FROM auth_sessions s INNER JOIN users u ON u.id=s.subject_id AND UPPER(u.account_id)=UPPER(s.account_code) WHERE s.token_hash=? AND s.expires_at>NOW() AND s.subject_role=? AND u.role=? AND u.status='active' LIMIT 1${lock?' FOR UPDATE':''}`,[digest(m[1]),role,role]);
 return rows[0]||null;
}
async function classes(q,user,role) {
 const rows=await q(role==='student'?`SELECT c.class_code,c.grade,c.subject FROM bna_class_students cs JOIN bna_classes c ON c.class_code=cs.class_code WHERE UPPER(cs.student_account_id)=UPPER(?) AND c.status='active'`:`SELECT c.class_code,c.grade,c.subject FROM bna_classes c WHERE UPPER(c.teacher_account_id)=UPPER(?) AND c.status='active'`,[user.account_id]);
 return rows.map(r=>({...canonicalScope(r),classCode:r.class_code})).filter(r=>r.grade&&r.subject);
}
const allowed=(list,code,item)=>list.some(c=>c.classCode===code&&c.grade===Number(item.grade)&&c.subject===item.subject);
export function registerAcademicPrivate(app,{queryDb,hasDb,enabled=()=>false,reviewEnabled=()=>false,withTransaction,bulkTestManifest}) {
 // Separate rate limiting by authenticated identity; no user messages or answers in logs.
 const rates=new Map();
 const guard=(role,handler,review=false)=>async(req,res)=>{
  noStore(res);
  if(!hasDb())return deny(res,503);
  try {
   const user=await identity(queryDb,req,role);
   if(!user)return deny(res,401);
   if(!(review?reviewEnabled():enabled()))return deny(res,503);
   const key=role+':'+user.id, now=Date.now();
   if(rates.size>10000)for(const [k,v] of rates)if(now-v.start>=60000)rates.delete(k);
   const r=rates.get(key);
   if(!r||now-r.start>=60000)rates.set(key,{start:now,count:1});
   else if(++r.count>60)return res.status(429).json({error:'Please wait a minute before retrying.'});
   const scope=await classes(queryDb,user,role);
   return await handler(req,res,user,scope);
  }catch{return deny(res,503);}
 };
 async function readItem(itemId,where=release) {
  if(!idRx.test(itemId))return null;
  const rows=await queryDb(`SELECT * FROM academic_items WHERE item_id=? AND ${where} LIMIT 1`,[itemId]);
  return rows[0]||null;
 }
 // Exact verified item only; duplicate stem hashes return unavailable, no guessed solution.
 async function find(req,scope) {
  const c=scope.find(x=>x.classCode===req.body?.classCode);
  if(!c)return null;
  if(req.body?.itemId){
   const r=await readItem(req.body.itemId);
   return r&&allowed(scope,c.classCode,r)?{r,c}:null;
  }
  const stem=safeText(req.body?.question,12000);
  if(!stem||!stem.trim())return null;
  const rows=await queryDb(`SELECT * FROM academic_items WHERE grade=? AND subject=? AND exact_hash=? AND ${release} LIMIT 2`,[c.grade,c.subject,exactHash(stem)]);
  if(rows.length===1)return {r:rows[0],c};
  if(rows.length>1)return null;
  const request=parsePracticeRequest(stem);
  if(!request||c.grade!==9||c.subject!=='mathematics')return null;
  const original="(JSON_UNQUOTE(JSON_EXTRACT(source_json,'$.type'))='original-exam' AND JSON_UNQUOTE(JSON_EXTRACT(source_json,'$.year'))=?)";
  const local="(JSON_UNQUOTE(JSON_EXTRACT(source_json,'$.type'))='source-local' AND JSON_UNQUOTE(JSON_EXTRACT(source_json,'$.label')) LIKE ?)";
  const yearSql=request.year?(request.officialOnly?' AND '+original:' AND ('+original+' OR '+local+')'):(request.officialOnly?" AND JSON_UNQUOTE(JSON_EXTRACT(source_json,'$.type'))='original-exam'":'');
  const kindSql=request.kind?' AND kind=?':'';
  const args=request.year?[request.year,...(request.officialOnly?[]:['%· Year: '+request.year+'%'])]:[];
  // Prefer a verified original exam. An explicitly printed local year is usable only as a local Blueprint citation, never as an official exam lookup.
  const matches=await queryDb(`SELECT * FROM academic_items WHERE grade=? AND subject=? AND chapter=? AND ${release}${kindSql}${yearSql} ORDER BY CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(source_json,'$.type'))='original-exam' THEN 0 ELSE 1 END,item_id LIMIT 12`,[c.grade,c.subject,request.chapter,...(request.kind?[request.kind]:[]),...args]);
  for(const r of matches){
   if(!allowed(scope,c.classCode,r)||r.chapter!==request.chapter||(request.kind&&r.kind!==request.kind)||r.academic_review!=='verified'||r.presentation_review!=='verified'||r.approval_state!=='approved'||r.approved_version!==r.version||r.release_state!=='released')continue;
   const x=normalizeItem(r);
   if(request.officialOnly&&x.source.type!=='original-exam')continue;
   if(request.year){
    const printedLocalYear=x.source.type==='source-local'&&!request.officialOnly?/· Year: (20\d{2})(?:\s*[–-]\s*Model Paper)?$/.exec(x.source.label||'')?.[1]:null;
    if(x.source.type==='original-exam'?x.source.year!==request.year:printedLocalYear!==request.year)continue;
   }
   return {r,c,request};
  }
  return null;
 }
 app.get('/api/student-practice/scope',guard('student',async(_req,res,_user,scope)=>{
  // Only active enrolled classes with actual released content are selectable.
  // No question text, answers, IDs or counts leave the server on this check.
  const pairs=[...new Map(scope.map(c=>[c.grade+':'+c.subject,[c.grade,c.subject]])).values()];
  const available=pairs.length?await queryDb(`SELECT DISTINCT grade,subject FROM academic_items WHERE (${pairs.map(()=>'(grade=? AND subject=?)').join(' OR ')}) AND ${release}`,pairs.flat()):[];
  const keys=new Set(available.map(c=>Number(c.grade)+':'+c.subject));
  return res.json({classes:scope.filter(c=>keys.has(c.grade+':'+c.subject)),enrolledClasses:scope});
 }));
 app.get('/api/student-practice/items',guard('student',async(req,res,_user,scope)=>{
  const c=scope.find(x=>x.classCode===req.query.classCode);
  if(!c)return deny(res,403);
  const cursor=typeof req.query.after==='string'&&idRx.test(req.query.after)?req.query.after:'';
  const rows=await queryDb(`SELECT * FROM academic_items WHERE grade=? AND subject=? AND item_id>? AND ${release} ORDER BY item_id LIMIT 12`,[c.grade,c.subject,cursor]);
  return res.json({items:rows.map(r=>{const x=normalizeItem(r);return {itemId:x.itemId,chapter:x.chapter,kind:x.kind,stem:x.stem,...(x.presentation.mathSegments?{mathSegments:x.presentation.mathSegments}:{})};}),next:rows.length===12?rows.at(-1).item_id:null});
 }));
 app.post('/api/student-assistant/message',guard('student',async(req,res,_user,scope)=>{
  // No unattempted answer leaks. Exact search returns a practice entry, not an answer.
  const hit=await find(req,scope);
  if(!hit)return deny(res);
  return res.json({item:visible(normalizeItem(hit.r)),mode:hit.request?'scoped-reviewed-practice':'exact-reviewed-practice',modelCalls:0});
 }));
 app.post('/api/student-practice/start',guard('student',async(req,res,user,scope)=>{
  const hit=await find(req,scope);
  if(!hit)return deny(res);
  const item=normalizeItem(hit.r);
  const ticket=crypto.randomBytes(32).toString('hex');
  await queryDb('INSERT INTO academic_attempts (token_hash,user_id,item_id,version,class_code,expires_at) VALUES (?,?,?,?,?,DATE_ADD(NOW(),INTERVAL 30 MINUTE))',[attemptHash(req,ticket),user.id,item.itemId,item.version,hit.c.classCode]);
  return res.json({item:visible(item),attemptId:ticket,expiresInSeconds:1800,modelCalls:0});
 }));
 app.post('/api/student-practice/submit',guard('student',async(req,res,user,scope)=>{
  const token=req.body?.attemptId;
  if(typeof token!=='string'||!hashRx.test(token))return deny(res);
  const rows=await queryDb('SELECT * FROM academic_attempts WHERE token_hash=? AND user_id=? AND expires_at>NOW() LIMIT 1',[attemptHash(req,token),user.id]);
  const attempt=rows[0];
  if(!attempt||attempt.submitted_at)return deny(res);
  const r=await readItem(attempt.item_id);
  if(!r||r.version!==attempt.version||!allowed(scope,attempt.class_code,r))return deny(res);
  const item=normalizeItem(r);
  const answer=req.body?.answer;
  if(item.kind==='mcq'?(!Number.isInteger(answer)||answer<0||answer>3):(!safeText(answer,6000)||!answer.trim()))return res.status(400).json({error:'Enter your own answer before submitting.'});
  // Compare/mark against stored reviewed key, never a model. Race-safe replay rejection.
  const result=await queryDb(`UPDATE academic_attempts a JOIN academic_items i ON i.item_id=a.item_id AND i.version=a.version SET a.submitted_at=NOW(),a.submission_json=? WHERE a.token_hash=? AND a.user_id=? AND a.submitted_at IS NULL AND a.expires_at>NOW() AND i.academic_review='verified' AND i.presentation_review='verified' AND i.approval_state='approved' AND i.approved_version=i.version AND i.release_state='released'`,[JSON.stringify({answer}),attemptHash(req,token),user.id]);
  if(result.affectedRows!==1)return deny(res);
  return res.json({submitted:true,modelCalls:0});
 }));
 app.post('/api/student-practice/reveal',guard('student',async(req,res,user,scope)=>{
  const token=req.body?.attemptId;
  if(typeof token!=='string'||!hashRx.test(token)||req.body?.showAnswer!==true||Object.keys(req.body||{}).sort().join(',')!=='attemptId,showAnswer')return deny(res);
  const rows=await queryDb('SELECT * FROM academic_attempts WHERE token_hash=? AND user_id=? AND expires_at>NOW() LIMIT 1',[attemptHash(req,token),user.id]);
  const attempt=rows[0];
  if(!attempt?.submitted_at||!attempt.submission_json)return deny(res);
  const r=await readItem(attempt.item_id);
  if(!r||r.version!==attempt.version||!allowed(scope,attempt.class_code,r))return deny(res);
  const item=normalizeItem(r), answer=json(attempt.submission_json)?.answer;
  if(item.kind==='mcq'?(!Number.isInteger(answer)||answer<0||answer>3):(!safeText(answer,6000)||!answer.trim()))return deny(res);
  // Separate deliberate reveal, bound to the same bearer session, attempt, class and exact version.
  const current=await identity(queryDb,req,'student');
  if(!current||current.id!==user.id)return deny(res,401);
  if(!enabled())return deny(res,503);
  const currentScope=await classes(queryDb,current,'student'), currentItem=await readItem(item.itemId);
  if(!currentItem||currentItem.version!==item.version||!allowed(currentScope,attempt.class_code,currentItem))return deny(res);
  const verified=normalizeItem(currentItem);
  return res.json(verified.kind==='mcq'?{kind:'mcq',correct:answer===verified.answer.correctIndex,correctIndex:verified.answer.correctIndex,explanation:verified.answer.explanation,...(verified.answer.steps?{steps:verified.answer.steps}:{}),modelCalls:0}:{kind:verified.kind,solution:verified.answer.solution,...(verified.answer.steps?{steps:verified.answer.steps}:{}),marked:false,modelCalls:0});
 }));
 const serveAsset=(teacher=false)=>async(req,res,_user,scope)=>{
  const {itemId,assetId}=req.params;
  if(!idRx.test(assetId)||typeof req.query.version!=='string'||!hashRx.test(req.query.version))return deny(res);
  const r=await readItem(itemId,teacher?"academic_review='verified' AND presentation_review='verified'":release);
  if(!r||r.version!==req.query.version||!scope.some(c=>c.grade===Number(r.grade)&&c.subject===r.subject))return deny(res);
  const item=normalizeItem(r);
  const linked=item.presentation.blocks.find(b=>b.type==='image'&&b.assetId===assetId);
  if(!linked)return deny(res);
  const rows=await queryDb('SELECT mime,sha256,content FROM academic_assets WHERE item_id=? AND version=? AND asset_id=? LIMIT 1',[itemId,item.version,assetId]);
  const a=rows[0];
  if(!a||!Buffer.isBuffer(a.content)||a.content.length>5000000||digest(a.content)!==a.sha256||linked.sha256!==a.sha256)return deny(res);
  const b=a.content;
  const magic=(a.mime==='image/png'&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))||(a.mime==='image/jpeg'&&b[0]===255&&b[1]===216&&b[2]===255)||(a.mime==='image/webp'&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP');
  if(!magic)return deny(res);
  // Re-check session, flags, current class and exact current version before media bytes.
  const role=teacher?'teacher':'student';
  const current=await identity(queryDb,req,role);
  if(!current||current.id!==_user.id)return deny(res,401);
  if(!(teacher?reviewEnabled():enabled()))return deny(res,503);
  const currentScope=await classes(queryDb,current,role);
  const latest=await readItem(itemId,teacher?"academic_review='verified' AND presentation_review='verified'":release);
  if(!latest||latest.version!==item.version||!currentScope.some(c=>c.grade===Number(latest.grade)&&c.subject===latest.subject))return deny(res);
  const currentItem=normalizeItem(latest);
  if(!currentItem.presentation.blocks.some(x=>x.type==='image'&&x.assetId===assetId&&x.sha256===a.sha256))return deny(res);
  return res.type(a.mime).send(b);
 };
 app.get('/api/student-practice/assets/:itemId/:assetId',guard('student',serveAsset()));
 app.get('/api/teacher-academic/assets/:itemId/:assetId',guard('teacher',serveAsset(true),true));
 registerBulkTeacherReview(app,{guard,queryDb,withTransaction,reviewEnabled,identity,canonicalScope,normalizeItem,...(bulkTestManifest?{manifest:bulkTestManifest}:{})});
 // Teacher review is separately enabled for staging. Review only exact joined active class.
 app.get('/api/teacher-academic/scope',guard('teacher',async(_req,res,_user,scope)=>res.json({classes:scope}),true));
 app.get('/api/teacher-academic/items',guard('teacher',async(req,res,_user,scope)=>{
  const c=scope.find(x=>x.classCode===req.query.classCode);
  if(!c)return deny(res,403);
  const cursor=typeof req.query.after==='string'&&idRx.test(req.query.after)?req.query.after:'';
  // Only independently reviewed presentation candidates, not held questions.
  const rows=await queryDb("SELECT * FROM academic_items WHERE grade=? AND subject=? AND item_id>? AND academic_review='verified' AND presentation_review='verified' ORDER BY item_id LIMIT 12",[c.grade,c.subject,cursor]);
  return res.json({items:rows.map(r=>{const x=normalizeItem(r);return {itemId:x.itemId,chapter:x.chapter,kind:x.kind,stem:x.stem,...(x.presentation.mathSegments?{mathSegments:x.presentation.mathSegments}:{}),approvalState:r.approval_state,releaseState:r.release_state};}),next:rows.length===12?rows.at(-1).item_id:null});
 },true));
 app.get('/api/teacher-academic/item/:itemId',guard('teacher',async(req,res,_user,scope)=>{
  const r=await readItem(req.params.itemId,'1=1');
  if(!r||!scope.some(c=>c.grade===Number(r.grade)&&c.subject===r.subject))return deny(res);
  return res.json({item:normalizeItem(r),academicReview:r.academic_review,presentationReview:r.presentation_review,approvalState:r.approval_state,releaseState:r.release_state});
 },true));
 app.post('/api/teacher-academic/item/:itemId/decision',guard('teacher',async(req,res,user,scope)=>{
  const r=await readItem(req.params.itemId,'1=1');
  if(!r||!scope.some(c=>c.grade===Number(r.grade)&&c.subject===r.subject))return deny(res);
  const {version,decision}=req.body||{};
  if(version!==r.version||!hashRx.test(version)||!['approve','revoke','release','lock'].includes(decision))return deny(res);
  if(['approve','release'].includes(decision)){
   if(req.body?.attested!==true)return res.status(400).json({error:'Explicit verification of this exact version is required.'});
   if(r.academic_review!=='verified'||r.presentation_review!=='verified')return deny(res);
   normalizeItem(r);
  }
  let result;
  if(decision==='approve')result=await queryDb(`UPDATE academic_items SET approval_state='approved',approved_version=version,approved_by=?,approved_at=NOW(),release_state='locked' WHERE item_id=? AND version=? AND academic_review='verified' AND presentation_review='verified'`,[user.account_id,r.item_id,version]);
  else if(decision==='revoke')result=await queryDb("UPDATE academic_items SET approval_state='revoked',approved_version=NULL,release_state='locked' WHERE item_id=? AND version=?",[r.item_id,version]);
  else if(decision==='lock')result=await queryDb("UPDATE academic_items SET release_state='locked' WHERE item_id=? AND version=?",[r.item_id,version]);
  else result=await queryDb("UPDATE academic_items SET release_state='released' WHERE item_id=? AND version=? AND approval_state='approved' AND approved_version=version AND approved_by=? AND academic_review='verified' AND presentation_review='verified'",[r.item_id,version,user.account_id]);
  if(result.affectedRows!==1)return deny(res);
  return res.json({ok:true,decision,version});
 },true));
}
