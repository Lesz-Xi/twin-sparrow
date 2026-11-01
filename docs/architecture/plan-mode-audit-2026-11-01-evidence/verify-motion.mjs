// Bounded local CDP checks; this exercises the offline study, not the native TUI.
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out=new URL('./',import.meta.url),port=Number(process.argv[2]);
assert(Number.isInteger(port)&&port>0);
const targets=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page=targets.find(t=>t.url===new URL('./planning-motion-study.horizontal-v1.html',import.meta.url).href);
assert(page,'Open the local study in the managed browser first');
const socket=new WebSocket(page.webSocketDebuggerUrl);let seq=0;const pending=new Map(),errors=[];
await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
socket.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params);const call=pending.get(m.id);if(call){pending.delete(m.id);clearTimeout(call.timer);m.error?call.reject(m.error):call.resolve(m.result);}});
function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(new Error(`Timeout ${method}`));},8000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});assert(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));return result.result.value;}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function shot(name){await evaluate('window.scrollTo(0,0)');await wait(80);const metrics=await send('Page.getLayoutMetrics');const size=metrics.cssContentSize;const result=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:size.width,height:size.height,scale:1}});await writeFile(new URL(name,out),Buffer.from(result.data,'base64'));}
const evidence={scope:'Horizontal offline study only; synthetic lifecycle controls, no native terminal',checks:[],errors};
try{
 await send('Runtime.enable');await send('Page.enable');await send('Page.reload');await send('Page.bringToFront');await wait(300);
 await send('Emulation.setDeviceMetricsOverride',{width:1200,height:1000,deviceScaleFactor:1,mobile:false});await evaluate('window.scrollTo(0,0)');await wait(150);
 assert.equal(await evaluate('document.hidden'),false);
 const a=await evaluate('window.planMotionStudy.inspect()');await wait(400);const b=await evaluate('window.planMotionStudy.inspect()');assert(b.paintCount>a.paintCount);assert.equal(b.speed,1.2);evidence.checks.push({name:'visible planning advances at speed 1.2',a,b});
 const geometry=await evaluate(`(()=>{
   const field=window.planMotionStudy.fieldAt, times=[1.0125,4.5375,8.5125,12.0375], names=times.map(t=>field(t).name), ids=field(0).dots.map(d=>d.id);
   let maxBoundaryDelta=0, finite=true, stableIds=true;
   const boundaries=[0,2.25,3,6.75,7.5,9.75,10.5,14.25,15];
   for(const t of boundaries){const a=field(t-1e-6).dots,b=field(t+1e-6).dots;for(let i=0;i<a.length;i++)for(const key of ['x','y','a','r'])maxBoundaryDelta=Math.max(maxBoundaryDelta,Math.abs(a[i][key]-b[i][key]));}
   for(let t=0;t<=30;t+=.025){const dots=field(t).dots;stableIds=stableIds&&dots.length===ids.length&&dots.every((d,i)=>d.id===ids[i]);finite=finite&&dots.every(d=>['x','y','a','r'].every(k=>Number.isFinite(d[k]))&&d.a>=0&&d.a<=1&&d.r>0);}
   const first=field(0).dots,last=field(15).dots;let loopDelta=0;for(let i=0;i<first.length;i++)for(const k of ['x','y','a','r'])loopDelta=Math.max(loopDelta,Math.abs(first[i][k]-last[i][k]));
   const spread=values=>Math.max(...values)-Math.min(...values);
   const scanAxes=[times[0],times[2]].map(t=>{const dots=field(t).dots;return {acrossColumns:spread(dots.filter(d=>/^g2-/.test(d.id)).map(d=>d.a)),acrossRows:spread(dots.filter(d=>/^g[0-9]+-10$/.test(d.id)).map(d=>d.a))};});
   return {names,count:ids.length,maxBoundaryDelta,loopDelta,stableIds,finite,scanAxes,cycleSeconds:window.planMotionStudy.inspect().cycleSeconds};
 })()`);
 assert.deepEqual(geometry.names,['Indexing','Tilling','Indexing','Weaving']);assert(geometry.stableIds&&geometry.finite);assert(geometry.maxBoundaryDelta<.001);assert.equal(geometry.loopDelta,0);assert.equal(geometry.cycleSeconds,15);assert.equal(geometry.scanAxes[0].acrossColumns,0);assert(geometry.scanAxes[0].acrossRows>.3);assert.equal(geometry.scanAxes[1].acrossRows,0);assert(geometry.scanAxes[1].acrossColumns>.3);evidence.checks.push({name:'exact sequence, stable identities, continuous handoffs and loop seam',...geometry});
 for(const [name,time] of [['indexing-a',1.0125],['tilling',4.5375],['indexing-b',8.5125],['weaving',12.0375]]){
   const data=await evaluate(`window.planMotionStudy.sample(${time});document.querySelector('canvas').toDataURL('image/png')`);
   await writeFile(new URL(`horizontal-${name}.png`,out),Buffer.from(data.split(',')[1],'base64'));
 }
 await evaluate("document.querySelector('#restart').click()");await shot('study-desktop-planning.png');
 const ready=await evaluate(`(()=>{document.querySelector('[data-state=ready]').click();const result={...window.planMotionStudy.inspect(),label:document.querySelector('#state').textContent,actions:document.querySelector('#actions').textContent};const exit=document.querySelector('canvas').getAnimations()[0];if(exit){exit.pause();exit.currentTime=125;}return result;})()`);
 assert(!ready.paused&&!ready.scheduled);assert.equal(ready.state,'ready');assert(ready.handoffActive);assert.equal(ready.handoffMs,250);assert.equal(ready.label,'Ready for review');assert.match(ready.actions,/Approve/);
 await shot('study-desktop-handoff-125ms.png');
 await evaluate("document.querySelector('canvas').getAnimations()[0].play()");await wait(350);
 const settled=await evaluate('window.planMotionStudy.inspect()');assert(!settled.handoffActive&&!settled.scheduled);assert.equal(settled.paintCount,ready.paintCount);assert.equal(await evaluate("getComputedStyle(document.querySelector('canvas')).visibility"),'hidden');await shot('study-desktop-ready.png');
 await evaluate("document.querySelector('#restart').click();document.querySelector('[data-state=ready]').click();document.querySelector('#restart').click()");await wait(350);const restarted=await evaluate('window.planMotionStudy.inspect()');assert.equal(restarted.state,'planning');assert(!restarted.handoffActive&&restarted.scheduled);assert.equal(await evaluate("getComputedStyle(document.querySelector('canvas')).visibility"),'visible');
 await evaluate("document.querySelector('[data-state=ready]').click();document.querySelector('[data-state=interrupted]').click()");await wait(300);const interrupted=await evaluate('window.planMotionStudy.inspect()');assert(!interrupted.handoffActive&&!interrupted.scheduled);assert.match(await evaluate("document.querySelector('#actions').textContent"),/approval unavailable/);
 evidence.checks.push({name:'250ms frozen-field handoff; immediate review; restart/interruption cancel stale exit',ready,settled,restarted,interrupted});
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await evaluate("document.querySelector('#restart').click()");await wait(100);await shot('study-mobile-planning.png');
 assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false);
 const dock=await evaluate("(()=>{const c=document.querySelector('canvas').getBoundingClientRect(),body=document.querySelector('.body').getBoundingClientRect();return {width:c.width,height:c.height,belowBody:c.top>=body.bottom};})()");assert(dock.width>dock.height);assert(dock.belowBody);evidence.checks.push({name:'390px horizontal dock below document, no overflow',dock});
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await wait(100);
 const reduced=await evaluate('window.planMotionStudy.inspect()');assert(reduced.reduced&&!reduced.paused&&!reduced.scheduled);assert.equal(reduced.phaseIndex,0);await shot('study-mobile-reduced.png');evidence.checks.push({name:'reduced motion retains static Indexing',reduced});
 const reducedReady=await evaluate("document.querySelector('[data-state=ready]').click();window.planMotionStudy.inspect()");assert(!reducedReady.handoffActive&&!reducedReady.scheduled);assert.equal(await evaluate("getComputedStyle(document.querySelector('canvas')).visibility"),'hidden');evidence.checks.push({name:'reduced-motion completion is immediate',reducedReady});
 assert.equal(errors.length,0);await writeFile(new URL('motion-verification.json',out),JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));
}finally{
 await send('Emulation.setEmulatedMedia',{features:[]});await send('Emulation.clearDeviceMetricsOverride');await evaluate("document.querySelector('#restart').click();window.scrollTo(0,0)");socket.close();
}
