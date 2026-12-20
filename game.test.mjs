import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {WebSocket} from 'ws';
import {BoxGeometry,Group,Mesh,MeshStandardMaterial,Vector3} from 'three';
import {applyWeaponStyle,bindDeltaRig,bindKayKitRig,builtCharacter,characterLod,characterVisual,firstPersonHands,primeCharacterAssets,resolveCharacterStyle,weaponStyle} from './characters.mjs';
import {createHumanoidRig,EQUIPMENT_MOTION,sampleCharacterMotion,VIEW_EQUIPMENT_MOTION} from './character-motion.mjs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {STAGES,STAGE_COUNT,FINAL_STAGE,STANCES,COVER_HEIGHTS,COVER_TIERS,JUMP,DUEL_MAPS,duelMapId,mapKey,makeWorld,makeDuelWorld,locomotion,fits,rayWorld,partActive,WEAPONS,NADES,BUBBLE,aim,predictThrow,support} from './world.mjs';
import {WORLD_TEMPLATES} from './world-templates.mjs';
import {BLUEPRINTS,BLUEPRINT_COUNT,blueprintOf,validateBlueprints} from './stage-blueprints.mjs';
import {makeRoom,addPlayer,command,tick,startStage,snapshot,DUEL} from './game.mjs';
import {createGameServer} from './server.mjs';
import {frontierActorWeapons,frontierGunModel,frontierWeaponRoles} from './frontier-weapons.mjs';
import {frontierPickup,frontierNadeModel,frontierNadeWorld,frontierDanger,FRONTIER_NADE_COLORS} from './frontier-props.mjs';
import * as frontierFx from './frontier-fx.mjs';
import {frontierMaterials,frontierDecorParts} from './frontier-scene.mjs';
import {FRONTIER_ICONS,FRONTIER_ICON_KEYS,FRONTIER_ICON_PREFIX,installFrontierIcons,frontierIcon} from './frontier-icons.mjs';
const ELITE_KINDS=Object.freeze(['charge','shield','web','summon','crane','eel','shock','fan','mines','push','hook','leap','flame','link','molten','clone','pierce','silence','flank','reflect','gravity','lock','twin','demolish','latch']);
const MOB_KINDS=new Set(['grunt','crawler','boss','cloneDecoy',...ELITE_KINDS]);
const PART_KINDS=new Set(['wall','foundation','deck','pillar','steel','cart','crate','sand','rail','trim','mark','belt','pipe','step','light','water','lava','beam','panel','mirror','barrier','slit','container','grate']);
const ZONES=new Set(['hall','forge','underground','outdoor']),MATS=new Set(['concrete','metal','water','sand']),MECHANICS=new Set(['rail','water','lava','beam','core','none']);
const NEW_MODULES=Object.freeze(['stages.mjs','world-templates.mjs','stage-data-a.mjs','stage-data-b.mjs','stage-data-c.mjs','maps-sci-fi.mjs','maps-industrial.mjs','maps-varied.mjs','stage-blueprints.mjs','blueprints-a.mjs','blueprints-b.mjs','blueprints-c.mjs','map-structures.mjs','stage-data-d.mjs','stage-data-e.mjs','blueprints-d.mjs','blueprints-e.mjs','cover-kit.mjs']);
const step=1/60;
const run=(r,s)=>{for(let i=0;i<Math.round(s*60);i++)tick(r,step);};
const act=(r,p,a,v)=>command(r,p,{t:'act',a,v});
const click=(r,p,a,v)=>{act(r,p,a,v);tick(r,step);};
const move=(r,p,data)=>command(r,p,{t:'input',yaw:p.yaw,pitch:p.pitch,...data});
const dirTo=(a,b)=>{const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,l=Math.hypot(x,y,z)||1;return {x:x/l,y:y/l,z:z/l};};
function aimAt(p,q,y){let a=q.x-p.x,b=q.z-p.z;p.yaw=Math.atan2(-a,-b);p.pitch=Math.atan2(y-(p.y+1.62),Math.hypot(a,b));}
function shot(r,p,q,y,dist=4){Object.assign(p,{x:q.x,y:q.y,z:q.z+dist,stance:'stand',grounded:true,wait:0,reload:0,weapon:1,immune:r.time+2});p.ammo[1]=5;aimAt(p,q,y);move(r,p,{fire:true});tick(r,step);move(r,p,{fire:false});run(r,.15+dist/34);}

test('角色风格默认原创科幻，显式选择经典可保留，远景和第一人称各档可区分',()=>{
 assert.equal(resolveCharacterStyle(undefined),'frontier');assert.equal(resolveCharacterStyle('unknown'),'frontier');
 assert.equal(resolveCharacterStyle('classic',false),'frontier');assert.equal(resolveCharacterStyle('classic',true),'classic');
 for(const style of ['voxel','imported','frontier','delta'])assert.equal(resolveCharacterStyle(style,false),style);
 const elite={kind:'shield',elite:true};assert.equal(characterLod('classic',elite,0),null);
 const lods=['voxel','imported','frontier','delta'].map(style=>characterLod(style,elite,0));
 assert.deepEqual(lods.map(o=>o.name),['character-lod-voxel','character-lod-imported','character-lod-frontier','character-lod-delta']);
 for(const lod of lods){assert.equal(lod.children.length,2);assert.ok(lod.children.every(mesh=>mesh.isMesh&&!mesh.isSkinnedMesh&&!mesh.castShadow));}
 assert.notEqual(lods[0].children[0].geometry.attributes.position.count,lods[2].children[0].geometry.attributes.position.count);
 const h=firstPersonHands('imported','blue',0);assert.equal(h.root.name,'view-hands-imported');h.dispose();
 const d=firstPersonHands('delta','blue',0);assert.equal(d.root.name,'view-hands-delta');d.dispose();
});

test('五套风格各有独立武器外观，切换时第一人称、第三人称与投掷物同时生效',()=>{
 const styles=['classic','voxel','imported','frontier','delta'],palettes=styles.map(weaponStyle);
 assert.equal(new Set(palettes.map(p=>p.materials.frame.color.getHex())).size,styles.length);
 assert.ok(new Set(palettes.map(p=>p.geometry)).size>=2);
 assert.equal(weaponStyle('unknown'),weaponStyle('frontier'));
 const g=new Group(),frame=new Mesh(new BoxGeometry(1,1,1),weaponStyle('classic').materials.frame);frame.userData.wpnRole='frame';g.add(frame);
 const own=new Mesh(new BoxGeometry(1,1,1),new MeshStandardMaterial({color:0x7f9a6a,emissive:0x7f9a6a,emissiveIntensity:.55}));Object.assign(own.userData,{wpnRole:'edge',wpnOwn:true,wpnKind:true});g.add(own);
 const untagged=new Mesh(new BoxGeometry(1,1,1),weaponStyle('classic').materials.grip);g.add(untagged);
 for(const style of styles){
  assert.equal(applyWeaponStyle(g,style),2);
  assert.equal(frame.material,weaponStyle(style).materials.frame);assert.equal(frame.geometry,weaponStyle(style).geometry);
  assert.equal(own.geometry,weaponStyle(style).geometry);assert.equal(own.material.color.getHex(),0x7f9a6a);
  assert.equal(untagged.material,weaponStyle('classic').materials.grip);
 }
});

test('每套风格覆盖全部关卡怪物：首领、爬行者、诱饵与 25 种精英都不回退到其它风格',async()=>{
 const image=globalThis.createImageBitmap,self=globalThis.self;globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1});
 try{
  const parse=async f=>{const data=await readFile(new URL(f,import.meta.url));return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');};
  const [operative,elite,delta]=await Promise.all(['kaykit-operative.glb','kaykit-elite.glb','delta-operator.glb'].map(parse));
  const {clone}=await import('three/addons/utils/SkeletonUtils.js');
  primeCharacterAssets({operative,elite,delta,clone});
  const eliteKinds=[...new Set(STAGES.flatMap(s=>s.elites.map(e=>e[1])))];
  const kinds=['grunt','crawler','boss','cloneDecoy',...eliteKinds];
  assert.equal(eliteKinds.length,25,'50 关精英去重后仍是 25 种技能');
  assert.equal(kinds.length,29,'4 种基础怪物 + 25 种精英');
  assert.deepEqual(new Set(eliteKinds),new Set(ELITE_KINDS),'精英 kind 必须落在合法集合');
  assert.ok(kinds.every(k=>MOB_KINDS.has(k)),`非法 kind: ${kinds.filter(k=>!MOB_KINDS.has(k))}`);
  for(const style of ['voxel','imported','frontier','delta'])for(const kind of kinds){
   const e={kind,elite:!['grunt','crawler','boss','cloneDecoy'].includes(kind)},v=characterVisual(style,e,0);
   assert.ok(v?.rig,`${style}/${kind} 缺少角色`);
   assert.deepEqual(v.rig.capabilities.fingers,style==='imported'||style==='delta'?[0,0]:[5,5],`${style}/${kind} 回退到了别的风格`);
   const m=v.pose({...motionInput,wid:-1,wind:.8},null);assert.match(m.action,/^cast:/);
   const lod=characterLod(style,e,0);assert.equal(lod.name,`character-lod-${style}`);
   v.dispose();
  }
 }finally{if(image===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=image;if(self===undefined)delete globalThis.self;else globalThis.self=self;}
});

const motionInput={dt:1/60,t:1,phase:.2,gait:.4,strength:.5,wind:0,stagger:0,pitch:.17,wid:0,kick:0,swing:0,dir:1,reload:0,rp:0};
const point=(node)=>node.getWorldPosition(new Vector3());
const vec=a=>new Vector3().fromArray(a);
function gripChecks(rig,root,arms,pose){
 const gear=new Group(),profile=EQUIPMENT_MOTION[pose.wid];rig.apply(pose,gear);
 assert.ok(gear.localToWorld(vec(profile.main)).distanceTo(point(rig.mount))<1e-5);
 assert.ok(point(rig.mount).distanceTo(root.localToWorld(rig.targets.main.clone()))<.10);
 if(!profile.support)return;
 const home=point(arms[0].slot);assert.ok(home.distanceTo(gear.localToWorld(vec(profile.support)))<.052);
 rig.apply({...pose,reload:1,rp:.39},gear);const pull=point(arms[0].slot);assert.ok(pull.distanceTo(home)>.075);
 rig.apply({...pose,reload:1,rp:.75},gear);assert.ok(point(arms[0].slot).distanceTo(gear.localToWorld(vec(profile.service)))<.08);
 rig.apply(pose,gear);assert.ok(home.distanceTo(point(arms[0].slot))<1e-5);
}

test('角色骨架：两种美术网格复用同一动作，肩臂比例、手指和握持挂点通过校验',()=>{
 for(const style of ['voxel','frontier']){
  const a=builtCharacter(style,{kind:'ally',ally:true,team:'blue'},0),parent=new Group();parent.add(a.root);parent.scale.set(1,.70,1);a.root.position.set(3,2,-4);a.root.rotation.y=.8;
  assert.deepEqual(a.rig.capabilities.fingers,[5,5]);assert.ok(Math.abs(a.arms[1].upper.position.x)<.34);assert.ok(a.arms[1].lower.position.length()>.30);
  for(const wid of [0,1,2])gripChecks(a.rig,a.root,a.arms,{...motionInput,wid});
  const sword=new Group(),index=a.arms[1].fingers[0].segments[0],ring=a.arms[1].fingers[2].segments[0];a.pose(motionInput,sword);const rest=index.quaternion.clone(),fixed=ring.quaternion.clone();
  a.pose({...motionInput,kick:1},sword);assert.ok(rest.angleTo(index.quaternion)>.34);assert.ok(fixed.angleTo(ring.quaternion)<1e-6);a.dispose();
  for(const [stage,map] of STAGES.entries())for(const [,kind] of map.elites){const enemy=builtCharacter(style,{kind,elite:true},stage);const m=enemy.pose({...motionInput,wid:-1,wind:.8,stagger:.5},null);assert.match(m.action,/^cast:/);assert.ok(enemy.glow.emissiveIntensity>1);enemy.dispose();}
 }
});

test('第一人称复用动作采样：松手、接触、移出、装回、归位，主手不漂移',()=>{
 for(const style of ['voxel','frontier'])for(const wid of [0,1]){
  const h=firstPersonHands(style,'red',wid),carrier=new Group(),profile=VIEW_EQUIPMENT_MOTION[wid];carrier.add(h.root);
  const base={...motionInput,view:true,wid},evaluate=p=>{const motion=sampleCharacterMotion(p);carrier.position.copy(motion.carrier);carrier.quaternion.copy(motion.carrierQ);h.update(motion,carrier);assert.ok(point(h.anchors[0]).distanceTo(carrier.localToWorld(vec(profile.main)))<1e-6);return motion;};
  evaluate(base);const before=point(h.anchors[1]),finger=h.fingerSets[1][0].segments[0].node,hold=finger.quaternion.clone();
  const release=evaluate({...base,reload:1,rp:.13});assert.ok(release.curl[0]<.05);assert.ok(hold.angleTo(finger.quaternion)>.5);
  evaluate({...base,reload:1,rp:.39});assert.ok(h.prop.visible);
  evaluate({...base,reload:1,rp:.75});assert.ok(point(h.anchors[1]).distanceTo(carrier.localToWorld(vec(profile.service)))<1e-6);
  evaluate(base);assert.ok(!h.prop.visible);assert.ok(before.distanceTo(point(h.anchors[1]))<1e-6);h.dispose();
 }
 const swing1=sampleCharacterMotion({...motionInput,wid:2,swing:.83}),swing2=sampleCharacterMotion({...motionInput,wid:2,swing:.61});assert.ok(swing1.carrier.distanceTo(swing2.carrier)>.30);assert.ok(swing1.carrierQ.angleTo(swing2.carrierQ)>1);
});

test('现成 KayKit 及缺关节模型由同一动作层驱动，不伪造指节',async()=>{
 const image=globalThis.createImageBitmap,self=globalThis.self;globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1});
 try{for(const f of ['kaykit-operative.glb','kaykit-elite.glb']){
  const data=await readFile(new URL(f,import.meta.url)),asset=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),''),root=new Group();
  root.add(asset.scene);asset.scene.rotation.y=Math.PI;asset.scene.scale.setScalar(.80);const {rig,arms}=bindKayKitRig(root,asset.scene,1.73);
  assert.deepEqual(rig.capabilities.fingers,[0,0]);assert.deepEqual(rig.capabilities.elbow,[true,true]);assert.deepEqual(rig.capabilities.legs,[true,true]);
  for(const wid of [0,1])gripChecks(rig,root,arms,{...motionInput,wid});
 }}finally{if(image===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=image;if(self===undefined)delete globalThis.self;else globalThis.self=self;}
 const root=new Group(),upper=new Group(),end=new Group();root.add(upper);upper.add(end);upper.position.set(.35,1.2,0);end.position.y=-.45;
 const rig=createHumanoidRig(root,{arms:[null,{upper,end}]}),gear=new Group();assert.deepEqual(rig.capabilities.elbow,[false,false]);assert.equal(rig.capabilities.support,false);
 for(const p of [{}, {low:true}, {slide:true}, {swing:.63,wid:2}, {reload:1,rp:.5}, {run:1}]){rig.apply({...motionInput,...p},gear);assert.ok(point(rig.mount).toArray().every(Number.isFinite));assert.equal(gear.parent,rig.mount);}
});

