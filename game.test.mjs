import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {STAGES,makeWorld,locomotion,fits,rayWorld,partActive,WEAPONS} from './world.mjs';
import {makeRoom,addPlayer,command,tick,startStage} from './game.mjs';
import {createGameServer} from './server.mjs';
const step=1/60;
const run=(r,s)=>{for(let i=0;i<Math.round(s*60);i++)tick(r,step);};
const act=(r,p,a,v)=>command(r,p,{t:'act',a,v});
const click=(r,p,a,v)=>{act(r,p,a,v);tick(r,step);};
const move=(r,p,data)=>command(r,p,{t:'input',yaw:p.yaw,pitch:p.pitch,...data});
function aimAt(p,q,y){let a=q.x-p.x,b=q.z-p.z;p.yaw=Math.atan2(-a,-b);p.pitch=Math.atan2(y-(p.y+1.62),Math.hypot(a,b));}
function shot(r,p,q,y,dist=4){Object.assign(p,{x:q.x,y:q.y,z:q.z+dist,stance:'stand',grounded:true,wait:0,reload:0,weapon:1,immune:r.time+2});p.ammo[1]=5;aimAt(p,q,y);move(r,p,{fire:true});tick(r,step);move(r,p,{fire:false});}

test('五关五层次递进、25 个不同精英技能，且每层楼梯上下可通过',()=>{
 assert.equal(STAGES.length,5);assert.equal(new Set(STAGES.flatMap(s=>s.elites.map(e=>e[1]))).size,25);
 for(let i=0;i<5;i++){const w=makeWorld(i);assert.equal(w.patrols.length,5);
  for(const s of w.stairs){const p={x:s.x,y:s.y,z:s.start+.9,yaw:0};for(let j=0;j<180;j++)locomotion(p,{z:1},step,w,{on:false},{});assert.ok(p.y>=s.y+3.95,`${i}/${s.id} 上行 ${JSON.stringify(p)}`);
   Object.assign(p,{x:s.x,y:s.y+4,z:s.end-.78,yaw:0,grounded:true,stance:'stand'});for(let j=0;j<180;j++)locomotion(p,{z:-1},step,w,{on:false},{});assert.ok(Math.abs(p.y-s.y)<.08,`${i}/${s.id} 下行 ${JSON.stringify(p)}`);}
 }
});
test('站、蹲、趴、冲刺滑铲、跳跃、掩体和排水物理',()=>{
 const w=makeWorld(1),m={on:false},dead={};assert.equal(fits(w,m,dead,0,0,-9,1.73),false);assert.equal(fits(w,m,dead,0,0,-9,1.08),false);assert.equal(fits(w,m,dead,0,0,-9,.56),true);
 assert.equal(partActive(w.parts.find(b=>b.id==='watergate'),m),true);m.on=true;assert.equal(partActive(w.parts.find(b=>b.id==='watergate'),m),false);
 const p={x:0,y:0,z:22,yaw:0};locomotion(p,{jump:true},step,w,m,dead);assert.ok(p.y>.03);assert.equal(p.grounded,false);for(let i=0;i<70;i++)locomotion(p,{},step,w,m,dead);assert.equal(p.grounded,true);
 locomotion(p,{crouch:true},step,w,m,dead);assert.equal(p.stance,'crouch');locomotion(p,{prone:true},step,w,m,dead);assert.equal(p.stance,'prone');locomotion(p,{},step,w,m,dead);locomotion(p,{sprint:true,slide:true,z:1},step,w,m,dead);assert.equal(p.stance,'slide');assert.ok(p.energy<80);
 assert.equal(rayWorld(w,m,{}, {x:-8,y:1.37,z:2},{x:0,y:0,z:-1},11).part.kind,'steel');
 const b=w.parts.find(b=>b.kind==='crate'&&b.y<1&&b.x===4);const origin={x:b.x,y:1.1,z:20};assert.equal(rayWorld(w,m,{},origin,{x:0,y:0,z:-1},4).part.id,b.id);assert.notEqual(rayWorld(w,m,{[b.id]:1},origin,{x:0,y:0,z:-1},4).part?.id,b.id);
});
test('红砂货站可用短刀切断缆绳，打开低闸通道',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');const cable=r.world.parts.find(b=>b.cable),door=r.world.parts.find(b=>b.id==='service-shutter');
 Object.assign(p,{x:cable.x,y:0,z:cable.z+2,pitch:-.24,yaw:0,weapon:0});move(r,p,{fire:true});tick(r,step);move(r,p,{fire:false});assert.equal(partActive(door,r.m,r.destroyed),true);
 Object.assign(p,{weapon:2,wait:0});move(r,p,{fire:true});tick(r,step);assert.equal(partActive(door,r.m,r.destroyed),false);assert.equal(r.destroyed[cable.id],1);
});

