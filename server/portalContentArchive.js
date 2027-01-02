// Teacher-scoped, recoverable content archival. No deletion of educational data.
export class PortalArchiveError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
export const CONTENT_KINDS=Object.freeze({
  test:{table:'portal_assessments',kindCondition:" AND p.source_type = 'test'",creator:false},
  quiz:{table:'portal_quizzes',kindCondition:'',creator:true},
  assignment:{table:'portal_assignments',kindCondition:'',creator:true},
  resource:{table:'portal_materials',kindCondition:'',creator:true}
});
const bad=(status,message)=>{throw new PortalArchiveError(status,message)};
const normalized=x=>String(x||'').trim().toUpperCase();
export async function portalArchiveSchemaReady(query){
 const rows=await query("SELECT COUNT(*) AS found FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='portal_content_archives'");
 return Number(rows[0]?.found)===1;
}
export function archiveExclusion(kind,alias='p'){
 if(!Object.hasOwn(CONTENT_KINDS,kind)||!['p','a','q'].includes(alias))throw Error('Invalid archive selector');
 return `NOT EXISTS (SELECT 1 FROM portal_content_archives pa WHERE pa.content_kind='${kind}' AND pa.content_id=${alias}.id AND pa.restored_at IS NULL)`;
}
export async function activeArchive(query,kind,id){
 if(!Object.hasOwn(CONTENT_KINDS,kind))return null;
 const rows=await query("SELECT class_code, archived_at FROM portal_content_archives WHERE content_kind=? AND content_id=? AND restored_at IS NULL LIMIT 1",[kind,id]);
 return rows[0]||null;
}
async function readOwned(query,kind,id,teacherId,lock=false){
 const spec=CONTENT_KINDS[kind];
 const rows=await query(`SELECT p.id,p.class_code,p.title${kind==='quiz'?',p.status,p.time_limit_minutes,p.updated_at,TIMESTAMPDIFF(SECOND,p.updated_at,NOW()) AS closed_seconds':''}${spec.creator?',p.teacher_account_id':''} FROM ${spec.table} p INNER JOIN bna_classes c ON c.class_code=p.class_code WHERE p.id=? AND UPPER(c.teacher_account_id)=? AND c.status='active'${spec.creator?' AND UPPER(p.teacher_account_id)=?':''}${spec.kindCondition} LIMIT 1${lock?' FOR UPDATE':''}`,spec.creator?[id,teacherId,teacherId]:[id,teacherId]);
 return rows[0]||null;
}
export function createPortalArchiveService({queryDb,withTransaction,enabled=()=>false,ready=()=>portalArchiveSchemaReady(queryDb)}){
 async function run({teacherId,kind,id,action,confirmed}){
  teacherId=normalized(teacherId);
  if(!teacherId)bad(401,'Teacher sign-in required.');
  if(!Object.hasOwn(CONTENT_KINDS,kind)||!Number.isSafeInteger(id)||id<=0||!['archive','restore'].includes(action)||confirmed!==true)bad(400,'Confirm the exact content action.');
  if(!enabled()||!await ready())bad(503,'Content archive is not enabled.');
  return withTransaction(async q=>{
    const item=await readOwned(q,kind,id,teacherId,true);
    if(!item)bad(404,'Content not found in your active assigned classes.');
    const states=await q("SELECT class_code,archived_at,restored_at FROM portal_content_archives WHERE content_kind=? AND content_id=? FOR UPDATE",[kind,id]);
    const state=states[0];
    if(state&&state.class_code!==item.class_code)bad(409,'Archive class mismatch; ask an administrator.');
    const archived=Boolean(state&&!state.restored_at);
    if(action==='archive'&&archived)bad(409,'Content is already archived.');
    if(action==='restore'&&!archived)bad(409,'Content is not archived.');
    // The existing portal has no authoritative active-attempt row. Never close
    // or archive a published quiz here. For closed quizzes, wait a full timer
    // interval after the last status update rather than interrupt an attempt.
    if(action==='archive'&&kind==='quiz'){
      if(item.status==='published')bad(409,'Finish current attempts, then close the quiz before archiving.');
      if(item.status==='closed'&&(!Number.isFinite(Number(item.closed_seconds))||Number(item.closed_seconds)<Math.max(1,Number(item.time_limit_minutes)||15)*60))bad(409,'Wait at least the quiz time limit after closing before archiving.');
      if(!['draft','closed'].includes(item.status))bad(409,'Quiz is not in an archivable state.');
    }
    if(action==='archive')await q("INSERT INTO portal_content_archives (content_kind,content_id,class_code,archived_by,archived_at,restored_by,restored_at) VALUES (?,?,?,?,NOW(),NULL,NULL) ON DUPLICATE KEY UPDATE archived_by=VALUES(archived_by), archived_at=NOW(),restored_by=NULL,restored_at=NULL",[kind,id,item.class_code,teacherId]);
    else await q("UPDATE portal_content_archives SET restored_by=?,restored_at=NOW() WHERE content_kind=? AND content_id=? AND restored_at IS NULL",[teacherId,kind,id]);
    await q("INSERT INTO portal_audit_logs (actor_role,actor_code,action,target_type,target_ref,details_json) VALUES ('teacher',?,?,?,?,?)",[teacherId,'content_'+action,kind,String(id),JSON.stringify({classCode:item.class_code,recoverable:true})]);
    return {ok:true,kind,id,classCode:item.class_code,archived:action==='archive'};
  });
 }
 async function list(teacherId,classCode){
  teacherId=normalized(teacherId);classCode=normalized(classCode);
  if(!teacherId)bad(401,'Teacher sign-in required.');
  if(!classCode)bad(400,'Select an assigned class.');
  if(!enabled()||!await ready())return {enabled:false,items:[]};
  const owned=await queryDb("SELECT class_code FROM bna_classes WHERE UPPER(class_code)=? AND UPPER(teacher_account_id)=? AND status='active' LIMIT 1",[classCode,teacherId]);
  if(!owned.length)bad(404,'Class not found.');
  const groups=await Promise.all(Object.entries(CONTENT_KINDS).map(async([kind,spec])=>{
   const rows=await queryDb(`SELECT p.id,p.title${kind==='quiz'?',p.status,p.time_limit_minutes,p.updated_at,TIMESTAMPDIFF(SECOND,p.updated_at,NOW()) AS closed_seconds':" , NULL AS status"},pa.archived_at,pa.restored_at FROM ${spec.table} p LEFT JOIN portal_content_archives pa ON pa.content_kind=? AND pa.content_id=p.id AND pa.class_code=p.class_code WHERE p.class_code=?${spec.creator?' AND UPPER(p.teacher_account_id)=?':''}${spec.kindCondition} ORDER BY p.id DESC`,spec.creator?[kind,owned[0].class_code,teacherId]:[kind,owned[0].class_code]);
   return rows.map(r=>({kind,id:Number(r.id),title:r.title,archived:Boolean(r.archived_at&&!r.restored_at),status:r.status,canArchive:kind!=='quiz'||r.status==='draft'||r.status==='closed'&&Number(r.closed_seconds)>=Math.max(1,Number(r.time_limit_minutes)||15)*60}));
  }));
  return {enabled:true,items:groups.flat()};
 }
 return {run,list};
}
export function registerPortalArchiveRoutes(app,{requireTeacher,service}){
 const respond=(fn)=>async(req,res)=>{try{res.set('Cache-Control','private, no-store');return res.json(await fn(req));}catch(e){return res.status(e instanceof PortalArchiveError?e.status:500).json({error:e instanceof PortalArchiveError?e.message:'Content archive unavailable.'});}};
 app.get('/api/teacher/content-archive',requireTeacher,respond(req=>service.list(req.teacherUser.accountId,req.query.classCode)));
 app.post('/api/teacher/content-archive/:kind/:id',requireTeacher,respond(req=>service.run({teacherId:req.teacherUser.accountId,kind:req.params.kind,id:Number(req.params.id),action:req.body?.action,confirmed:req.body?.confirmed})));
}
