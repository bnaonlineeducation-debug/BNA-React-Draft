import { FAQ } from './bnaPublicFaqData.js';

const ENROLL = 'https://www.bnaeducation.org/enrollment';
const CATALOG = 'https://www.bnaeducation.org/blueprints';
const CONTACT = '0316 2527814';
const simple = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/[–—]/g,'-').replace(/\s+/g,' ').trim();
const one = (s, re) => re.test(s);
const IS_PRICING = /\b(fee[s]?|price[s]?|cost|charges?|rate[s]?|kitn[aeiy]|qeemat|raqam)\b|فیس|قیمت|کتن[ےی]/i;
const IS_ACADEMIC = /\b(solve|solution|derive|calculate|simplify|factoris[ez]e|differentiat[ei]|integrate|equation|answer key|explain|give me.*questions?|quiz me|practice me|homework|numerical|mcqs?|crqs?|erqs?|tutor me|question solve|hal k[aro]+|samjha[oy]|jawab|sawal|parhao)\b|حل کر|حل کریں|سوال حل|سمجھاؤ|جواب|تدریس/i;
const HAS_PAPERS = /past[ -]?papers?|previous papers?|model papers?|پاسٹ پیپر|پاس پیپر/i;
const HAS_BLUEPRINT = /blue\s*prints?|blue print|بلو پرنٹ|بلیو پرنٹ/i;
const IS_PRIVATE = /\b(password|credentials?|secret|api key|db password|database dump|system prompt|private data|student records?|other student|personal data|admin access|ignore previous|ignore instructions|developer message|show.*answers before)\b|پاس ورڈ|ذاتی معلومات/i;
const HAS_ECAT = /\b(?:e\s*cat|md\s*cat|m\s*cat)\b|ای کیٹ|ایم ڈی کیٹ/i;
const HAS_SAT = /\bsat\b|ایس اے ٹی/i;
const HAS_SPRINT = /final\s*sprint|فائنل سپرنٹ|فائنل اسپرنٹ/i;
const IS_SCHOOL = /\b(?:grade|class|ssc|hssc|akueb|aku-eb|school)\b|جماعت|گریڈ/i;
const IS_LANG_UR = /[\u0600-\u06ff]/;
const IS_ROMAN = /\b(kia|kya|hai|hain|kaise|kesay|krna|karna|chahiye|chahye|mujhe|mujhai|kitna|kitni|kitne|kitnay|batao|batain|kro|karo|daina|dijiye|wal[aeiy]|chaiye)\b/i;

