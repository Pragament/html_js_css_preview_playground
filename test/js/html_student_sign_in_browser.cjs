// Student sign-in with a class PIN, first password and own password. The sign-in server is stubbed.
// Run from the repository root with Playwright installed or PLAYWRIGHT_MODULE configured.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_EXECUTABLE} : {})});
 try {
  const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[],sent=[];page.on('pageerror',e=>errors.push(e.message));
  let password=null,signedIn=false;
  await page.addInitScript(()=>{window.CodeMirror={commands:{},fromTextArea(textarea){const wrapper=document.createElement('div');textarea.after(wrapper);let value=textarea.value;
   return {state:{},focus(){},getValue:()=>value,setValue(v){value=v;},refresh(){},on(){},getWrapperElement:()=>wrapper,historySize:()=>({undo:0,redo:0}),getCursor:()=>({line:0,ch:0})};}};});
  await page.route('**/*',route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.hostname==='sso.technikh.com'){
    const headers={'Access-Control-Allow-Origin':'https://htmlstudio.test','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'content-type,x-csrf-token'};
    const json=(status,body)=>route.fulfill({status,headers,json:body}),body=request.postData()?request.postDataJSON():{};
    if(request.method()==='OPTIONS') return route.fulfill({status:204,headers});
    const session={student:{name:'Test A'},accountKey:'a',csrfToken:'c',expiresAt:Date.now()+60000,passwords:true,mustSetPassword:!password};
    if(url.pathname==='/api/auth/session') return signedIn ? json(200,session) : json(401,{error:{code:'SIGN_IN_REQUIRED',message:'Sign in.'}});
    if(url.pathname==='/api/auth/logout'){signedIn=false;return route.fulfill({status:204,headers});}
    if(url.pathname.endsWith('/action')) return json(200,{data:[]});
    sent.push({path:url.pathname,body});
    const ok=url.pathname.endsWith('/password')||body.method==='class_pin' ? body.classPin==='123456'&&body.phone==='9990000001' : password&&body.password===password;
    if(!ok) return json(401,{error:{code:'STUDENT_REJECTED',message:"Those details didn't work."}});
    if(url.pathname.endsWith('/password')) password=body.newPassword;
    signedIn=true;return json(200,{...session,mustSetPassword:!password});
   }
   if(url.pathname==='/api/config/get') return route.fulfill({headers:{'Access-Control-Allow-Origin':'https://htmlstudio.test','Access-Control-Allow-Headers':'content-type'},json:{success:true,name:'Mock School',config:{url:'https://mockschool.supabase.co',anonKey:'sb_publishable_mock',sso:true}}});
   if(url.hostname!=='htmlstudio.test') return route.fulfill({body:'',contentType:'text/javascript'});
   const name=url.pathname==='/'?'index.html':url.pathname.slice(1);if(!fs.existsSync(name)) return route.fulfill({status:404,body:''});
   // The inline module is the unrelated Firebase sign-in, which cannot load offline.
   let body=fs.readFileSync(name);if(name==='index.html') body=body.toString().replace(/<script type="module">[\s\S]*?<\/script>/,'');
   route.fulfill({body,contentType:name.endsWith('.css')?'text/css':name.endsWith('.js')?'text/javascript':name.endsWith('.json')?'application/json':'text/html'});
  });
  await page.goto('https://htmlstudio.test/');await page.waitForFunction(()=>document.getElementById('student-button').onclick);
  await page.evaluate(()=>document.getElementById('student-button').click());
  await page.fill('#student-pin','5050');await page.fill('#student-admission','A1');await page.fill('#student-class-pin','000000');await page.fill('#student-phone','9990000001');
  await page.click('#student-signin-submit');await page.waitForFunction(()=>/didn't work/.test(document.getElementById('student-signin-error').textContent));
  assert.equal(await page.inputValue('#student-class-pin')+await page.inputValue('#student-phone'),'');
  await page.fill('#student-class-pin','123456');await page.fill('#student-phone','9990000001');await page.click('#student-signin-submit');
  await page.waitForSelector('#student-cloud-dialog[open] #student-cloud-password:not([hidden])');
  await page.click('#student-cloud-set-password');const field=name=>page.locator(`.student-password-dialog input[name="${name}"]`);
  assert.equal(await field('pin').inputValue(),'5050');
  for(const [name,value] of Object.entries({admission:'A1',phone:'9990000001',classPin:'123456',newPassword:'a good password',repeat:'a good password'})) await field(name).fill(value);
  await page.click('.student-password-dialog button[type=submit]');await page.waitForSelector('.student-password-dialog',{state:'detached'});
  assert.equal(await page.locator('#student-cloud-password').isVisible(),false);
  await page.click('#student-cloud-signout');await page.waitForSelector('#student-cloud-dialog:not([open])',{state:'attached'});
  await page.evaluate(()=>document.getElementById('student-button').click());await page.check('input[name="student-method"][value="password"]');
  assert.equal(await page.locator('#student-class-pin').isVisible(),false);
  await page.fill('#student-admission','A1');await page.fill('#student-password','a good password');await page.click('#student-signin-submit');
  await page.waitForSelector('#student-cloud-dialog[open]');
  assert.deepEqual(sent.at(-1).body,{method:'password',admission:'A1',password:'a good password',pin:'5050',school:'https://mockschool.supabase.co'});
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage})),/a good password|123456|9990000001/);
  assert.deepEqual(errors,[]);console.log('PASS: class PIN, first password and own password sign-in');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
