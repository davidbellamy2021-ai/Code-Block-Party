import {loadCurrents} from './currents-client.mjs';
const topics=[
{label:'Artificial intelligence',samples:['Where technology is creating tomorrow’s opportunities','The next generation of technical careers','Understanding the opportunities ahead']},
{label:'Jobs & workforce',samples:['How the world of work is changing','Skills for an evolving workforce','New pathways to employment']},
{label:'Emerging technology',samples:['Beyond the next wave of innovation','Exploring emerging industries','Technology worth watching']},
{label:'Economic opportunities',samples:['Finding opportunity in a changing economy','Building your economic advantage','Where new skills meet demand']}
];
export const INTERVAL=10000;
export function nextIndex(i,count,delta=1){return count>0?(i+delta+count)%count:0}
export function start(root,{loader=loadCurrents,now=Date.now,setTimer=setInterval,clearTimer=clearInterval,motion=matchMedia('(prefers-reduced-motion: reduce)').matches}={}){
 const tabs=[...root.querySelectorAll('.sw-tabs button')],state=root.querySelector('.sw-state'),story=root.querySelector('.sw-story'),topic=root.querySelector('.sw-topic'),head=root.querySelector('#sw-headline'),source=root.querySelector('#sw-source'),dots=root.querySelector('.sw-dots'),pause=root.querySelector('.sw-pause'),refresh=root.querySelector('.sw-refresh'),status=root.querySelector('.sw-status');
 let category=0,index=0,entries=new Map(),ticket=0,paused=motion,timer=null,down=null;
 function entry(){const value=entries.get(category);if(value&&now()-value.at>45*60000){entries.delete(category);return null}return value}
 function rows(){return entry()?.rows?.length?entry().rows:topics[category].samples.map(title=>({title}))}
 function render(message=''){
   const e=entry(),rs=rows(),live=Boolean(e?.rows?.length);
   if(index>=rs.length)index=0;
   const r=rs[index];topic.textContent=topics[category].label;state.textContent=live?(now()-e.at>30*60000||e.status==='stale'?'Cached headlines · refresh pending':'Live linked headlines'):'Sample preview';
   head.replaceChildren();if(live){let a=document.createElement('a');a.href=r.url;a.textContent=r.title;a.target='_blank';a.rel='noopener noreferrer';head.append(a)}else head.textContent=r.title;
   source.textContent=live?r.source+(r.published?' · '+r.published.slice(0,10):''):'Illustrative editorial headline';
   status.textContent=(message?message+' ':'')+(live?'Retrieved '+new Date(e.at).toLocaleString()+'. Linked publisher headlines; CBP gateway artwork is illustrative.':'Sample headlines only. Gateway artwork is illustrative.');
   tabs.forEach((t,i)=>t.setAttribute('aria-pressed',String(i===category)));
   const prevFocus=document.activeElement;const focusIndex=[...dots.children].indexOf(prevFocus);dots.replaceChildren();rs.forEach((_,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label','Story '+(i+1)+' of '+rs.length);b.setAttribute('aria-current',String(index===i));b.addEventListener('click',()=>{setPaused(true);index=i;render();dots.children[i]?.focus()});dots.append(b)});if(focusIndex>=0)dots.children[Math.min(focusIndex,rs.length-1)]?.focus();
   pause.textContent=paused?'Play':'Pause';pause.setAttribute('aria-label',paused?'Start article rotation':'Pause article rotation');
 }
 function animate(){story.classList.remove('swap');void story.offsetWidth;story.classList.add('swap')}
 function tick(){index=nextIndex(index,rows().length);render();animate()}
 function setPaused(value){paused=value;if(timer!==null){clearTimer(timer);timer=null}if(!paused)timer=setTimer(tick,INTERVAL);pause.textContent=paused?'Play':'Pause';pause.setAttribute('aria-label',paused?'Start article rotation':'Pause article rotation')}
 async function load(){
   const selected=category,myTicket=++ticket;refresh.disabled=true;render('Checking cached headlines…');
   let message='';
   try{const result=await loader('https://sweet-dew-4c08.codeblockparty.workers.dev',selected,{now:now()});if(myTicket!==ticket)return;if(result.rows.length)entries.set(selected,result);else{entries.delete(selected);message='No matching headlines returned.'}}catch{if(myTicket!==ticket)return;message='Live headlines unavailable. Check again after the next scheduled refresh.'}finally{if(myTicket===ticket){refresh.disabled=false;render(message)}}
 }
 tabs.forEach((button,i)=>button.addEventListener('click',()=>{setPaused(true);category=i;index=0;render();load()}));
 pause.addEventListener('click',()=>setPaused(!paused));refresh.addEventListener('click',()=>{setPaused(true);load()});
 story.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')setPaused(true)});
 story.addEventListener('focusin',()=>setPaused(true));
 story.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};setPaused(true)});
 story.addEventListener('pointerup',e=>{if(!down)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;down=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)){index=nextIndex(index,rows().length,dx<0?1:-1);render();animate()}});
 story.addEventListener('pointercancel',()=>{down=null});
 story.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();setPaused(true);index=nextIndex(index,rows().length,e.key==='ArrowRight'?1:-1);render();animate()}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)setPaused(true)});
 render();load();setPaused(motion);
 return {dispose(){setPaused(true);ticket++}};
}
if(typeof document!=='undefined'){const root=document.querySelector('#shift-watch.sw-carousel');if(root)start(root)}
