const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
 const base='https://www.codeblockparty.com/Preview/';
 let ready=false;
 for(let i=0;i<18;i++){
 const r=await fetch(base+'?v=jobs-launch-'+Date.now(),{signal:AbortSignal.timeout(10000)});
 const h=await r.text();if(r.ok&&h.indexOf('<section id="career-hub"')<h.indexOf('<section id="shift-watch"')&&h.includes('wild-bush-6de5.codeblockparty.workers.dev/career-hub')&&h.includes('id="career-search-row"')&&h.includes('id="career-refresh" class="career-apply"')&&h.includes('class="career-toolbar"')&&h.includes('.hero #campaign h1{margin-left:-12px}')){const mod=await fetch(base+'news/currents-preview.mjs?v=verify-'+Date.now(),{signal:AbortSignal.timeout(10000)});if((await mod.text()).includes('openedStyle')&&mod.ok){ready=true;break}}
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
 await page.waitForSelector('#shift-watch .sw-grid h3 a',{timeout:25000});
 assert.equal(await page.locator('#shift-watch').getByRole('button',{name:/load live headlines|refresh headlines/i}).count(),0);
 const newslink=page.locator('#shift-watch .sw-grid h3 a').nth(1);const href=await newslink.getAttribute('href');assert.match(href,/^https?:/);await newslink.evaluate(a=>a.addEventListener('click',e=>e.preventDefault(),{once:true}));await newslink.click();assert.equal(await newslink.getAttribute('data-opened'),'true');assert.equal(await newslink.evaluate(a=>getComputedStyle(a).color),'rgb(183, 162, 243)');assert.equal(await newslink.getAttribute('href'),href);
 assert.equal(await page.locator('#shift-watch .sw-grid h3 a').count(),3);
 assert.deepEqual(errs,[]);
 console.log('PUBLIC MOBILE PASS:',count,';',six,'; 3 live Currents headline links; first Apply:',first);
 const mobileMargin=await page.locator('#campaign h1').evaluate(e=>getComputedStyle(e).marginLeft);assert.equal(mobileMargin,'0px');const desktop=await browser.newPage({viewport:{width:1440,height:900}});await desktop.goto(base+'?v=desktop-hero-'+Date.now(),{waitUntil:'domcontentloaded'});assert.equal(await desktop.locator('#campaign h1').evaluate(e=>getComputedStyle(e).marginLeft),'-12px');console.log('Desktop headline nudged left; mobile position unchanged');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
