const {transformSync}=require('esbuild'),fs=require('fs'),assert=require('node:assert/strict'),{renderToStaticMarkup}=require('react-dom/server'),React=require('react');
const code=transformSync(fs.readFileSync('src/BNAComponents/LearningEvidenceSummary.jsx','utf8'),{loader:'jsx',jsx:'automatic',format:'cjs'}).code,m={exports:{}};new Function('module','exports','require',code)(m,m.exports,require);const Component=m.exports.default;
function render(s){return renderToStaticMarkup(React.createElement(Component,{progress:{slo:[{sloCode:'S-1',...s}]}}))}
const ambiguous=render({windowStatus:'ambiguous_order',windowDistinctTests:null,aggregatePercent:null,distinctTests:20,historicalAggregatePercent:99,status:'mastered'});
assert.match(ambiguous,/Latest test order ambiguous/);assert.match(ambiguous,/Historical record \(not mastery\)/);assert.doesNotMatch(ambiguous,/null%|Mastery threshold met/);
const complete=render({windowStatus:'complete',windowDistinctTests:10,aggregatePercent:91,distinctTests:12,historicalAggregatePercent:83,status:'mastered'});assert.match(complete,/Mastery threshold met/);assert.match(complete,/Latest 10 verified tests: 91%/);
const exact90=render({windowStatus:'complete',windowDistinctTests:10,aggregatePercent:90,distinctTests:20,historicalAggregatePercent:99,status:'mastered'});assert.doesNotMatch(exact90,/Mastery threshold met/);
const insufficient=render({windowStatus:'insufficient_tests',windowDistinctTests:8,aggregatePercent:99,distinctTests:8,historicalAggregatePercent:99,status:'mastered'});assert.doesNotMatch(insufficient,/Mastery threshold met/);assert.match(insufficient,/Latest 10 verified tests: Not available/);
console.log('PASS rolling mastery renderer: latest ten vs historical, ambiguous/null, <10 and exact90 cannot show mastery.');
