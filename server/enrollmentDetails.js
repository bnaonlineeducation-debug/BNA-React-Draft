// Private application detail storage is a strict allowlist; never serialize raw request bodies,
// uploaded image bytes, arbitrary keys, or credentials. Existing data is not backfilled here.
const text = (v, max) => String(v ?? '').trim().slice(0, max);
function validateDob(v) {
  const value = text(v, 10);
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || String(v).trim() !== value) throw new Error('Invalid date of birth.');
  const [y,m,d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y,m-1,d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m-1 || dt.getUTCDate() !== d) throw new Error('Invalid date of birth.');
  return value;
}
export const ENROLLMENT_DETAILS_COLUMN = 'enrollment_details_json';
export function buildEnrollmentDetails(body, storedPhotoUrl = '') {
  const gender = text(body.gender, 32).toLowerCase().replace(/\s+/g, '-');
  if (gender && !['male','female','prefer-not-to-say'].includes(gender)) throw new Error('Invalid gender selection.');
  const preferred = text(body.preferredContact,32).toLowerCase();
  const goals = Array.isArray(body.goals) ? body.goals.map(g => text(g,120)).filter(Boolean).slice(0,20) : text(body.goals,2400).split(',').map(g => text(g,120)).filter(Boolean).slice(0,20);
  const protectedPhoto = /^\/api\/admin\/files\/[a-z0-9][a-z0-9-]{0,145}\.(webp|png|jpg)$/i.test(storedPhotoUrl) ? storedPhotoUrl : '';
  return {
    date_of_birth: validateDob(body.dob), gender,
    board:text(body.board,80), ssc_result:text(body.sscResult,80), hssc_result:text(body.hsscResult,80),
    heard_about:text(body.heardAbout,120), guardian_phone:text(body.parentPhone,30),
    city:text(body.contactCity,100), preferred_contact:preferred.includes('whatsapp')?'whatsapp':preferred.includes('phone')?'phone':preferred.includes('email')?'email':'',
    residential_address:text(body.residentialAddress,2000), area_town:text(body.areaTown,120), address_city:text(body.addressCity,100),
    guardian_name:text(body.guardianName,120), guardian_relationship:text(body.guardianRelationship,80),
    guardian_occupation:text(body.guardianOccupation,120), guardian_contact:text(body.guardianContact,30),
    learning_goals:goals.join(', '), declaration_accepted:body.declared === true ? 1 : 0,
    student_photo_path:protectedPhoto,
    // The current UI only transmits filenames for result/ID documents, NOT their contents.
    // Retain name metadata without pretending that a file is stored/uploaded.
    doc_result_name:text(body.docResultName,255), doc_id_name:text(body.docIdName,255),
    student_photo_name:protectedPhoto ? text(body.photoName || body.docPhotoName,255) : '',
  };
}
export const ENROLLMENT_DETAIL_FIELDS = [
  'date_of_birth','gender','board','ssc_result','hssc_result','heard_about','guardian_phone','city',
  'preferred_contact','residential_address','area_town','address_city','guardian_name','guardian_relationship',
  'guardian_occupation','guardian_contact','learning_goals','declaration_accepted','student_photo_path',
  'doc_result_name','doc_id_name','student_photo_name',
];
export const ENROLLMENT_LEGACY_COLUMNS = ['application_no','student_name','father_guardian_name','date_of_birth','gender','current_class','school_college','board','ssc_result','hssc_result','program','subject_selection','heard_about','student_phone','guardian_phone','email','city','preferred_contact','residential_address','area_town','address_city','guardian_name','guardian_relationship','guardian_occupation','guardian_contact','learning_goals','declaration_accepted','student_photo_path',ENROLLMENT_DETAILS_COLUMN,'status'];
export const ENROLLMENT_FRESH_COLUMNS = ['request_ref','full_name','father_guardian_name','email','whatsapp','school_college','grade','program','subjects_json',ENROLLMENT_DETAILS_COLUMN,'status'];
export function readEnrollmentDetails(raw){
  let obj=raw;
  if (typeof raw==='string') {try{obj=JSON.parse(raw)}catch{return {}}}
  if(!obj || typeof obj!=='object' || Array.isArray(obj))return {};
  return Object.fromEntries(ENROLLMENT_DETAIL_FIELDS.filter(k => Object.hasOwn(obj,k)).filter(k => {
    const v=obj[k];
    if (k==='declaration_accepted') return v===0 || v===1;
    if (k==='date_of_birth') return v===null || (typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v));
    if (k==='student_photo_path') return typeof v==='string' && (!v || /^\/api\/admin\/files\/[a-z0-9][a-z0-9-]{0,145}\.(webp|png|jpg)$/i.test(v));
    return typeof v==='string';
  }).map(k => [k,obj[k]]));
}