test('三角洲干员蒙皮骨架接入共享动作层，握持与挂点坐标成立',async()=>{
 const image=globalThis.createImageBitmap,self=globalThis.self;globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1});
 try{
  const data=await readFile(new URL('delta-operator.glb',import.meta.url)),asset=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),''),root=new Group();
  root.add(asset.scene);asset.scene.rotation.y=Math.PI;asset.scene.scale.setScalar(1);
  const {rig,arms}=bindDeltaRig(root,asset.scene,1.85);
  assert.deepEqual(rig.capabilities.fingers,[0,0]);assert.deepEqual(rig.capabilities.elbow,[true,true]);assert.deepEqual(rig.capabilities.wrist,[true,true]);assert.deepEqual(rig.capabilities.legs,[true,true]);
  assert.equal(arms[0].slot.name,'grip_LeftHand');assert.equal(arms[1].slot.name,'grip_RightHand');
  for(const wid of [0,1])gripChecks(rig,root,arms,{...motionInput,wid});
 }finally{if(image===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=image;if(self===undefined)delete globalThis.self;else globalThis.self=self;}
});

test('五十关递进、25 个不同精英技能，且每层楼梯上下可通过',()=>{
 assert.equal(STAGES.length,50);assert.equal(STAGE_COUNT,50);assert.equal(FINAL_STAGE,49);
 assert.equal(new Set(STAGES.flatMap(s=>s.elites.map(e=>e[1]))).size,25);
 for(let i=0;i<STAGES.length;i++){const w=makeWorld(i);assert.equal(w.patrols.length,5);
  if(!w.stairs.length)continue; // 单层蓝图关卡没有楼梯组，跳过上下行检查
  for(const s of w.stairs){const p={x:s.x,y:s.y,z:s.start+.9,yaw:0};for(let j=0;j<180;j++)locomotion(p,{z:1},step,w,{on:false},{});assert.ok(p.y>=s.y+3.95,`${i}/${s.id} 上行 ${JSON.stringify(p)}`);
   Object.assign(p,{x:s.x,y:s.y+4,z:s.end-.78,yaw:0,grounded:true,stance:'stand'});for(let j=0;j<180;j++)locomotion(p,{z:-1},step,w,{on:false},{});assert.ok(Math.abs(p.y-s.y)<.08,`${i}/${s.id} 下行 ${JSON.stringify(p)}`);}
 }
});
test('楼梯上加速移动并连续跳跃不会穿透楼梯坠落到下层',()=>{
 for(let i=0;i<STAGES.length;i++){
  const w=makeWorld(i),m={on:false};
  for(const s of w.stairs)for(const [every,phase] of [[10,0],[14,3],[21,5],[33,8]]){
   const p={x:s.x,y:s.y,z:s.start+.9,yaw:0};
   for(let j=0;j<280;j++){
    locomotion(p,{z:1,sprint:true,jump:(j%every===phase)},step,w,m,{});
    const expected=s.y+Math.max(0,Math.min(1,(s.start-p.z)/10))*4;
    if(p.z>s.end-.3&&p.z<s.start+.2)assert.ok(p.y>=expected-.05,`${i}/${s.id} 第 ${j} 帧穿透楼梯 y=${p.y} expected=${expected} z=${p.z}`);
    if(p.z<s.end-.8)break;
   }
  }
 }
});
test('楼梯两侧护栏阻挡侧滑坠落与钻入梯井',()=>{
 for(let i=0;i<STAGES.length;i++){
  const w=makeWorld(i),m={on:false},d={};
  if(!w.stairs.length)continue; // 无楼梯组的关卡无需护栏检查
  for(const s of w.stairs){
   const z=(s.start+s.end)/2,edge=s.w/2-.3;
   assert.equal(fits(w,m,d,s.x,s.y+2,z,1.73),true,`${i}/${s.id} 梯面中线应可站立`);
   for(const y of [s.y,s.y+2]){
    assert.equal(fits(w,m,d,s.x+edge,y,z,1.73),false,`${i}/${s.id} 右侧护栏应阻挡 y=${y}`);
    assert.equal(fits(w,m,d,s.x-edge,y,z,1.73),false,`${i}/${s.id} 左侧护栏应阻挡 y=${y}`);
   }
  }
 }
});
test('楼梯护栏与踏板无共面重叠，级深等于级距（防 z-fighting 闪缩）',()=>{
 for(let i=0;i<STAGES.length;i++){
  const w=makeWorld(i),st=w.parts.filter(b=>b.kind==='step'&&b.w===3.2),rl=w.parts.filter(b=>b.kind==='rail'&&b.w===.28);
  assert.equal(st.length,w.stairs.length*16,`第 ${i+1} 关每组楼梯应生成 16 级踏板`);
  assert.equal(rl.length,st.length*2,`第 ${i+1} 关每级踏板应配 2 个护栏`);
  assert.ok([...st,...rl].every(b=>Math.abs(b.d-.625)<1e-9),`第 ${i+1} 关级深应严格等于级距，避免相邻级重叠`);
  for(const s of st)for(const r of rl){
   if(Math.abs(r.z-s.z)>=.625||Math.abs(Math.abs(r.x-s.x)-1.5)>.01)continue;
   assert.ok(Math.abs(Math.abs(r.x-s.x)+r.w/2-s.w/2)>.01,`第 ${i+1} 关 ${r.id} 外侧面与 ${s.id} 侧面共面`);
  }
 }
});
test('49 关蓝图宏观结构差异：key、层数、场地类型与尺寸各异，室内关卡不嵌小房子',()=>{
 const partSig=b=>[b.kind,b.x,b.y,b.z,b.w,b.h,b.d].join('|');
 const worlds=STAGES.map((_,i)=>makeWorld(i)),sets=worlds.map(w=>new Set(w.parts.map(partSig)));
 assert.equal(worlds[0].topo.key,'hall','第 1 关仍为 legacy 大厅骨架');
 assert.equal(new Set(sets.map(s=>[...s].sort().join('#'))).size,50,'50 关几何签名应各不相同，地形不只差配色');
 assert.equal(new Set(worlds.slice(1).map(w=>w.topo.key)).size,49,'49 关蓝图结构 key 应各不相同');
 assert.ok(new Set(worlds.slice(1).map(w=>w.topo.levels)).size>=3,'蓝图关卡层数应覆盖 1/2/3/4 层中至少 3 档');
 assert.ok(new Set(worlds.slice(1).map(w=>w.topo.site)).size>=3,'蓝图关卡场地类型应至少 3 种');
 assert.ok(new Set(worlds.slice(1).map(w=>w.topo.hx+':'+w.topo.hz)).size>=8,'蓝图关卡场地尺寸应至少 8 种组合');
 for(let i=1;i<worlds.length;i++){
  const w=worlds[i],bp=blueprintOf(i);
  if(w.topo.site!=='indoor')continue;
  assert.ok(bp,`第 ${i+1} 关缺少蓝图`);
  assert.ok(Array.isArray(bp.houses)&&bp.houses.length===0,`第 ${i+1} 关室内主楼蓝图不得含独立小房子`);
  assert.ok(!w.stairs.some(s=>/^bp-hs/.test(s.id)),`第 ${i+1} 关室内关卡不应生成小房子楼梯结构`);
 }
});
test('49 关蓝图结构契约：校验通过、室内与小房子互斥、levels 公式与 world.topo 一致',()=>{
 const check=validateBlueprints();assert.equal(check.ok,true,check.errors.join('; '));
 assert.equal(BLUEPRINTS.length,50);assert.equal(BLUEPRINT_COUNT,49);assert.equal(BLUEPRINTS[0],null,'第 1 关沿用 legacy 骨架');
 for(let i=1;i<=BLUEPRINT_COUNT;i++){
  const bp=blueprintOf(i);assert.ok(bp,`第 ${i+1} 关缺少蓝图`);
  if(bp.site==='indoor'){
   assert.ok(Array.isArray(bp.houses)&&bp.houses.length===0,`第 ${i+1} 关 indoor 蓝图不得含 houses`);
   assert.ok(bp.main&&typeof bp.main==='object',`第 ${i+1} 关 indoor 蓝图需要主楼`);
  }else{
   assert.equal(bp.main,null,`第 ${i+1} 关非 indoor 蓝图不得含主楼`);
   assert.ok(Array.isArray(bp.houses),`第 ${i+1} 关非 indoor 蓝图 houses 必须是数组`);
  }
  const houses=Array.isArray(bp.houses)?bp.houses:[];
  const expected=bp.main?bp.main.levels:Math.max(1,...houses.map(h=>Array.isArray(h)?h[4]:h.levels));
  assert.equal(bp.levels,expected,`第 ${i+1} 关 levels 应等于 ${bp.main?'main.levels':'max(1,...houses.levels)'}`);
  assert.equal(makeWorld(i).topo.levels,bp.levels,`第 ${i+1} 关 world.topo.levels 应与蓝图一致`);
 }
});
test('五十关布怪不嵌入障碍：每只怪可站立、可移动、楼层正确且回巢点安全',()=>{
 const mobHeight=e=>e.kind==='boss'?3.35:e.kind==='crawler'?.78:e.kind==='twin'?1.9:e.elite?1.98:1.57;
 let count=0;
 for(let n=0;n<STAGE_COUNT;n++){
  const r=makeRoom('local',true);addPlayer(r,'p','先锋');startStage(r,n);
  const decks=r.world.parts.filter(b=>b.solid&&(b.kind==='deck'||b.kind==='foundation'));
  const onFloor=(x,y,z)=>decks.some(b=>Math.abs(b.y+b.h*.5-y)<.05&&Math.abs(x-b.x)<=b.w*.5-.4&&Math.abs(z-b.z)<=b.d*.5-.4);
  const mobs=Object.values(r.mob);assert.ok(mobs.length>0,`第 ${n+1} 关应有怪物`);
  for(const e of mobs){
   count++;
   assert.equal(fits(r.world,r.m,r.destroyed,e.x,e.y,e.z,mobHeight(e),.39),true,`第 ${n+1} 关 ${e.id}/${e.kind} 嵌入障碍 @${e.x},${e.y},${e.z}`);
   assert.ok([0,.82,-.82,1.45,-1.45].some(a=>{
    const x=e.x+Math.sin(a)*3.4/60,z=e.z+Math.cos(a)*3.4/60;
    return fits(r.world,r.m,r.destroyed,x,e.y,z,1.58,.39);}),`第 ${n+1} 关 ${e.id}/${e.kind} 无法移动`);
   assert.ok(onFloor(e.x,e.y,e.z)&&Math.abs(support(r.world,r.m,r.destroyed,e.x,e.z,e.y+.06)-e.y)<=.05,`第 ${n+1} 关 ${e.id}/${e.kind} 悬空或错层`);
   assert.ok(Math.hypot(e.x-e.home.x,e.z-e.home.z)<.01,`第 ${n+1} 关 ${e.id} 回巢点不在安全位置`);
  }
 }
 assert.ok(count>=700,'五十关怪物总量应覆盖每关多层布怪');
});
test('五十关合法性：16 个模板、分区机关、三档掩体、坐标边界与碰撞索引逐关校验',()=>{
 assert.equal(Object.keys(WORLD_TEMPLATES).length,16,'模板注册表应为 16 个');
 assert.equal(new Set(STAGES.map(s=>s.template)).size,16,'50 关覆盖 16 个模板');
 for(let i=0;i<STAGES.length;i++){
  const cfg=STAGES[i];
  assert.equal(cfg.elites.length,5,`第 ${i+1} 关应有 5 个精英`);
  assert.ok(cfg.elites.every(([,k])=>ELITE_KINDS.includes(k)),`第 ${i+1} 关精英 kind 非法`);
  assert.ok(Object.hasOwn(WORLD_TEMPLATES,cfg.template),`第 ${i+1} 关模板 ${cfg.template} 未注册`);
  assert.ok(ZONES.has(cfg.zone),`第 ${i+1} 关 zone 非法 ${cfg.zone}`);
  assert.ok(MATS.has(cfg.mat),`第 ${i+1} 关 mat 非法 ${cfg.mat}`);
  assert.ok(MECHANICS.has(cfg.mechanic),`第 ${i+1} 关 mechanic 非法 ${cfg.mechanic}`);
  assert.equal(cfg.final===true,i===FINAL_STAGE,`第 ${i+1} 关 final 标记`);
  assert.equal(cfg.colors.length,5);assert.ok(cfg.colors.every(c=>Number.isInteger(c)&&c>=0&&c<=0xffffff));
  const w=makeWorld(i),topo=w.topo,hx=topo?.hx??24,hz=topo?.hz??26;
  const maxY=topo?(topo.levels-1)*(topo.floorH??4)+3.6:12;
  assert.equal(w.cfg,cfg);assert.equal(w.patrols.length,5);
  for(const type of ['main','exit'])assert.ok(w.pads.some(p=>p.type===type),`第 ${i+1} 关缺少 ${type} pad`);
  assert.ok(w.grid instanceof Map&&w.grid.size>0&&Array.isArray(w.solids)&&w.solids.length>0&&Array.isArray(w.moving),`第 ${i+1} 关碰撞索引不可用`);
  assert.ok(w.solids.every(b=>b.solid!==false));
  assert.equal(fits(w,{on:false},{},w.spawn.x,w.spawn.y,w.spawn.z,STANCES.stand),true,`第 ${i+1} 关出生点应可站立`);
  const count={prone:0,crouch:0,stand:0};
  for(const b of w.parts){
   assert.ok(PART_KINDS.has(b.kind),`第 ${i+1} 关 ${b.id} 材质 kind 非法 ${b.kind}`);
   assert.ok([b.x,b.y,b.z,b.w,b.h,b.d].every(Number.isFinite),`第 ${i+1} 关 ${b.id} 坐标非有限数`);
   assert.ok(Math.abs(b.x)+b.w/2<=hx+.85&&Math.abs(b.z)+b.d/2<=hz+.85,`第 ${i+1} 关 ${b.id} 坐标越界（场地 ±${hx}/±${hz}）`);
   assert.ok(b.y-b.h/2>=-.5&&b.y+b.h/2<=maxY,`第 ${i+1} 关 ${b.id} 高度越界（上限 ${maxY}）`);
   if(b.tier){
    assert.ok(COVER_TIERS.includes(b.tier),`第 ${i+1} 关 ${b.id} 档位非法 ${b.tier}`);
    assert.ok(Math.abs(b.y+b.h/2-(b.base??(b.y-b.h/2))-COVER_HEIGHTS[b.tier])<1e-9,`第 ${i+1} 关 ${b.id} ${b.tier} 高度不精确`);
    count[b.tier]++;
   }else if(['sand','crate','cart'].includes(b.kind))assert.fail(`第 ${i+1} 关 ${b.id} ${b.kind} 缺少 tier`);
  }
  for(const tier of COVER_TIERS)assert.ok(count[tier]>0,`第 ${i+1} 关缺少 ${tier} 掩体`);
  if((i%6===0||i===FINAL_STAGE)&&w.stairs.length){
   const s=w.stairs[0],m={on:false},p={x:s.x,y:s.y,z:s.start+.9,yaw:0};
   for(let j=0;j<180;j++)locomotion(p,{z:1},step,w,m,{});assert.ok(p.y>=s.y+3.95,`第 ${i+1} 关 ${s.id} 上行失败`);
   Object.assign(p,{x:s.x,y:s.y+4,z:s.end-.78,yaw:0,grounded:true,stance:'stand'});
   for(let j=0;j<180;j++)locomotion(p,{z:-1},step,w,m,{});assert.ok(Math.abs(p.y-s.y)<.08,`第 ${i+1} 关 ${s.id} 下行失败`);
  }
 }
});
test('站、蹲、趴、冲刺滑铲、跳跃、掩体和排水物理',()=>{
 const w=makeWorld(0),m={on:false},dead={};
 // 第 2 关改为蓝图结构，低闸与掩体改从第 1 关 legacy 骨架动态取位，保持三档站姿与机关语义。
 const low=w.parts.find(b=>b.solid&&b.active&&b.y-b.h/2>=STANCES.prone&&b.y-b.h/2<STANCES.crouch-.11);
 assert.ok(low,'第 1 关应保留仅容趴姿通过的低闸');
 assert.equal(fits(w,m,dead,low.x,0,low.z,STANCES.stand),false);assert.equal(fits(w,m,dead,low.x,0,low.z,STANCES.crouch),false);assert.equal(fits(w,m,dead,low.x,0,low.z,STANCES.prone),true);
 const gate=w.parts.find(b=>b.active);assert.ok(gate,'第 1 关应保留机关部件');
 assert.equal(partActive(gate,m,dead),true);dead[gate.active==='cable'?'service-cable':gate.id]=1;assert.equal(partActive(gate,m,dead),false);
 assert.equal(fits(w,m,dead,low.x,0,low.z,STANCES.stand),true,'机关解除后低闸处可站立通行');
 const p={x:0,y:0,z:22,yaw:0};locomotion(p,{jump:true},step,w,m,dead);assert.ok(p.y>.03);assert.equal(p.grounded,false);for(let i=0;i<70;i++)locomotion(p,{},step,w,m,dead);assert.equal(p.grounded,true);
 locomotion(p,{crouch:true},step,w,m,dead);assert.equal(p.stance,'crouch');locomotion(p,{prone:true},step,w,m,dead);assert.equal(p.stance,'prone');locomotion(p,{},step,w,m,dead);locomotion(p,{sprint:true,slide:true,z:1},step,w,m,dead);assert.equal(p.stance,'slide');assert.ok(p.energy<=85);
 assert.equal(rayWorld(w,m,{}, {x:-8,y:1.37,z:2},{x:0,y:0,z:-1},11).part.kind,'steel');
 const b=w.parts.find(b=>b.tier==='crouch'&&b.y<1&&b.solid&&!b.move);assert.ok(b,'第 1 关应有蹲姿掩体');
 const origin={x:b.x,y:1.1,z:b.z+b.d/2+2};assert.equal(rayWorld(w,m,{},origin,{x:0,y:0,z:-1},4).part.id,b.id);assert.notEqual(rayWorld(w,m,{[b.id]:1},origin,{x:0,y:0,z:-1},4).part?.id,b.id);
});
test('独立滑铲不依赖冲刺，平地约 5 米，空中短按可在落地触发',()=>{
 const w=makeWorld(0),m={on:false},p={x:16,y:0,z:24,yaw:0};
 locomotion(p,{slide:true},step,w,m,{});assert.equal(p.stance,'slide');for(let i=1;i<63;i++)locomotion(p,{},step,w,m,{});assert.ok(Math.abs(p.z-19)<.02);
 Object.assign(p,{x:16,y:.12,z:24,grounded:false,vy:-1,stance:'stand',slide:0,energy:100});locomotion(p,{slide:true,z:1},step,w,m,{});for(let i=0;i<12;i++)locomotion(p,{z:1},step,w,m,{});assert.equal(p.stance,'slide');
});
test('低管道能恢复站姿，夹入实体可在暂停时脱困',()=>{
 const r=makeRoom('local',true);r.m.on=true;r.mob={};
 // 第 2 关换成蓝图后低管道不再固定，改从第 1 关 legacy 骨架动态取低闸位置验证趴姿穿行后恢复站姿。
 const low=r.world.parts.find(b=>b.solid&&b.active&&b.y-b.h/2>=STANCES.prone&&b.y-b.h/2<STANCES.crouch-.11);
 assert.ok(low,'第 1 关应保留仅容趴姿通过的低闸');
 const p=addPlayer(r,'solo','先锋');
 Object.assign(p,{x:low.x,y:0,z:low.z+low.d/2+1.5,yaw:0});for(let i=0;i<170;i++){move(r,p,{z:1,prone:true});tick(r,step);}assert.ok(p.z<low.z-low.d/2-.5,`趴姿应从低闸下方穿出 ${JSON.stringify(p)}`);move(r,p,{});tick(r,step);assert.equal(p.stance,'stand');
 const block=r.world.parts.find(b=>b.solid&&!b.move&&b.y>0&&b.h>.5&&b.w<3&&b.d<3);
 assert.ok(block,'第 1 关应有可卡入的实体');
 p.safe={x:0,y:0,z:23};Object.assign(p,{x:block.x,y:block.y-block.h/2,z:block.z,stance:'prone'});act(r,p,'pause');act(r,p,'unstuck');assert.equal(p.z,23);assert.equal(p.stance,'stand');assert.equal(p.teleport,1);
});
test('慢弹可被侧移躲过，同队无伤、敌队击倒计分并重生',()=>{
 const r=makeRoom('PVP'),p=addPlayer(r,'a','甲','blue'),friend=addPlayer(r,'b','乙','blue'),enemy=addPlayer(r,'c','丙','red');r.mob={};
 Object.assign(p,{x:16,y:0,z:24,yaw:0,pitch:-.06,weapon:0});Object.assign(friend,{x:16,y:0,z:21,immune:0});Object.assign(enemy,{x:16,y:0,z:10,immune:0,armor:0,health:10});
 move(r,p,{fire:true});tick(r,step);move(r,p,{});assert.equal(enemy.health,10);assert.equal(Object.keys(r.bullets).length,1);
 for(let i=0;i<33;i++){move(r,enemy,{x:-1});tick(r,step);}assert.equal(enemy.health,10);assert.equal(friend.health,100);
 Object.assign(enemy,{x:16,y:0,z:16});move(r,enemy,{});move(r,p,{fire:true});tick(r,step);move(r,p,{});run(r,.50);assert.equal(enemy.dead,true);assert.equal(p.pvpKills,1);assert.equal(friend.health,100);run(r,5);assert.equal(enemy.dead,false);assert.ok(enemy.x>0);
});
test('怪物远程攻击也有飞行时间，并会被钢板挡住',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');const e=Object.values(r.mob).find(q=>q.kind==='grunt');r.mob={[e.id]:e};
 Object.assign(e,{x:16,y:0,z:16,cast:step});Object.assign(p,{x:16,y:0,z:24,immune:0,armor:0});tick(r,step);assert.equal(p.health,100);assert.equal(Object.values(r.bullets)[0].team,'monster');
 for(let i=0;i<42;i++){move(r,p,{x:-1});tick(r,step);}assert.equal(p.health,100);
 r.bullets={};Object.assign(e,{x:-8,y:0,z:-9,kind:'pierce',cast:r.time+step});Object.assign(p,{x:-8,y:0,z:2});move(r,p,{});tick(r,step);assert.equal(Object.keys(r.bullets).length,1);run(r,.8);assert.equal(Object.keys(r.bullets).length,0);assert.equal(p.health,100);
});
test('红砂货站可用短刀切断缆绳，打开低闸通道',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');const cable=r.world.parts.find(b=>b.cable),door=r.world.parts.find(b=>b.id==='service-shutter');
 Object.assign(p,{x:cable.x,y:0,z:cable.z+2,pitch:-.24,yaw:0,weapon:0});move(r,p,{fire:true});tick(r,step);move(r,p,{fire:false});assert.equal(partActive(door,r.m,r.destroyed),true);
 Object.assign(p,{weapon:2,wait:0});move(r,p,{fire:true});tick(r,step);assert.equal(partActive(door,r.m,r.destroyed),true,'刀伤害 30 一刀切不断 35 血缆绳');move(r,p,{fire:false});run(r,.5);
 move(r,p,{fire:true});tick(r,step);assert.equal(partActive(door,r.m,r.destroyed),false);assert.equal(r.destroyed[cable.id],1);
});

