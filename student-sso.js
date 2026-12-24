// Copy into each static app. No npm dependency or browser credential storage.
// A school PIN is looked up in the PIN service once per device. The answer is kept with no expiry, tied to a hash of
// the PIN: to change something, the school makes a new PIN. The record's "sso" setting chooses how students sign in:
//   "sso": true: on for every app. "sso": {"levelup": true}: on for that app only. The shared server signs the student in
//   and one sign-in works in every app that has it on. The server gets the saved address with the PIN.
//   missing, false or anything else: off. There is no switch from one way to the other. The app signs in directly to the
//   school's own Supabase with its public key. That session is for this app and this browser tab only.
const PIN_SERVICE='https://expressjs-api-intranet-nameserver.onrender.com/api/config/get';
const SCHOOLS_KEY='technikh-schools',DIRECT_KEY='technikh-direct-session',MAX_SCHOOLS=5;
const DETAILS="Those details didn't work. Check them, or use your class PIN to set a new password.";
const fail=(status,code,message)=>Object.assign(new Error(message),{status,code});
const ended=()=>fail(401,'SIGN_IN_REQUIRED','Your student session ended. Sign in again.');
async function sha256(text){
  try{const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');}catch{return null;}
}
function savedSchools(){try{const list=JSON.parse(localStorage.getItem(SCHOOLS_KEY));return Array.isArray(list)?list.filter(item=>item&&typeof item.pin==='string'):[];}catch{return [];}}
function saveSchool(school){
  if(!school?.pin)return;
  try{localStorage.setItem(SCHOOLS_KEY,JSON.stringify([school,...savedSchools().filter(item=>item.pin!==school.pin)].slice(0,MAX_SCHOOLS)));}catch{/* The PIN is looked up again next time. */}
}
function readDirect(){try{const saved=JSON.parse(sessionStorage.getItem(DIRECT_KEY));return saved?.token&&saved.url&&saved.key?saved:null;}catch{return null;}}
function writeDirect(value){try{if(value)sessionStorage.setItem(DIRECT_KEY,JSON.stringify(value));else sessionStorage.removeItem(DIRECT_KEY);return true;}catch{return false;}}
const text=(config,names)=>names.map(name=>config[name]).find(value=>typeof value==='string'&&value.trim())?.trim();
function publicKey(key){
  if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key||''))return true;
  try{return JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon';}catch{return false;}
}
// Only the exact value true turns SSO on.
const ssoIsOn=(setting,appId)=>setting===true||(!!setting&&typeof setting==='object'&&setting[appId]===true);
function readRecord(body,appId){
  const config=body.config,sso=ssoIsOn(config.sso,appId);let url=null;
  try{const parsed=new URL(text(config,['url','projectUrl','supabaseUrl','project_url']).replace(/\/+$/,'').replace(/\/(rest|auth)\/v1$/,''));if(parsed.protocol==='https:'&&parsed.pathname==='/'&&!parsed.username&&!parsed.password)url=parsed.origin;}catch{/* No usable address. */}
  if(sso)return {url,sso};
  const key=text(config,['anonKey','apiKey','supabaseAnonKey','anon_key']);
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url||'')||!publicKey(key))throw fail(400,'SCHOOL_NOT_READY','Your school has not finished setting up student sign-in. Tell your teacher.');
  return {url,sso,key,name:text(body,['name'])||text(config,['schoolName'])||'School'};
}
// The school's database compares full numbers. Ten digits are an Indian mobile number, as on the shared server.
function fullPhone(value){
  const typed=String(value??'').trim(),digits=typed.replace(/\D/g,'');
  if(/^\+?[\d ()-]+$/.test(typed)){
    if(typed.startsWith('+')&&/^[1-9]\d{7,14}$/.test(digits))return '+'+digits;
    if(/^(0|91)?[6-9]\d{9}$/.test(digits))return '+91'+digits.slice(-10);
  }
  throw fail(400,'INVALID_PHONE','Enter one valid registered phone number.');
}
function required(value,max,code,message){const typed=typeof value==='string'?value:'';if(!typed.trim()||typed.length>max)throw fail(400,code,message);return typed;}
const DATABASE_ERRORS={P0002:[404,'NOT_FOUND','This cloud item is unavailable.'],PT409:[409,'VERSION_CONFLICT','There is a newer cloud copy. Open it or save a new copy.'],23505:[409,'VERSION_CONFLICT','This cloud item already exists. Refresh before saving.'],
  22023:[400,'INVALID_DOCUMENT','This document is invalid or too large.'],42501:[401,'SIGN_IN_REQUIRED','Your student session ended. Sign in again.'],42883:[503,'APP_NOT_CONFIGURED','Cloud storage for this app is not configured.'],PGRST202:[503,'APP_NOT_CONFIGURED','Your school has not finished setting up this app. Tell your teacher.']};
