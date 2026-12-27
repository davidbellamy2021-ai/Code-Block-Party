import test from 'node:test';
import assert from 'node:assert/strict';
import {MODEL,DIMENSIONS,embedTexts,prepareSnapshot,indexSnapshot,removeSnapshot,indexedSearch,analyzeBatch,cosine} from './vector-retrieval.mjs';
const ID='0123456789abcdef0123456789abcdef';
const vec=(x,y)=>[x,y,...Array(DIMENSIONS-2).fill(0)];
const records=[
 {id:'a',type:'bullet',text:'Helped customers resolve billing problems and answered their questions.'},
 {id:'b',type:'bullet',text:'No Python experience.'},
 {id:'c',type:'skill',text:'SQL'}
];
const makeAI=()=>({calls:[],async run(model,{text}){
 assert.equal(model,MODEL);this.calls.push(...text);
 // Intentionally stubbed; not a measure of actual model quality.
 return {data:text.map(t=>/customer|billing/i.test(t)?vec(1,0):/python/i.test(t)?vec(0,1):vec(1,1))};
}});
const setup=async()=>{const ai=makeAI();return {ai,snapshot:await prepareSnapshot({ai,records,snapshotId:ID})}};
test('same unresolved requirement across jobs embedded once, original evidence surfaced, not promoted',async()=>{
 const {ai,snapshot}=await setup();
 const out=await analyzeBatch({ai,snapshot,jobs:[{id:'j1',requirements:['customer service','SQL']},{id:'j2',requirements:['Customer Service','Python']}]});
 assert.equal(out.uniqueRequirements,3);assert.equal(out.embeddingQueries,2);
 assert.equal(ai.calls.filter(t=>/customer service/i.test(t)).length,1);
 const customer=out.decisions[0];assert.deepEqual(customer.jobIds,['j1','j2']);assert.equal(customer.status,'not-evidenced');
 assert.equal(customer.suggestions[0].id,'a');assert.equal(customer.suggestions[0].disposition,'review-only');
 assert.equal(out.decisions[1].status,'exact');assert.equal(out.decisions[1].suggestions.length,0);
 assert.equal(out.decisions[2].status,'not-evidenced');assert.equal(out.decisions[2].suggestions[0].id,'b');assert.equal(out.decisions[2].evidence.length,0);
});
test('Vectorize uses opaque snapshot namespace, excludes foreign or stale IDs, stores no text metadata',async()=>{
 const {ai,snapshot}=await setup();let written, removed;
 const index={async upsert(rows){written=rows;return {mutationId:'test'}},async deleteByIds(ids){removed=ids;return {mutationId:'del'}},async query(q,opts){
 assert.equal(opts.namespace,'b-'+ID);assert.equal(opts.returnValues,true);
 return {matches:[{id:'unrelated',score:1},{id:snapshot.records[0].vectorId,score:.9},{id:snapshot.records[1].vectorId,score:NaN}]};
 }};
 await indexSnapshot(index,snapshot);assert.equal(written.length,3);assert.ok(written.every(r=>!('metadata'in r)&&!('text'in r)));
 const result=await analyzeBatch({ai,snapshot,index,jobs:[{id:'j1',requirements:['customer service']}]});
 assert.deepEqual(result.decisions[0].suggestions.map(x=>x.id),['a']);
 await removeSnapshot(index,snapshot);assert.deepEqual(removed,snapshot.records.map(r=>r.vectorId));
});
test('invalid embedding model output fails without claiming qualifications',async()=>{
 await assert.rejects(embedTexts({run:async()=>({data:[[1,2]]})},['test']),/dimensions/);
 await assert.rejects(embedTexts({run:async()=>({data:[]})},['test']),/does not match/);
 assert.throws(()=>cosine(vec(0,0),vec(1,0)),/Invalid/);
});
test('invalid snapshot and inputs rejected',async()=>{
 await assert.rejects(prepareSnapshot({ai:makeAI(),records,snapshotId:'user@example.com'}),/opaque/);
 await assert.rejects(prepareSnapshot({ai:makeAI(),records:[records[0],records[0]],snapshotId:ID}),/unique/);
 const {ai,snapshot}=await setup();await assert.rejects(analyzeBatch({ai,snapshot,jobs:[{id:'j',requirements:['SQL']},{id:'j',requirements:['Python']}]}),/duplicate/);
});
test('empty index is not proof of missing qualification and offline route can still propose evidence',async()=>{
 const {ai,snapshot}=await setup();const jobs=[{id:'j',requirements:['customer service']}];
 const out=await analyzeBatch({ai,snapshot,jobs,index:{query:async()=>({matches:[]})}});
 assert.equal(out.decisions[0].status,'not-evidenced');assert.equal(out.decisions[0].suggestions.length,0);
 const local=await analyzeBatch({ai,snapshot,jobs});
 assert.equal(local.decisions[0].suggestions[0].id,'a');
});
