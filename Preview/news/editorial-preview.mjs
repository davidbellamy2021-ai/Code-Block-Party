// Shift Watch: GDELT discovery preview. No third-party article bodies or images.
const topics=[
  {label:'Artificial intelligence',query:'("artificial intelligence" OR "AI agents") sourcelang:english',samples:['Where technology is creating tomorrow’s opportunities','The next generation of technical careers','Understanding the opportunities ahead']},
  {label:'Jobs & workforce',query:'("job market" OR "workforce development" OR "job training") sourcelang:english',samples:['How the world of work is changing','Skills for an evolving workforce','New pathways to employment']},
  {label:'Emerging technology',query:'("emerging technology" OR "semiconductors" OR "robotics") sourcelang:english',samples:['Beyond the next wave of innovation','Exploring emerging industries','Technology worth watching']},
  {label:'Economic opportunities',query:'("economic opportunity" OR "small business" OR "economic growth") sourcelang:english',samples:['Finding opportunity in a changing economy','Building your economic advantage','Where new skills meet demand']}
];
const FRESH=15*60*1000, MAX_AGE=60*60*1000, GAP=6000, COOLDOWN=60000;
export function normalize(payload){
  if(!Array.isArray(payload?.articles)) throw new Error('Invalid provider response');
  const urls=new Set(), titles=new Set(), rows=[];
  for(const a of payload.articles){
    const title=typeof a?.title==='string'?a.title.trim():'';
    if(!title||title.length>300||typeof a?.url!=='string')continue;
    let url;try{url=new URL(a.url)}catch{continue}
    if(!['https:','http:'].includes(url.protocol)||url.username||url.password)continue;
    url.hash='';const key=title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    if(!key||titles.has(key)||urls.has(url.href))continue;
    let seen='';
    if(typeof a.seendate==='string'&&/^\d{8}T\d{6}Z$/.test(a.seendate)){
      const t=a.seendate; const stamp=t.slice(0,4)+'-'+t.slice(4,6)+'-'+t.slice(6,8)+'T'+t.slice(9,11)+':'+t.slice(11,13)+':'+t.slice(13,15)+'Z';
      if(Number.isFinite(Date.parse(stamp)))seen=stamp;
    }
    rows.push({title,url:url.href,source:url.hostname,seen});titles.add(key);urls.add(url.href);
    if(rows.length===3)break;
  }
  return rows;
}
export function endpoint(i){
  const p=new URLSearchParams({query:topics[i].query,mode:'artlist',format:'json',maxrecords:'15',timespan:'3d',sort:'datedesc'});
  return 'https://api.gdeltproject.org/api/v2/doc/doc?'+p.toString();
}
export function cacheState(entry,now=Date.now()){
  if(!entry||!Array.isArray(entry.rows)||entry.rows.length===0||!Number.isFinite(entry.at)||entry.at>now||now-entry.at>MAX_AGE)return 'empty';
  return now-entry.at<=FRESH?'fresh':'stale';
}
function start(root){
  const tabs=[...root.querySelectorAll('.sw-tabs button')],heads=[root.querySelector('.sw-lead h3'),root.querySelector('.sw-a'),root.querySelector('.sw-b')];
  const topic=root.querySelector('.sw-topic'),label=root.querySelector('.row.between .muted'),leadNote=root.querySelector('.sw-lead .muted');
  const status=root.querySelector(':scope > p:last-child');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const controls=document.createElement('div');controls.style.cssText='display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:12px 0';
  const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Load live headlines';
  const credit=document.createElement('a');credit.href='https://www.gdeltproject.org/';credit.target='_blank';credit.rel='noopener noreferrer';credit.textContent='Data: GDELT Project';credit.style.color='#2dd4bf';
  controls.append(refresh,credit);root.querySelector('.sw-grid').before(controls);
  let i=0,enabled=false,busy=false,timer=null,queued=null,blockedUntil=0,nextAt=0;
  const entries=new Map();
  const read=(n)=>{if(entries.has(n))return entries.get(n);try{const raw=JSON.parse(sessionStorage.getItem('cbp-shiftwatch-v1-'+n));if(raw&&Array.isArray(raw.rows)){const rows=normalize({articles:raw.rows.map(r=>({title:r.title,url:r.url,seendate:r.seen?.replace(/[-:]/g,'')}))});const entry={at:raw.at,rows};entries.set(n,entry);return entry}}catch{}return null};
  const write=(n,entry)=>{entries.set(n,entry);try{sessionStorage.setItem('cbp-shiftwatch-v1-'+n,JSON.stringify(entry))}catch{}};
  function render(message=''){
    const entry=read(i);const state=enabled?cacheState(entry):'empty';const live=state!=='empty';
    topic.textContent=topics[i].label;tabs.forEach((el,n)=>el.setAttribute('aria-pressed',String(n===i)));
    label.textContent=live?(state==='fresh'?'GDELT discovery · linked headlines':'Saved GDELT headlines · refresh pending'):'Editorial preview · sample content';
    for(let n=0;n<heads.length;n++){
      const h=heads[n];h.replaceChildren();
      if(live){
        const row=entry.rows[n];if(!row){h.textContent='No additional headline returned';continue}
        const a=document.createElement('a');a.textContent=row.title;a.href=row.url;a.target='_blank';a.rel='noopener noreferrer';a.style.cssText='color:inherit;text-decoration:underline;text-underline-offset:3px';h.append(a);
        const source=document.createElement('small');source.textContent=' · '+row.source+(row.seen?' · seen '+row.seen.slice(0,10):'');source.style.cssText='display:block;font-size:12px;font-weight:400;color:#b3bac8;margin-top:7px';h.append(source);
      }else h.textContent=topics[i].samples[n];
    }
    leadNote.textContent=live?'Publisher links · CBP gateway artwork, not a news photograph':'Illustrative editorial headline';
    const context=live?'Retrieved '+new Date(entry.at).toLocaleString()+'. GDELT discovery results, not independently verified reporting.':'Sample headlines only. Gateway art is illustrative; no news photograph.';
    status.textContent=(message?message+' ':'')+context;
    refresh.textContent=enabled?'Refresh headlines':'Load live headlines';refresh.disabled=busy;
  }
  function schedule(n,force=false){
    if(!force&&cacheState(read(n))==='fresh'){queued=null;if(timer!==null){clearTimeout(timer);timer=null}render();return}
    queued=n;
    if(busy)return;
    if(timer!==null)clearTimeout(timer);
    const wait=Math.max(0,nextAt-Date.now(),blockedUntil-Date.now());
    if(wait){render('Waiting before next GDELT request.');timer=setTimeout(()=>{timer=null;run()},wait);return}
    run();
  }
  async function run(){
    if(busy||queued===null)return;
    const n=queued;queued=null;busy=true;nextAt=Date.now()+GAP;render('Loading linked headlines…');
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
    let message='';
    try{
      const response=await fetch(endpoint(n),{signal:controller.signal,credentials:'omit'});
      if(response.status===429){blockedUntil=Date.now()+COOLDOWN;throw new Error('rate')}
      if(!response.ok)throw new Error('network');
      const raw=await response.text();
      if(/rate limit|one request every|one request per/i.test(raw.slice(0,500))&&!raw.trimStart().startsWith('{')){blockedUntil=Date.now()+COOLDOWN;throw new Error('rate')}
      const rows=normalize(JSON.parse(raw));
      if(!rows.length){entries.delete(n);try{sessionStorage.removeItem('cbp-shiftwatch-v1-'+n)}catch{};message='No matching headlines returned.'}
      else write(n,{at:Date.now(),rows});
    }catch(err){
      message=err.message==='rate'?'GDELT is rate-limiting requests. Try again in a minute.':'Live news unavailable. Try again later.';
      if(err.message==='rate')queued=null;
    }finally{
      clearTimeout(timeout);busy=false;nextAt=Math.max(nextAt,Date.now()+GAP);
      render(n===i?message:'');
      if(queued!==null)schedule(queued);
    }
  }
  tabs.forEach((el,n)=>el.addEventListener('click',()=>{i=n;render();if(enabled)schedule(n)}));
  refresh.addEventListener('click',()=>{enabled=true;render();schedule(i,true)});
  render();
}
if(typeof document!=='undefined'){const root=document.querySelector('#shift-watch');if(root)start(root)}
