import {View} from './render.mjs';
import {STAGES,WEAPONS,STANCES,TEAMS,aim,rayBox,rayWorld,clamp,locomotion} from './world.mjs';
import {addPlayer,makeRoom,command,tick,snapshot,TALENTS} from './game.mjs';
const $=id=>document.getElementById(id),set=(id,v)=>{const o=$(id);if(o.textContent!==String(v))o.textContent=v;},hide=(id,v)=>$(id).hidden=v;
const defs={forward:['前进','KeyW'],back:['后退','KeyS'],left:['左移','KeyA'],right:['右移','KeyD'],jump:['跳跃','Space'],sprint:['冲刺','ShiftLeft'],crouch:['蹲伏','KeyC'],slide:['滑铲','KeyX'],prone:['趴下','KeyZ'],unstuck:['脱困','KeyK'],use:['交互／救援','KeyF'],heal:['使用医疗包','KeyH'],reload:['换弹','KeyR'],view:['切换视角','KeyV'],shoulder:['切换肩位','KeyQ'],pause:['暂停菜单','Escape'],talent:['成长面板','Tab'],intel:['战区简报','KeyM'],w0:['手枪','Digit1'],w1:['狙击枪','Digit2'],w2:['刀','Digit3'],fire:['射击／挥刀','Mouse0'],ads:['瞄准','Mouse2']};
const initial=()=>Object.fromEntries(Object.entries(defs).map(([k,v])=>[k,v[1]]));
const defaults={keys:initial(),sensitivity:.45,quality:'low',sprintMode:'hold',crouchMode:'hold',adsMode:'hold',volume:.45};
const store={get(k){try{return localStorage.getItem(k);}catch{return null;}},put(k,v){try{localStorage.setItem(k,v);}catch{}}};
let settings;try{const v2=store.get('faultline-settings-v2'),s=JSON.parse(v2||store.get('faultline-settings')||'{}');if(!v2){delete s.quality;delete s.sensitivity;}settings={...defaults,...s,keys:{...initial(),...s.keys}};if(!v2){for(const k of Object.keys(defs))if(k!=='slide'&&settings.keys[k]==='KeyX')settings.keys[k]=['AltLeft','KeyB','KeyG','KeyN'].find(v=>!Object.values(settings.keys).includes(v))??settings.keys[k];settings.keys.slide='KeyX';}}catch{settings={...defaults,keys:initial()};}
function save(){store.put('faultline-settings-v2',JSON.stringify(settings));}
function keyName(k){if(!k)return '—';return ({Space:'空格',ShiftLeft:'左 Shift',ShiftRight:'右 Shift',ControlLeft:'左 Ctrl',ControlRight:'右 Ctrl',Escape:'Esc',Mouse0:'鼠标左键',Mouse1:'鼠标中键',Mouse2:'鼠标右键',Mouse3:'鼠标侧键 1',Mouse4:'鼠标侧键 2'}[k]??k.replace(/^Key|^Digit/,''));}
let view=null;try{view=new View($('world'));view.quality(settings.quality);}catch(e){console.error(e);status('此浏览器无法创建 WebGL 2 场景，请启用硬件加速或使用支持 WebGL 2 的桌面浏览器。',true);for(const b of ['solo','create'])$(b).disabled=true;$('joinForm').querySelector('button').disabled=true;}
function status(s,error=false){set('lobbyStatus',s);$('lobbyStatus').classList.toggle('error',error);}
const Chapter=$('chapters');for(const [i,c] of STAGES.entries()){const e=document.createElement('div');e.className='chapter';for(const [tag,v] of [['b',String(i+1).padStart(2,'0')],['span',c.name],['small',c.sub]]){const x=document.createElement(tag);x.textContent=v;e.append(x);}Chapter.append(e);}
let accountName=null;
$('account').value=store.get('faultline-nick')||'';
function applyAccount(name){accountName=name||null;hide('loginForm',!!accountName);hide('roomActions',!accountName);set('accountLabel',accountName?`已登录 · ${accountName}`:'');status(accountName?'选择队伍后即可创建或加入房间。':'先登录账号，再开始游戏。');}
async function login(payload){const res=await fetch('./session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),data=await res.json();if(!res.ok)throw Error(data.error);return data.name;}
fetch('./session').then(r=>r.json()).then(x=>{if(!accountName)applyAccount(x.name);}).catch(()=>status('登录服务未连接，请确认游戏服务器已启动。',true));
$('loginForm').onsubmit=async e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button');btn.disabled=true;try{const name=await login({name:$('account').value});store.put('faultline-nick',name);applyAccount(name);}catch(e){status(e.message||'登录失败，请重试',true);}finally{btn.disabled=false;}};
$('logout').onclick=async()=>{try{await login({logout:true});applyAccount(null);$('account').focus();}catch{status('退出失败，请重试。',true);}};
const invited=new URLSearchParams(location.search).get('room');if(invited)$('code').value=invited.slice(0,6).toUpperCase();
let local=null,socket=null,state=null,me=null,online=false,connecting=false,lastEvent=0,lastStage=null,lastFrame=performance.now(),timeAcc=0,sendAt=0,hudAt=0,seq=0,menuTab='',listening='',third=false,shoulder=1,look={yaw:0,pitch:0},lookInitialized=false,pred=null,lastAuthor=null,lastRecon=0,freeLook=false,toastUntil=0,hitUntil=0,flashUntil=0,playAudio=null,finishMode='',aimHold=false;
const pressed=new Set(),toggled={sprint:false,crouch:false,prone:false,ads:false},pending={};
const canvas=$('world');
function canPlay(){return !!state&&$('menu').hidden&&$('capture').hidden&&$('finish').hidden&&(document.pointerLockElement===canvas||freeLook)&&!me?.down&&!me?.dead;}
function held(k){return pressed.has(settings.keys[k]);}
function input(){if(!canPlay())return {x:0,z:0,sprint:false,crouch:false,prone:false,fire:false,ads:false};return {x:Number(held('right'))-Number(held('left')),z:Number(held('forward'))-Number(held('back')),sprint:settings.sprintMode==='toggle'?toggled.sprint:held('sprint'),crouch:settings.crouchMode==='toggle'?toggled.crouch:held('crouch'),prone:toggled.prone,fire:held('fire'),ads:settings.adsMode==='toggle'?toggled.ads:held('ads')};}
function clearInput(){pressed.clear();for(const k of Object.keys(toggled))toggled[k]=false;for(const k of Object.keys(pending))delete pending[k];aimHold=false;}
function transmit(m){if(local){command(local,local.players.solo,m);}else if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(m));}
function act(a,v){if(online&&['jump','slide'].includes(a))pending[a]=true;transmit({t:'act',a,v});}
function teamChoice(){return $('teamChoice').value==='red'?'red':'blue';}
function enter(){hide('lobby',true);hide('hud',false);if($('menu').hidden&&$('finish').hidden)hide('capture',false);set('captureTitle',online?`行动房间 ${state.code}`:'进入战斗');set('captureText',online?'将房间码发给队友。点击后使用鼠标瞄准；中途加入的队友会从检查点进场。':'点击进入后使用鼠标瞄准，按 Esc 或自定义暂停键打开菜单。');}
$('solo').onclick=()=>{if(!view||!accountName)return;cancelConnection();online=false;local=makeRoom('单人训练',true);addPlayer(local,'solo',accountName);receive(snapshot(local,'solo'));audioBoot();lock();};
$('create').onclick=()=>connect('create');$('joinForm').onsubmit=e=>{e.preventDefault();const code=$('code').value.trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(code)){status('请输入 6 位房间码。',true);return;}connect('join',code);};
function cancelConnection(){const old=socket;socket=null;connecting=false;old?.close();}
function connect(t,code){if(!view||!accountName)return;cancelConnection();online=true;connecting=true;status('正在连接行动服务器…');let ws;
 try{ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/room`);}catch{status('无法连接房间服务器；请从游戏服务器入口访问。',true);return;}
 socket=ws;const timeout=setTimeout(()=>{if(ws===socket&&connecting){status('连接超时，请确认服务器地址后重试。',true);cancelConnection();}},9000);
 ws.onopen=()=>ws.send(JSON.stringify({t,code,team:teamChoice()}));ws.onmessage=e=>{if(socket!==ws)return;let m;try{m=JSON.parse(e.data);}catch{return;}if(m.t==='error'){status(m.text,true);clearTimeout(timeout);cancelConnection();}else if(m.t==='state'){connecting=false;clearTimeout(timeout);receive(m);}};
 ws.onclose=()=>{clearTimeout(timeout);if(socket!==ws)return;socket=null;if(state&&online){leave(false);status('已断开联机。请重新创建或加入房间。',true);}else status('无法连接房间服务器，请确认服务已启动。',true);};
 ws.onerror=()=>{if(socket===ws&&!state)status('未能连接行动服务器。',true);};
}
function leave(close=true){if(close)cancelConnection();local=null;state=null;me=null;online=false;lookInitialized=false;lastStage=null;lastEvent=0;lastAuthor=null;pred=null;freeLook=false;finishMode='';clearInput();document.exitPointerLock?.();for(const id of ['capture','menu','finish','hud'])hide(id,true);hide('lobby',false);$('flash').classList.remove('on');status('支持键位自定义 · 第一 / 第三人称');if(view)view.setWorld(0);}
function lock(){audioBoot();hide('capture',true);if(!canvas.requestPointerLock){freeLook=true;toast('当前环境使用按住鼠标右键拖动瞄准');return;}try{const p=canvas.requestPointerLock();if(p?.catch)p.catch(()=>{if($('menu').hidden&&$('finish').hidden){freeLook=true;toast('鼠标锁定不可用：按住右键拖动瞄准');}});}catch{freeLook=true;toast('鼠标锁定不可用：按住右键拖动瞄准');}}
$('freePlayer').onclick=()=>{clearInput();act('unstuck');};$('captureBtn').onclick=lock;$('captureMenu').onclick=()=>openMenu('pause');$('openMenu').onclick=()=>openMenu('pause');
document.addEventListener('pointerlockchange',()=>{if(!state)return;if(document.pointerLockElement===canvas){freeLook=false;hide('capture',true);}else{clearInput();if($('menu').hidden&&$('finish').hidden&&!freeLook)openMenu('pause');}});
document.addEventListener('pointerlockerror',()=>{if(state&&$('menu').hidden&&$('finish').hidden){freeLook=true;hide('capture',true);toast('鼠标锁定失败：按住右键拖动瞄准');}});
function openMenu(tab){if(menuTab===tab&&!$('menu').hidden&&state){closeMenu();return;}const initial=$('menu').hidden;menuTab=tab;hide('capture',true);hide('menu',false);hide('tabPause',!state);hide('tabTalent',!state);hide('tabIntel',!state);hide('vote',!online);hide('copy',!online);set('panelKicker',state?`行动控制 / ${state.code}`:'战术终端');set('panelTitle',state?'行动菜单':'操作与画质');set('panelHint',state?(online?'联机菜单不暂停战斗；在检查点可以投票。':'单人：暂停菜单开启时冻结战斗。'):'设置保存在当前浏览器。');switchTab(tab);clearInput();if(initial&&state&&!online&&!state.paused)act('pause');if(document.pointerLockElement)document.exitPointerLock();}
function closeMenu(){listening='';hide('menu',true);menuTab='';clearInput();if(state){if(!online&&(local?.paused||state.paused))act('pause');if(!document.pointerLockElement){hide('capture',false);lock();}}}
function switchTab(n){menuTab=n;listening='';for(const id of ['Pause','Settings','Talent','Intel'])hide(`body${id}`,id.toLowerCase()!==n);$('tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('sel',b.dataset.tab===n));if(n==='settings')keyUI();if(n==='talent')talentUI();if(n==='intel')intelUI();if(n==='pause')menuUI();}
$('tabs').onclick=e=>{if(e.target.dataset.tab)switchTab(e.target.dataset.tab);};$('resume').onclick=closeMenu;$('closePanel').onclick=closeMenu;$('leave').onclick=()=>leave();$('finishLeave').onclick=()=>leave();$('lobbySettings').onclick=()=>openMenu('settings');$('vote').onclick=()=>act('pause');$('respec').onclick=()=>act('respec');
$('copy').onclick=async()=>{if(!state)return;const url=new URL(location.href);url.searchParams.set('room',state.code);try{await navigator.clipboard.writeText(url.href);set('menuInfo','已复制邀请链接；对方也可手动输入房间码。');}catch{set('menuInfo',`复制不可用。分享本机服务地址和房间码：${state.code}`);}};
$('finishAction').onclick=()=>{if(finishMode){act(finishMode==='won'?'new':'retry');clearInput();hide('finish',true);hide('capture',false);set('captureTitle','准备继续行动');lock();}};
function menuUI(){if(!me||menuTab!=='pause')return;set('vote',me.vote?'取消暂停投票':'检查点暂停投票');set('menuInfo',online?`房间 ${state.code} · ${state.players.length}/4 人 · ${state.paused?'已暂停':'运行中'}`:`${STAGES[state.stage].name} · ${state.elites}/5 精英已击破`);}
function keyUI(){const g=$('keybinds');g.replaceChildren();for(const [k,s] of Object.entries(defs)){const p=document.createElement('div'),l=document.createElement('span'),b=document.createElement('button');l.textContent=s[0];b.textContent=listening===k?'按键…':keyName(settings.keys[k]);b.classList.toggle('listening',listening===k);b.onclick=()=>{listening=k;set('keyFeedback','按任意键或一枚鼠标按键；若与其他操作冲突，将互换键位。');keyUI();};p.append(l,b);g.append(p);}controls();}
function bind(code){const a=listening;if(!a)return;if(code==='Escape'&&a!=='pause'){listening='';set('keyFeedback','已取消；Esc 始终保留为退出与暂停。');keyUI();return;}
 const b=Object.keys(defs).find(k=>k!==a&&settings.keys[k]===code);if(b)settings.keys[b]=settings.keys[a];settings.keys[a]=code;listening='';save();set('keyFeedback',b?`与「${defs[b][0]}」互换了键位。`:`「${defs[a][0]}」已绑定至 ${keyName(code)}。`);keyUI();}
for(const id of ['quality','sprintMode','crouchMode','adsMode','sensitivity','volume']){const el=$(id);el.value=settings[id];el.oninput=()=>{settings[id]=el.type==='range'?Number(el.value):el.value;if(id==='quality')view?.quality(settings.quality);save();};}
$('resetKeys').onclick=()=>{settings.keys=initial();listening='';save();keyUI();set('keyFeedback','已恢复默认键位。');};
function talentUI(){if(!me||menuTab!=='talent')return;const sig=[me.points,me.level,...me.build,state.paused].join();if($('talents').dataset.sig===sig)return;$('talents').dataset.sig=sig;set('talentInfo',`等级 ${me.level} · 可分配天赋点 ${me.points} · 击败怪物获得经验。`);const g=$('talents');g.replaceChildren();const text=['滑铲拔枪恢复更快；滑铲挥刀增伤。','命中头部或核心时，弱点伤害更高。','生命上限 +3、护甲上限 +7，并提升血包回复。'];for(let i=0;i<3;i++){const b=document.createElement('button'),s=document.createElement('strong'),p=document.createElement('small');s.textContent=`${TALENTS[i]} · ${me.build[i]}`;p.textContent=text[i];b.append(s,p);b.disabled=!me.points;b.onclick=()=>{if(local?.paused){act('pause');act('talent',i);act('pause');receive(snapshot(local,'solo'));}else act('talent',i);};g.append(b);}}
$('respec').onclick=()=>{if(local?.paused){act('pause');act('respec');act('pause');receive(snapshot(local,'solo'));}else act('respec');};
function intelUI(){if(!state)return;const s=STAGES[state.stage];set('intelGoal',s.goal);const g=$('intelList');g.replaceChildren();for(const [n,,d] of s.elites){const row=document.createElement('div'),a=document.createElement('strong'),b=document.createElement('span');a.textContent=n;b.textContent=d;row.append(a,b);g.append(row);}set('intelRoute',`地下：${s.floors[0]}　地面：${s.floors[1]}　上层：${s.floors[2]}。两侧楼梯连接楼层，出口位于上层北侧。`);}
function controls(){const k=settings.keys;set('controls',`${keyName(k.slide)} 滑铲　${keyName(k.unstuck)} 脱困　${keyName(k.view)} 视角　${keyName(k.use)} 交互`);}
function engage(k){if(k==='pause'){if(state||!$('menu').hidden){if($('menu').hidden)openMenu('pause');else closeMenu();}return;}if(!canPlay())return;
 if(k==='talent'||k==='intel'){openMenu(k);return;}if(k==='view'){third=!third;toast(third?'第三人称':'第一人称');return;}if(k==='shoulder'){shoulder*=-1;return;}
 if(k==='prone'){toggled.prone=!toggled.prone;toggled.crouch=false;return;}if(k==='sprint'&&settings.sprintMode==='toggle'){toggled.sprint=!toggled.sprint;return;}
 if(k==='crouch'){toggled.prone=false;if(settings.crouchMode==='toggle')toggled.crouch=!toggled.crouch;return;}
 if(k==='slide'){toggled.prone=false;toggled.crouch=false;transmit({t:'input',...input(),yaw:look.yaw,pitch:look.pitch,seq:++seq});act('slide');return;}
 if(k==='unstuck'){clearInput();act('unstuck');return;}
 if(k==='ads'&&settings.adsMode==='toggle'){toggled.ads=!toggled.ads;return;}if(k==='fire'){transmit({t:'input',...input(),yaw:look.yaw,pitch:look.pitch,seq:++seq});return;}
 if(k.startsWith('w')&&k.length===2)act('weapon',Number(k[1]));else if(['jump','use','heal','reload'].includes(k))act(k);
}
const keyAction=code=>Object.keys(defs).find(k=>settings.keys[k]===code);
document.addEventListener('keydown',e=>{if(listening){e.preventDefault();if(!e.repeat)bind(e.code);return;}if(!state&&e.code==='Escape'&&!$('menu').hidden){closeMenu();return;}if(!state)return;if(!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){const k=e.code==='Escape'?'pause':keyAction(e.code);if(k){e.preventDefault();pressed.add(e.code);if(!e.repeat)engage(k);}}});
document.addEventListener('keyup',e=>pressed.delete(e.code));window.addEventListener('blur',clearInput);
document.addEventListener('mousedown',e=>{if(listening){e.preventDefault();bind(`Mouse${e.button}`);return;}if(!state||!canPlay())return;e.preventDefault();const code=`Mouse${e.button}`;pressed.add(code);if(e.button===2)aimHold=true;const k=keyAction(code);if(k)engage(k);});
document.addEventListener('mouseup',e=>{pressed.delete(`Mouse${e.button}`);if(e.button===2)aimHold=false;});document.addEventListener('contextmenu',e=>{if(state||listening)e.preventDefault();});
document.addEventListener('mousemove',e=>{if(!canPlay()||(freeLook&&!aimHold))return;const a=input().ads?.59:1;look.yaw=(look.yaw-e.movementX*.00213*settings.sensitivity*a)%(2*Math.PI);look.pitch=clamp(look.pitch-e.movementY*.00213*settings.sensitivity*a,-1.49,1.49);});
function toast(t){set('toast',t);$('toast').classList.add('on');toastUntil=performance.now()+2250;}
function bar(id,a,b){$(id).style.width=`${clamp(a/(b||1)*100,0,100).toFixed(1)}%`;}
function audioBoot(){try{playAudio??=new (window.AudioContext||window.webkitAudioContext)();if(playAudio.state==='suspended')playAudio.resume().catch(()=>{});}catch{}}
function sound(kind,w=0){if(!playAudio||playAudio.state!=='running'||settings.volume<=0)return;const a=playAudio,t=a.currentTime,g=a.createGain(),o=a.createOscillator();o.type=kind==='shot'?(w===2?'triangle':'sawtooth'):'sine';const s={shot:w===1?103:w===2?211:142,hit:535,pickup:675,hurt:82,death:154}[kind]??300;const d=kind==='shot'&&w===1?.15:.09;o.frequency.setValueAtTime(s,t);o.frequency.exponentialRampToValueAtTime(kind==='hit'||kind==='pickup'?s*1.38:s*.47,t+d);g.gain.setValueAtTime(settings.volume*(kind==='shot'?.12:.065),t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(a.destination);o.start(t);o.stop(t+d+.01);}
function receive(s){
 const first=!state, prior=state, oldMe=me;state=s;me=s.players.find(x=>x.id===s.you);if(!me)return;
 const stageChanged=first||lastStage!==s.stage,restarted=prior&&(prior.retry&&!s.retry||prior.won&&!s.won);
 if(stageChanged||restarted){view?.setWorld(s.stage);lastStage=s.stage;lookInitialized=false;pred=null;lastAuthor=null;$('talents').dataset.sig='';controlStage();if(menuTab==='intel')intelUI();}
 if(!lookInitialized){look={yaw:me.yaw,pitch:me.pitch};lookInitialized=true;}
 if(online){const current=performance.now(),d=pred?Math.hypot(pred.x-me.x,pred.y-me.y,pred.z-me.z):Infinity;if(!pred||d>2.5||me.dead||me.down||oldMe?.teleport!==me.teleport){pred={x:me.x,y:me.y,z:me.z,yaw:look.yaw,stance:me.stance,energy:me.energy,grounded:true};}else if(lastAuthor){const f=Math.min(.38,Math.max(.105,(current-lastRecon)*.004));pred.x+=(me.x-pred.x)*f;pred.z+=(me.z-pred.z)*f;if(Math.abs(me.y-pred.y)>.23)pred.y+=(me.y-pred.y)*.28; } lastAuthor=me;lastRecon=current;}
 if(first){lastEvent=s.ev.reduce((a,e)=>Math.max(a,e.id),0);enter();}
 for(const e of s.ev){if(e.id<=lastEvent)continue;lastEvent=Math.max(lastEvent,e.id);view?.event(e,s.you);
  if(e.type==='notice'||e.type==='shield'||e.type==='unstuck'){toast(e.text);if(e.type==='unstuck'&&view)view.smoothed=null;}
  if(e.type==='pickup'){toast(e.text);sound(e.type);}if(e.type==='shot'&&e.from===s.you)sound(e.type,e.w);
  if(e.type==='hit'){set('hitNumber',e.weak?`${e.n} 弱点`:e.n);$('cross').classList.add('hit');hitUntil=performance.now()+340;sound('hit');}
  if(e.type==='hurt'){flashUntil=performance.now()+150;$('flash').classList.add('on');sound('hurt');}if(e.type==='death'&&e.elite){toast(`已击破 · ${e.name}`);sound('death');}}
 const mode=s.won?'won':s.retry?'retry':'';if(mode!==finishMode){finishMode=mode;if(mode){clearInput();hide('menu',true);menuTab='';hide('capture',true);hide('finish',false);document.exitPointerLock?.();set('finishKicker',mode==='won'?'行动完成 / 05':'行动失败 / 检查点');set('finishTitle',mode==='won'?'撤离成功':'失去战斗能力');set('finishText',mode==='won'?`五个战区全部清除。等级 ${me.level}，累计击破 ${me.kills} 个目标。`:s.boss?'重试首领，保留本轮成长，不重打五只精英。':'重试当前战区，保留已经取得的等级与装备改件。');set('finishAction',mode==='won'?'开始新行动':'重试检查点');}else hide('finish',true);}
 if(oldMe?.down&&!me.down&&!me.dead)toast('已恢复战斗能力');if(menuTab==='talent')talentUI();if(menuTab==='pause')menuUI();
}
function controlStage(){if(!state)return;const c=STAGES[state.stage];set('missionIndex',`战区 ${String(state.stage+1).padStart(2,'0')} / 05 `);set('missionName',c.name);set('missionGoal',c.goal);controls();}
function hud(i,now){if(!me)return;if(now>=toastUntil)$('toast').classList.remove('on');if(now>=hitUntil){set('hitNumber','');$('cross').classList.remove('hit');}if(now>=flashUntil)$('flash').classList.remove('on');
 const c=STAGES[state.stage],boss=state.mob.find(e=>e.kind==='boss');set('missionCount',state.ready?'去上层北侧终端撤离':state.boss?'击破断层主宰':`精英 ${state.elites} / 5`);
 if($('dots').dataset.n!==String(state.elites)){$('dots').dataset.n=state.elites;$('dots').replaceChildren(...Array.from({length:5},(_,j)=>{const a=document.createElement('b');if(j<state.elites)a.className='on';return a;}));}
 hide('boss',!boss);if(boss){bar('bossHp',boss.hp,boss.max);set('bossLabel',`断层主宰 · 阶段 ${boss.phase}${boss.phase===2&&!state.m.on?' / 上层供电':boss.phase===3&&state.m.ventUntil<state.time?' / 地下泄压':''}`);}
 set('heading',`${['北','东北','东','东南','南','西南','西','西北'][Math.round(((-look.yaw*180/Math.PI+360)%360)/45)%8]} · ${c.floors[clamp(Math.round(me.y/4),0,2)]}`);
 const condition=me.dead&&me.pvpRespawn?`重生 ${Math.max(0,Math.ceil(me.pvpRespawn-state.time))} 秒`:me.dead?'已失去战斗能力':me.down?`倒地 ${Math.ceil(me.down-state.time)} 秒`:state.paused?'已暂停':{stand:'站姿',crouch:'蹲伏',prone:'趴行',slide:'滑铲'}[me.stance];set('stance',condition);set('level',`Lv.${me.level}`);set('xp',me.points?`+${me.points} 天赋点`:me.level===15?'满级':`经验 ${me.xp}/${75+22*(me.level-1)}`);
 set('hp',`${Math.ceil(me.health)}/${me.max}`);set('armor',`${Math.ceil(me.armor)}/${me.defense}`);bar('hpBar',me.health,me.max);bar('armorBar',me.armor,me.defense);bar('energyBar',me.energy,100);
 set('kit',`${keyName(settings.keys.heal)} 医疗包 × ${me.kit}`);set('weapon',`${WEAPONS[me.weapon].name}${me.mods[me.weapon]?` ＋${me.mods[me.weapon]}`:''}`);set('ammo',me.weapon===2?'—':me.ammo[me.weapon]);set('reserve',me.reload?'换弹中':me.weapon===2?'近战':`/ ${me.stock[me.weapon]}`);
 const sig=`${me.weapon}:${[0,1,2].map(j=>settings.keys['w'+j])}`;if($('slots').dataset.sig!==sig){$('slots').dataset.sig=sig;$('slots').replaceChildren(...WEAPONS.map((w,j)=>{const e=document.createElement('span');e.textContent=`${keyName(settings.keys['w'+j])} ${w.short}`;e.classList.toggle('sel',j===me.weapon);return e;}));}
 const teamSig=`${online}|${state.code}|${state.players.map(p=>`${p.id}:${p.team}:${p.pvpKills}:${Math.ceil(p.health/5)*5}:${p.dead}:${!!p.down}`).join(',')}`;if($('team').dataset.sig!==teamSig){$('team').dataset.sig=teamSig;const g=$('team');g.replaceChildren();if(online){const e=document.createElement('div');e.className='te room';e.textContent=`房间 ${state.code} · ${state.players.length}/4`;g.append(e);for(const k of ['blue','red']){const x=document.createElement('div'),members=state.players.filter(p=>p.team===k);x.className=`te ${k}`;x.textContent=`${TEAMS[k].mark} ${TEAMS[k].name}${k===me.team?'（我方）':''} · ${members.reduce((n,p)=>n+p.pvpKills,0)} 击倒`;g.append(x);for(const p of members){const a=document.createElement('small');a.className=`te player ${k}`;a.textContent=`${p.name}${p.id===me.id?'（你）':''}${p.down?' · 倒地':p.dead?' · 离场':p.team===me.team?` · ${Math.ceil(p.health/5)*5} 生命`:''}`;g.append(a);}}}}
 const live=canPlay(),scope=live&&i.ads&&me.weapon===1;hide('scope',!scope);hide('cross',!live);hide('reticleText',!live);let action='';const v=pred??me;
 if(live){const dist=a=>Math.hypot(a.x-v.x,a.y-v.y,a.z-v.z);const friend=state.players.find(q=>q.id!==me.id&&q.team===me.team&&q.down&&!q.dead&&dist(q)<2.45);const pad=view.world.pads.filter(a=>dist(a)<2.45).sort((a,b)=>dist(a)-dist(b))[0];
  action=friend?`救援 ${friend.name}`:pad?pad.label:view.world.parts.some(b=>b.move==='cart'&&Math.abs(b.y-.66-v.y)<1&&Math.hypot((state.m.carts?.[b.id]??b.baseX)-v.x,b.z-v.z)<2.2)?'推移钢盾车':'';
  const d=aim(look.yaw,look.pitch),o={x:v.x,y:v.y+STANCES[v.stance]-.11,z:v.z};const limit=88,obstruction=rayWorld(view.world,state.m,state.destroyed,o,d,limit);if(!action&&obstruction.part?.cable&&obstruction.t<3)action=`${keyName(settings.keys.w2)} 切断闸门缆绳`;let max=obstruction.t,tar=null;
  for(const e of state.mob){const h=e.kind==='boss'?3.35:e.kind==='crawler'?.78:e.elite?1.98:1.57,a=rayBox(o,d,e.x,e.y+h*.46,e.z,e.kind==='boss'?2.3:.94,h*.94,e.kind==='boss'?2.3:.94,max);if(a<max){max=a;tar=e;}}
  for(const p of state.players){if(p.id===me.id||p.dead||p.down)continue;const h=STANCES[p.stance],a=rayBox(o,d,p.x,p.y+h*.5,p.z,.71,h,.71,max);if(a<max){max=a;tar=p;}}
  const range=WEAPONS[me.weapon].range,friendly=tar?.team===me.team;
  const mode=me.reload?'reload':friendly?'friendly':tar&&max<=range?'target':tar||obstruction.part&&max>range?'far':obstruction.part?'cover':'idle';
  $('cross').dataset.mode=mode;$('cross').classList.toggle('ads',i.ads);$('cross').classList.toggle('scopeCross',scope);$('reticleText').dataset.mode=mode;
  set('reticleText',`${i.ads?'瞄准':'腰射'} · ${me.reload?'换弹中':friendly?'友军':tar?(max<=range?`目标 ${max.toFixed(1)} 米`:`超射程 ${max.toFixed(1)} 米`):obstruction.part?(max>range?`超射程 · ${range} 米`:`遮挡 ${max.toFixed(1)} 米`):`射程 ${range} 米`}`);
  hide('target',!tar);if(tar){const team=TEAMS[tar.team??'monster'];set('targetName',`${team.mark} ${tar.name}`);$('target').dataset.team=tar.team??'monster';bar('targetHp',tar.health??tar.hp,tar.max);}
 }else{hide('target',true);if(me.down)action='等待同队玩家救援';else if(me.dead&&!state.retry)action=me.pvpRespawn?'即将在本队检查点重生':'队友还在战斗，过关后重新加入';}
 hide('prompt',!action);if(action&&$('prompt').dataset.last!==action+settings.keys.use){const g=$('prompt'),kbd=document.createElement('kbd');kbd.textContent=live&&!action.includes('缆绳')?keyName(settings.keys.use):'';g.dataset.last=action+settings.keys.use;g.replaceChildren(kbd,document.createTextNode(action));}
}
function frame(now){requestAnimationFrame(frame);const dt=clamp((now-lastFrame)/1000,.001,.05);lastFrame=now;let i=input();
 if(state){
  if(local){timeAcc+=dt;let updated=false;while(timeAcc>=1/60){transmit({t:'input',...i,yaw:look.yaw,pitch:look.pitch,seq:++seq});tick(local,1/60);timeAcc-=1/60;updated=true;}if(updated)receive(snapshot(local,'solo'));}
  else{if(now>=sendAt){sendAt=now+36;transmit({t:'input',...i,yaw:look.yaw,pitch:look.pitch,seq:++seq});}
   if(pred&&canPlay()&&!state.paused){pred.yaw=look.yaw;locomotion(pred,{...i,jump:pending.jump,slide:pending.slide},dt,view.world,state.m,state.destroyed);delete pending.jump;delete pending.slide;}}
  if(now>=hudAt){hudAt=now+74;hud(i,now);}
 }
 view?.render(state,me,look,{pred:online?pred:null,third,shoulder,ads:i.ads,sprint:i.sprint,moving:i.x||i.z},dt,now);
}
requestAnimationFrame(frame);
