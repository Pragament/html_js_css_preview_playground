// "Set or change my password" for the student apps. Copy next to student-sso.js; no dependency.
// It always asks for the class PIN, admission number and phone, as the server requires. Nothing is stored here.
const FIELDS=[
  ['pin','School PIN','password','off'],['admission','Admission number','text','off'],['phone','Registered phone number','password','off'],
  ['classPin','Class PIN (6 digits from your teacher)','password','off'],['newPassword','New password','password','new-password'],['repeat','New password again','password','new-password'],
];
const CSS=`.student-password-dialog{width:min(440px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;box-sizing:border-box;margin:auto;padding:24px;border:1px solid #cbd5e1;border-radius:16px;background:#fff;color:#0f172a;font:15px/1.45 system-ui,sans-serif}
.student-password-dialog::backdrop{background:rgba(15,23,42,.55)}.student-password-dialog h2{margin:0 0 6px;font-size:20px;color:inherit}.student-password-dialog p{margin:0 0 14px;color:#475569;font-size:14px}
.student-password-dialog label{display:block;margin:0 0 12px;font-weight:600;font-size:14px;color:inherit}.student-password-dialog input:not([type=checkbox]){display:block;width:100%;box-sizing:border-box;margin:4px 0 0;padding:10px 12px;border:1px solid #94a3b8;border-radius:8px;background:#fff;color:#0f172a;font:inherit;font-weight:400}
.student-password-dialog .student-password-show{font-weight:400}.student-password-dialog [role=alert]{color:#be123c;min-height:1.45em}.student-password-dialog div{display:flex;gap:10px;justify-content:flex-end}
.student-password-dialog button{padding:10px 16px;border:1px solid #94a3b8;border-radius:8px;background:#fff;color:#0f172a;font:inherit;font-weight:600;cursor:pointer}.student-password-dialog button[type=submit]{background:#1d4ed8;border-color:#1d4ed8;color:#fff}.student-password-dialog button:disabled{opacity:.6;cursor:wait}`;
export function openPasswordDialog({sso,pin='',admission='',onSignedIn=()=>{}}){
  if(!document.getElementById('student-password-style')){const style=document.createElement('style');style.id='student-password-style';style.textContent=CSS;document.head.append(style);}
  const make=(tag,text,props={})=>{const node=Object.assign(document.createElement(tag),props);if(text)node.textContent=text;return node;};
  const dialog=make('dialog','',{className:'student-password-dialog'}),form=make('form','',{noValidate:true}),title=make('h2','Set or change my password',{id:'student-password-title'});
  dialog.setAttribute('aria-labelledby',title.id);
  form.append(title,make('p','Use this the first time, if you forgot your password, or to change it. You need the class PIN your teacher gives your class. Your password needs at least 8 characters.'));
  const inputs={};
  for(const [name,label,type,autoComplete] of FIELDS){
    const input=make('input','',{type,name,autocomplete:autoComplete,required:true,spellcheck:false,maxLength:name==='admission'?128:72});
    if(name==='classPin')input.inputMode='numeric';if(name==='phone')input.inputMode='tel';
    const wrap=make('label',label);wrap.append(input);form.append(wrap);inputs[name]=input;
  }
  inputs.pin.value=pin;inputs.admission.value=admission;
  const show=make('input','',{type:'checkbox'}),showLabel=make('label','',{className:'student-password-show'});showLabel.append(show,' Show what I type');
  show.onchange=()=>{for(const [name,,type] of FIELDS)if(type==='password')inputs[name].type=show.checked?'text':'password';};
  const error=make('p');error.setAttribute('role','alert');
  const cancel=make('button','Cancel',{type:'button'}),submit=make('button','Save password',{type:'submit'}),actions=make('div');actions.append(cancel,submit);
  form.append(showLabel,error,actions);dialog.append(form);document.body.append(dialog);
  let busy=false;
  cancel.onclick=()=>{if(!busy)dialog.close();};
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  dialog.addEventListener('close',()=>dialog.remove());
  form.onsubmit=async event=>{
    event.preventDefault();event.stopPropagation();if(busy)return;
    const empty=FIELDS.find(([name])=>!inputs[name].value.trim());
    if(empty){error.textContent=`Fill in: ${empty[1]}.`;inputs[empty[0]].focus();return;}
    if(inputs.newPassword.value!==inputs.repeat.value){error.textContent='The two new passwords are different.';inputs.repeat.focus();return;}
    busy=true;submit.disabled=cancel.disabled=true;submit.textContent='Saving…';error.textContent='';
    const value=name=>inputs[name].value.trim();
    try{
      const session=await sso.setPassword({pin:value('pin'),admission:value('admission'),phone:value('phone'),classPin:value('classPin'),newPassword:inputs.newPassword.value});
      const schoolPin=value('pin');busy=false;dialog.close();await onSignedIn(session,schoolPin);
    }catch(reason){error.textContent=reason.message||'Your password was not saved. Try again.';}
    finally{busy=false;submit.disabled=cancel.disabled=false;submit.textContent='Save password';}
  };
  dialog.showModal();(FIELDS.map(([name])=>inputs[name]).find(input=>!input.value)||inputs.phone).focus();
  return dialog;
}
