import test from 'node:test';
import assert from 'node:assert/strict';
import {researchQuery,rankTopicalMatches} from '../research-search.mjs';
import {researchClaim} from '../research-context.mjs';
import {validateAssessment,assessSources,assessmentProgress,assessmentProgressText} from '../evidence-engine.mjs';

const claims=[
  'Regular aerobic exercise improves sleep quality and helps adults sleep more deeply.',
  'It can reduce the time needed to fall asleep and decrease nighttime awakenings.',
  'Consistent aerobic exercise can increase sleep duration and reduce symptoms of insomnia.'
];
const papers=[
  {id:'mood',title:'Effects of Consistent Aerobic Exercise on the Psychological Functioning of Women',abstract:'Consistent aerobic exercise had a positive effect on psychological functioning, and some characteristics may affect exercise improvement. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'},
  {id:'pressure',title:'Antihypertensive Effects of Aerobic Exercise',abstract:'Aerobic exercise reduced resting systolic and diastolic blood pressure among hypertensive adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'},
  {id:'pulse',title:'Consistent reduction of heart rate through regular aerobic exercise',abstract:'Regular aerobic exercise reduced heart rate in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'},
];
const support=source=>({status:'supports',sameRelationship:true,entireClaim:true,explicitOpposition:false,reason:'Matched result.',quote:source.abstract});

test('each screenshot claim query retains exercise AND sleep, including the pronoun',()=>{
  for(const claim of claims){
    const query=researchQuery(researchClaim(claim,claims));
    assert.match(query,/exercise/);assert.match(query,/sleep/);
  }
});
test('same-intervention papers on unrelated outcomes cannot be retrieved or green',()=>{
  for(const claim of claims)for(const source of papers){
    const contextual=researchClaim(claim,claims);
    assert.deepEqual(rankTopicalMatches(contextual,[source]),[]);
    assert.equal(validateAssessment(contextual,source,support(source)).status,'irrelevant');
  }
});
test('a sleep paper survives alongside rejected mood and pressure papers',()=>{
  const sleep={id:'sleep',title:'Aerobic exercise and sleep quality',abstract:'Aerobic exercise improved sleep quality in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.deepEqual(rankTopicalMatches(claims[0],[...papers,sleep]).map(s=>s.id),['sleep']);
});
test('sleep quality alone does not cover sleep depth even if the model says entireClaim',()=>{
  const partial={id:'sleep',title:'Aerobic exercise and sleep quality',abstract:'Aerobic exercise improved sleep quality and increased total sleep duration in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(validateAssessment(claims[0],partial,support(partial)).status,'limited');
  const complete={...partial,abstract:'Aerobic exercise improved sleep quality and helped adults sleep more deeply. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(validateAssessment(claims[0],complete,support(complete)).status,'found');
});
test('sleep duration alone cannot cover a compound insomnia claim',()=>{
  const partial={id:'sleep',title:'Aerobic exercise and sleep duration',abstract:'Consistent aerobic exercise increased total sleep duration in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(validateAssessment(claims[2],partial,support(partial)).status,'limited');
  const complete={...partial,abstract:'Consistent aerobic exercise increased sleep duration and reduced symptoms of insomnia. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(validateAssessment(claims[2],complete,support(complete)).status,'found');
});
test('outcome guards also apply to fiber/cholesterol and memory/attention',()=>{
  const fiber='Dietary fiber can lower LDL cholesterol.';
  const irrelevant={id:'fiber',title:'Dietary fiber and constipation',abstract:'Dietary fiber improved stool frequency in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.deepEqual(rankTopicalMatches(fiber,[irrelevant]),[]);
  assert.equal(validateAssessment(fiber,irrelevant,support(irrelevant)).status,'irrelevant');
  const lipid={id:'lipid',title:'Dietary fiber and LDL cholesterol',abstract:'Dietary fiber lowered LDL cholesterol in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(validateAssessment(fiber,lipid,support(lipid)).status,'found');
  const sleep='Sleep can improve memory and attention.';
  const partial={id:'memory',title:'Sleep and memory',abstract:'Sleep improved memory in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  assert.equal(validateAssessment(sleep,partial,support(partial)).status,'limited');
});
test('partial model output reports unassessed papers separately from completed searches',async t=>{
  const original=globalThis.LanguageModel;
  t.after(()=>{if(original===undefined)delete globalThis.LanguageModel;else globalThis.LanguageModel=original;});
  const source={id:'sleep',title:'Aerobic exercise and sleep',abstract:'Aerobic exercise improved sleep quality in adults. Further details appear in the article body that accompanies this record online, together with the tables and figures prepared by the authors for every reader.'};
  const sources=[source,{...source,id:'omitted'}];
  globalThis.LanguageModel={create:async()=>({prompt:async()=>JSON.stringify({assessments:[{id:source.id,...support(source)}]}),destroy(){}})};
  const evaluations=await assessSources('Aerobic exercise improves sleep quality.',sources,'ai');
  const getSources=()=>sources,getEvaluation=(_,s)=>evaluations[s.id];
  assert.deepEqual(assessmentProgress(['claim'],getSources,getEvaluation),{total:2,assessed:1,unassessed:1});
  assert.match(assessmentProgressText(['claim'],getSources,getEvaluation),/1 of 2.*1 remain unassessed/);
  assert.equal(evaluations.omitted.method,'topic-only');
});
