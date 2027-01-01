const {JSDOM,VirtualConsole}=require('jsdom');
const fs=require('fs'),assert=require('assert/strict');
const file=process.env.PREVIEW_HTML||'/workspace/scratch/c94fc9c9f385/BNA_AI_Mentor_Interactive_Preview.html';
const errors=[],v=new VirtualConsole();v.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(fs.readFileSync(file,'utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:v,url:'https://synthetic.invalid/',beforeParse(w){w.HTMLElement.prototype.scrollIntoView=function(){};w.confirm=()=>true;w.prompt=()=> 'Renamed synthetic chat';}});
const w=dom.window,d=w.document;
const sleep=()=>new Promise(r=>setTimeout(r,35));
async function until(check,label){for(let i=0;i<90;i++){if(check())return;await sleep()}throw Error('Missing '+label+' errors='+errors.join(';')+' text='+d.body.textContent.slice(0,1200))}
const buttons=()=>[...d.querySelectorAll('button')],byText=t=>buttons().find(b=>b.textContent.trim()===t);
let send=()=>d.querySelector('[aria-label="Send message"]');
function click(el){assert.ok(el);el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}))}
function textInput(el,text){Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(el,text);el.dispatchEvent(new w.Event('input',{bubbles:true}));}
(async()=>{
 await until(()=>d.querySelector('.sm-examples'),'initial demo');
 assert.equal(d.querySelectorAll('.sm-practice').length,0);assert.ok(d.body.textContent.includes('DEMO ONLY'));
 let composer=d.querySelector('[aria-label="Message BNA Mentor"]');
 textInput(composer,'Explain sets');await until(()=>!send().disabled,'composer enabled');click(send());
 await until(()=>d.body.textContent.includes('A singleton set contains exactly one element.'),'chat reply');
 assert.equal(d.querySelectorAll('.sm-practice').length,0);
 textInput(composer,'Show a practice question');await until(()=>!send().disabled,'send practice');click(send());
 await until(()=>d.querySelector('.sm-practice'),'requested practice');
 assert.equal(d.querySelectorAll('.sm-solution').length,0);
 click(d.querySelectorAll('.sm-choice input')[1]);await until(()=>!byText('Submit attempt').disabled,'valid choice');
 click(byText('Submit attempt'));await until(()=>byText('Show answer'),'receipt');
 assert.equal(d.querySelectorAll('.sm-solution').length,0);
 click(byText('Show answer'));await until(()=>d.querySelector('.sm-solution'),'explicit answer');
 assert.ok(d.body.textContent.includes('Correct answer: B'));
 click(buttons().find(b=>b.textContent.includes('New chat')));await until(()=>d.querySelectorAll('.sm-practice').length===0,'reset');
 const old=buttons().find(b=>b.textContent.includes('Explain sets'));click(old);
 await until(()=>d.body.textContent.includes('A singleton set contains exactly one element.'),'explicit history open');
 assert.equal(d.querySelectorAll('.sm-practice').length,0);assert.equal(d.querySelectorAll('.sm-solution').length,0);
 assert.equal(w.localStorage.length,0);
 assert.deepEqual(errors,[]);
 console.log('PASS: standalone actual React component; no automatic question; chat, explicit MCQ request, receipt-only submit, deliberate reveal, history without old practice/reveal, no local storage.');w.close();
})().catch(e=>{console.error(e);w.close();process.exit(1)})
