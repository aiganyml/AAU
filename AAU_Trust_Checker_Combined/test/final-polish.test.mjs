import {planSummary} from '../research-plan.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {candidateClaims,selectClaimsForSearch,highlightFragment,selectedHighlightItems} from '../b/claim-selection.mjs';
import {rankClaims} from '../b/priority.mjs';
import {validateAssessment} from '../evidence-engine.mjs';

const measured='For example, consuming approximately 5–10 grams of soluble fiber daily can lower LDL cholesterol by around 3–5%, although results vary depending on the type of fiber.';
test('display span removes a rhetorical example prefix but keeps quantities and all limitations',()=>{
  const fragment=highlightFragment(measured);
  assert.equal(fragment,measured.slice('For example, '.length));
  assert.ok(measured.includes(fragment));assert.match(fragment,/approximately 5–10.*can lower.*around 3–5%.*although results vary/);
  const item=selectedHighlightItems([{claim:measured,number:4}],[measured])[0];
  assert.equal(item.claim,measured);assert.equal(item.highlightText,fragment);assert.equal(item.number,4);
});
test('trimming never removes uncertainty, negation, population or a quantified attribution',()=>{
  for(const claim of [
    'Soluble fiber may not lower LDL cholesterol in every adult.',
    'A 2023 meta-analysis found that 5 grams of soluble fiber reduced LDL by 5.6 mg/dL.',
    'Fiber can lower LDL, although results vary with dosage and population.',
    'If consumed with a meal, soluble fiber may lower LDL cholesterol.',
  ])assert.equal(highlightFragment(claim),claim);
  assert.equal(highlightFragment('Research shows that soluble fiber may lower LDL cholesterol.'),'soluble fiber may lower LDL cholesterol.');
});
test('seven numeric findings receive a focus set of three, other candidates remain available',()=>{
  const claims=Array.from({length:7},(_,i)=>`A controlled study found that fiber reduced LDL cholesterol by ${i+1} percent in adults.`);
  const candidates=candidateClaims(claims),chosen=selectClaimsForSearch(candidates,'Fiber and LDL cholesterol');
  assert.equal(candidates.length,7);assert.equal(chosen.length,3);
});
test('summary and advice do not displace empirical findings across topics',()=>{
  for(const topic of ['Sleep improves memory in adults.','Aerobic exercise improves sleep quality in adults.','Soluble fiber lowers LDL cholesterol in adults.']){
    const candidates=candidateClaims([topic,'Overall, you should try this regularly.','I recommend starting today.']);
    assert.deepEqual(candidates.map(c=>c.text),[topic]);
  }
});
test('association wording in background does not force a limited mechanism claim to red',()=>{
  const claim='Soluble fiber can lower LDL cholesterol in adults.';
  const r=rankClaims({claims:[claim],question:'',getSources:()=>[{id:'p',abstract:'LDL was associated with health. Soluble fiber can lower LDL cholesterol.'}],getEvaluation:()=>({method:'on-device-ai',status:'limited',reason:'The mechanism is not fully established.'}),aiRan:true})[0];
  assert.equal(r.tier,'consider');assert.equal(r.status.label,'Limited evidence');
  assert.doesNotMatch(r.signals.estimate.join(' '),/sources describe an association/);
});
test('deterministic wording and validation rules are kept separate from AI reasons',()=>{
  const r=rankClaims({claims:['Aerobic exercise always improves sleep quality in adults.'],question:'',getSources:()=>[{id:'p'}],getEvaluation:()=>({method:'on-device-ai',status:'limited',reason:'The paper covers a narrower population.'}),aiRan:true})[0];
  assert.match(r.signals.automatic.join(' '),/absolute wording/);
  assert.deepEqual(r.signals.estimate,['The paper covers a narrower population.']);
  const claim='Soluble fiber lowers LDL cholesterol by 5 percent.';
  const source={id:'p',title:'Soluble fiber and LDL cholesterol',abstract:'Soluble fiber lowers LDL cholesterol by 3 percent in adults.'};
  const ev=validateAssessment(claim,source,{status:'supports',sameRelationship:true,entireClaim:true,explicitOpposition:false,quote:source.abstract,reason:'The result supports the claim.'});
  assert.equal(ev.reasonOrigin,'validation');
  const ranked=rankClaims({claims:[claim],question:'',getSources:()=>[source],getEvaluation:()=>ev})[0];
  assert.equal(ranked.signals.estimate.length,0);assert.match(ranked.signals.automatic.join(' '),/could not be grounded/);
});
for(const view of ['a','b'])test(`${view}: analysis details collapse routine diagnostics and open failures`,()=>{
  const code=readFileSync(new URL(`../${view}/app.mjs`,import.meta.url),'utf8');
  const start=code.indexOf("  if(state.message || (!state.demo && state.answer))"),end=code.indexOf('\n  }',start)+4;
  const nodes=[];const el=(tag,cls,text)=>({tag,cls,text,children:[],append(...xs){this.children.push(...xs);}});
  for(const [message,open] of [['Showing saved results.',false],['OpenAlex rate limit reached.',true]]){
    const run=new Function('state','el','body','assessmentProgressText','sourceList','evaluation',code.slice(start,end));
    run({message,answer:'answer',demo:false,claims:[]},el,{append:n=>nodes.push(n)},()=> 'AI assessed 2 of 3 matches.',()=>[],()=>null);
    assert.equal(nodes.at(-1).tag,'details');assert.equal(nodes.at(-1).open,open);
  }
});

