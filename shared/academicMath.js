// Strict, data-only academic math schema. No HTML/URL/style attributes, no evaluator.
const fields = new Set(['stem','A','B','C','D']);
const ops = new Set(Array.from('()+−-×÷=≠≤≥<>±∅∆°∘∞∠∩∪⊂⊃⊆⊇∈∉∣|,:;[]{}·⋅∝≈≡→↔∥⊥∧∨¬∑∏∫%/!√⊄′″‴'));
const safe = (x,max=256) => typeof x==='string' && x.length<=max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(x);
const plain = (x,max=256) => safe(x,max) && !/<\/?[A-Za-z][A-Za-z0-9:-]*(?:\s+[^<>]*|\s*\/?)>/u.test(x);
const keys = (o,k) => o && typeof o==='object' && !Array.isArray(o) && Object.getPrototypeOf(o)===Object.prototype &&
 Object.keys(o).length===k.length && k.every(x=>Object.hasOwn(o,x));
const error=()=>{throw Error('invalid structured math');};
// Every individual expression is bounded and copied into an allowlisted object. Shared
// aggregate budget additionally bounds all question and answer expressions per item.
export function validateMathNode(raw,budget={left:2048},depth=0) {
 if(--budget.left<0 || depth>16 || !raw || typeof raw.type!=='string')error();
 const t=raw.type,recur=v=>validateMathNode(v,budget,depth+1);
 if(t==='row'){
  if(!keys(raw,['type','children'])||!Array.isArray(raw.children)||raw.children.length<1||raw.children.length>96)error();
  return {type:t,children:raw.children.map(recur)};
 }
 if(['number','identifier','operator','text','space'].includes(t)){
  if(!keys(raw,['type','value'])||!plain(raw.value,256)&&t!=='operator')error();
  const v=raw.value;
  if(t==='number'&&(!safe(v,48)||!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/u.test(v)))error();
  if(t==='identifier'&&(!safe(v,32)||!/^\p{L}[\p{L}\p{M}]*$/u.test(v)))error();
  if(t==='operator'&&(!safe(v,2)||!ops.has(v)))error();
  if(t==='text'&&(!plain(v,256)||!v.trim()))error();
  if(t==='space'&&![' ','\u00a0','\u2009'].includes(v))error();
  return {type:t,value:v};
 }
 if(t==='fraction'){
  if(!keys(raw,['type','numerator','denominator']))error();
  return {type:t,numerator:recur(raw.numerator),denominator:recur(raw.denominator)};
 }
 if(t==='subscript'||t==='superscript'){
  if(!keys(raw,['type','base',t]))error();
  return {type:t,base:recur(raw.base),[t]:recur(raw[t])};
 }
 if(t==='root'){
  if(!keys(raw,['type','radicand']))error();
  return {type:t,radicand:recur(raw.radicand)};
 }
 if(t==='nth-root'){
  if(!keys(raw,['type','index','radicand']))error();
  return {type:t,index:recur(raw.index),radicand:recur(raw.radicand)};
 }
 if(t==='brackets'){
  if(!keys(raw,['type','open','close','content'])||!['()','[]','{}','||','⟨⟩'].includes(raw.open+raw.close))error();
  return {type:t,open:raw.open,close:raw.close,content:recur(raw.content)};
 }
 error();
}
export function validateMathSegments(raw,stem,options,budget={left:2048}){
 if(!Array.isArray(raw)||raw.length>32)error();
 const ranges=new Map(),out=raw.map(segment=>{
  if(!keys(segment,['field','match_exact','math'])||!fields.has(segment.field)||!plain(segment.match_exact,1500)||!segment.match_exact.trim())error();
  const text=segment.field==='stem'?stem:options['ABCD'.indexOf(segment.field)];
  if(typeof text!=='string')error();
  const start=text.indexOf(segment.match_exact),end=start+segment.match_exact.length;
  if(start<0||text.indexOf(segment.match_exact,start+1)!==-1)error();
  const old=ranges.get(segment.field)||[];
  if(old.some(([s,e])=>start<e&&end>s))error();
  old.push([start,end]);ranges.set(segment.field,old);
  return {field:segment.field,match_exact:segment.match_exact,math:validateMathNode(segment.math,budget)};
 });
 return out;
}
export function validateMathSteps(raw,budget={left:2048}){
 if(!Array.isArray(raw)||!raw.length||raw.length>48)error();
 return raw.map(step=>{
  if(!keys(step,['explanation','linear_reference','math'])||!plain(step.explanation,1200)||!step.explanation.trim())error();
  if(step.math===null){if(step.linear_reference!==null)error();return {explanation:step.explanation,math:null};}
  if(!plain(step.linear_reference,1200)||!step.linear_reference.trim())error();
  return {explanation:step.explanation,math:validateMathNode(step.math,budget)};
 });
}
// Derive accessible plain equivalents from AST, not arbitrary markup or a hidden key.
export function mathPlain(n){
 switch(n.type){
  case 'row': return n.children.map(mathPlain).join('');
  case 'fraction': return '('+mathPlain(n.numerator)+') / ('+mathPlain(n.denominator)+')';
  case 'subscript': return mathPlain(n.base)==='log'?'log base '+mathPlain(n.subscript)+' of ':mathPlain(n.base)+' subscript ('+mathPlain(n.subscript)+') ';
  case 'superscript': return mathPlain(n.base)+' to the power of ('+mathPlain(n.superscript)+')';
  case 'root': return 'square root of ('+mathPlain(n.radicand)+')';
  case 'nth-root': return mathPlain(n.index)+' root of ('+mathPlain(n.radicand)+')';
  case 'brackets': return n.open+mathPlain(n.content)+n.close;
  default:return n.value;
 }
}
// Only split unambiguous top-level equality chains or independent comma-separated
// equations, never fractions, brackets, coordinate pairs, sets or interval notation.
export function mathTransformationLines(n){
 if(n.type!=='row')return [n];
 const c=n.children;let depth=0;const groups=[[]];
 for(const x of c){
  if(x.type==='operator'&&['(','[','{'].includes(x.value))depth++;
  if(x.type==='operator'&&[')',']','}'].includes(x.value))depth--;
  if(depth===0&&x.type==='operator'&&x.value===',')groups.push([]);else groups[groups.length-1].push(x);
 }
 const hasEq=g=>g.some(x=>x.type==='operator'&&x.value==='=');
 if(groups.length>1&&groups.every(g=>g.length&&hasEq(g)))return groups.flatMap(g=>mathTransformationLines({type:'row',children:g}));
 if(groups.length>1)return [n];
 depth=0;const terms=[[]];
 for(const x of c){
  if(x.type==='operator'&&['(','[','{'].includes(x.value))depth++;
  if(x.type==='operator'&&[')',']','}'].includes(x.value))depth--;
  if(depth===0&&x.type==='operator'&&x.value==='=')terms.push([]);else terms[terms.length-1].push(x);
 }
 if(terms.length<3||terms.some(t=>!t.length))return [n];
 return terms.slice(0,-1).map((t,i)=>({type:'row',children:[...t,{type:'operator',value:'='},...terms[i+1]]}));
}
