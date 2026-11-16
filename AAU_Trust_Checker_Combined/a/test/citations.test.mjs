// Run on a developer machine: node --test ./test/citations.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractCitations, verifyCitationMetadata, citationLabel } from '../citation-checker.mjs';

const article={
  id:'https://openalex.org/W2741809807',
  display_name:'The state of OA: a large-scale analysis of the prevalence and impact of Open Access articles',
  publication_year:2018,
  doi:'https://doi.org/10.7717/peerj.4375',
  authorships:[{author:{display_name:'Heather Piwowar'}}],
  primary_location:{source:{display_name:'PeerJ'}},
  is_retracted:false
};

test('extract DOI and external URL without duplicates', () => {
  const found = extractCitations(
    'See DOI 10.7717/peerj.4375 and https://example.edu/research.',
    [{href:'https://doi.org/10.7717/peerj.4375',label:'Research article'}]
  );
  assert.equal(found.length,2);
  assert.equal(found[0].doi,'10.7717/peerj.4375');
  assert.equal(found[1].doi,null);
});

test('reject unsafe non-HTTPS links', () => {
  const found=extractCitations('Some claim',[
    {href:'javascript:alert(1)',label:'bad'},
    {href:'file:///etc/passwd',label:'bad'},
    {href:'https://example.org/article',label:'valid'}
  ]);
  assert.equal(found.length,1);
});

test('match valid DOI metadata, not scientific evidence', async () => {
  let url='';
  const result=await verifyCitationMetadata({
    doi:'10.7717/peerj.4375',
    url:'https://doi.org/10.7717/peerj.4375'
  },async requested=>{
    url=requested;
    return {ok:true,status:200,json:async()=>article};
  });
  assert.equal(url,'https://api.openalex.org/works/doi:10.7717/peerj.4375');
  assert.equal(result.status,'found');
  assert.match(result.explanation,/NOT been independently verified/i);
  assert.equal(result.record.year,2018);
});

test('flag retracted publications',async()=>{
  const result=await verifyCitationMetadata({doi:'10.7717/peerj.4375'},async()=>({
    status:200,ok:true,json:async()=>({...article,is_retracted:true})
  }));
  assert.equal(result.status,'retracted');
  assert.equal(citationLabel(result).tone,'danger');
});

test('404 is not proof of fake publication',async()=>{
  const result=await verifyCitationMetadata({doi:'10.0000/notindexed'},async()=>({status:404,ok:false}));
  assert.equal(result.status,'not_indexed');
  assert.match(result.explanation,/does not prove/i);
});

test('do not fetch arbitrary external URLs',async()=>{
  const result=await verifyCitationMetadata({url:'https://unknown.example.com/anything'},async()=>{
    throw new Error('should not make a network request');
  });
  assert.equal(result.status,'unchecked');
});

test('GitHub pull request is not a scientific citation',()=>{
  const found=extractCitations('Review https://github.com/aiganyml/AAU/pull/5',[
    {href:'https://github.com/aiganyml/AAU/pull/5',label:'PR #5'}
  ]);
  assert.deepEqual(found,[]);
});
