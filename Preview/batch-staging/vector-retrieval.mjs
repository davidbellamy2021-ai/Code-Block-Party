// BATCH next-stage semantic retrieval. Server-only; no live invocation by default.
// Similarity proposes evidence for review; it cannot promote a qualification.
import {qualifyRequirement} from './semantic-match.mjs';

export const MODEL = '@cf/baai/bge-m3';
export const DIMENSIONS = 1024;
const MAX_RECORDS = 100, MAX_TERMS = 100, MAX_TEXT = 4000, MAX_JOBS = 20;
function checkText(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_TEXT) throw Error('Invalid evidence or requirement text.');
  return value.trim();
}
function validateRecords(records) {
  if (!Array.isArray(records) || !records.length || records.length > MAX_RECORDS) throw Error('Expected 1–100 evidence records.');
  const ids = new Set();
  return records.map(r => {
    if (!r || typeof r.id !== 'string' || !r.id || ids.has(r.id) || !['bullet','skill'].includes(r.type)) throw Error('Evidence IDs must be unique and types valid.');
    ids.add(r.id);
    return {id:r.id, type:r.type, text:checkText(r.text)};
  });
}
function vector(v) {
  if (!Array.isArray(v) || v.length !== DIMENSIONS || v.some(x=>typeof x!=='number'||!Number.isFinite(x)) || !v.some(x=>x!==0)) throw Error('Invalid embedding dimensions or values.');
  return v;
}
export async function embedTexts(ai, texts) {
  if (!Array.isArray(texts)||!texts.length||texts.length>MAX_RECORDS+MAX_TERMS) throw Error('Embedding input limit exceeded.');
  const clean = texts.map(checkText);
  const all=[];
  // Limit request size; avoid a call for every job or evidence line.
  for(let i=0;i<clean.length;i+=16) {
    const chunk=clean.slice(i,i+16);
    const result=await ai.run(MODEL,{text:chunk});
    if(!Array.isArray(result?.data)||result.data.length!==chunk.length) throw Error('Embedding response does not match input.');
    all.push(...result.data.map(vector));
  }
  return all;
}
// An opaque, server-generated snapshot ID, never supplied by a public client.
// Snapshot IDs must be new per dossier revision: avoids stale results and collisions.
function namespace(snapshotId) {
  if(typeof snapshotId!=='string'||!/^[a-f0-9]{32}$/.test(snapshotId))throw Error('Expected opaque snapshot ID.');
  return 'b-'+snapshotId;
}
export function cosine(a,b) {
  a=vector(a); b=vector(b); let dot=0,aa=0,bb=0;
  for(let i=0;i<DIMENSIONS;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}
  const result=dot/(Math.sqrt(aa)*Math.sqrt(bb));
  if(!Number.isFinite(result))throw Error('Invalid similarity.');
  return Math.max(-1,Math.min(1,result));
}
export async function prepareSnapshot({ai,records,snapshotId}) {
  const ns=namespace(snapshotId), evidence=validateRecords(records);
  const values=await embedTexts(ai,evidence.map(r=>r.text));
  return {namespace:ns, records:evidence.map((r,i)=>({...r,vectorId:ns+'-'+i,values:values[i]}))};
}
// Cloudflare indexing is asynchronous. Calling code must wait for visibility
// before enabling indexed search; local search remains usable meanwhile.
export async function indexSnapshot(index,snapshot) {
  return index.upsert(snapshot.records.map(r=>({id:r.vectorId,namespace:snapshot.namespace,values:r.values})));
}
export async function removeSnapshot(index,snapshot) {
  return index.deleteByIds(snapshot.records.map(r=>r.vectorId));
}
export function localSearch(snapshot, query, topK) {
  return snapshot.records.map(r=>({id:r.vectorId,score:cosine(query,r.values)})).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,topK);
}
export async function indexedSearch(index,snapshot,query,topK) {
  vector(query);
  const out=await index.query(query,{namespace:snapshot.namespace,topK,returnValues:true,returnMetadata:'none'});
  if(!Array.isArray(out?.matches))throw Error('Malformed Vectorize response.');
  const own=new Set(snapshot.records.map(r=>r.vectorId));
  // Never accept records from other candidates, stale snapshots, or fabricated IDs.
  return out.matches.filter(r=>own.has(r.id)&&typeof r.score==='number'&&Number.isFinite(r.score)&&r.score>=-1&&r.score<=1).map(r=>({id:r.id,score:r.score}));
}
export async function analyzeBatch({ai,snapshot,jobs,index=null,topK=5}) {
  if(!Number.isInteger(topK)||topK<1||topK>10)throw Error('Invalid topK.');
  if(!Array.isArray(jobs)||!jobs.length||jobs.length>MAX_JOBS)throw Error('Expected 1–20 jobs.');
  const terms=new Map(), ids=new Set();
  for(const job of jobs){
    if(!job||typeof job.id!=='string'||!job.id||ids.has(job.id)||!Array.isArray(job.requirements)||!job.requirements.length)throw Error('Invalid or duplicate job.');
    ids.add(job.id);
    for(const item of job.requirements){
      const term=checkText(item), key=term.toLowerCase().replace(/\s+/g,' ');
      if(!key)throw Error('Empty requirement.');
      if(!terms.has(key))terms.set(key,{term,jobIds:new Set()});
      terms.get(key).jobIds.add(job.id);
    }
  }
  if(terms.size>MAX_TERMS)throw Error('Batch exceeds 100 unique requirements.');
  const records=snapshot.records.map(({id,type,text})=>({id,type,text}));
  const items=[...terms.values()].map(x=>({...x,decision:qualifyRequirement(x.term,records)}));
  const unresolved=items.filter(x=>x.decision.status==='not-evidenced');
  const queries=unresolved.length?await embedTexts(ai,unresolved.map(x=>x.term)):[];
  const byVector=new Map(snapshot.records.map(r=>[r.vectorId,r]));
  for(let i=0;i<unresolved.length;i++){
    const item=unresolved[i];
    const results=index?await indexedSearch(index,snapshot,queries[i],topK):localSearch(snapshot,queries[i],topK);
    const seen=new Set();
    item.suggestions=results.filter(r=>byVector.has(r.id)&&!seen.has(r.id)&&seen.add(r.id)).map(r=>{
      const source=byVector.get(r.id);
      return {id:source.id,text:source.text,similarity:r.score,disposition:'review-only'};
    });
  }
  return {uniqueRequirements:terms.size, embeddingQueries:unresolved.length, decisions:items.map(({term,jobIds,decision,suggestions=[]})=>({term,jobIds:[...jobIds],status:decision.status,evidence:decision.hits.map(({id,text})=>({id,text})),uncertain:decision.uncertain,suggestions}))};
}
