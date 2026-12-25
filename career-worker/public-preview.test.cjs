const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
 const base='https://www.codeblockparty.com/Preview/';
 let ready=false;
 for(let i=0;i<18;i++){
 const r=await fetch(base+'?v=jobs-launch-'+Date.now(),{signal:AbortSignal.timeout(10000)});
 const h=await r.text();if(r.ok&&h.includes('wild-bush-6de5.codeblockparty.workers.dev/career-hub')&&h.includes('id="career-search-row"')&&h.includes('id="career-refresh" class="career-apply"')&&h.includes('class="career-toolbar"')){ready=true;break}
 await new Promise(r=>setTimeout(r,10000));
 }
 assert.ok(ready,'Preview deployment has not propagated yet');
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
 const errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.goto(base+'?v=jobs-launch-'+Date.now(),{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#career-results .career-job',{timeout:25000});
 await page.waitForSelector('#collection .career-job');
 const searchBox=await page.locator('#career-search').boundingBox(),searchButton=await page.locator('#career-refresh').boundingBox();assert.equal(await page.locator('#career-refresh').innerText(),'Search');assert.equal(await page.locator('.career-toolbar #career-heading').count(),1);assert.equal(await page.locator('.career-toolbar #career-search').count(),1);assert.equal(await page.locator('.career-toolbar a[href="https://himalayas.app/"]').count(),1);assert.equal(await page.locator('#career-heading').evaluate(e=>getComputedStyle(e).color),'rgb(168, 85, 247)');assert.equal(await page.locator('#career-refresh').evaluate(el=>getComputedStyle(el).backgroundColor),await page.locator('#career-results .career-apply').first().evaluate(el=>getComputedStyle(el).backgroundColor));assert.ok(searchBox&&searchButton&&searchButton.x>=searchBox.x+searchBox.width&&Math.abs(searchBox.y-searchButton.y)<2,'Search input and button must share row');await page.locator('#career-search').fill('director');await page.locator('#career-refresh').click();await page.waitForFunction(()=>document.querySelector('#career-status').textContent.includes('U.S.-inclusive job selection'));assert.equal(await page.locator('#career-search').inputValue(),'director');await page.locator('#career-search').fill('');const count=await page.locator('#career-count').innerText(),six=await page.locator('#six-status').innerText();
 assert.equal(await page.locator('#career-results .career-job').count(),6);
 assert.equal(await page.locator('#collection .career-job').count(),3);
 const first=await page.locator('#career-results .career-apply').first().getAttribute('href');
 assert.equal(new URL(first).hostname,'himalayas.app');assert.match(first,/utm_source=api/);
 assert.match(await page.locator('#career-status').innerText(),/U.S.-inclusive job selection/);
 await page.locator('#shift-watch').getByRole('button',{name:'Load live headlines'}).click();
 await page.waitForSelector('#shift-watch .sw-grid h3 a',{timeout:25000});
 assert.equal(await page.locator('#shift-watch .sw-grid h3 a').count(),3);
 assert.deepEqual(errs,[]);
 console.log('PUBLIC MOBILE PASS:',count,';',six,'; 3 live Currents headline links; first Apply:',first);
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
