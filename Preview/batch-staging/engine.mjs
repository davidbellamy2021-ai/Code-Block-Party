/* BATCH v0.1 — deterministic, local-only preparation engine.
 * Only reorders and substitutes explicitly approved equivalent phrases.
 * Never claims a qualification absent from source evidence. */
import { normalize, contains, evidenceFor, qualifyRequirement } from './semantic-match.mjs';
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const unique=a=>[...new Set(a)];
function substitute(text,oldTerm,newTerm){
  if(normalize(oldTerm)===normalize(newTerm))return text;
  return text.replace(new RegExp('\\b'+escape(oldTerm)+'\\b','gi'),newTerm);
}
export function makeProfile({name,summary,skills,roles}){
  if(!name?.trim()||!Array.isArray(skills)||!Array.isArray(roles)||!roles.length)throw Error('Profile needs a name, skills and at least one role.');
  return {name:name.trim(),summary:String(summary??''),skills:skills.map(String),roles:roles.map((r,ri)=>{
    if(!r.title||!r.company||!Array.isArray(r.bullets)||!r.bullets.length)throw Error('Each role needs a title, company and evidence bullets.');
    return {...r,bullets:r.bullets.map((b,bi)=>typeof b==='string'?{id:'r'+ri+'b'+bi,text:b}:{id:b.id??'r'+ri+'b'+bi,text:String(b.text)})};
  })};
}
export function tailor(profile,job){
  const p=makeProfile(profile);
  if(!job?.title?.trim()||!Array.isArray(job.requirements)||!job.requirements.length)throw Error('Each job needs its own title and explicit requirement phrases.');
  const req=unique(job.requirements.map(x=>String(x).trim()).filter(Boolean));
  if(!req.length)throw Error('Requirements cannot be empty.');
  const all=[...p.skills.map((text,i)=>({id:'s'+i,text,type:'skill'})),...p.roles.flatMap(r=>r.bullets.map(b=>({...b,type:'bullet'})))];
  const matches=req.map(term=>qualifyRequirement(term,all));
  const replacements=[];
  const adapt=(text,id,type)=>{
    let result=text;
    for(const m of matches){if(m.status==='not-evidenced')continue;const old=evidenceFor(text,m.term,type);if(!old||contains(result,m.term)||normalize(old)===normalize(m.term))continue;
      const next=substitute(result,old,m.term);if(next!==result)replacements.push({id,before:result,after:next,term:m.term,kind:'equivalent phrase'});result=next;
    }return result;
  };
  const score=(text,type)=>matches.filter(m=>m.status!=='not-evidenced'&&evidenceFor(text,m.term,type)).length;
  const sort=(items,getText,type)=>items.map((item,index)=>({item,index,score:score(getText(item),type)})).sort((a,b)=>b.score-a.score||a.index-b.index);
  const skills=sort(p.skills,x=>x,'skill').map(({item,index})=>adapt(item,'s'+index,'skill'));
  const roles=p.roles.map((r,ri)=>({...r,bullets:sort(r.bullets,x=>x.text,'bullet').map(({item,index},position)=>({...item,text:adapt(item.text,item.id,'bullet'),originalPosition:index+1,position:position+1}))}));
  const reordered=roles.flatMap(r=>r.bullets.filter(b=>b.originalPosition!==b.position).map(b=>({id:b.id,from:b.originalPosition,to:b.position})));
  const out={...p,skills,roles};const render=x=>[x.name,x.summary,'SKILLS',x.skills.join(' · '),'EXPERIENCE',...x.roles.flatMap(r=>[r.title+' | '+r.company+(r.dates?' | '+r.dates:''),...r.bullets.map(b=>'- '+b.text),''])].filter((v,i,a)=>v!==''||i!==a.length-1).join('\n');
  return {jobId:job.id,title:job.title,company:job.company??'',requirements:matches.map(m=>({term:m.term,status:m.status,evidence:m.hits.map(h=>({id:h.id,text:h.text})),uncertain:m.uncertain})),missing:matches.filter(m=>m.status==='not-evidenced').map(m=>m.term),replacements,reordered,sourceText:render(p),tailoredText:render(out),profile:out};
}
export function processBatch(profile,jobs){if(!Array.isArray(jobs)||!jobs.length)throw Error('Select at least one job.');if(jobs.length>20)throw Error('Prototype supports at most 20 jobs per batch.');const ids=jobs.map(j=>j.id);if(new Set(ids).size!==ids.length)throw Error('Job identifiers must be distinct.');return jobs.map(j=>tailor(profile,j));}
export const sampleProfile={name:'Jordan Example (fictional)',summary:'Quality assurance and systems analysis practitioner.',skills:['SQL','defect reporting','manual testing','requirements traceability','REST API testing','regression testing'],roles:[{title:'QA Analyst',company:'Example Systems',dates:'2021–2025',bullets:['Reviewed requirements and maintained requirements traceability for business workflows.','Performed manual testing and regression testing of application features.','Documented defects through defect reporting and tracked issue resolution.','Validated data using SQL and performed REST API testing.']}]};
export const sampleJobs=[
{id:'manual',title:'Manual QA Analyst',company:'Example A',requirements:['manual testing','bug reporting','regression testing']},
{id:'systems',title:'Systems Analyst',company:'Example B',requirements:['requirements traceability','SQL','RESTful API testing']},
{id:'automation',title:'Automation Engineer',company:'Example C',requirements:['Selenium','Python','regression testing']}
];