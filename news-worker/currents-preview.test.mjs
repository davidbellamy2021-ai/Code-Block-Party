import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from '../Preview/news/currents-preview.mjs';
function el(){return {children:[],style:{},attrs:{},events:{},textContent:'',before(x){this.beforeEl=x},after(x){this.afterEl=x},append(...children){this.children.push(...children)},replaceChildren(){this.children=[];this.textContent=''},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,f){this.events[k]=f}}}
function setup(loader){
 const heads=[el(),el(),el()],tabs=Array.from({length:4},el),topic=el(),label=el(),note=el(),status=el(),grid=el();
 const elements={'.sw-lead h3':heads[0],'.sw-a':heads[1],'.sw-b':heads[2],'.sw-topic':topic,'.row.between .muted':label,'.sw-lead .muted':note,':scope > p:last-child':status,'.sw-grid':grid};
 globalThis.document={createElement:el};
 start({querySelectorAll:()=>tabs,querySelector:k=>elements[k]}, {loader,now:()=>1700000000000});
 return {heads,tabs,label,status,button:grid.beforeEl.children[0]};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('Currents UI labels linked publisher headlines and changes category',async()=>{
 const called=[];const ui=setup(async(base,i)=>{called.push(i); assert.match(base,/sweet-dew-4c08/);return {at:1700000000000,status:'fresh',rows:[{title:'Example headline '+i,url:'https://example.com/story',source:'example.com'}]}});
 assert.match(ui.label.textContent,/sample/);ui.button.events.click();await flush();
 assert.match(ui.label.textContent,/Live linked headlines/);assert.equal(ui.heads[0].children[0].href,'https://example.com/story');
 ui.tabs[1].events.click();await flush();assert.deepEqual(called,[0,1]);assert.equal(ui.heads[0].children[0].textContent,'Example headline 1');
});
test('Currents UI clearly labels samples on unavailable cache',async()=>{
 const ui=setup(async()=>{throw new Error('unavailable')});ui.button.events.click();await flush();assert.match(ui.status.textContent,/Live headlines not available yet/);assert.match(ui.label.textContent,/sample/);assert.equal(ui.heads[0].children.length,0);
});
