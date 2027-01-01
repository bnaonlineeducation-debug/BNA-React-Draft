// All private state transitions execute on one DB connection in a transaction.
// Fixed exact scope; never trust client-supplied IDs, versions, grade, subject, or actor.
import crypto from 'node:crypto';
import productionManifest from './g9mathBulkManifest.js';
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const hashRx=/^[a-f0-9]{64}$/;
const idRx=/^[A-Za-z0-9_-]{1,128}$/;
const error = (status,message) => Object.assign(new Error(message),{status});
const conflict=()=>error(409,'The exact review batch or its state changed. No bulk changes were saved.');
const same = (a,b) => String(a)===String(b);
export function compileBulkManifest(m) {
 if(!m||m.grade!==9||m.subject!=='mathematics'||!idRx.test(m.id)||!Array.isArray(m.items)||!m.items.length||!Number.isInteger(m.expectedAssets)||m.expectedAssets<0)throw Error('invalid fixed manifest');
 const items=m.items.map(x=>{
  if(!idRx.test(x.itemId)||!hashRx.test(x.version)||typeof x.reviewFlags!=='string'||x.reviewFlags.length>1000)throw Error('invalid manifest row');
  return {itemId:x.itemId,version:x.version,reviewFlags:x.reviewFlags};
 }).sort((a,b)=>a.itemId<b.itemId?-1:a.itemId>b.itemId?1:0);
 if(new Set(items.map(x=>x.itemId)).size!==items.length)throw Error('duplicate manifest ids');
 const exact={id:m.id,grade:m.grade,subject:m.subject,expectedAssets:m.expectedAssets,items};
 return Object.freeze({...exact,items:Object.freeze(items.map(Object.freeze)),manifestHash:sha(JSON.stringify(exact))});
}
const real=compileBulkManifest(productionManifest);
if(real.items.length!==433||real.expectedAssets!==82)throw Error('incorrect production bulk manifest');
const approvePhrase='APPROVE '+real.items.length+' EXACT VERSIONS';
const releasePhrase='RELEASE '+real.items.length+' EXACT VERSIONS';
const approveAttestation='Personally verified every exact question, answer, source, presentation and all review-sensitive flags in this manifest; approve locked versions only.';
const releaseAttestation='Personally confirm release of these same exact approved versions for authorized Grade 9 Mathematics students; student feature flag remains separately controlled.';

function validAsset(a,linked) {
 if(!a||!Buffer.isBuffer(a.content)||a.content.length>5000000||a.sha256!==linked.sha256||sha(a.content)!==linked.sha256)return false;
 const b=a.content;
 return (a.mime==='image/png'&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))||(a.mime==='image/jpeg'&&b[0]===255&&b[1]===216&&b[2]===255)||(a.mime==='image/webp'&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP');
}

