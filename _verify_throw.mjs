import WebSocket from 'ws';
import {writeFileSync} from 'node:fs';
const list=await (await fetch('http://127.0.0.1:9333/json')).json();
const t=list.find(x=>x.type==='page');
const ws=new WebSocket(t.webSocketDebuggerUrl);
let id=0;const pend=new Map();const errs=[];
ws.on('message',d=>{const m=JSON.parse(d);if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id);}if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.text+' '+(m.params.exceptionDetails.exception?.description||''));if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errs.push(m.params.args.map(a=>a.value||a.description).join(' '));});
await new Promise(r=>ws.on('open',r));
const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)return 'EVALERR:'+JSON.stringify(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
await send('Runtime.enable');await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
await send('Page.navigate',{url:'http://127.0.0.1:4173/?t='+Date.now()});
await wait(2500);
// activate touch mode
await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:420,y:195}]});
await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
await wait(200);
console.log('touch:',await ev("document.body.classList.contains('touch')"));
await ev("document.getElementById('account').value='tester';document.getElementById('loginForm').requestSubmit()");
await wait(1200);
console.log('solo visible:',await ev("!!document.getElementById('solo')&&!document.getElementById('solo').hidden"));
await ev("document.getElementById('solo').click()");
await wait(1800);
console.log('after solo hud/capture/touch:',await ev("JSON.stringify({hud:!document.getElementById('hud').hidden,capture:!document.getElementById('capture').hidden,touch:!document.getElementById('touchUI').hidden,build:document.getElementById('build').textContent})"));
if(await ev("!document.getElementById('capture').hidden")){await ev("document.getElementById('captureBtn').click()");await wait(1200);}
console.log('state2:',await ev("JSON.stringify({hud:!document.getElementById('hud').hidden,capture:!document.getElementById('capture').hidden,touch:!document.getElementById('touchUI').hidden,nades:document.getElementById('nadesLine').textContent})"));
async function tap(sel){const r=await ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)});if(!b)return null;const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);if(!r||typeof r==='string'){console.log('tap missing',sel,r);return false;}await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x,y:r.y}]});await wait(40);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(120);return true;}
// layout check including cancel
const layout=await ev("JSON.stringify([...document.querySelectorAll('[data-touch]')].map(b=>{const r=b.getBoundingClientRect();return {k:b.dataset.touch,x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)};}))");
const rects=JSON.parse(layout);const bad=[];for(let i=0;i<rects.length;i++){const a=rects[i];if(a.x<0||a.y<0||a.x+a.w>844||a.y+a.h>390)bad.push('out '+a.k);for(let j=i+1;j<rects.length;j++){const b=rects[j];if(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y)bad.push('overlap '+a.k+'/'+b.k);}}
console.log('buttons:',rects.length,'issues:',bad.join(',')||'none','cancel:',JSON.stringify(rects.find(r=>r.k==='cancel')));
// arm grenade
await tap('[data-touch=nade]');await wait(450);
console.log('armed1:',await ev("JSON.stringify({hud:!document.getElementById('throwHud').hidden,time:document.getElementById('throwTime').textContent,name:document.getElementById('throwName').textContent,tag:document.getElementById('throwTag').textContent,range:document.getElementById('throwRange').textContent,hint:document.getElementById('throwHint').textContent,aim:!document.getElementById('throwAim').hidden,cross:!document.getElementById('cross').hidden,line:document.getElementById('nadesLine').textContent,btn:document.querySelector('[data-touch=nade]').textContent,cancel:document.querySelector('[data-touch=cancel]').className})"));
const shot=await send('Page.captureScreenshot',{format:'png'});writeFileSync('_arc.png',Buffer.from(shot.data,'base64'));
await wait(500);
console.log('armed2:',await ev("JSON.stringify({time:document.getElementById('throwTime').textContent,range:document.getElementById('throwRange').textContent,dial:getComputedStyle(document.getElementById('throwDial')).getPropertyValue('--p')})"));
// cancel
await tap('[data-touch=cancel]');await wait(350);
console.log('after cancel:',await ev("JSON.stringify({hud:!document.getElementById('throwHud').hidden,line:document.getElementById('nadesLine').textContent,btn:document.querySelector('[data-touch=nade]').textContent,toast:document.getElementById('toast').textContent})"));
// arm again and throw
await tap('[data-touch=nade]');await wait(250);
console.log('armed3:',await ev("JSON.stringify({line:document.getElementById('nadesLine').textContent,range:document.getElementById('throwRange').textContent})"));
await tap('[data-touch=nade]');await wait(500);
console.log('after throw:',await ev("JSON.stringify({hud:!document.getElementById('throwHud').hidden,line:document.getElementById('nadesLine').textContent,btn:document.querySelector('[data-touch=nade]').textContent})"));
// flash preview
await tap('[data-touch=flash]');await wait(350);
console.log('flash armed:',await ev("JSON.stringify({name:document.getElementById('throwName').textContent,tag:document.getElementById('throwTag').textContent,range:document.getElementById('throwRange').textContent,hint:document.getElementById('throwHint').textContent,kind:document.getElementById('throwHud').dataset.kind})"));
const shot2=await send('Page.captureScreenshot',{format:'png'});writeFileSync('_arc2.png',Buffer.from(shot2.data,'base64'));
await tap('[data-touch=cancel]');await wait(250);
console.log('errors:',JSON.stringify(errs.slice(0,5)));
ws.close();
