// Overlap bounded network preparation with sequential on-device inference.
// All jobs settle to values so speculative failures cannot become unhandled.
export function prefetchResearch(claims,search,{concurrency=2}={}) {
  const queue=[...new Set(claims)],jobs=new Map();
  let next=0,active=0,stopped=false;
  for(const claim of queue){let resolve;const promise=new Promise(r=>resolve=r);jobs.set(claim,{promise,resolve});}
  function stop(error=new Error('Search preparation stopped.')){
    stopped=true;
    while(next<queue.length)jobs.get(queue[next++]).resolve({error});
  }
  function pump(){
    while(!stopped&&active<concurrency&&next<queue.length){
      const claim=queue[next++];active++;
      Promise.resolve().then(()=>search(claim)).then(sources=>jobs.get(claim).resolve({sources}),error=>{
        jobs.get(claim).resolve({error});
        if(error?.code==='OPENALEX_RATE_LIMIT')stop(error);
      }).finally(()=>{active--;pump();});
    }
  }
  pump();
  return {get:claim=>jobs.get(claim)?.promise||Promise.resolve({error:new Error('Unknown prepared claim.')}),stop};
}