// Execute the injected functions against text nodes (including inline wrappers),
// rather than asserting only that their source code contains a selector.
import {pageHighlight as highlightA} from '../a/highlighter.mjs';
import {pageHighlight as highlightB} from '../b/highlighter.mjs';
function mockPage(t,parts){
  class N {
    constructor(tag,text=''){this.tag=tag;this.nodeValue=text;this.childNodes=[];this.dataset={};}
    append(...xs){for(const x of xs){this.childNodes.push(x);x.parentNode=this;x.parentElement=this;}}
    get textContent(){return this.tag==='#text'?this.nodeValue:this.childNodes.map(n=>n.textContent).join('');}
    set textContent(s){this.childNodes=[];this.append(new N('#text',s));}
    get innerText(){return this.textContent;}
    querySelector(){return null;}
    addEventListener(){}
    normalize(){}
    splitText(at){const next=new N('#text',this.nodeValue.slice(at));this.nodeValue=this.nodeValue.slice(0,at);this.after(next);return next;}
    after(next){const p=this.parentNode;p.childNodes.splice(p.childNodes.indexOf(this)+1,0,next);next.parentNode=p;next.parentElement=p;}
    replaceWith(...xs){const p=this.parentNode;p.childNodes.splice(p.childNodes.indexOf(this),1,...xs);for(const n of xs){n.parentNode=p;n.parentElement=p;}}
  }
  const root=new N('p'),head=new N('head');
  for(const part of parts){const inline=new N('span');inline.append(new N('#text',part));root.append(inline);}
  const texts=n=>n.tag==='#text'?[n]:n.childNodes.flatMap(texts);
  const saved={};for(const k of ['document','NodeFilter','getComputedStyle'])saved[k]=globalThis[k];
  t.after(()=>{for(const k of Object.keys(saved)){if(saved[k]===undefined)delete globalThis[k];else globalThis[k]=saved[k];}});
  globalThis.NodeFilter={SHOW_TEXT:4};globalThis.getComputedStyle=()=>({display:'inline'});
  globalThis.document={head,getElementById:()=>null,createElement:tag=>new N(tag),
    querySelectorAll:selector=>selector.includes('data-message-author-role')?[root]:[],
    createTreeWalker:n=>{let i=0;const nodes=texts(n);return {nextNode:()=>nodes[i++]||null};}};
  const marks=n=>[...(n.className?.endsWith('-mark')?[n]:[]),...n.childNodes.flatMap(marks)];
  return {root,marks:()=>marks(root)};
}
for(const [view,highlight] of [['a',highlightA],['b',highlightB]]){
  test(`${view}: injected highlighting paints an exact fragment across inline nodes`,t=>{
    const page=mockPage(t,['For example, ',measured.slice(13,65),measured.slice(65)]);
    const result=highlight(selectedHighlightItems([{claim:measured,number:4,tier:'consider',label:'Limited'}],[measured]));
    assert.equal(result.count,1);assert.deepEqual(result.numbers,[4]);
    assert.equal(page.marks().map(n=>n.textContent).join(''),highlightFragment(measured));
    assert.ok(page.root.textContent.startsWith('For example, '));
  });
  test(`${view}: an edited answer cannot match only the old claim prefix`,t=>{
    const claim='Aerobic exercise may improve sleep quality in adults, although the measured effect is small.';
    const page=mockPage(t,[claim.replace('effect is small','effect is uncertain')]);
    assert.equal(highlight([{claim,number:1,tier:'consider',label:'Limited'}]).count,0);
    assert.equal(page.marks().length,0);
  });
}

test('Evidence Map folds unselected candidates but keeps their original card numbers',()=>{
  class N {
    constructor(tag,cls='',text=''){Object.assign(this,{tag,cls,text,children:[],attrs:{}});}
    append(...nodes){this.children.push(...nodes);}
    setAttribute(k,v){this.attrs[k]=v;}
    addEventListener(){}
    replaceChildren(...nodes){this.children=nodes;}
  }
  const el=(...args)=>new N(...args),root=el('root');
  const claims=Array.from({length:7},(_,i)=>`Claim ${i+1}`),selected=[claims[1],claims[3],claims[5]];
  const state={answer:'answer',claims,autoClaims:selected,demo:false,busy:false,message:'Saved results.',progress:'',highlighted:null,cache:{}};
  const code=readFileSync(new URL('../a/app.mjs',import.meta.url),'utf8');
  const section=code.slice(code.indexOf('function render()'),code.indexOf('function buildClaimCard('));
  const render=new Function('root','state','el','badge','visibleClaims','claimStatus','evidenceSummary','appendColorLegend','pendingResearch','hashClaim','analyzeAnswer','buildClaimCard','buildCitationSection','assessmentProgressText','sourceList','evaluation','retryableClaims','planSummary','rankClaims','tierCounts',section+'return render;');
  render(root,state,el,()=>el('span'),()=>claims,()=>({tone:'neutral'}),()=>[],()=>{},()=>[],()=>'',()=>{},(c,i)=>{const card=el('article');card.id=`claim-${i+1}`;return card;},()=>el('section'),()=>'',c=>selected.includes(c)?[]:undefined,()=>null,()=>[],planSummary,()=>[],()=>({'check-first':0,consider:0,'source-found':0,pending:0}))();
  const nodes=n=>[n,...n.children.flatMap(nodes)];
  const list=nodes(root).find(n=>n.cls==='evidence-list');
  assert.deepEqual(list.children.filter(n=>n.tag==='article').map(n=>n.id),['claim-2','claim-4','claim-6']);
  const other=list.children.find(n=>n.cls==='other-candidates');
  assert.ok(!other.open);assert.deepEqual(other.children.filter(n=>n.tag==='article').map(n=>n.id),['claim-1','claim-3','claim-5','claim-7']);
});
