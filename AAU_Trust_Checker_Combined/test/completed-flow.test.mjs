import {savedPlan,rulePlan} from '../research-plan.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {candidateClaims,selectClaimsForSearch} from '../b/claim-selection.mjs';
import {pendingResearch} from '../research-state.mjs';
import {hashClaim,storageKeyForChat} from '../a/logic.mjs';
const claims=['Aerobic exercise improves sleep quality in adults.','Sleep supports memory consolidation in adults.','Regular physical activity reduces blood pressure in adults.'];
const snapshot={url:'https://chatgpt.com/c/completed-flow',answer:claims.join(' '),blocks:claims,parts:[0,0,0],question:'How does exercise affect sleep and health?'};
for(const view of ['a','b']){
 const code=readFileSync(new URL(`../${view}/app.mjs`,import.meta.url),'utf8');
 test(`${view}: a running check displays progress without interim result cards`,()=>{
  const el=(tag,cls='',text='')=>({tag,cls,text,children:[],append(...xs){this.children.push(...xs);},setAttribute(){},replaceChildren(...xs){this.children=xs;}});
  const root=el('root');const start=code.indexOf('function render()'),end=code.indexOf('function build',start);
  const render=new Function('state','root','el',code.slice(start,end)+'return render;');
  render({busy:true,progress:'Checking claim 2 of 3…'},root,el)();
  const nodes=n=>[n,...n.children.flatMap(nodes)];const text=nodes(root).map(n=>n.text).join(' ');
  assert.match(text,/Checking claim 2 of 3/);assert.match(text,/Results will appear when this run finishes/);
  assert.equal(nodes(root).some(n=>n.tag==='article'),false);assert.doesNotMatch(text,/Continue checking|source found|not checked yet/);
 });
 for(const [label,complete,cooldown,expected] of [['partial saved run',false,0,1],['completed saved run',true,0,0],['rate-limited partial run',false,30,0]]){
  test(`${view}: opening ${label} resumes only when needed and permitted`,async()=>{
   const cache={sources:Object.fromEntries((complete?claims:claims.slice(0,1)).map(c=>[hashClaim(c),[]])),evaluations:{},citationChecks:{},
     plan:{...rulePlan(candidateClaims(claims,[0,0,0],30),snapshot.question),claims}};
   const state={busy:false,answer:null};let resumed=0,highlighted=0;
   const start=code.indexOf('async function openSavedOrAnalyze('),end=code.indexOf('\nvoid openSavedOrAnalyze()',start);
   const factory=new Function('state','latestSnapshot','storageKeyForChat','loadCache','candidateClaims','analyzeAnswer','localModelMode','openAlexCooldown','setResearchCooldown','selectClaimsForSearch','selectCheckworthyClaims','hashClaim','extractCitations','pendingResearch','render','applyHighlights','savedPlan','rulePlan',code.slice(start,end)+'return openSavedOrAnalyze;');
   await factory(state,async()=>snapshot,storageKeyForChat,async()=>cache,candidateClaims,async options=>{assert.equal(options.resume,true);resumed++;},async()=>({mode:'ai',reason:'Ready'}),async()=>cooldown,()=>{},selectClaimsForSearch,selectClaimsForSearch,hashClaim,()=>[],pendingResearch,()=>{},async()=>highlighted++,savedPlan,rulePlan)();
   assert.equal(resumed,expected);assert.equal(highlighted,expected?0:1);
   assert.deepEqual(cache.sources[hashClaim(claims[0])],[]);
   if(complete)assert.match(state.message,/completed saved searches/);
   if(cooldown)assert.match(state.message,/Incomplete check/);
  });
 }
}
