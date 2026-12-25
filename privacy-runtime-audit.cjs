const {chromium}=require('playwright');
(async()=>{const browser=await chromium.launch({headless:true});for(const path of ['/','/Preview/']){
 const context=await browser.newContext({viewport:{width:390,height:844}});const page=await context.newPage();
 const requests=new Map();page.on('request',r=>{try{const u=new URL(r.url());if(['https:','http:'].includes(u.protocol)){const k=u.hostname+' '+r.resourceType()+' '+r.method();requests.set(k,(requests.get(k)||0)+1)}}catch{}});
 await page.goto('https://www.codeblockparty.com'+path+'?v=privacy-audit-'+Date.now(),{waitUntil:'domcontentloaded'});await page.waitForTimeout(4500);
 const controls=await page.locator('form input,form select,form textarea').evaluateAll(es=>es.map(e=>({name:e.name,type:e.type,required:e.required,placeholder:e.placeholder||'',label:(e.labels?.[0]?.innerText||'').slice(0,150)})).filter(e=>e.type!=='hidden'));
 const cookies=(await context.cookies()).map(c=>({domain:c.domain,name:c.name,secure:c.secure,httpOnly:c.httpOnly,sameSite:c.sameSite}));
 const storage=await page.evaluate(()=>({local:Object.keys(localStorage),session:Object.keys(sessionStorage)}));
 const privacyLinks=await page.locator('a').evaluateAll(a=>a.filter(x=>/privacy|terms of service|terms and conditions|cookie policy/i.test(x.innerText||'')).map(x=>({label:x.innerText,href:x.href})));
 console.log('READ ONLY AUDIT',path,JSON.stringify({requests:[...requests],controls,cookies,storage,privacyLinks}));await context.close();
 }await browser.close()})().catch(e=>{console.error(e);process.exit(1)});
