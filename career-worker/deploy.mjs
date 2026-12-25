import {readFile} from 'node:fs/promises';
const token=process.env.CLOUDFLARE_API_TOKEN_WB, account=process.env.CLOUDFLARE_ACCOUNT_ID;
if(!token||!(/^[a-f0-9]{32}$/i.test(account||'')))throw new Error('Wild Bush deployment credentials missing or account ID invalid');
const base='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/wild-bush-6de5';
async function api(path,options={}){
 const response=await fetch(base+path,{...options,headers:{Authorization:'Bearer '+token,...options.headers},redirect:'error',signal:AbortSignal.timeout(30000)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!data.success)throw new Error('Cloudflare HTTP '+response.status+' error codes '+(data.errors||[]).map(e=>e.code).join(','));
 return data.result;
}
const settings=await api('/settings'), bindings=settings?.bindings;
if(!Array.isArray(bindings)||bindings.length!==1||bindings[0].name!=='CAREER_CACHE'||bindings[0].type!=='kv_namespace'||!bindings[0].namespace_id)throw new Error('Expected sole CAREER_CACHE KV binding not found; deployment stopped');
let result=await api('/schedules'), schedules=Array.isArray(result)?result:result?.schedules;
if(!Array.isArray(schedules)||schedules.some(s=>s.cron!=='0 * * * *')||schedules.length>1)throw new Error('Unexpected existing schedule; deployment stopped');
const meta={main_module:'worker.mjs',compatibility_date:settings.compatibility_date||'2026-12-24',bindings:[{name:'CAREER_CACHE',type:'kv_namespace',namespace_id:bindings[0].namespace_id}],observability:{enabled:true}};
const form=new FormData();
form.append('metadata',new Blob([JSON.stringify(meta)],{type:'application/json'}),'metadata.json');
form.append('worker.mjs',new Blob([await readFile(new URL('./dist/worker.mjs',import.meta.url))],{type:'application/javascript+module'}),'worker.mjs');
await api('',{method:'PUT',body:form});
console.log('Wild Bush Worker deployed; CAREER_CACHE retained.');
if(schedules.length===0)await api('/schedules',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify([{cron:'0 * * * *'}])});
result=await api('/schedules'); schedules=Array.isArray(result)?result:result?.schedules;
if(schedules?.length!==1||schedules[0].cron!=='0 * * * *')throw new Error('Hourly cron not verified');
console.log('Hourly refresh schedule verified.');
for(const view of ['recent','six-figure']){
 const probe=await fetch('https://wild-bush-6de5.codeblockparty.workers.dev/career-hub?view='+view,{headers:{Origin:'https://www.codeblockparty.com'},signal:AbortSignal.timeout(20000),redirect:'error'});
 const body=await probe.json();
 if(![200,503].includes(probe.status)||body.source!=='Himalayas'||!Array.isArray(body.jobs)||probe.headers.get('Access-Control-Allow-Origin')!=='https://www.codeblockparty.com')throw new Error('Unexpected Worker endpoint response');
 console.log(view+': HTTP '+probe.status+'; '+body.jobs.length+' cached jobs. HTTP 503 means data is not available yet.');
}
