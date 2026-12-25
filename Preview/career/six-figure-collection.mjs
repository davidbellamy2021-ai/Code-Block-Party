// Browser module: reads only the CBP jobs cache, never Himalayas directly.
// All provider content rendered via textContent. Source and Apply links remain distinct.
export function safeHimalayasLink(value){
 try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='himalayas.app'&&!u.username&&!u.password&&!u.port&&/^\/companies\/[^/]+\/jobs\/[^/]+\/?$/.test(u.pathname)?value:null}catch{return null}
}
export function formatSalary(salary){
 if(!salary||!salary.currency||!salary.period)return 'Salary not listed';
 try{const fmt=new Intl.NumberFormat('en-US',{style:'currency',currency:salary.currency,maximumFractionDigits:0});
 const a=typeof salary.min==='number'?fmt.format(salary.min):null,b=typeof salary.max==='number'?fmt.format(salary.max):null;
 if(!a&&!b)return 'Salary not listed';
 return (a&&b?(a===b?a:a+' – '+b):a?'From '+a:'Up to '+b)+' / '+(salary.period==='annual'?'year':salary.period==='hourly'?'hour':salary.period);
 }catch{return 'Salary not listed'}
}
function make(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el}
function card(job){
 const href=safeHimalayasLink(job.applyUrl),source=safeHimalayasLink(job.sourceUrl);
 if(!href||!source||typeof job.title!=='string'||!job.title.trim())return null;
 const el=make('article','card career-job');
 el.append(make('div','eyebrow','REMOTE'),make('h3','',job.title),make('p','muted',job.company||'Company not provided'),make('div','salary',formatSalary(job.salary)));
 const loc=Array.isArray(job.locations)?job.locations.includes('United States')?'US-inclusive remote':job.locations.slice(0,3).join(', '):'Location not specified';
 el.append(make('p','muted',loc+' · verify state eligibility'));
 const row=make('div','row');
 const apply=make('a','career-apply','View & Apply →');apply.href=href;apply.target='_blank';apply.rel='noopener noreferrer';
 const link=make('a','muted','Himalayas listing');link.href=source;link.target='_blank';link.rel='noopener noreferrer';
 row.append(apply,link);el.append(row);return el;
}
async function loadView(endpoint,view,fetchImpl){
 const url=new URL(endpoint);url.searchParams.set('view',view);
 const response=await fetchImpl(url,{headers:{Accept:'application/json'},cache:'no-store'});
 if(!response.ok)throw new Error('Job feed temporarily unavailable');
 const data=await response.json();
 if(data.source!=='Himalayas'||!Array.isArray(data.jobs)||!['fresh','stale'].includes(data.status))throw new Error('Unexpected jobs response');
 return data;
}
// Editorial exclusions of founder-identified outliers. Keep source and original Apply link for every remaining record.
function excludedFromSelection(job){
 // CBP editorial ceiling: never clip or alter source compensation. Retain unknown/nonannual figures only in all-jobs view.
 const pay=job.salary;if(pay?.currency==='USD'&&pay?.period==='annual'&&((typeof pay.min==='number'&&pay.min>400000)||(typeof pay.max==='number'&&pay.max>400000)))return true;
 const title=String(job.title||'').toLowerCase(),company=String(job.company||'').toLowerCase();
 return job.sourceUrl==='https://himalayas.app/companies/clera/jobs/ai-researcher-engineer-1287934448'||
   (company==='clera'&&title.includes('ai researcher')&&title.includes('engineer'))||
   (company.includes('intellirad imaging')&&title.includes('overnight')&&title.includes('diagnostic radiologist'));
}
export function initCareer({endpoint,fetchImpl=fetch}={}){
 const root=document.querySelector('#career-hub');if(!root)return;
 const results=root.querySelector('#career-results'),status=root.querySelector('#career-status'),search=root.querySelector('#career-search'),prev=root.querySelector('#career-prev'),next=root.querySelector('#career-next'),six=root.querySelector('#career-six'),all=root.querySelector('#career-all');
 let jobs=[],page=0,view='six-figure',snapshot=null,request=0;
 function eligible(j){return j.sixFigureAnnualUSD===true&&j.salary?.currency==='USD'&&j.salary?.period==='annual'&&j.salary?.min>=100000}
 function render(){
  const q=search.value.trim().toLowerCase(),selected=view==='six-figure'?jobs.filter(eligible).sort((a,b)=>b.salary.min-a.salary.min):jobs;
  const filtered=selected.filter(j=>[j.title,j.company,...(j.categories||[])].join(' ').toLowerCase().includes(q));
  const total=Math.max(1,Math.ceil(filtered.length/6));page=Math.min(page,total-1);results.replaceChildren();
  filtered.slice(page*6,page*6+6).forEach(j=>{const c=card(j);if(c)results.append(c)});
  if(!filtered.length)results.append(make('p','muted','No matching jobs in this selection.'));
  prev.disabled=page<=0;next.disabled=page>=total-1;
  six.setAttribute('aria-pressed',String(view==='six-figure'));all.setAttribute('aria-pressed',String(view==='recent'));
  root.querySelector('#career-count').textContent=filtered.length+' matching '+(view==='six-figure'?'six-figure jobs ($100K–$400K)':'jobs')+' · Page '+(page+1)+' of '+total;
  if(snapshot)status.textContent=(snapshot.status==='stale'?'Delayed update · ':'')+'U.S.-inclusive job selection · Updated '+new Date(snapshot.retrievedAt).toLocaleString()+'. Confirm state eligibility and compensation details on the source listing.';
 }
 function choose(v){view=v;page=0;render()}
 six.onclick=()=>choose('six-figure');all.onclick=()=>choose('recent');
 search.addEventListener('input',()=>{page=0;render()});prev.onclick=()=>{page--;render()};next.onclick=()=>{page++;render()};
 async function refresh(){
  const ticket=++request;status.textContent='Searching jobs…';
  if(!endpoint){status.textContent='Jobs feed is not configured yet.';return}
  try{
   const data=await loadView(endpoint,'recent',fetchImpl);if(ticket!==request)return;
   const seen=new Set();jobs=data.jobs.filter(j=>{if(!j.id||seen.has(j.id)||excludedFromSelection(j))return false;seen.add(j.id);return true});snapshot=data;page=0;render();
  }catch{if(ticket!==request)return;jobs=[];snapshot=null;render();status.textContent='Live jobs temporarily unavailable; please try again later.'}
 }
 root.querySelector('#career-refresh').onclick=refresh;search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();refresh()}});refresh();
}
if(typeof document!=='undefined')initCareer({endpoint:document.querySelector('meta[name="career-endpoint"]')?.content});
