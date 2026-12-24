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
const meta={main_module:'worker.mjs',compatibility_date:'2026-12-24',bindings_inherit:'strict',bindings:['CURRENTS_API_KEY','SHIFT_WATCH_CACHE'].map(name=>({type:'inherit',name,version_id:'latest'})),observability:{enabled:true}};
const form=new FormData();
form.append('metadata',new Blob([JSON.stringify(meta)],{type:'application/json'}),'metadata.json');
form.append('worker.mjs',new Blob([await readFile(new URL('./worker.mjs',import.meta.url))],{type:'application/javascript+module'}),'worker.mjs');
await api('?bindings_inherit=strict',{method:'PUT',body:form});
console.log('Worker code uploaded successfully; existing named bindings inherited.');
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
