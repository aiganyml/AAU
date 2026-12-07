import {planSummary} from '../research-plan.mjs';
import {claimNumber,numberBadge} from '../b/claim-selection.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EVIDENCE_COLORS,PRIORITY_COLORS,evidenceSummary,appendColorLegend} from '../status-presentation.mjs';
import {evidenceStatus,rankClaims} from '../b/priority.mjs';
import {statusDisplay} from '../evidence-engine.mjs';

test('report color semantics distinguish A evidence from B priority',()=>{
  assert.equal(EVIDENCE_COLORS.find(c=>c.tone==='warning').label,'Limited / mixed evidence');
  assert.equal(PRIORITY_COLORS.find(c=>c.tone==='warning').label,'Consider checking');
  assert.equal(EVIDENCE_COLORS.find(c=>c.tone==='danger').label,'Possible contradiction');
  assert.equal(PRIORITY_COLORS.find(c=>c.tone==='danger').label,'Check first');
  assert.equal(PRIORITY_COLORS.find(c=>c.tone==='success').label,'Source found');
});
test('partially assessed claim stays grey while its assessed paper stays yellow',()=>{
  const evaluations=[{method:'on-device-ai',status:'limited'},{method:'topic-only',status:'topic-only'}];
  const claim=evidenceStatus([{id:'one'},{id:'two'}],evaluations);
  assert.equal(claim.label,'Partially assessed');assert.equal(claim.tone,'neutral');
  assert.equal(statusDisplay(evaluations[0]).tone,'warning');
  const counts=evidenceSummary([claim]);
  assert.equal(counts.find(c=>c.tone==='neutral').count,1);
  assert.equal(counts.find(c=>c.tone==='warning').count,0);
});
test('green claim needs at least one AI-validated supporting source and no contradiction',()=>{
  const source=[{id:'one'},{id:'two'}],found={method:'on-device-ai',status:'found'};
  assert.equal(evidenceStatus(source,[found,found]).tone,'success');
  assert.equal(evidenceStatus(source,[found,{method:'topic-only',status:'found'}]).tone,'success');
  assert.equal(evidenceStatus(source,[{method:'topic-only',status:'found'},{method:'topic-only',status:'found'}]).tone,'neutral');
  assert.equal(evidenceStatus(source,[found,{method:'on-device-ai',status:'contradicts'}]).tone,'danger');
});
test('grey evidence can have yellow checking priority, with no invented contradiction',()=>{
  const r=rankClaims({claims:['Dietary fiber lowers LDL cholesterol.'],question:'How does dietary fiber affect LDL cholesterol?',getSources:()=>[{id:'one'}],getEvaluation:()=>({method:'topic-only',status:'topic-only'})});
  assert.equal(r[0].status.tone,'neutral');assert.equal(r[0].tier,'consider');
});

class Node {
  constructor(tag,className='',text=''){Object.assign(this,{tag,className,text:text??'',children:[],attrs:{},classList:{add(){}}});}
  append(...items){this.children.push(...items);}
  setAttribute(key,value){this.attrs[key]=value;}
  addEventListener(){}
  replaceChildren(...items){this.children=items;}
}
const el=(...args)=>new Node(...args),badge=(label,tone)=>el('span',`status-${tone}`,label);
const allText=node=>[node.text,...node.children.map(allText)].join(' ');
test('both legends explain claim/paper levels using text as well as color',()=>{
  const a=el('div'),b=el('div');appendColorLegend(a,el,badge,'a');appendColorLegend(b,el,badge,'b');
  assert.match(allText(a),/grey partially assessed claim can contain a yellow or green paper/);
  assert.match(allText(b),/Page highlights and the numbered card header show priority/);
  assert.equal(a.children[0].tag,'details');assert.equal(b.children[0].tag,'details');
});
test('Evidence Map shows the same summary counters and wording as Verification Priority',()=>{
  const code=readFileSync(new URL('../a/app.mjs',import.meta.url),'utf8');
  const section=code.slice(code.indexOf('function render()'),code.indexOf('function buildClaimCard('));
  const root=el('root'),state={answer:'answer',claims:['one','two'],autoClaims:['one'],demo:false,busy:false,message:'',progress:'',highlighted:null};
  const render=new Function('root','state','el','badge','visibleClaims','claimStatus','evidenceSummary','appendColorLegend','pendingResearch','hashClaim','analyzeAnswer','buildClaimCard','buildCitationSection','assessmentProgressText','sourceList','evaluation','retryableClaims','planSummary','rankClaims','tierCounts',section+'return render;');
  render(root,state,el,badge,()=>state.claims,()=>({label:'Limited evidence',tone:'warning'}),evidenceSummary,appendColorLegend,()=>[],()=>'',()=>{},()=>el('article'),()=>el('section'),()=>'',()=>[],()=>null,()=>[],planSummary,()=>[],()=>({'check-first':1,consider:0,'source-found':0,pending:1}))();
  for(const label of ['1 check first','0 consider','0 source found','1 not selected'])assert.match(allText(root),new RegExp(label));
  // Verification Priority builds the identical badges.
  const b=readFileSync(new URL('../b/app.mjs',import.meta.url),'utf8');
  for(const label of ['check first','consider','source found','not selected'])assert.ok(b.includes(`} ${label}\``)&&code.includes(`} ${label}\``),label);
});

for(const view of ['a','b']){
  const code=readFileSync(new URL(`../${view}/app.mjs`,import.meta.url),'utf8');
  test(`${view}: actual source card names the paper evidence level`,()=>{
    const start=code.indexOf('function buildSourceCard('),end=code.indexOf('\n}',start)+2;
    const create=new Function('el','badge','evaluation','statusDisplay',code.slice(start,end)+'return buildSourceCard;');
    const card=create(el,badge,()=>({status:'limited',method:'on-device-ai',reason:'Partial outcome.'}),statusDisplay)('claim',{title:'Paper',abstract:'Abstract',authors:'Authors',venue:'Journal',year:2026},0);
    assert.match(allText(card),/Paper evidence: Limited evidence/);
  });
  test(`${view}: unselected candidate card still offers explicit Show in answer`,()=>{
    const state={demo:false,answer:'answer',highlighted:{numbers:[]},errors:{},busy:false};
    if(view==='a'){
      const start=code.indexOf('function buildClaimCard('),end=code.indexOf('function buildSourceCard(',start);
      const create=new Function('el','badge','state','claimStatus','sourceList','unassessedSources','numberBadge','claimNumber','visibleClaims',code.slice(start,end)+'return buildClaimCard;');
      const card=create(el,badge,state,()=>({label:'Not checked yet',tone:'neutral'}),()=>[],()=>[],numberBadge,claimNumber,()=>['claim'])('claim',1);
      assert.match(allText(card),/Claim evidence: Not checked yet/);assert.match(allText(card),/Show in answer/);
    }else{
      const start=code.indexOf('function buildPriorityCard('),end=code.indexOf('function signalRow(',start);
      const create=new Function('el','badge','state','isExpanded','TIERS','numberBadge','claimNumber','visibleClaims',code.slice(start,end)+'return buildPriorityCard;');
      const card=create(el,badge,state,()=>false,{pending:{label:'Not checked yet',tone:'neutral'}},numberBadge,claimNumber,()=>['claim'])({claim:'claim',index:1,tier:'pending',status:{label:'Not checked yet',tone:'neutral'}});
      assert.match(allText(card),/Claim evidence: Not checked yet/);assert.match(allText(card),/Show in answer/);
    }
  });
}