test('三种初始装备、快速点射、换弹、血包、单人暂停与天赋',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');assert.deepEqual(p.ammo,WEAPONS.map(w=>w.mag));move(r,p,{fire:true});move(r,p,{fire:false});tick(r,step);assert.equal(p.ammo[0],13);
 click(r,p,'reload');run(r,1.2);assert.equal(p.ammo[0],14);assert.equal(p.stock[0],83);click(r,p,'weapon',2);assert.equal(p.weapon,2);
 p.health=40;click(r,p,'heal');assert.equal(p.health,92);assert.equal(p.kit,0);act(r,p,'pause');const t=r.time;run(r,2);assert.equal(r.time,t);act(r,p,'pause');tick(r,step);assert.ok(r.time>t);
 p.points=1;click(r,p,'talent',2);assert.equal(p.defense,37);assert.equal(p.max,103);click(r,p,'respec');assert.equal(p.defense,30);assert.equal(p.points,1);
});
test('闸门工作、五十关顺序结算、双生只计一个目标、Boss 三阶段与撤离',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');
 // 蓝图关卡层数与墙体各不相同：楼层只从 topo.floors 取（优先较高层），并在场地内用 rayWorld 找一条 -z 方向、长约 2.1 米的无遮挡通道。
 const lane=(aimOff,dist=2.1)=>{
  const t=r.world.topo,mx=Math.max(1,t.hx-2),mz=Math.max(1,t.hz-2-dist),lim=(v,max)=>Math.max(-max,Math.min(max,v));
  const spread=f=>[0,1.8,-1.8,3.6,-3.6].map(o=>f+o);
  const xs=[0,.3,-.3,.6,-.6,.9,-.9].flatMap(f=>spread(f*mx)).map(v=>lim(v,mx));
  const szs=[0,.35,-.35,.7,-.7,1,-1].flatMap(f=>spread(f*mz)).map(v=>lim(v,mz));
  for(const y of [...t.floors].reverse())for(const x of xs)for(const sz of szs){
   const z=sz-dist,o={x,y:y+1.62,z:sz};
   if(rayWorld(r.world,r.m,r.destroyed,o,{x:0,y:0,z:-1},dist).part!==null)continue;
   const ad=aim(0,Math.atan2(aimOff-1.62,dist));
   if(rayWorld(r.world,r.m,r.destroyed,o,ad,dist/Math.abs(ad.z)).part!==null)continue;
   if(!fits(r.world,r.m,r.destroyed,x,y,sz,STANCES.stand))continue;
   return {x,y,z,aim:y+aimOff};
  }
  assert.fail(`战区 ${r.stage+1} 找不到无遮挡的射击通道`);
 };
 for(let level=0;level<=FINAL_STAGE;level++){
  assert.equal(r.stage,level);const pad=r.world.pads.find(a=>a.type==='main');Object.assign(p,{x:pad.x,y:pad.y,z:pad.z+1.1,interact:0,immune:r.time+10});click(r,p,'use');assert.equal(r.m.on,true);
  // 无遮挡通道让怪物 AI 也看得见玩家，先冻结本关怪物与弹幕/危险区，避免反射护罩、慢速泡泡或靶场杂物抢走子弹。
  for(const e of Object.values(r.mob))Object.assign(e,{stunUntil:r.time+100,attack:r.time+100,cast:0,ward:0});
  const list=Object.values(r.mob).filter(e=>e.elite);for(const e of list){
   if(e.kind==='twin'&&((Math.floor(r.time/3)%2===0)===!!e.shadow))r.time+=3.01;
   const ch=lane(1.52,2.1);r.bullets={};r.haz={};Object.assign(e,{x:ch.x,y:ch.y,z:ch.z,hp:1,open:r.time+100});shot(r,p,e,ch.aim,2.1);
  }
  assert.equal(r.elites,5,`战区 ${level+1} 精英计数`);if(level===FINAL_STAGE)break;
  assert.equal(r.ready,true);const exit=r.world.pads.find(a=>a.type==='exit');Object.assign(p,{x:exit.x,y:exit.y,z:exit.z+1.1,interact:0});click(r,p,'use');
 }
 assert.ok(p.level>1);assert.ok(p.mods[1]>=25,'五十关累计改件');
 // 五十关累计的大量改件会让单发弱点伤害直接击杀首领，先归一化到旧 5 关的量级再验三阶段。
 p.mods[1]=25;
 const b=r.mob.boss;assert.equal(b.phase,1);
 const bossShot=()=>{const ch=lane(2.2,2.1);r.bullets={};r.haz={};Object.assign(b,{x:ch.x,y:ch.y,z:ch.z,attack:r.time+100,cast:0,stunUntil:r.time+100});shot(r,p,b,ch.aim,2.1);};
 b.hp=b.max*.669;bossShot();assert.equal(b.phase,2);assert.equal(r.m.on,false);
 const blocked=b.hp;bossShot();assert.equal(b.hp,blocked);
 const panel=r.world.pads.find(a=>a.type==='main');Object.assign(p,{x:panel.x,y:panel.y,z:panel.z+1.1,interact:0});click(r,p,'use');b.hp=b.max*.329;bossShot();assert.equal(b.phase,3);
 b.hp=1;bossShot();assert.equal(b.hp,1);const vent=r.world.pads.find(a=>a.type==='vent');Object.assign(p,{x:vent.x,y:vent.y,z:vent.z+1.1,interact:0});click(r,p,'use');bossShot();assert.equal(r.mob.boss,undefined);assert.equal(r.ready,true);
 const exit=r.world.pads.find(a=>a.type==='exit');Object.assign(p,{x:exit.x,y:exit.y,z:exit.z+1.1,interact:0});click(r,p,'use');assert.equal(r.won,true);
});
test('开启下一关不要求清理完精英；最终关仍需击破首领撤离',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');
 const useExit=()=>{const exit=r.world.pads.find(a=>a.type==='exit');Object.assign(p,{x:exit.x,y:exit.y,z:exit.z+1.1,interact:0});click(r,p,'use');};
 useExit();assert.equal(r.stage,1);assert.equal(r.elites,0);assert.equal(r.ready,false);assert.equal(r.won,false);
 startStage(r,FINAL_STAGE);useExit();assert.equal(r.won,false);assert.equal(r.stage,FINAL_STAGE);assert.equal(r.boss,false);
 r.ready=true;useExit();assert.equal(r.won,true);
});
test('GM 切关：单人与联机战役直达指定战区，单挑与越界值无效',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');
 act(r,p,'gmStage',17);assert.equal(r.stage,17);assert.equal(r.elites,0);assert.equal(r.won,false);assert.equal(r.paused,false);
 act(r,p,'gmStage',999);assert.equal(r.stage,17);act(r,p,'gmStage',-1);assert.equal(r.stage,17);act(r,p,'gmStage',1.5);assert.equal(r.stage,17);
 const q=makeRoom('ROOM',false),a=addPlayer(q,'one','甲'),b=addPlayer(q,'two','乙');q.paused=true;a.vote=true;b.vote=true;
 act(q,a,'gmStage',29);assert.equal(q.stage,29);assert.equal(q.paused,false);assert.equal(a.vote,false);assert.equal(b.vote,false);
 const d=makeRoom('DUEL',false,'duel'),x=addPlayer(d,'x','X','blue');act(d,x,'gmStage',3);assert.equal(d.stage,0);assert.equal(d.mode,'duel');
});
test('首领重试保留进度；联机倒地救援、检查点一致投票',()=>{
 const r=makeRoom('ABC',false),p=addPlayer(r,'one','一'),q=addPlayer(r,'two','二');act(r,p,'pause');assert.equal(r.paused,false);act(r,q,'pause');assert.equal(r.paused,true);act(r,q,'pause');assert.equal(r.paused,false);
 q.down=r.time+10;q.health=0;p.interact=0;click(r,p,'use');assert.equal(q.down,0);assert.ok(q.health>0);
 startStage(r,FINAL_STAGE);r.elites=5;r.boss=true;r.retry=true;p.level=6;act(r,p,'retry');assert.equal(r.retry,false);assert.equal(r.stage,FINAL_STAGE);assert.equal(r.elites,5);assert.equal(r.mob.boss.phase,1);assert.equal(p.level,6);
});

