import assert from 'node:assert/strict';
import { fetchHimalayasSearch, normalizeHimalayasPage, checkHimalayasOpen } from './providers/himalayas.mjs';
const seen=new Set(); let valid=0, six=0, checked=0; const summaries=[];
for(let page=1;page<=2;page++){
 const raw=await fetchHimalayasSearch({country:'US',sort:'salaryDesc',page},{signal:AbortSignal.timeout(15000)});
 const normalized=normalizeHimalayasPage(raw,{seen});
 assert.ok(Array.isArray(raw.jobs)&&raw.jobs.length>0,'provider returned no jobs');
 valid+=normalized.jobs.length; six+=normalized.jobs.filter(j=>j.sixFigureAnnualUSD).length;
 assert.ok(normalized.jobs.every(j=>j.usEligibility==='country_included'),'US filter yielded non-US or unknown country eligibility');
 for(const j of normalized.jobs){
  assert.equal(j.applyUrl,raw.jobs.find(x=>'himalayas:'+x.guid===j.id).applicationLink);
  assert.equal(j.stateEligibility,'unverified');
 }
 summaries.push({page,rows:raw.jobs.length,valid:normalized.jobs.length,sixFigureAnnualUSD:normalized.jobs.filter(j=>j.sixFigureAnnualUSD).length,rejected:normalized.rejected,total:normalized.providerReportedTotal});
 if(page===1 && normalized.jobs.length){
  const status=await checkHimalayasOpen(normalized.jobs[0].sourceUrl,{signal:AbortSignal.timeout(15000)});
  assert.ok(['open','closed','not_found'].includes(status.status));checked++;
  console.log('Individual status endpoint result:',status.status);
 }
}
assert.ok(valid>0&&seen.size===valid);assert.equal(checked,1);
console.log(JSON.stringify({result:'PASS',validUnique:valid,sixFigureAnnualUSD:six,checked,summary:summaries},null,2));
