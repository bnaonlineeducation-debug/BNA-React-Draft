import AcademicPractice from './AcademicPractice';
import '../styles/StudentMentor.css';

// This compatibility view calls only the live, existing practice component.
// The fully implemented student tutor/aptitude views remain preserved and
// untouched in staging until their backend is approved for production.
export default function JournalPracticeMentor({session,practiceAvailable,aptitude=false}) {
 return <section className="sm-workspace" aria-label="Learning mentor">
   <aside className="sm-sidebar">
     <div className="sm-brand"><span className="sm-brand-mark">B</span><div><strong>BNA AI</strong><small>LEARNING MENTOR</small></div></div>
     <span className="sm-side-label">YOUR LEARNING SPACE</span>
     <div className="sm-thread-list"><p>Teacher-reviewed practice</p></div>
     <div className="sm-side-bottom"><small>Conversational mentoring and saved chats are not enabled yet.</small></div>
   </aside>
   <div className="sm-main">
     <header className="sm-header"><div><h1>Learning mentor</h1><span>Private academic workspace</span></div><span className={'sm-status '+(practiceAvailable?'is-ready':'')}>{practiceAvailable?'Reviewed practice':'Unavailable'}</span></header>
     <div className="sm-thread">
       {practiceAvailable?<AcademicPractice session={session}/>:<div className="sm-empty"><span className="sm-kicker">YOUR PERSONAL LEARNING SPACE</span><h2>What would you like<br/>to explore today?</h2><p>{aptitude?'The daily aptitude mentor is not enabled yet. Your scheduled assignments and quizzes remain available under Assessments.':'Teacher-reviewed practice is not available for this account yet. Follow the assignments and materials shared by your teacher.'}</p></div>}
     </div>
     {!practiceAvailable&&<footer className="sm-compose-area"><div className="sm-composer"><textarea aria-label="Message BNA Mentor" disabled placeholder="Mentor unavailable" rows={2}/><div><small>Academic support · Reviewed questions on request</small><button type="button" aria-label="Send message" disabled>↑</button></div></div><p className="sm-disclaimer">Conversational AI is not enabled.</p></footer>}
   </div>
 </section>;
}