async function ticket(base,name){const res=await fetch(base+'/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});assert.equal(res.status,200);return res.headers.get('set-cookie').split(';')[0];}
function connect(url,cookie){const ws=new WebSocket(url,{headers:{cookie}}),messages=[];ws.on('message',v=>messages.push(JSON.parse(v.toString())));return {ws,messages,async send(m,pred){ws.send(JSON.stringify(m));return await this.wait(pred);},async wait(fn){const end=Date.now()+3500;while(Date.now()<end){const j=messages.findIndex(fn);if(j>=0)return messages.splice(j,1)[0];await new Promise(r=>setTimeout(r,15));}throw new Error('未找到预期的服务器快照');}};}
test('真实 WebSocket：四人房、输入和机关双端同步、错误码与满房处理',async t=>{
 const {server,rooms,wss}=createGameServer();server.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{for(const ws of wss.clients)ws.terminate();await new Promise(done=>server.close(done));});const port=server.address().port;const url=`ws://127.0.0.1:${port}/room`;
 for(const path of ['/','/style.css','/world.mjs','/render.mjs','/client.mjs','/vendor/three.module.js','/vendor/three.core.js','/frontier-weapons.mjs','/frontier-props.mjs','/frontier-icons.mjs','/frontier-scene.mjs','/frontier-hud.css']){const res=await fetch(`http://127.0.0.1:${port}${path}`);assert.equal(res.status,200,path);await res.arrayBuffer();}
 assert.equal((await fetch(`http://127.0.0.1:${port}/package.json`)).status,404);
 for(const path of ['/characters.mjs','/character-motion.mjs','/relay-scene.mjs','/frontier-weapons.mjs','/frontier-props.mjs','/frontier-icons.mjs','/frontier-scene.mjs','/stages.mjs','/world-templates.mjs','/stage-data-a.mjs','/stage-data-b.mjs','/stage-data-c.mjs','/stage-data-d.mjs','/stage-data-e.mjs','/blueprints-d.mjs','/blueprints-e.mjs','/cover-kit.mjs','/maps-sci-fi.mjs','/maps-industrial.mjs','/maps-varied.mjs','/vendor/three-addons/loaders/GLTFLoader.js','/vendor/three-addons/utils/BufferGeometryUtils.js','/vendor/three-addons/utils/SkeletonUtils.js']){const asset=await fetch(`http://127.0.0.1:${port}${path}`);assert.equal(asset.status,200,path);assert.match(asset.headers.get('content-type'),/^text\/javascript/,path);await asset.arrayBuffer();}
 const skin=await fetch(`http://127.0.0.1:${port}/frontier-hud.css`);assert.match(skin.headers.get('content-type'),/^text\/css/);assert.match(await skin.text(),/^body\[data-ui-skin="frontier"\]/m);
 for(const path of ['/kaykit-operative.glb','/kaykit-elite.glb','/delta-operator.glb']){const asset=await fetch(`http://127.0.0.1:${port}${path}`);assert.equal(asset.status,200,path);assert.equal(asset.headers.get('content-type'),'model/gltf-binary');const data=Buffer.from(await asset.arrayBuffer());assert.equal(data.toString('ascii',0,4),'glTF');assert.equal(data.readUInt32LE(4),2);assert.equal(data.readUInt32LE(8),data.length);const doc=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));assert.ok(doc.skins.length);if(path==='/delta-operator.glb'){assert.ok(doc.nodes.some(x=>x.name==='LeftHand'));assert.ok(doc.nodes.some(x=>x.name==='Spine'));assert.equal(doc.animations,undefined);assert.ok(data.length<3_000_000);}else{assert.ok(doc.nodes.some(x=>x.name==='handslot.r'));assert.ok(doc.animations.some(x=>x.name==='2H_Ranged_Reload'));}}
 const base=`http://127.0.0.1:${port}`,unauth=new WebSocket(url);const [err]=await once(unauth,'error');assert.match(err.message,/401/);
 const cookie=await ticket(base,'先锋⚡');const info=await fetch(base+'/session',{headers:{cookie}});assert.deepEqual(await info.json(),{name:'先锋⚡'});
 const a=connect(url,cookie);await once(a.ws,'open');assert.match((await a.send({t:'create',team:'monster'},x=>x.t==='error')).text,/队/);
 const first=await a.send({t:'create',team:'blue',name:'伪装名'},x=>x.t==='state');assert.match(first.code,/^[A-Z0-9]{6}$/);assert.equal(first.players[0].name,'先锋⚡');
 const bs=[];for(let i=2;i<=4;i++){const team=i%2===0?'red':'blue',b=connect(url,await ticket(base,`成员${i}`));await once(b.ws,'open');bs.push(b);const s=await b.send({t:'join',team,code:first.code},x=>x.t==='state');assert.equal(s.players.length,i);assert.equal(s.players.find(p=>p.id===s.you).team,team);}
 const b=bs[0];await a.wait(x=>x.t==='state'&&x.players.length===4);const prev=first.players[0].z;
 const s=await a.send({t:'input',yaw:0,pitch:0,z:1,seq:77},x=>x.t==='state'&&x.players.find(p=>p.id===first.you)?.z<prev-.5);assert.equal(s.players.find(p=>p.id===first.you).seq,77);
 await b.wait(x=>x.t==='state'&&x.players.find(p=>p.id===first.you)?.z<prev-.5);
 const rr=rooms.get(first.code),pp=rr.players[first.you],main=rr.world.pads.find(x=>x.type==='main');Object.assign(pp,{x:main.x,y:main.y,z:main.z+1});
 await a.send({t:'act',a:'use'},x=>x.t==='state'&&x.m.on);await b.wait(x=>x.t==='state'&&x.m.on);
 const c=connect(url,await ticket(base,'观察者'));await once(c.ws,'open');assert.match((await c.send({t:'join',team:'red',code:'INVALID'},x=>x.t==='error')).text,/未找到/);assert.match((await c.send({t:'join',team:'red',code:first.code},x=>x.t==='error')).text,/已满/);
});

test('单挑地图：与常规地图同尺寸、三路与侧室连通、对称出生点',()=>{
 const w=makeDuelWorld('sand'),m={on:false},dead={};
 assert.equal(w.duel,true);assert.equal(w.pads.length,0);
 for(const [x,z] of [[0,22],[0,-22],[-20,0],[20,0],[0,0],[-12,-12],[12,-12],[-12,12],[12,12],[-19,-10],[19,10]]){
  assert.equal(fits(w,m,dead,x,0,z,STANCES.stand),true,`可通行 ${x},${z}`);
 }
 assert.equal(fits(w,m,dead,-17,0,-21,1.73),false,'掩体箱应阻挡');
 const q=[[0,22]],seen=new Set(['0,22']);
 while(q.length){const [x,z]=q.shift();for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz,k=`${nx},${nz}`;if(Math.abs(nx)>22||Math.abs(nz)>24||seen.has(k))continue;if(!fits(w,m,dead,nx,0,nz,STANCES.stand))continue;seen.add(k);q.push([nx,nz]);}}
 assert.ok(seen.has('0,-22'),'南北出生点连通');
 for(const p of [[-12,-12],[12,-12],[-12,12],[12,12],[-20,0],[20,0]])assert.ok(seen.has(p.join(',')),`区域连通 ${p}`);
 const span=a=>{const s=a.solids;return [Math.max(...s.map(b=>b.x+b.w/2))-Math.min(...s.map(b=>b.x-b.w/2)),Math.max(...s.map(b=>b.z+b.d/2))-Math.min(...s.map(b=>b.z-b.d/2))]};
 const a=span(w),b=span(makeWorld(0));assert.ok(Math.abs(a[0]-b[0])<.5&&Math.abs(a[1]-b[1])<.5,`尺寸一致 ${a} vs ${b}`);
});

test('星环中继站：南北出生对称、两侧独立绕行、实体和装饰分离，重赛保留地图',()=>{
 const w=makeDuelWorld(),m={on:false},dead={};
 assert.equal(w.cfg,DUEL_MAPS.relay);assert.notDeepEqual(w.parts,makeDuelWorld('sand').parts);
 assert.equal(duelMapId('__proto__'),'relay');assert.equal(duelMapId(['relay']),'relay');
 assert.equal(mapKey({mode:'duel'}),'sand');assert.equal(mapKey({mode:'coop',stage:2,duelMap:'relay'}),2);
 for(const b of w.solids){assert.ok(w.solids.some(p=>p.x===-b.x&&p.z===-b.z&&p.y===b.y&&p.w===b.w&&p.h===b.h&&p.d===b.d),`非对称实体 ${b.id}`);}
 for(const side of [-1,1]){
  const q=[[0,22]],seen=new Set(['0,22']);
  for(let i=0;i<q.length;i++){const [x,z]=q[i];for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz,key=`${nx},${nz}`;if(nx*side<0||Math.abs(nx)>22||Math.abs(nz)>24||seen.has(key)||!fits(w,m,dead,nx,0,nz,STANCES.stand))continue;seen.add(key);q.push([nx,nz]);}}
  assert.ok(seen.has('0,-22')&&seen.has(`${side*20},0`),`侧道 ${side} 连通`);
 }
 assert.equal(rayWorld(w,m,dead,{x:0,y:1.6,z:10},{x:0,y:0,z:-1},19).part?.kind,'panel');
 assert.ok(w.solids.some(p=>p.art==='gateHeader'&&p.y-p.h/2>STANCES.stand));
 assert.equal(rayWorld(w,m,dead,{x:0,y:1.6,z:22},{x:0,y:.15,z:-.99},20).part,null,'出生视角能看见中央环阵');
 const room=makeRoom('RELAY',false,'duel'),p=addPlayer(room,'a','甲','blue'),q=addPlayer(room,'b','乙','red');
 assert.deepEqual([p.z,q.z],[22,-22]);room.won=true;act(room,p,'new');
 assert.equal(room.won,false);assert.equal(snapshot(room,p.id).duelMap,'relay');assert.equal(room.world.cfg,DUEL_MAPS.relay);
 assert.equal(makeRoom('SAND',false,'duel','sand').world.cfg,DUEL_MAPS.sand);
 assert.equal(makeRoom('UNKNOWN',false,'duel','unknown').world.cfg,DUEL_MAPS.relay);
});

test('单挑模式：阵亡 10 次判负、3 秒重生并带 2 秒无敌',()=>{
 const r=makeRoom('DUEL',false,'duel'),p=addPlayer(r,'a','甲','blue'),e=addPlayer(r,'b','乙','red');
 assert.equal(r.mode,'duel');assert.equal(Object.keys(r.mob).length,0);
 assert.deepEqual([p.x,p.z,p.yaw],[0,22,0]);assert.deepEqual([e.x,e.z,e.yaw],[0,-22,Math.PI]);
 assert.ok(e.immune-r.time>=1.9&&e.immune-r.time<=2.05,'开局带无敌');
 const setup=(att,vic)=>{Object.assign(att,{x:0,y:0,z:10,yaw:0,pitch:0,weapon:1,wait:0,reload:0,immune:r.time+5,stance:'stand',grounded:true,dead:false,down:false,pvpRespawn:0});att.ammo[1]=5;
  if(vic)Object.assign(vic,{x:0,y:0,z:7,armor:0,health:10,immune:0,dead:false,down:false,pvpRespawn:0});};
 const shoot=att=>{move(r,att,{fire:true});tick(r,step);move(r,att,{fire:false});run(r,.2);};
 setup(p,e);aimAt(p,e,0);shoot(p);
 assert.equal(e.dead,true);assert.equal(e.deaths,1);assert.equal(p.pvpKills,1);
 const remain=e.pvpRespawn-r.time;assert.ok(remain>2.7&&remain<=3.01,`3 秒后重生 remain=${remain}`);
 run(r,remain+.08);assert.equal(e.dead,false);assert.equal(e.pvpRespawn,0);assert.ok(Math.abs(e.x)<.01&&Math.abs(e.z+22)<.01,'回到赤红队出生点');
 assert.ok(e.immune-r.time>1.85&&e.immune-r.time<=2.01,'重生后 2 秒无敌');
 assert.equal(p.dead,false);
 // 无敌期间不受伤
 Object.assign(e,{x:0,z:7,y:0,armor:0,health:100});setup(p,null);aimAt(p,e,0);shoot(p);assert.equal(e.health,100,'无敌期间不掉血');
 e.immune=0;setup(p,null);aimAt(p,e,0);shoot(p);assert.ok(e.health<100,'无敌结束后正常受伤');
 // 连续阵亡直到 10 次
 run(r,3.05);assert.equal(e.dead,false);
 for(let i=2;i<=10;i++){
  setup(p,e);aimAt(p,e,0);shoot(p);assert.equal(e.deaths,i);
  if(i<10){assert.equal(r.won,false);run(r,3.05);assert.equal(e.dead,false);}
 }
 assert.equal(r.won,true);assert.equal(r.duelWinner,'blue');assert.equal(e.dead,true);
 act(r,p,'new');assert.equal(r.won,false);assert.equal(r.duelWinner,null);assert.equal(e.deaths,0);assert.equal(p.pvpKills,0);assert.equal(e.dead,false);
});

