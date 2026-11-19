// Run with node --test AAU_Trust_Checker_Combined/test/research-search.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { researchQuery, rankTopicalMatches, searchScientificWorks } from '../research-search.mjs';

const claim='Getting enough sleep helps your body recover, supports your immune system, and helps you focus.';
const related={id:'W1',type:'article',primary_location:{source:{type:'journal'}},title:'Sleep and the immune system',abstract:'Sleep and immune responses are related.'};
const disaster={id:'W2',title:'How to Help Your Community Recover from Disaster',abstract:'Emergency disaster management and planning.'};
const oneTerm={id:'W3',title:'Sleep in athletes',abstract:'Sleep can assist recovery after an event.'};

test('sleep query omits generic verbs such as recover',()=>{
  assert.equal(researchQuery(claim),'sleep immune system');
});
test('rejects unrelated disaster-recovery study even if OpenAlex returns it',()=>{
  const hits=rankTopicalMatches(claim,[disaster,oneTerm,related],3);
  assert.deepEqual(hits.map(h=>h.id),['W1']);
});
test('search is restricted to title/abstract and filters results conservatively',async()=>{
  let requested='';
  const found=await searchScientificWorks(claim,x=>x,{
    fetchImpl:async url=>{
      requested=url;
      return {ok:true,status:200,json:async()=>({results:[related,disaster,oneTerm]})};
    },
    storage:null
  });
  assert.equal(new URL(requested).searchParams.get('search.title_and_abstract'),'sleep immune system');
  assert.deepEqual(found.map(x=>x.id),['W1']);
});
test('rate limit stops follow-up API requests during cooldown',async()=>{
  let requests=0;
  const values={};
  const storage={
    get:async key=>({[key]:values[key]}),
    set:async next=>Object.assign(values,next)
  };
  const network=async()=>{
    requests++;
    return {ok:false,status:429,headers:{get:()=> '120'}};
  };
  await assert.rejects(searchScientificWorks(claim,x=>x,{fetchImpl:network,storage,now:()=>1000}),{code:'OPENALEX_RATE_LIMIT'});
  await assert.rejects(searchScientificWorks(claim,x=>x,{fetchImpl:network,storage,now:()=>1000}),{code:'OPENALEX_RATE_LIMIT'});
  assert.equal(requests,1);
});
test('no meaningful topic yields no API calls',async()=>{
  const result=await searchScientificWorks('it is the most overall general effect',x=>x,{
    storage:null,fetchImpl:async()=>{throw Error('must not fetch')}
  });
  assert.deepEqual(result,[]);
});

test('project UI description must not retrieve a vaguely matching book', async () => {
  const technical = 'Concept A и B определили одинаковые 3 утверждения.';
  const unrelated = {id:'W-CONCEPT',title:'The Concept of Mind',abstract:'The philosophical concept of mind and thought.'};
  assert.equal(researchQuery(technical), '');
  assert.deepEqual(rankTopicalMatches(technical,[unrelated]),[]);
  let count=0;
  const result=await searchScientificWorks(technical,x=>x,{
    storage:null,fetchImpl:async()=>{count++;throw Error('should not request OpenAlex')}
  });
  assert.equal(count,0);
  assert.deepEqual(result,[]);
});

