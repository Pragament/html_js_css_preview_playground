// Which sign-in server the page calls, and which LevelUp the quiz editor answers, for each site address.
// Everything is served from this folder; no request leaves the browser.
// Run from the repository root with Playwright installed or PLAYWRIGHT_MODULE configured.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const LIVE='https://levelup.technikh.com',DEV='https://levelup.dev.technikh.com';
const sites=[
 {host:'htmlstudio.technikh.com',sso:'sso.technikh.com',answers:LIVE,ignores:DEV},
 {host:'htmlstudio.dev.technikh.com',sso:'sso.dev.technikh.com',answers:DEV,ignores:LIVE},
];
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_EXECUTABLE} : {})});
 try {
  for(const site of sites){
   const page=await browser.newPage(),ssoHosts=new Set();
   await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(/^sso\./.test(url.hostname)){ssoHosts.add(url.hostname);return route.fulfill({status:401,headers:{'Access-Control-Allow-Origin':`https://${site.host}`,'Access-Control-Allow-Credentials':'true'},json:{error:{code:'SIGN_IN_REQUIRED',message:'Sign in.'}}});}
    if(/^levelup\./.test(url.hostname)) return route.fulfill({contentType:'text/html',body:`<iframe src="https://${site.host}/quiz-embed.html"></iframe>`});
    if(url.hostname!==site.host) return route.fulfill({body:'',contentType:'text/javascript'});
    const name=url.pathname==='/'?'index.html':url.pathname.slice(1);if(!fs.existsSync(name)) return route.fulfill({status:404,body:''});
    // The inline module is the unrelated Firebase sign-in, which cannot load offline.
    let body=fs.readFileSync(name);if(name==='index.html') body=body.toString().replace(/<script type="module">[\s\S]*?<\/script>/,'');
    route.fulfill({body,contentType:name.endsWith('.css')?'text/css':name.endsWith('.js')?'text/javascript':name.endsWith('.json')?'application/json':'text/html'});
   });
   const asked=page.waitForRequest(request=>/^https:\/\/sso\./.test(request.url()),{timeout:15000});
   await page.goto(`https://${site.host}/`);await asked;
   assert.deepEqual([...ssoHosts],[site.sso],site.host);
   for(const [origin,expected] of [[site.answers,'<p>starter</p>'],[site.ignores,'']]){
    await page.goto(origin+'/',{waitUntil:'load'});
    await page.evaluate(target=>document.querySelector('iframe').contentWindow.postMessage({type:'LEVELUP_CODE_INIT',code:'<p>starter</p>'},target),`https://${site.host}`);
    await page.waitForTimeout(400);
    const frame=page.frames().find(f=>f.url().includes('/quiz-embed.html'));
    const code=await frame.evaluate(()=>document.querySelector('textarea').value);
    assert.equal(code.includes('<p>starter</p>'),Boolean(expected),`${site.host} with ${origin}`);
   }
   await page.close();
  }
  console.log('PASS: live and dev sites use their own sign-in server and LevelUp');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