test('每 60 秒随机空投医疗包与护甲，落点合法且可拾取',()=>{
 const r=makeRoom('DUEL',false,'duel'),p=addPlayer(r,'a','甲','blue'),e=addPlayer(r,'b','乙','red');
 assert.equal(r.supplyAt,DUEL.supplyEvery);
 run(r,59.5);assert.equal(Object.keys(r.drops).length,0);
 run(r,.7);
 const list=Object.values(r.drops);assert.equal(list.length,2);
 assert.deepEqual(new Set(list.map(d=>d.kind)),new Set(['health','armor']));
 for(const d of list){assert.equal(d.y,0);assert.equal(fits(r.world,r.m,r.destroyed,d.x,0,d.z,STANCES.stand,.5),true,`落点合法 ${d.x},${d.z}`);assert.ok(Math.hypot(d.x-0,d.z-22)>5&&Math.hypot(d.x-0,d.z+22)>5,'远离玩家');}
 assert.ok(r.supplyAt>r.time+59&&r.supplyAt<=r.time+60.01);
 const armor=list.find(d=>d.kind==='armor'),health=list.find(d=>d.kind==='health');
 Object.assign(p,{x:armor.x,z:armor.z,armor:0});tick(r,step);assert.ok(p.armor>0,'拾取护甲补充');
 const kit=p.kit;Object.assign(p,{x:health.x,z:health.z});tick(r,step);assert.equal(p.kit,kit+1,'拾取医疗包补充');
 run(r,60.1);assert.equal(Object.values(r.drops).filter(d=>d.kind==='health').length>=1,true,'下一分钟继续刷新');
});

test('玩家子弹高速飞行，怪物弹丸改为较大的慢速泡泡',()=>{
 assert.equal(WEAPONS[0].speed,120);assert.equal(WEAPONS[1].speed,160);assert.equal(WEAPONS[0].damage,30);assert.equal(WEAPONS[1].damage,50);
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');const e=Object.values(r.mob).find(q=>q.kind==='grunt');r.mob={[e.id]:e};
 Object.assign(e,{x:16,y:0,z:16,cast:step});Object.assign(p,{x:16,y:0,z:24,immune:0,armor:0});tick(r,step);
 const bubble=Object.values(r.bullets)[0];
 assert.equal(bubble.team,'monster');assert.equal(bubble.bubble,true);assert.equal(bubble.speed,BUBBLE.speed,'怪物弹丸改为慢速泡泡');
 assert.equal(bubble.rad,BUBBLE.radius,'泡泡半径大于普通子弹');
 assert.ok(BUBBLE.radius>0.1&&BUBBLE.speed<24,'泡泡应更大更慢');
 const r2=makeRoom('PVP'),a=addPlayer(r2,'a','甲','blue'),b=addPlayer(r2,'b','乙','red');r2.mob={};
 Object.assign(a,{x:16,y:0,z:24,yaw:0,pitch:0,weapon:0,wait:0,immune:r2.time+2});a.ammo[0]=14;Object.assign(b,{x:16,y:0,z:16,immune:0,armor:0,health:100});
 aimAt(a,b,1);move(r2,a,{fire:true});tick(r2,step);move(r2,a,{fire:false});
 assert.equal(Object.values(r2.bullets)[0].speed,120,'手枪弹丸速度加倍为 120');
 run(r2,.2);assert.ok(b.health<100||b.dead,'8 米内 0.2 秒命中');
});
test('怪物慢速泡泡可被玩家子弹打破，破碎成小气泡事件且子弹被消耗',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');r.mob={};r.bullets={};
 Object.assign(p,{x:16,y:0,z:24,yaw:0,pitch:0,stance:'stand',grounded:true,weapon:0,wait:0,reload:0,immune:r.time+5,armor:0,health:100,dead:false,down:false});
 p.ammo[0]=14;
 r.bullets.bub1={id:'bub1',x:16,y:1.2,z:20,d:{x:0,y:0,z:-1},range:28,speed:BUBBLE.speed,n:10,team:'monster',owner:'mob',w:0,born:r.time-1,bubble:true,rad:BUBBLE.radius};
 aimAt(p,{x:16,z:20},1.2);move(r,p,{fire:true});tick(r,step);move(r,p,{fire:false});
 assert.equal(Object.keys(r.bullets).length,2,'玩家子弹与泡泡同时存在');
 run(r,.25);
 assert.equal(r.bullets.bub1,undefined,'泡泡应被子弹打破消失');
 const pops=r.ev.filter(e=>e.type==='pop');
 assert.equal(pops.length,1,'泡泡只破碎一次');
 assert.equal(pops[0].x,16);assert.ok(pops[0].z>18&&pops[0].z<=20.1,'破碎位置在泡泡处');assert.equal(pops[0].rad,BUBBLE.radius);
 assert.equal(Object.values(r.bullets).filter(b=>b.team!=='monster').length,0,'打破泡泡的子弹被消耗');
 // 未被打破的泡泡仍会缓慢命中玩家造成伤害
 const r2=makeRoom('local',true),q=addPlayer(r2,'solo','先锋');r2.mob={};r2.bullets={};
 Object.assign(q,{x:16,y:0,z:24,stance:'stand',immune:0,armor:0,health:100,dead:false,down:false});
 r2.bullets.bub2={id:'bub2',x:16,y:1.6,z:22,d:{x:0,y:0,z:1},range:28,speed:BUBBLE.speed,n:10,team:'monster',owner:'mob',w:0,born:r2.time-1,bubble:true,rad:BUBBLE.radius};
 run(r2,1);
 assert.ok(q.health<100||q.dead||q.down,'慢速泡泡命中玩家仍会造成伤害');
 assert.equal(r2.bullets.bub2,undefined,'泡泡命中后破碎消失');
});

test('子弹无重力：方向只由角色朝向决定，忽略客户端射线',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');r.mob={};r.bullets={};
 Object.assign(p,{x:16,y:0,z:24,yaw:0,pitch:.18,stance:'stand',grounded:true,weapon:0,wait:0,reload:0,immune:r.time+5});p.ammo[0]=14;
 const origin=[16,3,24],raw=[0,.9,-.3],len=Math.hypot(...raw),bad=raw.map(v=>v/len);
 command(r,p,{t:'input',yaw:0,pitch:.18,ray:[...origin,...bad],fire:true});tick(r,step);command(r,p,{t:'input',yaw:0,pitch:.18,fire:false,ray:[...origin,...bad]});
 const b=Object.values(r.bullets)[0];assert.ok(b,'应生成子弹');
 const eyeY=STANCES.stand-.11;
 assert.ok(Math.abs(b.x-16)<1e-9&&Math.abs(b.y-eyeY)<1e-9&&Math.abs(b.z-24)<1e-9,'子弹从角色眼位出发，不超出身体范围');
 const ed=aim(0,.18);
 assert.ok(Math.abs(b.d.x-ed.x)<1e-9&&Math.abs(b.d.y-ed.y)<1e-9&&Math.abs(b.d.z-ed.z)<1e-9,'方向等于角色朝向，与客户端射线无关');
 const ys=[b.y],zs=[b.z];
 for(let i=0;i<4;i++){tick(r,step);const cur=Object.values(r.bullets)[0];if(!cur)break;ys.push(cur.y);zs.push(cur.z);}
 assert.ok(ys.length>=3,'子弹应有连续飞行轨迹');
 for(let i=1;i<ys.length;i++){const dy=ys[i]-ys[i-1],dz=zs[i]-zs[i-1];assert.ok(Math.abs(dy-dz*ed.y/ed.z)<1e-9,`第 ${i} 步垂直位移应完全由方向决定 dy=${dy} dz=${dz}`);}
});

test('射击只按角色朝向判定：客户端射线被忽略，相机偏移不影响命中',()=>{
 const r=makeRoom('PVP'),p=addPlayer(r,'a','甲','blue'),q=addPlayer(r,'b','乙','red');r.mob={};r.bullets={};
 const eyeY=STANCES.stand-.11,pitchHit=Math.atan2(1.03-eyeY,10);
 const reset=()=>{Object.assign(p,{x:16,y:0,z:24,yaw:0,pitch:pitchHit,weapon:1,wait:0,reload:0,immune:r.time+5,stance:'stand',grounded:true,dead:false,down:false});p.ammo[1]=5;Object.assign(q,{x:16,y:0,z:14,armor:0,health:100,immune:0,dead:false,down:false,pvpRespawn:0});r.bullets={};};
 const fire=(yaw,pitch,ray)=>{Object.assign(p,{yaw,pitch,wait:0,reload:0});command(r,p,{t:'input',yaw,pitch,ray,fire:true});tick(r,step);command(r,p,{t:'input',yaw,pitch,ray,fire:false});run(r,.4);return q.health;};
 reset();assert.ok(fire(0,pitchHit,[17.15,2.72,23.2,-.9,-.1,-.42])<100,'第三人称相机射线偏离时，角色朝向命中');
 reset();const cam=[17.15,2.72,23.2],tgt=[16,1.03,14],v=tgt.map((x,i)=>x-cam[i]),l=Math.hypot(...v);
 assert.equal(fire(.35,0,[...cam,...v.map(x=>x/l)]),100,'角色朝向偏开时，即使相机射线对准目标也不命中');
 reset();Object.assign(p,{yaw:0,pitch:0,wait:0,reload:0});p.ammo[1]=5;r.bullets={};
 command(r,p,{t:'input',yaw:0,pitch:0,ray:[100,100,100,0,0,-1],fire:true});tick(r,step);command(r,p,{t:'input',yaw:0,pitch:0,fire:false});
 const b=Object.values(r.bullets)[0];assert.ok(b&&Math.abs(b.x-16)<1e-9&&Math.abs(b.y-eyeY)<1e-9&&Math.abs(b.z-24)<1e-9,'异常/偏移射线不改变起点');
 assert.ok(Math.abs(b.d.x)<1e-9&&Math.abs(b.d.y)<1e-9&&Math.abs(b.d.z+1)<1e-9,'方向仍为角色朝向');
});

test('真实 WebSocket：单挑房间模式、队伍与人数校验',async t=>{
 const {server,rooms,wss}=createGameServer();server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{for(const ws of wss.clients)ws.terminate();await new Promise(done=>server.close(done));});
 const base=`http://127.0.0.1:${server.address().port}`,url=`ws://127.0.0.1:${server.address().port}/room`;
 const a=connect(url,await ticket(base,'甲'));await once(a.ws,'open');
 const first=await a.send({t:'create',team:'blue',mode:'duel',duelMap:'relay'},x=>x.t==='state');
 assert.equal(first.mode,'duel');assert.equal(first.duelMap,'relay');assert.equal(first.players[0].deaths,0);assert.ok(first.supplyAt>0);assert.equal(rooms.get(first.code).world.cfg,DUEL_MAPS.relay);
 const list=await fetch(base+'/rooms').then(r=>r.json());assert.equal(list.rooms.find(r=>r.code===first.code).duelMap,'relay');
 const c=connect(url,await ticket(base,'丙'));await once(c.ws,'open');
 assert.match((await c.send({t:'join',team:'blue',code:first.code},x=>x.t==='error')).text,/分属|苍蓝队|赤红队/);
 const b=connect(url,await ticket(base,'乙'));await once(b.ws,'open');
 const s=await b.send({t:'join',team:'red',code:first.code,duelMap:'sand'},x=>x.t==='state');assert.equal(s.mode,'duel');assert.equal(s.duelMap,'relay');assert.equal(s.players.length,2);
 assert.equal((await a.wait(x=>x.t==='state'&&x.players.length===2)).duelMap,'relay');
 assert.match((await c.send({t:'join',team:'red',code:first.code},x=>x.t==='error')).text,/已满/);
 b.ws.close();await once(b.ws,'close');await a.wait(x=>x.t==='state'&&x.players.length===1);
 const rejoin=connect(url,await ticket(base,'乙'));await once(rejoin.ws,'open');
 assert.equal((await rejoin.send({t:'join',team:'red',code:first.code},x=>x.t==='state')).duelMap,'relay');
});

test('单挑模式：备弹无限，弹夹打空后需换弹，空投只刷新医疗包与护甲',()=>{
 const r=makeRoom('DUEL',false,'duel'),p=addPlayer(r,'a','甲','blue'),e=addPlayer(r,'b','乙','red');
 assert.equal(r.mode,'duel');assert.equal(r.world.items.length,0);
 Object.assign(p,{x:0,y:0,z:22,yaw:0,pitch:0,stance:'stand',grounded:true,immune:r.time+5,weapon:0,wait:0,reload:0,dead:false,down:false,pvpRespawn:0});
 aimAt(p,e,1);
 // 清空备弹，仍应自动换弹且备弹不被消耗
 Object.assign(p,{ammo:[2,5,0],stock:[0,0,0]});
 move(r,p,{fire:true});
 run(r,.6);move(r,p,{fire:false});
 assert.equal(p.ammo[0],0,'两发打空弹夹');assert.ok(p.reload>0,'空弹夹自动换弹');assert.deepEqual(p.stock,[0,0,0],'换弹不消耗备弹');
 run(r,1.1);
 assert.equal(p.reload,0);assert.equal(p.ammo[0],14,'换弹完成弹夹回满');assert.deepEqual(p.stock,[0,0,0]);
 // 持续开火多轮，不会因备弹耗尽而停火
 r.ev=[];for(let i=0;i<480;i++){if(i%20===0)move(r,p,{fire:true});tick(r,step);}move(r,p,{fire:false});
 const shots=r.ev.filter(x=>x.type==='shot'&&x.from===p.id).length;
 assert.ok(shots>=24,`持续输出 ${shots} 发`);assert.deepEqual(p.stock,[0,0,0]);
 // 多轮空投只有医疗包与护甲
 for(let i=0;i<4;i++){run(r,60.05);}
 const kinds=new Set(Object.values(r.drops).map(d=>d.kind));
 assert.deepEqual([...kinds].sort(),['armor','health']);
});

test('房间列表接口：展示模式、人数、容量与可加入状态，并过滤已结束房间',async t=>{
 const {server,rooms,wss}=createGameServer();server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{for(const ws of wss.clients)ws.terminate();await new Promise(done=>server.close(done));});
 const base=`http://127.0.0.1:${server.address().port}`,url=`ws://127.0.0.1:${server.address().port}/room`;
 const list=async()=>{const res=await fetch(base+'/rooms');assert.equal(res.status,200);return (await res.json()).rooms;};
 assert.deepEqual(await list(),[]);
 const a=connect(url,await ticket(base,'房主'));await once(a.ws,'open');
 const coop=await a.send({t:'create',team:'blue'},x=>x.t==='state');
 const duelOwner=connect(url,await ticket(base,'单挑甲'));await once(duelOwner.ws,'open');
 const duel=await duelOwner.send({t:'create',team:'red',mode:'duel'},x=>x.t==='state');
 let all=await list();assert.equal(all.length,2);
 const c=all.find(r=>r.code===coop.code),d=all.find(r=>r.code===duel.code);
 assert.deepEqual(c,{code:coop.code,mode:'coop',stage:0,players:1,max:4,blue:1,red:0,paused:false,joinable:true});
 assert.equal(d.mode,'duel');assert.equal(d.max,2);assert.equal(d.red,1);assert.equal(d.joinable,true);
 for(let i=0;i<3;i++){const w=connect(url,await ticket(base,'队友'+i));await once(w.ws,'open');await w.send({t:'join',team:i%2?'red':'blue',code:coop.code},x=>x.t==='state');}
 all=await list();const full=all.find(r=>r.code===coop.code);assert.equal(full.players,4);assert.equal(full.joinable,false);
 assert.equal(all[all.length-1].code,coop.code,'已满房间排在可加入房间之后');
 rooms.get(coop.code).won=true;all=await list();assert.equal(all.some(r=>r.code===coop.code),false,'已结束房间不再列出');
 const bad=await fetch(base+'/rooms',{method:'POST'});assert.equal(bad.status,405);
});

