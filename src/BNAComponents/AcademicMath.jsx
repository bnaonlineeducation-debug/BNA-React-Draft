import React from 'react';
import {mathPlain,mathTransformationLines} from '../../shared/academicMath.js';

// This component maps validated data nodes to known React/MathML tags only.
function Native({node:n}){
 const child=x=><Native node={x}/>;
 switch(n.type){
  case 'row':return <mrow>{n.children.map((x,i)=><Native key={i} node={x}/>)}</mrow>;
  case 'number':return <mn>{n.value}</mn>;
  case 'identifier':return <mi mathvariant={n.value.length>1?'normal':undefined}>{n.value}</mi>;
  case 'operator':return <mo>{n.value}</mo>;
  case 'text':return <mtext>{n.value}</mtext>;
  case 'space':return <mtext>{n.value}</mtext>;
  case 'fraction':return <mfrac>{child(n.numerator)}{child(n.denominator)}</mfrac>;
  case 'subscript':return <msub>{child(n.base)}{child(n.subscript)}</msub>;
  case 'superscript':return <msup>{child(n.base)}{child(n.superscript)}</msup>;
  case 'root':return <msqrt>{child(n.radicand)}</msqrt>;
  case 'nth-root':return <mroot>{child(n.radicand)}{child(n.index)}</mroot>;
  case 'brackets':return <mrow><mo>{n.open}</mo>{child(n.content)}<mo>{n.close}</mo></mrow>;
  default:return null;
 }
}
function Fallback({node:n}){
 const child=x=><Fallback node={x}/>;
 switch(n.type){
  case 'row':return <span className="bna-math-row">{n.children.map((x,i)=><Fallback key={i} node={x}/>)}</span>;
  case 'fraction':return <span className="bna-math-frac"><span>{child(n.numerator)}</span><span>{child(n.denominator)}</span></span>;
  case 'subscript':return <span>{child(n.base)}<sub>{child(n.subscript)}</sub></span>;
  case 'superscript':return <span>{child(n.base)}<sup>{child(n.superscript)}</sup></span>;
  case 'root':return <span className="bna-math-radical">√<span>{child(n.radicand)}</span></span>;
  case 'nth-root':return <span className="bna-math-radical"><sup>{child(n.index)}</sup>√<span>{child(n.radicand)}</span></span>;
  case 'brackets':return <span>{n.open}{child(n.content)}{n.close}</span>;
  case 'identifier':return <span className={n.value.length===1?'bna-math-variable':''}>{n.value}</span>;
  case 'operator':return <span className="bna-math-op">{n.value}</span>;
  default:return <span>{n.value}</span>;
 }
}
export function Equation({node,block=false}){
 const label=mathPlain(node);
 return <span className={'bna-math-equation'+(block?' bna-math-equation--block':'')}>
  <math className="bna-math-native" display={block?'block':'inline'} aria-label={label}><Native node={node}/></math>
  <span className="bna-math-fallback" role="math" aria-label={label}><Fallback node={node}/></span>
 </span>;
}
export function MathText({text,field='stem',segments=[]}){
 if(typeof text!=='string')return null;
 const matches=segments.filter(x=>x.field===field).map(s=>({...s,start:text.indexOf(s.match_exact)})).filter(x=>x.start>=0).sort((a,b)=>a.start-b.start);
 if(!matches.length)return <span className="bna-math-text">{text}</span>;
 const pieces=[];let at=0;
 for(const m of matches){if(m.start<at)continue;pieces.push(text.slice(at,m.start),<Equation key={m.start} node={m.math}/>);at=m.start+m.match_exact.length;}
 pieces.push(text.slice(at));
 return <span className="bna-math-text">{pieces}</span>;
}
export function WorkedAnswer({answer}){
 if(!answer?.steps?.length)return <p className="bna-math-legacy-solution">{answer?.explanation||answer?.solution}</p>;
 return <ol className="bna-math-steps">{answer.steps.map((step,i)=><li key={i}>
   <div className="bna-math-step-note">{step.explanation}</div>
   {step.math&&mathTransformationLines(step.math).map((line,j)=><Equation key={j} node={line} block/>)}
 </li>)}</ol>;
}
