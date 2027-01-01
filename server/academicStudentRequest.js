// Deterministic, deliberately narrow request recognition. No content generation or model calls.
const chapters=[
 ['Sets Theory',/\bsets?(?:\s+theory)?\b/i],
 ['Real Numbers',/\breal\s+numbers?\b/i],
 ['Logarithms',/\blog(?:arithms?)?\b/i],
 ['Algebraic Manipulation',/\balgebraic\s+manipulation\b/i],
 ['Factorisation',/\bfactori[sz]ation\b/i],
 ['Linear Equations and Inequalities',/\blinear\s+(?:equations?(?:\s+and\s+inequalities)?|inequalities)\b/i],
 ['Introduction to Trigonometry',/\b(?:introduction\s+to\s+)?trigonometry\b/i],
 ['Introduction to Coordinate Geometry',/\b(?:introduction\s+to\s+)?coordinate\s+geometry\b/i],
 ['Functions and Graphs',/\b(?:functions?\s+and\s+graphs?|functions?|graphs?)\b/i],
 ['Vectors',/\bvectors?\b/i],
 ['Loci',/\b(?:loci|locus)\b/i],
 ['Similar Figures',/\bsimilar\s+(?:figures?|triangles?)\b/i],
 ['Geometrical Properties of Regular Polygons',/\b(?:geometrical\s+properties\s+of\s+)?(?:regular\s+)?polygons?\b/i],
];
const NEGATED=/\b(?:do\s+not|don't|dont|never|not|no|without|avoid|stop|cancel|mat|nahi|nahin|nhi|nai|na|nhin)\b/i;
const QUALIFIER=/\b(?:q\s*\.?\s*(?:no\.?\s*)?#?\s*\d+|question\s*(?:no\.?|number|#)?\s*\d+|\d+(?:st|nd|rd|th)\s+question|paper\s+(?:i{1,2}|one|two|[12]))\b/i;
const DIRECT_EN= /^(?:(?:please|kindly)\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:show|give|find|retrieve|display|send|bring|pull\s+up|fetch)\b|^(?:(?:please|kindly)\s+)?i\s+(?:want|would\s+like|need)\b/i;
const DIRECT_UR=/\b(?:dikhao|dikha(?:\s+(?:do|dein|den|dijiye))?|dikhaye(?:n)?|dikhayen|dikhaiye|bhejo|bhej\s+(?:do|dein|den)|nikalo|nikal\s+(?:do|dein|den)|de\s+(?:do|dein|den)|batao|show\s+karo|do|chahiye|chahye)\s*(?:please|plz)?$/i;
// Only known request grammar may remain after the chapter and year are removed. Thus
// a conversational mention, historical statement or reported request is not a command.
const requestWords=new Set(('please kindly can could would will you i want need like show give find retrieve display send bring pull up fetch me us a an the one from of on in for about topic chapter question questions mcq mcqs crq crqs erq erqs problem practice annual original official past paper board exam examination ka ki ke k wala wali walay wale mujhe mujhay mujhai muje zara abhi jo hai hain mai mein me se say sai par per ko sawal sawaal masla dikhao dikha dikhaye dikhayen dikhaiye dijiye dein den do bhejo bhej nikalo nikal de batao show karo chahiye chahye plz').split(' '));
export function parsePracticeRequest(text){
 if(typeof text!=='string'||text.length>240)return null;
 let t=text.normalize('NFC').replace(/[’‘]/g,"'").trim();
 // Deliberately limited Urdu-script grammar: affirmative explicit request only,
 // supported Sets chapter, optional exact year and question/MCQ/CRQ. No general translation.
 const urdu=/^(?:مجھے\s+)?(?:([۰-۹٠-٩0-9]{4})\s+(?:کا|کے|کی)\s+)?(?:سیٹس|سیٹ\s+تھیوری)\s+(?:کا|کے|کی)\s+(?:([۰-۹٠-٩0-9]{4})\s+(?:والا|والی)\s+)?(سوال|ایم\s*سی\s*کیو|سی\s*آر\s*کیو)\s+(?:دکھاؤ|دکھائیں|دکھا\s+دو|بتاؤ)[؟?]?$/u.exec(t);
 if(urdu){
  if(urdu[1]&&urdu[2])return null;
  const year=(urdu[1]||urdu[2]||'').replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=0x6f0?0x6f0:0x660)));
  const kind=urdu[3].startsWith('ایم')?'mcq':urdu[3].startsWith('سی')?'crq':'question';
  t='Sets '+year+' ka '+kind+' dikhao';
 }

 if(!t||NEGATED.test(t)||QUALIFIER.test(t)||/["“”‘”;:\n]/u.test(t))return null;
 const found=chapters.filter(([,rx])=>rx.test(t));
 const years=[...new Set(t.match(/\b20\d{2}\b/g)||[])];
 if(found.length!==1||years.length>1)return null;
 const [chapter,rx]=found[0];
 let rest=t.replace(rx,' ');
 if(years.length)rest=rest.replace(new RegExp('\\b'+years[0]+'\\b','g'),' ');
 rest=rest.toLowerCase().replace(/[?!.,]+$/g,'').replace(/\s+/g,' ').trim();
 // Bare chapter/year tokens are a deliberate short lookup such as "2025 Sets".
 // A bare topic alone is accepted as a deliberate exact topic lookup, not a greeting.
 if(rest&&!DIRECT_EN.test(rest)&&(!DIRECT_UR.test(rest)||/\b(?:i|you|us|we|will|can|could|would)\b/i.test(rest)))return null;
 if(/\b(?:batao|show\s+karo)\b/i.test(rest)&&!/\b(?:questions?|mcqs?|crqs?|erqs?|sawal|sawaal|problem)\b/i.test(rest))return null;
 if(rest&&(!/^[a-z ]+$/i.test(rest)||rest.split(' ').some(w=>!requestWords.has(w))))return null;
 const kinds=[...new Set((rest.match(/\b(?:mcq|crq|erq)s?\b/g)||[]).map(k=>k.replace(/s$/,'')))];
 if(kinds.length>1)return null;
 return {chapter,year:years[0]||null,kind:kinds[0]||null,officialOnly:/\b(?:annual|official|original|past\s+paper|board\s+paper)\b/i.test(t)};
}
