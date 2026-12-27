import test from 'node:test';
import assert from 'node:assert/strict';
import {tailor,processBatch,sampleProfile,sampleJobs} from './engine.mjs';
import {qualifyRequirement} from './semantic-match.mjs';
const profile=(bullets,skills=[])=>({name:'Synthetic Candidate',summary:'',skills,roles:[{title:'QA Tester',company:'Example',bullets}]});
const run=(p,requirements)=>tailor(p,{id:'synthetic',title:'Synthetic job',requirements});
test('preserves existing synthetic baseline exact and approved equivalent matches',()=>{
 const results=processBatch(sampleProfile,sampleJobs);
 assert.deepEqual(results.map(r=>r.requirements.map(x=>x.status)),[['exact','equivalent','exact'],['exact','exact','equivalent'],['not-evidenced','not-evidenced','exact']]);
 assert.equal(results[0].replacements.length>0,true);
});
test('explicit denial, observation and future activity do not count as qualifications',()=>{
 const r=run(profile(['Observed user acceptance testing; did not execute it','No Python experience; completed SQL validation','Planned regression testing for next quarter; execution not started']),['UAT','Python','regression tests','SQL']);
 assert.deepEqual(r.requirements.map(x=>x.status),['not-evidenced','not-evidenced','not-evidenced','exact']);
 assert.equal(r.replacements.length,0);
 assert.equal(r.requirements[0].uncertain.length,1);
 assert.equal(r.requirements[3].evidence.length,1);
});
test('missing evidence is unknown and can be clarified, not invented',()=>{
 const p=profile(['Executed SQL validation.']);
 assert.equal(run(p,['Python']).requirements[0].status,'not-evidenced');
 assert.equal(run({...p,skills:['Python']},['Python']).requirements[0].status,'exact');
});
test('conflicting skill and denial remain unknown',()=>{
 const r=run(profile(['No Python experience.'],['Python']),['Python']);
 assert.equal(r.requirements[0].status,'not-evidenced');
 assert.equal(r.requirements[0].evidence.length,0);
 assert.ok(r.requirements[0].uncertain.length>=2);
});
test('semantic equivalence is not substring matching',()=>{
 const r=run(profile(['Performed regression testing.','Documented defects through defect reporting.']),['regression tests','bug reporting','Java']);
 assert.deepEqual(r.requirements.map(x=>x.status),['equivalent','equivalent','not-evidenced']);
 assert.equal(r.replacements.length,2);
});
test('skill-only assertion and unrelated terminology',()=>{
 const r=run(profile(['Reviewed UAT documentation.'],['JavaScript']),['Java','UAT']);
 assert.deepEqual(r.requirements.map(x=>x.status),['not-evidenced','not-evidenced']);
});
test('unchanged original job inputs preserve profile evidence and chronology',()=>{
 const p=profile(['No Python experience; completed SQL validation.','Performed user acceptance testing.']);
 const before=JSON.stringify(p);
 const r=run(p,['Python','SQL','UAT']);
 assert.equal(JSON.stringify(p),before);
 assert.ok(r.tailoredText.includes('No Python experience'));
 assert.ok(r.tailoredText.includes('Performed UAT'));
});

test('legacy prioritization preserves expected first bullet and export guard',()=>{const r=processBatch(sampleProfile,sampleJobs);assert.ok(r[1].profile.roles[0].bullets[0].text.includes('SQL'));assert.ok(r[0].profile.roles[0].bullets[0].text.includes('manual testing'));assert.deepEqual(r[2].missing,['Selenium','Python']);assert.throws(()=>processBatch(sampleProfile,[]),/Select/);assert.throws(()=>processBatch(sampleProfile,[sampleJobs[0],sampleJobs[0]]),/distinct/);});
