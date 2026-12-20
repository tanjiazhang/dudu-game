import {createServer} from 'node:http';
import {createReadStream,readFileSync,writeFileSync} from 'node:fs';
import {stat} from 'node:fs/promises';
import {randomInt,randomUUID,randomBytes,createHmac,timingSafeEqual} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import {fileURLToPath} from 'node:url';
import {WebSocketServer,WebSocket} from 'ws';
import {makeRoom,addPlayer,removePlayer,command,tick,snapshot} from './game.mjs';
const files=new Map(Object.entries({'/':['index.html','text/html'],'/index.html':['index.html','text/html'],'/style.css':['style.css','text/css'],'/frontier-hud.css':['frontier-hud.css','text/css'],'/client.mjs':['client.mjs','text/javascript'],'/audio.mjs':['audio.mjs','text/javascript'],'/render.mjs':['render.mjs','text/javascript'],'/world.mjs':['world.mjs','text/javascript'],'/game.mjs':['game.mjs','text/javascript'],'/vendor/three.module.js':['node_modules/three/build/three.module.js','text/javascript'],'/vendor/three.core.js':['node_modules/three/build/three.core.js','text/javascript']}));
for(const name of ['loaders/GLTFLoader.js','utils/BufferGeometryUtils.js','utils/SkeletonUtils.js'])files.set(`/vendor/three-addons/${name}`,[`node_modules/three/examples/jsm/${name}`,'text/javascript']);
for(const name of ['characters.mjs','character-motion.mjs','relay-scene.mjs','frontier-weapons.mjs','frontier-props.mjs','frontier-icons.mjs','frontier-scene.mjs','frontier-fx.mjs','stages.mjs','world-templates.mjs','stage-data-a.mjs','stage-data-b.mjs','stage-data-c.mjs','stage-data-d.mjs','stage-data-e.mjs','maps-sci-fi.mjs','maps-industrial.mjs','maps-varied.mjs','stage-blueprints.mjs','blueprints-a.mjs','blueprints-b.mjs','blueprints-c.mjs','blueprints-d.mjs','blueprints-e.mjs','map-structures.mjs','cover-kit.mjs'])files.set(`/${name}`,[name,'text/javascript']);
for(const name of ['kaykit-operative.glb','kaykit-elite.glb','delta-operator.glb'])files.set(`/${name}`,[name,'model/gltf-binary']);
files.set('/audio/manifest.json',['audio/manifest.json','application/json']);
const sfxFile=path=>{
 if(!path?.startsWith('/audio/sfx/'))return null;
 const name=path.slice('/audio/sfx/'.length);
 return /^[A-Za-z0-9_]+\.wav$/.test(name)?['audio/sfx/'+name,'audio/wav']:null;
};
const symbols='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const size=4;
const ROOM_IDLE_TTL=60_000,ROOM_SWEEP_MS=5_000;
function loadSecret(file){
 try{const saved=readFileSync(file);if(saved.length>=32)return saved;}catch{}
 const fresh=randomBytes(32);
 try{writeFileSync(file,fresh,{mode:0o600});}catch{console.warn('无法持久化登录密钥，服务重启后需重新登录。');}
 return fresh;
}
export function createGameServer({idleTTL=ROOM_IDLE_TTL,sweepInterval=ROOM_SWEEP_MS,secretFile=null}={}){
 const rooms=new Map(), secret=secretFile?loadSecret(secretFile):randomBytes(32);
 const nameOf=value=>typeof value==='string'?Array.from(value.trim().replace(/[\x00-\x1F\x7F]/g,'')).slice(0,24).join(''):'';
 const sign=body=>createHmac('sha256',secret).update(body).digest('base64url');
 function account(req){const t=req.headers.cookie?.match(/(?:^|;\s*)faultline_ticket=([^;]+)/)?.[1];if(!t||t.length>700)return null;const [body,sig,...rest]=t.split('.');if(!body||!sig||rest.length)return null;const a=Buffer.from(sig),b=Buffer.from(sign(body));if(a.length!==b.length||!timingSafeEqual(a,b))return null;try{const data=JSON.parse(Buffer.from(body,'base64url'));return Date.now()<data.expires?data.name:null;}catch{return null;}}
 const json=(res,code,data,extra={})=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...extra});res.end(JSON.stringify(data));};
 const server=createServer(async(req,res)=>{
  const path=req.url?.split('?')[0];
  if(path==='/session'){
   if(req.method==='GET'){json(res,200,{name:account(req)});return;}
   if(req.method!=='POST'){json(res,405,{error:'仅支持登录或退出'});return;}
   let origin;try{origin=req.headers.origin&&new URL(req.headers.origin);}catch{origin=null;}
   if(req.headers.origin&&origin?.host!==req.headers.host){json(res,403,{error:'请求来源无效'});return;}
   if(!req.headers['content-type']?.startsWith('application/json')){json(res,415,{error:'登录请求格式错误'});return;}
   let raw='';try{for await(const chunk of req){raw+=chunk;if(raw.length>1024){json(res,413,{error:'账号太长'});return;}}const m=JSON.parse(raw);const flags='; Path=/; HttpOnly; SameSite=Strict'+(req.socket.encrypted?'; Secure':'');
    if(m?.logout===true){json(res,200,{name:null},{'Set-Cookie':'faultline_ticket=; Max-Age=0'+flags});return;}
    const name=nameOf(m?.name);if(!name){json(res,400,{error:'请输入账号代号'});return;}
    const body=Buffer.from(JSON.stringify({name,expires:Date.now()+43200000})).toString('base64url');json(res,200,{name},{'Set-Cookie':`faultline_ticket=${body}.${sign(body)}${flags}`});
   }catch{if(!res.headersSent)json(res,400,{error:'无法读取登录请求'});}return;
  }
  if(path==='/health'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ok:true,rooms:rooms.size}));return;}
  if(path==='/rooms'){
   if(req.method!=='GET'&&req.method!=='HEAD'){json(res,405,{error:'仅支持查询房间列表'});return;}
   const list=[...rooms.values()].filter(r=>!r.won&&r.sockets?.size).map(r=>{
    const duel=r.mode==='duel',max=duel?2:size,players=r.sockets?.size??Object.keys(r.players).length,members=Object.values(r.players);
    return {code:r.code,mode:r.mode,stage:r.stage,...(duel?{duelMap:r.duelMap}:{}),players,max,blue:members.filter(p=>p.team==='blue').length,red:members.filter(p=>p.team==='red').length,paused:!!r.paused,joinable:players<max};
   }).sort((a,b)=>Number(b.joinable)-Number(a.joinable)||b.players-a.players||a.code.localeCompare(b.code));
   json(res,200,{rooms:list});return;
  }
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return;}
  const f=files.get(path)||sfxFile(path);if(!f){res.writeHead(404);res.end();return;}
  const disk=fileURLToPath(new URL(f[0],import.meta.url));try{const s=await stat(disk);res.writeHead(200,{'Content-Type':f[1].startsWith('text/')?`${f[1]}; charset=utf-8`:f[1],'Content-Length':s.size,'X-Content-Type-Options':'nosniff','Cache-Control':path?.startsWith('/vendor/')?'public, max-age=86400':path?.startsWith('/audio/')?'public, max-age=3600':'no-cache'});if(req.method==='HEAD'){res.end();return;}const stream=createReadStream(disk);stream.on('error',()=>res.destroy());stream.pipe(res);}catch{res.writeHead(404);res.end();}
 });
 const wss=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false});
 server.on('upgrade',(req,socket,head)=>{
  let origin;try{origin=new URL(req.headers.origin);}catch{origin=null;}
  if(req.url!=='/room'||(req.headers.origin&&(!origin||origin.host!==req.headers.host))||wss.clients.size>=180){socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');return;}
  const name=account(req);if(!name){socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');return;}
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,name));
 });
 const send=(ws,p)=>{if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<240000)ws.send(JSON.stringify(p));};
 const err=(ws,text)=>send(ws,{t:'error',text});
 const makeCode=()=>Array.from({length:6},()=>symbols[randomInt(symbols.length)]).join('');
 wss.on('connection',(ws,name)=>{
  let room=null,id=null,n=0,windowAt=Date.now();ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.on('error',()=>{});
  const gate=setTimeout(()=>{if(!room)ws.close(1008,'Join required');},12000);gate.unref();
  ws.on('message',(raw,binary)=>{
   const now=Date.now();if(now-windowAt>=1000){windowAt=now;n=0;}if(++n>120){ws.close(1008,'Too many messages');return;}
   if(binary)return;let m;try{m=JSON.parse(raw.toString());}catch{return;}if(!m||typeof m!=='object')return;
   if(room){command(room,room.players[id],m);return;}
   if(!['create','join'].includes(m.t))return;
   if(m.team!=='blue'&&m.team!=='red'){err(ws,'请选择苍蓝队或赤红队');return;}
   if(m.t==='create'){
    if(rooms.size>=40){err(ws,'当前房间较多，请稍后再试');return;}
    let code;do{code=makeCode();}while(rooms.has(code));room=makeRoom(code,false,m.mode==='duel'?'duel':'coop',m.duelMap);room.sockets=new Map();room.emptySince=0;rooms.set(code,room);
   }else if(m.t==='join'){
    const code=typeof m.code==='string'?m.code.trim().toUpperCase():'';const chosen=rooms.get(code);
    if(!chosen){err(ws,'未找到房间，请核对房间码');return;}
    const duel=chosen.mode==='duel',cap=duel?2:size;
    if(chosen.sockets.size>=cap){err(ws,duel?'单挑房间已满（最多 2 人）':'房间已满（最多 4 人）');return;}
    if(chosen.won){err(ws,'该房间已完成行动，请另开房间');return;}
    if(duel&&Object.values(chosen.players).some(q=>q.team===m.team)){err(ws,'单挑模式双方必须分属苍蓝队与赤红队，请切换队伍后重试');return;}
    room=chosen;
   }else return;
   clearTimeout(gate);id=randomUUID().slice(0,9);addPlayer(room,id,name,m.team);room.sockets.set(id,ws);room.emptySince=0;send(ws,snapshot(room,id));
  });
  ws.on('close',()=>{clearTimeout(gate);if(!room||!id)return;room.sockets.delete(id);removePlayer(room,id);if(!room.sockets.size&&!room.emptySince)room.emptySince=Date.now();});
 });
 let cycle=0;const clock=setInterval(()=>{cycle++;for(const r of rooms.values()){
  tick(r,1/30);if(cycle%2===0)for(const [id,ws] of r.sockets)send(ws,snapshot(r,id));
 }},1000/30);
 const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}},20000);
 const sweeper=setInterval(()=>{const now=Date.now();for(const [code,r] of rooms){if(!r.emptySince||r.sockets.size)continue;if(now-r.emptySince>=idleTTL)rooms.delete(code);}},sweepInterval);
 server.once('close',()=>{clearInterval(clock);clearInterval(heartbeat);clearInterval(sweeper);for(const ws of wss.clients)ws.terminate();wss.close();});
 return {server,rooms,wss};
}
if(process.argv[1]&&fileURLToPath(import.meta.url).toLowerCase()===process.argv[1].replaceAll('/','\\').toLowerCase() || process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const addresses=Object.entries(networkInterfaces()).flatMap(([name,items])=>(items??[]).filter(a=>a.family==='IPv4'&&!a.internal&&!a.address.startsWith('169.254.')).map(a=>({name,ip:a.address})));const available=addresses.filter(a=>!/virtual|vethernet|wsl|docker|vmware|vpn|loopback|虚拟/i.test(a.name));available.sort((a,b)=>Number(/wi-fi|wlan|无线/i.test(b.name))-Number(/wi-fi|wlan|无线/i.test(a.name)));
 const port=Number(process.env.PORT??4173),lan=process.argv.includes('--lan');const host=process.env.HOST||'0.0.0.0';
 const secretFile=process.env.SESSION_SECRET_FILE||fileURLToPath(new URL('./.session-secret',import.meta.url));
 const {server}=createGameServer({secretFile});server.on('error',err=>{console.error(`游戏服务器无法启动：${err.code||err.message}`);process.exitCode=1;server.emit('close');});
 server.listen(port,host,()=>{
  const actual=server.address().port;console.log(`断层前线：http://${host.includes(':')?`[${host}]`:host}:${actual}`);
  if(!lan)return;
  const ips=available.length?available:addresses;
  for(const a of ips)console.log(`局域网地址：http://${a.ip}:${actual}`);
  if(!ips.length)console.log(`没有找到可用的局域网地址，本机可通过 http://127.0.0.1:${actual} 进入。`);
  else console.log(`本机与队友都会连到同一个服务器（本机也可用 http://127.0.0.1:${actual}）；把局域网地址发给队友，再共享房间码。`);
 });
}
