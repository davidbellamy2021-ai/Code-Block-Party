import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeHimalayasJob,normalizeHimalayasPage,searchUrl,fetchHimalayasSearch,checkHimalayasOpen,HimalayasError} from './providers/himalayas.mjs';
const NOW=2000000000, guid='https://himalayas.app/companies/sample-co/jobs/example-role';
const fixture={guid,applicationLink:guid+'?utm_source=api&keep=1',title:'Synthetic QA Engineer',companyName:'Sample Co',companySlug:'sample-co',excerpt:'Synthetic test material only.',pubDate:NOW-10,expiryDate:NOW+86400,minSalary:100000,maxSalary:130000,currency:'USD',salaryPeriod:'annual',locationRestrictions:['United States'],employmentType:'Full Time'};
test('maps valid listing, preserves exact source and apply URL',()=>{
 const {job}=normalizeHimalayasJob(fixture,{now:NOW});
 assert.equal(job.id,'himalayas:'+guid);assert.equal(job.applyUrl,fixture.applicationLink);assert.equal(job.sourceUrl,guid);assert.equal(job.usEligibility,'country_included');assert.equal(job.stateEligibility,'unverified');assert.equal(job.sixFigureAnnualUSD,true);assert.equal(job.salary.min,100000);
});
test('reject invalid IDs, blank titles, missing apply links and unsafe schemes',()=>{
 for(const row of [{...fixture,guid:'https://evil.example/companies/x/jobs/y'},{...fixture,title:''},{...fixture,applicationLink:null},{...fixture,applicationLink:'javascript:alert(1)'}]) assert.equal(normalizeHimalayasJob(row,{now:NOW}).job,null);
});
test('expired and unknown expiry rejected, boundary equal to now is expired',()=>{
 for(const date of [NOW-1,NOW]) assert.equal(normalizeHimalayasJob({...fixture,expiryDate:date},{now:NOW}).reason,'expired');
 assert.equal(normalizeHimalayasJob({...fixture,expiryDate:null},{now:NOW}).reason,'unknown_expiry');
});
test('deduplicates within and across pages using stable provider GUID',()=>{
 const seen=new Set(),other={...fixture,guid:guid+'-second',applicationLink:guid+'-second?utm_source=api'};
 const one=normalizeHimalayasPage({jobs:[fixture,fixture],nextCursor:'opaque',totalCount:100},{now:NOW,seen});
 const two=normalizeHimalayasPage({jobs:[fixture,other]},{now:NOW,seen});
 assert.equal(one.jobs.length,1);assert.equal(one.rejected.duplicate,1);assert.equal(one.nextCursor,'opaque');assert.equal(two.jobs.length,1);assert.equal(two.rejected.duplicate,1);assert.equal(seen.size,2);
});
test('malformed response fails instead of silently treating provider error as empty feed',()=>{
 assert.throws(()=>normalizeHimalayasPage({error:'rate limited'}),/jobs array/);
 assert.deepEqual(normalizeHimalayasPage({jobs:[]},{now:NOW}).jobs,[]);
});
test('six figure eligibility strictly annual USD minimum',()=>{
 for(const edit of [{minSalary:99999},{salaryPeriod:'hourly'},{currency:'CAD'},{minSalary:null},{maxSalary:90000},{minSalary:'100000'}]){
  assert.equal(normalizeHimalayasJob({...fixture,...edit},{now:NOW}).job.sixFigureAnnualUSD,false);
 }
 assert.equal(normalizeHimalayasJob({...fixture,minSalary:null,maxSalary:null},{now:NOW}).job.salary,null);
});
test('preserves country restrictions and does not infer unknown US or state eligibility',()=>{
 assert.equal(normalizeHimalayasJob({...fixture,locationRestrictions:['Canada']},{now:NOW}).job.usEligibility,'country_not_listed');
 assert.equal(normalizeHimalayasJob({...fixture,locationRestrictions:[]},{now:NOW}).job.usEligibility,'unknown');
 assert.equal(normalizeHimalayasJob({...fixture,locationRestrictions:['United States','Canada']},{now:NOW}).job.stateEligibility,'unverified');
});
test('search URL is encoded and confined to official endpoint',()=>{
 const u=searchUrl({q:'QA & API',page:2,country:'US',sort:'salaryDesc'});
 assert.equal(u.origin,'https://himalayas.app');assert.equal(u.pathname,'/jobs/api/search');assert.equal(u.searchParams.get('q'),'QA & API');assert.equal(u.searchParams.get('page'),'2');
 assert.throws(()=>searchUrl({country:'US,CA'}));assert.throws(()=>searchUrl({page:0}));
});
test('includes key only in server authorization header and reports rate limiting',async()=>{
 const mock=async(url,init)=>{assert.equal(url.searchParams.get('country'),'US');assert.equal(init.headers.Authorization,'Bearer fake-test-only');assert.ok(!url.href.includes('fake-test-only'));return new Response('rate limited',{status:429,headers:{'retry-after':'60'}})};
 await assert.rejects(fetchHimalayasSearch({}, {fetchImpl:mock,apiKey:'fake-test-only'}),e=>e instanceof HimalayasError&&e.status===429&&e.retryAfter==='60');
 const payload=await fetchHimalayasSearch({}, {fetchImpl:async(url,init)=>{assert.equal(init.headers.Authorization,undefined);return Response.json({jobs:[fixture]})}});
 assert.equal(payload.jobs.length,1);
});
test('status endpoint maps open, closed and not found without browsing employer site',async()=>{
 const current={...fixture,expiryDate:Math.floor(Date.now()/1000)+1000};
 const open=await checkHimalayasOpen(guid,{fetchImpl:async(u)=>{assert.equal(u.href,'https://himalayas.app/jobs/api/companies/sample-co/jobs/example-role');return Response.json({job:current})}});
 assert.equal(open.status,'open');assert.equal(open.job.applyUrl,fixture.applicationLink);
 for(const [code,status] of [[410,'closed'],[404,'not_found']]) assert.equal((await checkHimalayasOpen(guid,{fetchImpl:async()=>new Response(null,{status:code})})).status,status);
});