export function createStudentSso({baseUrl='https://sso.technikh.com',appId,fetcher=(...args)=>fetch(...args),pinServiceUrl=PIN_SERVICE}){
  const base=new URL(baseUrl);
  if(base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw new Error('Use an SSO origin without credentials or a path.');
  if(base.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(base.hostname))throw new Error('SSO needs HTTPS.');
  if(!['slidestudio','htmlstudio','sheetstudio','levelup','librarytracker'].includes(appId))throw new Error('Unknown app ID.');
  let session=null;
  let generation=0;
  async function request(path,{method='GET',body,csrf=false}={}){
    const headers={};if(body!==undefined)headers['Content-Type']='application/json';
    if(csrf){if(!session)await restore();headers['X-CSRF-Token']=session.csrfToken;}
    const requestGeneration=generation;
    let response;
    try{response=await fetcher(new URL(path,base),{method,credentials:'include',cache:'no-store',headers,...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(90000)});}catch{throw new Error('Student cloud needs an internet connection. Your local work is safe.');}
    if(response.status===204)return null;
    let result;
    try{result=await response.json();}catch{const error=new Error('The student cloud may still be starting. Wait a moment and try again. Your local work is safe.');error.code='SERVICE_UNAVAILABLE';error.status=503;throw error;}
    if(!response.ok){if(response.status===401&&requestGeneration===generation)session=null;const error=new Error(result.error?.message||'Student cloud request failed.');error.code=result.error?.code;error.status=response.status;throw error;}
    return result;
  }
  async function askPinService(pin){
    const down=()=>fail(503,'PIN_SERVICE_UNAVAILABLE','The school PIN service is not working right now. Your PIN may be correct. Try again in a minute.');
    let response,body;
    try{response=await fetcher(pinServiceUrl,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({uuid:'',pin}),signal:AbortSignal.timeout(60000)});body=await response.json();}catch{throw down();}
    if(response.status>=500||response.status===429||response.status===408||!body||typeof body!=='object')throw down();
    if(body.success!==true||!body.config||typeof body.config!=='object')throw fail(400,'SCHOOL_PIN_REJECTED','That school PIN did not work. Check it with your teacher.');
    return readRecord(body,appId);
  }
  // The saved answer for this PIN, or a new one. null without a PIN: a server for one school needs none.
  let asked=null;
  async function schoolFor(value){
    const pin=String(value??'').trim();if(!pin)return null;
    const hash=await sha256(pin),known=hash&&(savedSchools().find(item=>item.pin===hash)||(asked?.pin===hash?asked:null));
    return known||(asked={pin:hash,...await askPinService(pin)});
  }
  async function rpc(school,name,args){
    let response,body;
    try{
      response=await fetcher(`${school.url}/rest/v1/rpc/${name}`,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{apikey:school.key,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(60000)});
      const raw=await response.text();body=raw?JSON.parse(raw):null;
    }catch{throw fail(503,'SERVICE_UNAVAILABLE','Your school could not be reached. Check your internet connection and try again. Your local work is safe.');}
    if(response.ok)return body;
    // The school's own rules (quiz closed, book already reserved) are written for students.
    if(body?.code==='P0001'&&['levelup','librarytracker'].includes(appId)&&typeof body.message==='string')throw fail(400,appId==='librarytracker'?'LIBRARY_RULE':'QUIZ_RULE',body.message.slice(0,300));
    throw fail(...(DATABASE_ERRORS[body?.code]||[503,'SERVICE_UNAVAILABLE','Student cloud is temporarily unavailable. Try again.']));
  }
  const directSession=saved=>({success:true,verificationMethod:'record_match',student:{name:saved.name},school:{name:saved.school,url:saved.url},accountKey:saved.accountKey,csrfToken:'',expiresAt:saved.expiresAt,passwords:true,mustSetPassword:saved.mustSetPassword});
  const signOutDirect=saved=>saved?rpc(saved,'student_sign_out',{session_token:saved.token}).catch(()=>{/* It ends by itself when it expires. */}):null;
  async function openDirect(school,token){
    const info=await rpc(school,'student_session',{session_token:token});if(!info)return null;
    const id=JSON.stringify([school.url,info.school_id,info.student_id]);
    return {url:school.url,key:school.key,school:school.name,token,name:info.name,mustSetPassword:info.must_set_password===true,expiresAt:Date.parse(info.expires_at),accountKey:`direct-${await sha256(id)||id}`};
  }
  // body is what the shared server would get, so both ways take the same details.
  async function directSignIn(school,path,body){
    const admission_no=required(body.admission,128,'INVALID_LOGIN','Enter a valid admission number.').trim();
    const withPin=()=>({admission_no,phone:fullPhone(body.phone),class_pin:required(body.classPin,20,'CLASS_PIN_REQUIRED','Enter the class PIN from your teacher.').trim()});
    const result=path==='/api/auth/password'?await rpc(school,'set_student_password',{...withPin(),new_password:required(body.newPassword,200,'WEAK_PASSWORD','Use 8 to 72 characters, and not your admission number or phone number.')})
      :body.method==='password'?await rpc(school,'verify_student_password',{admission_no,password:required(body.password,200,'PASSWORD_REQUIRED','Enter your password.')})
      :await rpc(school,'verify_student_class_pin',withPin());
    if(result?.locked===true)throw fail(429,'TOO_MANY_ATTEMPTS','Too many tries. Wait 15 minutes and try again.');
    if(result?.weak_password===true)throw fail(400,'WEAK_PASSWORD','Use 8 to 72 characters, and not your admission number or phone number.');
    const saved=result?.success===true&&typeof result.token==='string'?await openDirect(school,result.token):null;
    if(!saved)throw fail(401,'STUDENT_REJECTED',DETAILS);
    return saved;
  }
  async function signIn(path,body){
    const version=++generation,school=await schoolFor(body.pin),old=readDirect();
    let signed,direct=null;
    if(school?.sso===false){direct=await directSignIn(school,path,body);signed=directSession(direct);}
    else signed=await request(path,{method:'POST',body:school?.url?{...body,school:school.url}:body});
    // Signed out, or signed in again, while this was running: that later choice wins.
    if(version!==generation){await signOutDirect(direct);return signed;}
    if(school)saveSchool({...school,signedIn:true});
    if(!writeDirect(direct)&&direct){await signOutDirect(direct);throw fail(503,'STORAGE_BLOCKED','This browser blocks storage for this site. Allow it, then sign in again.');}
    session=signed;await signOutDirect(old);
    return signed;
  }
  async function restore(){
    const version=++generation,direct=readDirect();
    try{
      let restored;
      if(direct){
        const current=direct.expiresAt>Date.now()?await openDirect({...direct,name:direct.school},direct.token):null;
        if(!current){if(version===generation)writeDirect(null);throw ended();}
        restored=directSession(current);
      }else if(savedSchools().find(item=>item.signedIn)?.sso===false)throw ended();
      else restored=await request('/api/auth/session');
      if(version===generation)session=restored;return restored;
    }catch(error){if(version===generation&&error.status===401)session=null;throw error;}
  }
  // A call for the signed-in student: to the school directly, or null when the shared server has the session.
  async function direct(name,args){
    const saved=readDirect();if(!saved)return null;const during=generation;
    try{return {data:await rpc(saved,name,{session_token:saved.token,...args})};}
    catch(error){if(error.status===401&&during===generation){writeDirect(null);session=null;}throw error;}
  }
  return {
    // Call on startup and again on window focus so logout in other apps is noticed.
    restore,
    // pin: the school PIN. Needed only when the SSO server serves several schools; ignored otherwise.
    async login(admission,phone,pin){return signIn('/api/auth/login',{admission,phone,...(pin?{pin}:{})});},
    // classPin: needed by schools that use class PINs; other schools ignore it.
    async loginWithClassPin({admission,phone,classPin,pin}){return signIn('/api/auth/login',{method:'class_pin',admission,phone,classPin,pin});},
    async loginWithPassword({admission,password,pin}){return signIn('/api/auth/login',{method:'password',admission,password,pin});},
    // First password, reset or change. Always needs the class PIN and phone, and signs the student in.
    async setPassword({admission,phone,classPin,newPassword,pin}){return signIn('/api/auth/password',{admission,phone,classPin,newPassword,pin});},
    // The signed-in student's own sign-ins and password changes, newest first.
    async history(){return (await direct('student_login_history',{})||await request('/api/auth/history')).data;},
    async logout(){
      generation++;const saved=readDirect();
      if(saved){writeDirect(null);session=null;await rpc(saved,'student_sign_out',{session_token:saved.token});return;}
      try{await request('/api/auth/logout',{method:'POST',csrf:true,body:{}});}finally{session=null;}
    },
    async action(action,payload={}){return (await direct('student_app_action',{app:appId,action,payload})||await request(`/api/apps/${appId}/action`,{method:'POST',csrf:true,body:{action,payload}})).data;},
    async verify(admissionNumber,phoneNumber,pin){
      const school=await schoolFor(pin);
      if(school?.sso===false)throw fail(400,'METHOD_UNAVAILABLE','This school signs in with a class PIN or a password.');
      return request('/api/students/verify',{method:'POST',body:{admissionNumber,phoneNumber,...(pin?{pin}:{}),...(school?.url?{school:school.url}:{})}});
    },
    // pin: the school PIN that goes into the share link. Multi-school servers need it to make a link; ignored otherwise.
    async share(action,id,pin){
      const saved=readDirect();
      if(saved&&action==='share'&&(await schoolFor(pin))?.url!==saved.url)throw fail(400,'SCHOOL_PIN_MISMATCH','That PIN is for a different school. Use your own school PIN.');
      return (await direct('student_share_action',{action,presentation_id:id})||await request('/api/apps/slidestudio/share',{method:'POST',csrf:true,body:{action,id,...(pin?{pin}:{})}})).data;
    },
    // pin: the school PIN from the share link. It also says whether that school uses the shared server.
    async readShared(id,token,pin){
      const school=await schoolFor(pin);
      if(school&&!savedSchools().some(item=>item.pin===school.pin))saveSchool(school);
      if(school?.sso===false)return rpc(school,'student_shared_presentation',{presentation_id:id,share_token:token});
      return (await request('/api/shared/slidestudio/read',{method:'POST',body:{id,token,...(pin?{pin}:{})}})).data;
    },
    getSession:()=>session,
  };
}
