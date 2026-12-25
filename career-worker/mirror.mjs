// Bounded snapshot mirror: scheduled refresh only; public GET never calls upstream.
import {fetchHimalayasSearch,normalizeHimalayasPage} from './providers/himalayas.mjs';
const KEY='career:himalayas:v1', TTL=6*60*60, FRESH=2*60*60*1000;
const ALLOWED=new Set(['https://codeblockparty.com','https://www.codeblockparty.com']);
export const SEARCHES=Object.freeze([{sort:'recent',page:1},{sort:'recent',page:2},{sort:'salaryDesc',page:1},{sort:'salaryDesc',page:2}]);
export async function refreshCareer(env,now=Date.now(),fetchImpl=fetch) {
  if(!env.SHIFT_WATCH_CACHE) throw new Error('Missing cache binding');
  const seen=new Set(), records=[], rejected={}, totals={};
  for (const params of SEARCHES) {
    const raw=await fetchHimalayasSearch({country:'US',...params},{fetchImpl,signal:AbortSignal.timeout(12000)});
    const normalized=normalizeHimalayasPage(raw,{now:now/1000,seen});
    for(const [reason,count] of Object.entries(normalized.rejected)) rejected[reason]=(rejected[reason]||0)+count;
    if(normalized.providerReportedTotal!==null) totals[params.sort]=normalized.providerReportedTotal;
    for(const j of normalized.jobs) if(j.usEligibility==='country_included') records.push(j);
  }
  // Commit one complete replacement only after all bounded pages have succeeded.
  await env.SHIFT_WATCH_CACHE.put(KEY,JSON.stringify({at:now,jobs:records,totals}),{expirationTtl:TTL});
  return {count:records.length,sixFigureCount:records.filter(j=>j.sixFigureAnnualUSD).length,rejected};
}
function reply(data,status,origin){
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin'};
 if(ALLOWED.has(origin))headers['Access-Control-Allow-Origin']=origin;
 return new Response(JSON.stringify(data),{status,headers});
}
export async function serveCareer(request,env,now=Date.now()){
 const origin=request.headers.get('Origin')||'';
 if(origin&&!ALLOWED.has(origin))return reply({error:'origin not allowed'},403,origin);
 if(request.method!=='GET')return reply({error:'method not allowed'},405,origin);
 const u=new URL(request.url), view=u.searchParams.get('view')||'recent';
 if(!['recent','six-figure'].includes(view))return reply({error:'invalid view'},400,origin);
 const unavailable={source:'Himalayas',status:'unavailable',jobs:[]};
 try{
  const data=await env.SHIFT_WATCH_CACHE.get(KEY,{type:'json'});
  if(!data||!Number.isFinite(data.at)||data.at>now||now-data.at>TTL*1000||!Array.isArray(data.jobs))return reply(unavailable,503,origin);
  let jobs=data.jobs.filter(j=>j.expiresAt>now/1000&&j.usEligibility==='country_included');
  if(view==='six-figure')jobs=jobs.filter(j=>j.sixFigureAnnualUSD).sort((a,b)=>b.salary.min-a.salary.min);
  else jobs.sort((a,b)=>(b.postedAt||0)-(a.postedAt||0));
  return reply({source:'Himalayas',sourceUrl:'https://himalayas.app',status:now-data.at>FRESH?'stale':'fresh',
    retrievedAt:new Date(data.at).toISOString(),view,scope:'bounded US-inclusive sample; state eligibility unverified',
    providerReportedTotal:data.totals?.recent??null,jobs},200,origin);
 }catch{return reply(unavailable,503,origin)}
}
export async function dueCareer(env,scheduledTime=Date.now()){
  // On the existing half-hour alarm: refresh at the top of every hour;
  // first half-hour alarm can bootstrap missing or old cache without an extra cron.
  if(new Date(scheduledTime).getUTCMinutes()===0)return true;
  try{const data=await env.SHIFT_WATCH_CACHE.get(KEY,{type:'json'});return !data||!Number.isFinite(data.at)||scheduledTime-data.at>=60*60*1000;}catch{return false}
}
