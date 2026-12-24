import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNewsService} from './news-service.mjs';
test('concurrent identical requests share one retrieval and cache',async()=>{let calls=0;const s=createNewsService(async()=>{calls++;return {articles:[]};});await Promise.all([s.load('AI'),s.load('AI')]);assert.equal((await s.load('AI')).cacheStatus,'fresh');assert.equal(calls,1);});
test('429 retries once and honors Retry-After',async()=>{let calls=0;const delays=[];const s=createNewsService(async()=>{if(++calls===1)throw Object.assign(new Error('limited'),{status:429,retryAfter:'20'});return {articles:[]};},{sleep:async ms=>delays.push(ms)});await s.load('AI');assert.deepEqual(delays,[20000]);assert.equal(calls,2);});
test('expired cache survives upstream failure',async()=>{let time=0,calls=0;const s=createNewsService(async()=>{if(++calls>1)throw Error('offline');return {articles:[]};},{now:()=>time,ttlMs:10});await s.load('AI');time=11;assert.equal((await s.load('AI')).cacheStatus,'stale');});
test('long retry hint is not bypassed',async()=>{let calls=0;const s=createNewsService(async()=>{calls++;throw Object.assign(Error('limited'),{status:429,retryAfter:'120'});},{sleep:async()=>assert.fail('must not retry early')});await assert.rejects(s.load('AI'),/limited/);assert.equal(calls,1);});
