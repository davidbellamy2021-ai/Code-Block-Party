import test from 'node:test';import assert from 'node:assert/strict';
import {refreshCareer,serveCareer,dueCareer} from './mirror.mjs';
const NOW=Date.UTC(2026,11,25,3,0,0), ORIGIN='https://www.codeblockparty.com';
const url='https://himalayas.app/companies/synthetic/jobs/';
function row(id,extra={}){return {guid:url+id,applicationLink:url+id+'?utm_source=api',title:'Example '+id,companyName:'Synthetic employer',pubDate:NOW/1000-200,expiryDate:NOW/1000+86400,locationRestrictions:['United States'],minSalary:100000,maxSalary:120000,currency:'USD',salaryPeriod:'annual',...extra}}
function kv(){const map=new Map();return{map,SHIFT_WATCH_CACHE:{async put(k,v){map.set(k,JSON.parse(v))},async get(k){return map.get(k)}}}}
function mock(rows){return async()=>Response.json({jobs:rows,totalCount:100})}
function request(view='recent',origin=ORIGIN,method='GET'){return new Request('https://worker.example/career-hub?view='+view,{method,headers:{Origin:origin}})}
test('successful refresh replaces snapshot and dedupes across four bounded requests',async()=>{
 const env=kv();let calls=0;
 const r=await refreshCareer(env,NOW,async()=>{calls++;return Response.json({jobs:[row('a'),row('a'),row('expired',{expiryDate:NOW/1000-1})],totalCount:100})});
 assert.equal(calls,4);assert.equal(r.count,1);
 const next=await refreshCareer(env,NOW+3600000,mock([row('b')]));
 assert.equal(next.count,1);const response=await serveCareer(request(),env,NOW+3600000);
 assert.equal(response.status,200);const body=await response.json();
 assert.equal(body.jobs[0].title,'Example b');assert.equal(body.jobs[0].applyUrl,url+'b?utm_source=api');
 assert.equal(body.jobs.length,1);assert.equal(response.headers.get('Access-Control-Allow-Origin'),ORIGIN);
});
test('partial upstream failure retains previous complete snapshot',async()=>{
 const env=kv();await refreshCareer(env,NOW,mock([row('a')]));let calls=0;
 await assert.rejects(refreshCareer(env,NOW+3600000,async()=>++calls===2?new Response(null,{status:429,headers:{'retry-after':'60'}}):Response.json({jobs:[row('b')]})));
 const body=await(await serveCareer(request(),env,NOW+3600000)).json();assert.equal(body.jobs[0].title,'Example a');assert.equal(body.jobs.length,1);
});
test('read removes jobs expired after snapshot and supports six-figure filter',async()=>{
 const env=kv();await refreshCareer(env,NOW,mock([row('a'),row('b',{minSalary:80000}),row('c',{expiryDate:NOW/1000+1}),row('canada',{locationRestrictions:['Canada']})]));
 const body=await(await serveCareer(request('six-figure'),env,NOW+2000)).json();
 assert.deepEqual(body.jobs.map(j=>j.title),['Example a']);assert.equal(body.jobs[0].stateEligibility,'unverified');
});
test('stale cache clearly labeled; unavailable cache fails closed; blocked origin and methods rejected',async()=>{
 const env=kv();assert.equal((await serveCareer(request(),env,NOW)).status,503);
 await refreshCareer(env,NOW,mock([row('a')]));
 const stale=await(await serveCareer(request(),env,NOW+3*3600000)).json();assert.equal(stale.status,'stale');
 assert.equal((await serveCareer(request(),env,NOW+7*3600000)).status,503);
 assert.equal((await serveCareer(request('recent','https://thirdparty.example'),env,NOW)).status,403);
 assert.equal((await serveCareer(request('recent',ORIGIN,'POST'),env,NOW)).status,405);
 assert.equal((await serveCareer(request('invalid'),env,NOW)).status,400);
});
test('first half-hour bootstrap only; subsequent hourly mirror refresh without extra cron',async()=>{
 const env=kv();assert.equal(await dueCareer(env,NOW+1800000),true);
 await refreshCareer(env,NOW,mock([row('a')]));
 assert.equal(await dueCareer(env,NOW+1800000),false);assert.equal(await dueCareer(env,NOW+3600000),true);
});
