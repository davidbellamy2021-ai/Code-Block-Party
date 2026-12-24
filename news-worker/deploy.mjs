import {readFile} from 'node:fs/promises';
const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !/^[a-f0-9]{32}$/i.test(account || '')) throw new Error('Cloudflare deployment credentials missing or account ID invalid');
const name = 'sweet-dew-4c08';
const base = 'https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/'+name;
const headers = {Authorization:'Bearer '+token};
async function api(path,options={}) {
  const response=await fetch(base+path,{...options,headers:{...headers,...options.headers},redirect:'error',signal:AbortSignal.timeout(30000)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.success) throw new Error('Cloudflare HTTP '+response.status+' error codes '+(data.errors||[]).map(e=>e.code).join(','));
  return data.result;
}
const settings=await api('/settings');
const existing=settings?.bindings;
if(!Array.isArray(existing))throw new Error('Could not verify existing bindings; deployment stopped.');
console.log('Existing binding count '+existing.length+'; expected key present '+existing.some(b=>b.name==='CURRENTS_API_KEY'&&b.type==='secret_text')+'; expected KV present '+existing.some(b=>b.name==='SHIFT_WATCH_CACHE'&&b.type==='kv_namespace'));
const candidates=existing.filter(b=>b.type==='kv_namespace');
console.log('KV binding count '+candidates.length+'; binding types '+existing.map(b=>b.type).join(','));
const kv=candidates.length===1?candidates[0]:null;
if(!kv||!kv.namespace_id)throw new Error('Expected cache namespace not available; deployment stopped.');
if(existing.some(b=>b!==kv&&b.name!=='CURRENTS_API_KEY'))throw new Error('Unexpected additional bindings; deployment stopped.');
const key=existing.find(b=>b.name==='CURRENTS_API_KEY'&&b.type==='secret_text');
const bindings=[{name:'SHIFT_WATCH_CACHE',type:'kv_namespace',namespace_id:kv.namespace_id}];
if(!key){
  if(!process.env.CURRENTS_API_KEY)throw new Error('Provider secret missing; deployment stopped.');
  bindings.push({name:'CURRENTS_API_KEY',type:'secret_text',text:process.env.CURRENTS_API_KEY});
}
const meta={main_module:'worker.mjs',compatibility_date:settings.compatibility_date||'2026-12-24',bindings,keep_bindings:['secret_text'],observability:{enabled:true}};
const form=new FormData();
form.append('metadata',new Blob([JSON.stringify(meta)],{type:'application/json'}),'metadata.json');
form.append('worker.mjs',new Blob([await readFile(new URL('./worker.mjs',import.meta.url))],{type:'application/javascript+module'}),'worker.mjs');
await api('',{method:'PUT',body:form});
console.log('Worker code uploaded successfully; existing named bindings preserved.');
const result=await api('/schedules');
const schedules=Array.isArray(result)?result:result?.schedules;
if(!Array.isArray(schedules)) throw new Error('Could not verify existing schedules; inspect dashboard');
if(schedules.length===0){
  await api('/schedules',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify([{cron:'*/30 * * * *'}])});
} else if(schedules.length!==1||schedules[0].cron!=='*/30 * * * *') throw new Error('Unexpected existing schedules; left unchanged');
console.log('Thirty-minute schedule configured or already present.');
const publicUrl='https://sweet-dew-4c08.codeblockparty.workers.dev/shift-watch?category=ai';
const probe=await fetch(publicUrl,{headers:{Origin:'https://www.codeblockparty.com'},signal:AbortSignal.timeout(20000),redirect:'error'});
const body=await probe.json();
if(![200,503].includes(probe.status)||body.source!=='Currents API'||!Array.isArray(body.articles)||probe.headers.get('Access-Control-Allow-Origin')!=='https://www.codeblockparty.com') throw new Error('Unexpected Worker endpoint response');
console.log('Public Worker endpoint verified: HTTP '+probe.status+', '+body.articles.length+' records. HTTP 503 may mean the first scheduled refresh is pending.');
