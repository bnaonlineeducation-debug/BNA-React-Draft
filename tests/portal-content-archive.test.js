import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createPortalArchiveService,registerPortalArchiveRoutes,archiveExclusion,portalArchiveSchemaReady} from '../server/portalContentArchive.js';
const rows=()=>({
 portal_assessments:[{id:1,class_code:'C1',title:'Test 1',source_type:'test'},{id:2,class_code:'C1',title:'Quiz score',source_type:'quiz'}],
 portal_quizzes:[{id:1,class_code:'C1',teacher_account_id:'T1',title:'Closed quiz',status:'closed',closed_seconds:1200,time_limit_minutes:10},{id:2,class_code:'C1',teacher_account_id:'T1',title:'Published quiz',status:'published',closed_seconds:9999,time_limit_minutes:10},{id:3,class_code:'C1',teacher_account_id:'T1',title:'Recently closed',status:'closed',closed_seconds:30,time_limit_minutes:10},{id:4,class_code:'C1',teacher_account_id:'T2',title:'Other creator',status:'closed',closed_seconds:9999,time_limit_minutes:10}],
 portal_assignments:[{id:1,class_code:'C1',teacher_account_id:'T1',title:'Assignment 1'},{id:2,class_code:'C2',teacher_account_id:'T2',title:'Other class'}],
 portal_materials:[{id:1,class_code:'C1',teacher_account_id:'T1',title:'Resource 1'},{id:2,class_code:'C3',teacher_account_id:'T1',title:'Inactive class'}],
 classes:[{class_code:'C1',teacher_account_id:'T1',status:'active'},{class_code:'C2',teacher_account_id:'T2',status:'active'},{class_code:'C3',teacher_account_id:'T1',status:'archived'}],
 submissions:[{assignment_id:1,student:'S1',score:9}],attempts:[{quiz_id:1,student:'S1',score:8,recording_key:'synthetic'}],questions:[{quiz_id:1,prompt:'Synthetic'}],scores:[{assessment_id:1,student:'S1',score:10}],archives:{},audit:[]
});
function setup({flag=true,schema=true,failAudit=false}={}){
 let data=rows(),ops=[];
 async function query(sql,p=[]){
  ops.push({sql,p});
  if(sql.includes('information_schema.tables'))return [{found:schema?1:0}];
  if(sql.startsWith('SELECT p.id,p.class_code')){
   const table=sql.match(/FROM (portal_\w+) p/)[1];return data[table].filter(r=>r.id===p[0]&&data.classes.some(c=>c.class_code===r.class_code&&c.teacher_account_id===p[1]&&c.status==='active')&&(!sql.includes('UPPER(p.teacher_account_id)')||r.teacher_account_id===p[2])&&(!sql.includes("source_type = 'test'")||r.source_type==='test'));
  }
  if(sql.startsWith('SELECT class_code,archived_at,restored_at'))return data.archives[p[0]+':'+p[1]]?[data.archives[p[0]+':'+p[1]]]:[];
  if(sql.startsWith('INSERT INTO portal_content_archives')){data.archives[p[0]+':'+p[1]]={class_code:p[2],archived_by:p[3],archived_at:'synthetic-time',restored_at:null};return {affectedRows:1}}
  if(sql.startsWith('UPDATE portal_content_archives')){data.archives[p[1]+':'+p[2]].restored_at='restored';return {affectedRows:1}}
  if(sql.startsWith('INSERT INTO portal_audit_logs')){if(failAudit)throw Error('synthetic failing audit');data.audit.push(p);return {affectedRows:1}}
  if(sql.startsWith('SELECT class_code FROM bna_classes'))return data.classes.filter(c=>c.class_code===p[0]&&c.teacher_account_id===p[1]&&c.status==='active');
  if(sql.startsWith('SELECT p.id,p.title')){
   const table=sql.match(/FROM (portal_\w+) p/)[1];return data[table].filter(r=>r.class_code===p[1]&&(!sql.includes('UPPER(p.teacher_account_id)')||r.teacher_account_id===p[2])&&(!sql.includes("source_type = 'test'")||r.source_type==='test')).map(r=>({...r,...data.archives[p[0]+':'+r.id]}));
  }
  throw Error('Unexpected SQL '+sql);
 }
 async function tx(fn){const original=structuredClone(data);try{return await fn(query)}catch(e){data=original;throw e}}
 const service=createPortalArchiveService({queryDb:query,withTransaction:tx,enabled:()=>flag});
 return {service,get data(){return data},ops,query};
}
const request=(kind='assignment',id=1,action='archive',teacherId='T1',confirmed=true)=>({kind,id,action,teacherId,confirmed});
test('all four kinds archive and restore, dependent records never changed',async()=>{
 const h=setup(),before=structuredClone(h.data);
 for(const kind of ['test','quiz','assignment','resource']){
  assert.equal((await h.service.run(request(kind))).archived,true);
  assert.equal(h.data.archives[kind+':1'].restored_at,null);
  assert.equal((await h.service.run(request(kind,1,'restore'))).archived,false);
 }
 for(const key of ['portal_assessments','portal_quizzes','portal_assignments','portal_materials','submissions','attempts','questions','scores'])assert.deepEqual(h.data[key],before[key]);
 assert.equal(h.data.audit.length,8);assert.ok(!h.ops.some(o=>/DELETE FROM|UPDATE portal_(assessments|quizzes|assignments|materials|assessment_scores|quiz_attempts|quiz_questions|assignment_submissions)/i.test(o.sql)));
});
test('rejects anonymous, disabled, invalid, unconfirmed, other class/creator and inactive class',async()=>{
 const h=setup();
 for(const [r,status] of [[request('assignment',1,'archive',''),401],[request('assignment',0),400],[request('__proto__'),400],[request('assignment',1,'archive','T1',false),400],[request('assignment',2),404],[request('quiz',4),404],[request('resource',2),404],[request('test',2),404],[request('test',1,'archive','T2'),404]])await assert.rejects(h.service.run(r),e=>e.status===status);
 for(const cfg of [{flag:false},{schema:false}]){const x=setup(cfg);await assert.rejects(x.service.run(request()),e=>e.status===503);assert.deepEqual(await x.service.list('T1','C1'),{enabled:false,items:[]})}
 assert.deepEqual(h.data.archives,{});
});
test('published and newly closed quizzes cannot be archived; duplicate actions fail safely',async()=>{
 const h=setup();await assert.rejects(h.service.run(request('quiz',2)),e=>e.status===409);await assert.rejects(h.service.run(request('quiz',3)),e=>e.status===409);
 await h.service.run(request('quiz'));await assert.rejects(h.service.run(request('quiz')),e=>e.status===409);await h.service.run(request('quiz',1,'restore'));await assert.rejects(h.service.run(request('quiz',1,'restore')),e=>e.status===409);
 assert.equal(h.data.audit.length,2);assert.equal(h.data.portal_quizzes[0].status,'closed');
});
test('list exposes only assigned own content, archive state and no student details',async()=>{
 const h=setup();await h.service.run(request('resource'));const r=await h.service.list('T1','C1');
 assert.equal(r.items.length,6);assert.equal(r.items.find(x=>x.kind==='resource').archived,true);assert.equal(r.items.find(x=>x.kind==='quiz'&&x.id===2).canArchive,false);assert.equal(r.items.find(x=>x.kind==='quiz'&&x.id===3).canArchive,false);
 assert.ok(!JSON.stringify(r).includes('student'));await assert.rejects(h.service.list('T1','C2'),e=>e.status===404);
});
test('audit failure rolls back archive and no prior records are lost',async()=>{
 const h=setup({failAudit:true}),before=structuredClone(h.data);
 await assert.rejects(h.service.run(request()),/failing audit/);assert.deepEqual(h.data,before);
});
test('registered endpoints use existing teacher auth guard; invalid requests and disabled gate produce no mutation',async()=>{
 const h=setup(),routes=new Map(),auth=(req,res,next)=>req.role==='teacher'?next():res.status(req.role?403:401).json({error:'not permitted'});const app={get:(p,...f)=>routes.set('GET '+p,f),post:(p,...f)=>routes.set('POST '+p,f)};
 registerPortalArchiveRoutes(app,{requireTeacher:auth,service:h.service});const f=routes.get('POST /api/teacher/content-archive/:kind/:id');assert.equal(f[0],auth);
 async function call(role,body){const req={role,teacherUser:{accountId:'T1'},params:{kind:'assignment',id:'1'},body};let status=200,data;const res={set(){},status(n){status=n;return this},json(d){data=d;return this}};await f[0](req,res,()=>f[1](req,res));return {status,data}}
 assert.equal((await call(undefined,{action:'archive',confirmed:true})).status,401);assert.equal((await call('student',{action:'archive',confirmed:true})).status,403);assert.equal((await call('teacher',{action:'archive',confirmed:false})).status,400);assert.equal((await call('teacher',{action:'archive',confirmed:true})).data.archived,true);
});
test('migration and live route integration retain history and reject legacy hard deletes',()=>{
 const sql=fs.readFileSync(new URL('../db/migrations/2027_01_02_portal_content_archive_up.sql',import.meta.url),'utf8'),server=fs.readFileSync(new URL('../server/index.js',import.meta.url),'utf8');
 assert.match(sql,/CREATE TABLE IF NOT EXISTS portal_content_archives/);assert.doesNotMatch(sql,/\b(DROP|TRUNCATE|DELETE FROM|ALTER TABLE)\b/i);
 assert.doesNotMatch(server,/DELETE FROM portal_quizzes WHERE/);assert.match(server,/archiveExclusion\('assignment','a'\).*OR s.id IS NOT NULL/);assert.match(server,/archiveExclusion\('quiz','q'\).*OR EXISTS \(SELECT 1 FROM portal_quiz_attempts/);
 assert.match(server,/activeArchive\(q,'assignment',assignmentId\)/);assert.match(server,/Restore this archived quiz before changing/);assert.match(archiveExclusion('resource','p'),/NOT EXISTS/);assert.throws(()=>archiveExclusion('bad','p'));
});
