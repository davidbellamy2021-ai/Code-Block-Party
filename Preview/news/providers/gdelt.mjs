// GDELT provider adapter v0.2 — no UI or provider-specific rendering.
const ENDPOINT = 'https://api.gdeltproject.org/api/v2/doc/doc';
export function buildQuery(query, {maxRecords=50, timespan='24h'}={}) {
  if(typeof query !== 'string' || !query.trim()) throw new TypeError('Query required');
  const url = new URL(ENDPOINT);
  url.search = new URLSearchParams({query,mode:'artlist',format:'json',maxrecords:String(Math.max(1,Math.min(250,Math.trunc(maxRecords)||50))),timespan,sort:'datedesc'});
  return url.href;
}
function httpUrl(value) {
  try { const u=new URL(value); return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u:null; } catch { return null; }
}
export function articleIdentity(value) {
  const u=httpUrl(value);
  if(!u) return null;
  u.hash='';
  for(const key of [...u.searchParams.keys()]) if(/^utm_/i.test(key)||['fbclid','gclid'].includes(key)) u.searchParams.delete(key);
  return u.href;
}
export function normalizeArticles(payload) {
  if(!payload || !Array.isArray(payload.articles)) throw new TypeError('Invalid GDELT article response');
  const seen=new Set(), articles=[];
  const metrics={received:payload.articles.length,invalid:0,duplicates:0,normalized:0};
  for(const raw of payload.articles) {
    const id=articleIdentity(raw?.url);
    if(!id || typeof raw.title!=='string' || !raw.title.trim()){metrics.invalid++;continue;}
    if(seen.has(id)){metrics.duplicates++;continue;}
    seen.add(id);
    articles.push({id,provider:'gdelt',headline:raw.title.trim(),articleUrl:raw.url,imageUrl:httpUrl(raw.socialimage)?.href??null,detectedAt:typeof raw.seendate==='string'?raw.seendate:null,publisherDomain:httpUrl(raw.url).hostname,sourceCountry:raw.sourcecountry??null,language:raw.language??null});
    metrics.normalized++;
  }
  return {articles,metrics};
}
// Serialize requests in this adapter instance; not a cross-visitor rate limiter.
let queue=Promise.resolve(), lastStart=0;
export function fetchArticles(query, options={}) {
  const url=buildQuery(query,options);
  const task=queue.then(async()=>{
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,5500-(Date.now()-lastStart))));
    lastStart=Date.now();
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    try {
      const response=await fetch(url,{signal:controller.signal});
      if(!response.ok) {
        const error=new Error('GDELT HTTP '+response.status);
        error.status=response.status;
        error.retryAfter=response.headers?.get('retry-after')??null;
        throw error;
      }
      const payload=await response.json();
      return normalizeArticles(payload);
    } finally {clearTimeout(timer);}
  });
  queue=task.catch(()=>{});
  return task;
}