test('三种初始装备、快速点射、换弹、血包、单人暂停与天赋',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');assert.deepEqual(p.ammo,WEAPONS.map(w=>w.mag));move(r,p,{fire:true});move(r,p,{fire:false});tick(r,step);assert.equal(p.ammo[0],13);
 click(r,p,'reload');run(r,1.2);assert.equal(p.ammo[0],14);assert.equal(p.stock[0],83);click(r,p,'weapon',2);assert.equal(p.weapon,2);
 p.health=40;click(r,p,'heal');assert.equal(p.health,92);assert.equal(p.kit,0);act(r,p,'pause');const t=r.time;run(r,2);assert.equal(r.time,t);act(r,p,'pause');tick(r,step);assert.ok(r.time>t);
 p.points=1;click(r,p,'talent',2);assert.equal(p.defense,37);assert.equal(p.max,103);click(r,p,'respec');assert.equal(p.defense,30);assert.equal(p.points,1);
});
test('闸门工作、五关顺序结算、双生只计一个目标、Boss 三阶段与撤离',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');
 for(let level=0;level<5;level++){
  assert.equal(r.stage,level);const pad=r.world.pads.find(a=>a.type==='main');Object.assign(p,{x:pad.x,y:pad.y,z:pad.z+1.1,interact:0,immune:r.time+10});click(r,p,'use');assert.equal(r.m.on,true);
  const list=Object.values(r.mob).filter(e=>e.elite);for(const e of list){e.x=0;e.z=22;e.y=8;e.hp=1;e.open=r.time+100;if(e.kind==='twin'&&((Math.floor(r.time/3)%2===0)===!!e.shadow))r.time+=3.01;shot(r,p,e,9.52,2.1);}
  assert.equal(r.elites,5,`战区 ${level+1} 精英计数`);if(level===4)break;
  assert.equal(r.ready,true);const exit=r.world.pads.find(a=>a.type==='exit');Object.assign(p,{x:exit.x,y:exit.y,z:exit.z+1.1,interact:0});click(r,p,'use');
 }
 assert.ok(p.level>1);assert.ok(p.mods[1]>=25);const b=r.mob.boss;assert.equal(b.phase,1);Object.assign(b,{x:0,y:4,z:22,attack:r.time+100,hp:b.max*.669});shot(r,p,b,b.y+2.2,2.1);assert.equal(b.phase,2);assert.equal(r.m.on,false);
 const blocked=b.hp;shot(r,p,b,b.y+2.2,2.1);assert.equal(b.hp,blocked);
 const panel=r.world.pads.find(a=>a.type==='main');Object.assign(p,{x:panel.x,y:panel.y,z:panel.z+1.1,interact:0});click(r,p,'use');b.hp=b.max*.329;shot(r,p,b,b.y+2.2,2.1);assert.equal(b.phase,3);
 b.hp=1;shot(r,p,b,b.y+2.2,2.1);assert.equal(b.hp,1);const vent=r.world.pads.find(a=>a.type==='vent');Object.assign(p,{x:vent.x,y:vent.y,z:vent.z+1.1,interact:0});click(r,p,'use');shot(r,p,b,b.y+2.2,2.1);assert.equal(r.mob.boss,undefined);assert.equal(r.ready,true);
 const exit=r.world.pads.find(a=>a.type==='exit');Object.assign(p,{x:exit.x,y:exit.y,z:exit.z+1.1,interact:0});click(r,p,'use');assert.equal(r.won,true);
});
test('首领重试保留进度；联机倒地救援、检查点一致投票',()=>{
 const r=makeRoom('ABC',false),p=addPlayer(r,'one','一'),q=addPlayer(r,'two','二');act(r,p,'pause');assert.equal(r.paused,false);act(r,q,'pause');assert.equal(r.paused,true);act(r,q,'pause');assert.equal(r.paused,false);
 q.down=r.time+10;q.health=0;p.interact=0;click(r,p,'use');assert.equal(q.down,0);assert.ok(q.health>0);
 startStage(r,4);r.elites=5;r.boss=true;r.retry=true;p.level=6;act(r,p,'retry');assert.equal(r.retry,false);assert.equal(r.stage,4);assert.equal(r.elites,5);assert.equal(r.mob.boss.phase,1);assert.equal(p.level,6);
});

