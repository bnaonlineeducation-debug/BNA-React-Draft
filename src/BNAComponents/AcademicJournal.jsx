import {useState,useEffect,useRef} from 'react';
import {formatSessionIdentity} from '../utils/bnaAiIdentity';
import '../styles/AcademicJournal.css';

const nav=[['overview','Today'],['courses','Courses'],['assessments','Assessments'],['resources','Resources'],['progress','Progress'],['mentor','BNA AI Mentor']];
const parentTab=t=>({assignments:'assessments',quizzes:'assessments',materials:'resources',reports:'progress',attendance:'progress',academic:'mentor',aptitude:'mentor'}[t]||t);
export function JournalHeader({session,activeTab,onNavigate,onSignOut}){
 const [menu,setMenu]=useState(false),[account,setAccount]=useState(false);
 const menuButton=useRef(null),accountButton=useRef(null),menuRef=useRef(null),accountRef=useRef(null);
 useEffect(()=>{if(menu)menuRef.current?.querySelector('button')?.focus();if(account)accountRef.current?.querySelector('button')?.focus();const key=e=>{if(e.key==='Escape'){if(menu){setMenu(false);menuButton.current?.focus()}if(account){setAccount(false);accountButton.current?.focus()}}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[menu,account]);
 const identity=formatSessionIdentity(session),name=identity.displayName||'Student',initials=name==='Student'?'ST':Array.from(name)[0]?.toUpperCase()||'S';
 function go(tab){setMenu(false);setAccount(false);onNavigate(tab)}
 return <header className="aj-header">
  <button className="aj-brand" aria-label="BNA student portal home" onClick={()=>go('overview')}><span>BNA</span><b>EDUCATION</b></button>
  <nav className="aj-nav" aria-label="Academic Journal navigation">{nav.map(([id,label])=><button key={id} aria-current={parentTab(activeTab)===id?'page':undefined} className={parentTab(activeTab)===id?'is-active':''} onClick={()=>go(id)}>{label}</button>)}</nav>
  <div className="aj-header-controls"><button className="aj-hamburger" ref={menuButton} aria-controls="aj-mobile-menu" aria-label="Open portal menu" aria-expanded={menu} onClick={()=>{setMenu(x=>!x);setAccount(false)}}><svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h22M3 14h22M3 22h22"/></svg></button>
   <button className="aj-profile" ref={accountButton} aria-controls="aj-account-menu" aria-label="Student account menu" aria-expanded={account} onClick={()=>{setAccount(x=>!x);setMenu(false)}}><span className="aj-initial">{initials}</span><span>{name}</span><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m4 7 6 6 6-6"/></svg></button></div>
  {menu&&<nav className="aj-menu" id="aj-mobile-menu" ref={menuRef} aria-label="Mobile portal menu">{nav.map(([id,label])=><button key={id} aria-current={parentTab(activeTab)===id?'page':undefined} onClick={()=>go(id)}>{label}</button>)}</nav>}
  {account&&<div className="aj-account-menu" id="aj-account-menu" ref={accountRef}><small>Signed in · {name}</small><button onClick={()=>{setAccount(false);onSignOut()}}>Sign out</button></div>}
 </header>
}
export function JournalIcon({subject='',kind=''}){
 const s=String(subject).toLowerCase();
 let art;
 if(kind==='video')art=<><rect x="4" y="7" width="32" height="26" rx="3"/><path d="m16 13 12 7-12 7z"/></>;
 else if(kind==='file')art=<><rect x="7" y="4" width="26" height="32" rx="2"/><path d="M13 12h14m-14 8h14m-14 8h14"/></>;
 else if(/math/.test(s))art=<><rect x="5" y="5" width="30" height="30" rx="4"/><path d="M10 13h9m-4.5-4v8m8-4h9M11 25l7 7m0-7-7 7m12-5h8m-8 4h8"/></>;
 else if(/phys/.test(s))art=<><ellipse cx="20" cy="20" rx="7" ry="18"/><ellipse cx="20" cy="20" rx="7" ry="18" transform="rotate(60 20 20)"/><ellipse cx="20" cy="20" rx="7" ry="18" transform="rotate(-60 20 20)"/><circle cx="20" cy="20" r="2"/></>;
 else if(/chem/.test(s))art=<><path d="M15 4h10m-8 0v12L6 33q-1.5 3 2 3h24q3.5 0 2-3L23 16V4M12 28h16"/><circle cx="23" cy="31" r="1"/></>;
 else if(/bio/.test(s))art=<><path d="M8 30C6 9 27 5 33 5c2 20-10 31-25 25ZM8 30 28 10M17 21l-1-10m5 6 9 1"/></>;
 else if(/computer|cs|ict/.test(s))art=<><rect x="4" y="6" width="32" height="24" rx="2"/><path d="M12 35h16m-8-5v5M12 15l-4 4 4 4m16-8 4 4-4 4m-5-9-6 12"/></>;
 else art=<><path d="M20 9c-4-5-11-7-17-4v27c7-2 13 0 17 4 4-4 10-6 17-4V5c-6-3-13-1-17 4Zm0 0v27"/></>;
 return <svg className="aj-icon" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{art}</svg>
}
const pkDate=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dateOnly=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d/.test(x)?x.slice(0,10):null;
const createdDay=x=>{if(!x)return null;const d=new Date(x);return Number.isNaN(d.getTime())?dateOnly(x):new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)};
const labelDate=x=>dateOnly(x)?new Date(dateOnly(x)+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'Asia/Karachi'}):'No due date';
const distinct=a=>[...new Set(a.filter(Boolean))];
const activeClasses=d=>Array.isArray(d?.classes)?d.classes.filter(c=>c.class_code&&c.status!=='archived'):[];
const subjectFor=(c,t)=>t.subject||c.find(x=>x.class_code===t.class_code)?.subject||'Assigned subject';
function normalizedTasks(d,classes){
 const allowed=new Set(classes.map(c=>c.class_code));
 const assignments=(d.assignments||[]).filter(a=>allowed.has(a.class_code)&&!a.archived).map(a=>({...a,type:'assignment',subject:subjectFor(classes,a),done:!!a.submitted_at,status:a.submitted_at?(a.returned_marks!=null?'Returned':'Submitted'):'Pending'}));
 const quizzes=(d.quizzes||[]).filter(q=>allowed.has(q.class_code)&&q.status!=='archived'&&!q.archived&&q.is_active!==false).map(q=>{
  const attempts=(d.quizAttempts||[]).filter(a=>String(a.quiz_id)===String(q.id)&&a.class_code===q.class_code);
  const done=attempts.some(a=>a.status==='completed'&&!a.tab_switch_violated);
  return {...q,type:'quiz',subject:subjectFor(classes,q),done,status:done?'Completed':attempts.length?'Attempt recorded':'Pending'}
 });
 return [...assignments,...quizzes].sort((a,b)=>String(a.due_date||'9999').localeCompare(String(b.due_date||'9999'))||classes.findIndex(c=>c.class_code===a.class_code)-classes.findIndex(c=>c.class_code===b.class_code));
}
export function JournalHero({title,subtitle,day,children}){const d=day?new Date(day+'T12:00:00Z'):null;return <div className={'aj-hero '+(day?'aj-hero-date':'')}>
 {d&&<div className="aj-date-block"><strong>{d.toLocaleDateString('en-GB',{day:'2-digit',timeZone:'Asia/Karachi'})}</strong><span>{d.toLocaleDateString('en-GB',{month:'short',timeZone:'Asia/Karachi'}).toUpperCase()}</span><i/><small>{d.toLocaleDateString('en-GB',{weekday:'long',timeZone:'Asia/Karachi'}).toUpperCase()}</small></div>}
 <div className="aj-hero-body"><span className="aj-stamp">THE ACADEMIC JOURNAL</span>{d&&<div className="aj-date-mobile">{d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Karachi'}).toUpperCase()}</div>}<h1>{title}</h1><p>{subtitle}</p>{children}</div>
 </div>}
export function JournalAction({children,onClick,disabled=false,secondary=false}){return <button className={'aj-action '+(secondary?'aj-action-secondary':'')} onClick={onClick} disabled={disabled}>{children}</button>}
export function JournalSide({view,title,items=[],children}){return <aside className="aj-side"><small>THE ACADEMIC JOURNAL{view?' / '+view.toUpperCase():''}</small><h2>{title}</h2><div className="aj-side-rule"/>{items.map((it,i)=><div className="aj-side-item" key={i}><h3>{it.title}</h3>{it.detail&&<p>{it.detail}</p>}{it.action&&<button className="aj-side-link" onClick={it.action}>{it.actionLabel||'Review'}</button>}</div>)}{children}</aside>}
function Row({subject,title,detail,meta,onClick,action='Open',kind,disabled=false}){return <article className="aj-row"><JournalIcon subject={subject} kind={kind}/><div className="aj-row-title"><h3>{title}</h3>{detail&&<p>{detail}</p>}</div><div className="aj-row-meta">{meta}</div>{onClick?<JournalAction onClick={onClick} disabled={disabled}>{action}</JournalAction>:null}</article>}
function Heading({title,count}){return <div className="aj-section-heading"><h2>{title}</h2>{count&&<span>{count}</span>}</div>}
function Empty({text,action,label}){return <div className="aj-empty"><p>{text}</p>{action&&<JournalAction onClick={action}>{label}</JournalAction>}</div>}
const materialGroup=m=>{const t=String([m.material_type,m.title,m.file_name,m.resource_url].filter(Boolean).join(' ')).toLowerCase();return /record|lecture|video|youtube|mp4|webm/.test(t)?'video':/blueprint|past.paper|past paper|question.bank/.test(t)?'blueprint':/note|pdf|doc|sheet|slide|ppt/.test(t)?'note':'other'};
const groupMeta={video:['Recorded lectures','Video lessons'],note:['Study notes','Documents'],blueprint:['Blueprints & past papers','Question bank'],other:['Other class resources','Teacher-shared material']};
function safeScore(rows){const valid=rows.filter(m=>Number.isFinite(Number(m.obtained_marks))&&m.obtained_marks!=null&&Number(m.total_marks)>0&&Number(m.obtained_marks)>=0&&Number(m.obtained_marks)<=Number(m.total_marks));const total=valid.reduce((s,m)=>s+Number(m.total_marks),0);return {score:total?Math.round(100*valid.reduce((s,m)=>s+Number(m.obtained_marks),0)/total):null,count:valid.length}}
function attendanceScore(rows){const valid=rows.filter(a=>['present','late','absent'].includes(a.status));return valid.length?Math.round(100*(valid.filter(a=>a.status==='present').length+valid.filter(a=>a.status==='late').length*.5)/valid.length):null}
export default function AcademicJournal({view,dashboard,verified,loading,error,onNavigate,onTask,onCourse,onMaterials,onProgress,children,aptitudeAvailable=false,practiceAvailable=false}){
 const [resourceGroup,setResourceGroup]=useState('');
 const classes=verified?activeClasses(dashboard):[],allowed=new Set(classes.map(c=>c.class_code)),tasks=verified?normalizedTasks(dashboard,classes):[],day=pkDate();
 const todayTasks=tasks.filter(t=>dateOnly(t.due_date)===day||createdDay(t.created_at)===day),done=todayTasks.filter(t=>t.done).length,subjects=distinct(todayTasks.map(t=>t.subject));
 const materials=verified?(dashboard.materials||[]).filter(m=>allowed.has(m.class_code)):[],marks=verified?(dashboard.marks||[]).filter(m=>allowed.has(m.class_code)&&String(m.source_type||'test').toLowerCase()==='test'):[],attendance=verified?(dashboard.attendance||[]).filter(m=>allowed.has(m.class_code)):[];
 const emptyMessage=loading?'Checking your enrolled classes and assigned work…':error?'Your authenticated class data could not be loaded. No sample records are shown.':null;
 const navigate=onNavigate;
 const taskRow=t=><Row key={t.type+':'+t.id} subject={t.subject} title={t.subject} detail={t.title} meta={<><b>{t.type==='quiz'?'Quiz / test':'Practice assignment'}</b><small>{t.done?t.status:('Due '+labelDate(t.due_date))}</small></>} onClick={()=>onTask(t)} action={t.done?'Details':t.type==='quiz'?'Start':'Open'}/>;
 let main,side;
 if(view==='overview'){
  main=<><JournalHero title="A focused day begins." subtitle="Your teacher-prepared learning agenda" day={day}>
   {todayTasks.length>0&&<div className="aj-timeline"><div className="aj-timeline-track">{subjects.map(s=><div key={s} className={todayTasks.filter(t=>t.subject===s).every(t=>t.done)?'is-done':''}><i/><span>{s}</span></div>)}</div><span className="aj-timeline-count">{done} of {todayTasks.length} complete</span></div>}
  </JournalHero><div className="aj-today-list">{emptyMessage?<Empty text={emptyMessage}/>:todayTasks.length?todayTasks.map(taskRow):<Empty text="No published assignment or quiz is scheduled for today. You can review your enrolled courses or existing assessments." action={()=>navigate('assessments')} label="View assessments"/>}</div></>;
  side=<JournalSide title="Today’s Focus" items={subjects.map(s=>({title:s,detail:todayTasks.filter(t=>t.subject===s).length+' assigned task(s) · '+todayTasks.filter(t=>t.subject===s&&t.done).length+' complete',action:()=>navigate('assessments'),actionLabel:'Review'}))}>{!subjects.length&&<p className="aj-side-empty">No teacher-assigned focus tasks are available for today.</p>}{aptitudeAvailable&&<button className="aj-side-button" onClick={()=>navigate('aptitude')}>Open ECAT / MDCAT daily plan</button>}<button className="aj-side-button" onClick={()=>navigate('mentor')}>✧ &nbsp; Ask BNA AI</button></JournalSide>;
 }else if(view==='courses'){
  main=<><JournalHero title="Your studies, in focus." subtitle="A clear path through every enrolled subject."/><Heading title="Enrolled subjects" count={classes.length+' COURSES'}/>{emptyMessage?<Empty text={emptyMessage}/>:classes.length?classes.map(c=><Row key={c.class_code} subject={c.subject} title={c.subject||c.title} detail={[c.grade,c.title&&c.title!==c.subject?c.title:null].filter(Boolean).join(' · ')} meta={<><b>Continue learning</b><small>{materials.filter(m=>m.class_code===c.class_code).length} shared resource(s)</small></>} onClick={()=>onCourse(c)} action="Open"/>):<Empty text="No enrolled subjects are available yet."/>}</>;
  side=<JournalSide view="Courses" title="Learning pathway" items={[{title:'01 · Learn',detail:'Watch the teacher-assigned lesson, when available.'},{title:'02 · Revise',detail:'Review your course’s shared notes.'},{title:'03 · Practise',detail:'Complete your assigned assessment.'}]}><button className="aj-side-button" onClick={()=>navigate('overview')}>View today</button></JournalSide>;
 }else if(view==='assessments'){
  const pending=tasks.filter(t=>!t.done).length;
  main=<><JournalHero title="Make every attempt count." subtitle="Your teacher-assigned practice, quizzes and tests."/><Heading title="Assigned to you" count={pending+' PENDING'}/>{emptyMessage?<Empty text={emptyMessage}/>:tasks.length?tasks.map(taskRow):<Empty text="No published assessments are available for your enrolled subjects."/>}<div className="aj-inline-actions"><JournalAction onClick={()=>navigate('assignments')}>All assignments</JournalAction><JournalAction onClick={()=>navigate('quizzes')}>Quizzes & results</JournalAction></div></>;
  side=<JournalSide view="Assessments" title="Assessment guide" items={[{title:'Before you start',detail:'Review your lesson and notes.'},{title:'After submission',detail:'See actual recorded marks and teacher feedback.'},{title:'Need a question explained?',detail:'Ask BNA AI when the question is eligible for review.'}]}><button className="aj-side-button" onClick={()=>navigate('mentor')}>Ask BNA AI</button></JournalSide>;
 }else if(view==='resources'){
  const grouped=Object.keys(groupMeta).map(k=>({k,items:materials.filter(m=>materialGroup(m)===k)})).filter(x=>x.items.length);
  main=<><JournalHero title="Knowledge at your fingertips." subtitle="Your personal library of teacher-shared academic material."/><Heading title={resourceGroup?groupMeta[resourceGroup][0]:'Your study library'} count="ENROLLED SUBJECTS ONLY"/>
   {emptyMessage?<Empty text={emptyMessage}/>:resourceGroup?<><button className="aj-back" onClick={()=>setResourceGroup('')}>← All resource categories</button>{materials.filter(m=>materialGroup(m)===resourceGroup).map(m=><Row key={m.id} kind={resourceGroup==='video'?'video':'file'} title={m.title||'Shared material'} detail={subjectFor(classes,m)} meta={<><b>{m.material_type||'Teacher resource'}</b><small>{labelDate(m.created_at)}</small></>} onClick={()=>onMaterials(m.class_code,m.title||'')} action="Open"/>)}</>:grouped.length?grouped.map(({k,items})=><Row key={k} kind={k==='video'?'video':'file'} title={groupMeta[k][0]} detail={distinct(items.map(m=>subjectFor(classes,m))).join(' · ')} meta={<><b>{groupMeta[k][1]}</b><small>{items.length} teacher-shared resource(s)</small></>} onClick={()=>setResourceGroup(k)} action="Browse"/>):<Empty text="No study resources have been shared with your enrolled subjects yet."/>}<div className="aj-inline-actions"><JournalAction onClick={()=>onMaterials('all','')}>Search all materials</JournalAction></div></>;
  side=<JournalSide view="Resources" title="Study smarter" items={[{title:'Start with the lesson',detail:'Build conceptual understanding with shared material.'},{title:'Revise with notes',detail:'Return to definitions and examples.'},{title:'Practise with purpose',detail:'Use teacher-assigned practice relevant to your syllabus.'}]}><button className="aj-side-button" onClick={()=>navigate('overview')}>View today</button></JournalSide>;
 }else if(view==='progress'){
  const result=safeScore(marks),att=attendanceScore(attendance);
  main=<><JournalHero title="See how far you’ve come." subtitle="Your learning journey, one outcome at a time."/><div className="aj-metrics"><div><strong>{result.score==null?'—':result.score+'%'}</strong><small>Recorded test average</small></div><div><strong>{att==null?'—':att+'%'}</strong><small>Recorded attendance</small></div><div><strong>{verified?result.count:'—'}</strong><small>Teacher-recorded tests</small></div></div><Heading title="Subject performance" count="RECORDED EVIDENCE"/>{emptyMessage?<Empty text={emptyMessage}/>:classes.length?classes.map(c=>{const r=safeScore(marks.filter(m=>m.class_code===c.class_code));return <Row key={c.class_code} subject={c.subject} title={c.subject||c.title} detail={c.grade||c.title} meta={<><b>{r.score==null?'—':r.score+'%'}</b><small>{r.count?r.count+' recorded test(s)':'No recorded tests yet'}</small></>} onClick={()=>onProgress(c.class_code)} action="Details"/>}):<Empty text="No verified subject performance records available."/>}<div className="aj-inline-actions"><JournalAction onClick={()=>onProgress('all')}>Test reports</JournalAction><JournalAction onClick={()=>navigate('attendance')}>Attendance history</JournalAction></div></>;
  side=<JournalSide view="Progress" title="Your next milestone" items={[{title:'Verified mastery target',detail:'More than 90% across the latest 10 distinct verified tests when enough evidence exists.'},{title:'Your current plan',detail:'Follow assigned learning tasks and request a plan when enabled.'},{title:'Teacher review',detail:'Plans adapt only through teacher approval.'}]}><button className="aj-side-button" onClick={()=>navigate('mentor')}>View learning mentor</button></JournalSide>;
 }else{
  main=<><JournalHero title="Meet your BNA AI mentor." subtitle="Focused academic help, whenever you need it."/><div className="aj-mentor-content">{children}</div>{practiceAvailable&&<div className="aj-inline-actions"><JournalAction onClick={()=>navigate('academic')}>Teacher-reviewed practice</JournalAction></div>}</>;
  side=<JournalSide view="AI Mentor" title="Your learning companion" items={[{title:'Your plan comes first',detail:'Complete your teacher’s assigned learning tasks.'},{title:'Question-specific help',detail:'Understand the method; reviewed answers are shown only when requested and eligible.'},{title:'Ready for tomorrow',detail:'Continue your verified plan the next day.'}]}><button className="aj-side-button" onClick={()=>navigate('overview')}>Return to today</button></JournalSide>;
 }
 return <section className={'aj-layout aj-view-'+view} aria-label={nav.find(([id])=>id===view)?.[1]||'Academic Journal'}><div className="aj-main">{main}</div>{side}</section>
}
export function JournalDetailHeader({activeTab,onNavigate}){const tab=parentTab(activeTab),label=nav.find(([id])=>id===tab)?.[1]||'Journal';return <div className="aj-detail-header"><span className="aj-stamp">THE ACADEMIC JOURNAL</span><button className="aj-back" onClick={()=>onNavigate(tab)}>← Back to {label}</button></div>}