export function registerBulkTeacherReview(app,{guard,queryDb,withTransaction,reviewEnabled,identity,canonicalScope,normalizeItem,manifest=real}) {
 if(typeof withTransaction!=='function')return; // legacy error/mocked callers never enable mutating route
 const m=manifest===real?real:compileBulkManifest(manifest);
 const ids=m.items.map(x=>x.itemId), marks=ids.map(()=>'?').join(',');
 const phrases={approve:m===real?approvePhrase:'APPROVE '+ids.length+' EXACT VERSIONS',release:m===real?releasePhrase:'RELEASE '+ids.length+' EXACT VERSIONS'};
 const attestations={approve:approveAttestation,release:releaseAttestation};
 const scopeCheck=(scope,code)=>scope.some(c=>c.classCode===code&&c.grade===9&&c.subject==='mathematics');
 async function lockIdentity(tx,req,user,code) {
  // Locks both current active user and auth session (via indexed token), and exact assigned active class.
  const current=await identity(tx,req,'teacher',true);
  if(!current||!same(current.id,user.id)||!same(current.account_id,user.account_id))throw error(401,'Your teacher session is no longer active.');
  if(!reviewEnabled())throw error(503,'Private academic review is disabled.');
  const rows=await tx("SELECT class_code,grade,subject FROM bna_classes WHERE class_code=? AND UPPER(teacher_account_id)=UPPER(?) AND status='active' FOR UPDATE",[code,current.account_id]);
  if(rows.length!==1||rows[0].class_code!==code||canonicalScope(rows[0]).grade!==9||canonicalScope(rows[0]).subject!=='mathematics')throw error(403,'This exact Grade 9 Mathematics class is no longer assigned to you.');
  return current;
 }
 async function load(q,lock=false,assets=false) {
  const rows=await q(`SELECT * FROM academic_items WHERE item_id IN (${marks}) ORDER BY item_id${lock?' FOR UPDATE':''}`,ids);
  if(rows.length!==ids.length)throw conflict();
  const map=new Map(rows.map(r=>[r.item_id,r]));
  const items=m.items.map(entry=>{
   const r=map.get(entry.itemId);
   if(!r||r.version!==entry.version||Number(r.grade)!==9||r.subject!=='mathematics'||r.academic_review!=='verified'||r.presentation_review!=='verified')throw conflict();
   let item;try{item=normalizeItem(r)}catch{throw conflict()}
   return {entry,r,item};
  });
  if(assets){
   const expected=new Map();
   for(const {item} of items)for(const block of item.presentation.blocks)if(block.type==='image'){
    const key=[item.itemId,item.version,block.assetId].join('|');
    if(expected.has(key)&&expected.get(key).sha256!==block.sha256)throw conflict();
    expected.set(key,block);
   }
   if(expected.size!==m.expectedAssets)throw conflict();
   // Fetch all version-linked media under row locks so a missing or changed byte cannot race release.
   const arows=await q(`SELECT item_id,version,asset_id,mime,sha256,content FROM academic_assets WHERE item_id IN (${marks}) ORDER BY item_id,version,asset_id${lock?' FOR UPDATE':''}`,ids);
   const matching=arows.filter(a=>map.get(a.item_id)?.version===a.version);
   if(matching.length!==expected.size)throw conflict();
   for(const a of matching){const key=[a.item_id,a.version,a.asset_id].join('|'), linked=expected.get(key);if(!linked||!validAsset(a,linked))throw conflict()}
  }
  return items;
 }
 async function events(q,lock=false) {
  return q(`SELECT action,teacher_user_id,teacher_account_id,class_code,item_count,created_at FROM academic_bulk_review_events WHERE manifest_hash=? ORDER BY action${lock?' FOR UPDATE':''}`,[m.manifestHash]);
 }
 const approved=(r,user)=>r.approval_state==='approved'&&r.approved_version===r.version&&same(r.approved_by,user.account_id)&&r.release_state==='locked';
 const pending=r=>r.approval_state==='pending'&&r.approved_version==null&&r.approved_by==null&&r.approved_at==null&&r.release_state==='locked';
 const belongs=(a,user,code)=>a&&same(a.teacher_user_id,user.id)&&same(a.teacher_account_id,user.account_id)&&a.class_code===code&&Number(a.item_count)===ids.length;
 const wrap=(fn)=>async(req,res,user,scope)=>{
  try{return await fn(req,res,user,scope)}catch(e){return res.status([400,401,403,409,503].includes(e.status)?e.status:503).json({error:e.status?e.message:'Bulk teacher workflow could not confirm the result. Refresh the exact manifest before retrying.'})}
 };
 app.get('/api/teacher-academic/bulk/manifest',guard('teacher',wrap(async(req,res,user,scope)=>{
  const code=req.query.classCode;
  if(typeof code!=='string'||!scopeCheck(scope,code))throw error(403,'Select your assigned active Grade 9 Mathematics class.');
  // Recheck current identity and class while loading exact content on a transactional snapshot.
  const result=await withTransaction(async tx=>{
   const current=await lockIdentity(tx,req,user,code), es=await events(tx,true), rows=await load(tx,true,true);
   const ap=es.find(x=>x.action==='approve'), rel=es.find(x=>x.action==='release');
   const canApprove=!es.length&&rows.every(x=>pending(x.r));
   const canRelease=belongs(ap,current,code)&&!rel&&rows.every(x=>approved(x.r,current));
   return {id:m.id,manifestHash:m.manifestHash,grade:9,subject:'mathematics',count:ids.length,expectedAssets:m.expectedAssets,flagged:rows.filter(x=>x.entry.reviewFlags).length,
    canApprove,canRelease,released:Boolean(rel)&&rows.every(x=>x.r.release_state==='released'&&x.r.approved_version===x.r.version),
    approvalPhrase:phrases.approve,releasePhrase:phrases.release,approvalAttestation:attestations.approve,releaseAttestation:attestations.release,
    items:rows.map(({entry,r,item})=>({item,reviewFlags:entry.reviewFlags,approvalState:r.approval_state,releaseState:r.release_state}))};
  });
  return res.json(result);
 }),true));
 app.post('/api/teacher-academic/bulk/decision',guard('teacher',wrap(async(req,res,user,scope)=>{
  const b=req.body;
  if(!b||typeof b!=='object'||Object.keys(b).sort().join(',')!=='attested,classCode,confirmation,decision,manifestHash'||!['approve','release'].includes(b.decision)||b.attested!==true||b.confirmation!==phrases[b.decision]||b.manifestHash!==m.manifestHash)throw error(400,'Exact manifest hash, typed confirmation, and personal attestation are required.');
  if(typeof b.classCode!=='string'||!scopeCheck(scope,b.classCode))throw error(403,'Select your assigned active Grade 9 Mathematics class.');
  const result=await withTransaction(async tx=>{
   const current=await lockIdentity(tx,req,user,b.classCode), es=await events(tx,true), rows=await load(tx,true,true);
   const ap=es.find(x=>x.action==='approve'), rel=es.find(x=>x.action==='release');
   if(b.decision==='approve'){
    if(es.length||!rows.every(x=>pending(x.r)))throw conflict();
   }else if(!belongs(ap,current,b.classCode)||rel||!rows.every(x=>approved(x.r,current)))throw conflict();
   // The fixed IDs are locked and fully version-hashed, and each exact item is verified.
   const state=b.decision==='approve'?"approval_state='pending' AND approved_version IS NULL AND approved_by IS NULL AND approved_at IS NULL AND release_state='locked'":"approval_state='approved' AND approved_version=version AND BINARY approved_by=BINARY ? AND release_state='locked'";
   const set=b.decision==='approve'?"approval_state='approved',approved_version=version,approved_by=?,approved_at=NOW(),release_state='locked'":"release_state='released'";
   const p=b.decision==='approve'?[current.account_id,...ids]:[...ids,current.account_id];
   const result=await tx(`UPDATE academic_items SET ${set} WHERE item_id IN (${marks}) AND grade=9 AND subject='mathematics' AND academic_review='verified' AND presentation_review='verified' AND ${state}`,p);
   if(result.affectedRows!==ids.length)throw conflict();
   const event=await tx('INSERT INTO academic_bulk_review_events (manifest_hash,manifest_id,action,teacher_user_id,teacher_account_id,class_code,item_count,attestation,confirmation,created_at) VALUES (?,?,?,?,?,?,?,?,?,NOW())',[m.manifestHash,m.id,b.decision,current.id,current.account_id,b.classCode,ids.length,attestations[b.decision],b.confirmation]);
   if(event.affectedRows!==1)throw conflict();
   // Last session/class check within the same transaction, including flag. Any failure rolls back rows + audit.
   await lockIdentity(tx,req,current,b.classCode);
   return {ok:true,decision:b.decision,manifestHash:m.manifestHash,count:ids.length,studentFlagChanged:false};
  });
  return res.json(result);
 }),true));
}
