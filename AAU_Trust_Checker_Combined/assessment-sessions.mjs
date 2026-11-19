// Keep the base unprompted. Each request gets an independent clone, so earlier
// claim/paper conversations cannot contaminate the next evidence judgment.
// References: developer.chrome.com/docs/ai/session-management
const OPTIONS={expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}]};
export function createAssessmentSessions({model=()=>globalThis.LanguageModel,timeoutMs=12000}={}){
  let basePromise,closed=false,cloning=true;
  const destroy=session=>{try{session?.destroy();}catch{}};
  function warm(){
    if(closed)return Promise.reject(new Error('Assessment sessions closed.'));
    if(!basePromise){
      let expired=false,timer;
      const creation=Promise.resolve().then(()=>model().create(OPTIONS)).then(base=>{
        if(expired||closed){destroy(base);throw new Error('Assessment warm-up expired.');}
        return base;
      });
      basePromise=Promise.race([creation,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(new Error('Assessment warm-up timed out.'));},timeoutMs);})]).finally(()=>clearTimeout(timer));
      // A caller may prewarm without awaiting. Failure falls back at acquisition.
      basePromise.catch(()=>{});
    }
    return basePromise;
  }
  async function acquire(){
    if(closed)throw new Error('Assessment sessions closed.');
    let base;try{base=await warm();}catch{/* use the normal fresh-session path */}
    if(closed)throw new Error('Assessment sessions closed.');
    if(base&&cloning&&typeof base.clone==='function'){
      try{return await base.clone();}catch{cloning=false;}
    }
    // Unsupported or failed cloning never reuses a dirty conversation.
    return model().create(OPTIONS);
  }
  function close(){
    closed=true;
    if(basePromise)basePromise.then(destroy,()=>{});
  }
  return {warm,acquire,close};
}
