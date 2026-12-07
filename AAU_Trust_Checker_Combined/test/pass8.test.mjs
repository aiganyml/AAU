// Pass 8: the run budget must also hold when the on-device model is slow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assessSources } from '../evidence-engine.mjs';

const ABSTRACT = 'Participants were randomized to the intervention or control. The intervention reduced the outcome compared with control (p < 0.01). Further details appear in the article body, together with the tables and figures prepared by the authors.';
const sources = [{id: 'a', title: 'Trial A', abstract: ABSTRACT}, {id: 'b', title: 'Trial B', abstract: ABSTRACT}];

test('a spent run budget starts no model call and marks papers as timed out', async () => {
  let calls = 0;
  const sessions = {acquire: async () => { calls++; return {prompt: async () => '{}', destroy() {}}; }};
  const r = await assessSources('The intervention reduces the outcome.', sources, 'ai', {timeoutMs: 1, sessions});
  assert.equal(calls, 0);
  assert.equal(r.a.assessmentState, 'timeout');
  assert.equal(r.b.assessmentState, 'timeout');
});

test('a judgment that hits its time limit is aborted, not left running', async () => {
  let signal = null;
  const sessions = {acquire: async () => ({
    prompt: (text, options) => { signal = options.signal; return new Promise(() => {}); },
    destroy() {},
  })};
  const r = await assessSources('The intervention reduces the outcome.', sources, 'ai', {timeoutMs: 50, sessions});
  assert.equal(r.a.assessmentState, 'timeout');
  assert.ok(signal, 'prompt receives an abort signal');
  assert.equal(signal.aborted, true);
});

import { searchScientificWorks } from '../research-search.mjs';
test('a 429 without a readable Retry-After is retried after a short wait, not turned into a 60 s stop', async () => {
  let n = 0;
  const values = {};
  const storage = {get: async k => ({[k]: values[k]}), set: async v => Object.assign(values, v)};
  const fetchImpl = async () => { n++; return n === 1
    ? {status: 429, headers: {get: () => null}, clone: () => ({json: async () => ({error: 'rate limited'})})}
    : {status: 200, ok: true, json: async () => ({results: []})}; };
  const t0 = Date.now();
  await searchScientificWorks('Sleep supports the immune system in adults.', x => x, {storage, fetchImpl, rerank: false});
  assert.ok(Date.now() - t0 >= 900);
  assert.equal(values['aau-openalex:cooldown-until-v2'], undefined);
});


test("OpenAlex's per-second 429 (\"daily budget is not affected\") is retried, never read as a spent daily budget", async () => {
  let n = 0;
  const values = {};
  const storage = {get: async k => ({[k]: values[k]}), set: async v => Object.assign(values, v)};
  const body = {error: 'Rate limit exceeded', message: 'Rate limit exceeded: this key can send 10 requests per second. Your daily budget is not affected ($0.051 left today). Retry after 1s.', reason: 'requests_per_second', perSecondLimit: 10};
  const fetchImpl = async () => { n++; return n === 1
    ? {status: 429, headers: {get: k => /retry-after/i.test(k) ? '1' : null}, clone: () => ({json: async () => body})}
    : {status: 200, ok: true, json: async () => ({results: []})}; };
  await searchScientificWorks('Sleep supports the immune system in adults.', x => x, {storage, fetchImpl, rerank: false});
  assert.ok(n >= 2);
  assert.equal(values['aau-openalex:cooldown-until-v2'], undefined);
});
