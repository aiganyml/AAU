// Personal credentials are kept in this Chrome profile, never in shared code.
export const OPENALEX_KEY = 'aau-openalex:api-key';
const COOLDOWN_KEY = 'aau-openalex:cooldown-until-v2';
const localStorageArea = () => typeof chrome === 'undefined' ? null : chrome.storage?.local;

export function normalizeApiKey(value) {
  const key=String(value || '').trim();
  if(key && (key.length<8 || key.length>512 || /[^\x21-\x7e]/.test(key))) {
    throw new Error('Paste only the API key, without spaces or a website address.');
  }
  if(/^https?:/i.test(key))throw new Error('Paste the API key, not the website address.');
  return key;
}
async function readLocalKey() {
  if(typeof chrome==='undefined' || !chrome.runtime?.getURL)return '';
  let response;
  try{response=await fetch(chrome.runtime.getURL('openalex-local.json'));}
  catch{return '';}
  if(!response.ok)return '';
  let data;
  try{data=await response.json();}
  catch{throw new Error('openalex-local.json must be valid JSON.');}
  return normalizeApiKey(data.apiKey);
}
let localKeyPromise=null;
export async function readApiKey(storage=localStorageArea(),loadLocal=readLocalKey) {
  // A key saved in settings wins over the optional bundled openalex-local.json,
  // so "Remove saved key" and replacing a key always take effect.
  if(storage){
    const data=await storage.get(OPENALEX_KEY);
    const saved=normalizeApiKey(data?.[OPENALEX_KEY]);
    if(saved)return saved;
  }
  if(loadLocal===readLocalKey){
    localKeyPromise??=loadLocal().then(normalizeApiKey).catch(()=>'');
    return localKeyPromise;
  }
  try{return normalizeApiKey(await loadLocal());}catch{return '';}
}
export async function saveApiKey(value,storage=localStorageArea()) {
  if(!storage)throw new Error('Open settings from the installed Chrome extension.');
  const key=normalizeApiKey(value);
  await storage.set({[OPENALEX_KEY]:key,[COOLDOWN_KEY]:0});
}
export async function openAlexHeaders(storage=localStorageArea()) {
  const key=await readApiKey(storage);
  return {Accept:'application/json',...(key?{Authorization:`Bearer ${key}`}:{})};
}
export async function validateApiKey(value,{fetchImpl=fetch,timeoutMs=15000}={}) {
  const key=normalizeApiKey(value);
  if(!key)throw new Error('Enter an OpenAlex API key first.');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  try {
    // No search is run. The rate-limit endpoint checks this key's API access.
    const response=await fetchImpl('https://api.openalex.org/rate-limit',{
      headers:{Accept:'application/json',Authorization:`Bearer ${key}`},
      signal:controller.signal,credentials:'omit',redirect:'error'
    });
    if(response.status===401 || response.status===403)throw new Error('OpenAlex did not accept this key. Check it and verify your account email.');
    if(!response.ok)throw new Error(`OpenAlex could not validate the key (HTTP ${response.status}). Your previous key has not been changed.`);
    return true;
  } catch(error) {
    if(controller.signal.aborted)throw new Error('OpenAlex did not respond in time. Your previous key has not been changed.');
    if(error instanceof TypeError)throw new Error('Could not reach OpenAlex. Your previous key has not been changed.');
    throw error;
  } finally {clearTimeout(timer);}
}
