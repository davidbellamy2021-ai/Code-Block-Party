const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{const base='https://www.codeblockparty.com/Preview/';let ready=false;
 for(let i=0;i<20;i++){const r=await fetch(base+'?v=one-collection-'+Date.now(),{signal:AbortSignal.timeout(10000)}),h=await r.text();if(r.ok&&h.includes('six-figure-collection.mjs?v=1')&&!h.includes('id="collection"')){const m=await fetch(base+'career/six-figure-collection.mjs?v=verify-'+Date.now(),{signal:AbortSignal.timeout(10000)});if(m.ok&&(await m.text()).includes('pay.min>400000')){ready=true;break}}await new Promise(r=>setTimeout(r,10000))}
 assert.ok(ready,'Live Preview not updated');
 const browser=await chromium.launch({headless:true});
 for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
 const p=await browser.newPage({viewport});let errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(base+'?v=one-collection-'+Date.now(),{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#career-results .career-job',{timeout:25000});await p.waitForSelector('#shift-watch .sw-grid h3 a',{timeout:25000});
 assert.equal(await p.locator('#career-heading').innerText(),'The Six-Figure Collection');
 assert.equal(await p.locator('#collection').count(),0);assert.equal(await p.locator('#career-six').getAttribute('aria-pressed'),'true');
 assert.equal(await p.locator('#career-results').getByText('AI Researcher / Engineer',{exact:true}).count(),0);assert.equal(await p.locator('#career-results').getByText(/overnight.*diagnostic radiologist/i).count(),0);const six=await p.locator('#career-count').innerText();assert.match(six,/\d+ matching six-figure jobs/);assert.match(six,/\$100K–\$400K/);assert.equal(await p.locator('#career-results .career-job').count(),6);assert.equal(await p.locator('#career-results .career-job .eyebrow').first().innerText(),'REMOTE');
 const source=await p.locator('#career-results .career-apply').first().getAttribute('href');assert.match(source,/^https:\/\/himalayas\.app\/.*utm_source=api/);
 await p.locator('#career-all').click();const all=await p.locator('#career-count').innerText();assert.match(all,/\d+ matching jobs/);assert.equal(await p.locator('#career-results .career-job').count(),6);
 await p.locator('#career-search').fill('director');await p.locator('#career-refresh').click();await p.waitForFunction(()=>document.querySelector('#career-status').textContent.includes('U.S.-inclusive job selection'));assert.equal(await p.locator('#career-search').inputValue(),'director');await p.locator('#career-search').fill('AI Researcher / Engineer');assert.equal(await p.locator('#career-results .career-job').count(),0);await p.locator('#career-search').fill('diagnostic radiologist');assert.equal(await p.locator('#career-results').getByText(/overnight.*diagnostic radiologist/i).count(),0);
 assert.equal(await p.locator('#shift-watch .sw-grid h3 a').count(),3);assert.equal(await p.locator('#shift-watch').getByRole('button',{name:/load live headlines|refresh headlines/i}).count(),0);
 assert.ok(!(await p.locator('.sw-lead').evaluate(e=>getComputedStyle(e).backgroundImage)).includes('gateway'));
 await p.locator('#career-search').fill('');await p.locator('#career-six').click();let checked=0;while(true){for(const row of await p.locator('#career-results .career-job .salary').allTextContents()){const nums=Array.from(row.matchAll(/\$([0-9,]+)/g),m=>Number(m[1].replaceAll(',','')));assert.ok(nums.length&&nums.every(x=>x>=100000&&x<=400000),row);checked++}if(await p.locator('#career-next').isDisabled())break;await p.locator('#career-next').click()}assert.equal(checked,Number(six.match(/^\d+/)[0]));console.log('All displayed six-figure salaries within cap:',checked);const news=p.locator('#shift-watch .sw-grid h3 a').first();
 assert.equal(await news.evaluate(e=>getComputedStyle(e).color),'rgb(183, 162, 243)');await news.evaluate(a=>a.addEventListener('click',e=>e.preventDefault(),{once:true}));await news.click();assert.equal(await news.evaluate(e=>getComputedStyle(e).color),'rgb(163, 160, 179)');
 assert.match(await p.locator('#campaign h1').innerText(),/^We help people make sense of economic opportunities in technology\./);assert.equal(await p.locator('#campaign h1').evaluate(e=>getComputedStyle(e).color),'rgb(183, 162, 243)');assert.deepEqual(errs,[]);
 console.log('PUBLIC PASS',viewport.width,six,'|',all,'| lavender default, dimmed opened links, one gateway, no duplicate list, live news and original Apply link');await p.close();
 }await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
