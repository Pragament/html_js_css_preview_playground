// The "sso" setting in the school's PIN record: shared sign-in on, or off for HTML Studio.
// The PIN service, the sign-in server and the school's database are stubbed; no request leaves the browser.
// Run from the repository root with Playwright installed or PLAYWRIGHT_MODULE configured.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const SITE='https://htmlstudio.dev.technikh.com',SCHOOL='https://mockschool.supabase.co',HOUR=3600000;
const cases=[['on for every app',true,false],['on for HTML Studio',{htmlstudio:true},false],['no setting',undefined,true],['off for every app',false,true],['on for another app',{levelup:true},true]];
async function check(browser,label,sso,off){
 const context=await browser.newContext({viewport:{width:1280,height:900}}),errors=[],shared=[],direct=[],saved=new Map();
 let cookie=false,token=null,pinCalls=0;
 // The same two actions behind both ways of signing in.
 const cloud=(action,payload)=>{
  if(action==='list') return [...saved.values()].map(({id,title,version,updated_at})=>({id,title,version,updated_at}));
  if(action==='load') return saved.get(payload.id);
  const next={id:payload.id,title:payload.document.title,document:payload.document,version:(saved.get(payload.id)?.version||0)+1,updated_at:new Date().toISOString()};
  saved.set(next.id,next);return next;
 };
 await context.addInitScript(()=>{window.CodeMirror={commands:{},fromTextArea(textarea){const wrapper=document.createElement('div');textarea.after(wrapper);let value=textarea.value;
  return {state:{},focus(){},getValue:()=>value,setValue(v){value=v;},refresh(){},on(){},getWrapperElement:()=>wrapper,historySize:()=>({undo:0,redo:0}),getCursor:()=>({line:0,ch:0})};}};});
 await context.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  const headers={'Access-Control-Allow-Origin':SITE,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'content-type,x-csrf-token,apikey'};
  const json=(status,body)=>route.fulfill({status,headers,json:body}),body=()=>request.postData()?request.postDataJSON():{};
  if(url.origin===SITE){
   const name=url.pathname==='/'?'index.html':url.pathname.slice(1);if(!fs.existsSync(name)) return route.fulfill({status:404,body:''});
   // The inline module is the unrelated Firebase sign-in, which cannot load offline.
   let file=fs.readFileSync(name);if(name==='index.html') file=file.toString().replace(/<script type="module">[\s\S]*?<\/script>/,'');
   return route.fulfill({body:file,contentType:name.endsWith('.css')?'text/css':name.endsWith('.js')?'text/javascript':name.endsWith('.json')?'application/json':'text/html'});
  }
  if(request.method()==='OPTIONS') return route.fulfill({status:204,headers});
  if(url.pathname==='/api/config/get'){pinCalls++;return json(200,{success:true,name:'Mock School',config:{url:SCHOOL,anonKey:'sb_publishable_mock',...(sso===undefined?{}:{sso})}});}
  if(url.hostname==='sso.dev.technikh.com'){
   const sent=body();shared.push({path:url.pathname,body:sent});
   const session={student:{name:'Test A'},accountKey:'a',csrfToken:'c',expiresAt:Date.now()+HOUR,passwords:true,mustSetPassword:false};
   if(url.pathname==='/api/auth/login'){if(sent.classPin!=='123456') return json(401,{error:{code:'STUDENT_REJECTED',message:"Those details didn't work."}});cookie=true;return json(200,session);}
   if(!cookie) return json(401,{error:{code:'SIGN_IN_REQUIRED',message:'Sign in.'}});
   if(url.pathname==='/api/auth/session') return json(200,session);
   if(url.pathname==='/api/auth/logout'){cookie=false;return route.fulfill({status:204,headers});}
   return json(200,{data:url.pathname.includes('/levelup/')?[]:cloud(sent.action,sent.payload)});
  }
  if(url.origin===SCHOOL){
   const name=url.pathname.split('/').pop(),sent=body();direct.push({name,body:sent});
   if(name==='verify_student_class_pin'){if(sent.class_pin!=='123456') return json(200,{success:false});token='tab-token';return json(200,{success:true,token});}
   const live=token&&sent.session_token===token;
   if(name==='student_session') return json(200,live?{name:'Test A',student_id:'s',school_id:'c',expires_at:new Date(Date.now()+HOUR).toISOString(),must_set_password:false}:null);
   if(!live) return json(403,{code:'42501',message:'Student session is unavailable.'});
   if(name==='student_sign_out'){token=null;return route.fulfill({status:204,headers});}
   return json(200,sent.app==='levelup'?[]:cloud(sent.action,sent.payload));
  }
  return route.fulfill({body:'',contentType:'text/javascript'});
 });
 const open=async()=>{const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(SITE+'/');await page.waitForFunction(()=>document.getElementById('assigned-activities').onclick);return page;};
 const button=page=>page.locator('#student-button').textContent();
 const page=await open(),press=id=>page.evaluate(target=>document.getElementById(target).click(),id);
 const signIn=async classPin=>{await page.fill('#student-pin','5050');await page.fill('#student-admission','ADM-1');await page.fill('#student-class-pin',classPin);await page.fill('#student-phone','9990000001');await page.click('#student-signin-submit');};
 await page.waitForTimeout(300);const beforePin=shared.length;
 await press('student-button');await signIn('000000');await page.waitForFunction(()=>/didn't work/.test(document.getElementById('student-signin-error').textContent));
 await signIn('123456');await page.waitForSelector('#student-cloud-dialog[open]');assert.equal(await page.textContent('#student-cloud-name'),'Test A');
 // Save, save again as the same project, and open it.
 await page.evaluate(()=>window.htmlEditor.setValue('<h1>Mine</h1>'));await page.fill('#student-cloud-title','My page');
 for(const version of [1,2]){await page.click('#student-cloud-save');await page.waitForFunction(v=>document.getElementById('student-cloud-status').textContent.includes(`(version ${v})`),version);}
 assert.equal(saved.size,1);await page.evaluate(()=>window.htmlEditor.setValue(''));page.on('dialog',d=>d.accept());
 await page.click('button[aria-label="Open My page"]');await page.waitForFunction(()=>window.htmlEditor.getValue()==='<h1>Mine</h1>');
 assert.doesNotMatch(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage})),/123456|9990000001|ADM-1/);
 // Still signed in after a refresh; assigned activities use the same session.
 await page.reload();await page.waitForFunction(()=>/My cloud/.test(document.getElementById('student-button').textContent));
 await press('assigned-activities');await page.waitForFunction(()=>document.querySelector('dialog[aria-label="Assigned activities"] [role=status]')?.textContent==='No activities assigned.');
 if(off) assert.deepEqual([direct.at(-1).body.app,direct.at(-1).body.action,direct.at(-1).body.payload.studio],['levelup','activities','html']);
 await page.click('dialog[aria-label="Assigned activities"] button');
 // Code in the preview cannot read the page's storage, where the direct session is kept.
 const seen=await page.evaluate(()=>new Promise(resolve=>{addEventListener('message',e=>{if(e.data?.probe) resolve(e.data.probe);});
  document.getElementById('preview').srcdoc='<script>let r="blocked";try{r="read "+parent.sessionStorage.length}catch{}parent.postMessage({probe:r},"*")<\/script>';}));
 assert.equal(seen,'blocked');
 const tab=await open();await tab.waitForTimeout(400);assert.match(await button(tab),off?/Student sign in/:/My cloud/);await tab.close();
 await press('student-button');await page.click('#student-cloud-signout');await page.waitForFunction(()=>/Student sign in/.test(document.getElementById('student-button').textContent));
 await page.reload();await page.waitForTimeout(400);assert.match(await button(page),/Student sign in/);
 assert.equal(pinCalls,1);assert.deepEqual(errors,[]);
 if(off){assert.equal(shared.length,beforePin);assert.equal(token,null);assert.equal(direct[0].body.phone,'+919990000001');}
 else {assert.deepEqual(direct,[]);assert.equal(cookie,false);assert.equal(shared.find(call=>call.path==='/api/auth/login').body.school,SCHOOL);}
 await context.close();console.log(`PASS: ${label}: ${off?'signs in directly to the school':'signs in through the shared server'}`);
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_EXECUTABLE} : {})});
 try {for(const item of cases) await check(browser,...item);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
