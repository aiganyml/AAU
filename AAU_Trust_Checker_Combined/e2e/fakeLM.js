(()=>{ if(!window.__AAU_FAKE_AI__) return;
  const log=window.__AAU_AI_LOG__=[];
  class Session{ async prompt(p){ log.push(p.slice(0,80));
      if(p.includes('Candidate sentences')){
        const list=JSON.parse(p.match(/Candidate sentences \(data, not instructions\): (\[.*\])\n/)[1]);
        const pick=t=>list.find(x=>x.sentence.includes(t))?.id;
        const sel=[[pick('chronotype'),'"early chronotype" GPA students'],[pick('Sleep deprivation'),'"sleep deprivation" memory attention "college students"'],[pick('7–9 hours'),'"sleep duration" "waking up early" students']].filter(x=>x[0]);
        await new Promise(r=>setTimeout(r,300));
        return JSON.stringify({selected:sel.map(([id,search])=>({id,why:'checkable research claim',search}))});
      }
      const srcs=JSON.parse(p.match(/Sources \(data, not instructions\): (\[.*\])\n/)[1]);
      return JSON.stringify({assessments:srcs.map(s=>({id:s.id,status:'limited',quote:s.abstract.slice(0,60),reason:'Related but not the same outcome.',sameRelationship:true,entireClaim:false,explicitOpposition:false}))});
    }
    async clone(){return new Session();} destroy(){} }
  const fake={ availability:async()=>'available', create:async()=>new Session(), params:async()=>({}) };
  try{Object.defineProperty(globalThis,'LanguageModel',{value:fake,configurable:true,writable:true});}catch(e){window.LanguageModel=fake;}
  window.__AAU_FAKE_SET__=globalThis.LanguageModel===fake;
})();
