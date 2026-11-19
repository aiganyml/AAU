import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {candidateClaims, selectClaimsForSearch, nearDuplicateClaim, selectedHighlightItems} from '../b/claim-selection.mjs';

const screenshot=[
  'Regular aerobic exercise generally improves sleep quality and supports healthier sleep patterns in adults.',
  'Activities such as walking, jogging, cycling, and swimming can help people fall asleep faster, sleep longer, and experience fewer nighttime awakenings.',
  "Exercise also helps regulate the body's internal clock, reduce stress and anxiety, and improve mood, all of which contribute to better sleep.",
  'Consistent aerobic exercise may improve sleep efficiency, increase restorative deep sleep, and reduce symptoms of insomnia.',
  'The benefits vary depending on exercise intensity, duration, timing, and individual health conditions, but regular moderate-intensity exercise is generally associated with better overall sleep quality and daytime well-being.'
];
test('screenshot paragraph gets three selected claims with their original numbers',()=>{
  const candidates=candidateClaims([screenshot.join(' ')]);
  const chosen=selectClaimsForSearch(candidates,'Answer broadly');
  assert.equal(candidates.length,5);assert.equal(chosen.length,3);
  assert.ok(chosen.includes(screenshot[3]));assert.ok(!chosen.includes(screenshot[4]));
  const items=candidates.map((c,i)=>({claim:c.text,number:i+1}));
  const highlights=selectedHighlightItems(items,chosen);
  assert.deepEqual(highlights.map(i=>i.number),[1,3,4]);
  assert.equal(items.length,5); // other cards stay available
});
test('near duplicates are not researched twice, while new outcomes survive',()=>{
  const first='Regular aerobic exercise improves sleep quality in adults.';
  const repeat='Aerobic exercise improves sleep quality in adults.';
  const distinct='Aerobic exercise improves sleep quality and increases deep sleep in adults.';
  assert.equal(nearDuplicateClaim(first,repeat),true);
  assert.equal(nearDuplicateClaim(first,distinct),false);
  const chosen=selectClaimsForSearch(candidateClaims([first,repeat,distinct]),'Exercise and sleep');
  assert.equal(chosen.length,2);assert.ok(chosen.includes(distinct));
});
test('numbers, negation, direction, populations and interventions cannot be collapsed',()=>{
  const a='Aerobic exercise reduces blood pressure in adults by 5 percent.';
  for(const b of [a.replace('5','15'),a.replace('reduces','increases'),a.replace('reduces','does not reduce'),a.replace('adults','children'),a.replace('Aerobic','Resistance')]){
    assert.equal(nearDuplicateClaim(a,b),false,b);
  }
});
test('a short answer with three distinct findings can keep all three',()=>{
  const sentences=['Exercise improves sleep quality.','Sleep improves attention.','Adequate sleep supports memory.'];
  assert.equal(selectClaimsForSearch(candidateClaims(sentences),'Sleep and health').length,3);
});
test('explicit Show in answer can reveal an unselected claim without renumbering',()=>{
  const items=screenshot.map((claim,i)=>({claim,number:i+1}));
  const selected=[screenshot[0],screenshot[2],screenshot[3]];
  assert.deepEqual(selectedHighlightItems(items,selected,2).map(i=>i.number),[1,2,3,4]);
  assert.deepEqual(selectedHighlightItems(items,selected).map(i=>i.number),[1,3,4]);
});

for(const view of ['a','b']){
  const code=readFileSync(new URL(`../${view}/app.mjs`,import.meta.url),'utf8');
  const items=screenshot.map((claim,i)=>({claim,number:i+1,tier:'consider'}));
  const state={demo:false,tabId:1,claims:screenshot,autoClaims:[screenshot[0],screenshot[2],screenshot[3]]};
  const ranking=()=>items.map(item=>({claim:item.claim,index:item.number-1,tier:item.tier}));
  test(`${view}: actual applyHighlights sends only the shared selected set`,async()=>{
    const start=code.indexOf('async function applyHighlights()'),end=code.indexOf('async function clearHighlights()',start);
    const sent=[];
    const chrome={scripting:{executeScript:async request=>{sent.push(request.args[0]);return [{result:{count:3,numbers:[1,3,4]}}];}}};
    const run=new Function('state','chrome','ranking','TIERS','selectedHighlightItems','highlightTier','claimStatus','pageHighlight','render',code.slice(start,end)+'return applyHighlights;');
    await run(state,chrome,ranking,{consider:{label:'Consider'}},selectedHighlightItems,()=> 'consider',()=>({label:'Limited'}),()=>{},()=>{})();
    assert.deepEqual(sent[0].map(i=>i.number),[1,3,4]);
  });
  test(`${view}: actual Show in answer recovery keeps selection plus requested candidate`,async()=>{
    const start=code.indexOf('async function scrollAnswerTo('),end=code.indexOf('function openClaimCard(',start);
    const sent=[];
    function pageHighlight(){} function pageScrollTo(){}
    let scrolls=0;
    const chrome={scripting:{executeScript:async request=>{
      if(request.func===pageScrollTo)return [{result:++scrolls>1}];
      sent.push(request.args[0]);return [{result:{count:4,numbers:[1,2,3,4]}}];
    }}};
    const run=new Function('state','chrome','ranking','TIERS','selectedHighlightItems','highlightTier','claimStatus','pageHighlight','pageScrollTo',code.slice(start,end)+'return scrollAnswerTo;');
    assert.equal(await run(state,chrome,ranking,{consider:{label:'Consider'}},selectedHighlightItems,()=> 'consider',()=>({label:'Limited'}),pageHighlight,pageScrollTo)(2),true);
    assert.deepEqual(sent[0].map(i=>i.number),[1,2,3,4]);
  });
}
