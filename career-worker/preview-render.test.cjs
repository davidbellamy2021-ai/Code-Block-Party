const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
 let errors=[];page.on('pageerror',e=>errors.push(e.message));
 const job=(i,qual)=>({title:'Fixture role '+i,company:'Fixture company',sourceUrl:'https://himalayas.app/companies/fixture/jobs/role-'+i,applyUrl:'https://himalayas.app/companies/fixture/jobs/role-'+i+'?utm_source=api',locations:['United States'],categories:['Technology'],salary:{min:qual?120000:60000,max:qual?150000:80000,currency:'USD',period:'annual'},sixFigureAnnualUSD:qual});
 const all=Array.from({length:8},(_,i)=>job(i,i<4));let failure=false;
 await page.route('https://wild-bush-6de5.codeblockparty.workers.dev/career-hub?*',async route=>{
 const six=new URL(route.request().url()).searchParams.get('view')==='six-figure';
 await route.fulfill({status:failure?503:200,headers:{'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body:JSON.stringify({source:'Himalayas',status:'fresh',retrievedAt:new Date().toISOString(),jobs:six?all.filter(j=>j.sixFigureAnnualUSD):all})});
 });
 await page.route('https://sweet-dew-4c08.codeblockparty.workers.dev/**',route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body:JSON.stringify({status:'fresh',source:'Currents API',retrievedAt:new Date().toISOString(),articles:[{title:'News fixture',publisher:'example.com',url:'https://example.com/news',published:new Date().toISOString()}]})}));
 await page.goto('http://localhost:8123/Preview/');
 await page.waitForSelector('#career-results .career-job');await page.waitForSelector('#collection .career-job');
 assert.equal(await page.locator('#career-results .career-job').count(),6);
 assert.equal(await page.locator('#collection .career-job').count(),3);
 assert.equal(await page.locator('#career-results .career-apply').first().getAttribute('href'),all[0].applyUrl);
 await page.locator('#career-next').click();assert.equal(await page.locator('#career-results .career-job').count(),2);
 await page.locator('#career-search').fill('role 7');assert.equal(await page.locator('#career-results .career-job').count(),1);
 assert.match(await page.locator('#career-results').innerText(),/Fixture role 7/);
 await page.locator('#next').click();assert.equal(await page.locator('#collection .career-job').count(),1);
 failure=true;await page.locator('#career-refresh').click();await page.waitForFunction(()=>document.querySelector('#career-status').textContent.includes('temporarily unavailable'));
 assert.equal(await page.locator('#career-results .career-job').count(),0);assert.equal(await page.locator('#collection .career-job').count(),0);
 assert.deepEqual(errors,[]);console.log('Mobile Career Hub rendering, original Apply links, paging, search, six-figure filter, failure state and no JS errors: PASS');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