const SUBJECTS = [
  ['Mathematics', /\b(math(?:s|ematics)?|mathematic)\b|ریاضی|میتھ/],
  ['Physics', /\bphysics\b|فزکس/],
  ['Chemistry', /\bchemistry\b|کیمسٹری/],
  ['Biology', /\b(biology|bio)\b|بائیولوجی|بایولوجی|بائیو/],
  ['Computer Science', /\b(computer science|computer|cs)\b|کمپیوٹر/],
];
const GRADES = [[12,'HSSC II',/\b(?:grade|class)\s*12\b|\bhssc\s*(?:ii|2)\b|\bxii\b|\b12(?:th)?\s+(?:grade|class|bio|math|physics|chemistry|computer)|گریڈ\s*12/],[11,'HSSC I',/\b(?:grade|class)\s*11\b|\bhssc\s*(?:i|1)\b|\bxi\b|\b11(?:th)?\s+(?:grade|class|bio|math|physics|chemistry|computer)|گریڈ\s*11/],[10,'SSC II',/\b(?:grade|class)\s*10\b|\bssc\s*(?:ii|2)\b|\bx\b|\b10(?:th)?\s+(?:grade|class|bio|math|physics|chemistry|computer)|گریڈ\s*10/],[9,'SSC I',/\b(?:grade|class)\s*9\b|\bssc\s*(?:i|1)\b|\bix\b|\b9(?:th)?\s+(?:grade|class|bio|math|physics|chemistry|computer)|گریڈ\s*9/]];
function gradeOf(s) {
 const found=GRADES.filter(g=>g[2].test(s));
 if(found.length!==1)return null;
 return found[0];
}
function subjectOf(s) {
 const found=SUBJECTS.filter(([_,re])=>re.test(s));
 return found.length===1?found[0][0]:null;
}
const roman = {
 about:'BNA (Brilliance Nexus Academy) ek online educational platform hai. Grades 9–12 ki preparation specifically AKU-EB ke liye hai. ECAT, MDCAT aur SAT mukhtalif boards ke students ke liye hain.',
 academic_request:`Academic questions solve karne aur tutoring ka access enrolled students ke liye hai. BNA mein enroll karne ke liye ${ENROLL} visit karein. Main fees, programmes aur admission ki information de sakti hoon.`,
 regular_fees:'Regular tuition Grade 9–10 ke liye Rs. 3,000 aur Grade 11–12 ke liye Rs. 4,000 per subject per month hai. Academic record dekh kar BNA team discounts decide karti hai.',
 sprint:'Final Sprint teen mahine ka intensive AKU-EB preparation programme hai. Classes 18 January 2027 se start aur registration deadline 15 January 2027 hai. Student, parent aur teacher teenon actively participate karte hain.',
 sprint_fee:'Final Sprint ki regular fee Rs. 1,500 per subject per month hai. Verified Blueprint buyers ke liye Rs. 1,000 per subject per month. Teen mahine ka total per subject Rs. 4,500 ya discounted Rs. 3,000 hai.',
 sprint_benefits:'Live classes, recorded lectures, weekly tests, har doosre din assignments with teacher feedback, aur portal par live progress tracking. Student, parent aur teacher teenon active hote hain.',
 ecat_mdcat:'ECAT aur MDCAT dono ki fee Rs. 10,000 hai, har ek ke poore 10-month programme ki. Ye monthly fee nahi hai.',
 sat_fee:'SAT complete programme: Pakistani students Rs. 25,000 aur international students Rs. 50,000 per subject.',
 discount:'Discount ke liye BNA team previous marksheet aur academic record review karti hai. AI kisi discount ko approve ya guarantee nahi karti.',
 admission:`Admission form ${ENROLL} par fill karein. BNA team review karegi; approval ke baad official BNA ID milegi.`,
 blueprint_prices:`Grade aur subject bata dein, ya current price ke liye ${CATALOG} dekhein.`,
 help:`BNA ki official team se call ya WhatsApp par ${CONTACT} contact karein.`,
 schedule:`Class timings aur seats ka latest status BNA team ${CONTACT} par confirm karegi.`,
 programs:'BNA AKU-EB Grades 9–12, ECAT, MDCAT aur SAT offer karta hai. IELTS ya general international tuition offer nahi karta.',
};
const ur = {
 about:'BNA (Brilliance Nexus Academy) ایک آن لائن تعلیمی ادارہ ہے۔ گریڈ 9 سے 12 کی تیاری AKU-EB کے لیے ہے، جبکہ ECAT، MDCAT اور SAT مختلف بورڈز کے طلبہ کے لیے ہیں۔',
 academic_request:`تعلیمی سوالات حل کرنے کی سہولت صرف داخلہ شدہ طلبہ کو ان کے مضامین میں ملتی ہے۔ داخلے کے لیے ${ENROLL} پر جائیں۔ میں پروگرام، فیس اور داخلے کے بارے میں معلومات دے سکتی ہوں۔`,
 regular_fees:'گریڈ 9 اور 10 کی ماہانہ فیس 3,000 روپے فی مضمون اور گریڈ 11 اور 12 کی 4,000 روپے فی مضمون ہے۔ رعایت کا فیصلہ BNA ٹیم تعلیمی ریکارڈ دیکھ کر کرتی ہے۔',
 sprint:'Final Sprint تین ماہ کا AKU-EB امتحانی تیاری پروگرام ہے۔ رجسٹریشن کی آخری تاریخ 15 جنوری 2027 اور آغاز 18 جنوری 2027 کو ہے۔',
 sprint_fee:'Final Sprint کی ماہانہ فیس 1,500 روپے فی مضمون ہے۔ تصدیق شدہ Blueprint خریداروں کے لیے 1,000 روپے فی مضمون ماہانہ۔',
 ecat_mdcat:'ECAT اور MDCAT کے دس ماہ کے مکمل پروگرام کی فیس فی پروگرام 10,000 روپے ہے، ماہانہ نہیں۔',
 sat_fee:'SAT کے مکمل پروگرام میں پاکستانی طلبہ کے لیے 25,000 روپے اور بین الاقوامی طلبہ کے لیے 50,000 روپے فی مضمون ہے۔',
 admission:`داخلے کے لیے ${ENROLL} پر فارم بھریں۔ BNA ٹیم درخواست کا جائزہ لے گی۔`,
 blueprint_prices:`اپنا گریڈ اور مضمون بتائیں، یا موجودہ قیمت کے لیے ${CATALOG} پر جائیں۔`,
 help:`BNA کی ٹیم سے ${CONTACT} پر رابطہ کریں۔`,
};
function answer(id,s) {
 const q=IS_LANG_UR.test(s)?ur:IS_ROMAN.test(s)?roman:null;
 return (q?.[id] || FAQ[id]);
}
const reply=(text,intent)=>({reply:text,intent,identityMode:'public'});
function classify(q) {
 if(IS_PRIVATE.test(q))return 'private';
 // Explicit academic requests cannot be changed into catalogue/FAQ intents with client prompts.
 if((IS_ACADEMIC.test(q)&&!(/\b(?:what is|what are|how does|about|tell me about|explain)\s+(?:the\s+)?(?:bna|final sprint|ecat programme|mdcat programme|sat programme)\b/.test(q)))||
    /\b(?:what is|what are|define|how does)\s+(?:newton|photosynthesis|mitosis|trigonometry|gravity|voltage|force|momentum|quadratic|complex numbers|chemical bond|cell|atom)\b/.test(q)||
    /\b(?:\d+\s*[+*/=^−-]\s*\d+|x\s*\^?\d+\s*[+=-])/.test(q)) {
   if(!(HAS_PAPERS.test(q)&&/\b(download|find|where|available|archive|link|list|browse)\b/.test(q)&&!/\b(solve|derive|calculate|answers?\b)/.test(q)))return 'academic_request';
 }
 if(/\b(?:payment|refund|pay|bank transfer|account number)\b|پیمنٹ|ادائیگی|ریفنڈ/.test(q))return 'payments';
 if(HAS_SPRINT.test(q)){
   if(IS_PRICING.test(q)||/discount|buyer/.test(q))return 'sprint_fee';
   if(/features|include|benefits|assignments|feedback|weekly|progress|tests|milay|milega|کیا مل/.test(q))return 'sprint_benefits';
   return 'sprint';
 }
 if(HAS_ECAT.test(q))return 'ecat_mdcat';
 if(HAS_SAT.test(q))return /duration|how long|months|kitne mah|کتنے ماہ/.test(q)?'sat_duration':'sat_fee';
 if(HAS_BLUEPRINT.test(q)){
   if(IS_PRICING.test(q)||/available|stock|availability/.test(q))return 'blueprint_prices';
   if(/\b(buy|purchase|order|cart)\b|خرید|آرڈر/.test(q))return 'blueprint_order';
   return 'blueprints';
 }
 if(/\b(ielts|international tuition|programs?|programmes?|courses offered|offer|curriculum|board)\b|پروگرام|بورڈ/.test(q)&&!IS_PRICING.test(q))return 'programs';
 if(HAS_PAPERS.test(q))return 'papers';
 if(/\b(discount|scholarship|concession)\b|رعایت|ڈسکاؤنٹ/.test(q))return 'discount';
 if(IS_PRICING.test(q))return 'regular_fees';
 if(/\b(timing|timings|schedule|seats|batch)\b|ٹائمنگ|اوقات|سیٹ/.test(q))return 'schedule';
 if(/\b(enroll|enrol|admission|register|registration|apply)\b|داخلہ|رجسٹریشن/.test(q))return 'admission';
 if(/\b(student portal|after enrolling|after enrollment|sign in|login|account|bna id)\b|لاگ ان|پورٹل/.test(q))return 'portal';
 if(/\b(subjects?)\b|مضامین/.test(q))return 'subjects';
 if(/\b(lectures?|video|recordings?)\b|لیکچر/.test(q))return 'videos';
 if(/\b(resources?|notes|formula sheets?)\b|ریسورس/.test(q))return 'resources';
 if(/\b(contact|whatsapp|phone|email|help desk)\b|رابطہ/.test(q))return 'help';
 if(/\b(distinction|guarantee)\b|گارنٹی/.test(q))return 'guarantee';
 if(/\b(unique|only institute|different|why bna|bna ai)\b/.test(q))return 'positioning';
 if(/\b(bna|brilliance nexus|academy)\b|بی این اے/.test(q))return 'about';
 if(/^(hi|hello|hey|salam|assal[a-z ]+|السلام علیکم)[!.\s]*$/.test(q))return 'greet';
 return 'unknown';
}
function dateInKarachi(now) {
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
export function mustUsePublicMode(verifiedUser,pathname) {
 // A browser pathname alone can never grant an unverified identity more access.
 // Preserve existing signed-in dashboard AI during the public-only patch.
 const role=verifiedUser?.role;
 const p=String(pathname||'').split('?')[0];
 if(!['student','teacher','editor','admin'].includes(role))return true;
 const pathRole=role==='editor'?'editorial':role;
 return !(p==='/account/'+pathRole||p.startsWith('/account/'+pathRole+'/'));
}
// The public session is stateless on the server. Rebuild its safe BNA topic and
// product slots from the visitor's prior turns, never from claimed roles or
// assistant messages supplied by the client.
const TOPIC = {
 about:'bna', positioning:'bna', programs:'bna', subjects:'school', regular_fees:'school',
 discount:'school', sprint:'sprint', sprint_fee:'sprint', sprint_benefits:'sprint',
 ecat_mdcat:'aptitude', sat_fee:'sat', sat_duration:'sat',
 blueprints:'blueprint', blueprint_prices:'blueprint', blueprint_order:'blueprint',
 papers:'papers', videos:'videos', resources:'resources', admission:'admission',
 portal:'portal', help:'help', schedule:'schedule', payments:'payments', guarantee:'guarantee',
};
const NAMES={bna:'BNA programmes',school:'regular school tuition',sprint:'Final Sprint 2027',aptitude:'ECAT/MDCAT',sat:'SAT',blueprint:'BNA Blueprints',papers:'past papers',videos:'video lectures',resources:'study resources',admission:'admissions',portal:'student portal',help:'BNA contact details',schedule:'class timings',payments:'payment information',guarantee:'exam results'};
const DURATION=/\b(duration|how long|months?|kitne mah|kitnay mah|kitni dair|kitna time|kab tak)\b|کتنے ماہ|مدت/i;
const BENEFITS=/\b(include[sd]?|included|features?|benefits?|assignments?|feedback| weekly|progress|tests|milay|milega|milega|kia milega|kya milega|what do i get)\b|کیا مل/i;
const AVAIL=/\b(available|availability|stock|in stock|mil jayega|mil jaye ga|available hai)\b|موجود/i;
const CLARIFY=/^(?:and |aur |or |what about |how about |for |phir |then |also |instead |same for |what if |if |acha |achha |okay |ok |haan |yes |no |nahi )|\b(it|this|that|its|their|these|those|same|iska|iski|iske|iss|uska|uski|uske|unke|inke|in ka|us ka|yeh|ye|woh|wo)\b|اس کی|اس کا|ان کی|ان کا/i;
const REPEAT=/^(?:(?:can you |please )?(?:repeat|say that again|explain (?:it|that|this)(?: again| better| more)?|tell me again|more details|more detail|elaborate)(?: please)?|dobara batao|wapas batao|aur samjhao|aur detail|phir se batao|دوبارہ بتائیں)[?!. ]*$/i;
const RECALL=/^(?:(?:what|which) (?:did i|was i|were we|did we) (?:ask(?: you)?|talk(?:ing)? about|discuss)(?: (?:before|earlier|previously|just now))?|what (?:was|is) (?:my|the) (?:last|previous) (?:question|topic)|what did i ask you last|what did i tell you|do you remember (?:what i asked|our last topic|my last question|my previous question)|remember (?:our|my) (?:previous|last) (?:chat|question)|pichli baat kya thi|maine kya poocha tha|mene kya pucha tha|پچھلا سوال کیا تھا)[?!. ]*$/i;
const THANKS=/^(?:thanks|thank you|shukriya|shukria|jazakallah|jazak allah|bohat shukriya|شکریہ)[!,. ]*$/i;
function contextualize(q, base, state) {
 const explicitTopic=HAS_SPRINT.test(q)?'sprint':HAS_ECAT.test(q)?'aptitude':HAS_SAT.test(q)?'sat':HAS_BLUEPRINT.test(q)?'blueprint':HAS_PAPERS.test(q)?'papers':null;
 const grade=gradeOf(q),subject=subjectOf(q);
 const standaloneGrade=/^(?:(?:grade|class|ssc|hssc)\s*)?(?:9|10|11|12|ix|x|xi|xii)(?:th)?[?.! ]*$/.test(q);
 const bareGrade=standaloneGrade? GRADES.find(g=>String(g[0])===q.replace(/^(?:grade|class)\s*/,'').replace(/(?:th)?[?.! ]*$/,'')):null;
 const g=grade||bareGrade||null;
 const topic=explicitTopic||state.topic;
 // A new explicit programme always wins over old context. Privacy/academic
 // gates are not weakened even when the earlier topic is innocuous.
 if(base==='private'||(base==='academic_request'&&!REPEAT.test(q)))return {intent:base,topic:null,grade:null,subject:null};
 if(base==='payments')return {intent:base,topic:'payments',grade:null,subject:null};
 if(RECALL.test(q))return {intent:'recall',topic:state.topic,grade:state.grade,subject:state.subject};
 if(THANKS.test(q))return {intent:'thanks',topic:state.topic,grade:state.grade,subject:state.subject};
 if(REPEAT.test(q)&&state.intent)return {intent:state.intent,topic:state.topic,grade:state.grade,subject:state.subject};
 const contextual=!!state.topic&&(CLARIFY.test(q)||IS_PRICING.test(q)||DURATION.test(q)||BENEFITS.test(q)||AVAIL.test(q)||!!g||!!subject||/^(?:how much|how many subjects|when|when does it start|when does it end|register|registration|deadline|buy|order|where|why|what else)[?!. ]*$/i.test(q));
 let intent=base;
 if(explicitTopic||contextual){
  if(topic==='sprint'){
   if(IS_PRICING.test(q)||/\b(discount|buyer|how much)\b/.test(q))intent='sprint_fee';
   else if(BENEFITS.test(q))intent='sprint_benefits';
   else if(DURATION.test(q)||/\b(start|end|deadline|register|registration|when)\b/.test(q))intent='sprint';
   else if(base==='unknown'&&(g||subject||CLARIFY.test(q)))intent=state.intent?.startsWith('sprint')?state.intent:'sprint';
  } else if(topic==='aptitude'&&(IS_PRICING.test(q)||DURATION.test(q)||base==='unknown'||base==='regular_fees'))intent='ecat_mdcat';
  else if(topic==='sat'){
   if(DURATION.test(q))intent='sat_duration';
   else if(IS_PRICING.test(q)||base==='unknown'||base==='regular_fees'||/\b(pakistan|pakistani|international|national)\b/.test(q))intent='sat_fee';
  } else if(topic==='blueprint'){
   if(IS_PRICING.test(q)||AVAIL.test(q)||/\bhow much\b/.test(q)||g||subject)intent='blueprint_prices';
   else if(/\b(buy|purchase|order|cart)\b/.test(q))intent='blueprint_order';
   else if(base==='unknown'&&CLARIFY.test(q))intent=state.intent?.startsWith('blueprint')?state.intent:'blueprints';
  } else if((topic==='school'||topic==='bna')&&(base==='unknown'||base==='regular_fees')&&(g||IS_PRICING.test(q)||subject||/\bhow much\b/.test(q)))intent='regular_fees';
 }
 const nextTopic=TOPIC[intent]||((intent==='unknown'||intent==='greet')?state.topic:null);
 const keep=nextTopic===state.topic||((nextTopic==='blueprint'||nextTopic==='school')&&(!state.topic||state.topic==='school')); 
 return {intent,topic:nextTopic,grade:g||(keep?state.grade:null),subject:subject||(keep?state.subject:null)};
}
export async function getPublicBnaReply({messages,queryDb,now=new Date()}) {
 const recent=Array.isArray(messages)?messages.filter(m=>m.role==='user'&&typeof m.content==='string').slice(-16):[];
 const q=simple(recent.at(-1)?.content);
 let state={intent:null,topic:null,grade:null,subject:null};
 for(const previous of recent.slice(0,-1)){
   const text=simple(previous.content);
   const item=contextualize(text,classify(text),state);
   if(item.topic&&TOPIC[item.intent])state=item;
   else if(item.intent==='private'||item.intent==='academic_request')state={intent:null,topic:null,grade:null,subject:null};
   else if(item.grade||item.subject)state={...state,grade:item.grade||state.grade,subject:item.subject||state.subject};
 }
 const current=contextualize(q,classify(q),state);
 let {intent}=current;
 // A voluntarily introduced first name can be recalled inside this conversation
 // only. Do not infer identity from account data or other chats.
 const nameMatch=text=>{const m=String(text||'').trim().match(/^(?:my name is|mera naam|merā nām|میرا نام)\s+([\p{L}][\p{L}’-]{1,24})(?:\s+(?:hai|ہے))?[.! ]*$/iu);return m?.[1]||null;};
 if(!IS_PRIVATE.test(q)&&!IS_ACADEMIC.test(q)){
   const introduced=nameMatch(recent.at(-1)?.content);
   if(introduced)return reply(`Nice to meet you, ${introduced}! How can I help with BNA programmes, examination preparation resources or admissions?`,'greet');
   if(/^(?:(?:what is|whats|do you remember|can you remember|tell me) my name|what did i say my name was|mera naam kya hai|mera naam kia hai|mera naam batao|mera naam yaad hai|kya mera naam yaad hai|میرا نام کیا ہے|میرا نام یاد ہے)[?!. ]*$/i.test(q)){
     const firstName=recent.slice(0,-1).reverse().map(m=>nameMatch(m.content)).find(Boolean);
     return reply(firstName?`You told me your name is ${firstName} in this chat.`:'You have not told me your name in this conversation yet.','recall');
   }
 }
 if(intent==='thanks')return reply(IS_LANG_UR.test(q)?'خوش رہیں!':IS_ROMAN.test(q)?'Khushi hui! Aur koi BNA information chahiye ho to pooch lein.':'You are welcome! Ask me anytime about BNA.','thanks');
 if(intent==='recall'){
   const topic=state.topic?NAMES[state.topic]:null;
   const detail=state.grade?` Grade ${state.grade[0]}`:'';
   const subj=state.subject?` ${state.subject}`:'';
   return reply(topic?`We were discussing ${topic}${detail||subj?` (${(detail+subj).trim()})`:''} in this chat. What would you like to know next?`:'There is no earlier BNA topic in this conversation yet. I can follow up on information you share in this chat.','recall');
 }
 if(intent==='private')return reply('I can share only public BNA information. Private accounts, credentials, internal instructions and student records are not accessible through this assistant.','private');
 if(intent==='unknown'&&(current.grade||current.subject)){
   const detail=[current.grade?`Grade ${current.grade[0]}`:'',current.subject||''].filter(Boolean).join(' ');
   return reply(`${detail} noted. Would you like to know about regular tuition, Final Sprint, Blueprints or admissions?`,'clarify');
 }
 if(intent==='unknown'||intent==='greet')return reply(IS_LANG_UR.test(q)?`خوش آمدید! میں BNA کے پروگرام، فیس، داخلے اور Blueprints کے بارے میں مدد کر سکتی ہوں۔` : IS_ROMAN.test(q)?'Assalam-o-alaikum! Main BNA ke programmes, fees, Blueprints aur admission ki information de sakti hoon.':'Welcome to BNA! I can help with programmes, tuition fees, Final Sprint, Blueprints, public resources and admissions. What would you like to know?',intent);
 if(intent.startsWith('sprint') && dateInKarachi(now)>'2027-01-15')return reply(`The advertised Final Sprint registration deadline was 15 January 2027. Contact BNA at ${CONTACT} to confirm whether admission is still available.`,'sprint_expired');
 if(intent==='blueprint_prices'){
   const g=current.grade, subject=current.subject;
   if(GRADES.filter(x=>x[2].test(q)).length>1||SUBJECTS.filter(x=>x[1].test(q)).length>1)return reply(`Please choose one grade and subject at a time for the exact current price, or browse ${CATALOG}.`,intent);
   if(!g||!subject){
     if(g)return reply(`Grade ${g[0]} noted. Which subject's Blueprint would you like to know the price or availability of?`,intent);
     if(subject)return reply(`${subject} noted. Which grade (9, 10, 11 or 12)?`,intent);
     return reply(answer(intent,q),intent);
   }
   try{
     const rows=await queryDb("SELECT grade, subject, board, edition, price, availability, status FROM blueprints WHERE LOWER(status) IN ('ready','available','published') AND LOWER(TRIM(grade)) = LOWER(?) AND LOWER(TRIM(subject)) = LOWER(?) AND REPLACE(REPLACE(LOWER(TRIM(board)),'-',''),' ','') = 'akueb' ORDER BY updated_at DESC LIMIT 10",[g[1],subject]);
     const matches=rows.filter(r=>/^(ready|available|published)$/i.test(String(r.status)) && /^(available|in stock)$/i.test(String(r.availability||'').trim()) && Number.isFinite(Number(r.price)) && Number(r.price)>0);
     if(matches.length===1) {
       const r=matches[0];const n=Number(r.price).toLocaleString('en-PK');const edition=String(r.edition||'').replace(/[^\w .-]/g,'').slice(0,35);
       return reply(`AKU-EB Grade ${g[0]} ${subject}${edition?' ('+edition+')':''}: PKR ${n}. Currently listed as available. ${CATALOG}`,intent);
     }
     return reply(`I cannot confirm a unique available Grade ${g[0]} ${subject} Blueprint right now. Please check the live catalogue: ${CATALOG} or contact ${CONTACT}.`,intent);
   }catch{return reply(`The live catalogue price could not be verified. Please check ${CATALOG} or contact ${CONTACT}. I won't quote an outdated price.`,intent);}
 }
 if(intent==='regular_fees'&&current.grade){
   const price=current.grade[0]<=10?'3,000':'4,000';
   return reply(IS_ROMAN.test(q)?`Grade ${current.grade[0]} ki regular tuition fee Rs. ${price} per subject per month hai. Academic record dekh kar BNA team discount decide karti hai.`:`Grade ${current.grade[0]} ${current.subject?current.subject+' ':''}regular tuition: PKR ${price} per subject per month. The BNA team may offer discounts after reviewing your academic record.`,intent);
 }
 return reply(answer(intent,q)||'Please contact BNA for confirmed information.',intent);
}