test('手枪射速对标三角洲：持续开火间隔约 0.1 秒（600 发/分）',()=>{
 assert.ok(Math.abs(WEAPONS[0].delay-.10)<1e-9,`手枪延迟 ${WEAPONS[0].delay}`);
 for(const dt of [1/60,1/30]){
  const r=makeRoom('rate',true),p=addPlayer(r,'solo','先锋');r.mob={};r.bullets={};
  Object.assign(p,{weapon:0,wait:0,reload:0,stance:'stand',grounded:true,immune:r.time+5});p.ammo[0]=14;
  const times=[];let last=0;
  for(let i=0;i<Math.round(1.5/dt);i++){
   command(r,p,{t:'input',yaw:0,pitch:0,fire:true});tick(r,dt);
   const n=r.ev.filter(x=>x.type==='shot'&&x.from===p.id).length;
   if(n>last){times.push(r.time);last=n;}
  }
  assert.ok(times.length>=14,`${Math.round(1/dt)}Hz 下 1.5 秒应打出至少 14 发，实际 ${times.length}`);
  const gaps=times.slice(1).map((t,i)=>t-times[i]);
  assert.ok(gaps.every(g=>Math.abs(g-.10)<.02),`间隔应约 0.1 秒，实际 ${gaps.slice(0,4).map(g=>g.toFixed(3)).join(',')}`);
 }
});

test('房间空闲超时销毁：空房进入宽限期、按码重连可恢复、在线保留、超时清除',async t=>{
 const {server,rooms,wss}=createGameServer({idleTTL:500,sweepInterval:60});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{for(const ws of wss.clients)ws.terminate();await new Promise(done=>server.close(done));});
 const port=server.address().port,base=`http://127.0.0.1:${port}`,url=`ws://127.0.0.1:${port}/room`;
 const a=connect(url,await ticket(base,'房主'));await once(a.ws,'open');
 const created=await a.send({t:'create',team:'blue'},x=>x.t==='state');const code=created.code;
 assert.equal(rooms.size,1);
 a.ws.close();await once(a.ws,'close');await new Promise(r=>setTimeout(r,120));
 assert.equal(rooms.size,1,'最后一人断开后房间应进入宽限期而非立即销毁');
 assert.equal(rooms.get(code).emptySince>0,true,'应记录空房起始时间');
 assert.deepEqual((await (await fetch(base+'/rooms')).json()).rooms,[],'空房不应出现在房间列表');
 const b=connect(url,await ticket(base,'重连'));await once(b.ws,'open');
 const back=await b.send({t:'join',code,team:'blue'},x=>x.t==='state');
 assert.equal(back.code,code,'宽限期内按原房间码应能重连');assert.equal(rooms.get(code).emptySince,0,'重连后应清空空房计时');
 await new Promise(r=>setTimeout(r,700));assert.equal(rooms.size,1,'有人在线时房间不应被销毁');
 b.ws.close();await once(b.ws,'close');await new Promise(r=>setTimeout(r,750));
 assert.equal(rooms.size,0,'无人在线超过超时后房间应被销毁');
});

test('第三人称视角不决定子弹起点，相机绕过掩体时子弹仍被掩体挡住',()=>{
 const wall={id:'wall',x:1,y:1.25,z:-.2,w:1,h:2.5,d:1.6,solid:true},floor={id:'floor',x:0,y:-.5,z:0,w:48,h:1,d:52,solid:true};
 const grid=new Map();for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)grid.set(`${i}:${j}`,[wall,floor]);
 const world={solids:[wall,floor],moving:[],grid,stairs:[],parts:[wall,floor]};
 const r=makeRoom('cover',true,'duel');r.world=world;r.mob={};r.bullets={};r.haz={};r.blocks={};r.destroyed={};
 const p=addPlayer(r,'a','甲','blue'),q=addPlayer(r,'b','乙','red');
 Object.assign(p,{x:0,y:0,z:0,yaw:-Math.PI/2,pitch:0,weapon:0,stance:'stand',wait:0,reload:0,immune:r.time+5});p.ammo[0]=14;
 Object.assign(q,{x:4,y:0,z:0,armor:0,health:100,immune:0,dead:false,down:false,pvpRespawn:0});
 const cam=[-5.2,2.02,1.15],cd=dirTo({x:cam[0],y:cam[1],z:cam[2]},{x:25,y:STANCES.stand-.11,z:0});
 command(r,p,{t:'input',yaw:-Math.PI/2,pitch:0,x:0,z:0,fire:true,ray:[...cam,cd.x,cd.y,cd.z]});tick(r,step);
 const b=Object.values(r.bullets)[0];assert.ok(b,'子弹仍会生成');
 assert.ok(Math.abs(b.x)<1e-9&&Math.abs(b.y-(STANCES.stand-.11))<1e-9&&Math.abs(b.z)<1e-9,'子弹起点在角色眼位，不跟随相机');
 command(r,p,{t:'input',yaw:-Math.PI/2,pitch:0,x:0,z:0,fire:false,ray:[...cam,cd.x,cd.y,cd.z]});
 for(let i=0;i<12;i++)tick(r,step);
 assert.ok(r.ev.some(e=>e.type==='impact'&&Math.abs(e.x-.5)<.2),'子弹被墙挡住');
 assert.ok(!r.ev.some(e=>e.type==='hurt'&&e.to===q.id),'墙后目标不受伤');
});

test('趴下目标按头、身、腿分部位命中，准心对准哪段身体就打中哪段',()=>{
 const floor={id:'floor',x:0,y:-.5,z:0,w:48,h:1,d:52,solid:true};
 const grid=new Map();for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)grid.set(`${i}:${j}`,[floor]);
 const world={solids:[floor],moving:[],grid,stairs:[],parts:[floor]};
 const shoot=height=>{
  const r=makeRoom('prone',true,'duel');r.world=world;r.mob={};r.bullets={};r.haz={};r.blocks={};r.destroyed={};
  const p=addPlayer(r,'a','甲','blue'),q=addPlayer(r,'b','乙','red');
  Object.assign(p,{x:0,y:0,z:10,yaw:0,pitch:0,weapon:0,stance:'stand',wait:0,reload:0,immune:r.time+5});p.ammo[0]=14;
  Object.assign(q,{x:0,y:0,z:7,yaw:0,pitch:0,stance:'prone',armor:0,health:100,immune:0,dead:false,down:false,pvpRespawn:0});
  command(r,q,{t:'input',yaw:0,pitch:0,prone:true,fire:false});tick(r,step);
  const e={x:0,y:STANCES.stand-.11,z:10},point={x:0,y:.2+height*Math.cos(1.44),z:7+height*Math.sin(1.44)},d=dirTo(e,point);
  const pitch=Math.atan2(point.y-e.y,e.z-point.z);
  command(r,p,{t:'input',yaw:0,pitch,fire:true,ray:[e.x,e.y,e.z,d.x,d.y,d.z]});tick(r,step);
  command(r,p,{t:'input',yaw:0,pitch,fire:false});
  for(let i=0;i<20;i++){command(r,q,{t:'input',yaw:0,pitch:0,prone:true,fire:false});tick(r,step);}
  return {health:q.health,hit:r.ev.find(x=>x.type==='hit'&&x.to===p.id)};
 };
 const head=shoot(1.60),torso=shoot(1.03),legs=shoot(.52);
 for(const [name,res] of [['头',head],['躯干',torso],['腿',legs]])assert.ok(res.hit,`瞄准趴下${name}部应命中`);
 assert.equal(head.hit.weak,true,'头部命中按弱点计');
 assert.equal(legs.hit.weak,false,'腿部命中不按弱点计');
 assert.ok(head.hit.z>torso.hit.z&&torso.hit.z>legs.hit.z,'命中点从头部到脚部依次靠近射手');
});

test('重启后登录态保持：同一密钥文件的旧 cookie 仍可用，密钥文件内容稳定',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'fpsgame-secret-')),file=join(dir,'secret');
 const start=async()=>{const s=createGameServer({secretFile:file});s.server.listen(0,'127.0.0.1');await once(s.server,'listening');return s;};
 const a=await start();const baseA=`http://127.0.0.1:${a.server.address().port}`;
 const cookie=await ticket(baseA,'房主');
 const before=(await (await fetch(baseA+'/session',{headers:{cookie}})).json()).name;
 assert.equal(before,'房主');
 const key1=await readFile(file);assert.ok(key1.length>=32,'密钥应持久化到文件');
 a.server.close();await once(a.server,'close');
 const b=await start();const baseB=`http://127.0.0.1:${b.server.address().port}`;
 t.after(async()=>{for(const ws of b.wss.clients)ws.terminate();await new Promise(done=>b.server.close(done));});
 const key2=await readFile(file);assert.deepEqual(key2,key1,'重启应复用同一密钥');
 const after=(await (await fetch(baseB+'/session',{headers:{cookie}})).json()).name;
 assert.equal(after,'房主','重启后旧 cookie 应仍有效');
 const c=connect(`ws://127.0.0.1:${b.server.address().port}/room`,cookie);await once(c.ws,'open');
 const room=await c.send({t:'create',team:'blue'},x=>x.t==='state');
 assert.equal(room.code.length,6,'旧 cookie 应能直接建房');
});
test('掩体三档高度与跳跃设计：趴姿掩体可跳上，蹲姿与站姿掩体不可跳上',()=>{
 assert.deepEqual(COVER_HEIGHTS,{prone:.8,crouch:1.4,stand:1.85});assert.deepEqual([...COVER_TIERS],['prone','crouch','stand']);
 assert.ok(Math.abs(JUMP.apex-JUMP.speed*JUMP.speed/(2*JUMP.gravity))<1e-12);
 assert.ok(STANCES.prone<COVER_HEIGHTS.prone&&COVER_HEIGHTS.prone<STANCES.crouch-.11);
 assert.ok(STANCES.crouch-.11<COVER_HEIGHTS.crouch&&COVER_HEIGHTS.crouch<STANCES.stand-.11);
 assert.ok(COVER_HEIGHTS.stand>=1.8);
 assert.ok(COVER_HEIGHTS.prone<JUMP.apex&&JUMP.apex<COVER_HEIGHTS.crouch,'跳跃顶点应高于趴姿掩体且低于蹲姿掩体');
 assert.ok(JUMP.apex+COVER_HEIGHTS.prone>COVER_HEIGHTS.stand,'从趴姿掩体顶可继续跳上站姿掩体');
 const w=makeWorld(0),m={on:false};
 const jumpToward=(x,z,dirX,dirZ)=>{const p={x,y:0,z,yaw:0};for(let i=0;i<150;i++){locomotion(p,{x:dirX,z:dirZ,jump:i===0},step,w,m,{});if(i>5&&p.grounded)break;}return p;};
 const prone=jumpToward(-12,11.5,0,1);assert.ok(Math.abs(prone.y-COVER_HEIGHTS.prone)<1e-6,`趴姿掩体应能跳上 ${JSON.stringify(prone)}`);assert.equal(prone.stance,'stand');assert.equal(prone.grounded,true);
 const crouch=jumpToward(4,20.5,0,1);assert.ok(crouch.y<.05,'蹲姿掩体不应能跳上');assert.ok(crouch.z>18.9);
 const stand=jumpToward(-5.4,-4,-1,0);assert.ok(stand.y<.05,'站姿掩体不应能跳上');assert.ok(stand.x>-7.4);
});
test('掩体遮挡分档生效，所有关卡与单挑地图掩体高度规范化',()=>{
 const w=makeWorld(0),m={on:false},dead={};
 const sees=(x,y,z,max=5)=>rayWorld(w,m,dead,{x,y,z},{x:0,y:0,z:-1},max).part;
 assert.ok(sees(-12,.45,12),'趴姿掩体应挡住趴姿眼位 0.45');assert.equal(sees(-12,.97,12),null,'蹲姿眼位 0.97 应越过趴姿掩体');
 assert.ok(sees(4,.97,21),'蹲姿掩体应挡住蹲姿眼位 0.97');assert.equal(sees(4,1.62,21),null,'站姿眼位 1.62 应越过蹲姿掩体');
 assert.ok(sees(-8,1.62,2,6),'站姿掩体应挡住站姿眼位 1.62');assert.ok(sees(-8,.45,2,6),'站姿掩体也应挡住趴姿视线');
 const worlds=STAGES.map((s,i)=>[`第 ${i+1} 关 ${s.name}`,makeWorld(i)]);
 worlds.push(['沙城对决',makeDuelWorld('sand')],['星环中继站',makeDuelWorld('relay')]);
 for(const [name,world] of worlds){
  const count={prone:0,crouch:0,stand:0};
  for(const b of world.solids){
   if(b.tier){
    assert.ok(COVER_TIERS.includes(b.tier),`${name}/${b.id} 档位非法 ${b.tier}`);
    const top=b.y+b.h/2,bottom=b.base??(b.y-b.h/2),h=top-bottom;
    assert.ok(Math.abs(h-COVER_HEIGHTS[b.tier])<1e-9,`${name}/${b.id} ${b.tier} 实际高度 ${h}`);
    count[b.tier]++;
   }else if(['sand','crate','cart'].includes(b.kind))assert.fail(`${name}/${b.id} ${b.kind} 缺少 tier`);
  }
  for(const tier of COVER_TIERS)assert.ok(count[tier]>0,`${name} 缺少 ${tier} 掩体`);
 }
});

