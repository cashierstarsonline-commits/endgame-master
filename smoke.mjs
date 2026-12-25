import {chromium,devices} from 'playwright';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
const browser=await chromium.launch({headless:true});
try{
const ctx=await browser.newContext({...devices['Pixel 7']});
const page=await ctx.newPage();page.on('dialog',d=>d.accept());page.on('pageerror',e=>console.error(e));
await page.route('https://tablebase.lichess.ovh/**',r=>r.abort());
await page.goto('http://localhost:4173/');
const stateNow=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('active')));
assert.equal(await page.locator('#goal').inputValue(),'mixed');
await page.locator('#type').selectOption('0');
await page.locator('#new').tap();
await page.waitForFunction(()=>!document.querySelector('#new').disabled,null,{timeout:180000});
assert.ok((await stateNow()).start);assert.ok(['win','draw'].includes((await stateNow()).goal));
assert.equal(await page.locator('#board button').count(),64);
for(const width of [320,360,384,412,540,832]){
await page.setViewportSize({width,height:800});
const geometry=await page.locator('#board').evaluate(b=>{const r=b.getBoundingClientRect();return {w:r.width,h:r.height,tiles:[...b.children].map(c=>{const t=c.getBoundingClientRect();return {x:t.x-r.x,y:t.y-r.y,w:t.width,h:t.height}})}});
assert.ok(Math.abs(geometry.w-geometry.h)<1,'Board square at '+width);
for(const [i,t] of geometry.tiles.entries()){const s=geometry.w/8;assert.ok(Math.abs(t.w-s)<1&&Math.abs(t.h-s)<1&&Math.abs(t.x-i%8*s)<1&&Math.abs(t.y-Math.floor(i/8)*s)<1,'Tile '+i+' at '+width)}
}
await page.setViewportSize({width:393,height:851});
console.log('PASS square board geometry at six viewport widths');
assert.ok(await page.locator('#eval').isHidden());assert.ok(await page.locator('#lesson').isHidden());
await page.locator('.settings summary').tap();await page.locator('#showEval').check();assert.ok(await page.locator('#eval').isVisible());await page.locator('#showEval').uncheck();assert.ok(await page.locator('#eval').isHidden());await page.locator('.settings summary').tap();
assert.ok(await page.locator('#board button').first().evaluate(b=>parseFloat(getComputedStyle(b).fontSize)<b.clientWidth*.85));
console.log('PASS opt-in engine visibility and piece size');
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('active')));
let a=await state(),g=new Chess(a.start),m=g.moves({verbose:true}).find(m=>!m.promotion);
await page.locator('[data-square="'+m.from+'"]').tap();
await page.locator('[data-square="'+m.to+'"]').tap();
await page.waitForFunction(()=>{let a=JSON.parse(localStorage.getItem('active'));return a&&document.querySelector('#moves').textContent.trim().split(/\s+/).length>=2},null,{timeout:60000});
g.loadPgn((await state()).pgn);assert.equal(g.history().length,2);
await page.locator('#undo').tap();assert.equal(await page.locator('#moves').textContent(),'');
await page.locator('#hint').tap();await page.waitForFunction(()=>document.querySelector('#lesson').textContent.startsWith('Najlepszy ruch:'),null,{timeout:60000});
await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
await page.reload();await page.waitForSelector('#board button');await ctx.setOffline(true);await page.reload();await page.waitForSelector('#board button');assert.equal(await page.locator('#board button').count(),64);
await page.locator('#new').tap();
await page.waitForFunction(()=>!document.querySelector('#new').disabled,null,{timeout:180000});
assert.ok((await stateNow()).start);assert.ok(['win','draw'].includes((await stateNow()).goal));
let offlineGame=new Chess((await state()).start),om=offlineGame.moves({verbose:true}).find(m=>!m.promotion);
await page.locator('[data-square="'+om.from+'"]').tap();
await page.locator('[data-square="'+om.to+'"]').tap();
await page.waitForFunction(()=>document.querySelector('#moves').textContent.trim().split(/\s+/).length>=2,null,{timeout:60000});
console.log('PASS offline engine reply');
await ctx.setOffline(false);
for(const level of [0,1,2]){
await page.locator('#level').selectOption({index:level});
await page.locator('#new').tap();
await page.waitForFunction(()=>!document.querySelector('#new').disabled,null,{timeout:180000});
assert.ok((await stateNow()).start);assert.ok(['win','draw'].includes((await stateNow()).goal));
let gg=new Chess((await state()).start),mm=gg.moves({verbose:true}).find(m=>!m.promotion);
await page.locator('[data-square="'+mm.from+'"]').tap();
await page.locator('[data-square="'+mm.to+'"]').tap();
await page.waitForFunction(()=>document.querySelector('#moves').textContent.trim().split(/\s+/).length>=2,null,{timeout:60000});
gg.loadPgn((await state()).pgn);assert.equal(gg.history().length,2);
}
console.log('PASS all difficulty levels');
const manifest=await page.evaluate(async()=>{const link=document.querySelector('link[rel=manifest]');const r=await fetch(link.href);return {ok:r.ok,data:await r.json(),url:link.href}});
assert.ok(manifest.ok);assert.equal(manifest.data.display,'standalone');assert.equal(manifest.data.orientation,'portrait');assert.ok(manifest.data.name);
for(const icon of manifest.data.icons){const r=await ctx.request.get(new URL(icon.src,manifest.url).href);assert.ok(r.ok());}
assert.ok(await page.evaluate(()=>!!navigator.serviceWorker.controller));
const cdp=await ctx.newCDPSession(page);const errors=await cdp.send('Page.getInstallabilityErrors');console.log('Chromium installability diagnostics:',JSON.stringify(errors));assert.equal(errors.installabilityErrors.length,0);
console.log('PASS manifest, icons, service worker and Chromium installability');
await page.locator('#new').tap();
await page.waitForFunction(()=>!document.querySelector('#new').disabled,null,{timeout:180000});
assert.ok((await stateNow()).start);assert.ok(['win','draw'].includes((await stateNow()).goal));
let dragGame=new Chess((await state()).start),dm=dragGame.moves({verbose:true}).find(m=>!m.promotion);
let from=await page.locator('[data-square="'+dm.from+'"]').boundingBox(),to=await page.locator('[data-square="'+dm.to+'"]').boundingBox();
await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:8});await page.mouse.up();
await page.waitForFunction(()=>document.querySelector('#moves').textContent.trim().split(/\s+/).length>=2,null,{timeout:60000});
console.log('PASS drag move');
for(const goal of ['win','draw']){await page.locator('#goal').selectOption(goal);await page.locator('#new').tap();await page.waitForFunction(()=>!document.querySelector('#new').disabled,null,{timeout:180000});assert.equal((await state()).goal,goal);}
console.log('PASS training goal selection');

console.log('PASS mobile tap, engine reply, undo, hint, offline reload');
}finally{await browser.close()}
