import {readApiKey,saveApiKey,validateApiKey} from './openalex-auth.mjs';
import {RERANK_KEY,rerankEnabled} from './research-search.mjs';
const form=document.querySelector('#key-form'),input=document.querySelector('#api-key');
const status=document.querySelector('#key-status'),save=document.querySelector('#save-key'),remove=document.querySelector('#remove-key');
let busy=false;
function setBusy(value){busy=value;save.disabled=value;remove.disabled=value;input.disabled=value;}
async function showStatus(){
  try{status.textContent=await readApiKey()?'A key is saved. Paste a new key only to replace it.':'No key saved. Research requests currently use anonymous access.';}
  catch{status.textContent='Could not read settings. Open this page from the installed extension.';}
}
form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;setBusy(true);status.textContent='Checking key with OpenAlex…';
  try{
    await validateApiKey(input.value);
    await saveApiKey(input.value);
    input.value='';status.textContent='Key accepted and saved. Reopen the side panel, then choose Continue checking to retry unfinished searches.';
  }catch(error){status.textContent=error.message;}
  finally{setBusy(false);}
});
remove.addEventListener('click',async()=>{
  if(busy)return;setBusy(true);
  try{await saveApiKey('');input.value='';await showStatus();}
  catch(error){status.textContent=error.message;}
  finally{setBusy(false);}
});
void showStatus();
const rerank=document.querySelector('#rerank'),rerankStatus=document.querySelector('#rerank-status');
rerankEnabled().then(on=>{rerank.checked=on;}).catch(()=>{});
rerank.addEventListener('change',async()=>{
  try{await chrome.storage.local.set({[RERANK_KEY]:rerank.checked});rerankStatus.textContent=rerank.checked?'Rerank is on for new searches.':'Rerank is off for new searches.';}
  catch{rerankStatus.textContent='Could not save this setting. Open this page from the installed extension.';}
});
