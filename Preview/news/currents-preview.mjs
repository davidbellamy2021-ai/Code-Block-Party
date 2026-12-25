import {loadCurrents} from './currents-client.mjs';
const topics=[
  {label:'Artificial intelligence',query:'("artificial intelligence" OR "AI agents") sourcelang:english',samples:['Where technology is creating tomorrow’s opportunities','The next generation of technical careers','Understanding the opportunities ahead']},
  {label:'Jobs & workforce',query:'("job market" OR "workforce development" OR "job training") sourcelang:english',samples:['How the world of work is changing','Skills for an evolving workforce','New pathways to employment']},
  {label:'Emerging technology',query:'("emerging technology" OR "semiconductors" OR "robotics") sourcelang:english',samples:['Beyond the next wave of innovation','Exploring emerging industries','Technology worth watching']},
  {label:'Economic opportunities',query:'("economic opportunity" OR "small business" OR "economic growth") sourcelang:english',samples:['Finding opportunity in a changing economy','Building your economic advantage','Where new skills meet demand']}
];

const workerBase='https://sweet-dew-4c08.codeblockparty.workers.dev';
const maxAge=45*60000;
export function start(root, {loader=loadCurrents, now=Date.now}={}){
  const tabs=[...root.querySelectorAll('.sw-tabs button')],heads=[root.querySelector('.sw-lead h3'),root.querySelector('.sw-a'),root.querySelector('.sw-b')];
  const topic=root.querySelector('.sw-topic'),label=root.querySelector('.row.between .muted'),leadNote=root.querySelector('.sw-lead .muted'),status=root.querySelector(':scope > p:last-child');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  // Keep the public news UI automatic; only the Worker scheduler calls Currents.
  const credit=document.createElement('a');credit.href='https://currentsapi.services/';credit.target='_blank';credit.rel='noopener noreferrer';credit.textContent='Data provided by Currents API';credit.style.cssText='display:block;font-size:12px;color:#acb7c9;margin-top:6px;text-underline-offset:3px';
  status.after(credit);
  const openedStyle=document.createElement('style');openedStyle.textContent='#shift-watch .sw-grid h3 a{color:#b7a2f3!important}#shift-watch .sw-grid h3 a:visited,#shift-watch .sw-grid h3 a[data-opened=true]{color:#a3a0b3!important}';root.append(openedStyle);
  let i=0,busy=false,requestId=0;const entries=new Map(),openedLinks=new Set();
  function render(message=''){
    let entry=entries.get(i);if(entry&&now()-entry.at>maxAge){entries.delete(i);entry=null}
    const live=entry?.rows?.length>0,stale=live&&(entry.status==='stale'||now()-entry.at>30*60000);
    topic.textContent=topics[i].label;tabs.forEach((el,n)=>el.setAttribute('aria-pressed',String(n===i)));
    label.textContent=live?(stale?'Cached headlines · refresh pending':'Live linked headlines'):(busy?'Loading live headlines':'Headlines temporarily unavailable');
    for(let n=0;n<heads.length;n++){
      const h=heads[n];h.replaceChildren();
      if(live){
        const row=entry.rows[n];if(!row){h.textContent='No additional headline returned';continue}
        const a=document.createElement('a');a.textContent=row.title;a.href=row.url;a.target='_blank';a.rel='noopener noreferrer';a.style.cssText='color:inherit;text-decoration:none';if(openedLinks.has(row.url))a.setAttribute('data-opened','true');a.addEventListener('click',()=>{openedLinks.add(row.url);a.setAttribute('data-opened','true')});h.append(a);
        const source=document.createElement('small');source.textContent=' · '+row.source+(row.published?' · '+row.published.slice(0,10):'');source.style.cssText='display:block;font-size:12px;font-weight:400;color:#b3bac8;margin-top:7px';h.append(source);
      }else h.textContent=busy?(n===0?'Loading headlines…':''):(n===0?'Live news temporarily unavailable.':'');
    }
    leadNote.textContent=live?'Publisher links · CBP gateway artwork, not a news photograph':'Gateway artwork, not a news photograph';
    const context=live?'Retrieved '+new Date(entry.at).toLocaleString()+'. Linked publisher headlines, not independently verified reporting.':(busy?'Getting the latest saved headlines…':'Please check back after the next scheduled refresh.');
    status.textContent=(message?message+' ':'')+context;
  }
  async function run(){
    const n=i,ticket=++requestId;busy=true;render('Checking saved headlines…');
    let message='';
    try{
      const result=await loader(workerBase,n,{now:now()});
      if(ticket!==requestId)return;
      if(result.rows.length)entries.set(n,result);
      else {entries.delete(n);message='No matching headlines returned.'}
    }catch{
      if(ticket!==requestId)return;
      message='Live headlines not available yet. Check again after the next scheduled refresh.';
    }finally{
      if(ticket===requestId){busy=false;render(message)}
    }
  }
  tabs.forEach((el,n)=>el.addEventListener('click',()=>{i=n;run()}));
  run();
  // Read the saved category again while the visitor remains on the page. No provider calls are made here.
  setInterval(()=>{if(!document.hidden&&!busy)run()},30*60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy){const e=entries.get(i);if(!e||now()-e.at>=30*60000)run();}});
}
if(typeof document!=='undefined'){const root=document.querySelector('#shift-watch');if(root)start(root)}
