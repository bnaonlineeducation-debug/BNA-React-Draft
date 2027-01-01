import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {registerAcademicPrivate,exactHash,itemVersion,digest} from '../server/academicPrivate.js';
import manifest from '../server/g9mathBulkManifest.js';
import {compileBulkManifest} from '../server/academicBulkReview.js';

const bytes=Buffer.from('89504e470d0a1a0a00000000','hex');
function fixture(id,over={}){
 const r={item_id:id,grade:9,subject:'mathematics',chapter:'Synthetic',slo:'TEST',kind:'mcq',stem:'Synthetic question '+id+'?',options_json:['1','2','3','4'],answer_json:{correctIndex:3,explanation:'Synthetic answer four'},source_json:{type:'original-exam',year:'2099',paper:'I',question:'1'},presentation_json:{blocks:[]},academic_review:'verified',presentation_review:'verified',approval_state:'pending',approved_version:null,approved_by:null,approved_at:null,release_state:'locked',...over};
 r.exact_hash=exactHash(r.stem);r.version=itemVersion(r);return r;
}
function setup({review=true,enabled=false}={}){
 let items=[fixture('bulk-a',{presentation_json:{blocks:[{type:'image',assetId:'synthetic-diagram',sha256:digest(bytes),alt:'Synthetic diagram',position:'stem'}]}}),fixture('bulk-b'),fixture('untargeted-hold',{academic_review:'held'}),fixture('untargeted-other',{grade:10,subject:'physics'})], events=[],assets=[{item_id:items[0].item_id,version:items[0].version,asset_id:'synthetic-diagram',mime:'image/png',sha256:digest(bytes),content:bytes}];
 const m={id:'synthetic-bulk',grade:9,subject:'mathematics',expectedAssets:1,items:items.slice(0,2).map(r=>({itemId:r.item_id,version:r.version,reviewFlags:r.item_id==='bulk-b'?'Synthetic sensitive flag':''}))}, hash=compileBulkManifest(m).manifestHash;
 const users=new Map([['teacher-one',{id:4,account_id:'SYN-T1',role:'teacher'}],['teacher-two',{id:5,account_id:'SYN-T2',role:'teacher'}],['teacher-wrong',{id:6,account_id:'SYN-T3',role:'teacher'}],['student-one',{id:9,account_id:'SYN-S1',role:'student'}]]);
 const scopes=new Map([['SYN-T1',[{class_code:'S9M',grade:9,subject:'Mathematics'}]],['SYN-T2',[{class_code:'S9M2',grade:9,subject:'Mathematics'}]],['SYN-T3',[{class_code:'S9P',grade:9,subject:'Physics'}]],['SYN-S1',[{class_code:'S9M',grade:9,subject:'Mathematics'}]]]);
 let failUpdate=false,failAudit=false, revokedDuring=false;
 const query=async(sql,p)=>{
  if(sql.includes('FROM auth_sessions')){const u=[...users].find(([t,u])=>digest(t)===p[0]&&u.role===p[1]&&u.role===p[2]);return u?[u[1]]:[]}
  if(sql.includes('FROM bna_class_students'))return scopes.get(p[0])||[];
  if(sql.includes('FROM bna_classes'))return sql.includes('FOR UPDATE')?(scopes.get(p[1])||[]).filter(c=>c.class_code===p[0]):scopes.get(p[0])||[];
  if(sql.startsWith('SELECT action,teacher_user_id'))return events.filter(e=>e.manifest_hash===p[0]);
  if(sql.startsWith('SELECT * FROM academic_items WHERE item_id IN'))return items.filter(r=>p.includes(r.item_id));
  if(sql.startsWith('SELECT item_id,version,asset_id,mime'))return assets.filter(a=>p.includes(a.item_id));
  if(sql.startsWith('SELECT * FROM academic_items WHERE item_id='))return items.filter(r=>p[0]===r.item_id&&(sql.includes('1=1')||r.academic_review==='verified'&&r.presentation_review==='verified'&&r.approval_state==='approved'&&r.approved_version===r.version&&r.release_state==='released'));
  if(sql.startsWith('UPDATE academic_items SET')){
   const approve=sql.includes("SET approval_state='approved'"), selectedIds=approve?p.slice(1):p.slice(0,-1), matching=items.filter(r=>selectedIds.includes(r.item_id));let n=0;
   for(const r of matching){if(failUpdate&&n===1)break;if(approve){r.approval_state='approved';r.approved_version=r.version;r.approved_by=p[0];r.approved_at='now';}else r.release_state='released';n++}
   if(revokedDuring)scopes.delete('SYN-T1');
   return{affectedRows:n};
  }
  if(sql.startsWith('INSERT INTO academic_bulk_review_events')){if(failAudit)throw Error('synthetic failed audit');events.push({manifest_hash:p[0],action:p[2],teacher_user_id:p[3],teacher_account_id:p[4],class_code:p[5],item_count:p[6],attestation:p[7]});return{affectedRows:1};}
  if(sql.startsWith('INSERT INTO academic_attempts'))return{affectedRows:1};
  throw Error('unexpected query: '+sql)
 };
 let queue=Promise.resolve();
 const withTransaction=fn=>{
  const task=queue.then(async()=>{const before=structuredClone(items), audit=structuredClone(events);try{return await fn(query)}catch(e){items=before;events=audit;throw e}});
  queue=task.catch(()=>{});return task;
 };
 const app=express();app.use(express.json());registerAcademicPrivate(app,{queryDb:query,hasDb:()=>true,enabled:()=>enabled,reviewEnabled:()=>review,withTransaction,bulkTestManifest:m});
 return {app,hash,ids:m.items.map(x=>x.itemId),items:()=>items,events:()=>events,users,scopes,assets,setFailUpdate:()=>failUpdate=true,setFailAudit:()=>failAudit=true,setRevokedDuring:()=>revokedDuring=true};
}
async function use(h,fn){const server=h.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const origin='http://127.0.0.1:'+server.address().port;async function call(path,body,token='teacher-one'){let r=await fetch(origin+'/api/'+path,{method:body?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,data:await r.json(),cache:r.headers.get('cache-control')}}
try{await fn(call,h)}finally{await new Promise(r=>server.close(r))}}
const path='teacher-academic/bulk/manifest?classCode=S9M',decisionPath='teacher-academic/bulk/decision';
const body=(h,decision='approve',over={})=>({classCode:'S9M',decision,attested:true,confirmation:decision.toUpperCase()+' 2 EXACT VERSIONS',manifestHash:h.hash,...over});
test('exact fixed production manifest has 433 unique ids, 17 flags and 82 expected media',()=>{const m=compileBulkManifest(manifest);assert.equal(m.items.length,433);assert.equal(m.items.filter(x=>x.reviewFlags).length,17);assert.equal(m.expectedAssets,82);assert.throws(()=>compileBulkManifest({...manifest,items:[manifest.items[0],manifest.items[0]]}));assert.notEqual(compileBulkManifest({...manifest,items:manifest.items.map((r,i)=>i? r:{...r,reviewFlags:r.reviewFlags+'x'})}).manifestHash,m.manifestHash)});
test('anonymous/student/forged/wrong class/disabled review denied; no leakage and no state change',async()=>{await use(setup(),async(c,h)=>{for(const t of ['', 'student-one','fake']){assert.equal((await c(path,undefined,t)).status,401);assert.equal((await c(decisionPath,body(h),t)).status,401)}assert.equal((await c(path,undefined,'teacher-wrong')).status,403);assert.equal((await c(decisionPath,body(h),'teacher-two')).status,403);assert.equal(h.events().length,0);assert.equal(h.items()[0].approval_state,'pending')});await use(setup({review:false}),async(c,h)=>assert.equal((await c(path)).status,503))});
test('actual guarded HTTP path returns exact review and flags, accepts explicit approve locked then separate release, same teacher, durable',async()=>use(setup({enabled:true}),async(c,h)=>{
 const v=await c(path);assert.equal(v.status,200);assert.equal(v.cache,'private, no-store');assert.equal(v.data.count,2);assert.equal(v.data.flagged,1);assert.equal(v.data.items[1].reviewFlags,'Synthetic sensitive flag');assert.equal(v.data.items[0].item.answer.correctIndex,3);assert.equal(v.data.canApprove,true);
 assert.equal((await c('student-practice/start',{classCode:'S9M',itemId:'bulk-a'},'student-one')).status,404);
 for(const b of [body(h,'release'),body(h,'approve',{attested:false}),body(h,'approve',{confirmation:'YES'}),body(h,'approve',{manifestHash:'0'.repeat(64)}),body(h,'approve',{itemIds:['untargeted-hold']})])assert.notEqual((await c(decisionPath,b)).status,200);
 assert.equal((await c(decisionPath,body(h))).status,200);assert.equal(h.events().length,1);assert.equal(h.items()[0].release_state,'locked');assert.equal((await c('student-practice/start',{classCode:'S9M',itemId:'bulk-a'},'student-one')).status,404);assert.equal((await c(decisionPath,body(h))).status,409);
 assert.equal((await c(decisionPath,body(h,'release',{classCode:'S9M2'}),'teacher-two')).status,409);
 assert.equal((await c(path)).data.canRelease,true);assert.equal((await c(decisionPath,body(h,'release'))).status,200);assert.equal(h.events().length,2);assert.equal(h.items()[0].release_state,'released');assert.equal(h.items()[1].release_state,'released');assert.equal(h.items()[2].approval_state,'pending');assert.equal(h.items()[3].approval_state,'pending');assert.equal((await c(decisionPath,body(h,'release'))).status,409);
 const s=await c('student-practice/start',{classCode:'S9M',itemId:'bulk-a'},'student-one');assert.equal(s.status,200);assert.equal(s.data.item.answer,undefined);assert.equal((await c(path)).data.released,true);
}));
test('source version changed, held item, stale media, missing item each block entire batch',async()=>{for(const mutate of [h=>h.items()[0].version='f'.repeat(64),h=>h.items()[0].academic_review='held',h=>h.assets[0].content=Buffer.from('bad'),h=>h.items().shift()])await use(setup(),async(c,h)=>{mutate(h);assert.equal((await c(decisionPath,body(h))).status,409);assert.equal(h.events().length,0);assert.ok(h.items().every(x=>x.approval_state==='pending'))})});
test('transaction rollback on partial write, audit failure, active class removal, and release version drift',async()=>{for(const mutate of [h=>h.setFailUpdate(),h=>h.setFailAudit(),h=>h.setRevokedDuring()])await use(setup(),async(c,h)=>{mutate(h);assert.notEqual((await c(decisionPath,body(h))).status,200);assert.equal(h.events().length,0);assert.ok(h.items().every(x=>x.approval_state==='pending'))});await use(setup(),async(c,h)=>{assert.equal((await c(decisionPath,body(h))).status,200);h.items()[0].answer_json.explanation='tampered';assert.equal((await c(decisionPath,body(h,'release'))).status,409);assert.equal(h.events().length,1);assert.ok(h.items().every(x=>x.release_state==='locked'))})});
test('global student flag remains independent and bulk decision does not turn it on',async()=>use(setup({enabled:false}),async(c,h)=>{assert.equal((await c(decisionPath,body(h))).status,200);assert.equal((await c(decisionPath,body(h,'release'))).status,200);assert.equal((await c('student-practice/start',{classCode:'S9M',itemId:'bulk-a'},'student-one')).status,503)}));
