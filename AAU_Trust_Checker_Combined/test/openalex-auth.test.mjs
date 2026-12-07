import test from 'node:test';
import assert from 'node:assert/strict';
import {OPENALEX_KEY,normalizeApiKey,readApiKey,saveApiKey,openAlexHeaders,validateApiKey} from '../openalex-auth.mjs';
import {searchScientificWorks} from '../research-search.mjs';
import {verifyCitationMetadata as verifyA} from '../a/citation-checker.mjs';
import {verifyCitationMetadata as verifyB} from '../b/citation-checker.mjs';
const key='fake-test-key-0123456789';
test('local assignment key takes precedence without any settings UI',async()=>{
  assert.equal(await readApiKey(null,async()=>key),key);
});
function store(initial={}){
  const data={...initial};
  return {data,get:async name=>({[name]:data[name]}),set:async values=>Object.assign(data,values)};
}
test('key stays in separate local settings and is sent in a header only',async()=>{
  const storage=store();await saveApiKey('  '+key+'  ',storage);
  assert.equal(await readApiKey(storage),key);
  assert.deepEqual(await openAlexHeaders(storage),{Accept:'application/json',Authorization:`Bearer ${key}`});
  assert.equal(storage.data['aau-openalex:cooldown-until-v2'],0);
});
test('removing the key restores anonymous requests',async()=>{
  const storage=store({[OPENALEX_KEY]:key});await saveApiKey('',storage);
  assert.deepEqual(await openAlexHeaders(storage),{Accept:'application/json'});
});
test('malformed keys are rejected before saving',()=>{
  for(const bad of ['short','key with spaces','key\nwith-newline','https://openalex.org/settings/api-key'])assert.throws(()=>normalizeApiKey(bad));
});
test('validation checks the fixed API endpoint and does not expose the key in its URL',async()=>{
  const ok=await validateApiKey(key,{fetchImpl:async(url,options)=>{
    assert.equal(url,'https://api.openalex.org/rate-limit');
    assert.equal(options.headers.Authorization,`Bearer ${key}`);
    assert.equal(options.redirect,'error');return {ok:true,status:200};
  }});
  assert.equal(ok,true);
});
test('failed validation gives an actionable error without echoing the key',async()=>{
  await assert.rejects(validateApiKey(key,{fetchImpl:async()=>({ok:false,status:403})}),e=>e.message.includes('verify your account email')&&!e.message.includes(key));
});
test('scientific search sends the configured key',async()=>{
  let calls=0;
  await searchScientificWorks('Aerobic exercise improves sleep quality.',x=>x,{
    storage:store({[OPENALEX_KEY]:key}),
    fetchImpl:async(url,options)=>{calls++;assert.ok(!url.includes(key));assert.equal(options.headers.Authorization,`Bearer ${key}`);return {ok:true,status:200,json:async()=>({results:[]})};}
  });assert.ok(calls>=1);
});
test('both concepts use the key for citation metadata as well',async t=>{
  const previous=globalThis.chrome;
  t.after(()=>{if(previous===undefined)delete globalThis.chrome;else globalThis.chrome=previous;});
  globalThis.chrome={storage:{local:store({[OPENALEX_KEY]:key})}};
  for(const verify of [verifyA,verifyB]){
    const result=await verify({doi:'10.1000/test'},async(url,options)=>{
      assert.equal(new URL(url).hostname,'api.openalex.org');
      assert.ok(!url.includes(key));assert.equal(options.headers.Authorization,`Bearer ${key}`);
      return {ok:true,status:200,json:async()=>({id:'https://openalex.org/W123456',display_name:'Example article'})};
    });
    assert.equal(result.status,'found');
  }
});
