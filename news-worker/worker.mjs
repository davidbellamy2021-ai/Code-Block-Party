// Shift Watch Currents worker: provider secret never reaches the browser.
// Only scheduled executions call Currents. Public GETs can read fixed-category cache only.
const TOPICS=Object.freeze({ai:'"artificial intelligence" OR "AI agents"',jobs:'"job market" OR "workforce development" OR "job training"',emerging:'"emerging technology" OR robotics OR semiconductors',economy:'"economic growth" OR "economic opportunity" OR "small business"'});
const ORIGINS=new Set(['https://codeblockparty.com','https://www.codeblockparty.com']);
const TTL_SECONDS=2700, FRESH_MS=30*60*1000, MAX_MS=TTL_SECONDS*1000;
const validCategory=c=>Object.hasOwn(TOPICS,c);
export function normalizeCurrents(data){
  if(!Array.isArray(data?.news))throw new Error('invalid response');
  const out=[],titles=new Set(),urls=new Set();
  for(const r of data.news){
    if(typeof r?.title!=='string'||!r.title.trim()||r.title.length>300||typeof r.url!=='string')continue;
    let u;try{u=new URL(r.url)}catch{continue}
    if(!['https:','http:'].includes(u.protocol)||u.username||u.password)continue;
    u.hash='';const title=r.title.trim(),key=title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    if(!key||titles.has(key)||urls.has(u.href))continue;
    const published=typeof r.published==='string'&&Number.isFinite(Date.parse(r.published))?new Date(r.published).toISOString():null;
    out.push({title,url:u.href,publisher:u.hostname,published});titles.add(key);urls.add(u.href);
    if(out.length===3)break;
  }
  return out;
}
export function buildQuery(category,now=Date.now()){
  if(!validCategory(category))throw new Error('invalid category');
  const p=new URLSearchParams({query:TOPICS[category],language:'en',page_size:'10',start_date:new Date(now-3*86400000).toISOString(),end_date:new Date(now).toISOString()});
  return 'https://api.currentsapi.services/v1/search?'+p;
}
export async function refresh(env, now=Date.now(), request=fetch){
  if(!env.CURRENTS_API_KEY||!env.SHIFT_WATCH_CACHE)throw new Error('missing server configuration');
  const results={};
  for(const name of Object.keys(TOPICS)){
    try{
      const response=await request(buildQuery(name,now),{headers:{Authorization:'Bearer '+env.CURRENTS_API_KEY,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});
      if(!response.ok){results[name]='HTTP '+response.status; if(response.status===429)break; continue}
      const articles=normalizeCurrents(await response.json());
      await env.SHIFT_WATCH_CACHE.put('currents:'+name,JSON.stringify({at:now,articles}),{expirationTtl:TTL_SECONDS});
      results[name]='ok '+articles.length;
    }catch{results[name]='unavailable';}
  }
  return results;
}
function reply(data,status,origin){
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin'};
  if(ORIGINS.has(origin))headers['Access-Control-Allow-Origin']=origin;
  return new Response(JSON.stringify(data),{status,headers});
}
export async function serve(request,env,now=Date.now()){
  const origin=request.headers.get('Origin')??'';
  if(origin&&!ORIGINS.has(origin))return reply({error:'origin not allowed'},403,origin);
  if(request.method!=='GET')return reply({error:'method not allowed'},405,origin);
  const url=new URL(request.url);
  if(url.pathname!=='/shift-watch')return reply({error:'not found'},404,origin);
  const category=url.searchParams.get('category');
  if(!validCategory(category))return reply({error:'invalid category'},400,origin);
  try{
    const data=await env.SHIFT_WATCH_CACHE.get('currents:'+category,{type:'json'});
    if(!data||!Number.isFinite(data.at)||now-data.at>MAX_MS||data.at>now||!Array.isArray(data.articles))return reply({status:'unavailable',source:'Currents API',articles:[]},503,origin);
    return reply({status:now-data.at>FRESH_MS?'stale':'fresh',source:'Currents API',retrievedAt:new Date(data.at).toISOString(),articles:data.articles},200,origin);
  }catch{return reply({status:'unavailable',source:'Currents API',articles:[]},503,origin)}
}
export default {async fetch(request,env){return serve(request,env)},async scheduled(_controller,env,ctx){ctx.waitUntil(refresh(env).then(stats=>console.log('Currents refresh results',stats)).catch(()=>console.error('Currents refresh unavailable')))}};