function connect(url){const ws=new WebSocket(url),messages=[];ws.on('message',v=>messages.push(JSON.parse(v.toString())));return {ws,messages,async send(m,pred){ws.send(JSON.stringify(m));return await this.wait(pred);},async wait(fn){const end=Date.now()+3500;while(Date.now()<end){const j=messages.findIndex(fn);if(j>=0)return messages.splice(j,1)[0];await new Promise(r=>setTimeout(r,15));}throw new Error('未找到预期的服务器快照');}};}
test('真实 WebSocket：四人房、输入和机关双端同步、错误码与满房处理',async t=>{
 const {server,rooms,wss}=createGameServer();server.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{for(const ws of wss.clients)ws.terminate();await new Promise(done=>server.close(done));});const port=server.address().port;const url=`ws://127.0.0.1:${port}/room`;
 for(const path of ['/','/style.css','/world.mjs','/render.mjs','/client.mjs','/vendor/three.module.js','/vendor/three.core.js']){const res=await fetch(`http://127.0.0.1:${port}${path}`);assert.equal(res.status,200,path);await res.arrayBuffer();}
 assert.equal((await fetch(`http://127.0.0.1:${port}/package.json`)).status,404);
 const a=connect(url);await once(a.ws,'open');const first=await a.send({t:'create',name:'先锋'},x=>x.t==='state');assert.match(first.code,/^[A-Z0-9]{6}$/);
 const bs=[];for(let i=2;i<=4;i++){const b=connect(url);await once(b.ws,'open');bs.push(b);const s=await b.send({t:'join',name:`成员${i}`,code:first.code},x=>x.t==='state');assert.equal(s.players.length,i);}
 const b=bs[0];await a.wait(x=>x.t==='state'&&x.players.length===4);const prev=first.players[0].z;
 const s=await a.send({t:'input',yaw:0,pitch:0,z:1,seq:77},x=>x.t==='state'&&x.players.find(p=>p.id===first.you)?.z<prev-.5);assert.equal(s.players.find(p=>p.id===first.you).seq,77);
 await b.wait(x=>x.t==='state'&&x.players.find(p=>p.id===first.you)?.z<prev-.5);
 const rr=rooms.get(first.code),pp=rr.players[first.you],main=rr.world.pads.find(x=>x.type==='main');Object.assign(pp,{x:main.x,y:main.y,z:main.z+1});
 await a.send({t:'act',a:'use'},x=>x.t==='state'&&x.m.on);await b.wait(x=>x.t==='state'&&x.m.on);
 const c=connect(url);await once(c.ws,'open');assert.match((await c.send({t:'join',code:'INVALID'},x=>x.t==='error')).text,/未找到/);assert.match((await c.send({t:'join',code:first.code},x=>x.t==='error')).text,/已满/);
});
