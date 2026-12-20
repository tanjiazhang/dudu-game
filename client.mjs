import {View} from './render.mjs?v=2026.12.20.1341';
import {CHARACTER_STYLE_LABELS,DEFAULT_CHARACTER_STYLE,resolveCharacterStyle} from './characters.mjs?v=2026.12.20.1153';
import {AudioEngine} from './audio.mjs';
import {STAGES,WEAPONS,STANCES,TEAMS,DUEL_MAPS,DEFAULT_DUEL_MAP,duelMapId,mapKey,aim,rayBox,rayWorld,clamp,locomotion,partActive,partPosition,playerHit} from './world.mjs?v=2026.12.20.1341';
import {addPlayer,makeRoom,command,tick,snapshot,TALENTS,DUEL} from './game.mjs?v=2026.12.20.1154';
const $=id=>document.getElementById(id),set=(id,v)=>{const o=$(id);if(o.textContent!==String(v))o.textContent=v;},hide=(id,v)=>$(id).hidden=v;
const defs={forward:['前进','KeyW'],back:['后退','KeyS'],left:['左移','KeyA'],right:['右移','KeyD'],jump:['跳跃','Space'],sprint:['冲刺','ShiftLeft'],crouch:['蹲伏','KeyC'],slide:['滑铲','KeyX'],prone:['趴下','KeyZ'],unstuck:['脱困','KeyK'],use:['交互／救援','KeyF'],heal:['使用医疗包','KeyH'],reload:['换弹','KeyR'],view:['切换视角','KeyV'],shoulder:['切换肩位','KeyQ'],pause:['暂停菜单','Escape'],talent:['升级面板','Tab'],intel:['地图','KeyM'],w0:['手枪','Digit1'],w1:['狙击枪','Digit2'],w2:['刀','Digit3'],cycle:['切换下一把武器','KeyG'],fire:['射击／挥刀','Mouse0'],ads:['瞄准','Mouse2']};
const initial=()=>Object.fromEntries(Object.entries(defs).map(([k,v])=>[k,v[1]]));
const defaults={keys:initial(),touchLayout:{},touchScale:1,sensitivity:.45,quality:'low',characterStyle:DEFAULT_CHARACTER_STYLE,sprintMode:'hold',crouchMode:'hold',adsMode:'hold',volume:.45,showFps:true};
const store={get(k){try{return localStorage.getItem(k);}catch{return null;}},put(k,v){try{localStorage.setItem(k,v);}catch{}}};
let settings;try{const v2=store.get('faultline-settings-v2'),s=JSON.parse(v2||store.get('faultline-settings')||'{}');if(!v2){delete s.quality;delete s.sensitivity;}settings={...defaults,...s,keys:{...initial(),...s.keys},touchLayout:{...(s.touchLayout||{})}};if(!v2){for(const k of Object.keys(defs))if(k!=='slide'&&settings.keys[k]==='KeyX')settings.keys[k]=['AltLeft','KeyB','KeyN','KeyJ'].find(v=>!Object.values(settings.keys).includes(v))??settings.keys[k];settings.keys.slide='KeyX';}}catch{settings={...defaults,keys:initial(),touchLayout:{}};}
function save(){store.put('faultline-settings-v2',JSON.stringify(settings));}
const BUILD='2026.12.20.1341';{const b=$('build');if(b)b.textContent=`版本 v${BUILD}`;}
function keyName(k){if(!k)return '—';return ({Space:'空格',ShiftLeft:'左 Shift',ShiftRight:'右 Shift',ControlLeft:'左 Ctrl',ControlRight:'右 Ctrl',Escape:'Esc',Mouse0:'鼠标左键',Mouse1:'鼠标中键',Mouse2:'鼠标右键',Mouse3:'鼠标侧键 1',Mouse4:'鼠标侧键 2'}[k]??k.replace(/^Key|^Digit/,''));}
let view=null;try{view=new View($('world'));view.quality(settings.quality);}catch(e){console.error(e);status('此浏览器无法创建 WebGL 2 场景，请启用硬件加速或使用支持 WebGL 2 的桌面浏览器。',true);for(const b of ['solo','create'])$(b).disabled=true;$('joinForm').querySelector('button').disabled=true;}
function status(s,error=false){set('lobbyStatus',s);$('lobbyStatus').classList.toggle('error',error);}
const Chapter=$('chapters');for(const [i,c] of STAGES.entries()){const e=document.createElement('div');e.className='chapter';for(const [tag,v] of [['b',String(i+1).padStart(2,'0')],['span',c.name],['small',c.sub]]){const x=document.createElement(tag);x.textContent=v;e.append(x);}Chapter.append(e);}
let accountName=null;
$('account').value=store.get('faultline-nick')||'';
function applyAccount(name){accountName=name||null;hide('loginForm',!!accountName);hide('roomActions',!accountName);set('accountLabel',accountName?`已登录 · ${accountName}`:'');status(accountName?'选择队伍后即可创建或加入房间。':'先登录账号，再开始游戏。');if(accountName)refreshRooms();}
async function login(payload){const res=await fetch('./session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),data=await res.json();if(!res.ok)throw Error(data.error);return data.name;}
fetch('./session').then(r=>r.json()).then(x=>{if(!accountName)applyAccount(x.name);}).catch(()=>status('登录服务未连接，请确认游戏服务器已启动。',true));
$('loginForm').onsubmit=async e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button');btn.disabled=true;try{const name=await login({name:$('account').value});store.put('faultline-nick',name);applyAccount(name);}catch(e){status(e.message||'登录失败，请重试',true);}finally{btn.disabled=false;}};
$('logout').onclick=async()=>{stopReconnect();try{await login({logout:true});applyAccount(null);$('account').focus();}catch{status('退出失败，请重试。',true);}};
const invited=new URLSearchParams(location.search).get('room');if(invited)$('code').value=invited.slice(0,6).toUpperCase();
let local=null,socket=null,state=null,me=null,online=false,connecting=false,lastEvent=0,lastStage=null,lastFrame=performance.now(),timeAcc=0,sendAt=0,hudAt=0,seq=0,menuTab='',listening='',third=false,shoulder=1,look={yaw:0,pitch:0},lookInitialized=false,pred=null,lastAuthor=null,lastRecon=0,freeLook=false,lockWanted=false,lockPending=false,lockFails=0,lockRetry=0,lockWatch=0,lockReq=0,toastUntil=0,hitUntil=0,flashUntil=0,finishMode='',aimHold=false,altHeld=false;
const audio=new AudioEngine();
const pressed=new Set(),toggled={sprint:false,crouch:false,prone:false,ads:false},pending={};
const canvas=$('world');
const coarse=typeof matchMedia==='function'&&(matchMedia('(pointer:coarse)').matches||(navigator.maxTouchPoints>0&&!matchMedia('(any-pointer:fine)').matches));
let touchMode=!!coarse,lastTouchAt=-1e9,editing=false,dragBtn=null,dragPtr=null,dragOX=0,dragOY=0;
const touchInput={fire:false,ads:false,crouch:false,prone:false},joy={x:0,z:0,mag:0,sprint:false,id:null,cx:0,cy:0,r:52},heldTouch=new Map(),lookPtrs=new Map();
function canPlay(){return !!state&&!editing&&$('menu').hidden&&$('capture').hidden&&$('finish').hidden&&!me?.down&&!me?.dead&&(touchMode||document.pointerLockElement===canvas||freeLook);}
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
function enter(){hide('lobby',true);hide('hud',false);if($('menu').hidden&&$('finish').hidden)hide('capture',false);set('captureTitle',online?`行动房间 ${state.code}`:'进入战斗');set('captureText',captureCopy());syncTouch();}
$('solo').onclick=()=>{if(!view||!accountName)return;enterLandscape();stopReconnect();cancelConnection();online=false;local=makeRoom('单人训练',true);addPlayer(local,'solo',accountName);receive(snapshot(local,'solo'));audioBoot();lock();};
const modeChoice=$('modeChoice'),duelPick=$('duelMapChoice');
const createMode=()=>modeChoice.value==='duel'?'duel':'coop';
for(const [id,cfg] of Object.entries(DUEL_MAPS))duelPick.add(new Option(cfg.name,id,id===DEFAULT_DUEL_MAP,id===DEFAULT_DUEL_MAP));
function syncCreateMode(){
 const duel=createMode()==='duel',cfg=DUEL_MAPS[duelMapId(duelPick.value)];hide('duelMapRow',!duel);
 $('create').querySelector('small').textContent=duel?`1 对 1 · ${cfg.name}`:'1–4 人 · 支持双队对抗';
 set('duelMapHint',cfg.sub);
}
modeChoice.onchange=()=>{syncCreateMode();status(createMode()==='duel'?'单挑模式：创建者选地图和队伍，对手加入时选择另一队。':'选择队伍后即可创建或加入房间。');};
duelPick.onchange=syncCreateMode;syncCreateMode();
$('create').onclick=()=>{enterLandscape();connect('create');};$('joinForm').onsubmit=e=>{e.preventDefault();const code=$('code').value.trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(code)){status('请输入 6 位房间码。',true);return;}enterLandscape();connect('join',code);};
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
 ws.onopen=()=>{const m=reconnecting?{t:'join',code:reconnectCode,team:reconnectTeam||teamChoice()}:{t,code,team:teamChoice()};if(!reconnecting&&t==='create'){m.mode=createMode();if(m.mode==='duel')m.duelMap=duelMapId(duelPick.value);}ws.send(JSON.stringify(m));};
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
const roomListEl=$('roomList');let roomSig='',roomsBusy=false;
function roomTip(text){const p=document.createElement('p');p.className='muted roomEmpty';p.textContent=text;roomListEl.replaceChildren(p);}
function renderRooms(data){
 const rooms=Array.isArray(data?.rooms)?data.rooms:[],sig=JSON.stringify(rooms);if(sig===roomSig)return;roomSig=sig;
 if(!rooms.length){roomTip('暂无可加入房间，可创建一个新房间。');return;}
 roomListEl.replaceChildren();
 for(const r of rooms){
  const b=document.createElement('button');b.type='button';b.className='roomItem';b.setAttribute('role','listitem');
  const duel=r.mode==='duel',stage=duel?DUEL_MAPS[duelMapId(r.duelMap)].name:(STAGES[r.stage]?.name??`战区 ${(r.stage??0)+1}`);
  const code=document.createElement('strong'),info=document.createElement('span'),act=document.createElement('em');
  code.textContent=r.code;info.textContent=`${duel?'单挑':'常规'} · ${stage} · ${r.players}/${r.max} 人${r.paused?' · 已暂停':''}`;act.textContent=r.joinable?'加入':'已满';
  b.append(code,info,act);b.disabled=!r.joinable||!view;b.title=r.joinable?'点击直接加入房间':'房间已满';b.onclick=()=>joinRoom(r);roomListEl.append(b);
 }
}
async function refreshRooms(){
 if(roomsBusy||!accountName||state||document.hidden)return;roomsBusy=true;
 try{const res=await fetch('./rooms',{cache:'no-store'});if(!res.ok)throw Error();renderRooms(await res.json());}
 catch{roomSig='';if(!state&&accountName)roomTip('房间列表暂不可用，可直接输入房间码加入。');}
 finally{roomsBusy=false;}
}
function joinRoom(r){
 if(!r?.joinable||!view||!accountName||state||connecting)return;
 if(r.mode==='duel'){if((r.blue??0)>=1&&(r.red??0)<1)$('teamChoice').value='red';else if((r.red??0)>=1&&(r.blue??0)<1)$('teamChoice').value='blue';}
 $('code').value=r.code;enterLandscape();connect('join',r.code);
}
$('refreshRooms').onclick=()=>{roomSig='';refreshRooms();};
setInterval(()=>{if(accountName&&!state&&!connecting&&!document.hidden&&$('lobby').hidden===false&&$('menu').hidden)refreshRooms();},3000);
function leave(close=true){if(close){stopReconnect();cancelConnection();}releaseLock();local=null;state=null;me=null;online=false;lookInitialized=false;lastStage=null;lastEvent=0;lastAuthor=null;pred=null;freeLook=false;finishMode='';clearInput();for(const id of ['capture','menu','finish','hud'])hide(id,true);hide('lobby',false);hide('vignette',false);$('flash').classList.remove('on');status('支持键位自定义 · 第一 / 第三人称');if(view){view.setWorld(0);}syncTouch();roomSig='';refreshRooms();}
function shouldLock(){return !!state&&!touchMode&&lockWanted&&!freeLook&&!altHeld&&$('menu').hidden&&$('finish').hidden&&document.pointerLockElement!==canvas;}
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
 if(!state||!$('menu').hidden||!$('finish').hidden)return;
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
 if(!$('menu').hidden||!$('finish').hidden){lockPending=false;return;}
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
function menuUI(){if(!me||menuTab!=='pause')return;const duel=isDuel(),opp=duel?state.players.find(p=>p.id!==me.id&&p.team!==me.team):null;set('vote',me.vote?'取消暂停投票':'检查点暂停投票');set('menuInfo',online?`房间 ${state.code} · ${state.players.length}/${duel?2:4} 人 · ${duel?`单挑 · 对手阵亡 ${opp?.deaths??0}/${DUEL.deaths}`:state.paused?'已暂停':'运行中'}`:`${duel?DUEL_MAP.name:STAGES[state.stage].name} · ${duel?`阵亡 ${me.deaths??0}/${DUEL.deaths}`:`${state.elites}/5 精英已击破`}`);}
function keyUI(){const g=$('keybinds');g.replaceChildren();for(const [k,s] of Object.entries(defs)){const p=document.createElement('div'),l=document.createElement('span'),b=document.createElement('button');l.textContent=s[0];b.textContent=listening===k?'按键…':keyName(settings.keys[k]);b.classList.toggle('listening',listening===k);b.onclick=()=>{listening=k;set('keyFeedback','按任意键或一枚鼠标按键；若与其他操作冲突，将互换键位。');keyUI();};p.append(l,b);g.append(p);}controls();}
function bind(code){const a=listening;if(!a)return;if(code==='Escape'&&a!=='pause'){listening='';set('keyFeedback','已取消；Esc 始终保留为退出与暂停。');keyUI();return;}
 const b=Object.keys(defs).find(k=>k!==a&&settings.keys[k]===code);if(b)settings.keys[b]=settings.keys[a];settings.keys[a]=code;listening='';save();set('keyFeedback',b?`与「${defs[b][0]}」互换了键位。`:`「${defs[a][0]}」已绑定至 ${keyName(code)}。`);keyUI();}
for(const id of ['quality','sprintMode','crouchMode','adsMode','sensitivity','volume']){const el=$(id);el.value=settings[id];el.oninput=()=>{settings[id]=el.type==='range'?Number(el.value):el.value;if(id==='quality')view?.quality(settings.quality);if(id==='volume')audio.setVolume(settings.volume);save();};}
const fpsPick=$('showFps');
function applyFps(){settings.showFps=settings.showFps!==false;if(fpsPick)fpsPick.value=settings.showFps?'on':'off';const el=$('fps');if(el)el.hidden=!settings.showFps;}
if(fpsPick)fpsPick.onchange=()=>{settings.showFps=fpsPick.value==='on';save();applyFps();};applyFps();
const stylePick=$('characterStyle');
function applyCharacterStyle(){
 const style=resolveCharacterStyle(settings.characterStyle,settings.characterStyleExplicit===true);
 settings.characterStyle=style;stylePick.value=style;
 const hint=$('characterStyleHint');
 if(!view){set('characterStyleHint','当前设备未启动 3D 渲染，风格将在可以进入游戏时生效。');return;}
 view.characterStyle(style,(progress,active)=>{if(settings.characterStyle!==style)return;hint.dataset.activeStyle=active;set('characterStyleHint',progress||`当前外观：${CHARACTER_STYLE_LABELS[active]}。第一人称看手套，第三人称看全身。`);});
}
stylePick.onchange=()=>{settings.characterStyleExplicit=true;settings.characterStyle=stylePick.value;applyCharacterStyle();save();};applyCharacterStyle();
$('resetKeys').onclick=()=>{settings.keys=initial();listening='';save();keyUI();set('keyFeedback','已恢复默认键位。');};
function talentUI(){if(!me||menuTab!=='talent')return;const sig=[me.points,me.level,...me.build,state.paused].join();if($('talents').dataset.sig===sig)return;$('talents').dataset.sig=sig;set('talentInfo',`等级 ${me.level} · 可分配天赋点 ${me.points} · 击败怪物获得经验。`);const g=$('talents');g.replaceChildren();const text=['滑铲拔枪恢复更快；滑铲挥刀增伤。','命中头部或核心时，弱点伤害更高。','生命上限 +3、护甲上限 +7，并提升血包回复。'];for(let i=0;i<3;i++){const b=document.createElement('button'),s=document.createElement('strong'),p=document.createElement('small');s.textContent=`${TALENTS[i]} · ${me.build[i]}`;p.textContent=text[i];b.append(s,p);b.disabled=!me.points;b.onclick=()=>{if(local?.paused){act('pause');act('talent',i);act('pause');receive(snapshot(local,'solo'));}else act('talent',i);};g.append(b);}}
$('respec').onclick=()=>{if(local?.paused){act('pause');act('respec');act('pause');receive(snapshot(local,'solo'));}else act('respec');};
function intelUI(){if(!state)return;const duel=isDuel(),s=activeMap(state);set('intelGoal',s.goal);const g=$('intelList');g.replaceChildren();for(const [n,,d] of s.elites){const row=document.createElement('div'),a=document.createElement('strong'),b=document.createElement('span');a.textContent=n;b.textContent=d;row.append(a,b);g.append(row);}set('intelRoute',duel?`战场布局：${s.route} 每 60 秒随机空投医疗包与护甲。`:`地下：${s.floors[0]}　地面：${s.floors[1]}　上层：${s.floors[2]}。两侧楼梯连接楼层，出口位于上层北侧。`);drawBigMap();}
function controls(){const k=settings.keys;set('controls',`${keyName(k.slide)} 滑铲　${keyName(k.unstuck)} 脱困　${keyName(k.view)} 视角　${keyName(k.intel)} 地图　${keyName(k.talent)} 升级`);}
function sendInput(i=input()){transmit({t:'input',...i,yaw:look.yaw,pitch:look.pitch,seq:++seq});}
function engage(k){if(editing){if(k==='pause')stopEditTouch();return;}if(k==='pause'){if(state||!$('menu').hidden){if($('menu').hidden)openMenu('pause');else closeMenu();}return;}if(!canPlay())return;
 if(k==='talent'||k==='intel'){sound('ui');openMenu(k);return;}if(k==='view'){third=!third;toast(third?'第三人称':'第一人称');sound('ui');return;}if(k==='shoulder'){shoulder*=-1;sound('ui');return;}
 if(k==='prone'){toggled.prone=!toggled.prone;toggled.crouch=false;return;}if(k==='sprint'&&settings.sprintMode==='toggle'){toggled.sprint=!toggled.sprint;return;}
 if(k==='crouch'){toggled.prone=false;if(settings.crouchMode==='toggle')toggled.crouch=!toggled.crouch;return;}
 if(k==='slide'){toggled.prone=false;toggled.crouch=false;sendInput();sound('slide');act('slide');return;}
 if(k==='unstuck'){clearInput();act('unstuck');return;}
 if(k==='ads'&&(touchMode||settings.adsMode==='toggle')){toggled.ads=!toggled.ads;return;}if(k==='fire'){sendInput();return;}
 if(k.startsWith('w')&&k.length===2){sound('switch');act('weapon',Number(k[1]));}else if(k==='cycle'){sound('switch');act('weapon',((me?.weapon??0)+1)%3);}else if(k==='jump'){sound('jump');act('jump');}else if(k==='heal'){if(me&&me.kit>0&&me.health<me.max)sound('heal');act('heal');}else if(['use','reload'].includes(k))act(k);
}
const keyAction=code=>Object.keys(defs).find(k=>settings.keys[k]===code);
window.addEventListener('keydown',e=>{if(e.code!=='F10')return;e.preventDefault();const text=JSON.stringify(window.__lookReport());(navigator.clipboard?.writeText(text)||Promise.reject()).then(()=>toast('诊断已复制（异常 '+text.length+' 字节），粘贴给 WorkBuddy'),()=>{window.__lookText=text;toast('复制失败，诊断已存到 window.__lookText');});},true);
document.addEventListener('keydown',e=>{if(listening){e.preventDefault();if(!e.repeat)bind(e.code);return;}if(editing){if(!e.repeat&&e.code==='Escape'){e.preventDefault();stopEditTouch();}return;}if(!state&&e.code==='Escape'&&!$('menu').hidden){closeMenu();return;}if(!state)return;if(!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){const k=e.code==='Escape'?'pause':keyAction(e.code);if(k){e.preventDefault();pressed.add(e.code);if(!e.repeat)engage(k);}}});
document.addEventListener('keyup',e=>pressed.delete(e.code));window.addEventListener('blur',clearInput);
window.addEventListener('keyup',e=>{if(e.code!=='AltLeft'&&e.code!=='AltRight'||!altHeld)return;altHeld=false;if(!state||touchMode||listening||editing||!$('menu').hidden||!$('finish').hidden)return;e.preventDefault();if(document.pointerLockElement!==canvas)lock();},true);
document.addEventListener('mousedown',e=>{if(performance.now()-lastTouchAt<700)return;if(listening){e.preventDefault();bind(`Mouse${e.button}`);return;}if(!state||!canPlay())return;e.preventDefault();const code=`Mouse${e.button}`;pressed.add(code);if(e.button===2)aimHold=true;const k=keyAction(code);if(k)engage(k);});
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
function audioBoot(){audio.boot();audio.setVolume(settings.volume);}
function sound(kind,opt={}){audio.play(kind,opt);}
function eventSound(e,s){
 const pos={x:e.x,y:e.y,z:e.z},listener=pred??me,yaw=look.yaw,sp=o=>({...o,pos,listener,yaw});
 switch(e.type){
  case 'shot':{const own=e.from===s.you;sound('shot',own?{w:e.w,self:true}:sp({w:e.w,self:false}));break;}
  case 'enemyShot':sound('enemyShot',sp({}));break;
  case 'impact':sound('impact',sp({}));break;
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
 }
}
function receive(s){
 const first=!state, prior=state, oldMe=me;state=s;me=s.players.find(x=>x.id===s.you);if(!me)return;
 const key=mapKey(s),stageChanged=first||lastStage!==key,restarted=prior&&(prior.retry&&!s.retry||prior.won&&!s.won);
 if(stageChanged||restarted){view?.setWorld(key);lastStage=key;lookInitialized=false;pred=null;lastAuthor=null;$('talents').dataset.sig='';controlStage();if(menuTab==='intel')intelUI();stepTrack.clear();}
 if(!lookInitialized){look={yaw:me.yaw,pitch:me.pitch};lookInitialized=true;}
 if(online){const current=performance.now(),d=pred?Math.hypot(pred.x-me.x,pred.y-me.y,pred.z-me.z):Infinity;if(!pred||d>2.5||me.dead||me.down||oldMe?.teleport!==me.teleport){pred={x:me.x,y:me.y,z:me.z,yaw:look.yaw,stance:me.stance,energy:me.energy,grounded:true};}else if(lastAuthor){const f=Math.min(.38,Math.max(.105,(current-lastRecon)*.004));pred.x+=(me.x-pred.x)*f;pred.z+=(me.z-pred.z)*f;if(Math.abs(me.y-pred.y)>.23)pred.y+=(me.y-pred.y)*.28; } lastAuthor=me;lastRecon=current;}
 if(first){lastEvent=s.ev.reduce((a,e)=>Math.max(a,e.id),0);enter();sound('stage');}
 for(const e of s.ev){if(e.id<=lastEvent)continue;lastEvent=Math.max(lastEvent,e.id);view?.event(e,s.you);eventSound(e,s);
  if(e.type==='notice'||e.type==='shield'||e.type==='unstuck'){toast(e.text);if(e.type==='unstuck'&&view)view.smoothed=null;}
  if(e.type==='pickup')toast(e.text);
  if(e.type==='hit'){set('hitNumber',e.weak?`${e.n} 弱点`:e.n);$('cross').classList.add('hit');hitUntil=performance.now()+340;}
  if(e.type==='hurt'){flashUntil=performance.now()+150;$('flash').classList.add('on');}
  if(e.type==='death'&&e.elite)toast(`已击破 · ${e.name}`);}
 if(oldMe&&!oldMe.reload&&me.reload>0)sound('reload',{dur:(WEAPONS[me.weapon]?.reload||1.05)*.86});
 remoteFootsteps(s);
 const mode=s.won?'won':s.retry?'retry':'';if(mode!==finishMode){finishMode=mode;if(mode){sound(mode==='won'?'victory':'defeat');clearInput();hide('menu',true);menuTab='';hide('capture',true);hide('finish',false);releaseLock();const duelMode=s.mode==='duel',opp=duelMode?s.players.find(p=>p.id!==me.id&&p.team!==me.team):null,won=s.duelWinner===me.team;
  set('finishKicker',mode==='won'?(duelMode?'单挑结算 / 1V1':'行动完成 / 05'):'行动失败 / 检查点');
  set('finishTitle',mode==='won'?(duelMode?(won?'单挑胜利':'单挑落败'):'撤离成功'):'失去战斗能力');
  set('finishText',duelMode?`对手阵亡 ${opp?.deaths??DUEL.deaths} 次 · 你阵亡 ${me.deaths??0} 次。${won?'漂亮，再来一局？':'再接再厉，再来一局？'}`:mode==='won'?`五个战区全部清除。等级 ${me.level}，累计击破 ${me.kills} 个目标。`:s.boss?'重试首领，保留本轮成长，不重打五只精英。':'重试当前战区，保留已经取得的等级与装备改件。');
  set('finishAction',mode==='won'?(duelMode?'再来一局':'开始新行动'):'重试检查点');}else hide('finish',true);syncTouch();}
 if(oldMe?.down&&!me.down&&!me.dead)toast('已恢复战斗能力');if(menuTab==='talent')talentUI();if(menuTab==='pause')menuUI();
}
function isDuel(){return state?.mode==='duel';}
function activeMap(s){return s.mode==='duel'?DUEL_MAPS[duelMapId(s.duelMap)]:STAGES[s.stage];}
function controlStage(){if(!state)return;const c=activeMap(state);set('missionIndex',isDuel()?'单挑模式 / 1V1':`战区 ${String(state.stage+1).padStart(2,'0')} / 05 `);set('missionName',c.name);set('missionGoal',c.goal);controls();}
const mmCanvas=$('mm'),mmx=mmCanvas?.getContext('2d'),MM={w:176,h:190,sx:48.8,sz:52.8,x0:-24.4,z0:-26.4},mmKinds={health:'#78f6a6',ammo:'#f9bc62',armor:'#71dfff'},mmColor={wall:'#8a6f4e',crate:'#b7854f',steel:'#66787d',pillar:'#8c8f91',pipe:'#5b7a7c',mirror:'#8678aa',cart:'#566d73',panel:'#5b6c70',sand:'#9c8b58',rail:'#6f7074'};
const relayMapColor={wall:'#4b627c',panel:'#647f99',steel:'#83a0b4'};
let mmBg=null,mmKey='',bigBg=null,bigKey='';
const BM={w:320,h:346};
function buildFloorCanvas(level,W,H){
 const cv=document.createElement('canvas');cv.width=W*2;cv.height=H*2;const g=cv.getContext('2d');g.setTransform(2,0,0,2,0,0);
 const relay=view.world.cfg.style==='relay';g.fillStyle=relay?'#192a40':'#22343a';g.fillRect(0,0,W,H);
 const fy=level*4,X=x=>(x-MM.x0)/MM.sx*W,Z=z=>(z-MM.z0)/MM.sz*H;
 for(const b of view.world.parts){
  if(!b.solid||!partActive(b,state.m,state.destroyed))continue;
  if(['foundation','deck','step','trim'].includes(b.kind))continue;
  const hi=b.y+b.h*.5,lo=b.y-b.h*.5;
  if(hi<=fy+.25||lo>=fy+2.4)continue;
  const p=partPosition(b,state.m);
  g.fillStyle=(relay?relayMapColor[b.kind]:null)??mmColor[b.kind]??'#4b6266';
  const x=X(p.x-b.w*.5),z=Z(p.z-b.d*.5),w=b.w/MM.sx*W,h=b.d/MM.sz*H;
  g.fillRect(x,z,Math.max(1,w),Math.max(1,h));
 }
 g.strokeStyle='#97e4d244';g.lineWidth=1;g.strokeRect(.5,.5,W-1,H-1);
 return cv;
}
function mmBuild(level){return buildFloorCanvas(level,MM.w,MM.h);}
function drawMinimap(){
 if(!mmx||!state||!me||!view?.world)return;
 const duel=isDuel(),level=duel?0:clamp(Math.floor((me.y+.75)/4),0,2),worldKey=mapKey(state);
 const key=`${worldKey}|${level}|${JSON.stringify(state.m)}|${Object.keys(state.destroyed).length}`;
 if(key!==mmKey||!mmBg){mmKey=key;mmBg=mmBuild(level);}
 mmx.setTransform(1,0,0,1,0,0);mmx.clearRect(0,0,mmCanvas.width,mmCanvas.height);mmx.drawImage(mmBg,0,0);
 mmx.setTransform(2,0,0,2,0,0);
 const X=x=>(x-MM.x0)/MM.sx*MM.w,Z=z=>(z-MM.z0)/MM.sz*MM.h;
 for(const d of state.drops){
  if(Math.abs((d.y??0)-(level*4))>1.5)continue;
  if(d.owner&&d.owner!==me.id)continue;
  const x=X(d.x),z=Z(d.z);
  mmx.beginPath();mmx.arc(x,z,3.6,0,Math.PI*2);mmx.fillStyle='#0b161c';mmx.fill();
  mmx.beginPath();mmx.arc(x,z,2.5,0,Math.PI*2);mmx.fillStyle=mmKinds[d.kind]||'#fff';mmx.fill();
 }
 const v=pred??me,px=X(v.x),pz=Z(v.z);
 mmx.save();mmx.translate(px,pz);mmx.rotate(-(look.yaw??me.yaw??0));
 mmx.beginPath();mmx.moveTo(0,-6);mmx.lineTo(4.2,4.6);mmx.lineTo(0,2.4);mmx.lineTo(-4.2,4.6);mmx.closePath();
 mmx.fillStyle=me.team==='red'?'#ff9a86':'#8fe4ff';mmx.fill();mmx.restore();
}
function drawBigMap(){
 const cv=$('bigMap');if(!cv||!state||!me||!view?.world)return;
 const duel=isDuel(),info=activeMap(state),level=duel?0:clamp(Math.floor((me.y+.75)/4),0,2),worldKey=mapKey(state);
 const key=`${worldKey}|${level}|${JSON.stringify(state.m)}|${Object.keys(state.destroyed).length}`;
 if(key!==bigKey||!bigBg){bigKey=key;bigBg=buildFloorCanvas(level,BM.w,BM.h);}
 const g=cv.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);g.drawImage(bigBg,0,0);
 g.setTransform(2,0,0,2,0,0);
 const X=x=>(x-MM.x0)/MM.sx*BM.w,Z=z=>(z-MM.z0)/MM.sz*BM.h,fy=level*4;
 for(const pad of view.world.pads){
  if(Math.abs(pad.y-fy)>2.2)continue;
  const x=X(pad.x),z=Z(pad.z),color=pad.type==='exit'?'#8fe4ff':pad.type==='supply'?'#78f6a6':'#f9bc62';
  g.beginPath();g.arc(x,z,4.4,0,Math.PI*2);g.fillStyle='#0b161c';g.fill();g.strokeStyle=color;g.lineWidth=1.5;g.stroke();
  g.beginPath();g.arc(x,z,1.7,0,Math.PI*2);g.fillStyle=color;g.fill();
  g.font='700 9px Consolas,monospace';g.fillStyle='#e4efec';g.textAlign='center';g.fillText(pad.label,x,z-8);
 }
 for(const d of state.drops){
  if(Math.abs((d.y??0)-fy)>1.5)continue;
  if(d.owner&&d.owner!==me.id)continue;
  const x=X(d.x),z=Z(d.z);
  g.beginPath();g.arc(x,z,3.8,0,Math.PI*2);g.fillStyle='#0b161c';g.fill();
  g.beginPath();g.arc(x,z,2.5,0,Math.PI*2);g.fillStyle=mmKinds[d.kind]||'#fff';g.fill();
 }
 for(const p of state.players){
  if(p.id===me.id||p.dead)continue;
  if(Math.abs((p.y??0)-fy)>2.4)continue;
  const x=X(p.x),z=Z(p.z);
  g.beginPath();g.arc(x,z,4.2,0,Math.PI*2);g.fillStyle=p.team==='red'?'#ff9a86':'#8fe4ff';g.fill();
  g.font='700 9px Consolas,monospace';g.fillStyle='#e9efea';g.textAlign='center';g.fillText(p.name,x,z-8);
 }
 const v=pred??me,px=X(v.x),pz=Z(v.z);
 g.save();g.translate(px,pz);g.rotate(-(look.yaw??me.yaw??0));
 g.beginPath();g.moveTo(0,-8);g.lineTo(5.6,6);g.lineTo(0,3.2);g.lineTo(-5.6,6);g.closePath();g.fillStyle=me.team==='red'?'#ff9a86':'#8fe4ff';g.fill();g.restore();
 set('bigMapLabel',`${info.name} · ${info.floors[level]} · ${duel?'标点：空投物资　箭头：你的位置':'绿：补给　蓝：出口　橙：控制台　箭头：你的位置'}`);
}
function scanAim(o,d){
 const obstruction=rayWorld(view.world,state.m,state.destroyed,o,d,88);
 let max=obstruction.t,tar=null;
 for(const e of state.mob){const h=e.kind==='boss'?3.35:e.kind==='crawler'?.78:e.elite?1.98:1.57,a=rayBox(o,d,e.x,e.y+h*.46,e.z,e.kind==='boss'?2.3:.94,h*.94,e.kind==='boss'?2.3:.94,max);if(a<max){max=a;tar=e;}}
 for(const p of state.players){if(p.id===me.id||p.dead||p.down)continue;const h=playerHit(p,o,d,max);if(h&&h.t<max){max=h.t;tar=p;}}
 return {obstruction,max,tar};
}
function hud(i,now){if(!me)return;if(now>=toastUntil)$('toast').classList.remove('on');if(now>=hitUntil){set('hitNumber','');$('cross').classList.remove('hit');}if(now>=flashUntil)$('flash').classList.remove('on');
 const duel=isDuel(),c=activeMap(state),boss=duel?null:state.mob.find(e=>e.kind==='boss'),opp=duel?state.players.find(p=>p.id!==me.id&&p.team!==me.team):null;
 set('missionCount',duel?`对手阵亡 ${opp?.deaths??0} / ${DUEL.deaths} · 你阵亡 ${me.deaths??0} / ${DUEL.deaths}`:state.ready?'去上层北侧终端撤离':state.boss?'击破断层主宰':`精英 ${state.elites} / 5`);
 const dotsKey=duel?'duel':String(state.elites);
 if($('dots').dataset.n!==dotsKey){$('dots').dataset.n=dotsKey;$('dots').replaceChildren(...(duel?[]:Array.from({length:5},(_,j)=>{const a=document.createElement('b');if(j<state.elites)a.className='on';return a;})));}
 hide('boss',!boss);if(boss){bar('bossHp',boss.hp,boss.max);set('bossLabel',`断层主宰 · 阶段 ${boss.phase}${boss.phase===2&&!state.m.on?' / 上层供电':boss.phase===3&&state.m.ventUntil<state.time?' / 地下泄压':''}`);}
 set('heading',`${['北','东北','东','东南','南','西南','西','西北'][Math.round(((-look.yaw*180/Math.PI+360)%360)/45)%8]} · ${c.floors[clamp(Math.round(me.y/4),0,2)]}`);
 const condition=me.dead&&me.pvpRespawn?`重生 ${Math.max(0,Math.ceil(me.pvpRespawn-state.time))} 秒`:me.dead?'已失去战斗能力':me.down?`倒地 ${Math.ceil(me.down-state.time)} 秒`:state.paused?'已暂停':me.immune>state.time?`无敌 ${Math.max(0,Math.ceil(me.immune-state.time))} 秒`:{stand:'站姿',crouch:'蹲伏',prone:'趴行',slide:'滑铲'}[me.stance];set('stance',condition);set('level',`Lv.${me.level}`);set('xp',me.points?`+${me.points} 天赋点`:me.level===15?'满级':`经验 ${me.xp}/${75+22*(me.level-1)}`);
 set('hp',`${Math.ceil(me.health)}/${me.max}`);set('armor',`${Math.ceil(me.armor)}/${me.defense}`);bar('hpBar',me.health,me.max);bar('armorBar',me.armor,me.defense);bar('energyBar',me.energy,100);
 set('kit',touchMode?`医疗包 × ${me.kit}`:`${keyName(settings.keys.heal)} 医疗包 × ${me.kit}`);set('weapon',`${WEAPONS[me.weapon].name}${me.mods[me.weapon]?` ＋${me.mods[me.weapon]}`:''}`);set('ammo',me.weapon===2?'—':me.ammo[me.weapon]);set('reserve',me.reload?'换弹中':me.weapon===2?'近战':duel?'/ ∞':`/ ${me.stock[me.weapon]}`);
 const sig=`${touchMode}:${me.weapon}:${[0,1,2].map(j=>settings.keys['w'+j])}`;if($('slots').dataset.sig!==sig){$('slots').dataset.sig=sig;$('slots').replaceChildren(...WEAPONS.map((w,j)=>{const e=document.createElement('span');e.textContent=touchMode?w.short:`${keyName(settings.keys['w'+j])} ${w.short}`;e.classList.toggle('sel',j===me.weapon);return e;}));}
 const teamSig=`${online}|${duel}|${state.code}|${state.players.map(p=>`${p.id}:${p.team}:${p.pvpKills}:${p.deaths??0}:${Math.ceil(p.health/5)*5}:${p.dead}:${!!p.down}`).join(',')}`;if($('team').dataset.sig!==teamSig){$('team').dataset.sig=teamSig;const g=$('team');g.replaceChildren();if(online){const e=document.createElement('div');e.className='te room';e.textContent=`房间 ${state.code} · ${state.players.length}/${duel?2:4}${duel?' 单挑':''}`;g.append(e);for(const k of ['blue','red']){const x=document.createElement('div'),members=state.players.filter(p=>p.team===k);x.className=`te ${k}`;x.textContent=`${TEAMS[k].mark} ${TEAMS[k].name}${k===me.team?'（我方）':''} · ${members.reduce((n,p)=>n+p.pvpKills,0)} 击倒`;g.append(x);for(const p of members){const a=document.createElement('small');a.className=`te player ${k}`;a.textContent=`${p.name}${p.id===me.id?'（你）':''}${p.down?' · 倒地':p.dead?' · 离场':duel?` · 阵亡 ${p.deaths??0}/${DUEL.deaths}`:p.team===me.team?` · ${Math.ceil(p.health/5)*5} 生命`:''}`;g.append(a);}}}}
 const live=canPlay(),scope=live&&i.ads&&me.weapon===1;hide('scope',!scope);hide('vignette',scope);hide('cross',!live);hide('reticleText',!live);let action='';const v=pred??me;
 if(live){const dist=a=>Math.hypot(a.x-v.x,a.y-v.y,a.z-v.z);const friend=state.players.find(q=>q.id!==me.id&&q.team===me.team&&q.down&&!q.dead&&dist(q)<2.45);const pad=view.world.pads.filter(a=>dist(a)<2.45).sort((a,b)=>dist(a)-dist(b))[0];
  action=friend?`救援 ${friend.name}`:pad?pad.label:view.world.parts.some(b=>b.move==='cart'&&Math.abs(b.y-.66-v.y)<1&&Math.hypot((state.m.carts?.[b.id]??b.baseX)-v.x,b.z-v.z)<2.2)?'推移钢盾车':'';
  const d=aim(look.yaw,look.pitch),o={x:v.x,y:v.y+STANCES[v.stance]-.11,z:v.z};const {obstruction,max,tar}=scanAim(o,d);if(!action&&obstruction.part?.cable&&obstruction.t<3)action=touchMode?'用短刀切断闸门缆绳':`${keyName(settings.keys.w2)} 切断闸门缆绳`;
  const range=WEAPONS[me.weapon].range,friendly=tar?.team===me.team;
  const mode=me.reload?'reload':friendly?'friendly':tar&&max<=range?'target':tar||obstruction.part&&max>range?'far':obstruction.part?'cover':'idle';
  const crossEl=$('cross'),rtEl=$('reticleText');
  crossEl.dataset.mode=mode;crossEl.classList.toggle('ads',i.ads);crossEl.classList.toggle('scopeCross',scope);rtEl.dataset.mode=mode;
  set('reticleText',`${i.ads?'瞄准':'腰射'} · ${me.reload?'换弹中':friendly?'友军':tar?(max<=range?`目标 ${max.toFixed(1)} 米`:`超射程 ${max.toFixed(1)} 米`):obstruction.part?(max>range?`超射程 · ${range} 米`:`遮挡 ${max.toFixed(1)} 米`):`射程 ${range} 米`}`);
  hide('target',!tar);if(tar){const team=TEAMS[tar.team??'monster'];set('targetName',`${team.mark} ${tar.name}`);$('target').dataset.team=tar.team??'monster';bar('targetHp',tar.health??tar.hp,tar.max);}
 }else{hide('target',true);if(me.down)action='等待同队玩家救援';else if(me.dead&&!state.retry)action=me.pvpRespawn?'即将在本队检查点重生':'队友还在战斗，过关后重新加入';}
 hide('prompt',!action);const pkey=`${touchMode}|${action}|${settings.keys.use}`;if(action&&$('prompt').dataset.last!==pkey){const g=$('prompt'),kbd=document.createElement('kbd');kbd.textContent=live&&!action.includes('缆绳')&&!touchMode?keyName(settings.keys.use):'';g.dataset.last=pkey;g.replaceChildren(kbd,document.createTextNode(action));}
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
function syncTouch(){touchUI.hidden=!(touchMode&&((!!state&&$('menu').hidden&&$('capture').hidden&&$('finish').hidden)||editing));if(!touchUI.hidden)applyTouchScale();}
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
 if(state.mode==='duel')return activeMap(state).style==='relay'?'metal':'sand';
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
 fpsFrames++;fpsTime+=dt;if(fpsTime>=.5){const f=Math.round(fpsFrames/fpsTime);fpsFrames=0;fpsTime=0;const el=$('fps');if(el){el.textContent=`FPS ${f}`;el.classList.toggle('low',f<28);}}
 if(state){
  if(local){timeAcc+=dt;let updated=false;while(timeAcc>=1/60){sendInput(i);tick(local,1/60);timeAcc-=1/60;updated=true;}if(updated)receive(snapshot(local,'solo'));}
  else{if(now>=sendAt){sendAt=now+36;sendInput(i);}
   if(pred&&canPlay()&&!state.paused){pred.yaw=look.yaw;locomotion(pred,{...i,jump:pending.jump,slide:pending.slide},dt,view.world,state.m,state.destroyed);delete pending.jump;delete pending.slide;}}
  footstepTick(dt,i);
 }
 view?.render(state,me,look,{pred:online?pred:null,third,shoulder,ads:i.ads,sprint:i.sprint,moving:i.x||i.z,moveX:i.x,moveZ:i.z},dt,now);
 lookWatch();
 if(now>=hudAt){hudAt=now+74;hud(i,now);}
}
requestAnimationFrame(frame);
