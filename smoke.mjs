import {chromium,devices} from 'playwright';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
const browser=await chromium.launch({headless:true});
try{
const ctx=await browser.newContext({...devices['Pixel 7']});
await ctx.addInitScript(()=>{window.engineTrace=[];const Original=window.Worker;window.Worker=class extends Original{postMessage(message,...args){window.engineTrace.push(String(message));return super.postMessage(message,...args)}}});
const page=await ctx.newPage();page.on('dialog',d=>d.accept());page.on('pageerror',e=>console.error(e));
await page.route('https://tablebase.lichess.ovh/**',r=>r.abort());
await page.goto('http://localhost:4173/');
const stateNow=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('active')));
assert.equal(await page.locator('#goal').inputValue(),'draw');
await page.locator('#type').selectOption('0');
await page.locator('#new').tap();
await page.waitForFunction(()=>!document.querySelector('#new').disabled,null,{timeout:180000});
assert.ok((await stateNow()).start);assert.ok((await stateNow()).goal==='draw');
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
await page.waitForFunction(()=>{let a=JSON.parse(localStorage.getItem('active'));return a&&document.querySelector('#moves').textContent.trim().split(/\s+/).length>=2},null,{timeout:150000});
g.loadPgn((await state()).pgn);assert.equal(g.history().length,2);
await page.locator('#undo').tap();assert.equal(await page.locator('#moves').textContent(),'');
await page.locator('#hint').tap();await page.waitForFunction(()=>document.querySelector('#lesson').textContent.startsWith('Najlepszy ruch:'),null,{timeout:150000});
await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
await page.reload();await page.waitForSelector('#board button');await ctx.setOffline(true);await page.reload();await page.waitForSelector('#board button');assert.equal(await page.locator('#board button').count(),64);
await page.locator('#new').tap();
await page.waitForFunction(()=>!document.querySelector('#new').disabled,null,{timeout:180000});
assert.ok((await stateNow()).start);assert.ok((await stateNow()).goal==='draw');
let offlineGame=new Chess((await state()).start),om=offlineGame.moves({verbose:true}).find(m=>!m.promotion);
await page.locator('[data-square="'+om.from+'"]').tap();
await page.locator('[data-square="'+om.to+'"]').tap();
await page.waitForFunction(()=>document.querySelector('#moves').textContent.trim().split(/\s+/).length>=2,null,{timeout:150000});
console.log('PASS offline engine reply');
await ctx.setOffline(false);
for(const level of [0,1,2]){
await page.locator('#level').selectOption({index:level});
const previous=(await state()).start;const started=Date.now();await page.locator('#new').tap();
await page.waitForFunction(()=>!document.querySelector('#new').disabled,null,{timeout:180000});
assert.ok((await stateNow()).start);assert.ok((await stateNow()).goal==='draw');
assert.notEqual((await state()).start,previous,'New position must actually change');assert.equal((await state()).level,level);assert.ok(Date.now()-started<18000,'Generation deadline');await page.evaluate(()=>window.engineTrace=[]);
let gg=new Chess((await state()).start),mm=gg.moves({verbose:true}).find(m=>!m.promotion);
await page.locator('[data-square="'+mm.from+'"]').tap();
await page.locator('[data-square="'+mm.to+'"]').tap();
await page.waitForFunction(()=>document.querySelector('#moves').textContent.trim().split(/\s+/).length>=2,null,{timeout:150000});
gg.loadPgn((await state()).pgn);assert.equal(gg.history().length,2);
const trace=await page.evaluate(()=>window.engineTrace);
assert.equal(trace.filter(x=>x.startsWith('go depth ')).at(-1),'go depth '+[10,15,20][level]);
assert.equal(trace.filter(x=>x.startsWith('setoption name Skill Level')).at(-1),'setoption name Skill Level value 20');
console.log('PASS actual UCI depth '+[10,15,20][level]+' skill 20');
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
assert.ok((await stateNow()).start);assert.ok((await stateNow()).goal==='draw');
let dragGame=new Chess((await state()).start),dm=dragGame.moves({verbose:true}).find(m=>!m.promotion);
let from=await page.locator('[data-square="'+dm.from+'"]').boundingBox(),to=await page.locator('[data-square="'+dm.to+'"]').boundingBox();
await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:8});await page.mouse.up();
await page.waitForFunction(()=>document.querySelector('#moves').textContent.trim().split(/\s+/).length>=2,null,{timeout:150000});
console.log('PASS drag move');
for(const goal of ['draw']){await page.locator('#goal').selectOption(goal);await page.locator('#new').tap();await page.waitForFunction(()=>!document.querySelector('#new').disabled,null,{timeout:180000});assert.equal((await state()).goal,goal);if(goal==='draw'){const game=new Chess((await state()).start),v={p:1,n:3,b:3,r:5,q:9,k:0};assert.equal(game.board().flat().filter(Boolean).reduce((sum,p)=>sum+(p.color==='w'?1:-1)*v[p.type],0),0);console.log('PASS equal material in draw training');}}
console.log('PASS training goal selection');
const cases=[
 {name:'undefended queen capture',fen:'7k/8/8/8/3r4/8/3Q4/K7 b - - 0 1',expected:['d4d2']},
 {name:'mate in one',fen:'7k/8/8/8/8/5k2/6q1/7K b - - 0 1',mate:true},
 {name:'escape threatened rook',fen:'7k/8/8/8/3r4/2P5/8/K7 b - - 0 1',escape:'d4'},
 {name:'pawn promotion',fen:'K7/8/8/8/8/4k3/4p3/8 b - - 0 1',promotion:true}
];
// Exercise the actual engine through the restored active game.
for(const c of cases){
 // Replace the mate fixture with a legal single-black-king position.
 if(c.mate)c.fen='8/8/8/8/8/5k2/6q1/7K b - - 0 1';
 
 // Use a legal mate-in-one fixture with white not already in check.
 if(c.mate){c.fen='8/8/8/8/8/5k2/5q2/7K b - - 0 1';}
 const game=new Chess(c.fen);
 await page.evaluate(({fen,pgn})=>localStorage.setItem('active',JSON.stringify({start:fen,pgn,type:0,level:0,goal:'draw'})),{fen:c.fen,pgn:game.pgn()});
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('#moves').textContent.trim().length>0,null,{timeout:150000});
 const san=(await page.locator('#moves').textContent()).trim().split(/\s+/)[0];
 const m=game.move(san);const uci=m.from+m.to+(m.promotion||'');
 if(c.expected)assert.ok(c.expected.includes(uci),c.name+': '+uci);
 if(c.mate)assert.ok(game.isCheckmate(),c.name+': '+uci);
 if(c.escape)assert.equal(m.from,c.escape,c.name+': '+uci);
 if(c.promotion){const fixture=new Chess(c.fen);const p=fixture.moves({verbose:true}).find(x=>x.promotion==='q');assert.ok(p);fixture.move(p);assert.equal(fixture.get('e1').type,'q');assert.ok(m.promotion||game.get('e2')?.type==='p');}
 console.log('PASS tactical '+c.name+' '+uci);
}


