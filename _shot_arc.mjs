import WebSocket from 'ws';
import {writeFileSync} from 'node:fs';
const list=await (await fetch('http://127.0.0.1:9333/json')).json();
const t=list.find(x=>x.type==='page');
const ws=new WebSocket(t.webSocketDebuggerUrl);
let id=0;const pend=new Map();const errs=[];
ws.on('message',d=>{const m=JSON.parse(d);if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id);}if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.text+' '+(m.params.exceptionDetails.exception?.description||''));});
await new Promise(r=>ws.on('open',r));
const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)return 'EVALERR:'+(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
await send('Runtime.enable');await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:2,mobile:true});
await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
await send('Page.navigate',{url:'http://127.0.0.1:4173/?t='+Date.now()});
await wait(2200);
await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:420,y:195}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(150);
await ev("document.getElementById('account').value='tester';document.getElementById('loginForm').requestSubmit()");await wait(900);
await ev("document.getElementById('solo').click()");await wait(1600);
if(await ev("!document.getElementById('capture').hidden")){await ev("document.getElementById('captureBtn').click()");await wait(900);}
async function tap(sel){const r=await ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)});const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x,y:r.y}]});await wait(40);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(150);}
// aim slightly downward via drag on touchLook center-left
for(let k=0;k<3;k++){await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:300,y:210,id:1}]});await wait(30);await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:300,y:230,id:1}]});await wait(30);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(30);}
await tap('[data-touch=nade]');await wait(400);
console.log('info:',await ev("JSON.stringify({range:document.getElementById('throwRange').textContent,time:document.getElementById('throwTime').textContent})"));
await ev("document.getElementById('hud').style.visibility='hidden';document.getElementById('touchUI').style.visibility='hidden'");
await wait(120);
const shot=await send('Page.captureScreenshot',{format:'png',clip:{x:250,y:80,width:360,height:220,scale:2}});writeFileSync('_arc_clean.png',Buffer.from(shot.data,'base64'));const shotF=await send('Page.captureScreenshot',{format:'png'});writeFileSync('_arc_full.png',Buffer.from(shotF.data,'base64'));
await ev("document.getElementById('hud').style.visibility='';document.getElementById('touchUI').style.visibility=''");
console.log('errs:',JSON.stringify(errs.slice(0,3)));
ws.close();
