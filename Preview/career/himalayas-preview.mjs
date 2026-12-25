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
 el.append(make('div','eyebrow','REMOTE • HIMALAYAS'),make('h3','',job.title),make('p','muted',job.company||'Company not provided'),make('div','salary',formatSalary(job.salary)));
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
export function initCareer({endpoint,fetchImpl=fetch}={}){
 const root=document.querySelector('#career-hub');if(!root)return;
 const results=root.querySelector('#career-results'),status=root.querySelector('#career-status'),search=root.querySelector('#career-search'),prev=root.querySelector('#career-prev'),next=root.querySelector('#career-next');
 const collection=document.querySelector('#collection'),sixStatus=document.querySelector('#six-status');let recent=[],six=[],page=0,sixPage=0;
 function render(){
  const q=search.value.trim().toLowerCase(),filtered=recent.filter(j=>[j.title,j.company,...(j.categories||[])].join(' ').toLowerCase().includes(q));
  const total=Math.max(1,Math.ceil(filtered.length/6));page=Math.min(page,total-1);results.replaceChildren();
  filtered.slice(page*6,page*6+6).forEach(j=>{const c=card(j);if(c)results.append(c)});
  if(!filtered.length)results.append(make('p','muted','No matching jobs in this selection.'));
  prev.disabled=page<=0;next.disabled=page>=total-1;
  root.querySelector('#career-count').textContent=filtered.length+' matching jobs · Page '+(page+1)+' of '+total;
 }
 function renderSix(){
  collection.replaceChildren();six.slice(sixPage*3,sixPage*3+3).forEach(j=>{const c=card(j);if(c)collection.append(c)});
  if(!six.length)collection.append(make('p','muted','No qualifying salary listings in this selection.'));
  document.querySelector('#prev').disabled=sixPage===0;document.querySelector('#next').disabled=(sixPage+1)*3>=six.length;
 }
 search.addEventListener('input',()=>{page=0;render()});prev.onclick=()=>{page--;render()};next.onclick=()=>{page++;render()};
 document.querySelector('#prev').onclick=()=>{sixPage--;renderSix()};document.querySelector('#next').onclick=()=>{sixPage++;renderSix()};
 async function refresh(){
  status.textContent='Searching jobs…';sixStatus.textContent='Loading qualifying salaries…';
  if(!endpoint){status.textContent='Jobs feed is not configured yet.';sixStatus.textContent='Jobs feed is not configured yet.';return}
  try{const [a,b]=await Promise.all([loadView(endpoint,'recent',fetchImpl),loadView(endpoint,'six-figure',fetchImpl)]);
   recent=a.jobs;six=b.jobs.filter(j=>j.sixFigureAnnualUSD===true);page=0;sixPage=0;render();renderSix();
   status.textContent=(a.status==='stale'?'Delayed update · ':'')+'U.S.-inclusive job selection · Updated '+new Date(a.retrievedAt).toLocaleString()+'. State eligibility must be checked.';
   sixStatus.textContent=six.length+' listings in our current selection with stated annual U.S. dollar salaries starting at $100,000 or more.';
  }catch{recent=[];six=[];render();renderSix();status.textContent='Live jobs temporarily unavailable; please try again later.';sixStatus.textContent='Salary listings temporarily unavailable.'}
 }
 root.querySelector('#career-refresh').onclick=refresh;search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();refresh()}});refresh();
}
if(typeof document!=='undefined')initCareer({endpoint:document.querySelector('meta[name="career-endpoint"]')?.content});
