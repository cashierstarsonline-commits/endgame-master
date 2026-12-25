import {chromium,devices} from 'playwright';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
const browser=await chromium.launch({headless:true});
try{
const ctx=await browser.newContext({...devices['Pixel 7']});
const page=await ctx.newPage();page.on('dialog',d=>d.accept());page.on('pageerror',e=>console.error(e));
await page.goto('http://localhost:4173/');
await page.locator('#type').selectOption('0');
await page.locator('#new').tap();
assert.equal(await page.locator('#board button').count(),64);
for(const width of [320,360,384,412,540,832]){
await page.setViewportSize({width,height:800});
const geometry=await page.locator('#board').evaluate(b=>{const r=b.getBoundingClientRect();return {w:r.width,h:r.height,tiles:[...b.children].map(c=>{const t=c.getBoundingClientRect();return {x:t.x-r.x,y:t.y-r.y,w:t.width,h:t.height}})}});
assert.ok(Math.abs(geometry.w-geometry.h)<1,'Board square at '+width);
for(const [i,t] of geometry.tiles.entries()){const s=geometry.w/8;assert.ok(Math.abs(t.w-s)<1&&Math.abs(t.h-s)<1&&Math.abs(t.x-i%8*s)<1&&Math.abs(t.y-Math.floor(i/8)*s)<1,'Tile '+i+' at '+width)}
}
await page.setViewportSize({width:393,height:851});
console.log('PASS square board geometry at six viewport widths');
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
console.log('PASS mobile tap, engine reply, undo, hint, offline reload');
}finally{await browser.close()}
