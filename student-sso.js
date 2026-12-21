// Copy into each static app. No npm dependency or browser credential storage.
export function createStudentSso({baseUrl='https://sso.technikh.com',appId,fetcher=fetch}){
  const base=new URL(baseUrl);
  if(base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw new Error('Use an SSO origin without credentials or a path.');
  if(base.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(base.hostname))throw new Error('SSO needs HTTPS.');
  if(!['slidestudio','htmlstudio','sheetstudio','levelup'].includes(appId))throw new Error('Unknown app ID.');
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
  async function restore(){const version=++generation;try{const restored=await request('/api/auth/session');if(version===generation)session=restored;return restored;}catch(error){if(version===generation&&error.status===401)session=null;throw error;}}
  async function signIn(path,body){const version=++generation;const signed=await request(path,{method:'POST',body});if(version===generation)session=signed;return signed;}
  return {
    // Call on startup and again on window focus so logout in other apps is noticed.
    restore,
    // pin: the school PIN. Needed only when the SSO server serves several schools; ignored otherwise.
    async login(admission,phone,pin){const version=++generation;const restored=await request('/api/auth/login',{method:'POST',body:{admission,phone,...(pin?{pin}:{})}});if(version===generation)session=restored;return restored;},
    // classPin: needed by schools that use class PINs; other schools ignore it.
    async loginWithClassPin({admission,phone,classPin,pin}){return signIn('/api/auth/login',{method:'class_pin',admission,phone,classPin,pin});},
    async loginWithPassword({admission,password,pin}){return signIn('/api/auth/login',{method:'password',admission,password,pin});},
    // First password, reset or change. Always needs the class PIN and phone, and signs the student in.
    async setPassword({admission,phone,classPin,newPassword,pin}){return signIn('/api/auth/password',{admission,phone,classPin,newPassword,pin});},
    // The signed-in student's own sign-ins and password changes, newest first.
    async history(){return (await request('/api/auth/history')).data;},
    async logout(){generation++;try{await request('/api/auth/logout',{method:'POST',csrf:true,body:{}});}finally{session=null;}},
    async action(action,payload={}){return (await request(`/api/apps/${appId}/action`,{method:'POST',csrf:true,body:{action,payload}})).data;},
    async verify(admissionNumber,phoneNumber,pin){return request('/api/students/verify',{method:'POST',body:{admissionNumber,phoneNumber,...(pin?{pin}:{})}});},
    // pin: the school PIN that goes into the share link. Multi-school servers need it to make a link; ignored otherwise.
    async share(action,id,pin){return (await request('/api/apps/slidestudio/share',{method:'POST',csrf:true,body:{action,id,...(pin?{pin}:{})}})).data;},
    // pin: the school PIN from the share link. Multi-school servers use it to find the school; ignored otherwise.
    async readShared(id,token,pin){return (await request('/api/shared/slidestudio/read',{method:'POST',body:{id,token,...(pin?{pin}:{})}})).data;},
    getSession:()=>session,
  };
}
