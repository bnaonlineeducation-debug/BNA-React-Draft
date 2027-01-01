import {APTITUDE_EXPLANATION_INSTRUCTIONS,APTITUDE_EXPLANATION_SCHEMA,aptitudeModelInput,validateAptitudeExplanation} from './academicAptitudeModelContract.js';
import {createHmac,randomUUID} from 'node:crypto';
import {providerSafeText} from './academicTutorPrivacy.js';
import {TUTOR_INSTRUCTIONS,TUTOR_RESPONSE_SCHEMA,validateTutorPlan,MAX_PROVIDER_INPUT_BYTES,MAX_PROVIDER_OUTPUT_TOKENS} from './academicTutorProvider.js';
import {GENERATED_PRACTICE_INSTRUCTIONS,GENERATED_PRACTICE_RESPONSE_SCHEMA,GENERATED_PRACTICE_POLICY} from './academicGeneratedPractice.js';
export const QWEN_MODEL='qwen3.8-flash';
export const QWEN_GUARD_ENDPOINT='https://green-cip.ap-southeast-1.aliyuncs.com/';
// Singapore International standard prices, 2026-12-31. In micro-USD per 1M tokens/call.
export const QWEN_RATES=Object.freeze({inputPerMillionMicroUsd:150000,outputPerMillionMicroUsd:470000,guardContentPerCallMicroUsd:600,guardSensitivePerCallMicroUsd:600,guardAttackPerCallMicroUsd:600});
export const QWEN_GUARD_COST=QWEN_RATES.guardContentPerCallMicroUsd+QWEN_RATES.guardSensitivePerCallMicroUsd+QWEN_RATES.guardAttackPerCallMicroUsd;
const modelReserve=(input,output)=>Math.ceil((input*QWEN_RATES.inputPerMillionMicroUsd+output*QWEN_RATES.outputPerMillionMicroUsd)/1000000);
export const QWEN_MODEL_TURN_RESERVE=modelReserve(MAX_PROVIDER_INPUT_BYTES,MAX_PROVIDER_OUTPUT_TOKENS);
export const QWEN_MODEL_GENERATION_RESERVE=modelReserve(GENERATED_PRACTICE_POLICY.maxInputBytes,GENERATED_PRACTICE_POLICY.maxOutputTokens);
export const QWEN_TURN_RESERVE=QWEN_MODEL_TURN_RESERVE+2*QWEN_GUARD_COST;
// Teacher generation: one pre-check and <=5 overlapping output slices, no extra model or provider calls.
export const QWEN_GENERATION_MAX_CHARS=8000;
export const QWEN_GENERATION_RESERVE=QWEN_MODEL_GENERATION_RESERVE+6*QWEN_GUARD_COST;
const workspaceRx=/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/;
const enc=x=>encodeURIComponent(String(x)).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const serialize=o=>Object.keys(o).sort().map(k=>enc(k)+'='+enc(o[k])).join('&');
// Native HTTPS RPC per official Green 2022-03-02 documentation (HMAC-SHA1 protocol, not an asserted stronger signature).
// POST form body avoids text or signatures in URLs. No arbitrary host, retries, or redirects.
export function makeGuardRequest({accessKeyId,accessKeySecret,content,direction,now=new Date(),nonce=randomUUID()}){
 if(!/^[A-Za-z0-9_-]{8,128}$/.test(accessKeyId||'')||typeof accessKeySecret!=='string'||accessKeySecret.length<16||!['input','output'].includes(direction)||typeof content!=='string'||!content.trim()||Array.from(content).length>2000)throw Error('Guard request unavailable');
 const p={Format:'JSON',Version:'2022-03-02',AccessKeyId:accessKeyId,SignatureMethod:'HMAC-SHA1',Timestamp:now.toISOString().replace(/\.\d{3}Z$/,'Z'),SignatureVersion:'1.0',SignatureNonce:nonce,Action:'TextModerationPlus',Service:direction==='input'?'query_security_check_intl':'response_security_check_intl',ServiceParameters:JSON.stringify({content})};
 p.Signature=createHmac('sha1',accessKeySecret+'&').update('POST&'+enc('/')+'&'+enc(serialize(p))).digest('base64');
 return {url:QWEN_GUARD_ENDPOINT,method:'POST',headers:{'content-type':'application/x-www-form-urlencoded; charset=UTF-8','accept':'application/json'},body:serialize(p)};
}
export function guardResultSafe(r){return r?.Code===200&&r.Data?.RiskLevel==='none'&&r.Data?.SensitiveLevel==='S0'&&r.Data?.AttackLevel==='none'&&Array.isArray(r.Data.Result)&&Array.isArray(r.Data.SensitiveResult)&&Array.isArray(r.Data.AttackResult)&&r.Data.Result.length===0&&r.Data.SensitiveResult.length===0&&r.Data.AttackResult.length===0;}
export function createSingaporeGuardrail({accessKeyId,accessKeySecret,policyVerified=false,billingApproved=false,fetchImpl=globalThis.fetch}={}){
 const configured=policyVerified===true&&billingApproved===true&&/^[A-Za-z0-9_-]{8,128}$/.test(accessKeyId||'')&&typeof accessKeySecret==='string'&&accessKeySecret.length>=16&&typeof fetchImpl==='function';
 async function check(content,direction){if(!configured)throw Error('Guardrails not verified');const req=makeGuardRequest({accessKeyId,accessKeySecret,content,direction});const response=await fetchImpl(req.url,{method:req.method,headers:req.headers,body:req.body,redirect:'error',signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('Guardrails unavailable');const result=await response.json();if(result?.Code!==200)throw Error('Guardrails unavailable');return guardResultSafe(result);}
 return {configured,check};
}
function blockedText(t){return typeof t!=='string'||/[@]|https?:\/\/|www\.|(?:\d[\s().+-]*){7,}|\b(?:my name|my phone|my address|student id|account id|password|api key|personal reason)\b|میرا نام|میرا پتہ|میرا نمبر|شناختی کارڈ|پاس ورڈ/iu.test(t);}
function chunks(text,maxChars){const chars=Array.from(text);if(!chars.length||chars.length>maxChars)throw Error('Guard content exceeds bound');if(chars.length<=2000)return [text];const out=[];for(let i=0;i<chars.length;i+=1600){out.push(chars.slice(i,i+1800).join(''));if(i+1800>=chars.length)break;}return out;}
function exactKeys(v,keys){return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys.split(',').sort().join(',');}
function responseText(data){if(!Array.isArray(data?.output)||data.output.length!==1||data.output[0]?.type!=='message'||data.output[0]?.role!=='assistant'||data.output[0]?.status!=='completed'||!Array.isArray(data.output[0].content)||data.output[0].content.length!==1||data.output[0].content[0]?.type!=='output_text'||typeof data.output[0].content[0].text!=='string')throw Error('Unexpected Qwen output');return data.output[0].content[0].text;}
export function createQwenTutorProvider({apiKey,workspaceId,internationalVerified=false,freeQuotaOnlyVerified=false,guardrail,fetchImpl=globalThis.fetch,studentPolicyVerified=false}={}){
 const configured=internationalVerified===true&&freeQuotaOnlyVerified===true&&workspaceRx.test(workspaceId||'')&&typeof apiKey==='string'&&apiKey.length>12&&guardrail?.configured===true&&typeof guardrail.check==='function'&&typeof fetchImpl==='function';
 const endpoint=configured?'https://'+workspaceId+'.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/responses':null;
 const requireReady=()=>{if(!configured)throw Error('Qwen safety or free quota not verified');};
 async function moderate(text,direction='input',maxChars=2000,generated=false){requireReady();if(blockedText(text)||direction==='input'&&!providerSafeText(generated?'Mathematics practice: '+text:text))return false;for(const slice of chunks(text,maxChars))if(await guardrail.check(slice,direction)!==true)return false;return true;}
 async function invoke({instructions,input,schema,name,maxOutputTokens,maxInputBytes,maxOutputChars}){
  requireReady();const body={model:QWEN_MODEL,instructions,input,store:false,background:false,stream:false,reasoning:{effort:'none'},tool_choice:'none',max_output_tokens:maxOutputTokens,text:{format:{type:'json_schema',name,strict:true,schema}}};
  if(Buffer.byteLength(JSON.stringify(body),'utf8')>maxInputBytes)throw Error('Qwen request exceeds bounded input');
  const r=await fetchImpl(endpoint,{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','x-dashscope-session-cache':'disable'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(18000)});if(!r.ok)throw Error('Qwen unavailable');const d=await r.json();
  if(d.status!=='completed'||d.model!==QWEN_MODEL||d.error!=null||d.store===true||!Number.isInteger(d.usage?.input_tokens)||!Number.isInteger(d.usage?.output_tokens)||d.usage.input_tokens<0||d.usage.input_tokens>maxInputBytes||d.usage.output_tokens<0||d.usage.output_tokens>maxOutputTokens||d.usage.x_tools&&Object.keys(d.usage.x_tools).length)throw Error('Qwen usage/output unavailable');
  const raw=responseText(d);if(Array.from(raw).length>maxOutputChars||Buffer.byteLength(raw)>16000)throw Error('Qwen output exceeds bound');return {payload:JSON.parse(raw),model:QWEN_MODEL,inputTokens:d.usage.input_tokens,outputTokens:d.usage.output_tokens};
 }
 return {configured,model:QWEN_MODEL,studentAllowed:configured&&studentPolicyVerified===true,turnReservationMicroUsd:QWEN_TURN_RESERVE,generationReservationMicroUsd:QWEN_GENERATION_RESERVE,moderate,
  async plan({grade,subject,messages}){requireReady();if(studentPolicyVerified!==true||grade!==9||subject!=='mathematics'||!Array.isArray(messages)||messages.length<1||messages.length>11||messages.some(m=>!exactKeys(m,'role,text')||!['user','assistant'].includes(m.role)||blockedText(m.text)||!providerSafeText(m.text)))throw Error('Qwen student scope or safety unverified');const r=await invoke({instructions:TUTOR_INSTRUCTIONS+'\nAuthorized scope: Grade 9, mathematics.',input:messages.map(m=>({role:m.role,content:m.text})),schema:TUTOR_RESPONSE_SCHEMA,name:'bna_tutor_turn',maxOutputTokens:MAX_PROVIDER_OUTPUT_TOKENS,maxInputBytes:MAX_PROVIDER_INPUT_BYTES,maxOutputChars:2000});return validateTutorPlan(r.payload);},
  async explainAptitude(input){requireReady();if(studentPolicyVerified!==true)throw Error('Qwen student policy unverified');const content=aptitudeModelInput(input);const r=await invoke({instructions:APTITUDE_EXPLANATION_INSTRUCTIONS,input:[{role:'user',content}],schema:APTITUDE_EXPLANATION_SCHEMA,name:'bna_aptitude_explanation',maxOutputTokens:MAX_PROVIDER_OUTPUT_TOKENS,maxInputBytes:MAX_PROVIDER_INPUT_BYTES,maxOutputChars:2000});return validateAptitudeExplanation(r.payload);},
  async generate({instructions,input,schema,maxOutputTokens,store}){requireReady();if(instructions!==GENERATED_PRACTICE_INSTRUCTIONS||schema!==GENERATED_PRACTICE_RESPONSE_SCHEMA||maxOutputTokens!==GENERATED_PRACTICE_POLICY.maxOutputTokens||store!==false||!exactKeys(input,'scope,slo,difficulty,kind,count')||!exactKeys(input.scope,'grade,subject')||input.scope.grade!==9||input.scope.subject!=='mathematics'||!exactKeys(input.slo,'code,skill')||!/^\d{1,2}\.\d{1,2}\.\d{1,2}$/.test(input.slo.code)||typeof input.slo.skill!=='string'||!providerSafeText('Mathematics topic: '+input.slo.skill)||!['easy','medium','challenging'].includes(input.difficulty)||!['mcq','short-response'].includes(input.kind)||!Number.isInteger(input.count)||input.count<1||input.count>5)throw Error('Qwen generation scope or envelope unverified');const publicContext=JSON.stringify(input);if(Buffer.byteLength(publicContext)>GENERATED_PRACTICE_POLICY.maxInputBytes||!await moderate(publicContext,'input',2000,true))throw Error('Qwen generation guard rejected');return invoke({instructions,input:[{role:'user',content:publicContext}],schema,name:'bna_generated_practice',maxOutputTokens,maxInputBytes:GENERATED_PRACTICE_POLICY.maxInputBytes,maxOutputChars:QWEN_GENERATION_MAX_CHARS});},
  async moderateGeneratedOutput(text){return moderate(text,'output',QWEN_GENERATION_MAX_CHARS);}
 };
}
// Explicit exact provider selection; invalid/missing configuration is disabled, never fallback.
export function selectTutorProvider(choice,{luna,qwen}){if(choice==='luna')return luna;if(choice==='qwen')return qwen;return Object.freeze({configured:false,studentAllowed:false,model:'disabled'});}
