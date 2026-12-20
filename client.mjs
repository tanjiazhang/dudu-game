import {View} from './render.mjs?v=2026.12.20.2450';
import {CHARACTER_STYLE_LABELS,DEFAULT_CHARACTER_STYLE,resolveCharacterStyle} from './characters.mjs?v=2026.12.20.2450';
import {AudioEngine} from './audio.mjs?v=2026.12.20.2450';
import {STAGES,WEAPONS,NADES,STANCES,TEAMS,DUEL_MAPS,DEFAULT_DUEL_MAP,duelMapId,mapKey,aim,rayBox,rayWorld,clamp,locomotion,partActive,partPosition,playerHit,predictThrow,support} from './world.mjs?v=2026.12.20.2450';
import {addPlayer,makeRoom,command,tick,snapshot,TALENTS,DUEL} from './game.mjs?v=2026.12.20.2450';
import {installFrontierIcons,frontierIcon,FRONTIER_ICONS} from './frontier-icons.mjs?v=2026.12.20.2450';
import {blueprintOf} from './stage-blueprints.mjs?v=2026.12.20.2450';
const $=id=>document.getElementById(id),set=(id,v)=>{const o=$(id);if(o.textContent!==String(v))o.textContent=v;},hide=(id,v)=>$(id).hidden=v;
installFrontierIcons();
const fiIcon=(id,cls='fi-sm')=>frontierIcon(FRONTIER_ICONS[id]?id:'diamond',cls);
// 幂等图标切换：只改既有 <svg data-icon> 的 symbol 引用，绝不新增节点（hud() 每帧调用）
const fiRoleCache=new Map(),fiRole=r=>{if(!fiRoleCache.has(r))fiRoleCache.set(r,document.querySelector(`svg[data-fi-role="${r}"]`));return fiRoleCache.get(r);};
function fiSet(svg,key){if(!svg)return;const k=FRONTIER_ICONS[key]?key:'diamond';if(svg.dataset.icon===k)return;svg.dataset.icon=k;const u=svg.querySelector('use');if(u)u.setAttribute('href',`#fi-${k}`);}
const defs={forward:['前进','KeyW'],back:['后退','KeyS'],left:['左移','KeyA'],right:['右移','KeyD'],jump:['跳跃','Space'],sprint:['冲刺','ShiftLeft'],crouch:['蹲伏','KeyC'],slide:['滑铲','KeyX'],prone:['趴下','KeyZ'],unstuck:['脱困','KeyK'],use:['交互／救援','KeyF'],heal:['使用医疗包','KeyH'],reload:['换弹','KeyR'],view:['切换视角','KeyV'],shoulder:['切换肩位','KeyQ'],pause:['暂停菜单','Escape'],talent:['升级面板','Tab'],intel:['地图','KeyM'],w0:['手枪','Digit1'],w1:['狙击枪','Digit2'],w2:['刀','Digit3'],cycle:['切换下一把武器','KeyG'],fire:['射击／挥刀','Mouse0'],ads:['瞄准','Mouse2'],nade:['手雷（拉线／投掷）','Digit4'],molotov:['燃烧弹（拉线／投掷）','Digit5'],flash:['闪光弹（拉线／投掷）','Digit6']};
const initial=()=>Object.fromEntries(Object.entries(defs).map(([k,v])=>[k,v[1]]));
const defaults={keys:initial(),touchLayout:{},touchScale:1,sensitivity:.45,quality:'low',characterStyle:DEFAULT_CHARACTER_STYLE,sprintMode:'hold',crouchMode:'hold',adsMode:'hold',volume:.45,sfxVolume:1,uiVolume:.8,ambientVolume:.65,musicVolume:.6,audioSpatial:'hrtf',audioRange:'full',showFps:true};
const store={get(k){try{return localStorage.getItem(k);}catch{return null;}},put(k,v){try{localStorage.setItem(k,v);}catch{}}};
let settings;try{const v2=store.get('faultline-settings-v2'),s=JSON.parse(v2||store.get('faultline-settings')||'{}');if(!v2){delete s.quality;delete s.sensitivity;}settings={...defaults,...s,keys:{...initial(),...s.keys},touchLayout:{...(s.touchLayout||{})}};if(!v2){for(const k of Object.keys(defs))if(k!=='slide'&&settings.keys[k]==='KeyX')settings.keys[k]=['AltLeft','KeyB','KeyN','KeyJ'].find(v=>!Object.values(settings.keys).includes(v))??settings.keys[k];settings.keys.slide='KeyX';}}catch{settings={...defaults,keys:initial(),touchLayout:{}};}
function save(){store.put('faultline-settings-v2',JSON.stringify(settings));}
const BUILD='2026.12.20.2450';{const b=$('build');if(b)b.textContent=`版本 v${BUILD}`;}
function keyName(k){if(!k)return '—';return ({Space:'空格',ShiftLeft:'左 Shift',ShiftRight:'右 Shift',ControlLeft:'左 Ctrl',ControlRight:'右 Ctrl',Escape:'Esc',Mouse0:'鼠标左键',Mouse1:'鼠标中键',Mouse2:'鼠标右键',Mouse3:'鼠标侧键 1',Mouse4:'鼠标侧键 2'}[k]??k.replace(/^Key|^Digit/,''));}
let view=null;try{view=new View($('world'));view.quality(settings.quality);}catch(e){console.error(e);status('此浏览器无法创建 WebGL 2 场景，请启用硬件加速或使用支持 WebGL 2 的桌面浏览器。',true);for(const b of ['solo','create'])$(b).disabled=true;$('joinForm').querySelector('button').disabled=true;}
function status(s,error=false){set('lobbyStatus',s);$('lobbyStatus').classList.toggle('error',error);}
const Chapter=$('chapters');for(const [i,c] of STAGES.entries()){const e=document.createElement('div');e.className='chapter';for(const [tag,v] of [['b',String(i+1).padStart(2,'0')],['span',c.name],['small',c.sub]]){const x=document.createElement(tag);x.textContent=v;e.append(x);}Chapter.append(e);}
let accountName=null;
$('account').value=store.get('faultline-nick')||'';
function applyAccount(name){accountName=name||null;hide('loginForm',!!accountName);hide('roomActions',!accountName);set('accountLabel',accountName?`已登录 · ${accountName}`:'');status(accountName?'选择玩法，然后开始行动。':'先登录账号，再开始游戏。');if(accountName){refreshRooms();if(invited)alignInvite(invited);}}
async function login(payload){const res=await fetch('./session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),data=await res.json();if(!res.ok)throw Error(data.error);return data.name;}
fetch('./session').then(r=>r.json()).then(x=>{if(!accountName)applyAccount(x.name);}).catch(()=>status('登录服务未连接，请确认游戏服务器已启动。',true));
$('loginForm').onsubmit=async e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button');btn.disabled=true;try{const name=await login({name:$('account').value});store.put('faultline-nick',name);applyAccount(name);}catch(e){status(e.message||'登录失败，请重试',true);}finally{btn.disabled=false;}};
$('logout').onclick=async()=>{stopReconnect();try{await login({logout:true});applyAccount(null);$('account').focus();}catch{status('退出失败，请重试。',true);}};
const invited=new URLSearchParams(location.search).get('room');if(invited)$('code').value=invited.slice(0,6).toUpperCase();
let local=null,socket=null,state=null,me=null,online=false,connecting=false,lastEvent=0,lastStage=null,lastFrame=performance.now(),timeAcc=0,sendAt=0,hudAt=0,seq=0,menuTab='',listening='',third=false,shoulder=1,look={yaw:0,pitch:0},lookInitialized=false,pred=null,lastAuthor=null,lastRecon=0,freeLook=false,lockWanted=false,lockPending=false,lockFails=0,lockRetry=0,lockWatch=0,lockReq=0,toastUntil=0,hitUntil=0,flashUntil=0,finishMode='',aimHold=false,altHeld=false,lastArc=null,fuseArmedKey='',fuseNextAt=0;
const audio=new AudioEngine();
const pressed=new Set(),toggled={sprint:false,crouch:false,prone:false,ads:false},pending={};
const canvas=$('world');
const coarse=typeof matchMedia==='function'&&(matchMedia('(pointer:coarse)').matches||(navigator.maxTouchPoints>0&&!matchMedia('(any-pointer:fine)').matches));
let touchMode=!!coarse,lastTouchAt=-1e9,editing=false,dragBtn=null,dragPtr=null,dragOX=0,dragOY=0;
const touchInput={fire:false,ads:false,crouch:false,prone:false},joy={x:0,z:0,mag:0,sprint:false,id:null,cx:0,cy:0,r:52},heldTouch=new Map(),lookPtrs=new Map();
function canPlay(){return !!state&&!editing&&$('menu').hidden&&$('capture').hidden&&$('finish').hidden&&$('gm').hidden&&!me?.down&&!me?.dead&&(touchMode||document.pointerLockElement===canvas||freeLook);}
function held(k){return pressed.has(settings.keys[k]);}
function input(){
 if(!canPlay())return {x:0,z:0,sprint:false,crouch:false,prone:false,fire:false,ads:false};
 const kx=Number(held('right'))-Number(held('left')),kz=Number(held('forward'))-Number(held('back'));
 return {x:clamp(kx+joy.x,-1,1),z:clamp(kz+joy.z,-1,1),
  sprint:(settings.sprintMode==='toggle'?toggled.sprint:held('sprint'))||joy.sprint,
  crouch:touchInput.crouch||(settings.crouchMode==='toggle'?toggled.crouch:held('crouch')),
  prone:touchInput.prone||toggled.prone,
  fire:held('fire')||touchInput.fire,
  ads:touchInput.ads||((touchMode||settings.adsMode==='toggle')?toggled.ads:held('ads'))};
}
function clearInput(){pressed.clear();for(const k of Object.keys(toggled))toggled[k]=false;for(const k of Object.keys(pending))delete pending[k];aimHold=false;touchInput.fire=false;touchInput.ads=false;touchInput.crouch=false;touchInput.prone=false;heldTouch.clear();for(const id of lookPtrs.keys()){try{$('touchLook').releasePointerCapture(id);}catch{}}lookPtrs.clear();joyReset();syncTouchBtns();}
function transmit(m){if(local){command(local,local.players.solo,m);}else if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(m));}
function act(a,v){if(online&&['jump','slide'].includes(a))pending[a]=true;transmit({t:'act',a,v});}
function teamChoice(){return $('teamChoice').value==='red'?'red':'blue';}
function captureCopy(){return touchMode?(online?'将房间码发给队友。点击进入后使用触屏操作；中途加入的队友会从检查点进场。':'点击进入后使用触屏操作：左摇杆移动，右侧滑动转向；点瞄准键开镜，再点一次关闭；横屏游玩，全部键位可在设置中自定义。'):(online?'将房间码发给队友。点击后使用鼠标瞄准；中途加入的队友会从检查点进场。':'点击进入后使用鼠标瞄准，按 Esc 或自定义暂停键打开菜单。');}
function enter(){hide('lobby',true);hide('hud',false);if($('menu').hidden&&$('finish').hidden&&$('gm').hidden)hide('capture',false);set('captureTitle',online?`行动房间 ${state.code}`:'进入战斗');set('captureText',captureCopy());syncTouch();}
$('solo').onclick=()=>{if(!view||!accountName)return;enterLandscape();stopReconnect();cancelConnection();online=false;local=makeRoom('单人训练',true);addPlayer(local,'solo',accountName);receive(snapshot(local,'solo'));audioBoot();lock();};
const duelPick=$('duelMapChoice'),playTabs=[...$('playPick').querySelectorAll('button[data-play]')];
const roomListEl=$('roomList');let roomSig='',roomsBusy=false,roomsCache=[];
const playMode=()=>playTabs.find(b=>b.classList.contains('sel'))?.dataset.play||'solo';
for(const [id,cfg] of Object.entries(DUEL_MAPS))duelPick.add(new Option(cfg.name,id,id===DEFAULT_DUEL_MAP,id===DEFAULT_DUEL_MAP));
function syncPlay(announce=false){
 const p=playMode(),duel=p==='duel',online=p!=='solo';
 for(const b of playTabs)b.setAttribute('aria-pressed',String(b.dataset.play===p));
 hide('soloPane',online);hide('onlinePane',!online);hide('joinForm',!online);hide('roomPanel',!online);
 hide('duelMapRow',!duel);
 set('playHint',p==='solo'?`单人战役：离线游玩 ${STAGES.length} 座战区，不需要房间码，也不分队伍。`:duel?'单挑 1V1：创建者选地图，双方必须分属苍蓝队与赤红队，先阵亡 10 次者负。':'合作房间：1–4 人联机闯关，可选队伍；同队可救援，不同队可互相伤害。');
 if(online){
  const cfg=DUEL_MAPS[duelMapId(duelPick.value)],span=$('create').querySelector('span'),small=$('create').querySelector('small');
  span.textContent=duel?'创建单挑房间':'创建合作房间';
  small.textContent=duel?`1 对 1 · ${cfg.name}`:'1–4 人 · 合作闯关（可双队）';
  if(duel)set('duelMapHint',cfg.sub);
  set('teamHint',duel?'单挑房间自动为你分配空位队伍；创建时使用上面选择的队伍。':'创建房间与手动输入房间码加入时都按此队伍；房间列表会显示队伍占用。');
  set('roomHeadLabel',duel?'可加入的单挑房间':'可加入的合作房间');
 }
 if(announce)status(p==='solo'?'单人战役：点击「开始单人行动」即可进入。':duel?'单挑 1V1：创建房间、输入房间码或从列表加入空位。':'合作房间：创建房间、输入房间码或从列表加入。');
 roomSig='';if(online&&accountName)refreshRooms();
}
function setPlay(p){for(const b of playTabs)b.classList.toggle('sel',b.dataset.play===p);syncPlay(true);}
$('playPick').onclick=e=>{const b=e.target.closest('button[data-play]');if(b&&b.dataset.play!==playMode())setPlay(b.dataset.play);};
duelPick.onchange=()=>{const cfg=DUEL_MAPS[duelMapId(duelPick.value)];set('duelMapHint',cfg.sub);$('create').querySelector('small').textContent=`1 对 1 · ${cfg.name}`;};
syncPlay();
$('create').onclick=()=>{enterLandscape();connect('create');};
$('joinForm').onsubmit=e=>{e.preventDefault();joinRoom($('code').value);};
let reconnectTimer=0,reconnectTries=0,reconnectCode='',reconnectTeam=null;
const RECONNECT_LIMIT=10;
function stopReconnect(){clearTimeout(reconnectTimer);reconnectTimer=0;reconnectTries=0;reconnectCode='';reconnectTeam=null;}
function scheduleReconnect(){
 if(reconnectTimer||!reconnectCode||!accountName||state)return;
 if(reconnectTries>=RECONNECT_LIMIT){status('自动重连已停止，请重新创建或加入房间。',true);stopReconnect();return;}
 const wait=Math.min(12000,800*2**reconnectTries++);
 status(`连接已断开，${Math.round(wait/1000)} 秒后自动重连房间 ${reconnectCode}…`,true);
 reconnectTimer=setTimeout(()=>{reconnectTimer=0;if(!reconnectCode||!accountName||state)return;connect('join',reconnectCode,true);},wait);
}
function cancelConnection(){const old=socket;socket=null;connecting=false;old?.close();}
let reloginAt=0;
async function reloginAndRetry(){
 const now=Date.now();if(now-reloginAt<1500)return false;reloginAt=now;
 try{
  const sess=await fetch('./session').then(r=>r.json());
  if(sess.name)return false;
  const nick=store.get('faultline-nick');
  if(!nick){applyAccount(null);status('登录已失效，请重新登录。',true);return false;}
  const name=await login({name:nick});applyAccount(name);
  status('登录已更新，正在重试连接…');return true;
 }catch{return false;}
}
function connect(t,code,reconnecting=false){
 if(!view||!accountName)return;
 cancelConnection();clearTimeout(reconnectTimer);reconnectTimer=0;
 if(!reconnecting){reconnectTries=0;reconnectCode=t==='join'?code:'';reconnectTeam=t==='join'?teamChoice():null;}
 online=true;connecting=true;status(reconnecting?'正在重连房间…':'正在连接行动服务器…');let ws;
 try{ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/room`);}catch{connecting=false;status('无法连接房间服务器；请从游戏服务器入口访问。',true);scheduleReconnect();return;}
 socket=ws;
 const timeout=setTimeout(()=>{if(ws===socket&&connecting){status('连接超时，正在重试…',true);cancelConnection();scheduleReconnect();}},9000);
 ws.onopen=()=>{const m=reconnecting?{t:'join',code:reconnectCode,team:reconnectTeam||teamChoice()}:{t,code,team:teamChoice()};if(!reconnecting&&t==='create'){m.mode=playMode()==='duel'?'duel':'coop';if(m.mode==='duel')m.duelMap=duelMapId(duelPick.value);}ws.send(JSON.stringify(m));};
 ws.onmessage=e=>{
  if(socket!==ws)return;let m;try{m=JSON.parse(e.data);}catch{return;}
  if(m.t==='error'){
   clearTimeout(timeout);cancelConnection();
   const fatal=/未找到房间|房间已满|已完成|单挑模式|请选择|请输入/.test(m.text);
   if(reconnecting&&!fatal){status(`${m.text}，稍后重试…`,true);scheduleReconnect();}
   else{stopReconnect();status(m.text+(reconnecting?'；原房间已失效，请重新创建或加入。':''),true);}
  }else if(m.t==='state'){
   connecting=false;clearTimeout(timeout);reconnectTries=0;reconnectCode=m.code;
   reconnectTeam=m.players?.find(p=>p.id===m.you)?.team||teamChoice();
   receive(m);if(reconnecting)toast('已重新连接房间');
  }
 };
 ws.onclose=()=>{
  clearTimeout(timeout);if(socket!==ws)return;
  socket=null;connecting=false;
  const wasInRoom=!!(state&&online);
  if(wasInRoom){leave(false);status('连接已断开，正在自动重连…',true);}
  else status(reconnecting?'重连失败，稍后重试…':'无法连接房间服务器，请确认服务已启动。',true);
  if(!wasInRoom&&!reconnecting&&accountName){
   reloginAndRetry().then(ok=>{if(ok&&!socket&&!state&&accountName)connect(t,code);});
   return;
  }
  scheduleReconnect();
 };
 ws.onerror=()=>{if(socket===ws&&!state)status(reconnecting?'未能重连，稍后重试…':'未能连接行动服务器。',true);};
}
function roomTip(text){const p=document.createElement('p');p.className='muted roomEmpty';p.textContent=text;roomListEl.replaceChildren(p);}
function renderRooms(data){
 const all=Array.isArray(data?.rooms)?data.rooms:[];roomsCache=all;
 const p=playMode(),duelTab=p==='duel',rooms=all.filter(r=>duelTab?r.mode==='duel':r.mode!=='duel'),sig=`${p}:${JSON.stringify(rooms)}`;
 if(sig===roomSig)return;roomSig=sig;
 if(!rooms.length){roomTip(duelTab?'暂无单挑房间，可创建一个或切换玩法。':'暂无合作房间，可创建一个或切换玩法。');return;}
 roomListEl.replaceChildren();
 for(const r of rooms){
  const b=document.createElement('button');b.type='button';b.className='roomItem';b.setAttribute('role','listitem');
  const duel=r.mode==='duel',stage=duel?DUEL_MAPS[duelMapId(r.duelMap)].name:(STAGES[r.stage]?.name??`战区 ${(r.stage??0)+1}`);
  const open=duel?(r.blue??0)>=1&&(r.red??0)<1?'赤红':(r.red??0)>=1&&(r.blue??0)<1?'苍蓝':'':'';
  const code=document.createElement('strong'),info=document.createElement('span'),act=document.createElement('em');
  code.textContent=r.code;
  info.textContent=duel?`${stage} · 苍蓝 ${r.blue??0} / 赤红 ${r.red??0}${r.paused?' · 已暂停':''}`:`${stage} · ${r.players}/${r.max} 人${r.paused?' · 已暂停':''}`;
  act.textContent=r.joinable?`加入${open?' '+open+'队':''}`:'已满';
  b.append(code,info,act);b.disabled=!r.joinable||!view;b.title=r.joinable?'点击直接加入房间':'房间已满';b.onclick=()=>joinRoom(r.code,r);roomListEl.append(b);
 }
}
async function refreshRooms(){
 if(roomsBusy||!accountName||state||document.hidden)return;roomsBusy=true;
 try{const res=await fetch('./rooms',{cache:'no-store'});if(!res.ok)throw Error();renderRooms(await res.json());}
 catch{roomSig='';if(!state&&accountName)roomTip('房间列表暂不可用，可直接输入房间码加入。');}
 finally{roomsBusy=false;}
}
async function lookupRoom(code){
 try{const res=await fetch('./rooms',{cache:'no-store'});if(!res.ok)return null;const data=await res.json();roomsCache=Array.isArray(data.rooms)?data.rooms:[];return roomsCache.find(r=>r.code===code)||null;}
 catch{return null;}
}
async function alignInvite(raw){
 const code=String(raw||'').slice(0,6).toUpperCase();if(!code)return;
 const r=await lookupRoom(code),want=r?.mode==='duel'?'duel':'coop';
 if(playMode()!==want)setPlay(want);
}
async function joinRoom(raw,info){
 if(!view||!accountName||state||connecting)return;
 const code=String(raw||'').trim().toUpperCase();
 if(!/^[A-Z0-9]{6}$/.test(code)){status('请输入 6 位房间码。',true);return;}
 const r=info||roomsCache.find(q=>q.code===code)||await lookupRoom(code),want=r?.mode==='duel'?'duel':'coop';
 if(playMode()!==want)setPlay(want);
 if(r?.mode==='duel'){
  const team=(r.blue??0)>=1&&(r.red??0)<1?'red':(r.red??0)>=1&&(r.blue??0)<1?'blue':teamChoice();
  $('teamChoice').value=team;
  set('teamHint',`单挑房间 ${code}：你以${team==='red'?'赤红':'苍蓝'}队加入（双方必须分属两队）。`);
 }
 $('code').value=code;enterLandscape();connect('join',code);
}
$('refreshRooms').onclick=()=>{roomSig='';refreshRooms();};
setInterval(()=>{if(accountName&&!state&&!connecting&&!document.hidden&&$('lobby').hidden===false&&$('menu').hidden)refreshRooms();},3000);
function leave(close=true){if(close){stopReconnect();cancelConnection();}releaseLock();local=null;state=null;me=null;online=false;lookInitialized=false;lastStage=null;lastEvent=0;lastAuthor=null;pred=null;freeLook=false;finishMode='';clearInput();for(const id of ['capture','menu','finish','gm','hud'])hide(id,true);hide('lobby',false);hide('vignette',false);$('flash').classList.remove('on');status('支持键位自定义 · 第一 / 第三人称');if(view){view.setWorld(0);}syncTouch();roomSig='';refreshRooms();}
function shouldLock(){return !!state&&!touchMode&&lockWanted&&!freeLook&&!altHeld&&$('menu').hidden&&$('finish').hidden&&$('gm').hidden&&document.pointerLockElement!==canvas;}
function lock(){audioBoot();if(!state)return;if(touchMode){lockWanted=false;hide('capture',true);enterLandscape();syncTouch();return;}if(!canvas.requestPointerLock){freeLook=true;lockWanted=false;toast('当前环境使用按住鼠标右键拖动瞄准');return;}lockWanted=true;hide('capture',true);lockFails=0;clearTimeout(lockRetry);lockRetry=0;if(document.pointerLockElement===canvas){lockPending=false;return;}requestLock();}
function requestLock(){
 if(!shouldLock()||lockPending)return;
 if(!canvas.requestPointerLock){freeLook=true;lockWanted=false;toast('当前环境使用按住鼠标右键拖动瞄准');return;}
 const id=++lockReq;lockPending=true;lockFails++;
 let done=false;
 const ok=()=>{if(done||id!==lockReq)return;done=true;lockPending=false;lockFails=0;clearTimeout(lockRetry);lockRetry=0;clearTimeout(lockWatch);lockWatch=0;};
 const fail=()=>{if(done||id!==lockReq)return;done=true;lockPending=false;clearTimeout(lockWatch);lockWatch=0;lockLost();};
 // 优先申请原始鼠标输入：Chrome 不再移动/拉回光标，从源头消除拉回动作被当成位移的问题；不支持时立即退回普通锁定
 const attempt=opts=>{const p=opts?canvas.requestPointerLock(opts):canvas.requestPointerLock();if(p&&typeof p.then==='function')p.then(ok,()=>{if(opts){lockRaw=false;try{attempt(null);}catch{fail();}return;}document.pointerLockElement===canvas?ok():fail();});};
 try{lockRaw=true;attempt({unadjustedMovement:true});}catch{lockRaw=false;try{attempt(null);}catch{fail();return;}}
 clearTimeout(lockWatch);lockWatch=setTimeout(()=>{document.pointerLockElement===canvas?ok():fail();},420);
}
function lockLost(){
 if(document.pointerLockElement===canvas||!shouldLock())return;
 if(lockFails>=7){showCapturePrompt();return;}
 const delay=[0,80,140,220,300,360,420][Math.min(lockFails,6)];
 clearTimeout(lockRetry);lockRetry=setTimeout(()=>{lockRetry=0;if(shouldLock())requestLock();},delay);
}
function showCapturePrompt(){
 if(!state||!$('menu').hidden||!$('finish').hidden||!$('gm').hidden)return;
 hide('capture',false);set('captureTitle','重新捕获鼠标');set('captureText','鼠标尚未锁定。点击“进入战斗”，或按任意移动键 / 点击画面重新捕获鼠标。');syncTouch();
}
function releaseLock(){lockWanted=false;lockPending=false;lockFails=0;lockReq++;clearTimeout(lockRetry);lockRetry=0;clearTimeout(lockWatch);lockWatch=0;if(document.pointerLockElement)document.exitPointerLock?.();}
$('freePlayer').onclick=()=>{clearInput();act('unstuck');};$('captureBtn').onclick=lock;$('captureMenu').onclick=()=>openMenu('pause');$('openMenu').onclick=()=>openMenu('pause');
$('capture').addEventListener('pointerdown',e=>{if(e.target.closest('button:not(#captureBtn)'))return;if(shouldLock())requestLock();});
window.addEventListener('pointerdown',e=>{if(e.target?.closest?.('button:not(#captureBtn)'))return;if(shouldLock())requestLock();},true);
window.addEventListener('keydown',e=>{if(e.repeat||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;if(e.code==='AltLeft'||e.code==='AltRight'){if(!state||touchMode||listening||editing)return;e.preventDefault();if(!altHeld){altHeld=true;lockPending=false;lockReq++;clearTimeout(lockRetry);lockRetry=0;clearTimeout(lockWatch);lockWatch=0;if(document.pointerLockElement===canvas)document.exitPointerLock();}return;}if(e.code==='Escape'||keyAction(e.code)==='pause')return;if(shouldLock())requestLock();},true);
window.addEventListener('focus',()=>{if(altHeld)altHeld=false;if(shouldLock())requestLock();});
document.addEventListener('pointerlockchange',()=>{
 if(document.pointerLockElement===canvas){freeLook=false;lockPending=false;lockFails=0;clearTimeout(lockRetry);lockRetry=0;clearTimeout(lockWatch);lockWatch=0;hide('capture',true);lookSkip=1;if(state)lockWanted=true;return;}
 clearInput();
 if(!state)return;
 if(altHeld){lockPending=false;return;}
 if(!$('menu').hidden||!$('finish').hidden||!$('gm').hidden){lockPending=false;return;}
 if(lockPending)return;
 openMenu('pause');
});
document.addEventListener('pointerlockerror',()=>{if(document.pointerLockElement===canvas)return;lockReq++;lockPending=false;clearTimeout(lockWatch);lockWatch=0;lockLost();});
function openMenu(tab){if(menuTab===tab&&!$('menu').hidden&&state){closeMenu();return;}const initial=$('menu').hidden;menuTab=tab;hide('capture',true);hide('menu',false);hide('tabPause',!state);hide('tabTalent',!state);hide('tabIntel',!state);hide('vote',!online);hide('copy',!online);set('panelKicker',state?`行动控制 / ${state.code}`:'战术终端');set('panelTitle',state?'行动菜单':'操作与画质');set('panelHint',state?(online?'联机菜单不暂停战斗；在检查点可以投票。':'单人：暂停菜单开启时冻结战斗。'):'设置保存在当前浏览器。');switchTab(tab);clearInput();syncTouch();if(initial&&state&&!online&&!state.paused)act('pause');if(document.pointerLockElement)document.exitPointerLock();}
function closeMenu(){listening='';hide('menu',true);menuTab='';clearInput();if(state){if(!online&&(local?.paused||state.paused))act('pause');if(document.pointerLockElement!==canvas)lock();}syncTouch();}
function switchTab(n){menuTab=n;listening='';for(const id of ['Pause','Settings','Talent','Intel'])hide(`body${id}`,id.toLowerCase()!==n);$('tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('sel',b.dataset.tab===n));if(n==='settings')keyUI();if(n==='talent')talentUI();if(n==='intel')intelUI();if(n==='pause')menuUI();}
$('tabs').onclick=e=>{if(e.target.dataset.tab)switchTab(e.target.dataset.tab);};$('resume').onclick=closeMenu;$('closePanel').onclick=closeMenu;$('leave').onclick=()=>leave();$('finishLeave').onclick=()=>leave();$('lobbySettings').onclick=()=>openMenu('settings');$('vote').onclick=()=>act('pause');$('respec').onclick=()=>act('respec');
$('copy').onclick=async()=>{if(!state)return;const url=new URL(location.href);url.searchParams.set('room',state.code);try{await navigator.clipboard.writeText(url.href);set('menuInfo','已复制邀请链接；对方也可手动输入房间码。');}catch{set('menuInfo',`复制不可用。分享本机服务地址和房间码：${state.code}`);}};
$('finishAction').onclick=()=>{if(finishMode){act(finishMode==='won'?'new':'retry');clearInput();hide('finish',true);hide('capture',false);set('captureTitle','准备继续行动');lock();}};
function menuUI(){if(!me||menuTab!=='pause')return;const duel=isDuel(),opp=duel?state.players.find(p=>p.id!==me.id&&p.team!==me.team):null;set('vote',me.vote?'取消暂停投票':'检查点暂停投票');set('menuInfo',online?`房间 ${state.code} · ${state.players.length}/${duel?2:4} 人 · ${duel?`单挑 · 对手阵亡 ${opp?.deaths??0}/${DUEL.deaths}`:state.paused?'已暂停':'运行中'}`:`${duel?DUEL_MAPS[duelMapId(state.duelMap)].name:STAGES[state.stage].name} · ${duel?`阵亡 ${me.deaths??0}/${DUEL.deaths}`:`${state.elites}/${STAGES[state.stage].elites.length} 精英已击破`}`);}
function keyUI(){const g=$('keybinds');g.replaceChildren();for(const [k,s] of Object.entries(defs)){const p=document.createElement('div'),l=document.createElement('span'),b=document.createElement('button');l.textContent=s[0];b.textContent=listening===k?'按键…':keyName(settings.keys[k]);b.classList.toggle('listening',listening===k);b.onclick=()=>{listening=k;set('keyFeedback','按任意键或一枚鼠标按键；若与其他操作冲突，将互换键位。');keyUI();};p.append(l,b);g.append(p);}controls();}
function bind(code){const a=listening;if(!a)return;if(code==='Escape'&&a!=='pause'){listening='';set('keyFeedback','已取消；Esc 始终保留为退出与暂停。');keyUI();return;}
 const b=Object.keys(defs).find(k=>k!==a&&settings.keys[k]===code);if(b)settings.keys[b]=settings.keys[a];settings.keys[a]=code;listening='';save();set('keyFeedback',b?`与「${defs[b][0]}」互换了键位。`:`「${defs[a][0]}」已绑定至 ${keyName(code)}。`);keyUI();}
const audioIds=['volume','sfxVolume','uiVolume','ambientVolume','musicVolume','audioSpatial','audioRange'];
function applyAudio(){audio.setMix({master:settings.volume,sfx:settings.sfxVolume,ui:settings.uiVolume,ambient:settings.ambientVolume,music:settings.musicVolume});audio.setSpatial(settings.audioSpatial);audio.setRange(settings.audioRange);}
for(const id of ['quality','sprintMode','crouchMode','adsMode','sensitivity',...audioIds]){const el=$(id);if(!el)continue;el.value=settings[id];el.oninput=()=>{settings[id]=el.type==='range'?Number(el.value):el.value;if(id==='quality')view?.quality(settings.quality);if(audioIds.includes(id))applyAudio();save();};}
const fpsPick=$('showFps');
function applyFps(){settings.showFps=settings.showFps!==false;if(fpsPick)fpsPick.value=settings.showFps?'on':'off';const el=$('fps');if(el)el.hidden=!settings.showFps;}
if(fpsPick)fpsPick.onchange=()=>{settings.showFps=fpsPick.value==='on';save();applyFps();};applyFps();
const fpsEl=$('fps'),gmStage=$('gmStage');let gmTapAt=0;
for(const [i,c] of STAGES.entries())gmStage.add(new Option(`${String(i+1).padStart(2,'0')} · ${c.name}`,String(i)));
function gmUI(){
 if(!state)return;const duel=isDuel();
 set('gmHint',duel?'单挑模式不支持切换关卡。':`战役模式 · ${online?'联机房间':'单人'} · 当前第 ${state.stage+1} / ${STAGES.length} 战区。切换后本房间所有玩家一起进入该战区。`);
 gmStage.value=String(state.stage);gmStage.disabled=duel;$('gmApply').disabled=duel||!view;set('gmInfo','');
}
function openGM(){
 if(!state||!$('gm').hidden||!$('menu').hidden||!$('finish').hidden||!$('capture').hidden)return;
 gmUI();hide('gm',false);clearInput();syncTouch();if(document.pointerLockElement)document.exitPointerLock();
}
function closeGM(){
 if($('gm').hidden)return;hide('gm',true);clearInput();if(state&&document.pointerLockElement!==canvas)lock();syncTouch();
}
fpsEl.addEventListener('pointerup',e=>{e.stopPropagation();const now=performance.now();if(now-gmTapAt<420){gmTapAt=0;openGM();}else gmTapAt=now;});
$('gmApply').onclick=()=>{const n=Number(gmStage.value);if(!state||isDuel()||!Number.isInteger(n)||n<0||n>=STAGES.length)return;act('gmStage',n);closeGM();};
$('gmClose').onclick=closeGM;
const stylePick=$('characterStyle');
function applyCharacterStyle(){
 const style=resolveCharacterStyle(settings.characterStyle,settings.characterStyleExplicit===true);
 settings.characterStyle=style;stylePick.value=style;
 const hint=$('characterStyleHint');
 if(!view){set('characterStyleHint','当前设备未启动 3D 渲染，风格将在可以进入游戏时生效。');return;}
 view.characterStyle(style,(progress,active)=>{if(settings.characterStyle!==style)return;hint.dataset.activeStyle=active;set('characterStyleHint',progress||`当前外观：${CHARACTER_STYLE_LABELS[active]}。人物、关卡怪物与全部武器同步切换。`);});
}
stylePick.onchange=()=>{settings.characterStyleExplicit=true;settings.characterStyle=stylePick.value;applyCharacterStyle();save();};applyCharacterStyle();
$('resetKeys').onclick=()=>{settings.keys=initial();listening='';save();keyUI();set('keyFeedback','已恢复默认键位。');};
function talentUI(){if(!me||menuTab!=='talent')return;const sig=[me.points,me.level,...me.build,state.paused].join();if($('talents').dataset.sig===sig)return;$('talents').dataset.sig=sig;set('talentInfo',`等级 ${me.level} · 可分配天赋点 ${me.points} · 击败怪物获得经验。`);const g=$('talents');g.replaceChildren();const text=['滑铲拔枪恢复更快；滑铲挥刀增伤。','命中头部或核心时，弱点伤害更高。','生命上限 +3、护甲上限 +7，并提升血包回复。'];for(let i=0;i<3;i++){const b=document.createElement('button'),s=document.createElement('strong'),p=document.createElement('small');s.textContent=`${TALENTS[i]} · ${me.build[i]}`;p.textContent=text[i];b.append(s,p);const ti=fiIcon(['assault','precision','guard'][i],'fi-md fi-cyan');if(ti)b.prepend(ti);b.disabled=!me.points;b.onclick=()=>{if(local?.paused){act('pause');act('talent',i);act('pause');receive(snapshot(local,'solo'));}else act('talent',i);};g.append(b);}}
$('respec').onclick=()=>{if(local?.paused){act('pause');act('respec');act('pause');receive(snapshot(local,'solo'));}else act('respec');};
function intelUI(){if(!state)return;const duel=isDuel(),s=activeMap(state);set('intelGoal',s.goal);const g=$('intelList');g.replaceChildren();for(const [n,,d] of s.elites){const row=document.createElement('div'),a=document.createElement('strong'),b=document.createElement('span');a.textContent=n;b.textContent=d;row.append(a,b);g.append(row);}const t=activeTopo();
 set('intelRoute',duel?`战场布局：${s.route} 每 60 秒随机空投医疗包与护甲。`:t.key==='hall'?`地下：${s.floors[0]}　地面：${s.floors[1]}　上层：${s.floors[2]}。两侧楼梯连接楼层，出口位于上层北侧。`:`${floorNames(s,t).map((n,i)=>`第 ${i+1} 层：${n}`).join('　')}。${intelRouteText(t)}`);
 drawBigMap();}
function controls(){const k=settings.keys;set('controls',`${keyName(k.slide)} 滑铲　${keyName(k.unstuck)} 脱困　${keyName(k.view)} 视角　${keyName(k.intel)} 地图　${keyName(k.talent)} 升级　${keyName(k.nade)} 手雷　${keyName(k.molotov)} 燃烧　${keyName(k.flash)} 闪光`);}
function sendInput(i=input()){transmit({t:'input',...i,yaw:look.yaw,pitch:look.pitch,seq:++seq});}
function cancelThrow(){if(!me?.armed)return;sound('ui');act('throwable',-1);lastArc=null;}
function engage(k){if(editing){if(k==='pause')stopEditTouch();return;}if(k==='pause'){if(state||!$('menu').hidden){if($('menu').hidden)openMenu('pause');else closeMenu();}return;}if(!canPlay())return;
 if(k==='talent'||k==='intel'){sound('ui');openMenu(k);return;}if(k==='view'){third=!third;toast(third?'第三人称':'第一人称');sound('ui');return;}if(k==='shoulder'){shoulder*=-1;sound('ui');return;}
 if(k==='prone'){toggled.prone=!toggled.prone;toggled.crouch=false;return;}if(k==='sprint'&&settings.sprintMode==='toggle'){toggled.sprint=!toggled.sprint;return;}
 if(k==='crouch'){toggled.prone=false;if(settings.crouchMode==='toggle')toggled.crouch=!toggled.crouch;return;}
 if(k==='slide'){toggled.prone=false;toggled.crouch=false;sendInput();sound('slide');act('slide');return;}
 if(k==='unstuck'){clearInput();act('unstuck');return;}
 if(k==='ads'&&(touchMode||settings.adsMode==='toggle')){toggled.ads=!toggled.ads;return;}if(k==='fire'){sendInput();return;}
 if(k==='nade'||k==='molotov'||k==='flash'){sound('ui');act('throwable',NADES.findIndex(n=>n.kind===(k==='nade'?'frag':k==='molotov'?'fire':k)));return;}
 if(k.startsWith('w')&&k.length===2){sound('switch');act('weapon',Number(k[1]));}else if(k==='cycle'){sound('switch');act('weapon',((me?.weapon??0)+1)%3);}else if(k==='jump'){sound('jump');act('jump');}else if(k==='heal'){if(me&&me.kit>0&&me.health<me.max)sound('heal');act('heal');}else if(['use','reload'].includes(k))act(k);
}
const keyAction=code=>Object.keys(defs).find(k=>settings.keys[k]===code);
window.addEventListener('keydown',e=>{if(e.code!=='F10')return;e.preventDefault();const text=JSON.stringify(window.__lookReport());(navigator.clipboard?.writeText(text)||Promise.reject()).then(()=>toast('诊断已复制（异常 '+text.length+' 字节），粘贴给 WorkBuddy'),()=>{window.__lookText=text;toast('复制失败，诊断已存到 window.__lookText');});},true);
document.addEventListener('keydown',e=>{if(listening){e.preventDefault();if(!e.repeat)bind(e.code);return;}if(editing){if(!e.repeat&&e.code==='Escape'){e.preventDefault();stopEditTouch();}return;}if(!state&&e.code==='Escape'&&!$('menu').hidden){closeMenu();return;}if(!state)return;if(!$('gm').hidden){if(e.code==='Escape'){e.preventDefault();closeGM();}return;}if(!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){const k=e.code==='Escape'?'pause':keyAction(e.code);if(k){e.preventDefault();pressed.add(e.code);if(!e.repeat)engage(k);}}});
document.addEventListener('keyup',e=>pressed.delete(e.code));window.addEventListener('blur',clearInput);
window.addEventListener('keyup',e=>{if(e.code!=='AltLeft'&&e.code!=='AltRight'||!altHeld)return;altHeld=false;if(!state||touchMode||listening||editing||!$('menu').hidden||!$('finish').hidden||!$('gm').hidden)return;e.preventDefault();if(document.pointerLockElement!==canvas)lock();},true);
document.addEventListener('mousedown',e=>{if(performance.now()-lastTouchAt<700)return;if(listening){e.preventDefault();bind(`Mouse${e.button}`);return;}if(!state||!canPlay())return;e.preventDefault();if(e.button===2&&me?.armed){cancelThrow();return;}const code=`Mouse${e.button}`;pressed.add(code);if(e.button===2)aimHold=true;const k=keyAction(code);if(k)engage(k);});
document.addEventListener('mouseup',e=>{pressed.delete(`Mouse${e.button}`);if(e.button===2)aimHold=false;});document.addEventListener('contextmenu',e=>e.preventDefault(),true);document.addEventListener('selectstart',e=>{if(!e.target?.closest?.('input,textarea'))e.preventDefault();});document.addEventListener('dragstart',e=>e.preventDefault());
let lookSkip=0,lookWarnAt=0,lockRaw=false;const lookDrops=[];
// 视角诊断：原始鼠标位移环形缓冲（只读，window.__lookDiag() 取数）
const lookLog=[];
document.addEventListener('mousemove',e=>{lookLog.push({t:Math.round(e.timeStamp*10)/10,mx:e.movementX,my:e.movementY});if(lookLog.length>900)lookLog.splice(0,lookLog.length-900);},{capture:true});
let lookDiagV=null;
window.__lookDiag=()=>{let cam=null;const c=view?.camera;if(c){lookDiagV??=new c.position.constructor();const d=c.getWorldDirection(lookDiagV);cam={yaw:Math.atan2(-d.x,-d.z),pitch:Math.asin(Math.max(-1,Math.min(1,d.y)))};}return {inner:[innerWidth,innerHeight,devicePixelRatio],lock:document.pointerLockElement?.id||null,freeLook,look:{...look},cam,log:lookLog.slice()};};
// 视角跳变自动留证：每帧比对视角/相机俯仰，突变时保存前后原始鼠标事件；F10 复制
const lookAnom=[];let lookPrev=null,camPrev=0;
function lookWatch(){
 if(!state||!me||document.hidden)return;
 const d=window.__lookDiag(),cam=d.cam?.pitch??0;
 if(lookPrev!==null){
  const dp=Math.abs(d.look.pitch-lookPrev.pitch),dc=Math.abs(cam-camPrev);
  if(dp>.15||dc>.15){
   const log=lookLog.slice(-24),sum=log.reduce((a,e)=>a+e.my,0);
   lookAnom.push({at:new Date().toLocaleTimeString('zh-CN',{hour12:false}),lookJump:+dp.toFixed(3),camJump:+dc.toFixed(3),mouseSum:Math.round(sum),maxAbs:Math.max(0,...log.map(e=>Math.abs(e.my))),inner:d.inner,lock:d.lock,freeLook:d.freeLook,sens:settings.sensitivity,log});
   if(lookAnom.length>12)lookAnom.shift();
  }
 }
 lookPrev=d.look;camPrev=cam;
}
window.__lookReport=()=>({build:BUILD,lockRaw,ua:navigator.userAgent.replace(/\s+/g,' ').slice(-60),drops:lookDrops,anom:lookAnom});
document.addEventListener('mousemove',e=>{if(performance.now()-lastTouchAt<700)return;if(!canPlay()||(freeLook&&!aimHold))return;
 if(lookSkip>0){lookSkip--;return;}
 // 单次鼠标事件的位移上限（仅普通锁定模式）：普通锁定下光标会被拉回中心，可能产生一条方向相反的异常位移，超过上限的丢弃并留证
 // 原始输入模式下光标不移动、不存在拉回动作，且浏览器按帧合并输入后单个事件的位移本来就是一整帧的总量，因此不设上限（只拦截无效数值）
 const mx=e.movementX,my=e.movementY,cap=lockRaw?1e5:Math.max(60,Math.min(150,Math.min(innerWidth,innerHeight)*.12));
 if(!Number.isFinite(mx)||!Number.isFinite(my)||Math.abs(mx)>cap||Math.abs(my)>cap){const now=performance.now();lookDrops.push([new Date().toLocaleTimeString('zh-CN',{hour12:false}),mx,my,document.pointerLockElement?.id||null,lockRaw]);if(lookDrops.length>12)lookDrops.shift();if(now-lookWarnAt>1000){lookWarnAt=now;console.warn('已丢弃异常鼠标位移',mx,my);}return;}
 const a=input().ads?.59:1;look.yaw=(look.yaw-mx*.00213*settings.sensitivity*a)%(2*Math.PI);look.pitch=clamp(look.pitch-my*.00213*settings.sensitivity*a,-1.49,1.49);});
function toast(t){set('toast',t);$('toast').classList.add('on');toastUntil=performance.now()+2250;}
function bar(id,a,b){$(id).style.width=`${clamp(a/(b||1)*100,0,100).toFixed(1)}%`;}
const ZONE_KEYS=['hall','forge','underground','outdoor'],MAT_KEYS=['concrete','metal','water','sand'];
function audioZone(){if(!state)return 'hall';
 // 单挑沿用原有两图语义；战役优先读五十关元数据的 zone，未知值退回旧 style 推断。
 if(state.mode==='duel')return (DUEL_MAPS[duelMapId(state.duelMap)]||{}).style==='relay'?'hall':'outdoor';
 const zone=STAGES[state.stage]?.zone;if(ZONE_KEYS.includes(zone))return zone;
 const style=STAGES[state.stage]?.style;
 return style==='water'?'underground':['forge','core','mirror'].includes(style)?'forge':style==='duel'||style==='outdoor'?'outdoor':'hall';}
function audioBoot(){audio.boot();applyAudio();audio.setListener(pred??me,look.yaw);audio.setZone(audioZone());audio.loadLibrary();}
function sound(kind,opt={}){audio.play(kind,opt);}
// 视线遮挡：从听者耳位到声源做一次世界射线，命中实体掩体即判定为阻隔（低通+音量+湿声联动）
function occludedFrom(pos,listener){
 if(!view?.world||!state||!Number.isFinite(pos.x)||!listener)return false;
 const ox=listener.x,oy=(listener.y||0)+1.6,oz=listener.z,dx=pos.x-ox,dy=(pos.y||0)-oy,dz=pos.z-oz;
 const d=Math.hypot(dx,dy,dz);if(d<.6||d>60)return false;
 try{return !!rayWorld(view.world,state.m,state.destroyed,{x:ox,y:oy,z:oz},{x:dx/d,y:dy/d,z:dz/d},d-.35).part;}catch{return false;}
}
function eventSound(e,s){
 const pos={x:e.x,y:e.y,z:e.z},listener=pred??me,yaw=look.yaw,sp=o=>({...o,pos,listener,yaw,occluded:occludedFrom(pos,listener)});
 switch(e.type){
  case 'shot':{const own=e.from===s.you;sound('shot',own?{w:e.w,self:true}:sp({w:e.w,self:false,key:'p'+e.from}));break;}
  case 'enemyShot':sound('enemyShot',sp({key:'e'+e.kind}));break;
  case 'impact':{const p=sp({mat:stepMaterial()});sound('impact',p);if(e.short&&Math.hypot(pos.x-(listener?.x||0),pos.z-(listener?.z||0))<14)sound('whizby',{...p,key:'w'+e.id});break;}
  case 'pop':sound('pop',sp({}));break;
  case 'hit':sound('hit',{weak:!!e.weak});break;
  case 'hurt':sound('hurt');break;
  case 'death':sound('death',sp({elite:!!e.elite}));break;
  case 'kill':sound('kill');break;
  case 'swing':sound('swing',sp({heavy:e.kind==='boss'||e.kind==='charge'||e.kind==='shield'||e.kind==='eel'}));break;
  case 'beam':sound('beam',sp({}));break;
  case 'break':sound('break',sp({}));break;
  case 'shield':sound('shield');break;
  case 'pickup':sound('pickup');break;
  case 'stage':sound('stage');break;
  case 'boss':sound('boss');break;
  case 'arm':sound('arm',e.from===s.you?{self:true}:sp({self:false}));break;
  case 'throw':sound('throw',sp({}));break;
  case 'disarm':sound('switch');break;
  case 'boom':sound('boom',sp({kind:e.kind}));break;
  case 'flash':sound('flash',sp({}));break;
 }
}
function receive(s){
 const first=!state, prior=state, oldMe=me;state=s;me=s.players.find(x=>x.id===s.you);if(!me)return;
 const key=mapKey(s),stageChanged=first||lastStage!==key,restarted=prior&&(prior.retry&&!s.retry||prior.won&&!s.won);
 if(stageChanged||restarted){view?.setWorld(key);lastStage=key;lookInitialized=false;pred=null;lastAuthor=null;$('talents').dataset.sig='';controlStage();syncMapMetrics();if(menuTab==='intel')intelUI();stepTrack.clear();audio.setZone(audioZone());}
 if(!lookInitialized){look={yaw:me.yaw,pitch:me.pitch};lookInitialized=true;}
 if(online){const current=performance.now(),d=pred?Math.hypot(pred.x-me.x,pred.y-me.y,pred.z-me.z):Infinity;if(!pred||d>2.5||me.dead||me.down||oldMe?.teleport!==me.teleport){pred={x:me.x,y:me.y,z:me.z,yaw:look.yaw,stance:me.stance,energy:me.energy,grounded:true};}else if(lastAuthor){const f=Math.min(.38,Math.max(.105,(current-lastRecon)*.004));pred.x+=(me.x-pred.x)*f;pred.z+=(me.z-pred.z)*f;if(Math.abs(me.y-pred.y)>.23)pred.y+=(me.y-pred.y)*.28; } lastAuthor=me;lastRecon=current;}
 if(first){lastEvent=s.ev.reduce((a,e)=>Math.max(a,e.id),0);enter();sound('stage');}
 for(const e of s.ev){if(e.id<=lastEvent)continue;lastEvent=Math.max(lastEvent,e.id);view?.event(e,s.you);eventSound(e,s);
  if(e.type==='notice'||e.type==='shield'||e.type==='unstuck'){toast(e.text);if(e.type==='unstuck'&&view)view.smoothed=null;}
  if(e.type==='pickup')toast(e.text);
  if(e.type==='arm'&&e.from===me.id){const d=NADES[e.i];toast(`已拉引线 · ${d?.name??'投掷物'} ${d?.fuse??4} 秒内投出，再按一次${touchMode?'按钮':'投掷键'}投掷`);}
  if(e.type==='disarm'&&e.from===me.id)toast(`已取消投掷 · 收回${NADES[e.i]?.name??'投掷物'}`);
  if(e.type==='flash'&&(me.blindUntil??0)>s.time)toast('被闪光弹致盲');
  if(e.type==='boom'&&e.inHand&&e.owner===me.id)toast('手雷未及时投出，在手中爆炸');
  if(e.type==='hit'){set('hitNumber',e.weak?`${e.n} 弱点`:e.n);$('cross').classList.add('hit');hitUntil=performance.now()+340;const hi=fiRole('hit');if(hi&&hi.style.opacity!=='1')hi.style.opacity='1';}
  if(e.type==='hurt'){flashUntil=performance.now()+150;$('flash').classList.add('on');}
  if(e.type==='death'&&e.elite)toast(`已击破 · ${e.name}`);}
 if(oldMe&&!oldMe.reload&&me.reload>0)sound('reload',{dur:(WEAPONS[me.weapon]?.reload||1.05)*.86});
 remoteFootsteps(s);
 const mode=s.won?'won':s.retry?'retry':'';if(mode!==finishMode){finishMode=mode;if(mode){sound(mode==='won'?'victory':'defeat');clearInput();hide('menu',true);menuTab='';hide('gm',true);hide('capture',true);hide('finish',false);releaseLock();const duelMode=s.mode==='duel',opp=duelMode?s.players.find(p=>p.id!==me.id&&p.team!==me.team):null,won=s.duelWinner===me.team;
  set('finishKicker',mode==='won'?(duelMode?'单挑结算 / 1V1':`行动完成 / ${String(STAGES.length).padStart(2,'0')}`):'行动失败 / 检查点');
  set('finishTitle',mode==='won'?(duelMode?(won?'单挑胜利':'单挑落败'):'撤离成功'):'失去战斗能力');
  set('finishText',duelMode?`对手阵亡 ${opp?.deaths??DUEL.deaths} 次 · 你阵亡 ${me.deaths??0} 次。${won?'漂亮，再来一局？':'再接再厉，再来一局？'}`:mode==='won'?`${STAGES.length} 个战区全部清除。等级 ${me.level}，累计击破 ${me.kills} 个目标。`:s.boss?`重试首领，保留本轮成长，不重打 ${STAGES[state.stage]?.elites.length??5} 只精英。`:'重试当前战区，保留已经取得的等级与装备改件。');
  set('finishAction',mode==='won'?(duelMode?'再来一局':'开始新行动'):'重试检查点');}else hide('finish',true);syncTouch();}
 if(oldMe?.down&&!me.down&&!me.dead)toast('已恢复战斗能力');if(menuTab==='talent')talentUI();if(menuTab==='pause')menuUI();
}
function isDuel(){return state?.mode==='duel';}
function activeMap(s){return s.mode==='duel'?DUEL_MAPS[duelMapId(s.duelMap)]:STAGES[s.stage];}
function controlStage(){if(!state)return;const c=activeMap(state);set('missionIndex',isDuel()?'单挑模式 / 1V1':`战区 ${String(state.stage+1).padStart(2,'0')} / ${String(STAGES.length).padStart(2,'0')} `);set('missionName',c.name);set('missionGoal',c.goal);controls();}
// —— 关卡拓扑派生：客户端只拿服务器 snapshot 与 STAGES，读不到 makeWorld 返回的 world.topo，
// 因此用 blueprintOf(state.stage) 还原同一份契约；第 1 关（legacy 骨架，BLUEPRINTS[0]=null）与 duel
// 一律回退 hall 契约 {hx:24,hz:26,levels:3,floorH:4,site:'indoor'}，保证旧场地比例系数恒为 1。
// 蓝图不携带 floorH，world.topo.floorH 恒为 4，这里按相同契约派生；阈值一律按 floorH/4 缩放。
const HALL_TOPO=Object.freeze({key:'hall',site:'indoor',shape:'rect',hx:24,hz:26,levels:3,floorH:4,spawn:null,exit:null,name:''});
function activeTopo(){
 const bp=state&&state.stage!==0&&!isDuel()?blueprintOf(state.stage):null;
 if(!bp||!Number.isFinite(bp.hx)||!Number.isFinite(bp.hz))return {...HALL_TOPO};
 const floorH=Number.isFinite(bp.floorH)&&bp.floorH>0?bp.floorH:HALL_TOPO.floorH;
 return {key:bp.key,site:bp.site,shape:bp.shape,hx:bp.hx,hz:bp.hz,levels:clamp(bp.levels|0,1,8),floorH,spawn:bp.spawn??null,exit:bp.exit??null,name:bp.name||''};
}
// 楼层名按 levels 取值并回退到 cfg.floors（STAGES / DUEL_MAPS 既有 3 段命名）；层数超出命名表时补「第 N 层」。
function floorNames(cfg,t=activeTopo()){
 const base=Array.isArray(cfg?.floors)?cfg.floors.filter(s=>typeof s==='string'&&s):[];
 const n=Math.max(1,t.levels|0);
 if(n===1)return [base[1]||base[0]||'地面'];
 return Array.from({length:n},(_,i)=>base[i]||`第 ${i+1} 层`);
}
function mapLevel(t,y,duel){return duel?0:clamp(Math.floor((y+.75*t.floorH/4)/t.floorH),0,t.levels-1);}
// 情报页路线：按 site/levels 与蓝图出口坐标描述，单层室外不提楼梯，道路型提纵深主路。
function intelRouteText(t){
 const e=t.exit,ex=Array.isArray(e)?e[0]:(e?.x??0),ez=Array.isArray(e)?e[1]:(e?.z??-1),ef=Array.isArray(e)?e[2]:(e?.f??e?.level??0);
 const side=Math.abs(ex)>Math.abs(ez)?(ex<0?'西侧':'东侧'):(ez<0?'北侧':'南侧');
 const where=`${side}${Number.isInteger(ef)&&ef>0?`第 ${ef+1} 层`:'地面层'}`;
 const shape=t.site==='road'?'纵深主路贯穿场地，':t.site==='indoor'?'室内主楼分层贯通，':t.site==='arena'?'方形场地与角楼分布，':'室外场地与独立小楼分布，';
 const stairs=t.levels>1?(t.site==='indoor'?`两侧楼梯连接 ${t.levels} 层主楼，`:`楼梯连接局部 ${t.levels} 层小楼，`):'';
 return `${shape}${stairs}出口位于${where}。`;
}
const mmCanvas=$('mm'),mmx=mmCanvas?.getContext('2d'),MM={w:176,h:190,sx:48.8,sz:52.8,x0:-24.4,z0:-26.4},mmKinds={health:'#78f6a6',ammo:'#f9bc62',armor:'#71dfff'},mmColor={wall:'#8a6f4e',crate:'#b7854f',steel:'#66787d',pillar:'#8c8f91',pipe:'#5b7a7c',mirror:'#8678aa',cart:'#566d73',panel:'#5b6c70',sand:'#9c8b58',rail:'#6f7074'};
const relayMapColor={wall:'#4b627c',panel:'#647f99',steel:'#83a0b4'};
let mmBg=null,mmKey='',bigBg=null,bigKey='';
const BM={w:320,h:346};
// 坐标域按拓扑 hx/hz 派生；画布宽高按长宽比自适应，缩放系数以 hall 契约为 1（第 1 关 / duel 得原尺寸），
// 并夹在既有像素预算内（小地图桌面 176×190 / 触屏 84×90，战术地图 320×346），不撑大 HUD 容器。
function mapDims(W0,H0,t){
 const sx=2*(t.hx+.4),sz=2*(t.hz+.4),kw=W0/(2*(HALL_TOPO.hx+.4)),kh=H0/(2*(HALL_TOPO.hz+.4));
 let w=sx*kw,h=sz*kh;const f=Math.min(1,W0/w,H0/h);w*=f;h*=f;
 return {w:Math.round(w),h:Math.round(h),sx,sz,x0:-t.hx-.4,z0:-t.hz-.4};
}
function syncMapMetrics(){
 const t=activeTopo(),touch=!!(touchMode&&document.body?.classList.contains('touch'));
 Object.assign(MM,mapDims(touch?84:176,touch?90:190,t));
 Object.assign(BM,mapDims(320,346,t));
 if(mmCanvas){
  mmCanvas.width=MM.w*2;mmCanvas.height=MM.h*2;
  mmCanvas.style.width=`${MM.w}px`;mmCanvas.style.height=`${MM.h}px`;
 }
 const cv=$('bigMap');if(cv){cv.width=BM.w*2;cv.height=BM.h*2;}
 mmKey='';bigKey='';
}
syncMapMetrics();
// —— 地图识别语言：八边切角框 / 菱形识别块 / 发光条 / 扫描环 / 刻度线（纯 canvas 2D）——
function mmPath(g,pts){g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)g.lineTo(pts[i][0],pts[i][1]);g.closePath();}
function mmCut(g,x,y,w,h,c,fill,stroke,lw=1){
 if(w<=0||h<=0)return;const d=Math.min(c,w*.45,h*.45);
 mmPath(g,[[x+d,y],[x+w-d,y],[x+w,y+d],[x+w,y+h-d],[x+w-d,y+h],[x+d,y+h],[x,y+h-d],[x,y+d]]);
 if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.lineWidth=lw;g.stroke();}
}
function mmDiamond(g,x,y,r,fill,stroke,lw=1){mmPath(g,[[x,y-r],[x+r,y],[x,y+r],[x-r,y]]);if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.lineWidth=lw;g.stroke();}}
function mmScan(g,x,y,r,color,arc=Math.PI*1.55){g.save();g.strokeStyle=color;g.lineWidth=.8;g.setLineDash([2.5,3]);g.beginPath();g.arc(x,y,r,-Math.PI/2,-Math.PI/2+arc);g.stroke();g.setLineDash([]);g.restore();}
function mmTicks(g,W,H,color){
 g.save();g.strokeStyle=color;g.lineWidth=.7;g.beginPath();
 for(let x=8,i=0;x<W-5;x+=12,i++){const l=i%2?2.5:5;g.moveTo(x,.5);g.lineTo(x,l);g.moveTo(x,H-.5);g.lineTo(x,H-l);}
 for(let z=8,i=0;z<H-5;z+=12,i++){const l=i%2?2.5:5;g.moveTo(.5,z);g.lineTo(l,z);g.moveTo(W-.5,z);g.lineTo(W-l,z);}
 g.stroke();g.restore();
}
// 掩体：切角八边框 + 顶/左发光条 + 中央菱形识别块，颜色仍由 mmColor / relayMapColor 的 kind 决定
function mmCover(g,x,z,w,h,color){
 g.save();g.globalAlpha=.32;mmCut(g,x,z,w,h,2.2,color,null);g.restore();
 mmCut(g,x,z,w,h,2.2,null,color,.85);
 g.save();g.strokeStyle=color;g.lineWidth=1.6;g.globalAlpha=.92;g.beginPath();
 g.moveTo(x+2.8,z+1);g.lineTo(x+w-2.8,z+1);g.moveTo(x+1,z+2.8);g.lineTo(x+1,z+h-2.8);g.stroke();g.restore();
 if(w>=7&&h>=7)mmDiamond(g,x+w/2,z+h/2,Math.min(2.4,w*.18,h*.18),null,color,.75);
}
// 识别块按种类换形状：health 十字切角框、ammo 刻度菱形、armor 盾形、exit 门形、supply 双条菱形、main/vent 扫描环、其它为单位框
function mmBadge(g,x,z,color,s,kind){
 g.save();g.translate(x,z);g.scale(s,s);g.shadowColor=color;g.shadowBlur=5;g.lineWidth=1.2;g.strokeStyle=color;g.fillStyle='#0b161c';
 if(kind==='health'){
  mmCut(g,-4.4,-4.4,8.8,8.8,2.4,'#0b161c',color,1.2);
  g.beginPath();g.moveTo(-2.4,0);g.lineTo(2.4,0);g.moveTo(0,-2.4);g.lineTo(0,2.4);g.stroke();mmScan(g,0,0,6.6,color);
 }else if(kind==='ammo'){
  mmDiamond(g,0,0,5.4,'#0b161c',color,1.2);
  for(let i=-1;i<=1;i++){g.beginPath();g.moveTo(-2.2,i*2.1);g.lineTo(2.2,i*2.1);g.stroke();}
 }else if(kind==='armor'){
  mmPath(g,[[-4.6,-3.2],[0,-5.2],[4.6,-3.2],[4.6,1.6],[0,5.4],[-4.6,1.6]]);g.fill();g.stroke();mmScan(g,0,0,2.6,color);
 }else if(kind==='exit'){
  mmCut(g,-5.2,-4.2,10.4,8.4,2.6,'#0b161c',color,1.2);
  g.beginPath();g.moveTo(-2.6,1.4);g.lineTo(0,-1.4);g.lineTo(2.6,1.4);g.moveTo(-2.6,3.2);g.lineTo(0,.4);g.lineTo(2.6,3.2);g.stroke();
 }else if(kind==='supply'){
  mmDiamond(g,0,0,5.2,'#0b161c',color,1.2);
  g.beginPath();g.moveTo(-2.4,-1);g.lineTo(2.4,-1);g.moveTo(-2.4,1);g.lineTo(2.4,1);g.stroke();
 }else if(kind==='vent'){
  mmCut(g,-4.8,-4.8,9.6,9.6,2.4,'#0b161c',color,1.2);mmScan(g,0,0,3.2,color);
  for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;g.beginPath();g.moveTo(Math.cos(a)*3.7,Math.sin(a)*3.7);g.lineTo(Math.cos(a)*4.6,Math.sin(a)*4.6);g.stroke();}
 }else if(kind==='main'){
  mmScan(g,0,0,5.6,color);mmDiamond(g,0,0,2.8,'#0b161c',color,1.2);
  for(let i=0;i<4;i++){const a=i*Math.PI/2;g.beginPath();g.moveTo(Math.cos(a)*6,Math.sin(a)*6);g.lineTo(Math.cos(a)*8,Math.sin(a)*8);g.stroke();}
 }else{
  mmCut(g,-4.4,-4.4,8.8,8.8,2.2,'#0b161c',color,1.2);mmDiamond(g,0,0,2.2,null,color,1);
  g.beginPath();g.moveTo(-3.2,-2.9);g.lineTo(-1.6,-2.9);g.moveTo(1.6,2.9);g.lineTo(3.2,2.9);g.stroke();
 }
 g.restore();
}
// 玩家定向标记：切角箭形 + 发光边 + 虚线扫描环，替代纯三角形箭头
function mmPlayer(g,color,s=1){
 g.save();g.scale(s,s);g.shadowColor=color;g.shadowBlur=7;g.lineWidth=1.3;g.strokeStyle=color;g.fillStyle='#0b161c';
 mmPath(g,[[0,-7.6],[2.6,-4.8],[5.3,5.4],[2.7,6.6],[0,2.6],[-2.7,6.6],[-5.3,5.4],[-2.6,-4.8]]);g.fill();g.stroke();
 g.shadowBlur=0;g.globalAlpha=.9;g.beginPath();g.moveTo(0,-5.8);g.lineTo(0,1.6);g.moveTo(-3.4,4.4);g.lineTo(3.4,4.4);g.stroke();
 g.globalAlpha=.45;mmScan(g,0,0,9.4,color);g.restore();
}
function mmLabel(g,text,x,z){
 g.save();g.font='700 9px Consolas,monospace';g.textAlign='center';g.lineWidth=2.6;g.strokeStyle='rgba(7,18,24,.94)';g.strokeText(text,x,z);g.fillStyle='#e9efea';g.fillText(text,x,z);g.restore();
}
const mmPadColor=t=>t==='exit'?'#8fe4ff':t==='supply'?'#78f6a6':'#f9bc62';
function buildFloorCanvas(level,W,H,t=activeTopo()){
 const cv=document.createElement('canvas');cv.width=W*2;cv.height=H*2;const g=cv.getContext('2d');g.setTransform(2,0,0,2,0,0);
 const hs=t.floorH/4;
 const relay=view.world.cfg.style==='relay';g.fillStyle=relay?'#192a40':'#22343a';g.fillRect(0,0,W,H);
 g.save();g.strokeStyle='#97e4d214';g.lineWidth=.6;g.beginPath();
 for(let x=24;x<W;x+=24){g.moveTo(x,0);g.lineTo(x,H);}for(let z=24;z<H;z+=24){g.moveTo(0,z);g.lineTo(W,z);}
 g.stroke();g.restore();
 const fy=level*t.floorH,X=x=>(x-MM.x0)/MM.sx*W,Z=z=>(z-MM.z0)/MM.sz*H;
 for(const b of view.world.parts){
  if(!b.solid||!partActive(b,state.m,state.destroyed))continue;
  if(['foundation','deck','step','trim'].includes(b.kind))continue;
  const hi=b.y+b.h*.5,lo=b.y-b.h*.5;
  if(hi<=fy+.25*hs||lo>=fy+2.4*hs)continue;
  const p=partPosition(b,state.m);
  const color=(relay?relayMapColor[b.kind]:null)??mmColor[b.kind]??'#4b6266';
  const x=X(p.x-b.w*.5),z=Z(p.z-b.d*.5),w=Math.max(1.5,b.w/MM.sx*W),h=Math.max(1.5,b.d/MM.sz*H);
  mmCover(g,x,z,w,h,color);
 }
 g.strokeStyle='#97e4d244';g.lineWidth=1;g.strokeRect(.5,.5,W-1,H-1);
 mmCut(g,3.5,3.5,W-7,H-7,7,null,'#97e4d233',.9);mmTicks(g,W,H,'#97e4d255');
 g.save();g.globalAlpha=.55;mmScan(g,W/2,H/2,Math.min(W,H)*.22,'#97e4d244');g.restore();
 mmDiamond(g,W/2,H/2,3,null,'#97e4d255',.9);
 return cv;
}
function mmBuild(level,t){return buildFloorCanvas(level,MM.w,MM.h,t);}
function drawMinimap(){
 if(!mmx||!state||!me||!view?.world)return;
 const duel=isDuel(),t=activeTopo(),level=mapLevel(t,me.y,duel),fy=level*t.floorH,hs=t.floorH/4,worldKey=mapKey(state);
 const key=`${worldKey}|${level}|${JSON.stringify(state.m)}|${Object.keys(state.destroyed).length}`;
 if(key!==mmKey||!mmBg){mmKey=key;mmBg=mmBuild(level,t);}
 mmx.setTransform(1,0,0,1,0,0);mmx.clearRect(0,0,mmCanvas.width,mmCanvas.height);mmx.drawImage(mmBg,0,0);
 mmx.setTransform(2,0,0,2,0,0);
 const X=x=>(x-MM.x0)/MM.sx*MM.w,Z=z=>(z-MM.z0)/MM.sz*MM.h;
 for(const d of state.drops){
  if(Math.abs((d.y??0)-fy)>1.5*hs)continue;
  if(d.owner&&d.owner!==me.id)continue;
  mmBadge(mmx,X(d.x),Z(d.z),mmKinds[d.kind]||'#fff',1,d.kind);
 }
 const v=pred??me;
 mmx.save();mmx.translate(X(v.x),Z(v.z));mmx.rotate(-(look.yaw??me.yaw??0));mmPlayer(mmx,me.team==='red'?'#ff9a86':'#8fe4ff');mmx.restore();
}
function drawBigMap(){
 const cv=$('bigMap');if(!cv||!state||!me||!view?.world)return;
 const duel=isDuel(),info=activeMap(state),t=activeTopo(),level=mapLevel(t,me.y,duel),worldKey=mapKey(state);
 const key=`${worldKey}|${level}|${JSON.stringify(state.m)}|${Object.keys(state.destroyed).length}`;
 if(key!==bigKey||!bigBg){bigKey=key;bigBg=buildFloorCanvas(level,BM.w,BM.h,t);}
 const g=cv.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);g.drawImage(bigBg,0,0);
 g.setTransform(2,0,0,2,0,0);
 const X=x=>(x-MM.x0)/MM.sx*BM.w,Z=z=>(z-MM.z0)/MM.sz*BM.h,fy=level*t.floorH,hs=t.floorH/4;
 for(const pad of view.world.pads){
  if(Math.abs(pad.y-fy)>2.2*hs)continue;
  const x=X(pad.x),z=Z(pad.z);
  mmBadge(g,x,z,mmPadColor(pad.type),1.25,pad.type);mmLabel(g,pad.label,x,z-9);
 }
 for(const d of state.drops){
  if(Math.abs((d.y??0)-fy)>1.5*hs)continue;
  if(d.owner&&d.owner!==me.id)continue;
  mmBadge(g,X(d.x),Z(d.z),mmKinds[d.kind]||'#fff',1.1,d.kind);
 }
 for(const p of state.players){
  if(p.id===me.id||p.dead)continue;
  if(Math.abs((p.y??0)-fy)>2.4*hs)continue;
  const x=X(p.x),z=Z(p.z);
  mmBadge(g,x,z,p.team==='red'?'#ff9a86':'#8fe4ff',1,'unit');mmLabel(g,p.name,x,z-9);
 }
 const v=pred??me;
 g.save();g.translate(X(v.x),Z(v.z));g.rotate(-(look.yaw??me.yaw??0));mmPlayer(g,me.team==='red'?'#ff9a86':'#8fe4ff',1.25);g.restore();
 const fl=floorNames(info,t),floorLabel=fl[level]??info.floors?.[level]??'地面';
 set('bigMapLabel',`${info.name} · ${floorLabel} · ${duel?'标点：空投物资　箭头：你的位置':'绿：补给　蓝：出口　橙：控制台　箭头：你的位置'}`);
}
function scanAim(o,d){
 const obstruction=rayWorld(view.world,state.m,state.destroyed,o,d,88);
 let max=obstruction.t,tar=null;
 for(const e of state.mob){const h=e.kind==='boss'?3.35:e.kind==='crawler'?.78:e.elite?1.98:1.57,a=rayBox(o,d,e.x,e.y+h*.46,e.z,e.kind==='boss'?2.3:.94,h*.94,e.kind==='boss'?2.3:.94,max);if(a<max){max=a;tar=e;}}
 for(const p of state.players){if(p.id===me.id||p.dead||p.down)continue;const h=playerHit(p,o,d,max);if(h&&h.t<max){max=h.t;tar=p;}}
 return {obstruction,max,tar};
}
let lastStateSound=0,lastTinnitus=0;
function hud(i,now){if(!me)return;if(now>=toastUntil)$('toast').classList.remove('on');if(now>=hitUntil){set('hitNumber','');$('cross').classList.remove('hit');const hi=fiRole('hit');if(hi&&hi.style.opacity!=='0')hi.style.opacity='0';}if(now>=flashUntil)$('flash').classList.remove('on');
 const blindLeft=Math.max(0,(me.blindUntil??0)-state.time),blindEl=$('blind');if(blindEl)blindEl.style.opacity=blindLeft>0?String(Math.min(.97,blindLeft/.9)):'';
 if(me.health>0&&me.health/me.max<.3&&now-lastStateSound>1400){lastStateSound=now;sound('lowHealth');}
 if(blindLeft>0&&now-lastTinnitus>850){lastTinnitus=now;sound('tinnitus');}
 const duel=isDuel(),c=activeMap(state),boss=duel?null:state.mob.find(e=>e.kind==='boss'),opp=duel?state.players.find(p=>p.id!==me.id&&p.team!==me.team):null;
 const eliteTotal=STAGES[state.stage]?.elites.length??5,finalStage=state.stage===STAGES.length-1;
 set('missionCount',duel?`对手阵亡 ${opp?.deaths??0} / ${DUEL.deaths} · 你阵亡 ${me.deaths??0} / ${DUEL.deaths}`:finalStage?(state.ready?'去上层北侧终端撤离':state.boss?'击破断层主宰':`引出首领：精英 ${state.elites} / ${eliteTotal}`):`精英 ${state.elites} / ${eliteTotal} · 终端可撤离`);
 const dotsKey=duel?'duel':`${state.stage}:${state.elites}:${eliteTotal}`;
 if($('dots').dataset.n!==dotsKey){$('dots').dataset.n=dotsKey;$('dots').replaceChildren(...(duel?[]:Array.from({length:eliteTotal},(_,j)=>{const a=document.createElement('b');if(j<state.elites)a.className='on';return a;})));}
 hide('boss',!boss);if(boss){bar('bossHp',boss.hp,boss.max);set('bossLabel',`断层主宰 · 阶段 ${boss.phase}${boss.phase===2&&!state.m.on?' / 上层供电':boss.phase===3&&state.m.ventUntil<state.time?' / 地下泄压':''}`);}
 const topoT=activeTopo(),topoFloors=floorNames(c,topoT);
 set('heading',`${['北','东北','东','东南','南','西南','西','西北'][Math.round(((-look.yaw*180/Math.PI+360)%360)/45)%8]} · ${topoFloors[clamp(Math.round(me.y/topoT.floorH),0,topoT.levels-1)]??c.floors?.[clamp(Math.round(me.y/4),0,2)]??'地面'}`);
 const condition=me.dead&&me.pvpRespawn?`重生 ${Math.max(0,Math.ceil(me.pvpRespawn-state.time))} 秒`:me.dead?'已失去战斗能力':me.down?`倒地 ${Math.ceil(me.down-state.time)} 秒`:state.paused?'已暂停':me.immune>state.time?`无敌 ${Math.max(0,Math.ceil(me.immune-state.time))} 秒`:{stand:'站姿',crouch:'蹲伏',prone:'趴行',slide:'滑铲'}[me.stance];set('stance',condition);
 const stKey=me.dead||me.down?'down':state.paused?'warning':(me.immune>state.time)?'invuln':blindLeft>0?'blind':me.health>0&&me.health/me.max<.3?'lowHealth':me.reload?'reload':i.ads?'ads':me.stance||'stand';fiSet(fiRole('stance'),stKey);set('level',`Lv.${me.level}`);set('xp',me.points?`+${me.points} 天赋点`:me.level===15?'满级':`经验 ${me.xp}/${75+22*(me.level-1)}`);
 set('hp',`${Math.ceil(me.health)}/${me.max}`);set('armor',`${Math.ceil(me.armor)}/${me.defense}`);bar('hpBar',me.health,me.max);bar('armorBar',me.armor,me.defense);bar('energyBar',me.energy,100);
 set('kit',touchMode?`医疗包 ${me.kit}`:`${keyName(settings.keys.heal)} 医疗包 ${me.kit}`);
 const armedN=me.armed,armedKeys=['nade','molotov','flash'],nl=$('nadesLine'),defA=armedN?NADES[armedN.i]:null,leftA=armedN?Math.max(0,armedN.fuseAt-state.time):0,arcA=armedN?lastArc:null;
 if(armedN&&defA){const key=`${armedN.i}:${armedN.fuseAt}`;if(fuseArmedKey!==key){fuseArmedKey=key;fuseNextAt=armedN.fuseAt-.5;}if(state.time>=fuseNextAt&&leftA>.1){const iv=leftA<=1.2?.2:leftA<=2.4?.35:.55;fuseNextAt=state.time+iv;sound('fuse',{urgent:leftA<=1.2});}}else{fuseArmedKey='';fuseNextAt=0;}
 if(nl){const sig=`${touchMode}|${armedN?armedN.i+':'+leftA.toFixed(1):'-'}|${(me.nades||[]).join(',')}|${armedN?settings.keys[armedKeys[armedN.i]]:''}`;if(nl.dataset.sig!==sig){nl.dataset.sig=sig;nl.classList.toggle('armed',!!armedN);nl.textContent=armedN?`${defA.name} 引线 ${leftA.toFixed(1)} 秒 · ${touchMode?'再点投掷键投出':'再按 '+keyName(settings.keys[armedKeys[armedN.i]])+' 投出'}`:`${touchMode?'':`${keyName(settings.keys.nade)} `}手雷 ${me.nades?.[0]??0} ${touchMode?'':`${keyName(settings.keys.molotov)} `}燃烧 ${me.nades?.[1]??0} ${touchMode?'':`${keyName(settings.keys.flash)} `}闪光 ${me.nades?.[2]??0}`;const kinds=armedN&&defA?[defA.kind]:['frag','fire','flash'],tints=['fi-amber','fi-warn','fi-shell'];for(const k of kinds){const svg=fiIcon(k,`fi-sm ${tints[['frag','fire','flash'].indexOf(k)]}`);if(svg)nl.append(document.createTextNode(' '),svg);}}}
 const th=$('throwHud'),ta=$('throwAim'),cb=$('cancelThrowBtn')??touchBtnsEl?.querySelector('[data-touch=cancel]');
 if(th){if(!armedN||!defA||!canPlay()){th.hidden=true;if(ta)ta.hidden=true;}else{th.hidden=false;th.dataset.kind=defA.kind;const dial=$('throwDial');if(dial)dial.style.setProperty('--p',clamp(leftA/defA.fuse*100,0,100).toFixed(1));set('throwTime',leftA.toFixed(1));set('throwName',defA.name);set('throwTag',{frag:'破片手雷 · 范围杀伤',fire:'燃烧弹 · 持续灼烧',flash:'闪光弹 · 致盲眩晕'}[defA.kind]||'');set('throwRange',arcA?`落点 ${arcA.dist.toFixed(1)} 米${arcA.bounces?` · 反弹 ${arcA.bounces} 次`:''}${arcA.byFuse&&arcA.explode.y-(arcA.groundY??arcA.explode.y)>.45?' · 空爆':''}${defA.kind==='frag'?` · 爆炸半径 ${defA.radius} 米`:''}`:'测算弹道…');set('throwHint',touchMode?`再点「${defA.short}」投出 · 点「取消」收回`:`再按 ${keyName(settings.keys[armedKeys[armedN.i]])} 投出 · 右键取消`);if(ta)ta.hidden=false;}}
 if(cb){cb.classList.toggle('on',!!armedN);cb.classList.toggle('empty',!armedN);}
 for(let j=0;j<NADES.length;j++){const b=touchBtnsEl?.querySelector(`[data-touch=${armedKeys[j]}]`);if(!b)continue;const on=!!armedN&&armedN.i===j,left=on?Math.max(0,armedN.fuseAt-state.time):(me.nades?.[j]??0);const label=`${NADES[j].short} ${on?left.toFixed(1):left}`;if(b.textContent!==label)b.textContent=label;if(!b.querySelector('svg[data-icon]')){const svg=fiIcon(['frag','fire','flash'][j],['fi-sm fi-amber','fi-sm fi-warn','fi-sm fi-shell'][j]);if(svg)b.append(svg);}b.classList.toggle('on',on);b.classList.toggle('empty',!on&&left<=0);}set('weapon',`${WEAPONS[me.weapon].name}${me.mods[me.weapon]?` ＋${me.mods[me.weapon]}`:''}`);set('ammo',me.weapon===2?'—':me.ammo[me.weapon]);set('reserve',me.reload?'换弹中':me.weapon===2?'近战':duel?'/ 无限':`/ ${me.stock[me.weapon]}`);
 const sig=`${touchMode}:${me.weapon}:${[0,1,2].map(j=>settings.keys['w'+j])}`;if($('slots').dataset.sig!==sig){$('slots').dataset.sig=sig;$('slots').replaceChildren(...WEAPONS.map((w,j)=>{const e=document.createElement('span');e.textContent=touchMode?w.short:`${keyName(settings.keys['w'+j])} ${w.short}`;e.classList.toggle('sel',j===me.weapon);return e;}));for(const [j,e] of [...$('slots').children].entries()){const svg=fiIcon(['weapon-0','weapon-1','weapon-2'][j],'fi-sm');if(svg)e.prepend(svg);}}
 const teamSig=`${online}|${duel}|${state.code}|${state.players.map(p=>`${p.id}:${p.team}:${p.pvpKills}:${p.deaths??0}:${Math.ceil(p.health/5)*5}:${p.dead}:${!!p.down}`).join(',')}`;if($('team').dataset.sig!==teamSig){$('team').dataset.sig=teamSig;const g=$('team');g.replaceChildren();if(online){const e=document.createElement('div');e.className='te room';e.textContent=`房间 ${state.code} · ${state.players.length}/${duel?2:4}${duel?' 单挑':''}`;const ri=fiIcon('chevron','fi-sm fi-cyan');if(ri)e.prepend(ri);g.append(e);for(const k of ['blue','red']){const x=document.createElement('div'),members=state.players.filter(p=>p.team===k);x.className=`te ${k}`;x.textContent=`${TEAMS[k].name}${k===me.team?'（我方）':''} · ${members.reduce((n,p)=>n+p.pvpKills,0)} 击倒`;const ti=fiIcon(k,k==='red'?'fi-sm fi-warn':'fi-sm fi-blue');if(ti)x.prepend(ti);g.append(x);for(const p of members){const a=document.createElement('small');a.className=`te player ${k}`;a.textContent=`${p.name}${p.id===me.id?'（你）':''}${p.down?' · 倒地':p.dead?' · 离场':duel?` · 阵亡 ${p.deaths??0}/${DUEL.deaths}`:p.team===me.team?` · ${Math.ceil(p.health/5)*5} 生命`:''}`;const pi=fiIcon(p.down?'down':p.dead?'warning':p.id===me.id?'stand':'diamond','fi-sm');if(pi)a.prepend(pi);g.append(a);}}}}
 const live=canPlay(),scope=live&&i.ads&&me.weapon===1&&!armedN;hide('scope',!scope);hide('vignette',scope);hide('cross',!live||blindLeft>.6||!!armedN);hide('reticleText',!live||!!armedN);if(!live||!armedN)hide('throwAim',true);let action='';const v=pred??me;
 if(live){const dist=a=>Math.hypot(a.x-v.x,a.y-v.y,a.z-v.z);const friend=state.players.find(q=>q.id!==me.id&&q.team===me.team&&q.down&&!q.dead&&dist(q)<2.45);const pad=view.world.pads.filter(a=>dist(a)<2.45).sort((a,b)=>dist(a)-dist(b))[0];
  action=friend?`救援 ${friend.name}`:pad?pad.label:view.world.parts.some(b=>b.move==='cart'&&Math.abs(b.y-.66-v.y)<1&&Math.hypot((state.m.carts?.[b.id]??b.baseX)-v.x,b.z-v.z)<2.2)?'推移钢盾车':'';
  const d=aim(look.yaw,look.pitch),o={x:v.x,y:v.y+STANCES[v.stance]-.11,z:v.z};const {obstruction,max,tar}=scanAim(o,d);if(!action&&obstruction.part?.cable&&obstruction.t<3)action=touchMode?'用短刀切断闸门缆绳':`${keyName(settings.keys.w2)} 切断闸门缆绳`;
  const range=WEAPONS[me.weapon].range,friendly=tar?.team===me.team;
  const mode=me.reload?'reload':friendly?'friendly':tar&&max<=range?'target':tar||obstruction.part&&max>range?'far':obstruction.part?'cover':'idle';
  const crossEl=$('cross'),rtEl=$('reticleText');
  crossEl.dataset.mode=mode;crossEl.classList.toggle('ads',i.ads);crossEl.classList.toggle('scopeCross',scope);rtEl.dataset.mode=mode;
  fiSet(fiRole('cross'),scope?'scope':{idle:'crosshair',friendly:'blue',target:'hit',far:'warning',cover:'cover',reload:'reload'}[mode]||'crosshair');
  set('reticleText',`${i.ads?'瞄准':'腰射'} · ${me.reload?'换弹中':friendly?'友军':tar?(max<=range?`目标 ${max.toFixed(1)} 米`:`超射程 ${max.toFixed(1)} 米`):obstruction.part?(max>range?`超射程 · ${range} 米`:`遮挡 ${max.toFixed(1)} 米`):`射程 ${range} 米`}`);
  hide('target',!tar);if(tar){set('targetName',tar.name);fiSet(fiRole('target'),tar.team??'monster');$('target').dataset.team=tar.team??'monster';bar('targetHp',tar.health??tar.hp,tar.max);}
 }else{hide('target',true);if(me.down)action='等待同队玩家救援';else if(me.dead&&!state.retry)action=me.pvpRespawn?'即将在本队检查点重生':'队友还在战斗，过关后重新加入';}
 hide('prompt',!action);const pkey=`${touchMode}|${action}|${settings.keys.use}`;if(action&&$('prompt').dataset.last!==pkey){const g=$('prompt'),kbd=document.createElement('kbd');kbd.textContent=live&&!action.includes('缆绳')&&!touchMode?keyName(settings.keys.use):'';g.dataset.last=pkey;g.replaceChildren(kbd,document.createTextNode(action));const ai=fiIcon('interact','fi-sm fi-cyan');if(ai)g.prepend(ai);}
 drawMinimap();if(menuTab==='intel'&&!$('menu').hidden)drawBigMap();
}
const touchUI=$('touchUI'),touchLookEl=$('touchLook'),joyZone=$('joyZone'),joyEl=$('joy'),joyKnob=$('joyKnob'),touchBtnsEl=$('touchBtns');
function forcedLandscape(){return document.body?.classList.contains('forceLandscape')??false;}
function layW(){return forcedLandscape()?innerHeight:innerWidth;}
function layH(){return forcedLandscape()?innerWidth:innerHeight;}
function pointerPos(e){return forcedLandscape()?{x:e.clientY,y:innerWidth-e.clientX}:{x:e.clientX,y:e.clientY};}
function touchBaseScale(){const W=layW(),H=layH();return W>900&&H>600?1.1:W<=520&&H>W?.85:1;}
function applyTouchScale(){
 if(!document.body)return;
 document.body.style.setProperty('--ts',(touchBaseScale()*(settings.touchScale??1)).toFixed(3));
 for(const el of [$('touchScale'),$('editScale')])if(el&&document.activeElement!==el)el.value=String(settings.touchScale??1);
 const out=$('touchScaleVal');if(out)out.textContent=`${Math.round((settings.touchScale??1)*100)}%`;
 applyTouchLayout();
}
for(const el of [$('touchScale'),$('editScale')])if(el)el.oninput=()=>{settings.touchScale=Number(el.value);save();applyTouchScale();};
function syncTouch(){touchUI.hidden=!(touchMode&&((!!state&&$('menu').hidden&&$('capture').hidden&&$('finish').hidden&&$('gm').hidden)||editing));if(!touchUI.hidden)applyTouchScale();}
let touchLayoutKey='';
function applyTouchLayout(){
 if(!touchBtnsEl)return;
 const VW=layW(),VH=layH(),key=`${VW}x${VH}|${settings.touchScale??1}|${touchUI.hidden?1:0}|${JSON.stringify(settings.touchLayout??{})}`;
 if(key===touchLayoutKey)return;touchLayoutKey=key;
 const btns=[...touchBtnsEl.querySelectorAll('.tbtn[data-touch]')],items=btns.map(b=>({b,w:b.offsetWidth||50,h:b.offsetHeight||44}));
 for(const {b,w,h} of items){
  const p=settings.touchLayout?.[b.dataset.touch];
  if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)){
   const l=clamp(p.x*VW-w/2,4,Math.max(4,VW-w-4)),t=clamp(p.y*VH-h/2,4,Math.max(4,VH-h-4));
   b.style.left=`${l.toFixed(1)}px`;b.style.top=`${t.toFixed(1)}px`;b.style.right='auto';b.style.bottom='auto';
  }else{b.style.left='';b.style.top='';b.style.right='';b.style.bottom='';}
 }
}
function syncTouchBtns(){if(!heldTouch.size)for(const b of touchBtnsEl.querySelectorAll('.tbtn.down'))b.classList.remove('down');for(const k of ['crouch','prone','ads']){const b=touchBtnsEl?.querySelector(`[data-touch=${k}]`);if(b)b.classList.toggle('on',!!touchInput[k]);}const ab=touchBtnsEl?.querySelector('[data-touch=ads]');if(ab)ab.textContent=touchInput.ads?'关镜':'瞄准';}
function joyReset(){joy.x=0;joy.z=0;joy.mag=0;joy.sprint=false;joy.id=null;if(joyEl){joyEl.classList.remove('active');joyEl.style.left='';joyEl.style.top='';joyKnob.style.transform='';}}
function joyUpdate(e){const R=joy.r,p=pointerPos(e);let dx=p.x-joy.cx,dy=p.y-joy.cy;const len=Math.hypot(dx,dy);if(len>R){dx*=R/len;dy*=R/len;}if(joyKnob)joyKnob.style.transform=`translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;const nx=dx/R,ny=dy/R,mag=Math.min(1,Math.hypot(nx,ny)),dead=.18;joy.mag=mag;if(mag<dead){joy.x=0;joy.z=0;joy.sprint=false;return;}const m=(mag-dead)/(1-dead),s=Math.min(1,m/.8);joy.x=nx/mag*s;joy.z=-ny/mag*s;joy.sprint=m>=.86;}
function touchTap(k){
 if(k==='menu'){if(!editing){sound('ui');openMenu('pause');}return;}
 if(k==='map'){if(!editing){sound('ui');openMenu('intel');}return;}
 if(k==='talent'){if(!editing){sound('ui');openMenu('talent');}return;}
 if(k==='view'){if(!canPlay())return;third=!third;toast(third?'第三人称':'第一人称');sound('ui');return;}
 if(!canPlay())return;
 if(k==='shoulder'){shoulder*=-1;sound('ui');return;}
 if(k==='unstuck'){clearInput();act('unstuck');return;}
 if(k==='crouch'){touchInput.crouch=!touchInput.crouch;if(touchInput.crouch)touchInput.prone=false;syncTouchBtns();return;}
 if(k==='prone'){touchInput.prone=!touchInput.prone;if(touchInput.prone)touchInput.crouch=false;syncTouchBtns();return;}
 if(k==='jump'){sound('jump');act('jump');return;}
 if(k==='slide'){touchInput.crouch=false;touchInput.prone=false;syncTouchBtns();sendInput();sound('slide');act('slide');return;}
 if(k==='heal'){if(me&&me.kit>0&&me.health<me.max)sound('heal');act('heal');return;}
 if(k==='reload'||k==='use'){act(k);return;}
 if(k==='weapon'){sound('switch');act('weapon',((me?.weapon??0)+1)%3);return;}
 if(k==='cancel'){cancelThrow();return;}
 if(k==='nade'||k==='molotov'||k==='flash'){sound('ui');act('throwable',NADES.findIndex(n=>n.kind===(k==='nade'?'frag':k==='molotov'?'fire':k)));return;}
}
function touchHeldEnd(e){const k=heldTouch.get(e.pointerId);if(!k)return;heldTouch.delete(e.pointerId);if([...heldTouch.values()].includes(k))return;if(k==='fire')touchInput.fire=false;const b=touchBtnsEl.querySelector(`[data-touch=${k}]`);if(b)b.classList.remove('down');}
function beginLook(e){const p=pointerPos(e);lookPtrs.set(e.pointerId,{x:p.x,y:p.y,startX:p.x,startY:p.y,moved:false});}
function moveLook(e){
 const p=lookPtrs.get(e.pointerId);if(!p)return;lastTouchAt=performance.now();const q=pointerPos(e);
 if(!p.moved){
  if(Math.hypot(q.x-p.startX,q.y-p.startY)<2.5)return;
  p.moved=true;p.x=q.x;p.y=q.y;return;
 }
 const dx=q.x-p.x,dy=q.y-p.y;p.x=q.x;p.y=q.y;if(!dx&&!dy)return;
 const a=input().ads?.59:1,s=settings.sensitivity*.0095*a;
 look.yaw=(look.yaw-dx*s)%(2*Math.PI);look.pitch=clamp(look.pitch-dy*s,-1.49,1.49);
}
function endLook(e){if(!lookPtrs.delete(e.pointerId))return;lastTouchAt=performance.now();}
if(touchUI){
 touchUI.addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault();},{passive:false});
 joyZone.addEventListener('pointerdown',e=>{
  if(!touchMode||joy.id!==null||!canPlay())return;e.preventDefault();lastTouchAt=performance.now();
  const p=pointerPos(e),size=joyEl.offsetWidth||124,half=size/2,R=half*52/62,zx=joyZone.offsetLeft,zy=joyZone.offsetTop,zw=joyZone.offsetWidth,zh=joyZone.offsetHeight;
  const lx=clamp(p.x-zx,half,Math.max(half,zw-half)),ly=clamp(p.y-zy,half,Math.max(half,zh-half));
  joy.id=e.pointerId;joy.r=R;joy.cx=zx+lx;joy.cy=zy+ly;
  joyEl.style.left=`${lx-half}px`;joyEl.style.top=`${ly-half}px`;joyEl.classList.add('active');
  try{joyZone.setPointerCapture(e.pointerId);}catch{}
  joyUpdate(e);
 });
 joyZone.addEventListener('pointermove',e=>{if(e.pointerId!==joy.id)return;e.preventDefault();lastTouchAt=performance.now();joyUpdate(e);});
 const joyEnd=e=>{if(e.pointerId!==joy.id)return;lastTouchAt=performance.now();joyReset();};
 joyZone.addEventListener('pointerup',joyEnd);joyZone.addEventListener('pointercancel',joyEnd);joyZone.addEventListener('lostpointercapture',joyEnd);
 touchBtnsEl.addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-touch]');if(!b||!touchMode)return;e.preventDefault();e.stopPropagation();lastTouchAt=performance.now();
  if(editing){
   const p=pointerPos(e);dragBtn=b;dragPtr=e.pointerId;dragOX=p.x-b.offsetLeft;dragOY=p.y-b.offsetTop;
   b.style.left=`${b.offsetLeft}px`;b.style.top=`${b.offsetTop}px`;b.style.right='auto';b.style.bottom='auto';b.classList.add('dragging');
   try{b.setPointerCapture(e.pointerId);}catch{}
   return;
  }
  const k=b.dataset.touch;
  if(k==='menu'||k==='map'||k==='talent'){touchTap(k);return;}
  if(!canPlay())return;
  if(k==='fire'){heldTouch.set(e.pointerId,k);try{b.setPointerCapture(e.pointerId);}catch{}b.classList.add('down');touchInput.fire=true;beginLook(e);return;}
  if(k==='ads'){touchInput.ads=!touchInput.ads;syncTouchBtns();sendInput();sound('ui');return;}
  touchTap(k);
 });
 touchBtnsEl.addEventListener('pointermove',e=>{
  if(!editing||!dragBtn||e.pointerId!==dragPtr)return;e.preventDefault();
  const w=dragBtn.offsetWidth,h=dragBtn.offsetHeight,p=pointerPos(e),W=layW(),H=layH();
  const l=clamp(p.x-dragOX,4,Math.max(4,W-w-4)),t=clamp(p.y-dragOY,4,Math.max(4,H-h-4));
  dragBtn.style.left=`${l.toFixed(1)}px`;dragBtn.style.top=`${t.toFixed(1)}px`;
 });
 function finishDrag(e){
  if(!editing||!dragBtn||e.pointerId!==dragPtr)return;
  const b=dragBtn;b.classList.remove('dragging');
  const W=layW(),H=layH();
  settings.touchLayout??={};settings.touchLayout[b.dataset.touch]={x:Number(((b.offsetLeft+b.offsetWidth/2)/W).toFixed(4)),y:Number(((b.offsetTop+b.offsetHeight/2)/H).toFixed(4))};
  save();dragBtn=null;dragPtr=null;
 }
 const onBtnEnd=e=>{finishDrag(e);touchHeldEnd(e);};
 touchBtnsEl.addEventListener('pointerup',onBtnEnd);touchBtnsEl.addEventListener('pointercancel',onBtnEnd);touchBtnsEl.addEventListener('lostpointercapture',onBtnEnd);
 touchBtnsEl.addEventListener('contextmenu',e=>e.preventDefault());
 touchLookEl.addEventListener('pointerdown',e=>{
  if(!touchMode||editing||!canPlay())return;e.preventDefault();lastTouchAt=performance.now();
  beginLook(e);
  try{touchLookEl.setPointerCapture(e.pointerId);}catch{}
 });
 window.addEventListener('pointermove',e=>{
  if(!lookPtrs.has(e.pointerId)||editing||!canPlay())return;
  e.preventDefault();moveLook(e);
 },{passive:false,capture:true});
 window.addEventListener('pointerup',e=>endLook(e),true);window.addEventListener('pointercancel',e=>endLook(e),true);
}
function startEditTouch(){
 if(!touchMode)return;
 if(state&&online){set('keyFeedback','联机战斗中无法调整触屏键位，请在主界面或单人暂停时编辑。');return;}
 editing=true;dragBtn=null;dragPtr=null;listening='';hide('menu',true);hide('editBar',false);document.body.classList.add('editTouch');syncTouch();
}
function stopEditTouch(){
 editing=false;dragBtn=null;dragPtr=null;document.body.classList.remove('editTouch');hide('editBar',true);syncTouch();openMenu('settings');
}
const resetTouchLayout=()=>{settings.touchLayout={};settings.touchScale=1;save();applyTouchScale();set('keyFeedback','已恢复默认触屏键位与按键大小。');};
$('editTouch').onclick=startEditTouch;$('editDone').onclick=stopEditTouch;$('editReset').onclick=resetTouchLayout;$('resetTouch').onclick=resetTouchLayout;
function isPortrait(){return innerHeight>innerWidth;}
let forcedKey='',layoutKey='';
function applyForcedLandscape(on){
 const body=document.body;if(!body)return;
 const key=on?`${innerWidth}x${innerHeight}`:'off';
 if(forcedKey===key)return;forcedKey=key;
 if(on){
  const vw=innerWidth,vh=innerHeight;
  body.style.position='fixed';body.style.left='0';body.style.top='0';body.style.width=`${vh}px`;body.style.height=`${vw}px`;body.style.transformOrigin='0 0';body.style.transform=`translate(${vw}px,0) rotate(90deg)`;
  body.classList.add('forceLandscape');
 }else{
  body.style.position='';body.style.left='';body.style.top='';body.style.width='';body.style.height='';body.style.transformOrigin='';body.style.transform='';
  body.classList.remove('forceLandscape');
 }
}
function applyLayoutMetrics(){
 const body=document.body;if(!body)return;
 const W=layW(),H=layH(),key=`${W}x${H}`;
 if(layoutKey===key)return;layoutKey=key;
 body.style.setProperty('--lw1',`${(W/100).toFixed(2)}px`);
 body.style.setProperty('--lh1',`${(H/100).toFixed(2)}px`);
 body.classList.toggle('layShort',H<=540);
 body.classList.toggle('layNarrow',W<=820);
 body.classList.toggle('layWide',W>=900&&H>=600);
}
function syncRotate(){
 applyForcedLandscape(!!touchMode&&isPortrait());
 applyLayoutMetrics();
 applyTouchLayout();
}
let fsAttemptAt=-1e9;
async function enterLandscape(){
 if(!touchMode)return;
 const root=document.documentElement,now=performance.now();
 if(!document.fullscreenElement&&root.requestFullscreen&&now-fsAttemptAt>1500){
  fsAttemptAt=now;
  try{await root.requestFullscreen({navigationUI:'hide'});}catch{try{await root.requestFullscreen();}catch{}}
  if(!document.fullscreenElement)try{const p=screen.orientation?.lock?.('landscape');if(p&&typeof p.catch==='function')await p.catch(()=>{});}catch{}
 }
 syncRotate();
}
window.addEventListener('pointerdown',()=>{if(touchMode&&state&&!document.fullscreenElement&&document.documentElement.requestFullscreen)enterLandscape();},{capture:true,passive:true});
document.addEventListener('fullscreenchange',()=>{if(touchMode&&document.fullscreenElement){try{const p=screen.orientation?.lock?.('landscape');p?.catch?.(()=>{});}catch{}}syncRotate();});
function handleViewportChange(){syncRotate();applyTouchScale();}
window.addEventListener('resize',handleViewportChange);window.addEventListener('orientationchange',handleViewportChange);
try{screen.orientation?.addEventListener?.('change',handleViewportChange);}catch{}
function applyTouchMode(){
 document.body.classList.toggle('touch',touchMode);
 const foot=document.querySelector('.lobbyFoot span');if(foot&&touchMode)foot.textContent='支持手机 / 平板横屏触屏 · 触屏键位可自定义';
 const sl=$('sensitivity')?.parentElement;if(sl?.firstChild?.nodeType===3)sl.firstChild.textContent=touchMode?'瞄准灵敏度 ':'鼠标灵敏度 ';
 const al=$('adsModeLabel');if(al)al.textContent=touchMode?'开镜（触屏点按切换）':'开镜';
 hide('touchLayoutBox',!touchMode);
 syncMapMetrics();
 syncRotate();
 if(touchMode)applyTouchScale();
 if(state)set('captureText',captureCopy());
 syncTouch();
}
if(touchMode)applyTouchMode();else applyLayoutMetrics();
window.addEventListener('touchstart',()=>{lastTouchAt=performance.now();if(!touchMode){touchMode=true;applyTouchMode();}},{passive:true,capture:true});
document.addEventListener('gesturestart',e=>e.preventDefault());
let stepAcc=0,lastFootY=0,footReady=false;
function stepMaterial(){
 if(!state)return 'concrete';
 // 单挑沿用原有两图语义；战役优先读五十关元数据的 mat，未知值退回旧 style 推断。
 if(state.mode==='duel')return activeMap(state).style==='relay'?'metal':'sand';
 const mat=STAGES[state.stage]?.mat;if(MAT_KEYS.includes(mat))return mat;
 const style=STAGES[state.stage]?.style;
 return style==='water'?'water':style==='forge'||style==='core'||style==='mirror'?'metal':'concrete';
}
// 其他玩家与怪物的脚步：客户端从快照位移累计步距触发，不走事件通道（事件缓冲只保留 24 条，会被战斗事件挤掉）
const stepTrack=new Map();
function remoteFootsteps(s){
 if(!state||s.paused||!canPlay()){stepTrack.clear();return;}
 const mat=stepMaterial(),listener=pred??me,yaw=look.yaw,now=performance.now(),seen=new Set();
 const tick=(key,x,y,z,stride,loud,extra)=>{
  if(!Number.isFinite(x)||!Number.isFinite(z))return;
  seen.add(key);
  let t=stepTrack.get(key);
  if(!t){stepTrack.set(key,{x,z,acc:Math.random()*stride*.4,t:now});return;}
  const d=Math.hypot(x-t.x,z-t.z),dt=Math.max(.016,(now-t.t)/1000);t.x=x;t.z=z;t.t=now;
  if(d>2.2||d<.008){t.acc=0;return;}
  const speed=d/dt;if(speed<.35)return;
  const st=speed>5.2?stride*1.45:stride; // 冲刺/突进时步幅拉大，步频保持正常
  t.acc+=d;
  if(t.acc>=st){t.acc=0;sound('step',{mat,loud,pos:{x,y,z},listener,yaw,...extra});}
 };
 for(const p of s.players||[]){
  if(p.id===s.you||p.dead||p.down)continue;
  const st=p.stance||'stand';if(st==='prone'||st==='slide')continue;
  const crouch=st==='crouch';
  tick('p'+p.id,p.x,p.y,p.z,crouch?.95:1.3,crouch?.32:.6);
 }
 for(const m of s.mob||[]){
  if(m.kind==='cloneDecoy')continue;
  const k=m.kind;
  tick('m'+m.id,m.x,m.y,m.z,k==='crawler'?.7:k==='boss'?2.4:1.45,k==='crawler'?.5:k==='boss'?1.3:.78,{kind:k});
 }
 for(const k of stepTrack.keys())if(!seen.has(k))stepTrack.delete(k);
}
function footstepTick(dt,i){
 if(!state||!me||!canPlay()||state.paused){stepAcc=0;return;}
 const v=pred??me,stance=v.stance||'stand';
 if(stance==='slide'||stance==='prone'){stepAcc=0;return;}
 const moving=Math.abs(i.x)+Math.abs(i.z)>.2,interval=stance==='crouch'?.56:i.sprint?.32:.44;
 if(moving){stepAcc+=dt;if(stepAcc>=interval){stepAcc=0;sound('step',{mat:stepMaterial(),loud:stance==='crouch'?.5:i.sprint?1.15:.8});}}
 else stepAcc=Math.min(stepAcc,interval*.6);
 if(footReady){const drop=lastFootY-v.y;if(drop>.14&&drop<1.2)sound('land');}
 footReady=true;lastFootY=v.y;
}
let fpsFrames=0,fpsTime=0;
function frame(now){requestAnimationFrame(frame);const dt=clamp((now-lastFrame)/1000,.001,.05);lastFrame=now;let i=input();
 fpsFrames++;fpsTime+=dt;if(fpsTime>=.5){const f=Math.round(fpsFrames/fpsTime);fpsFrames=0;fpsTime=0;const el=$('fps');if(el){el.textContent=`FPS ${f}`;el.classList.toggle('low',f<28);}
  const combat=state&&(state.ev||[]).some(e=>['shot','enemyShot','hurt','boom','swing'].includes(e.type));
  audio.setIntensity(Math.min(1,(state?.boss?.7:(state?.elites??0)*.07)+(combat?.4:0)+Math.min(.3,((state?.mob?.length)||0)*.025)));}
 if(state){
  audio.setListener(pred??me,look.yaw);
  if(local){timeAcc+=dt;let updated=false;while(timeAcc>=1/60){sendInput(i);tick(local,1/60);timeAcc-=1/60;updated=true;}if(updated)receive(snapshot(local,'solo'));}
  else{if(now>=sendAt){sendAt=now+36;sendInput(i);}
   if(pred&&canPlay()&&!state.paused){pred.yaw=look.yaw;locomotion(pred,{...i,jump:pending.jump,slide:pending.slide},dt,view.world,state.m,state.destroyed);delete pending.jump;delete pending.slide;}}
  footstepTick(dt,i);
 }
 let arc=null;
 if(state&&me?.armed&&view?.world){
  const def=NADES[me.armed.i],v=pred??me,st=me.stance||'stand',a=aim(look.yaw,look.pitch),sp=def.speed,ey=v.y+STANCES[st]-.11,o={x:v.x+a.x*.4,y:ey+a.y*.4-.08,z:v.z+a.z*.4},fuse=Math.max(0,me.armed.fuseAt-state.time);
  arc=predictThrow(view.world,state.m,state.destroyed,o,{x:a.x*sp,y:a.y*sp+def.up,z:a.z*sp},fuse,def.kind,def);
  arc.i=me.armed.i;const gy=support(view.world,state.m,state.destroyed,arc.explode.x,arc.explode.z,arc.explode.y+.6);arc.groundY=gy;
 }
 lastArc=arc;
 view?.render(state,me,look,{pred:online?pred:null,third,shoulder,ads:i.ads,sprint:i.sprint,moving:i.x||i.z,moveX:i.x,moveZ:i.z,arc},dt,now);
 lookWatch();
 if(now>=hudAt){hudAt=now+74;hud(i,now);}
}
requestAnimationFrame(frame);
