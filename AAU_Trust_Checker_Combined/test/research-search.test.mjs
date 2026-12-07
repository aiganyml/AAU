// Run with node --test AAU_Trust_Checker_Combined/test/research-search.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { researchQuery, rankTopicalMatches, searchScientificWorks, rerankEnabled, scholarlyWork } from '../research-search.mjs';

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
test('rule search sends the cleaned claim with rerank and keeps OpenAlex order behind a light topic gate',async()=>{
  let requested='';
  const found=await searchScientificWorks(claim,x=>x,{
    fetchImpl:async url=>{
      requested=requested||url;
      return {ok:true,status:200,json:async()=>({results:[disaster,oneTerm,related]})};
    },
    storage:null
  });
  const params=new URL(requested).searchParams;
  assert.equal(params.get('search'),claim.replace(/\.$/,''));
  assert.equal(params.get('rerank'),'true');
  assert.equal(params.get('search.title_and_abstract'),null);
  assert.deepEqual(found.map(x=>x.id),['W1']);
});
test('an on-device AI search replaces the rule search, and rerank can be turned off',async()=>{
  let requested='';
  await searchScientificWorks(claim,x=>x,{query:'sleep "immune system"',rerank:false,storage:null,
    fetchImpl:async url=>{requested=requested||url;return {ok:true,status:200,json:async()=>({results:[]})};}});
  const params=new URL(requested).searchParams;
  assert.equal(params.get('search'),'sleep "immune system"');
  assert.equal(params.get('rerank'),null);
});
test('stored setting turns rerank off for the whole extension',async()=>{
  assert.equal(await rerankEnabled({get:async()=>({'aau-openalex:rerank':false})}),false);
  assert.equal(await rerankEnabled({get:async()=>({})}),true);
});
test('conference papers are scholarly works; duplicate titles are shown once',async()=>{
  assert.equal(scholarlyWork({type:'conference-paper',primary_location:{source:{type:'conference'}}}),true);
  const dup=[{...related,id:'A'},{...related,id:'B'}];
  const found=await searchScientificWorks(claim,x=>x,{storage:null,fetchImpl:async()=>({ok:true,status:200,json:async()=>({results:dup})})});
  assert.deepEqual(found.map(x=>x.id),['A']);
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
  assert.equal(requests,2); // claim + concept search started together; none during the cooldown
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

test('AI search terms run as a second search only when the claim search finds fewer than two papers',async()=>{
  const urls=[];
  const fetchImpl=async url=>{urls.push(new URL(url).searchParams.get('search'));
    return {ok:true,status:200,json:async()=>({results:urls.at(-1)!=='sleep "immune system"'?[related]:[{...related,id:'W9',title:'Sleep loss weakens the immune system'}]})};};
  const found=await searchScientificWorks(claim,x=>x,{storage:null,fetchImpl,fallbackQuery:'sleep "immune system"'});
  assert.equal(urls.length,3);assert.equal(urls[2],'sleep "immune system"'); // claim + concept together, then AI terms
  assert.deepEqual(found.map(x=>x.id),['W1','W9']);
  const urls2=[];
  await searchScientificWorks(claim,x=>x,{storage:null,fallbackQuery:'sleep "immune system"',
    fetchImpl:async url=>{urls2.push(url);return {ok:true,status:200,json:async()=>({results:[related,{...related,id:'W8',title:'Sleep and immunity'}]})};}});
  assert.equal(urls2.length,2); // claim + concept; no AI-term search
});
test('population added from the question is used by the AI judge but not forced into the search',async()=>{
  let q='';
  await searchScientificWorks('Students with an early chronotype have higher GPAs in adults.',x=>x,{storage:null,original:'Students with an early chronotype have higher GPAs.',
    fetchImpl:async url=>{q=q||new URL(url).searchParams.get('search');return {ok:true,status:200,json:async()=>({results:[]})};}});
  assert.equal(q,'Students with an early chronotype have higher GPAs');
});
test('a long claim that finds nothing gets a short concept search led by the question topic',async()=>{
  const searches=[];
  await searchScientificWorks('Drinking coffee can significantly affect sleep quality, especially if you drink it in the afternoon or evening.',x=>x,{
    storage:null,topic:'coffee',fetchImpl:async url=>{searches.push(new URL(url).searchParams.get('search'));return {ok:true,status:200,json:async()=>({results:[]})};}});
  assert.equal(searches.length,2);
  assert.ok(searches.includes('coffee sleep quality'));
});
