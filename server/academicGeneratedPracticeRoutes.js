import {generatePracticeDraft} from './academicGeneratedPractice.js';
import {createGeneratedPracticeRepository} from './academicGeneratedPracticeRepository.js';
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...keys].sort().join(',');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const error=(res,c,s)=>res.status(c).json({error:s});
// Teacher-only API, default OFF. No student routes, assignment, release, or grades.
// `provider`, `authorizeGeneration`, `screenOutput` and budget policy must be server-owned,
// separately reviewed and configured, never client-controlled. No actual model adapter here.
export function registerGeneratedPracticeRoutes(app,{repository,enabled=()=>false,provider=null,authorizeGeneration=null,screenOutput=null,budgetPolicy=null}){
 if(!repository)throw Error('Missing protected generated-practice repository');
 const guard=(handler)=>async(req,res)=>{
  res.set('Cache-Control','private, no-store');res.set('X-Content-Type-Options','nosniff');
  try{
   const actor=await repository.authenticate(req);if(actor?.role!=='teacher')return error(res,401,'Sign in as an assigned teacher.');
   if(enabled()!==true)return error(res,503,'Generated practice is not enabled.');
   return await handler(req,res,actor);
  }catch(e){if(e?.code==='STALE_GENERATED_PRACTICE'||e?.code==='ER_DUP_ENTRY')return error(res,409,'Practice changed or duplicates an existing resource. Refresh without retrying generation.');if(e instanceof TypeError)return error(res,400,'Practice request or review could not be verified.');return error(res,503,'Practice service unavailable. No automatic retry.');}
 };
 const scope=async(a,c)=>id(c)?repository.authScope(a,c):null;
 app.get('/api/teacher-generated-practice/scope',guard(async(req,res,actor)=>{if(!exact(req.query,['classCode']))return error(res,400,'Exact class required.');const s=await scope(actor,req.query.classCode);if(!s)return error(res,404,'Practice unavailable for this class.');const slos=await repository.listSlos(actor,s);return res.json({classCode:s.classCode,grade:s.grade,subject:s.subject,generationEnabled:Boolean(provider&&typeof authorizeGeneration==='function'&&typeof screenOutput==='function'&&budgetPolicy),slos});}));
 app.get('/api/teacher-generated-practice/list',guard(async(req,res,actor)=>{
  if(!exact(req.query,['classCode']))return error(res,400,'Exact class required.');
  const s=await scope(actor,req.query.classCode);if(!s)return error(res,404,'Practice unavailable for this class.');
  return res.json({classCode:s.classCode,candidates:await repository.list(actor,s),studentReleased:false,masteryEligible:false});
 }));
 app.post('/api/teacher-generated-practice/create',guard(async(req,res,actor)=>{
  const b=req.body;if(!exact(b,['classCode','request'])||!exact(b.request,['requestId','sloCode','difficulty','kind','count']))return error(res,400,'Exact practice request required.');
  const s=await scope(actor,b.classCode);if(!s)return error(res,404,'Practice unavailable for this class.');
  if(!provider||typeof authorizeGeneration!=='function'||typeof screenOutput!=='function'||!budgetPolicy)return error(res,503,'Generation approval or provider unavailable.');
  const source=await repository.source(actor,s,b.request.sloCode);if(!source)return error(res,409,'Assessed SLO awaits teacher verification.');
  const knownFingerprints=await repository.duplicateIndex(actor,s);
  const draft=await generatePracticeDraft({enabled:true,scope:s,actor:{...actor,assignedClassCode:s.classCode},request:b.request,source,knownFingerprints,provider,screenOutput,
   authorizeAndReserve:async info=>{if(enabled()!==true||await authorizeGeneration(info)!==true)return false;return repository.reserve(actor,s,b.request,budgetPolicy);}
  });
  // Revalidate scope, source, data policy, budget reservation, exact duplicates in persistence.
  // If access/flag revoked in flight, intentionally discard generated result and do not refund.
  if(enabled()!==true)throw Error('Generated practice disabled in flight');
  await repository.save(actor,s,draft);
  return res.status(201).json({candidate:{draft,reviewStatus:draft.status},studentReleased:false,masteryEligible:false});
 }));
 app.post('/api/teacher-generated-practice/review',guard(async(req,res,actor)=>{
  const b=req.body;if(!exact(b,['classCode','version','decision','attested','academicCheck','duplicateCheck','safetyCheck']))return error(res,400,'Exact review required.');
  const s=await scope(actor,b.classCode);if(!s)return error(res,404,'Practice unavailable for this class.');
  return res.json(await repository.decide(actor,s,b));
 }));
}
export function registerGeneratedPracticeFeature(app,{queryDb,withTransaction,...options}){
 return registerGeneratedPracticeRoutes(app,{...options,repository:createGeneratedPracticeRepository({queryDb,withTransaction})});
}
