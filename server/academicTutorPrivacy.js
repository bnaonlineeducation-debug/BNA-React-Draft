// Local minimization for natural academic language; never send suspected identifying/private text.
// This is deliberately NOT a claim of complete PII detection. No live provider until verified
// consent, data handling and age policy, and (for minors in this pilot) ZDR configuration.
const identityOrPersonal=/(?:\b(?:i['’]m|im|i am|call me|my name|my friend|my teacher(?: is| name)|i study at|i go to|i live|my school|my classmate|my parents?|my family|my brother|my sister|my (?:dad|mom|mother|father)|private reason|because my|meri behen|mera bhai|meri dost|mera dost|mere ghar|mera naam|meri tabiyat|my health|my illness|my diagnosis|medical issue|family problem|contact me|reach me|password|api key|secret key|access token|account id|student id|cnic|passport)\b|میرا نام|میری بہن|میرا بھائی|میرے گھر|میرا دوست|میری دوست|میرے اسکول|میری امی|میرے ابو|میں رہتا|میں رہتی|میری بیماری|میرے والد|میری والدہ|شناختی کارڈ|پاس ورڈ|میرا پتہ|میرا نمبر)/iu;
const academicOrConversation=/(?:\b(?:maths?|mathematics|sets?|venn|number|logarithm|logs?|algebra|factor|linear|equation|inequality|trigonometry|geometry|function|graph|vector|loci|polygon|triangle|formula|fraction|angle|subset|union|intersection|complement|element|solve|explain|understand|understanding|practice|practise|question|answer|solution|hint|step|example|definition|concept|lesson|topic|study|revision|learn|exam|test|quiz|teacher|chapter|help|correct|wrong|why|how|what|which|because|again|another|next|samajh|samjh|samjhao|samjha|smjh|smjhao|sawal|sawaal|jawab|hal|dikhao|batao|mushkil|tareeqa|parhai|parhna|mujhai|mujhe|mujhay|kia|kya|kaise|kyun)\b|ریاضی|سوال|جواب|مشق|حل|سمجھ|بتاؤ|دکھاؤ|کیوں|کیسے|اعداد|سبق|مثال|موضوع|کسر|مساوات|الجبر|امتحان)/iu;
const neutralSmallTalk=/^(?:hi|hello|hey|salam|assalamualaikum|assalamu alaikum|walaikum assalam|thank you|thanks|yes|no|okay|ok|sure|السلام علیکم|وعلیکم السلام|شکریہ|جی|ہاں|نہیں)[.!?،؟\s]*$/iu;
export function providerSafeText(text){
 if(typeof text!=='string'||text.length>1200||/[\p{Cf}\p{Cc}]/u.test(text))return null;
 const cleaned=text.normalize('NFKC').trim();if(!cleaned)return null;
 // Block split telephone/identifier digits even if spaces, punctuation, Arabic digits or dashes separate them.
 const digits=cleaned.replace(/[٠-٩]/g,n=>String(n.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,n=>String(n.charCodeAt(0)-0x6f0));
 if(/(?:\d[\s().+-]*){7,}/u.test(digits)||/@|https?:\/\/|www\.|\b(?:sk|pk)-[a-z0-9_-]{12,}\b/i.test(cleaned))return null;
 if(/\b(?:ill|illness|sick|disease|diagnosis|medical|hospital|medicine|medication|injured|injury|health issue|depress(?:ed|ion)|anxiety|family issue|family problem|domestic|abuse|private matter|personal issue|personal problem|personal reason|divorce|death|died|passed away|bimari|beemar|bimar|tabiyat|dawai|hospital|ghar ka masla|family masla)\b|بیمار|بیماری|طبیعت|ہسپتال|دوا|گھریلو مسئلہ|ذاتی مسئلہ|وفات|انتقال|طلاق/iu.test(cleaned))return null;
 const noAcademicSelf=cleaned.replace(/\b(?:i am|i['’]m|im) (?:confused|not sure|struggling|trying|learning|studying|practising|practicing|working|having trouble|unable)\b/giu,'I need learning help');
 if(identityOrPersonal.test(noAcademicSelf)||/^(?:[\p{Lu}][\p{Ll}]+)\s+(?:wants?|needs?|has|is|lives?|studies|goes)\b/u.test(cleaned)&&!/^I\s/i.test(cleaned))return null;
 if(!academicOrConversation.test(cleaned)&&!neutralSmallTalk.test(cleaned)&&!/^(?:20(?:1[3-9]|2[0-9])|\d{1,2})$/u.test(cleaned))return null;
 return cleaned;
}
export function answerLike(text){return /\b(?:the\s+(?:answer|result)\s+is|correct\s+(?:answer|option|choice)|thus\s+(?:the\s+)?answer|choose\s+option|(?:option\s+)?[A-D]\s+is\s+(?:the\s+)?correct|official answer|answer key)\b|\b(?:answer|solution|question)\s*[:=#]|درست جواب|جواب ہے|صحیح جواب|jawab hai|(?:^|\n)\s*[A-D][).]\s+|^\s*(?:option\s+[A-D]|[A-D]|[a-z]\s*=\s*[-+]?\d+(?:\.\d+)?)\s*[.!]?\s*$/iu.test(text);}
// Compare locally against approved stems. No stem or answer is sent to a model.
const words=s=>[...new Set(String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])];
export function nearApprovedStem(message,stem){const a=words(message),b=words(stem);if(a.length<4||b.length<4)return false;const hit=b.filter(x=>a.includes(x)).length;return hit>=4&&hit/Math.min(a.length,b.length)>=0.8&&hit/Math.max(a.length,b.length)>=0.55;}
