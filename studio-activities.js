// Shared by Slide Studio and HTML Studio. Files are transferred as base64;
// the page never interprets template or submission bytes as executable markup.
export function encodeFile(blob) {
  if (blob.size > 6 * 1024 * 1024) throw Error('Choose a file of 6 MB or less.');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(Error('Could not read the file.'));
    reader.readAsDataURL(blob);
  });
}
export async function showActivities({api,studio,openTemplate,currentFile}) {
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','Assigned activities');
  const close=document.createElement('button');
  close.textContent='Close'; close.onclick=()=>dialog.close();
  const rows=document.createElement('section'),status=document.createElement('p');
  status.setAttribute('role','status');
  dialog.append(close,rows,status); document.body.append(dialog); dialog.showModal();
  dialog.onclose=()=>dialog.remove();
  function button(label,handler){
    const b=document.createElement('button'); b.textContent=label;
    b.onclick=async()=>{b.disabled=true;try{await handler();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
    return b;
  }
  async function load(){
    const items=await api.action('activities',{studio});rows.replaceChildren();
    if(!items.length) status.textContent='No activities assigned.';
    for(const item of items){
      const card=document.createElement('article');
      for(const [tag,value] of [['h3',item.title],['p',item.instructions],['p','Due '+new Date(item.revision_until||item.deadline).toLocaleString()],['p',item.submitted?'Submitted '+new Date(item.submitted).toLocaleString():'Awaiting submission'],['p',item.feedback?'Teacher feedback: '+item.feedback:'']]){
        const node=document.createElement(tag);node.textContent=value;card.append(node);
      }
      card.append(button('Open template',async()=>{
        const data=await api.action('activity_template',{id:item.id});
        const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
        await openTemplate(new Blob([bytes]),item.title);dialog.close();
      }),button(item.submitted?'Turn in revision':'Turn in current project',async()=>{
        if(!confirm('Turn in the project currently open for '+item.title+'?'))return;
        const work=await encodeFile(await currentFile());
        await api.action('activity_submit',{id:item.id,previous:item.submitted,work});
        status.textContent='Work submitted.';await load();
      }));
      rows.append(card);
    }
  }
  try{await api.restore();await load();}catch(e){status.textContent=e.status===401?'Sign in to your Studio first.':e.message;}
}