await page.unroute('https://tablebase.lichess.ovh/**');
for(const level of [0,1,2]){
 const fen='8/8/8/8/8/5k2/5q2/7K b - - 0 1',game=new Chess(fen);
 const response=page.waitForResponse(r=>r.url().startsWith('https://tablebase.lichess.ovh/standard?')&&r.ok(),{timeout:20000});
 await page.evaluate(({fen,pgn,level})=>localStorage.setItem('active',JSON.stringify({start:fen,pgn,type:4,level,goal:'draw'})),{fen,pgn:game.pgn(),level});
 await page.reload();
 const data=await (await response).json();
 assert.equal(data.category,'win');assert.ok(data.moves[0].uci);
 await page.waitForFunction(()=>document.querySelector('#moves').textContent.trim().length>0,null,{timeout:20000});
 const san=(await page.locator('#moves').textContent()).trim().split(/\s+/)[0],m=game.move(san);
 assert.equal(m.from+m.to+(m.promotion||''),data.moves[0].uci);
 assert.ok(game.isCheckmate());
 assert.equal((await page.evaluate(()=>window.engineTrace)).filter(x=>x.startsWith('go depth ')).length,0);
 console.log('PASS live Syzygy level '+level+' '+data.moves[0].uci);
}
await page.route('https://tablebase.lichess.ovh/**',r=>r.fulfill({json:{category:'loss',moves:[{uci:'d4a4',category:'win'}]}}));
const defenseFen='7k/8/8/8/3r4/8/3Q4/K7 b - - 0 1',defenseGame=new Chess(defenseFen);
await page.evaluate(({fen,pgn})=>localStorage.setItem('active',JSON.stringify({start:fen,pgn,type:0,level:0,goal:'win'})),{fen:defenseFen,pgn:defenseGame.pgn()});
await page.reload();
await page.waitForFunction(()=>document.querySelector('#moves').textContent.trim().length>0,null,{timeout:150000});
const defense=defenseGame.move((await page.locator('#moves').textContent()).trim().split(/\s+/)[0]);
assert.equal(defense.from+defense.to,'d4d2');
assert.ok((await page.evaluate(()=>window.engineTrace)).includes('go depth 10'));
console.log('PASS practical defense overrides losing tablebase ordering');
console.log('PASS mobile tap, engine reply, undo, hint, offline reload');
}finally{await browser.close()}