test('子弹速度加倍、伤害提高 50%：玩家枪械与怪物弹丸同步调整',()=>{
 assert.equal(WEAPONS[0].speed,120);assert.equal(WEAPONS[1].speed,160);assert.equal(WEAPONS[0].damage,30);assert.equal(WEAPONS[1].damage,50);assert.equal(WEAPONS[2].damage,30);
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');const e=Object.values(r.mob).find(q=>q.kind==='grunt');r.mob={[e.id]:e};
 Object.assign(e,{x:16,y:0,z:16,cast:step});Object.assign(p,{x:16,y:0,z:24,immune:0,armor:0});tick(r,step);
 const b=Object.values(r.bullets)[0];assert.equal(BUBBLE.speed,18,'怪物泡泡速度 9 -> 18');assert.equal(b.speed,BUBBLE.speed);assert.ok(Math.abs(b.n-13*.75*.75)<1e-9,'怪物普通弹伤害 13*0.75*0.75');
 r.bullets={};e.cast=r.time+step;e.kind='hook';tick(r,step);assert.ok(Math.abs(Object.values(r.bullets)[0].n-13*.75)<1e-9,'钩射弹伤害 13*0.75');
 r.bullets={};e.cast=r.time+step;e.kind='pierce';tick(r,step);assert.ok(Math.abs(Object.values(r.bullets)[0].n-13*.75)<1e-9,'贯穿弹伤害 13*0.75');
 r.bullets={};e.kind='reflect';r.mob={[e.id]:e};
 Object.assign(e,{x:16,y:0,z:22,hp:500,max:500,ward:r.time+10,attack:r.time+999,cast:0});Object.assign(p,{x:16,y:0,z:24,yaw:0,pitch:-.08,weapon:0,wait:0,health:100,down:false,dead:false,immune:r.time+2});p.ammo[0]=14;
 move(r,p,{fire:true});tick(r,step);move(r,p,{fire:false});
 let rb;for(let i=0;i<15&&!rb;i++){rb=Object.values(r.bullets).find(q=>q.team==='monster');if(!rb)tick(r,step);}
 assert.ok(rb&&Math.abs(rb.n-11.25)<1e-9,'折镜反射弹伤害 11.25');
 const r2=makeRoom('PVP'),a=addPlayer(r2,'a','甲','blue'),c=addPlayer(r2,'c','丙','red');r2.mob={};
 Object.assign(a,{x:16,y:0,z:24,yaw:0,pitch:0,weapon:0,wait:0,immune:r2.time+2});a.ammo[0]=14;Object.assign(c,{x:16,y:0,z:16,immune:0,armor:0,health:100});
 move(r2,a,{fire:true});tick(r2,step);move(r2,a,{fire:false});
 const pb=Object.values(r2.bullets)[0];assert.equal(pb.speed,120);assert.equal(pb.n,30);
});
test('手雷拉引线后 4 秒内未投出会炸伤自己，第二次按键投出后落地引爆',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');const e=Object.values(r.mob).find(q=>q.kind==='grunt');r.mob={[e.id]:e};
 Object.assign(p,{x:16,y:0,z:24,yaw:0,pitch:0,immune:0,armor:0,health:100,grounded:true,stance:'stand',dead:false,down:false});
 Object.assign(e,{x:16,y:0,z:22,attack:r.time+999,cast:0,hp:62,max:62});
 assert.deepEqual(p.nades,NADES.map(n=>n.count));
 click(r,p,'throwable',0);
 assert.equal(p.nades[0],1);assert.ok(p.armed);assert.ok(Math.abs(p.armed.fuseAt-(r.time-step)-4)<1e-9,'引线 4 秒');
 run(r,3.8);assert.equal(r.ev.filter(x=>x.type==='boom').length,0);assert.equal(p.health,100);
 run(r,.3);
 const booms=r.ev.filter(x=>x.type==='boom');assert.equal(booms.length,1);assert.equal(booms[0].inHand,true);assert.equal(booms[0].kind,'frag');
 assert.ok(p.health<100,'手里没扔出会炸伤自己');assert.equal(r.mob[e.id],undefined,'附近怪物被炸死');assert.equal(p.kills,1);assert.equal(p.armed,null);
 const r2=makeRoom('local',true),q=addPlayer(r2,'solo','先锋');r2.mob={};
 Object.assign(q,{x:16,y:0,z:24,yaw:0,pitch:.2,immune:r2.time+99,grounded:true,stance:'stand'});
 click(r2,q,'throwable',0);click(r2,q,'throwable',0);
 assert.equal(Object.keys(r2.nades).length,1,'第二次按键投出手雷');assert.equal(q.armed,null);assert.equal(Object.values(r2.nades)[0].fuseAt,NADES[0].fuse,'引线计时延续');
 run(r2,4.1);
 const b=r2.ev.filter(x=>x.type==='boom');assert.equal(b.length,1);assert.equal(b[0].inHand,false);assert.ok(b[0].z<23,'已飞离手中并在前方爆炸');assert.equal(Object.keys(r2.nades).length,0);
});
test('燃烧弹生成火焰区域持续灼烧，闪光弹致盲玩家并眩晕怪物',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');const e=Object.values(r.mob).find(q=>q.kind==='grunt');r.mob={[e.id]:e};
 Object.assign(p,{x:16,y:0,z:24,yaw:0,pitch:-1.2,immune:0,armor:0,health:100,grounded:true,stance:'stand',dead:false,down:false});
 Object.assign(e,{x:16,y:0,z:23,attack:r.time+999,cast:0,hp:62,max:62});
 click(r,p,'throwable',1);click(r,p,'throwable',1);
 let fire=null;for(let i=0;i<40&&!fire;i++){tick(r,step);fire=Object.values(r.haz).find(h=>h.kind==='fire');}
 assert.ok(fire,'燃烧弹落地生成火焰');assert.ok(Math.abs(fire.end-fire.start-NADES[1].duration)<1e-9);
 const hp=e.hp,ph=p.health;run(r,2);
 assert.ok(e.hp<hp,'火焰灼烧怪物');assert.ok(p.health<ph,'站在火焰中玩家也受伤');
 const r2=makeRoom('local',true),q=addPlayer(r2,'solo','先锋');const m=Object.values(r2.mob).find(x=>x.kind==='grunt');r2.mob={[m.id]:m};
 Object.assign(q,{x:16,y:0,z:24,yaw:0,pitch:0,immune:r2.time+99,grounded:true,stance:'stand'});
 Object.assign(m,{x:16,y:0,z:10,attack:r2.time+999,cast:0,hp:62,max:62});
 click(r2,q,'throwable',2);click(r2,q,'throwable',2);
 let fl=null;for(let i=0;i<90&&!fl;i++){tick(r2,step);fl=r2.ev.find(x=>x.type==='flash');}
 assert.ok(fl,'闪光弹引爆');assert.ok(q.blindUntil>r2.time,'玩家被致盲');assert.ok(m.stunUntil>r2.time,'怪物被眩晕');
 const z0=m.z,shots=r2.ev.filter(x=>x.type==='enemyShot').length;run(r2,1);assert.ok(Math.abs(m.z-z0)<1e-6,'眩晕期间怪物无法行动');assert.equal(r2.ev.filter(x=>x.type==='enemyShot').length,shots);
});

test('投掷物可取消：取消收回库存，切枪自动取消，拉线时开火不射出子弹',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');const e=Object.values(r.mob).find(q=>q.kind==='grunt');r.mob={[e.id]:e};
 Object.assign(p,{x:16,y:0,z:24,yaw:0,pitch:0,immune:0,armor:0,health:100,grounded:true,stance:'stand',dead:false,down:false});Object.assign(e,{x:16,y:0,z:10,attack:r.time+999,cast:0});
 const start=p.nades[0];
 click(r,p,'throwable',0);assert.equal(p.nades[0],start-1);assert.ok(p.armed);
 click(r,p,'throwable',-1);assert.equal(p.armed,null);assert.equal(p.nades[0],start,'取消收回手雷');assert.equal(r.ev.filter(x=>x.type==='disarm').length,1);
 click(r,p,'throwable',1);assert.ok(p.armed);click(r,p,'weapon',1);assert.equal(p.armed,null);assert.equal(p.nades[1],NADES[1].count,'切枪自动取消并收回');
 Object.assign(p,{weapon:0,ammo:[14,5,0],wait:0,reload:0});const before=p.ammo[0];r.bullets={};
 click(r,p,'throwable',0);move(r,p,{fire:true});tick(r,step);move(r,p,{fire:false});assert.equal(p.ammo[0],before,'拉线时开火不消耗弹药');assert.equal(Object.keys(r.bullets).length,0,'拉线时开火不发射子弹');
 assert.equal(Object.keys(r.nades).length,0);
});

test('投掷弹道预测与服务器实际落点一致，并预测反弹与落地高度',()=>{
 const r=makeRoom('local',true),p=addPlayer(r,'solo','先锋');r.mob={};
 const eyeY=STANCES.stand-.11,a=aim(0,0.12),def=NADES[0],sp=def.speed,o={x:16+a.x*.4,y:eyeY+a.y*.4-.08,z:24+a.z*.4};
 const pred=predictThrow(r.world,r.m,r.destroyed,o,{x:a.x*sp,y:a.y*sp+def.up,z:a.z*sp},def.fuse,def.kind,def);
 assert.ok(pred.points.length>10,'预测轨迹包含足够采样点');assert.equal(pred.radius,def.radius);assert.ok(pred.dist>3,'预测出有效落点距离');
 Object.assign(p,{x:16,y:0,z:24,yaw:0,pitch:0.12,immune:0,armor:0,health:100,grounded:true,stance:'stand',dead:false,down:false});
 click(r,p,'throwable',0);click(r,p,'throwable',0);
 let boom=null;for(let i=0;i<480&&!boom;i++){tick(r,step);boom=r.ev.find(x=>x.type==='boom');}
 assert.ok(boom,'手雷引爆');assert.ok(Math.hypot(boom.x-pred.explode.x,boom.z-pred.explode.z)<.65,`预测落点与实际一致: 预测(${pred.explode.x.toFixed(2)},${pred.explode.z.toFixed(2)}) 实际(${boom.x.toFixed(2)},${boom.z.toFixed(2)})`);assert.ok(Math.abs(boom.y-pred.explode.y)<.65,'预测爆炸高度与实际一致');
 const bounce=predictThrow(r.world,r.m,r.destroyed,{x:16,y:1.2,z:20},{x:0,y:-8,z:-10},4,'frag',def);
 assert.ok(bounce.bounces>=1,'手雷触地反弹');assert.ok(bounce.points.some(q=>q.seg>=1),'反弹后仍有轨迹点');
 const gy=support(r.world,r.m,r.destroyed,bounce.explode.x,bounce.explode.z,bounce.explode.y+.6);assert.ok(Number.isFinite(gy),'落点地面高度可求');
 const fireP=predictThrow(r.world,r.m,r.destroyed,{x:16,y:1.2,z:20},{x:0,y:-6,z:-8},4,'fire',NADES[1]);assert.ok(fireP.hit,'燃烧弹碰物即炸');assert.equal(fireP.bounces,0);assert.equal(fireP.radius,NADES[1].radius);
});

test('Frontier 资产契约：三把武器、投掷物、拾取物、危险区、24 种材质与 39 枚图标',()=>{
 const kit=frontierActorWeapons();
 assert.deepEqual(kit.muzzles,[[0,.10,-.34],[0,.02,-.85],[0,.05,-.97]]);
 assert.equal(kit.models.length,3);
 assert.ok(kit.models.every(m=>m.isGroup&&m.visible===false));
 assert.equal(typeof kit.dispose,'function');kit.dispose();
 for(let i=0;i<3;i++){
  const gun=frontierGunModel(i),hands=gun.userData.classicHands;
  assert.equal(hands.length,2,`武器 ${i} 的经典手套占位`);
  assert.ok(hands.every(m=>m.isMesh&&typeof m.userData.wpnRole==='string'&&m.userData.wpnRole.length>0),`武器 ${i} 手套带 wpnRole`);
  assert.equal(typeof gun.dispose,'function');gun.dispose();
 }
 assert.equal(FRONTIER_ICON_PREFIX,'fi-');
 assert.equal(FRONTIER_ICON_KEYS.length,39);
 for(const key of ['pistol','sniper','knife','weapon-0','weapon-1','weapon-2','frag','fire','flash','health','ammo','armor','blue','red','monster','assault','precision','guard','diamond','crosshair']){
  assert.ok(FRONTIER_ICON_KEYS.includes(key),`缺少关键图标 ${key}`);
 }
 for(const key of FRONTIER_ICON_KEYS){
  const svg=FRONTIER_ICONS[key];
  assert.equal(typeof svg,'string',`${key} 应为字符串`);
  assert.match(svg,/^<svg viewBox="0 0 48 48"[^>]*>[\s\S]*<\/svg>$/,`${key} 应为完整 SVG`);
  assert.match(svg,/<(path|circle|rect|polygon)\b/,`${key} 应含矢量图元`);
  assert.doesNotMatch(svg,/url\(|<script|<image|<foreignObject|href=|https?:/i,`${key} 不应含外链 url( 或外部资源`);
 }
 assert.equal(installFrontierIcons(),null,'Node 无 document 时 installFrontierIcons 降级返回 null');
 assert.equal(frontierIcon('pistol'),null,'Node 无 document 时 frontierIcon 降级返回 null');
 const kinds=['wall','foundation','deck','pillar','steel','cart','crate','sand','rail','trim','mark','belt','pipe','step','light','water','lava','beam','panel','mirror','barrier','slit','container','grate'];
 const mats=frontierMaterials({colors:[0x43494b,0x8c5b40,0xe4864d,0xffbe86,0x5b4648]});
 assert.equal(Object.keys(mats).length,24);
 assert.deepEqual(Object.keys(mats),kinds);
 for(const kind of kinds){assert.ok(mats[kind].isMeshStandardMaterial,`${kind} 应为标准材质`);assert.equal(mats[kind].vertexColors,true,`${kind} 应开启顶点色`);}
 const pick=frontierPickup('health');
 assert.ok(pick.g?.isGroup&&Array.isArray(pick.m)&&pick.m.length>0,'frontierPickup 返回 {g,m}');
 const held=frontierNadeModel(0);assert.equal(held.userData.held,0);
 const world=frontierNadeWorld('frag');assert.ok(world.isGroup);
 const meshes=[];world.traverse(o=>{if(o.isMesh)meshes.push(o);});
 assert.ok(meshes.length>0,'飞行投掷物应生成网格');
 assert.ok(meshes.every(m=>typeof m.userData.wpnRole==='string'&&m.userData.wpnOwn===true),'每个 Mesh 带 wpnRole/wpnOwn');
 const danger=frontierDanger({rad:2});
 assert.ok(danger.g?.isGroup&&danger.fill?.isMaterial&&danger.rim?.isMaterial,'frontierDanger 返回 {g,fill,rim}');
});

test('HUD 皮肤与图标静态接入：样式顺序、body 皮肤、真实 symbol 引用',async()=>{
 const html=await readFile(new URL('./index.html',import.meta.url),'utf8');
 const css=html.indexOf('<link rel="stylesheet" href="./style.css">'),skin=html.indexOf('<link rel="stylesheet" href="./frontier-hud.css">');
 assert.ok(css>=0&&skin>css,'frontier-hud.css 必须在 style.css 之后');
 assert.match(html,/<body data-ui-skin="frontier">/);
 assert.match(html,/src="\.\/client\.mjs\?v=2026\.12\.20\.2450"/);
 const icons=[...html.matchAll(/<svg data-icon="([^"]+)"[^>]*><use href="#fi-([^"]+)"><\/use><\/svg>/g)];
 assert.ok(icons.length>=8,`静态图标节点数 ${icons.length}`);
 for(const [,id,target] of icons){assert.ok(FRONTIER_ICONS[id],`未知图标 ${id}`);assert.equal(id,target);}
 const keys=new Set(icons.map(m=>m[1]));
 for(const key of ['pistol','frag','fire','flash','health','armor','ammo','blue','red','precision'])assert.ok(keys.has(key),`静态装饰缺少 ${key}`);
 const client=await readFile(new URL('./client.mjs',import.meta.url),'utf8');
 assert.match(html,/50 个战区/,'index.html 应标注 50 个战区');
 assert.match(html,/250 个精英目标/,'index.html 应标注 250 个精英目标');
 assert.doesNotMatch(client,/五战区|五个战区/,'client.mjs 不得残留旧 5 关硬编码文案');
 assert.equal(STAGES.length,50,'章节列表应与 50 关数据一致');
 const chapter=client.split('\n').find(l=>l.includes('const Chapter='));
 assert.ok(chapter,'client.mjs 应生成章节列表');
 assert.match(chapter,/STAGES\.entries\(\)/,'章节列表按 STAGES.entries() 遍历 50 关');
 assert.match(chapter,/String\(i\+1\)\.padStart\(2,'0'\)/,'章节序号补零到两位');
 assert.match(chapter,/Chapter\.append\(e\)/,'每关生成一个章节节点');
});

test('frontier-fx 契约：12 个导出、共享几何标记、火花/标记/材质实例自有',()=>{
 const names=['frontierArcDots','frontierArcDisc','frontierArcRing','frontierSparkGeometry','frontierSparkMaterial',
  'frontierBubbleGeometry','frontierBubbleMaterial','frontierSwingArc','frontierIndicatorRing',
  'frontierMarkerGeometry','frontierTrailMaterial','disposeFrontierFx'];
 assert.deepEqual(Object.keys(frontierFx).sort(),names.slice().sort());
 assert.deepEqual(frontierWeaponRoles(),['frame','grip','barrel','edge','accent','hands']);
 const shared=['frontierArcDots','frontierArcDisc','frontierArcRing','frontierBubbleGeometry','frontierSwingArc','frontierIndicatorRing'];
 for(const name of shared){
  const g=frontierFx[name]();
  assert.ok(g.isBufferGeometry,`${name} 应返回 BufferGeometry`);
  assert.equal(typeof g.userData.frontierFxShared,'string',`${name} 必须带 clearScene 排除标记`);
  assert.ok(frontierFx[name]()===g,`${name} 必须是共享缓存单例`);
 }
 const all=new Set(shared.map(n=>frontierFx[n]()));
 assert.equal(all.size,6,'6 个长生命周期共享几何互不复用');
 for(const n of [3,5,10,13,14]){
  const g=frontierFx.frontierSparkGeometry(n);
  assert.equal(g.attributes.position.count,n);
  assert.equal(g.attributes.position.array.length,n*3,`火花 n=${n} 的 position.array.length 必须等于 n*3`);
  assert.equal(g.attributes.color.count,n);
  assert.equal(g.userData.frontierFx.own,true);
  g.translate(1,2,3);assert.equal(g.attributes.position.array.length,n*3,'translate 不改变顶点数');
 }
 assert.ok(frontierFx.frontierMarkerGeometry('red').isBufferGeometry);
 assert.ok(frontierFx.frontierMarkerGeometry('blue').isBufferGeometry);
 assert.notEqual(frontierFx.frontierMarkerGeometry('blue'),frontierFx.frontierMarkerGeometry('blue'),'标记几何每实例独立');
 assert.ok(frontierFx.frontierSparkMaterial(0xa8e3ef,.11).isPointsMaterial);
 assert.equal(frontierFx.frontierBubbleMaterial().opacity,.30);
 assert.ok(frontierFx.frontierTrailMaterial(0xffc08a).isLineBasicMaterial);
 assert.equal(typeof frontierFx.disposeFrontierFx,'function');
});

test('场上投掷物运行期几何不退化：五套 applyWeaponStyle 前后主造型与类型色恒定',()=>{
 const styles=['classic','voxel','imported','frontier','delta'];
 for(const kind of ['frag','fire','flash']){
  const g=frontierNadeWorld(kind),meshes=[];g.traverse(o=>{if(o.isMesh)meshes.push(o);});
  assert.ok(meshes.length>0,`${kind} 应生成网格`);
  assert.ok(meshes.every(m=>m.userData.wpnRole==='detail'&&m.userData.wpnOwn===true),`${kind} 全部件应为自定义 detail 角色`);
  const geos=meshes.map(m=>m.geometry),mats=meshes.map(m=>m.material);
  assert.ok(new Set(geos).size>1,`${kind} 主造型应保持多种几何，不能被压成单款 s.geometry`);
  const kindMeshes=meshes.filter(m=>m.userData.wpnKind),kindColors=kindMeshes.map(m=>m.material.color.getHex());
  assert.ok(kindMeshes.length>0,`${kind} 应保留类型发光件`);
  assert.ok(kindColors.every(c=>c===FRONTIER_NADE_COLORS[kind]),`${kind} 类型发光色应等于类型色`);
  for(const style of styles){
   assert.equal(applyWeaponStyle(g,style),0,`${kind}/${style} 应完全跳过`);
   for(let i=0;i<meshes.length;i++){
    assert.equal(meshes[i].geometry,geos[i],`${kind}/${style} 第 ${i} 件几何身份被替换`);
    assert.equal(meshes[i].material,mats[i],`${kind}/${style} 第 ${i} 件材质被替换`);
   }
   for(let i=0;i<kindMeshes.length;i++)assert.equal(kindMeshes[i].material.color.getHex(),kindColors[i],`${kind}/${style} 类型色被改写`);
  }
 }
});

test('静态白名单提供 frontier-fx.mjs：200 与 JavaScript MIME',async t=>{
 const {server,wss}=createGameServer();server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{for(const ws of wss.clients)ws.terminate();await new Promise(done=>server.close(done));});
 const base=`http://127.0.0.1:${server.address().port}`;
 const res=await fetch(base+'/frontier-fx.mjs');
 assert.equal(res.status,200);
 assert.match(res.headers.get('content-type'),/^text\/javascript/);
 assert.match(await res.text(),/export function frontierArcDots/);
 for(const name of NEW_MODULES){const asset=await fetch(`${base}/${name}`);assert.equal(asset.status,200,`${name} 应在静态白名单中返回 200`);assert.match(asset.headers.get('content-type'),/^text\/javascript/,`${name} 应返回 JavaScript MIME`);await asset.arrayBuffer();}
 const head=await fetch(base+'/frontier-fx.mjs',{method:'HEAD'});assert.equal(head.status,200);
 assert.equal((await fetch(base+'/package.json')).status,404);
});

