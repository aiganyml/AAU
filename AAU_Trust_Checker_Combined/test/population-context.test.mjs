import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {researchClaim,populationCompatible,populationScope} from '../research-context.mjs';
import {rankTopicalMatches,researchQuery,searchScientificWorks} from '../research-search.mjs';
import {validateAssessment} from '../evidence-engine.mjs';
import {candidateClaims,selectClaimsForSearch,claimNumber} from '../b/claim-selection.mjs';
import {storageKeyForChat,hashClaim,assessmentKey} from '../a/logic.mjs';
const question='How does dietary fiber affect LDL cholesterol in adults?';
const claim='Research from randomized controlled trials and meta-analyses shows that regularly consuming soluble fiber produces modest but meaningful reductions in LDL cholesterol, with greater benefits often seen at higher intakes.';
const animal={id:'guinea',type:'article',primary_location:{source:{type:'journal'}},title:'Gender differences in response to dietary soluble fiber in guinea pigs: effects of pectin, guar gum, and psyllium.',abstract:'Dietary soluble fiber significantly lowers plasma LDL cholesterol concentrations in humans and animals. In male guinea pigs, alterations in hepatic cholesterol metabolism were associated with dietary fiber intake.'};
const human={id:'human',type:'article',primary_location:{source:{type:'journal'}},title:'Soluble fiber and LDL cholesterol in adults: a randomized controlled trial',abstract:'We enrolled 120 adults and randomized participants to soluble fiber or control. Soluble fiber reduced LDL cholesterol in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
const item=source=>({status:'supports',sameRelationship:true,entireClaim:true,explicitOpposition:false,quote:source.abstract,reason:'Same outcome.'});

test('question population reaches a claim without changing its display identity or query topic',()=>{
 const resolved=researchClaim(claim,[claim],question);
 assert.match(resolved,/in adults\.$/);assert.equal(populationScope(resolved),'adult');
 assert.equal(researchQuery(resolved),researchQuery(researchClaim(claim,[claim])));
 assert.equal(claimNumber([claim],[claim],claim),1);assert.ok(!claim.endsWith('in adults.'));
});
test('screenshot animal paper is excluded despite human wording in its background',()=>{
 const resolved=researchClaim(claim,[claim],question);
 assert.equal(populationCompatible(resolved,animal.title+' '+animal.abstract,animal.title),false);
 assert.deepEqual(rankTopicalMatches(resolved,[animal,human]).map(s=>s.id),['human']);
 assert.equal(validateAssessment(resolved,animal,item(animal)).status,'irrelevant');
});
for(const species of ['guinea pigs','guinea-pigs','Cavia porcellus','rats','mice','mouse','rabbits','hamsters','pigs','porcine','zebrafish','macaques','monkeys']){
 test(`adult context rejects explicit ${species} research`,()=>{
  const title=`Soluble fiber and LDL cholesterol in ${species}`;
  assert.equal(populationCompatible('Soluble fiber lowers LDL cholesterol in adults.',title+' The study used dietary soluble fiber.',title),false);
 });
}
test('human enrollment in a real trial survives animal-background mentions',()=>{
 const title='Soluble fiber and LDL cholesterol in adults';
 const abstract='Previous studies in mice suggested benefit. We enrolled 120 adults. Soluble fiber reduced LDL cholesterol in these participants.';
 assert.equal(populationCompatible('Soluble fiber lowers LDL cholesterol in adults.',abstract,title),true);
});
test('pediatric-only and adult-only papers cannot stand in for each other',()=>{
 assert.equal(populationCompatible('Fiber lowers LDL cholesterol in adults.','Background describes adults. Children were randomized.','Soluble fiber and LDL cholesterol in children'),false);
 assert.equal(populationCompatible('Fiber lowers LDL cholesterol in children.','A trial of 120 adults.','Soluble fiber and LDL cholesterol in adults'),false);
});
test('question scope does not silently overwrite an explicit claim population',()=>{
 assert.equal(researchClaim('Fiber lowers LDL cholesterol in children.',[],question),'Fiber lowers LDL cholesterol in children.');
 assert.equal(researchClaim('Fiber lowers LDL cholesterol in guinea pigs.',[],question),'Fiber lowers LDL cholesterol in guinea pigs.');
 const resolved=researchClaim('It can lower LDL cholesterol.',['Soluble fiber forms a gel.','It can lower LDL cholesterol.'],question);
 assert.equal(resolved,'Soluble fiber can lower LDL cholesterol in adults.');
});
test('human questions reject laboratory-only sources; unknown scope is not fabricated',()=>{
 const resolved=researchClaim('Soluble fiber lowers LDL cholesterol.',[],'How does fiber affect cholesterol in humans?');
 assert.match(resolved,/in humans\.$/);
 assert.equal(populationCompatible(resolved,'Soluble fiber lowered LDL in vitro.','Soluble fiber in cultured cells'),false);
 assert.equal(researchClaim('Soluble fiber lowers LDL cholesterol.',[],''),'Soluble fiber lowers LDL cholesterol.');
});
test('population words do not replace the outcome in evidence validation',()=>{
 const base='Soluble fiber reduces LDL cholesterol.';
 const resolved=researchClaim(base,[],'How does fiber affect cholesterol in humans?');
 const paper={...human,abstract:'Soluble fiber reduces LDL cholesterol in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
 assert.equal(validateAssessment(resolved,paper,item(paper)).status,'found');
});
test('actual search excludes the animal paper before AI assessment and retains the human trial',async()=>{
 const resolved=researchClaim(claim,[claim],question);
 const sources=await searchScientificWorks(resolved,x=>x,{storage:null,fetchImpl:async()=>({ok:true,status:200,json:async()=>({results:[animal,human]})})});
 assert.deepEqual(sources.map(s=>s.id),['human']);
});
for(const view of ['a','b'])test(`${view}: main assessment passes the question population through search and AI`,async()=>{
 const code=readFileSync(new URL(`../${view}/app.mjs`,import.meta.url),'utf8');
 const start=code.indexOf('async function analyzeOneClaim('),end=code.indexOf('function setResearchCooldown',start);
 const state={claims:[claim],question,chatKey:'key',cache:{sources:{},evaluations:{}},errors:{}};
 let searched,assessed;
 const factory=new Function('state','render','researchClaim','fetchOpenAlex','assessSources','hashClaim','assessmentKey','heuristicAssessment','persistCache','setResearchCooldown',code.slice(start,end)+'return analyzeOneClaim;');
 const run=factory(state,()=>{},researchClaim,async text=>{searched=text;return rankTopicalMatches(text,[animal,human]);},async(text,sources)=>{assessed=text;assert.deepEqual(sources.map(s=>s.id),['human']);return {human:{status:'limited',method:'on-device-ai'}};},hashClaim,assessmentKey,()=>{},async()=>{},()=>{});
 assert.equal(await run(claim,'ai','key'),'ok');assert.match(searched,/in adults\.$/);assert.equal(assessed,searched);
 assert.deepEqual(state.claims,[claim]);assert.deepEqual(state.cache.sources[hashClaim(claim)].map(s=>s.id),['human']);
});
test('new population rules invalidate older saved source lists',()=>{
 assert.match(storageKeyForChat('https://chatgpt.com/c/test','answer'),/ai-plan-rerank-v21/);
});

test('unknown population cannot become green or red for an adult question',()=>{
 const resolved=researchClaim('Soluble fiber reduces LDL cholesterol.',[],question);
 const unknown={id:'unknown',title:'Soluble fiber and LDL cholesterol',abstract:'Soluble fiber reduces LDL cholesterol compared with control. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
 assert.equal(validateAssessment(resolved,unknown,item(unknown)).status,'limited');
 const opposite={...unknown,abstract:'Soluble fiber increases LDL cholesterol compared with control. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
 assert.equal(validateAssessment(resolved,opposite,{...item(opposite),status:'contradicts',explicitOpposition:true}).status,'limited');
});

test('missing or generic follow-up question uses explicit population from the complete answer',()=>{
 const answer='Dietary soluble fiber can lower LDL cholesterol in adults. '+claim;
 for(const q of ['', 'Answer broadly']){
  const resolved=researchClaim(claim,[claim],q,answer);
  assert.match(resolved,/in adults\.$/);
  assert.deepEqual(rankTopicalMatches(resolved,[animal,human]).map(s=>s.id),['human']);
 }
});
test('explicit question population takes precedence over discussion of other groups in an answer',()=>{
 const resolved=researchClaim('Soluble fiber lowers LDL cholesterol.',[],question,'Studies have also examined children and animals.');
 assert.match(resolved,/in adults\.$/);
});
test('a childhood-titled study cannot use adult background to pass the age-group gate',()=>{
 const childhood={id:'child',title:'Soluble fiber enhances the hypocholesterolemic effect of the step I diet in childhood.',abstract:'Psyllium lowers LDL cholesterol in studies of adults. A small number of studies in children have tested soluble fiber. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
 const resolved=researchClaim(claim,[claim],question);
 assert.deepEqual(rankTopicalMatches(resolved,[childhood]),[]);
 assert.equal(validateAssessment(resolved,childhood,item(childhood)).status,'irrelevant');
});
for(const view of ['a','b'])test(`${view}: actual search/assessment still gets adult scope when question capture is empty`,async()=>{
 const code=readFileSync(new URL(`../${view}/app.mjs`,import.meta.url),'utf8');
 const start=code.indexOf('async function analyzeOneClaim('),end=code.indexOf('function setResearchCooldown',start);
 const state={claims:[claim],question:'',answer:'Soluble fiber lowers LDL cholesterol in adults. '+claim,chatKey:'key',cache:{sources:{},evaluations:{}},errors:{}};
 let resolved;
 const factory=new Function('state','render','researchClaim','fetchOpenAlex','assessSources','hashClaim','assessmentKey','heuristicAssessment','persistCache','setResearchCooldown',code.slice(start,end)+'return analyzeOneClaim;');
 const run=factory(state,()=>{},researchClaim,async text=>{resolved=text;return rankTopicalMatches(text,[animal,human]);},async(text,sources)=>{assert.deepEqual(sources.map(s=>s.id),['human']);return {human:{status:'limited',method:'on-device-ai'}};},hashClaim,assessmentKey,()=>{},async()=>{},()=>{});
 assert.equal(await run(claim,'ai','key'),'ok');assert.match(resolved,/in adults\.$/);
});

for(const view of ['a','b'])test(`${view}: diagnostics expose the actual manifest version and captured/missing question`,()=>{
 const code=readFileSync(new URL(`../${view}/app.mjs`,import.meta.url),'utf8');
 const start=code.indexOf('  if(state.message || (!state.demo && state.answer))'),end=code.indexOf('\n  }',start)+4;
 const factory=new Function('state','el','body','assessmentProgressText','sourceList','evaluation','chrome',code.slice(start,end));
 for(const questionRead of [question,'']){
  const nodes=[];const el=(tag,cls='',text='')=>({tag,cls,text,children:[],append(...xs){this.children.push(...xs);}});
  factory({message:'Saved',answer:'answer',question:questionRead,claims:[],demo:false},el,{append:n=>nodes.push(n)},()=>'',()=>[],()=>null,{runtime:{getManifest:()=>({version:'1.0.13'})}});
  const flatten=n=>[n.text,...n.children.map(flatten)].join(' ');const text=nodes.map(flatten).join(' ');
  assert.match(text,/Extension version: 1\.0\.13/);
  assert.ok(text.includes(questionRead||'Not captured; population context falls back to the answer.'));
 }
});

