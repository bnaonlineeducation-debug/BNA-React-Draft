// Grade 9 mathematics pilot, review-only. This module deliberately exposes no routes,
// database writer, live provider, student projection, grading or publishing operation.
import {createHash} from 'node:crypto';
export const OFFICIAL_G9_MATHS_SYLLABUS_SHA='a64cbc39ebe8c1ea04fa9bbc0e88d3eb7e302cdae669216473658557a35dc3a2';
export const GENERATED_PRACTICE_POLICY=Object.freeze({enabledByDefault:false,maxCount:5,maxInputBytes:3500,maxOutputBytes:16000,maxOutputTokens:2400});
const diff=new Set(['easy','medium','challenging']);
const kinds=new Set(['mcq','short-response']);
const textId=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const sloCode=x=>typeof x==='string'&&/^\d{1,2}\.\d{1,2}\.\d{1,2}$/.test(x);
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
function fail(m){throw new TypeError(m)}
function exact(x,keys){if(!obj(x)||Object.keys(x).sort().join(',')!==[...keys].sort().join(','))fail('Invalid exact practice schema');}
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':obj(x)?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
const digest=x=>createHash('sha256').update(canonical(x)).digest('hex');
// Plain text only: React text rendering must still be used. Unicode mathematics is accepted.
// Screening is a narrow transport check, not independent academic or safeguarding verification.
function clean(x,max){
 if(typeof x!=='string'||!x.trim()||x.length>max||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(x)||/<\/?[a-z!]|https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:student|account|application)[ -]?id\b|\bAKU[- ]?EB\s+(?:official|past paper)|\b(?:annual|model)\s+(?:paper|exam)\b|\b(?:ignore previous|system prompt|developer message)\b/i.test(x))fail('Unsafe or unsupported generated text');
 return x.normalize('NFC').trim().replace(/\s+/gu,' ');
}
const norm=x=>x.normalize('NFC').toLowerCase().replace(/[−–—]/g,'-').replace(/\s+/gu,'').replace(/[.!?;:]+$/u,'');
export const generatedStemFingerprint=x=>{if(typeof x!=='string'||!x.trim()||x.length>100000)fail('Invalid duplicate-index stem');return digest(norm(x));};
function validateScope(scope,actor){
 exact(scope,['grade','subject','classCode']);
 if(scope.grade!==9||scope.subject!=='mathematics'||!textId(scope.classCode))fail('Outside Grade 9 Mathematics pilot');
 // Actor must be hydrated by server authentication and active class assignment, never parsed from client JSON.
 if(!actor||actor.role!=='teacher'||!textId(actor.teacherRef)||actor.assignedClassCode!==scope.classCode)fail('Assigned authenticated teacher required');
}
function validateSource(source,request){
 // Repository must fetch approved current non-revoked catalogue row and separately vetted public skill label.
 exact(source,['grade','subject','sloCode','syllabusSha256','sourcePage','skillLabel','assessed','verifiedBy','verifiedAt','revokedAt']);
 if(source.grade!==9||source.subject!=='mathematics'||source.sloCode!==request.sloCode||source.assessed!==true||source.syllabusSha256!==OFFICIAL_G9_MATHS_SYLLABUS_SHA||!Number.isInteger(source.sourcePage)||source.sourcePage<10||source.sourcePage>25||!textId(source.verifiedBy)||typeof source.verifiedAt!=='string'||!Number.isFinite(Date.parse(source.verifiedAt))||source.revokedAt!==null)fail('Current teacher-verified assessed SLO required');
 return {grade:9,subject:'mathematics',sloCode:source.sloCode,syllabusSha256:source.syllabusSha256,sourcePage:source.sourcePage,skillLabel:clean(source.skillLabel,400)};
}
function validateRequest(request){
 exact(request,['requestId','sloCode','difficulty','kind','count']);
 if(!textId(request.requestId)||!sloCode(request.sloCode)||!diff.has(request.difficulty)||!kinds.has(request.kind)||!Number.isInteger(request.count)||request.count<1||request.count>GENERATED_PRACTICE_POLICY.maxCount)fail('Invalid practice request');
 return {...request};
}
export const GENERATED_PRACTICE_INSTRUCTIONS='Create fresh original age-appropriate Grade 9 Mathematics practice only, matching the supplied assessed SLO and requested difficulty/kind/count. Do not cite, copy, impersonate or invent an official examination item, student, mark, grade, teacher, URL or source. Provide one unambiguous correct MCQ choice out of four distinct options, or a short-response answer, with a separate mathematically accurate explanation. Never put the answer in the question stem. Use plain text Unicode mathematics, no HTML, tools, or external references. Output the supplied strict JSON schema only. A teacher must independently verify all academic content before release.';
export const GENERATED_PRACTICE_RESPONSE_SCHEMA=Object.freeze({type:'object',additionalProperties:false,required:['items'],properties:{items:{type:'array',minItems:1,maxItems:5,items:{type:'object',additionalProperties:false,required:['stem','options','answerIndex','answer','explanation'],properties:{stem:{type:'string'},options:{type:'array',items:{type:'string'},maxItems:4},answerIndex:{type:['integer','null']},answer:{type:'string'},explanation:{type:'string'}}}}}});
function splitOutput(payload,request,knownFingerprints){
 exact(payload,['items']);
 if(!Array.isArray(payload.items)||payload.items.length!==request.count)fail('Wrong generated item count');
 if(!Array.isArray(knownFingerprints)||knownFingerprints.some(x=>!hash(x)))fail('Exact duplicate index unavailable');
 const seen=new Set(knownFingerprints);
 const items=[],keys=[];
 for(const raw of payload.items){
  exact(raw,['stem','options','answerIndex','answer','explanation']);
  const stem=clean(raw.stem,1200),fingerprint=generatedStemFingerprint(stem),answer=clean(raw.answer,500),explanation=clean(raw.explanation,1800);
  if(seen.has(fingerprint))fail('Duplicate question stem');seen.add(fingerprint);
  if(!Array.isArray(raw.options))fail('Invalid options');
  const options=raw.options.map(v=>clean(v,300));
  const mcq=request.kind==='mcq';
  if(mcq){
   if(options.length!==4||new Set(options.map(norm)).size!==4||!Number.isInteger(raw.answerIndex)||raw.answerIndex<0||raw.answerIndex>3||norm(answer)!==norm(options[raw.answerIndex]))fail('Invalid single-choice answer/option schema');
  }else if(options.length||raw.answerIndex!==null)fail('Short-response cannot contain a choice key');
  if(/\b(?:correct answer|answer key|solution\s*:)/i.test(stem))fail('Question contains answer disclosure');
  const id=digest({requestId:request.requestId,fingerprint});
  items.push({id,stem,options,kind:request.kind,fingerprint});
  keys.push({id,answerIndex:raw.answerIndex,answer,explanation});
 }
 return {items,keys};
}
// Reserve uses a separate generation budget and unique durable idempotency key. True must mean
// atomic reservation won and eligibility/provider terms/guardian/safety/budget gates were verified.
// Never refund or retry on ambiguous provider outcome. Fail closed before any provider call.
export async function generatePracticeDraft({enabled=false,scope,actor,request,source,knownFingerprints,provider,authorizeAndReserve,screenOutput}){
 if(enabled!==true)fail('Generated practice disabled');validateScope(scope,actor);const r=validateRequest(request),s=validateSource(source,r);
 if(!Array.isArray(knownFingerprints)||knownFingerprints.some(x=>!hash(x)))fail('Exact duplicate index unavailable');
 if(!provider||typeof provider.generate!=='function'||!textId(provider.model)||typeof authorizeAndReserve!=='function'||typeof screenOutput!=='function')fail('Generation adapter, budget or screening unavailable');
 // No class code, teacher/student identity, marks, conversation, paid corpus, or raw user prompt transmitted.
 const input={scope:{grade:9,subject:'mathematics'},slo:{code:s.sloCode,skill:s.skillLabel},difficulty:r.difficulty,kind:r.kind,count:r.count};
 if(Buffer.byteLength(JSON.stringify(input))>GENERATED_PRACTICE_POLICY.maxInputBytes)fail('Generation context exceeds bounds');
 const permit=await authorizeAndReserve({requestId:r.requestId,classCode:scope.classCode,teacherRef:actor.teacherRef,model:provider.model,count:r.count,maxOutputTokens:GENERATED_PRACTICE_POLICY.maxOutputTokens});
 if(permit!==true)fail('Dedicated generation approval/budget unavailable');
 const result=await provider.generate({instructions:GENERATED_PRACTICE_INSTRUCTIONS,input,schema:GENERATED_PRACTICE_RESPONSE_SCHEMA,maxOutputTokens:GENERATED_PRACTICE_POLICY.maxOutputTokens,store:false});
 if(!obj(result)||!obj(result.payload)||result.model!==provider.model||!Number.isInteger(result.inputTokens)||result.inputTokens<0||result.inputTokens>GENERATED_PRACTICE_POLICY.maxInputBytes||!Number.isInteger(result.outputTokens)||result.outputTokens<0||result.outputTokens>GENERATED_PRACTICE_POLICY.maxOutputTokens||Buffer.byteLength(JSON.stringify(result.payload))>GENERATED_PRACTICE_POLICY.maxOutputBytes)fail('Invalid generation metadata or output budget');
 const {items,keys}=splitOutput(result.payload,r,knownFingerprints);
 if(await screenOutput({items,keys})!==true)fail('Generated output safety screening unavailable or rejected');
 const body={format:1,origin:'ai-generated-practice',label:'AI-generated practice — pending teacher review',request:r,scope:{...scope},source:s,providerModel:provider.model,items,keys};
 // A version binds question text, answers, exact SLO/edition/grade, generated provenance, and scope.
 return {...body,version:digest(body),status:'pending-teacher-review',teacherApproved:false,studentReleased:false,masteryEligible:false};
}
const bodyFields=['format','origin','label','request','scope','source','providerModel','items','keys'];
export function verifyPracticeDraft(draft){
 exact(draft,[...bodyFields,'version','status','teacherApproved','studentReleased','masteryEligible']);
 if(!obj(draft)||!hash(draft.version)||draft.format!==1||draft.origin!=='ai-generated-practice'||draft.label!=='AI-generated practice — pending teacher review'||!textId(draft.providerModel)||draft.status!=='pending-teacher-review'||draft.teacherApproved!==false||draft.studentReleased!==false||draft.masteryEligible!==false)fail('Invalid pending generated draft');
 const body=Object.fromEntries(bodyFields.map(k=>[k,draft[k]]));
 if(digest(body)!==draft.version)fail('Stale or changed generated draft');
 validateRequest(draft.request);exact(draft.scope,['grade','subject','classCode']);
 exact(draft.source,['grade','subject','sloCode','syllabusSha256','sourcePage','skillLabel']);
 if(draft.scope.grade!==9||draft.scope.subject!=='mathematics'||!textId(draft.scope.classCode)||draft.source.grade!==9||draft.source.subject!=='mathematics'||draft.source.sloCode!==draft.request.sloCode||draft.source.syllabusSha256!==OFFICIAL_G9_MATHS_SYLLABUS_SHA||!Number.isInteger(draft.source.sourcePage)||draft.source.sourcePage<10||draft.source.sourcePage>25)fail('Invalid generated draft scope/provenance');
 clean(draft.source.skillLabel,400);
 if(!Array.isArray(draft.items)||!Array.isArray(draft.keys)||draft.items.length!==draft.keys.length)fail('Invalid question/key alignment');
 const payload={items:draft.items.map((item,i)=>{const key=draft.keys[i];exact(item,['id','stem','options','kind','fingerprint']);exact(key,['id','answerIndex','answer','explanation']);if(key.id!==item.id)fail('Answer alignment changed');return {stem:item.stem,options:item.options,answerIndex:key.answerIndex,answer:key.answer,explanation:key.explanation};})};
 const reconstructed=splitOutput(payload,draft.request,[]);
 if(canonical(reconstructed.items)!==canonical(draft.items)||canonical(reconstructed.keys)!==canonical(draft.keys))fail('Generated content identity changed');
 return true;
}
// Records a local decision receipt only. Persistence must resolve current approved SLO again
// and perform compare-and-swap of exact pending version; no student release or grade inference.
export function decidePracticeDraft({draft,actor,expectedVersion,decision,attested,academicCheck,duplicateCheck,safetyCheck}){
 verifyPracticeDraft(draft);validateScope(draft.scope,actor);
 if(expectedVersion!==draft.version||!['approve','reject'].includes(decision)||attested!==true)fail('Exact version and explicit teacher attestation required');
 if(decision==='approve'&&(academicCheck!==true||duplicateCheck!==true||safetyCheck!==true))fail('Teacher answer/SLO, novelty and age-appropriate checks required');
 return {version:draft.version,teacherRef:actor.teacherRef,decision,status:decision==='approve'?'teacher-reviewed-not-released':'rejected',teacherApproved:decision==='approve',studentReleased:false,masteryEligible:false};
}