test('GM 窗口静态接入：双击 fps 入口、关卡下拉与 gmStage 命令',async()=>{
 const html=await readFile(new URL('./index.html',import.meta.url),'utf8'),client=await readFile(new URL('./client.mjs',import.meta.url),'utf8'),css=await readFile(new URL('./style.css',import.meta.url),'utf8');
 assert.match(html,/id="gm" class="modal" hidden/);assert.match(html,/id="gmStage"/);assert.match(html,/id="gmApply"/);assert.match(html,/id="gmClose"/);
 assert.match(client,/fpsEl\.addEventListener\('pointerup'/);assert.match(client,/act\('gmStage',n\)/);assert.match(client,/function openGM/);
 assert.match(css,/\.fps\{[^}]*pointer-events:auto/);assert.match(css,/\.fps::after/);
});
test('50 关动态文案：战区总数与精英目标数取自 STAGES，章节面板可滚动',async()=>{
 const client=await readFile(new URL('./client.mjs',import.meta.url),'utf8'),css=await readFile(new URL('./style.css',import.meta.url),'utf8');
 const line=needle=>{const found=client.split('\n').find(l=>l.includes(needle));assert.ok(found,`client.mjs 缺少 ${needle} 代码行`);return found;};
 const missionIndex=line("set('missionIndex'"),finishKicker=line("set('finishKicker'");
 assert.match(missionIndex,/String\(STAGES\.length\)\.padStart\(2,'0'\)/,'missionIndex 总战区数来自 STAGES.length');
 assert.match(finishKicker,/String\(STAGES\.length\)\.padStart\(2,'0'\)/,'finishKicker 总战区数来自 STAGES.length');
 assert.doesNotMatch(missionIndex,/\/ 05|\/ 5\b/,'missionIndex 不硬编码 5 关');
 assert.doesNotMatch(finishKicker,/\/ 05|\/ 5\b/,'finishKicker 不硬编码 5 关');
 assert.match(line('const eliteTotal='),/STAGES\[state\.stage\]\?\.elites\.length/,'精英总数取当关 elites.length');
 const missionCount=line("set('missionCount'"),dots=line("$('dots').replaceChildren");
 assert.match(missionCount,/\$\{eliteTotal\}/,'missionCount 精英分母用 eliteTotal');
 assert.match(dots,/length:eliteTotal/,'dots 节点数用 eliteTotal');
 assert.doesNotMatch(missionCount,/\/ 05|\/ 5\b/,'missionCount 不硬编码 5 个精英');
 assert.doesNotMatch(dots,/length:5\b/,'dots 不硬编码 5 个节点');
 const operation=css.split('\n').find(l=>l.startsWith('.operation{max-height'));
 assert.ok(operation,'style.css 应有 .operation 限高规则');
 assert.match(operation,/max-height:/);assert.match(operation,/overflow-y:auto/);
 const chapters=css.split('\n').find(l=>l.startsWith('#chapters{'));
 assert.ok(chapters,'style.css 应有 #chapters 规则');
 assert.match(chapters,/max-height:/);assert.match(chapters,/overflow-y:auto/);
});

test('换关卡渲染资源释放与服务端白名单静态契约（仅静态断言，不验证运行期 GPU 释放）',async()=>{
 // 静态契约：只读源码文本，不启动浏览器、不实例化 View、不验证 GPU 资源是否真的被释放。
 const render=await readFile(new URL('./render.mjs',import.meta.url),'utf8');
 const start=render.indexOf(' setWorld(key){'),end=render.indexOf('\n remove(key,id){',start);
 assert.ok(start>=0&&end>start,'render.mjs 应有 setWorld(key) 方法体');
 const body=render.slice(start,end);
 assert.match(body,/disposeFrontierScene\(this\.map\)/,'setWorld 应释放 frontier 场景材质');
 assert.match(body,/disposeFrontierProps\(this\.map\)/,'setWorld 应释放 frontier 道具资源');
 assert.match(body,/this\.scene\.remove\(this\.map\)/,'setWorld 应移除旧地图节点');
 assert.match(body,/clearScene\(this\.map\)/,'setWorld 应清空旧场景几何');
 const server=await readFile(new URL('./server.mjs',import.meta.url),'utf8');
 const whitelist=server.split('\n')[10];
 assert.ok(whitelist?.includes("files.set(`/${name}`"),'server.mjs:11 应为模块白名单注册行');
 for(const name of NEW_MODULES)assert.ok(whitelist.includes(`'${name}'`),`server.mjs:11 白名单缺少 ${name}`);
});

test('50 关新掩体元素库契约：4 种新 kind 覆盖、镂空与可破坏语义、轮廓多样且不污染楼梯计数',()=>{
 const NEW_KINDS=['barrier','slit','container','grate'];
 const worlds=STAGES.map((_,i)=>makeWorld(i));
 const byStage=Object.fromEntries(NEW_KINDS.map(k=>[k,worlds.map(w=>w.parts.filter(b=>b.kind===k))]));
 for(const k of NEW_KINDS){
  const stages=byStage[k].filter(a=>a.length>0).length;
  assert.ok(stages>=10,`${k} 应在 50 关中至少 10 个不同关卡出现，实际 ${stages}`);
 }
 const parts=NEW_KINDS.flatMap(k=>byStage[k].flat());
 assert.ok(parts.length>300,`4 个新 kind 总部件数应超过 300，实际 ${parts.length}`);
 assert.ok(parts.filter(b=>b.kind==='grate').every(b=>b.solid===false),'grate 镂空网面 solid===false，对射线透明');
 assert.ok(parts.filter(b=>b.kind!=='grate').every(b=>b.solid!==false),'barrier/slit/container 均应为实心部件');
 const breakable=parts.filter(b=>b.hp!=null);
 assert.ok(breakable.length>0,'应存在带 hp 的可破坏新掩体');
 assert.ok(breakable.every(b=>b.hp>=60&&b.hp<=120&&b.solid===true),'带 hp 的新掩体 hp 应在 60..120 且 solid===true');
 // 楼梯 16/32 计数与共面检查只认 kind=step && w=3.2 和 kind=rail && w=.28，新 kind 不得复刻该尺寸特征。
 assert.ok(parts.every(b=>b.kind!=='step'&&b.kind!=='rail'),'新 kind 名不得污染 step/rail 计数');
 assert.ok(parts.every(b=>Math.abs(b.w-3.2)>1e-9&&Math.abs(b.w-.28)>1e-9&&Math.abs(b.d-.625)>1e-9),'新 kind 不应带楼梯踏板/护栏尺寸特征');
 const sigs=new Set(parts.map(b=>[b.kind,Math.round(b.w*10),Math.round(b.h*10),Math.round(b.d*10)].join('|')));
 assert.ok(sigs.size>=12,`4 个新 kind 应有至少 12 种可区分尺寸轮廓，实际 ${sigs.size}`);
 // 50 关几何签名互不相同、49 个 topo.key 互不相同复用「49 关蓝图宏观结构差异」断言，不重复造冗余断言。
});

test('50 关远景差异化：clamp 上限到 49 且全部 decor kind 落在 24 种材质表内',()=>{
 const dims={hx:36,hz:36,levels:2};
 const sig=parts=>parts.map(p=>[p.kind,p.x,p.y,p.z,p.w,p.h,p.d].map(v=>typeof v==='number'?v.toFixed(6):v).join('|')).sort().join('#');
 const last=frontierDecorParts(49,dims),mid=frontierDecorParts(29,dims);
 assert.notEqual(sig(last),sig(mid),'第 50 关远景部件签名应区别于第 30 关，证明 clamp 上限已到 49');
 const mats=frontierMaterials({colors:[0x43494b,0x8c5b40,0xe4864d,0xffbe86,0x5b4648]});
 assert.equal(Object.keys(mats).length,24);
 for(const p of [...last,...mid])assert.ok(Object.hasOwn(mats,p.kind),`decor kind ${p.kind} 不在 24 种材质表内`);
});

test('50 关蓝图丰富性：场地/形状/层数/主题/尺寸与房屋、道路、室内主楼分布',()=>{
 const bps=BLUEPRINTS.slice(1,BLUEPRINT_COUNT+1);
 assert.equal(bps.length,49,'应恰好 49 个蓝图');
 const of=k=>new Set(bps.map(b=>b[k]));
 assert.ok(of('site').size>=4,`site 应至少 4 种，实际 ${of('site').size}`);
 assert.ok(of('shape').size>=5,`shape 应至少 5 种，实际 ${of('shape').size}`);
 assert.ok(of('levels').size>=3,`levels 应至少 3 档，实际 ${of('levels').size}`);
 assert.ok(of('theme').size>=5,`theme 应至少 5 种，实际 ${of('theme').size}`);
 const fields=new Set(bps.map(b=>b.hx+':'+b.hz));
 assert.ok(fields.size>=30,`hx:hz 应至少 30 种组合，实际 ${fields.size}`);
 const houses=bps.filter(b=>Array.isArray(b.houses)&&b.houses.length>0).length;
 assert.ok(houses>=10,`至少 10 关 houses 非空，实际 ${houses}`);
 const roads=bps.filter(b=>b.road!=null&&(!Array.isArray(b.road)||b.road.length>0)).length;
 assert.ok(roads>=5,`至少 5 关 road 非空，实际 ${roads}`);
 const indoor=bps.filter(b=>b.site==='indoor');
 const withMain=indoor.filter(b=>b.main&&typeof b.main==='object').length;
 assert.ok(withMain>=5,`至少 5 关 indoor 有 main，实际 ${withMain}`);
 assert.ok(indoor.every(b=>Array.isArray(b.houses)&&b.houses.length===0),'indoor 蓝图的 houses 必须全为空');
});
