(()=>{ if(!window.__AAU_FAKE_AI__) return;
  const log=window.__AAU_AI_LOG__=[];
  class Session{ async prompt(p){ log.push(p.slice(0,80));
      if(p.includes('Candidate sentences')){
        const list=JSON.parse(p.match(/Candidate sentences \(data, not instructions\): (\[.*\])\n/)[1]);
        const pick=t=>list.find(x=>x.sentence.includes(t))?.id;
        const ids=[pick('chronotype'),pick('Sleep deprivation'),pick('7–9 hours')].filter(Boolean);
        await new Promise(r=>setTimeout(r,300));
        return JSON.stringify({ids});
      }
      const srcs=JSON.parse(p.match(/Sources \(data, not instructions\): (\[.*\])\n/)[1]);
      // Compact judge format: {n, verdict, quote}. The first paper supports, the rest are partial.
      return JSON.stringify({assessments:srcs.map((s,i)=>({n:s.n,verdict:i===0?'supports':'partial',quote:s.abstract.slice(0,80)}))});
    }
    async clone(){return new Session();} destroy(){} }
  const fake={ availability:async()=>'available', create:async()=>new Session(), params:async()=>({}) };
  try{Object.defineProperty(globalThis,'LanguageModel',{value:fake,configurable:true,writable:true});}catch(e){window.LanguageModel=fake;}
  window.__AAU_FAKE_SET__=globalThis.LanguageModel===fake;
})();
