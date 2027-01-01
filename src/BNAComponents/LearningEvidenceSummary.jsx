const statusLabels={
 complete:'Latest 10 distinct dated tests',
 insufficient_tests:'Fewer than 10 verified tests',
 missing_date:'Teacher-recorded dates missing',
 ambiguous_order:'Latest test order ambiguous',
 conflicting_evidence:'Conflicting evidence requires review'
};
const safePercent=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100?n+'%':'Unavailable';
export default function LearningEvidenceSummary({progress,teacher=false}){
 const rows=Array.isArray(progress?.slo)?progress.slo:[];
 return <div className={teacher?'tlp-mastery':'sm-mastery'}>
  {!rows.length&&<p>Not enough verified assessment evidence to estimate mastery.</p>}
  {rows.map((s,i)=>{
   const complete=s.windowStatus==='complete'&&s.windowDistinctTests===10&&typeof s.aggregatePercent==='number'&&Number.isFinite(s.aggregatePercent)&&s.aggregatePercent>=0&&s.aggregatePercent<=100;
   return <div key={s.sloCode||i} className={teacher?'tlp-evidence':'sm-plan-session'}>
    <b>{s.sloCode||'Learning outcome'}</b>
    <span>Latest 10 verified tests: {complete?safePercent(s.aggregatePercent):'Not available'}</span>
    <span>{statusLabels[s.windowStatus]||'Evidence under review'}{s.windowDistinctTests!=null?' · '+s.windowDistinctTests+' in current window':''}</span>
    <span>Historical record (not mastery): {s.distinctTests??0} distinct tests · {safePercent(s.historicalAggregatePercent)}</span>
    <strong>{complete?(s.status==='mastered'&&s.aggregatePercent>90?'Mastery threshold met':s.status==='continue_practice'?'Continue practice':'Evidence under review'):'Insufficient current evidence for mastery'}</strong>
   </div>
  })}
  <small>Mastery requires more than 90% across the latest 10 distinct verified, dated tests. Historical results never establish mastery by themselves.</small>
 </div>
}
