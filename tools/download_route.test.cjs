'use strict';
// Test via an installed Playwright Chromium. All remote requests are mocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {spawn} = require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const listen = 'http://127.0.0.1:17941';
const asset='https://github.com/LK-BLOG/MollyPaw/releases/download/test/MollyPaw.exe';
const hex='a1'.repeat(32);
(async () => {
 const server=spawn('python3',['-m','http.server','17941','--bind','127.0.0.1'],{stdio:['ignore','ignore','ignore']});
 let browser;
 try {
 await new Promise((ok,bad)=>{const ready=async(n)=>{try {if((await fetch(listen)).ok)return ok()}catch{}if(n>20)return bad(Error('server'));setTimeout(()=>ready(n+1),100);};ready(0)});
 browser=await chromium.launch({...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const snap=JSON.parse(fs.readFileSync('releases.json','utf8'));
 const fixture=JSON.parse(JSON.stringify(snap)); fixture.releases[0].assets[0].digest='sha256:'+hex;
 for (const mode of ['live-select','all-fail','snapshot','missing-hash','no-exe','none']) {
  const errors=[], head=[];
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const q=route.request(), u=new URL(q.url());
   if(u.host==='api.github.com'){
    if (mode==='none'||mode==='snapshot')return route.fulfill({status:503});
    return route.fulfill({json:[{tag_name:'test',name:'Test version',assets:[{name:mode==='no-exe'?'source.zip':'MollyPaw.exe',size:14,browser_download_url:asset,digest:mode==='missing-hash'?'sha256:bad':'sha256:'+hex}]}]});
   }
   if(u.origin===listen){
    if (u.pathname==='/releases.json'&&mode==='none') return route.fulfill({status:404});
    if (u.pathname==='/releases.json'&&mode==='snapshot') return route.fulfill({json:fixture});
    return route.continue();
   }
   if (u.pathname.includes('MollyPaw.exe')) {
    head.push(q.method()); if(u.host==='ghproxy.net'&&['live-select','missing-hash','snapshot'].includes(mode))return route.fulfill({status:200});
    return route.abort('failed');
   }
   return route.abort('blockedbyclient');
  });
  await page.goto(listen+'/?mode=dev');
  await page.waitForFunction(m=>{
   const s=document.querySelector('[data-ver=route]').textContent;
   return s.includes(['live-select','snapshot','missing-hash'].includes(m)?'优先：线路 B':['no-exe','none'].includes(m)?'尚无 Windows':'没有确认到');
  },mode);
  const state=await page.evaluate(()=>({
   main:[...document.querySelectorAll('[data-dl="primary"]')].map(e=>[e.getAttribute('href'),e.dataset.via]),
   links:[...document.querySelectorAll('.mirror-go')].map(e=>[e.hostname,e.getAttribute('aria-disabled')]),
   fallback:document.querySelector('#officialFallback').href, sum:document.querySelector('#sumLine').textContent,
   disabled:document.querySelector('#sumCopyBtn').disabled, fits:document.documentElement.scrollWidth<=innerWidth
  }));
  assert.deepEqual(errors,[]);
  if(['none','no-exe'].includes(mode)){assert.equal(state.links.length,0);assert.match(state.fallback,/\/releases\/latest$/)}
  else {assert.equal(state.links.length,6);assert(state.links.some(([n,d])=>n==='ghfast.top'&&!d));assert(state.links.some(([n,d])=>n==='ghproxy.net'&&!d));assert.equal(head.length,6);assert(head.every(x=>x==='HEAD'))}
  for(const [href,via] of state.main){if(['live-select','snapshot','missing-hash'].includes(mode)){assert.equal(via,'mirror');assert(href.startsWith('https://ghproxy.net/https://github.com/'));}else{assert.equal(via,'manual');assert.equal(href,'#mirror-options');}}
  if(['live-select','all-fail'].includes(mode)){assert.equal(state.sum,hex);assert.equal(state.disabled,false)}
  if (['no-exe','none','missing-hash'].includes(mode)) {assert(state.sum.includes('暂无'));assert(state.disabled)}
  if(mode==='snapshot'){assert.equal(state.sum,hex);assert.equal(state.disabled,false);}
  console.log('PASS',mode);
  await page.close();
 }
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exit(1)});
