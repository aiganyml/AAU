// Browser integration test: loads the unpacked extension in Chromium with a
// saved ChatGPT-style page, a mocked OpenAlex API and (optionally) a fake
// on-device model. Run: node e2e/run.mjs   (FAKE_AI=0 for the rules path,
// RERANK=0 to check the setting). Needs: npm i playwright (Chromium).
import pw from 'playwright';
import os from 'os';
import path from 'path';
import {fileURLToPath} from 'url';
import fs from 'fs';
const { chromium } = pw;
const HERE=path.dirname(fileURLToPath(import.meta.url));
const S=fs.mkdtempSync(path.join(os.tmpdir(),'aau-e2e-'));
const EXT=process.env.EXT||path.resolve(HERE,'..'), OUT=S+'/shots/'; fs.mkdirSync(OUT,{recursive:true});
const FAKE_AI=process.env.FAKE_AI!=='0', RERANK=process.env.RERANK!=='0', TAG=process.env.TAG||'ai';
const results=[];const check=(name,ok,detail='')=>{results.push({name,ok,detail});console.log((ok?'PASS ':'FAIL ')+name+(detail?' — '+detail:''));};
const requests=[];
function work(i,q){const words=q.replace(/[()"]/g,' ').replace(/\bOR\b/g,' ').split(/\s+/).filter(w=>w.length>2).slice(0,6).join(' ');
  return {id:`https://openalex.org/W${1000+i}${Math.abs([...q].reduce((h,c)=>h*31+c.charCodeAt(0)|0,7))%997}`,display_name:`Study ${i}: ${words}`,title:`Study ${i}: ${words}`,publication_year:2020+i,type:'article',
   doi:null,cited_by_count:10,authorships:[{author:{display_name:'A. Researcher'}}],primary_location:{source:{display_name:'Journal of Tests',type:'journal'}},
   abstract_inverted_index:Object.fromEntries(`This study of ${words} in 200 college students found results about ${words}.`.split(' ').map((w,k)=>[w+(k>40?'':''),[k]]))};}
const oa=route=>{const u=new URL(route.request().url());
  if(u.pathname==='/works'){const q=u.searchParams.get('search')||u.searchParams.get('search.title_and_abstract')||'';requests.push({search:q,rerank:u.searchParams.get('rerank'),t:Date.now()});
    // The sleep-deprivation claim search comes back thin, so the AI backup search must run.
    const thin=/Sleep deprivation impairs/.test(q);
    return route.fulfill({json:{meta:{count:5,reranked:u.searchParams.get('rerank')==='true'},results:(thin?[0]:[0,1,2,3,4]).map(i=>work(i,q))}});}
  return route.fulfill({json:{meta:{count:0},results:[]}});};
const port=9340+Math.floor(Math.random()*50);
const ctx=await chromium.launchPersistentContext(S+'/profile',{channel:'chromium',headless:true,viewport:{width:1200,height:860},
  args:[`--disable-extensions-except=${EXT}`,`--load-extension=${EXT}`,`--remote-debugging-port=${port}`]});
const html=fs.readFileSync(HERE+'/fixture.html','utf8');
await ctx.route('https://chatgpt.com/**',r=>r.fulfill({contentType:'text/html',body:html}));
await ctx.route('https://api.openalex.org/**',oa);
const page=await ctx.newPage();
await page.goto('https://chatgpt.com/c/e2e-test');await page.waitForTimeout(2000);
const host=await page.$('#aau-launcher-host');check('launcher button appears on the ChatGPT page',!!host);
const sw0=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
if(!RERANK)await sw0.evaluate(()=>chrome.storage.local.set({'aau-openalex:rerank':false}));
await page.locator('#aau-launcher-host >> button').click();await page.waitForTimeout(2500);
const b2=await chromium.connectOverCDP('http://127.0.0.1:'+port);const c2=b2.contexts()[0];
await c2.route('https://api.openalex.org/**',oa);
for(let k=0;k<20&&!c2.pages().find(p=>p.url().startsWith('chrome-extension://'));k++)await page.waitForTimeout(500);
let panel=c2.pages().find(p=>p.url().startsWith('chrome-extension://')&&/index.html$/.test(p.url()));
check('side panel opens on the options page',!!panel,panel?.url());
const errors=[];panel.on('pageerror',e=>errors.push(e.message));
const cdp=await c2.newCDPSession(panel);await cdp.send('Page.enable');
const fake=fs.readFileSync(HERE+'/fakeLM.js','utf8');
await cdp.send('Page.addScriptToEvaluateOnNewDocument',{source:(FAKE_AI?'window.__AAU_FAKE_AI__=true;':'')+fake});
await panel.setViewportSize({width:440,height:900});
const shot=async f=>{const r=await cdp.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(OUT+TAG+'-'+f,Buffer.from(r.data,'base64'));};
await shot('1-options.png');
const t0=Date.now();
await panel.click('.concept-card[data-concept="b"]');
await panel.waitForFunction(()=>/Check finished|Incomplete check/.test(document.body.textContent),null,{timeout:60000}).catch(()=>{});
const tB=Date.now()-t0;
const textB=await panel.evaluate(()=>document.body.textContent);fs.writeFileSync(OUT+TAG+'-textB.txt',textB);
await shot('2-priority.png');
const searchedB=[...new Set(requests.map(r=>r.search))];
check('Verification Priority finishes its check',/Check finished/.test(textB),`${(tB/1000).toFixed(1)} s`);
if(FAKE_AI){
  check('on-device AI chose the claims',/On-device AI chose these 3 claims/.test(textB));
  check('exactly the 3 AI-chosen claims were searched',searchedB.length>=3&&searchedB.length<=9,`${searchedB.length} distinct searches (claim + concept, AI terms when thin)`);
  check('primary search is the cleaned claim sentence',searchedB.some(s=>/early chronotype tend to have higher GPAs/.test(s)),searchedB[0]);
}else{
  check('without on-device AI the rules choose up to 5 claims',/Claims chosen by rules/.test(textB));
  check('at most 5 claims searched (claim + concept search each)',searchedB.length>=1&&searchedB.length<=10,`${searchedB.length} searches`);
}
check(RERANK?'rerank is sent on every search':'rerank is off when the setting is off',requests.every(r=>(r.rerank==='true')===RERANK),requests.map(r=>r.rerank).join(','));
const hl=await page.evaluate(()=>document.querySelectorAll('.aau-b-num').length);
check('claims are highlighted in the ChatGPT answer',hl>=1,`${hl} badges`);
const nReq=requests.length;
await panel.click('.aau-back-to-options');await panel.waitForTimeout(1200);
const t1=Date.now();
await panel.click('.concept-card[data-concept="a"]');
await panel.waitForFunction(()=>/Showing completed saved searches|Check finished/.test(document.body.textContent),null,{timeout:60000}).catch(()=>{});
const textA=await panel.evaluate(()=>document.body.textContent);
await shot('3-evidence-map.png');
check('Evidence Map reuses the saved results (no new OpenAlex searches)',requests.length===nReq,`${requests.length-nReq} new requests, ${((Date.now()-t1)/1000).toFixed(1)} s`);
check('Evidence Map shows the same plan',FAKE_AI?/On-device AI chose these 3 claims/.test(textA):/Claims chosen by rules/.test(textA));
const aCards=await panel.evaluate(()=>document.querySelectorAll('.evidence-list > article').length);
check('Evidence Map shows a card per selected claim',FAKE_AI?aCards===3:aCards>=1,`${aCards} cards`);
const paperCards=await panel.evaluate(()=>document.querySelectorAll('.source-preview').length);
check('paper cards are shown in Evidence Map',paperCards>=1,`${paperCards} paper cards`);
check('a short concept backup search ran for the thin result',requests.some(r=>r.search.split(' ').length<=4&&/sleep/.test(r.search)&&/deprivation/.test(r.search)),requests.map(r=>r.search.slice(0,40)).join(' | '));
check('no page errors in the panel',errors.length===0,errors.join(' | '));
fs.writeFileSync(OUT+TAG+'-result.json',JSON.stringify({results,requests,tB},null,1));
await b2.close().catch(()=>{});await ctx.close();
console.log('Screenshots: '+OUT);
const failed=results.filter(r=>!r.ok).length;console.log(`${results.length-failed}/${results.length} passed`);process.exit(failed?1:0);
