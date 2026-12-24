import assert from 'node:assert/strict';
import {fetchArticles} from './gdelt.mjs';
import {createNewsService} from '../news-service.mjs';
const service=createNewsService(fetchArticles);
const {articles,metrics}=await service.load('"artificial intelligence" sourcelang:english',{maxRecords:10});
console.log(JSON.stringify({metrics,images:articles.filter(a=>a.imageUrl).length},null,2));
assert.ok(articles.length>0,'Live query returned no usable articles');
assert.equal(new Set(articles.map(a=>a.id)).size,articles.length);
assert.equal(metrics.received,metrics.invalid+metrics.duplicates+metrics.normalized);
for(const a of articles){assert.ok(a.headline);assert.ok(['http:','https:'].includes(new URL(a.articleUrl).protocol));assert.equal(a.provider,'gdelt');}
console.log('Live integration validation passed');
