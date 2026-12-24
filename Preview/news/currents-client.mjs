// Browser-side adapter for the Shift Watch Worker, not the authenticated Currents API.
// The deployed Worker URL is configuration, never a secret.
const categories=['ai','jobs','emerging','economy'];
export async function loadCurrents(workerBase,index,{request=fetch,now=Date.now()}={}){
  if(!Number.isInteger(index)||index<0||index>=categories.length)throw new Error('invalid category');
  const url=new URL('/shift-watch',workerBase);
  if(url.protocol!=='https:'||url.username||url.password||!url.hostname.endsWith('.workers.dev'))throw new Error('invalid Worker URL');
  url.searchParams.set('category',categories[index]);
  const response=await request(url.href,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error('Currents cache unavailable');
  const body=await response.json(),at=Date.parse(body?.retrievedAt);
  if(body?.source!=='Currents API'||!['fresh','stale'].includes(body.status)||!Array.isArray(body.articles)||!Number.isFinite(at)||at>now||now-at>45*60000)throw new Error('invalid or expired cache');
  const rows=[];
  for(const row of body.articles){
    if(typeof row?.title!=='string'||!row.title.trim()||row.title.length>300||typeof row.url!=='string')continue;
    let target;try{target=new URL(row.url)}catch{continue}
    if(!['https:','http:'].includes(target.protocol)||target.username||target.password)continue;
    rows.push({title:row.title.trim(),url:target.href,source:target.hostname,published:typeof row.published==='string'&&Number.isFinite(Date.parse(row.published))?row.published:null});
    if(rows.length===3)break;
  }
  return {source:'Currents API',at,status:now-at>30*60000||body.status==='stale'?'stale':'fresh',rows};
}
