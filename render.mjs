import * as T from 'three';
import {builtCharacter,characterVisual,firstPersonHands,loadCharacterAssets,loadDeltaAssets,characterLod,weaponStyle,applyWeaponStyle,DEFAULT_CHARACTER_STYLE,resolveCharacterStyle} from './characters.mjs?v=2026.12.20.2450';
import {createHumanoidRig,createMotionPose,sampleCharacterMotion} from './character-motion.mjs';
import {makeWorld,makeDuelWorld,mapKey,STANCES,TEAMS,WEAPONS,BUBBLE,aim,rayWorld,partActive,partPosition,clamp} from './world.mjs?v=2026.12.20.2450';
import {buildRelayScene} from './relay-scene.mjs?v=2026.12.20.2450';
import {frontierGunModel,frontierActorWeapons,restoreFrontierWeapons,disposeFrontierWeapons} from './frontier-weapons.mjs?v=2026.12.20.2450';
import {frontierArcDots,frontierArcDisc,frontierArcRing,frontierSparkGeometry,frontierSparkMaterial,frontierBubbleGeometry,frontierBubbleMaterial,frontierSwingArc,frontierIndicatorRing,frontierMarkerGeometry,frontierTrailMaterial,disposeFrontierFx} from './frontier-fx.mjs?v=2026.12.20.2450';
import {frontierPickup,frontierNadeModel,frontierNadeWorld,frontierDanger,frontierPad,frontierSlashArc,frontierImpactFx,frontierTracer,frontierMuzzleFlash,frontierCasing,disposeFrontierProps} from './frontier-props.mjs?v=2026.12.20.2450';
import {frontierMaterials,frontierDecorParts,frontierCrateDetail,disposeFrontierScene} from './frontier-scene.mjs?v=2026.12.20.2450';
const soft=new T.Vector3(), _p=new T.Vector3(), _q=new T.Vector3(), _d=new T.Vector3();
const damp=(a,b,dt,k)=>T.MathUtils.lerp(a,b,1-Math.exp(-dt*k));
// frontier-fx 共享几何为模块缓存单例（userData.frontierFxShared），已自带 XZ 朝向，勿再 rotateX，
// 也勿进入 setWorld/fx/pops/casings/clearScene 的 dispose 循环。ringGeo 仅保留给旧 pickup/danger 分支。
const boxGeo=new T.BoxGeometry(1,1,1),ringGeo=new T.RingGeometry(.88,1,28);
ringGeo.rotateX(-Math.PI/2);const circleGeo=frontierArcDisc(),thinRingGeo=frontierArcRing();
const mat=(color,more={})=>new T.MeshStandardMaterial({color,roughness:.84,...more});
const neon=(c,int=.8)=>mat(c,{emissive:c,emissiveIntensity:int,roughness:.41});
function texture(base,kind){
 const cv=document.createElement('canvas');cv.width=cv.height=64;const ctx=cv.getContext('2d');const rgb=new T.Color(base).getHexString().match(/../g).map(x=>parseInt(x,16));
 let seed=base+31;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const image=ctx.createImageData(64,64);const px=(x,y,q)=>{const i=(y*64+x)*4;image.data[i]=rgb[0]*q;image.data[i+1]=rgb[1]*q;image.data[i+2]=rgb[2]*q;image.data[i+3]=255;};
 for(let py=0;py<64;py++)for(let pxl=0;pxl<64;pxl++){
  const x=pxl/2,y=py/2;let v=.89+rnd()*.20;
  if(kind==='armor'){const u=pxl%16,k=py%16;if(u===0||k===0)v*=.65;if(u===1||k===1)v*=1.19;if(u===13&&k===3)v*=1.35;}
  if(kind==='fiber')v*=((pxl^py)&2)?.79:.98;
  if(kind==='deck'||kind==='wall'||kind==='foundation'){const line=kind==='wall'?(y%16===0||(x+(y>=16?8:0))%16===0):x===0||y===0;if(line)v*=.57;else if(x%16===1||y%16===1)v*=1.13;}
  if(kind==='crate'){v*=y%8<.5?.55:y%8===1?1.22:.91+rnd()*.17;if(x<2||x>29)v*=.75;if((x-y+32)%32<3)v*=.75;}
  if(kind==='sand'){if(y%8===0)v*=.50;else if((x+(y%16>=8?6:0))%16<2)v*=.75;}
  if(['steel','panel','cart','duct','pipe'].includes(kind)){if(x===0||y===0)v*=.55;else if(x===1||y===1)v*=1.2;if(y===4&&x%8===3)v*=.4;}
  if(['mark','belt'].includes(kind))v*=((x+y)%12<6?.52:1.23);
  if(kind==='water')v*=.78+(y%4===0?.32:0)+Math.sin(x*1.8+y)*.10;
  if(kind==='lava')v*=.77+Math.sin(x*.6+Math.cos(y*.7)*2)*.24;
  px(pxl,py,v);
 }
 ctx.putImageData(image,0,0);const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestMipmapLinearFilter;tex.anisotropy=4;return tex;
}
const materials=(cfg)=>{
 const [stone,wall,warm,hot]=cfg.colors;
 const colors={wall,foundation:stone,deck:stone,pillar:0x8c8f91,steel:0x6d7f84,cart:0x536c72,crate:0x9e7245,sand:0xa08e59,rail:0x747478,trim:0x687b80,mark:warm,belt:0x55514a,pipe:0x477277,step:0x767479,light:hot,water:0x3c969f,lava:0xf86c2e,beam:0x9062d7,panel:0x596c70,mirror:0x8172a7};
 return Object.fromEntries(Object.entries(colors).map(([k,c])=>[k,k==='light'?neon(c,1.7):k==='beam'?mat(c,{transparent:true,opacity:.54,emissive:c,emissiveIntensity:.4,polygonOffset:true,polygonOffsetFactor:-3}):mat(0xffffff,{map:texture(c,k),roughness:['water','mirror','steel'].includes(k)?.42:.86,metalness:['steel','cart','mirror'].includes(k)?.27:0,...(k==='lava'?{emissive:0xff4e1c,emissiveIntensity:.32}:{}),vertexColors:!['water','lava'].includes(k)})]));
};
function geometry(parts){const pos=[],normal=[],uv=[],colors=[],indices=[];const g=boxGeo.attributes,nd=boxGeo.index.array;
 for(const b of parts){const o=pos.length/3;for(let i=0;i<g.position.count;i++){
  const k=Math.floor(i/4),ns=k<2?b.d:k<4?b.w:b.w,nt=k<2?b.h:k<4?b.d:b.h;
  pos.push(b.x+g.position.getX(i)*b.w,b.y+g.position.getY(i)*b.h,b.z+g.position.getZ(i)*b.d);
  normal.push(g.normal.getX(i),g.normal.getY(i),g.normal.getZ(i));uv.push(g.uv.getX(i)*Math.max(1,ns/2.8),g.uv.getY(i)*Math.max(1,nt/2.8));
  const f=[.94,.86,1,.63,.88,.96][k]*(b.kind==='deck'?.95:1);colors.push(f,f,f);
 }for(const i of nd)indices.push(o+i);}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeBoundingSphere();return geo;}
const addBox=(g,x,y,z,w,h,d,m)=>{const a=new T.Mesh(boxGeo,m);a.position.set(x,y,z);a.scale.set(w,h,d);g.add(a);return a;};
const ink=mat(0x202831),bone=mat(0x9aa399),metal=mat(0x485967,{metalness:.4}), blue=neon(0x82dbff,.9),signal=neon(0xffc477,.82),green=neon(0x77f6ac,.8);
const schemes=[0xef8569,0x62d6d8,0xec8450,0xc5a1fd,0x70a8ff];
// 50 关复用 5 档精英配色：前 5 关逐关对应原色，之后按 stage%5 循环，保证每关都取到有效颜色。
const scheme=stage=>schemes[((Math.trunc(Number(stage))||0)%5+5)%5];
const names=['charge','shield','web','summon','crane','eel','shock','fan','mines','push','hook','leap','flame','link','molten','clone','pierce','silence','flank','reflect','gravity','lock','twin','demolish','latch'];
const actorMaps=new Map();
function actorMap(key){if(!actorMaps.has(key))actorMaps.set(key,texture(key==='armor'?0xb7bfc4:0x778592,key));return actorMaps.get(key);}
const flashGeo=new T.OctahedronGeometry(.11,0),swingArcGeo=frontierSwingArc();
const addPart=(g,x,y,z,w,h,d,role,style=DEFAULT_CHARACTER_STYLE)=>{const s=weaponStyle(style),a=new T.Mesh(s.geometry,s.materials[role]);a.position.set(x,y,z);a.scale.set(w,h,d);a.userData.wpnRole=role;g.add(a);return a;};
// 视觉特效上限：弹壳池最多 24 个复用实例；箱体细节 Mesh 上限 24，避免软件渲染下帧率明显下降。
const CASING_CAP=24,CRATE_DETAIL_CAP=24;
// 第一人称 frontier 枪口位置（-Z 为枪口方向，与 frontierGunModel 的消焰器末端对齐）。
const FP_MUZZLES=[[0,.025,-.46],[0,.025,-1.02]];
function actorWeapons(style){
 const root=new T.Group(),models=[];const mk=()=>{const g=new T.Group();root.add(g);models.push(g);return g;};
 const part=(g,x,y,z,w,h,d,role)=>addPart(g,x,y,z,w,h,d,role,style);
 const p=mk();
 part(p,0,.03,-.13,.115,.13,.34,'frame');part(p,0,.095,-.12,.12,.05,.30,'grip');part(p,0,-.085,.035,.10,.20,.12,'grip');part(p,0,.035,.035,.125,.17,.14,'frame');part(p,0,.10,-.285,.06,.06,.09,'barrel');
 const s=mk();
 part(s,0,.02,-.26,.10,.12,.62,'frame');part(s,0,.105,-.30,.066,.066,.52,'grip');part(s,0,.105,-.60,.085,.085,.10,'barrel');part(s,0,.11,-.585,.045,.045,.07,'edge');part(s,0,.02,-.66,.055,.055,.34,'barrel');part(s,0,-.09,.02,.10,.20,.14,'grip');part(s,0,.03,.24,.12,.17,.28,'frame');part(s,0,.175,-.26,.09,.13,.15,'barrel');
 const b=mk();
 part(b,0,0,.02,.085,.10,.26,'grip');part(b,0,.045,-.15,.22,.05,.07,'barrel');part(b,0,.05,-.57,.155,.06,.78,'barrel');part(b,-.06,.09,-.55,.04,.03,.74,'edge');part(b,.06,.03,-.56,.025,.07,.70,'frame');
 for(const g of models)g.visible=false;
 const flash=new T.Mesh(flashGeo,new T.MeshBasicMaterial({color:0xffe2a8,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false}));flash.visible=false;root.add(flash);
 return {root,models,muzzles:[[0,.10,-.34],[0,.02,-.85],[0,.05,-.97]],flash};
}
// 武器模型按风格分支：frontier 用原创科幻合批，其余 4 套沿用 weaponStyle/applyWeaponStyle 矩阵。
// 枪口焰全局升级为 frontierMuzzleFlash()：根节点自带 .11 缩放，缩放系数在 render 的特写路径里乘回。
const actorWeaponKit=(style)=>{
 const kit=style==='frontier'?frontierActorWeapons():actorWeapons(style);
 const old=kit.flash;old.removeFromParent();
 // 普通档旧 flash 用模块共享 flashGeo + 实例材质，只回收材质；frontier 档旧 flash 由 kit.dispose() 回收。
 if(style!=='frontier')old.material.dispose();
 const flash=frontierMuzzleFlash();flash.userData.frontierFlash=true;kit.root.add(flash);kit.flash=flash;
 return kit;
};
let rigSurface=null;
function batchRig(root,own,core,decoy){rigSurface??=mat(0xffffff,{map:actorMap('armor'),vertexColors:true,roughness:.65,metalness:.16});const all=root.children.filter(o=>o.isMesh);
 const jobs=decoy?[...new Set(all.map(o=>o.material))].map(m=>[all.filter(o=>o.material===m),m]):[[all.filter(o=>o.material!==core),rigSurface],[all.filter(o=>o.material===core),core]];
 for(const [a,material] of jobs){if(a.length<2&&material!==rigSurface||!a.length)continue;
  const geo=geometry(a.map(()=>({x:0,y:0,z:0,w:1,h:1,d:1}))),pos=geo.getAttribute('position'),norm=geo.getAttribute('normal'),color=geo.getAttribute('color');
  const v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();let at=0;for(const m of a){m.updateMatrix();nm.getNormalMatrix(m.matrix);const c=m.material.color;for(let i=0;i<24;i++,at++){v.fromBufferAttribute(pos,at).applyMatrix4(m.matrix);n.fromBufferAttribute(norm,at).applyMatrix3(nm).normalize();pos.setXYZ(at,v.x,v.y,v.z);norm.setXYZ(at,n.x,n.y,n.z);const shade=color.getX(at);color.setXYZ(at,shade*c.r,shade*c.g,shade*c.b);}}
  geo.computeBoundingBox();geo.computeBoundingSphere();own.push(geo);root.remove(...a);root.add(new T.Mesh(geo,material));}}
function actor(e,stage,style){
 const group=new T.Group(),model=new T.Group(),head=new T.Group(),own=[];group.add(model);model.add(head);head.position.y=1.36;
 const ally=e.ally,crawl=e.kind==='crawler',boss=e.kind==='boss',elite=e.elite,hue=scheme(stage);
 const n=Math.max(0,names.indexOf(e.kind)),team=TEAMS[e.team??'monster'],role=ally?team.color:crawl?0x99c75f:elite?hue:0xb38c71;
 const arm=mat(role,{map:actorMap('armor'),metalness:.20,roughness:.57}),dark=mat(ally?0x506780:elite?new T.Color(hue).multiplyScalar(.43):0x5b575d,{map:actorMap('fiber')}),core=neon(ally?team.color:crawl?0xbaf365:boss?0xff8563:elite?hue:0xffbd72,elite?1.16:.71);
 const patch=mat(ally?0xe8edf2:0xa4938c,{map:actorMap('armor'),roughness:.56}), plates=ally?metal:ink;own.push(arm,dark,core,patch);
 const legs=[],arms=[],shape=elite?.05*(n%4):0;let wpn=null,arc=null;
 for(const a of [-1,1]){
  const leg=new T.Group();leg.position.set(a*.21,.61,0);model.add(leg);legs.push(leg);addBox(leg,0,-.23,0,.29,.49,.31,dark);addBox(leg,0,-.51,-.075,.32,.18,.44,ink);addBox(leg,0,-.12,-.145,.24,.18,.10,arm);
  const b=new T.Group();b.position.set(a*(.53+shape),1.19,0);model.add(b);arms.push(b);addBox(b,0,-.19,0,.25,.53,.29,dark);addBox(b,0,.07,0,.35+shape,.31,.39,arm);addBox(b,0,-.47,-.035,.22,.18,.25,ink);
  addBox(leg,0,-.29,-.19,.20,.23,.09,arm);addBox(leg,0,-.31,-.241,.16,.041,.035,patch);addBox(leg,0,-.51,-.24,.28,.07,.15,patch);
  addBox(b,a*.01,-.07,-.16,.25,.09,.08,plates);addBox(b,a*.02,-.27,-.132,.20,.20,.10,arm);addBox(b,a*.02,-.25,-.19,.13,.04,.055,patch);
  if(elite){addBox(b,a*.16,.14,.02,.11,.47,.31,metal);addBox(b,a*.19,.24,-.1,.12,.09,.12,core);for(let k=0;k<3;k++)addBox(b,a*(.13+k*.034),.20+k*.073,-.10,.10,.12,.21,k%2?patch:arm);}
 }
 addBox(model,0,.68,0,.58,.23,.36,ink);addBox(model,0,1.02,0,.68+shape,.60,.43,arm);addBox(model,0,1.02,-.23,.41,.38,.10,metal);addBox(model,0,1.11,-.292,.23,.14,.045,core);
 for(const s of [-1,1]){const a=addBox(model,s*.252,1.15,-.238,.19,.24,.095,arm);a.rotation.z=s*.24;addBox(model,s*.23,.84,-.232,.17,.10,.13,patch);addBox(model,s*.309,.75,.015,.12,.16,.24,dark);}
 addBox(head,0,.238,0,.49+shape,.41,.43,arm);addBox(head,0,.223,-.235,.37,.16,.09,ink);addBox(head,0,.315,-.221,.45,.08,.097,plates);addBox(head,0,.109,-.219,.36,.091,.09,plates);
 for(const s of [-1,1]){addBox(head,s*.10,.249,-.284,ally?.15:.082,.044,.039,core);addBox(head,s*.251,.20,-.07,.075,.19,.20,plates);addBox(head,s*.12,.119,-.268,.066,.034,.03,patch);}
 if(ally){addBox(head,0,.413,0,.41,.068,.38,plates);addBox(head,.26,.434,.105,.04,.19,.04,patch);addBox(head,.26,.528,.105,.054,.062,.054,core);addBox(model,0,1.01,.30,.56,.56,.25,ink);for(const x of [-.17,.17]){addBox(model,x,1.00,.449,.15,.39,.07,arm);addBox(model,x,1.09,.491,.095,.14,.03,core);}wpn=actorWeaponKit(style);wpn.root.position.set(.36,-.42,-.50);wpn.root.rotation.set(.38,-.46,0);arms[1].add(wpn.root);arc=new T.Mesh(swingArcGeo,new T.MeshBasicMaterial({color:0xdff6ff,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}));arc.position.set(0,1.02,-.12);arc.visible=false;group.add(arc);own.push(arc.material);own.push(wpn.flash.material);}
 if(elite){for(const x of [-.24,.24]){const a=addBox(model,x,1.9,.03,.15,.26+shape,.14,metal);a.rotation.z=x>0?-.22:.22;}addBox(model,0,1.01,.27,.4,.48,.18,dark);addBox(model,0,1.13,.39,.26,.16,.07,core);}
 if(e.kind==='shield'||e.kind==='reflect'){const shield=addBox(model,-.52,1.12,-.37,.70,1.19,.15,metal);addBox(model,-.52,1.1,-.46,.60,.13,.041,core);shield.rotation.z=.12;}
 if(['web','mines','gravity','shock'].includes(e.kind)){for(const x of [-.38,.38])addBox(model,x,1.41,.25,.23,.54,.23,core);}
 if(['pierce','flame','hook','push','fan','grunt','lock'].includes(e.kind))addBox(arms[1],0,-.36,-.28,.23,.28,.77,elite?arm:metal);
 if(boss){for(const x of [-.69,.69]){addBox(model,x,1.36,.19,.37,.79,.62,metal);addBox(model,x,1.62,-.16,.33,.23,.17,core);}addBox(model,0,1.18,-.34,.42,.34,.08,core);model.scale.set(1.83,1.76,1.57);}
 else if(crawl){model.scale.set(.95,.47,1.14);model.rotation.x=.10;}
 else if(elite)model.scale.setScalar(1.07);
 else if(!ally)model.scale.y=.85;
 if(e.kind==='cloneDecoy'){for(const m of [arm,dark,core])Object.assign(m,{transparent:true,opacity:.31,depthWrite:false});}
 if(crawl){for(const s of [-1,1]){addBox(arms[s===1?1:0],s*.22,-.28,-.1,.28,.45,.26,arm);addBox(head,s*.252,.13,-.30,.091,.11,.23,patch);}}
 const indicator=new T.Mesh(frontierIndicatorRing(),new T.MeshBasicMaterial({color:ally?team.color:elite?hue:0xff825c,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));indicator.scale.setScalar(boss?1.5:.77);indicator.position.y=.035;group.add(indicator);own.push(indicator.material);
 let marker=null;if(ally){const geo=frontierMarkerGeometry(e.team==='red'?'red':'blue'),m=new T.MeshBasicMaterial({color:team.color,side:T.DoubleSide});marker=new T.Mesh(geo,m);marker.position.y=2.12;group.add(marker);own.push(geo,m);}
 for(const rig of [model,head,...legs,...arms])batchRig(rig,own,core,e.kind==='cloneDecoy');
 const lod=new T.Group();group.add(lod);lod.visible=false;addBox(lod,0,1.10,0,.76,.75,.46,arm);addBox(lod,0,1.63,0,.51,.42,.43,arm);for(const s of [-1,1]){addBox(lod,s*.23,.37,0,.33,.75,.35,dark);addBox(lod,s*.52,1.03,0,.22,.52,.32,dark);}batchRig(lod,own,core,false);if(crawl)lod.scale.y=.45;else if(!elite&&!ally)lod.scale.y=.85;
 group.traverse(a=>{if(a.isMesh&&a!==indicator&&a!==marker){a.castShadow=true;a.receiveShadow=false;}});
 return {group,model,lod,head,legs,arms,indicator,marker,core,last:new T.Vector3(Infinity,0,0),gait:0,speed:0,phase:n*.37,own,weaponRoot:wpn?.root??null,weapons:wpn?.models??null,muzzles:wpn?.muzzles??null,flash:wpn?.flash??null,wpnStyle:style,weaponDispose:wpn?.dispose??null,arc,wid:-1,kick:0,swing:0,swingDir:1,reloadMix:0,reloadP:0};
}
// 切风格时替换已存在实体的第三人称武器，同步 muzzles/models/flash 并回收旧 kit。
function swapActorWeapons(a,style){
 if(a.wpnStyle===style)return;
 const old=a.weaponRoot;
 if(old){old.removeFromParent();a.weaponDispose?.();if(a.flash?.material){const i=a.own.indexOf(a.flash.material);if(i>=0)a.own.splice(i,1);a.flash.material.dispose();}}
 const kit=actorWeaponKit(style);kit.root.position.set(.36,-.42,-.50);kit.root.rotation.set(.38,-.46,0);
 Object.assign(a,{weaponRoot:kit.root,weapons:kit.models,muzzles:kit.muzzles,flash:kit.flash,wpnStyle:style,weaponDispose:kit.dispose??null,wid:-1,kick:0,swing:0});
 a.own.push(kit.flash.material);
}
const kinds={health:0x78f6a6,ammo:0xf9bc62,armor:0x71dfff};
function pickup(kind){const g=new T.Group(),m=neon(kinds[kind],.9);addBox(g,0,0,0,.42,.30,.32,ink);addBox(g,0,.14,0,.44,.10,.34,m);
 if(kind==='health'){addBox(g,0,0,-.18,.20,.064,.035,m);addBox(g,0,0,-.18,.064,.19,.035,m);}else for(let j=-1;j<=1;j++)addBox(g,j*.105,0,-.18,.055,.17,.045,m);
 const mesh=new T.Mesh(ringGeo,new T.MeshBasicMaterial({color:kinds[kind],transparent:true,opacity:.63,depthWrite:false,side:T.DoubleSide}));mesh.position.y=-.29;mesh.scale.setScalar(.46);g.add(mesh);return {g,m:[m,mesh.material]};}
const heat={web:0xc3aeff,silence:0xb3a1ff,gravity:0xb7a8ff,shock:0x6ee9ff,fan:0x7be3ef,push:0x8ecdea,latch:0xa5b7ff,link:0xf38df2,fire:0xff6a2a};
function danger(h){const g=new T.Group(),col=heat[h.kind]??0xff703c;
 const fill=new T.MeshBasicMaterial({color:col,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4});const rim=fill.clone();rim.opacity=.82;
 if(h.long){addBox(g,0,-.009,0,h.rad*2,.015,h.long*2,fill);for(const s of [-1,1])addBox(g,s*h.rad,.006,0,.054,.035,h.long*2,rim);}
 else if(h.cone){const f=new T.CircleGeometry(h.rad,22,Math.PI*.5+h.angle-h.cone,2*h.cone);f.rotateX(-Math.PI/2);const a=new T.Mesh(f,fill);a.rotation.y=Math.PI;g.add(a);g.userData.geo=f;}
 else {const a=new T.Mesh(circleGeo,fill),b=new T.Mesh(ringGeo,rim);a.scale.setScalar(h.rad);b.scale.setScalar(h.rad);b.position.y=.012;g.add(a,b);}
 if(h.hp){const a=addBox(g,0,.32,0,.43,.57,.43,neon(col,.92));a.rotation.y=.75;g.userData.marker=a;}
 return {g,fill,rim};}
function clearScene(obj){const g=new Set(),m=new Set();obj.traverse(o=>{if(o.geometry&&o.geometry!==boxGeo&&o.geometry!==ringGeo&&!o.geometry.userData.frontierFxShared)g.add(o.geometry);if(o.material&&o.userData.dispose)m.add(o.material);});for(const o of g)o.dispose();for(const o of m)o.dispose();}
function gunModel(i,style){const g=new T.Group(),part=(x,y,z,w,h,d,role)=>addPart(g,x,y,z,w,h,d,role,style);
 if(i===2){part(0,-.03,.05,.14,.19,.36,'grip');part(0,.02,-.21,.23,.085,.085,'barrel');part(0,.032,-.52,.12,.082,.62,'barrel');part(-.05,.076,-.50,.05,.032,.60,'edge');part(.06,.032,-.51,.022,.075,.55,'barrel');part(0,.04,-.86,.075,.08,.11,'barrel');g.scale.setScalar(1.16);}
 else{const isR=i===1,L=isR?.86:.41;part(0,0,-L*.28,.17,.19,L,'frame');part(0,.095,-L*.30,.174,.104,L*.91,'grip');part(0,-.14,.05,.15,.27,.21,'grip');part(0,.03,-L*.85,.083,.085,isR?.41:.14,'barrel');part(0,.158,-L*.68,.045,.045,.07,'edge');if(isR){part(0,.19,-.21,.09,.13,.15,'barrel');part(0,.255,-.23,.15,.147,.40,'grip');part(0,.255,-.442,.108,.103,.027,'accent');part(0,.04,.34,.19,.22,.34,'grip');}else part(0,.14,.033,.116,.04,.081,'barrel');}
 const right=part(.105,-.23,.16,.19,.18,.28,'hands'),left=part(-.106,-.24,-.26,.20,.17,.29,'hands');g.userData.classicHands=[right,left];return g;}
function nadeModel(i,style){
 const g=new T.Group(),mk=(x,y,z,w,h,d,color,emissive=0)=>{const a=new T.Mesh(boxGeo,new T.MeshStandardMaterial({color,roughness:.66,metalness:.16,emissive,emissiveIntensity:emissive?.6:0}));a.position.set(x,y,z);a.scale.set(w,h,d);g.add(a);return a;};
 const glove=0x2a3239,gloveHi=0x3d4952;
 if(i===0){mk(0,0,0,.155,.19,.155,0x4d5a43);mk(0,.115,0,.075,.045,.075,0x343d2e);mk(0,.16,0,.04,.045,.04,0x8e9a7d);mk(.055,.075,0,.10,.02,.022,0xffb35c,0xff8a2a);mk(-.055,.05,0,.022,.09,.022,0xffb35c,0xff8a2a);}
 else if(i===1){mk(0,0,0,.115,.21,.115,0xa8432a);mk(0,.13,0,.07,.055,.07,0x7a2f1f);mk(0,.175,.01,.045,.04,.045,0xf3deb4);mk(0,.06,.062,.085,.075,.03,0xff9d4f,0xff6a2a);}
 else {mk(0,0,0,.125,.175,.125,0xd6dfe8);mk(0,.105,0,.085,.045,.085,0x8fd3ff,0x4fb9e8);mk(0,0,.067,.07,.06,.02,0x2e3a44);mk(0,.03,.068,.04,.04,.012,0xbfe8ff,0x7fd2ff);}
 // 右手握住弹体、左手托底（体素手套块）
 const rh=mk(.075,-.075,.095,.12,.15,.16,glove);rh.rotation.x=-.18;mk(.075,.01,.15,.11,.03,.06,gloveHi);
 const lh=mk(-.02,-.13,.03,.13,.11,.15,glove);lh.rotation.x=.12;
 g.userData.held=i;return g;}
function updateActorVisual(a,e,stage,style){
 if(a.style===style)return;
 if(a.visual&&a.visual!==a.legacy){if(a.weaponRoot)a.legacy?.weaponHand.add(a.weaponRoot);a.visual.root.removeFromParent();a.visual.dispose();for(const node of a.classicParts)node.visible=true;}
 a.style=style;
 if(!a.legacy){
  a.classicParts=a.model.children.slice();
  const arms=a.arms.map(n=>{const end=new T.Group();n.add(end);end.position.set(0,-.47,-.035);return {upper:n,end};});
  const rig=createHumanoidRig(a.model,{head:a.head,arms,legs:a.legs.map(upper=>({upper}))});
  a.legacy={rig,weaponHand:rig.mount,pose:(p,w)=>rig.apply({...p,castStyle:e.kind==='shield'||e.kind==='reflect'?'guard':undefined},w),dispose(){}};
 }
 if(style==='classic')a.visual=a.legacy;
 else {a.visual=characterVisual(style,e,stage)??builtCharacter('frontier',e,stage);for(const node of a.classicParts)node.visible=false;a.model.add(a.visual.root);}
 if(a.weaponRoot){swapActorWeapons(a,style);a.visual.weaponHand.add(a.weaponRoot);
  // frontier 合批几何被 applyWeaponStyle 换成单个 panel，故该档跳过并恢复合批资源。
  if(style==='frontier')restoreFrontierWeapons(a.weaponRoot);else applyWeaponStyle(a.weaponRoot,style);}
}
export class View{
 constructor(canvas){
  this.canvas=canvas;this.draw=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});this.draw.setClearColor(0x26323e);this.draw.outputColorSpace=T.SRGBColorSpace;this.draw.toneMapping=T.ACESFilmicToneMapping;this.draw.toneMappingExposure=1.13;
  this.draw.shadowMap.enabled=false;this.draw.shadowMap.type=T.PCFShadowMap;
  this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(74,1,.055,155);this.scene.add(this.camera);
  this.hemi=new T.HemisphereLight(0xc6e2ff,0x776151,2.04);this.scene.add(this.hemi);
  this.sun=new T.DirectionalLight(0xffdfc1,2.55);this.sun.position.set(-19,31,15);this.sun.target.position.set(0,3,0);this.sun.castShadow=true;this.sun.shadow.mapSize.set(1536,1536);Object.assign(this.sun.shadow.camera,{left:-31,right:31,top:31,bottom:-31,near:1,far:100});this.sun.shadow.normalBias=.073;this.sun.shadow.bias=-.00022;this.sun.shadow.radius=2;this.scene.add(this.sun,this.sun.target);
  // 灯池预建 5 层×2 侧；setWorld 按 topo.levels 隐藏多余灯，第 1 关仍只用前 6 盏且逐字段一致。
  this.lamps=[];for(let i=0;i<10;i++){const l=new T.PointLight(0xffaa70,46,12,1.34);this.lamps.push(l);this.scene.add(l);}
  this.spot=new T.SpotLight(0xffd09a,62,20,Math.PI*.36,.76,1.28);this.spot.castShadow=true;this.spot.shadow.mapSize.set(768,768);this.spot.shadow.normalBias=.035;this.spot.shadow.bias=-.00026;this.scene.add(this.spot,this.spot.target);
  this.fp=new T.Group();this.camera.add(this.fp);this.guns=[0,1,2].map(i=>gunModel(i,DEFAULT_CHARACTER_STYLE));this.fp.add(...this.guns);this.frontierGuns=[0,1,2].map(frontierGunModel);this.fp.add(...this.frontierGuns);
  // 第一人称枪口焰挂在 fp（与枪共用 carrier），不属任何一把枪，syncFpGuns/applyWeaponStyle 均不触碰，也不进 fx 的 dispose 循环。
  this.fpFlash=frontierMuzzleFlash();this.fpFlash.material.depthTest=false;this.fpFlash.renderOrder=6;this.fp.add(this.fpFlash);this.fpFlashLife=0;this.fpFlashWid=0;
  this.syncFpGuns();this.entities=new Map();this.pickups=new Map();this.haz=new Map();this.nades=new Map();this.fx=[];this.pops=[];this.casings=[];this.dynamic=new Map();this.recoil=0;this.swing=0;this.swingDir=1;this.lastTime=0;this.size=[0,0];
  this.slashArc=frontierSlashArc();this.slashArc.position.set(0,-.03,-.72);this.slashArc.visible=false;this.camera.add(this.slashArc);
  this.held=new T.Group();this.fp.add(this.held);this.heldModels=[0,1,2].map(frontierNadeModel);for(const g of this.heldModels){g.visible=false;this.held.add(g);}this.heldKind=0;this.armMix=0;this.throwMix=0;
  this.arcGroup=new T.Group();this.arcGroup.visible=false;this.scene.add(this.arcGroup);
  // 投掷预览改为低不透明度全息环：细环 + 扫描环脉动，避免大面积实色圆盘压住场景。
  this.arcDots=new T.InstancedMesh(frontierArcDots(),new T.MeshBasicMaterial({color:0xffc08a,transparent:true,opacity:.58,depthWrite:false,blending:T.AdditiveBlending}),120);this.arcDots.frustumCulled=false;this.arcDots.instanceMatrix.setUsage(T.DynamicDrawUsage);this.arcDots.count=0;this.arcGroup.add(this.arcDots);
  this.arcLineMat=frontierTrailMaterial(0xffc08a);this.arcLineMat.opacity=.14;this.arcLine=new T.Line(new T.BufferGeometry(),this.arcLineMat);this.arcLine.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(256*3),3).setUsage(T.DynamicDrawUsage));this.arcLine.geometry.setDrawRange(0,0);this.arcLine.frustumCulled=false;this.arcGroup.add(this.arcLine);
  const arcMat=()=>new T.MeshBasicMaterial({color:0xffb066,transparent:true,opacity:.3,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending});
  this.arcGround=new T.Group();this.arcDisc=new T.Mesh(frontierArcDisc(),arcMat());this.arcDisc.material.opacity=.012;this.arcRing=new T.Mesh(frontierArcRing(),arcMat());this.arcRing.material.opacity=.32;this.arcPulse=new T.Mesh(frontierArcRing(),arcMat());
  this.arcGrid=[.34,.67].map(()=>{const m=new T.Mesh(frontierArcRing(),arcMat());m.material.opacity=.05;this.arcGround.add(m);return m;});
  this.arcGround.add(this.arcDisc,this.arcRing,this.arcPulse);this.arcGroup.add(this.arcGround);this.arcAir=new T.Mesh(frontierArcRing(),arcMat());this.arcAir.material.opacity=.18;this.arcGroup.add(this.arcAir);
  this.setWorld(0);
  this.bulletTrails=new Map();for(const team of Object.keys(TEAMS)){const g=new T.BufferGeometry(),a=new T.BufferAttribute(new Float32Array(256*6),3).setUsage(T.DynamicDrawUsage);g.setAttribute('position',a);g.setDrawRange(0,0);const lineMat=frontierTrailMaterial(TEAMS[team].color);lineMat.opacity=.98;const line=new T.LineSegments(g,lineMat);line.frustumCulled=false;this.scene.add(line);const heads=new T.InstancedMesh(frontierTracer(),new T.MeshBasicMaterial({color:team==='monster'?0xffddb2:team==='blue'?0xcaf3ff:0xffbcb2}),256);heads.count=0;heads.frustumCulled=false;heads.instanceMatrix.setUsage(T.DynamicDrawUsage);this.scene.add(heads);this.bulletTrails.set(team,{g,a,heads,n:0});}
  this.bulletMatrix=new T.Matrix4();
  this.bubbleGeo=frontierBubbleGeometry();
  // 敌方弹幕贴近镜头时曾是灰白硬边大圆盘：改成低不透明度加色全息泡，保留弹体可读但不遮挡场景。
  this.bubbles=new T.InstancedMesh(this.bubbleGeo,frontierBubbleMaterial(),256);
  this.bubbles.count=0;this.bubbles.frustumCulled=false;this.bubbles.instanceMatrix.setUsage(T.DynamicDrawUsage);this.bubbles.renderOrder=5;this.scene.add(this.bubbles);
  this.quality('low');
  // 只读诊断钩子，供无头浏览器/CDP 验收（不改变任何玩法状态）。
  if(typeof window!=='undefined')window.__renderStats=()=>({crateDetails:this.map?.userData.crateDetails??0,
   casings:this.casings.length,casingsActive:this.casings.filter(c=>c.on).length,
   flashScales:[...this.entities.values()].map(a=>a.flash?.scale.x??null).filter(v=>v!==null),
   bubbles:this.bubbles.count,arcVisible:this.arcGroup.visible,fpFlash:!!this.fpFlash.visible,fpFlashLife:this.fpFlashLife,
   casingPts:this.casings.filter(c=>c.on).map(c=>this.projectPoint(c.m.position.x,c.m.position.y,c.m.position.z)),
   casingVis:this.casings.filter(c=>c.on).map(c=>({v:c.m.visible,o:c.m.material.opacity,s:c.m.scale.x,p:[c.m.position.x,c.m.position.y,c.m.position.z]})),
   camPos:[this.camera.position.x,this.camera.position.y,this.camera.position.z],
   casingParent:this.casings.filter(c=>c.on).map(c=>c.m.parent===this.scene),drawCalls:this.draw.info.render.calls});
 }
 quality(k){this.low=k==='low';this.draw.shadowMap.enabled=!this.low;this.dpr=k==='high'?1.65:this.low?.78:1.15;this.size=[0,0];this.lightFloor=-1;}
 syncFpGuns(){const frontier=(this.actorStyle??DEFAULT_CHARACTER_STYLE)==='frontier';for(const g of this.guns)if(frontier)g.visible=false;for(const g of this.frontierGuns)if(!frontier)g.visible=false;}
 characterStyle(style,report){
  style=resolveCharacterStyle(style);const request=this.styleRequest=(this.styleRequest??0)+1;
  // One style switch updates actors, enemies, all three weapons and throwables together.
  const applyLook=s=>{this.actorStyle=s;applyWeaponStyle(this.fp,s);if(s==='frontier')restoreFrontierWeapons(this.fp);for(const o of this.nades.values())applyWeaponStyle(o,s);this.syncFpGuns();this.handsKey=null;};
  const delta=style==='delta',ready=delta?this.deltaAssetsReady:this.assetsReady;
  if((style!=='imported'&&!delta)||ready){applyLook(style);report?.('',style);return;}
  applyLook(DEFAULT_CHARACTER_STYLE);report?.(delta?'正在加载三角洲干员模型，暂用原创科幻。':'正在加载现成模型，暂用原创科幻。',this.actorStyle);
  (delta?loadDeltaAssets():loadCharacterAssets()).then(()=>{if(delta)this.deltaAssetsReady=true;else this.assetsReady=true;if(this.styleRequest===request){applyLook(style);report?.('',style);}}).catch(()=>{if(this.styleRequest===request)report?.(delta?'三角洲干员模型未能加载，暂用原创科幻。切到另一档后再选三角洲干员可重试。':'现成模型未能加载，暂用原创科幻。切到另一档后再选现成模型可重试。',this.actorStyle);});
 }
 updateHands(team){
  const style=this.actorStyle??DEFAULT_CHARACTER_STYLE,key=`${style}/${team}`;if(this.handsKey===key)return;this.handsKey=key;
  const guns=style==='frontier'?this.frontierGuns:this.guns;
  for(const [i,g] of guns.entries()){
   const previous=this.viewHands?.[i];if(previous){previous.root.removeFromParent();previous.dispose();}
  }
  for(const g of [...this.guns,...this.frontierGuns])for(const h of g.userData.classicHands)h.visible=false;
  this.viewHands=guns.map((g,i)=>{const h=firstPersonHands(style,team,i);g.add(h.root);return h;});
 }
 updateLights(floor){if(floor===this.lightFloor)return;this.lightFloor=floor;const relay=this.world.cfg.style==='relay';const topo=this.world.topo??null,levels=topo?.levels??3,floorH=topo?.floorH??4,hx=topo?.hx??24,hz=topo?.hz??26;for(let i=0;i<this.lamps.length;i++)this.lamps[i].visible=Math.floor(i/2)<levels&&(!this.low||Math.floor(i/2)===(relay?1:floor));this.spot.visible=!this.low&&!relay;this.hemi.intensity=this.low?2.55:2.04;this.spot.position.set(-5.7*(hx/24),3.72+floorH*floor,16*(hz/26));this.spot.target.position.set(1*(hx/24),floorH*floor,5*(hz/26));this.spot.color.setHex(this.world.cfg.colors[3]);}
 setWorld(key){
  // disposeFrontierScene 的 releaseBatch() 已释放 frontierMaterials 的全部贴图与材质（relay 档 this.mats 为空），
  // 故不再重复 m.map?.dispose()/m.dispose()；其余共享几何由 clearScene 的 frontierFxShared 排除表保护。
  this.i=key;if(this.slashArc){this.slashArc.visible=false;this.swing=0;}if(this.map){disposeFrontierScene(this.map);disposeFrontierProps(this.map);this.scene.remove(this.map);clearScene(this.map);for(const o of this.map.userData.disposable??[])o.dispose();}
  for(const k of ['entities','pickups','haz'])for(const id of this[k].keys())this.remove(k,id);
  for(const o of this.nades.values()){this.scene.remove(o);disposeFrontierProps(o);o.traverse(c=>c.material?.dispose());}this.nades.clear();
  for(const e of this.fx){this.scene.remove(e.a);e.a.geometry?.dispose();e.a.material?.dispose();}this.fx=[];
  for(const p of this.pops){this.scene.remove(p.g);p.mat.dispose();}this.pops=[];
  // 弹壳池挂在 scene 上（不在 map 里），换关卡时手动释放并清空，避免跨关卡残留。
  for(const c of this.casings){this.scene.remove(c.m);c.m.geometry.dispose();c.m.material.dispose();}this.casings=[];
  this.map=new T.Group();this.map.userData.disposable=[];this.scene.add(this.map);const duel=typeof key==='string',i=duel?2:key;this.world=duel?makeDuelWorld(key):makeWorld(key);const cfg=this.world.cfg,relay=cfg.style==='relay';this.mats=relay?{}:frontierMaterials(cfg);this.dynamic.clear();
  // topo 缺省（第 1 关/duel）回退旧 hall 3 层 24×26、层高 4，所有比例系数为 1，保证逐字段一致。
  const topo=this.world.topo??null,site=topo?.site??'hall',levels=Math.min(topo?.levels??3,this.lamps.length/2),floorH=topo?.floorH??4,hx=topo?.hx??24,hz=topo?.hz??26;
  const outdoor=['outdoor','arena','road'].includes(site),large=hx>28||hz>28;
  const fogDensity=relay?.007:duel?.015:outdoor?(large?.008:.010):large?.013:.017;
  this.scene.background=new T.Color(cfg.colors[4]).multiplyScalar(relay?.57:duel?.82:.68);this.scene.fog=new T.FogExp2(cfg.colors[4],fogDensity);this.sun.color.setHex(cfg.colors[3]);this.hemi.color.setHex(relay?0xd5e5f8:duel?0xffe7cb:i===0?0xc5d7ec:0xc7e3ff);
  this.relayArt=relay?buildRelayScene(this.map,this.world):null;
  if(!relay){
  const batches=new Map();
  // 箱体细节：parts 的 (x,y,z) 是盒中心、w/h/d 是外接尺寸（与 geometry(parts) 一致），故细节 Mesh 直接放在 (b.x,b.y,b.z)，无需 y 偏移。
  // 动态部件把细节挂到其 ms 子节点上，位置取 (0,0,0)，随 partActive / partPosition 一起移动和隐藏。
  // 先收集候选再统一分配：最多 4 个较大的 steel/sand/barrier 掩体挤进原有预算，其余仍给 crate/cart/container/slit，总数不超过 CRATE_DETAIL_CAP。
  let detailN=0;const detailCandidates=[];
  const addDetail=(b,parent)=>{
   const crate=['crate','cart','container','slit'].includes(b.kind),cover=['steel','sand','barrier'].includes(b.kind);
   if(!crate&&!cover||b.h<.6||Math.min(b.w,b.d)<.5||b.w*b.h*b.d<.8)return;
   detailCandidates.push({b,parent,crate});
  };
  for(const b of this.world.parts){if(b.move||b.active||b.hp||b.kind==='beam'){
   const ms=new T.Mesh(geometry([{...b,x:0,y:0,z:0}]),this.mats[b.kind]);ms.position.set(b.x,b.y,b.z);ms.castShadow=!['water','lava','beam'].includes(b.kind);ms.receiveShadow=true;this.map.add(ms);this.dynamic.set(b.id,{b,ms});addDetail(b,ms);
  }else{const key=`${b.kind}:${Math.round(b.y/floorH)}`;if(!batches.has(key))batches.set(key,[]);batches.get(key).push(b);addDetail(b,null);}}
  const covers=detailCandidates.filter(c=>!c.crate&&c.b.y<2).sort((a,b)=>b.b.w*b.b.h*b.b.d-a.b.w*a.b.h*a.b.d).slice(0,4);
  for(const {b,parent} of [...covers,...detailCandidates.filter(c=>c.crate)]){
   if(detailN>=CRATE_DETAIL_CAP)break;
   const d=frontierCrateDetail(b.w,b.h,b.d);
   if(parent)parent.add(d);else{d.position.set(b.x,b.y,b.z);this.map.add(d);}
   detailN++;
  }
  this.map.userData.crateDetails=detailN;
  const decor=(kind,x,y,z,w,h,d)=>{const key=`${kind}:decor`;if(!batches.has(key))batches.set(key,[]);batches.get(key).push({kind,x,y,z,w,h,d});};
  for(const p of frontierDecorParts(i,{hx,hz,levels}))decor(p.kind,p.x,p.y,p.z,p.w,p.h,p.d);
  for(const b of batches.values()){const name=b[0].kind,a=new T.Mesh(geometry(b),this.mats[name]);a.castShadow=!['trim','light','mark','belt','step','grate'].includes(name);a.receiveShadow=true;this.map.add(a);}
  }
  // 灯位按 hx/hz/floorH 比例缩放并 clamp 在场地内（原场地系数均为 1）；relay 分支保持原样。
  const lampX=clamp(11*(hx/24),-hx+1,hx-1),lampZ0=clamp(7*(hz/26),-hz+1,hz-1),lampZ1=clamp(-12*(hz/26),-hz+1,hz-1),lampY=2.76*(floorH/4);
  for(let f=0;f<levels;f++)for(let side=0;side<2;side++){
   const idx=f*2+side,l=this.lamps[idx];l.color.setHex(relay?(side?0xa5cbf1:0xffddb5):side?cfg.colors[3]:i===0?0x74b7db:0x76afff);
   if(relay)l.position.set(side?9:-9,3.45,(f-1)*13);else l.position.set(side?lampX:-lampX,f*floorH+lampY,side?lampZ1:lampZ0);}
  for(let idx=levels*2;idx<this.lamps.length;idx++)this.lamps[idx].visible=false;
  for(const pad of this.world.pads){const g=frontierPad(pad.type);g.position.set(pad.x,pad.y+.026,pad.z);this.map.add(g);}
  this.visualY=null;this.smoothed=null;this.recoil=0;this.lightFloor=-1;
 }
 remove(key,id){const table=this[key],o=table.get(id);const g=o.group??o.g;this.scene.remove(g);o.visual?.dispose();for(const m of o.own??o.m??[]){m.dispose();}if(key==='haz'){o.fill.dispose();o.rim.dispose();g.userData.geo?.dispose();g.userData.marker?.material.dispose();}disposeFrontierProps(g);if(key==='entities')o.weaponDispose?.();table.delete(id);}
 event(e,me){
  if(e.type==='throw'&&e.from===me)this.throwMix=1;
  if(e.type==='arm'&&e.from===me)this.throwMix=0;
  if(e.type==='disarm'&&e.from===me)this.throwMix=.45;
  if(e.type==='shot'){const self=e.from===me;if(self){this.recoil=e.w===1?.44:e.w===2?.12:.21;if(e.w===2){this.swing=1;this.swingDir=-this.swingDir;}
    // 仅 frontier 档的自机开火点亮第一人称枪口焰（短寿命，逐帧淡出）；其它风格沿用原行为。
    if(e.w!==2&&(this.actorStyle??DEFAULT_CHARACTER_STYLE)==='frontier'){this.fpFlashLife=.16;this.fpFlashWid=e.w;}}const a=this.entities.get(e.from);if(a?.weaponRoot){if(e.w===2){a.swing=1;a.swingDir=self?this.swingDir:-a.swingDir;}else a.kick=Math.max(a.kick,e.w===1?1.35:1);}}
  if(e.type==='shot'&&e.w!==2&&Number.isFinite(e.x))this.ejectCasing(e,me);
  if(e.type==='beam'||e.type==='impact'&&e.short){const beam=e.type==='beam',a=new T.Vector3(e.x,e.y,e.z),b=beam?new T.Vector3(e.ex,e.ey,e.ez):new T.Vector3(e.x-e.dx*.55,e.y-e.dy*.55,e.z-e.dz*.55);
   const g=new T.BufferGeometry().setFromPoints([a,b]),lineMat=frontierTrailMaterial(beam?0xf4a4ff:TEAMS[e.team].color);lineMat.opacity=.9;
   const line=new T.Line(g,lineMat),life=beam?.34:.105;line.frustumCulled=false;this.scene.add(line);this.fx.push({a:line,life,total:life});}
  if((!this.low||this.fx.length<8)&&['death','break','hit','impact'].includes(e.type)&&Number.isFinite(e.x)){
   const n=this.low?3:e.type==='hit'||e.type==='impact'?5:13,g=frontierSparkGeometry(n),v=[];
   g.translate(e.x,e.y,e.z);
   for(let i=0;i<n;i++)v.push((Math.random()-.5)*6,Math.random()*5+.5,(Math.random()-.5)*6);
   const m=frontierSparkMaterial(e.weak?0xffe0a0:e.type==='death'?0xff8b55:0xa8e3ef,.11);
   const a=new T.Points(g,m);a.frustumCulled=false;this.scene.add(a);this.fx.push({a,life:.51,total:.51,v});}
  if(e.type==='pop'&&Number.isFinite(e.x))this.bubbleBurst(e);
  if(e.type==='boom'&&Number.isFinite(e.x)){
   const kind=e.kind,rad=e.rad??5,col=kind==='fire'?0xff7a35:kind==='flash'?0xfff6d6:0xffb35c;
   const m=frontierImpactFx(kind);m.position.set(e.x,e.y,e.z);this.scene.add(m);
   const life=kind==='flash'?.34:.42;this.fx.push({a:m,life,total:life,grow:u=>rad*(kind==='flash'?.22+.5*u:.12+.52*u)});
   if(!this.low&&this.fx.length<10){const n=kind==='flash'?10:14,g=frontierSparkGeometry(n),v=[];
    g.translate(e.x,e.y,e.z);
    for(let i=0;i<n;i++){const ang=Math.random()*Math.PI*2,sp=3+Math.random()*5;v.push(Math.cos(ang)*sp,2+Math.random()*5,Math.sin(ang)*sp);}
    const pm=frontierSparkMaterial(col,.16);pm.blending=kind==='flash'?T.AdditiveBlending:T.NormalBlending;
    const pts=new T.Points(g,pm);pts.frustumCulled=false;this.scene.add(pts);this.fx.push({a:pts,life:.65,total:.65,v});}
  }
 }
 // 弹壳池：只在开火事件时懒创建 frontierCasing()（独立几何+材质），之后循环复用，不进 fx 的 dispose 循环。
// 自机弹壳原本生成在眼位前方 .3m / 下方 .16m，落在近平面上被放大成横穿画面的大金块；
// 现改为相机右下方约 1m 外、缩小实例并提前淡出，仍保留少量小弹壳抛出。
 ejectCasing(e,me){
  const cap=this.low?12:CASING_CAP;
  let c=this.casings.find(o=>!o.on);
  if(!c&&this.casings.length<cap){
   const m=frontierCasing();m.visible=false;m.material.transparent=true;m.material.depthWrite=false;
   // 缩小后近镜弹壳在暗地面里过于灰暗，仅提亮池实例自身材质，保持小尺寸与金色识别度。
   m.material.emissive.setHex(0xffffff);m.material.emissiveIntensity=3;m.material.metalness=0;m.material.needsUpdate=true;
   this.scene.add(m);c={m,on:false,v:new T.Vector3(),spin:new T.Vector3(),life:0,total:1};this.casings.push(c);
  }
  if(!c)return;
  const self=e.from===me,yaw=self?(this.lookYaw??0):(this.entities.get(e.from)?.group.rotation.y??0);
  const f=aim(yaw,0),rx=Math.cos(yaw),rz=-Math.sin(yaw),j=Math.random;
  if(self)c.m.position.set(e.x+f.x*.95+rx*.42,e.y-.50,e.z+f.z*.95+rz*.42);
  else c.m.position.set(e.x+f.x*.30+rx*.16,e.y-.16,e.z+f.z*.30+rz*.16);
  c.m.rotation.set(j()*6,j()*6,j()*6);
  c.scale=self?2:.6;c.baseOpacity=self?.9:1;
  c.m.scale.setScalar(c.scale);c.m.material.opacity=c.baseOpacity;c.m.visible=true;
  const side=self?1.0+j()*.6:1.4+j()*.8,up=self?.5+j()*.4:2.0+j()*.9,out=.25+j()*.35;
  c.v.set(rx*side+f.x*out,up,rz*side+f.z*out);
  c.spin.set((j()-.5)*18,(j()-.5)*22,(j()-.5)*18);
  c.total=c.life=self?.42+j()*.16:.7+j()*.2;c.on=true;
 }
 bubbleBurst(e){
  const count=this.low?5:8,rad=e.rad??BUBBLE.radius,mat=frontierBubbleMaterial();mat.opacity=.92;const g=new T.Group();g.position.set(e.x,e.y,e.z);
  const parts=[];
  for(let i=0;i<count;i++){const m=new T.Mesh(this.bubbleGeo,mat),a=(i/count)*Math.PI*2+Math.random()*.6,sp=rad*(1.5+Math.random()*1.5),size=rad*(.16+Math.random()*.15);
   m.position.set(Math.cos(a)*rad*.35,(Math.random()-.5)*rad*.7,Math.sin(a)*rad*.35);m.scale.setScalar(size);g.add(m);
   parts.push({m,vx:Math.cos(a)*sp,vy:(Math.random()-.35)*sp*.8+.55,vz:Math.sin(a)*sp,size});}
  this.scene.add(g);this.pops.push({g,mat,parts,life:.62,total:.62});
 }
 render(state,me,look,meta,dt,now){
  const w=this.canvas.clientWidth,h=this.canvas.clientHeight;if(w<10||h<10)return;
  if(this.size[0]!==w||this.size[1]!==h){this.size=[w,h];this.draw.setPixelRatio(Math.min(window.devicePixelRatio||1,this.dpr??1.25));this.draw.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
  const t=now*.001,vis=state?.time??t;
  if(state!==this.netState){this.netState=state;this.netAt=t;}
  if(state){const key=mapKey(state);if(key!==this.i)this.setWorld(key);}
  this.relayArt?.tick(vis,this.low);
  const m=state?.m??{on:false,railX:Math.sin(t*.6)*10,carts:{}},dead=state?.destroyed??{};
  for(const {b,ms} of this.dynamic.values()){ms.visible=partActive(b,m,dead);const p=partPosition(b,m);ms.position.x=p.x;ms.position.z=p.z;if(b.kind==='beam'){const active=b.x===(m.on?9:-9);ms.visible=active;ms.material.opacity=.22+.26*Math.max(0,Math.sin(vis*2.1));}}
  const topo=this.world.topo??null,floorH=topo?.floorH??4,maxFloor=(topo?.levels??3)-1;const floor=me?clamp(Math.floor((me.y+.75)/floorH),0,maxFloor):maxFloor;this.updateLights(floor);
  if(!me){this.fp.visible=false;this.aimRay=null;this.camera.fov=49;this.camera.updateProjectionMatrix();this.camera.position.set(29+Math.sin(t*.18)*7,17+Math.sin(t*.31)*2,31+Math.cos(t*.18)*6);this.camera.lookAt(-5,3,-6);}
  else{
   const p=meta.pred??me,dead=me.down||me.dead;smooth(this,p,dt);const dir=aim(look.yaw,look.pitch);this.lookYaw=look.yaw;
   const bob=(!dead&&meta.moving)?Math.sin(t*(p.stance==='stand'?12:9))*.037:0;
   const height=dead?.47:STANCES[p.stance]-.12, targetY=this.smoothed.y+height+bob;
   this.visualY??=targetY;this.visualY=T.MathUtils.lerp(this.visualY,targetY,1-Math.exp(-dt*15));
   _p.set(this.smoothed.x,this.visualY,this.smoothed.z);const first=!meta.third||(meta.ads&&me.weapon===1)||!!dead;
   const fov=meta.ads&&me.weapon===1?26:meta.ads?61:meta.sprint?77:72;if(Math.abs(this.camera.fov-fov)>.03){this.camera.fov=T.MathUtils.lerp(this.camera.fov,fov,1-Math.exp(-dt*13));this.camera.updateProjectionMatrix();}
   if(first)this.camera.position.copy(_p);
   else{const s=meta.shoulder??1,a=Math.cos(look.yaw)*.60*s,b=-Math.sin(look.yaw)*.60*s;
    soft.set(-dir.x*3.0+a,Math.max(.10,-dir.y*3.0+.25),-dir.z*3.0+b);const len=soft.length();soft.normalize();const hit=rayWorld(this.world,m,state.destroyed,_p,soft,len);
    this.camera.position.copy(_p).addScaledVector(soft,Math.max(.05,hit.t-.25));}
   this.camera.lookAt(this.camera.position.x+dir.x,this.camera.position.y+dir.y,this.camera.position.z+dir.z);this.aimRay=null;this.fp.visible=first&&!dead&&!(meta.ads&&me.weapon===1);this.recoil=T.MathUtils.lerp(this.recoil,0,1-Math.exp(-dt*13));
   const motionDt=state?.paused?0:dt,wid=me.weapon,W=WEAPONS[wid],reload=W.mag>0&&me.reload>0;
   if(this.viewWeapon!==wid){this.viewSwap=this.viewWeapon===undefined?0:1;this.viewWeapon=wid;this.swing=0;this.recoil=0;}
   this.viewAds=damp(this.viewAds??0,Number(!!meta.ads),motionDt,17);this.viewMove=damp(this.viewMove??0,Math.min(1,Math.hypot(meta.moveX||0,meta.moveZ||0)||Number(!!meta.moving)),motionDt,11);
   this.viewRun=damp(this.viewRun??0,Number(!!meta.sprint&&!!meta.moving),motionDt,10);this.viewGait=(this.viewGait??0)+motionDt*this.viewMove*(9+this.viewRun*6);
   const motion=sampleCharacterMotion({view:true,wid,t:vis,gait:this.viewGait,strength:this.viewMove,run:this.viewRun,ads:this.viewAds,moveX:meta.moveX,moveZ:meta.moveZ,kick:this.recoil*3,swing:this.swing,dir:this.swingDir,swap:this.viewSwap,reload:Number(reload),rp:reload?clamp(1-me.reload/W.reload,0,1):0},this.viewMotion??=createMotionPose());
   this.swing=Math.max(0,this.swing-motionDt*2.88);this.viewSwap=Math.max(0,this.viewSwap-motionDt*4.4);
   this.fp.position.copy(motion.carrier);this.fp.quaternion.copy(motion.carrierQ);
   const armed=!!me.armed&&!dead,heldVisible=armed&&first;
   if(armed)this.heldKind=me.armed.i;
   this.armMix=damp(this.armMix??0,heldVisible?1:0,motionDt,15);this.throwMix=Math.max(0,(this.throwMix??0)-motionDt*4.4);
   if(this.throwMix>0){const u=Math.sin(Math.min(1,this.throwMix)*Math.PI);this.fp.position.y-=u*.18;this.fp.position.z-=u*.12;}
   if(this.armMix>.01){
    const hm=this.heldModels[this.heldKind]??this.heldModels[0];for(const g of this.heldModels)g.visible=g===hm;
    const fuseLeft=me.armed?me.armed.fuseAt-(state?.time??0):9,shake=fuseLeft<1.2&&fuseLeft>0?1:0;
    hm.position.set(.30+Math.sin(t*53)*.004*shake,.06-.30*this.armMix+Math.sin(t*2.1)*.008,-.52+.10*this.armMix);
    hm.rotation.set(-.34+.12*this.armMix+Math.sin(t*49)*.03*shake,.62+t*.32,.10);hm.scale.setScalar(.9);
   }else for(const g of this.heldModels)g.visible=false;
   const arc=this.slashArc,au=clamp((motion.swingPhase-.17)/.48,0,1);arc.visible=first&&!dead&&wid===2&&au>0&&au<1;
   if(arc.visible){arc.material.opacity=Math.sin(au*Math.PI)*.9;arc.rotation.z=this.swingDir*(1.35-2.9*au);arc.scale.setScalar(.82+.38*Math.sin(au*Math.PI));}
   if(this.fp.visible){this.updateHands(me.team??'blue');this.viewHands[wid].update(motion,this.fp);}
   const frontier=this.actorStyle==='frontier';
   for(let j=0;j<this.guns.length;j++)this.guns[j].visible=j===wid&&!heldVisible&&!frontier;
   for(let j=0;j<this.frontierGuns.length;j++)this.frontierGuns[j].visible=j===wid&&!heldVisible&&frontier;
   const fl=this.fpFlash;this.fpFlashLife=Math.max(0,this.fpFlashLife-motionDt);
   fl.visible=frontier&&this.fp.visible&&!heldVisible&&this.fpFlashWid!==2&&this.fpFlashLife>0;
   if(fl.visible){const k=clamp(this.fpFlashLife/.16,0,1);fl.position.fromArray(FP_MUZZLES[this.fpFlashWid===1?1:0]);
    fl.scale.setScalar((this.fpFlashWid===1?1.35:1)*(.105+.065*k));fl.rotation.z=t*9+this.fpFlashWid;fl.material.opacity=.9*Math.sqrt(k);}
  }
  const all=[...(state?.mob??[]),...(state?.players??[]).map(p=>({...p,ally:true,kind:'ally',face:p.yaw}))];
  const style=this.actorStyle??DEFAULT_CHARACTER_STYLE,stage=this.world.duel?0:this.i;
  const live=new Set();for(const e of all){live.add(e.id);let a=this.entities.get(e.id);if(!a){a=actor(e,stage,style);this.entities.set(e.id,a);this.scene.add(a.group);}
   const self=e.id===me?.id,x=self?(meta.pred?.x??e.x):e.x,y=self?(meta.pred?.y??e.y):e.y,z=self?(meta.pred?.z??e.z):e.z;
   const distance=me?Math.hypot(x-me.x,z-me.z):0;
   a.group.visible=!(self&&(!meta.third||(meta.ads&&me.weapon===1)||me.down||me.dead))&&!e.dead&&(!this.low||!me||distance<76&&Math.abs(y-me.y)<9);
   const far=(this.low&&distance>23||style!=='classic'&&distance>42)&&!e.ally&&e.kind!=='boss'&&e.kind!=='cloneDecoy';
   a.model.visible=!far;a.lod.visible=far&&style==='classic';if(a.styleLod)a.styleLod.visible=far&&a.lodStyle===style;
   if(!a.group.visible){a.last.set(x,y,z);continue;}
   if(!far)updateActorVisual(a,e,stage,style);
   else if(a.lodStyle!==style){a.styleLod?.removeFromParent();a.styleLod=characterLod(style,e,stage);a.lodStyle=style;if(a.styleLod)a.group.add(a.styleLod);}
   if(a.last.x===Infinity||a.last.distanceToSquared(_p.set(x,y,z))>24)a.last.set(x,y,z);
   const ox=a.last.x,oz=a.last.z;a.last.lerp(_p.set(x,y,z),1-Math.exp(-dt*23));a.speed=T.MathUtils.lerp(a.speed,Math.hypot(a.last.x-ox,a.last.z-oz)/dt,1-Math.exp(-dt*9));a.group.position.copy(a.last);
   const heading=e.ally?e.face:Math.PI+e.face,turn=Math.atan2(Math.sin(heading-a.group.rotation.y),Math.cos(heading-a.group.rotation.y));a.group.rotation.y+=turn*Math.min(1,dt*15);
   const stance=self?(meta.pred?.stance??e.stance):e.stance,low=e.down||stance==='prone',slide=stance==='slide',crouch=stance==='crouch',crawl=e.kind==='crawler',boss=e.kind==='boss';
   const motionDt=state?.paused?0:dt,strength=clamp(a.speed/3,0,1),run=clamp((a.speed-2.2)/2.7,0,1);const wClock=vis+a.phase;
   a.wind=damp(a.wind??0,e.cast>vis?1:0,motionDt,e.cast>vis?10:15);
   const wind=a.wind,shoot=e.fireAt>vis?clamp((e.fireAt-vis)*3.8,0,1):0,stagger=e.hit>vis?clamp((e.hit-vis)*3.7,0,1):0;
   a.gait=(a.gait+motionDt*strength*(crawl?15:e.dash?17:8+run*7))%(Math.PI*2);const w=Math.sin(a.gait),breath=Math.sin(wClock*3.2)*.012;
   const vx=a.last.x-ox,vz=a.last.z-oz,len=Math.hypot(vx,vz),cy=Math.cos(heading),sy=Math.sin(heading);
   const moveX=self?meta.moveX:len>1e-4?(vx*cy-vz*sy)/len:0,moveZ=self?meta.moveZ:len>1e-4?-(vx*sy+vz*cy)/len:0;
   const lean=low?1.44:slide?.76:crouch?.28:crawl?.26+strength*.18:e.dash?.62:-wind*.22+strength*.22-stagger*.32;
   const hop=e.leapAt>vis?Math.sin(clamp(1-(e.leapAt-vis)/.72,0,1)*Math.PI)*1.15:0;
   if(far){const lod=a.styleLod??a.lod;lod.rotation.x=lean;lod.position.y=breath+Math.abs(w)*strength*.08+hop;a.indicator.material.opacity=e.cast>vis?.72:0;continue;}
   a.model.rotation.x=T.MathUtils.lerp(a.model.rotation.x,lean,Math.min(1,dt*11));a.model.rotation.z=(crawl?.18:.11)*w*strength+stagger*.14;
   a.model.position.y=(low?.20:slide?.08:0)+breath+Math.abs(w)*strength*(crawl?.04:boss?.06:.10)+hop;
   if(e.ally)a.model.scale.y=slide?.57:crouch?.70:1;
   if(a.model.rotation.y!==0)a.model.rotation.y=0;
   if(e.ally&&a.weaponRoot){
    const wid=clamp(e.weapon??0,0,2);
    if(a.wid!==wid){a.swap=a.wid<0?0:1;a.wid=wid;for(let k=0;k<a.weapons.length;k++)a.weapons[k].visible=k===wid;a.kick=0;a.swing=0;}
    const W=WEAPONS[wid],rl=W.mag>0&&e.reload>0;a.reloadMix=Number(rl);a.reloadP=rl?clamp(1-e.reload/W.reload,0,1):0;
   }
   const pitch=self?look.pitch:e.pitch;
   if(e.ally&&y-(a.prevY??y)>.045)a.air=.23;
   a.air=Math.max(0,(a.air??0)-motionDt);a.prevY=y;a.ads=damp(a.ads??0,Number(!!self&&!!meta.ads),motionDt,14);
   const motion=a.visual.pose({dt:motionDt,t:vis,phase:a.phase,gait:a.gait,strength,run,moveX,moveZ,wind,shoot,stagger,hop,airborne:a.air>0,low,slide,crouch,crawl,ward:e.ward>vis,pitch,wid:a.wid,kick:e.ally?a.kick:shoot,swing:a.swing,dir:a.swingDir,swap:a.swap,ads:a.ads,reload:a.reloadMix,rp:a.reloadP},a.weaponRoot);
   if(a.arc){const au=clamp((motion.swingPhase-.17)/.48,0,1);a.arc.visible=au>0&&au<1;if(a.arc.visible){a.arc.material.opacity=Math.sin(au*Math.PI)*.88;a.arc.rotation.y=a.swingDir*(1.15-2.3*au);a.arc.scale.setScalar(.86+.28*Math.sin(au*Math.PI));}}
   if(a.flash){const k=a.kick,wid=a.wid;a.flash.visible=k>.45&&wid!==2;if(a.flash.visible){a.flash.position.fromArray(a.muzzles[wid]);a.flash.material.opacity=clamp((k-.33)/.8,0,1)*.92;
    // frontierMuzzleFlash() 根节点基准缩放 .11，乘回后与其它风格原有八面体焰的观感量级一致。
    const s=(wid===1?1.55:1)*(.7+k*.5);a.flash.scale.setScalar(a.flash.userData.frontierFlash?s*.11:s);a.flash.rotation.z=t*.9+wid;}}
   a.kick=damp(a.kick,0,motionDt,19);a.swing=Math.max(0,a.swing-motionDt*2.88);a.swap=Math.max(0,(a.swap??0)-motionDt*4.4);
   if(a.marker){a.marker.position.y=low?.82:slide?1.18:crouch?1.53:2.12;a.marker.rotation.set(0,Math.atan2(this.camera.position.x-x,this.camera.position.z-z)-a.group.rotation.y,0);}
   a.indicator.material.opacity=e.cast>vis?.82:e.ward>vis?.55:e.ally?.49:e.elite?.24:0;a.core.emissiveIntensity=e.hit>vis?2.5:e.ward>vis?1.65:.87;
  }for(const id of this.entities.keys())if(!live.has(id))this.remove('entities',id);
  const active=new Set();for(const u of state?.drops??[]){if(u.owner&&u.owner!==me?.id)continue;active.add(u.id);let o=this.pickups.get(u.id);if(!o){o=frontierPickup(u.kind);this.pickups.set(u.id,o);this.scene.add(o.g);}o.g.position.set(u.x,u.y+.30+Math.sin(t*3+u.x)*.08,u.z);o.g.rotation.y=t*1.11;}
  for(const id of this.pickups.keys())if(!active.has(id))this.remove('pickups',id);
  const nadeSeen=new Set();
  for(const n of state?.nades??[]){
   nadeSeen.add(n.id);let o=this.nades.get(n.id);
   if(!o){
    o=frontierNadeWorld(n.kind);applyWeaponStyle(o,this.actorStyle??DEFAULT_CHARACTER_STYLE);
    this.nades.set(n.id,o);this.scene.add(o);
   }
   o.position.set(n.x,n.y,n.z);o.rotation.x=t*5+n.x;o.rotation.y=t*4;
  }
  for(const [id,o] of this.nades)if(!nadeSeen.has(id)){this.scene.remove(o);disposeFrontierProps(o);o.traverse(c=>c.material?.dispose());this.nades.delete(id);}
  active.clear();for(const u of state?.haz??[]){active.add(u.id);let o=this.haz.get(u.id);if(!o){o=frontierDanger(u);this.haz.set(u.id,o);this.scene.add(o.g);}o.g.position.set(u.x,u.y+.055,u.z);o.fill.opacity=(vis<u.start?.10+Math.sin(t*15)*.04:.34)+(u.kind==='fire'?Math.sin(t*14+u.x*2)*.10:0);o.rim.opacity=vis<u.start?.48:.92;if(o.g.userData.marker)o.g.userData.marker.rotation.y=t*1.6;}
  for(const id of this.haz.keys())if(!active.has(id))this.remove('haz',id);
  for(const o of this.bulletTrails.values())o.n=0;
  let bubbleN=0;
  const ahead=state?.paused?0:clamp(t-(this.netAt??t),0,.068);
  for(const b of state?.bullets??[]){
   const q=b.d,lead=b.speed*ahead,x=b.x+q.x*lead,y=b.y+q.y*lead,z=b.z+q.z*lead;
   if(b.team==='monster'){
    if(bubbleN>=256)continue;
    const rad=b.rad??BUBBLE.radius,wob=1+.06*Math.sin(t*6+b.born*9+b.x*2.3);
    this.bubbles.setMatrixAt(bubbleN++,this.bulletMatrix.makeScale(rad*wob,rad*wob,rad*wob).setPosition(x,y,z));
    continue;
   }
   const o=this.bulletTrails.get(b.team);if(!o||o.n>=256)continue;
   const length=Math.min(b.w===1?2.6:1.65,b.speed*Math.max(.016,vis-b.born+ahead));
   const idx=o.n*2;o.a.setXYZ(idx,x,y,z);o.a.setXYZ(idx+1,x-q.x*length,y-q.y*length,z-q.z*length);
   o.heads.setMatrixAt(o.n++,this.bulletMatrix.makeScale(.078,.078,.078).setPosition(x,y,z));
  }
  for(const o of this.bulletTrails.values()){o.g.setDrawRange(0,o.n*2);o.heads.count=o.n;if(o.n){o.a.needsUpdate=true;o.heads.instanceMatrix.needsUpdate=true;}}
  this.bubbles.count=bubbleN;if(bubbleN)this.bubbles.instanceMatrix.needsUpdate=true;
  for(let i=this.pops.length-1;i>=0;i--){const p=this.pops[i];p.life-=dt;const u=1-Math.max(0,p.life)/p.total;if(p.life<=0){this.scene.remove(p.g);p.mat.dispose();this.pops.splice(i,1);continue;}
   p.mat.opacity=.92*(1-u*u*.95);const grow=1+u*.55;
   for(const q of p.parts){q.m.position.x+=q.vx*dt;q.m.position.y+=q.vy*dt;q.m.position.z+=q.vz*dt;q.vy-=dt*1.9;q.m.scale.setScalar(q.size*grow);}}
  for(let i=this.fx.length-1;i>=0;i--){const f=this.fx[i];f.life-=dt;if(f.life<=0){this.fx.splice(i,1);this.scene.remove(f.a);f.a.geometry.dispose();f.a.material.dispose();continue;}
   f.a.material.opacity=clamp(f.life/f.total,0,1);if(f.grow)f.a.scale.setScalar(f.grow(1-Math.max(0,f.life)/f.total));if(f.v){const arr=f.a.geometry.attributes.position;for(let k=0;k<arr.array.length;k++){arr.array[k]+=f.v[k]*dt;if(k%3===1)f.v[k]-=dt*9;}arr.needsUpdate=true;}}
  for(const c of this.casings){if(!c.on)continue;c.life-=dt;
   if(c.life<=0){c.on=false;c.m.visible=false;continue;}
   c.v.y-=9.4*dt;c.m.position.addScaledVector(c.v,dt);
   c.m.rotation.x+=c.spin.x*dt;c.m.rotation.y+=c.spin.y*dt;c.m.rotation.z+=c.spin.z*dt;
   const u=1-c.life/c.total;c.m.material.opacity=(c.baseOpacity??1)*(u<.42?1:clamp((1-u)/.58,0,1));c.m.scale.setScalar((c.scale??1)*(1-Math.max(0,u-.7)*.5));
  }
  this.drawArc(meta.arc??null,t,state?.paused?0:dt);
  this.draw.render(this.scene,this.camera);
 }
 drawArc(arc,t,dt){
  const g=this.arcGroup;if(!arc||!arc.points||arc.points.length<2){if(g.visible)g.visible=false;return;}
  g.visible=true;
  const col=arc.kind==='fire'?0xff7a35:arc.kind==='flash'?0xcfe9ff:0xffb066;
  this.arcDots.material.color.setHex(col);this.arcLineMat.color.setHex(col);
  const arr=this.arcLine.geometry.attributes.position.array,M=this.arcMatrix??(this.arcMatrix=new T.Matrix4());
  let idx=0,ln=0,dist=0,nextDot=2.0;
  for(let i=1;i<arc.points.length;i++){
   const p=arc.points[i],q=arc.points[i-1];dist+=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
   if(dist<1.5)continue;
   if(ln<256){arr[ln*3]=p.x;arr[ln*3+1]=p.y;arr[ln*3+2]=p.z;ln++;}
   if(dist>=nextDot&&idx<120){nextDot=dist+.72;const sc=(p.seg>0?.66:1)*Math.max(.022,.034-idx*.00022);M.makeScale(sc,sc,sc).setPosition(p.x,p.y,p.z);this.arcDots.setMatrixAt(idx++,M);}
  }
  this.arcLine.geometry.setDrawRange(0,ln);this.arcLine.geometry.attributes.position.needsUpdate=true;this.arcDots.count=idx;this.arcDots.instanceMatrix.needsUpdate=true;
  const gy=Number.isFinite(arc.groundY)&&arc.groundY>-4?arc.groundY:arc.explode.y,R=Math.max(.6,arc.radius||3);
  this.arcGround.position.set(arc.explode.x,gy+.05,arc.explode.z);
  this.arcDisc.scale.setScalar(R*.92);this.arcRing.scale.setScalar(R);
  const ringOp=Math.max(.16,Math.min(.32,3/(R+2)));this.arcRing.material.opacity=ringOp;this.arcDisc.material.opacity=.012*Math.min(1,6/(R+2));
  this.arcDisc.material.color.setHex(col);this.arcRing.material.color.setHex(col);this.arcPulse.material.color.setHex(col);
  for(let k=0;k<this.arcGrid.length;k++){const q=this.arcGrid[k];q.scale.setScalar(R*(k? .67:.34));q.material.color.setHex(col);q.material.opacity=.45*ringOp*(.7+(k?-.3:.3)*Math.sin(t*3));}
  const ph=(t*1.15)%1;this.arcPulse.scale.setScalar(R*(.22+.78*ph));this.arcPulse.material.opacity=.3*ringOp*(1-ph);
  const air=arc.explode.y-gy>.45;this.arcAir.visible=air;
  if(air){this.arcAir.position.set(arc.explode.x,arc.explode.y,arc.explode.z);this.arcAir.scale.setScalar(.55+.12*Math.sin(t*6));this.arcAir.material.color.setHex(col);this.arcAir.material.opacity=.55*ringOp;}
 }
 projectPoint(x,y,z){
  const cam=this.camera,v=new T.Vector3(x,y,z),f=new T.Vector3();cam.getWorldDirection(f);
  const front=(x-cam.position.x)*f.x+(y-cam.position.y)*f.y+(z-cam.position.z)*f.z;
  v.project(cam);
  return {x:(v.x*.5+.5)*innerWidth,y:(-v.y*.5+.5)*innerHeight,front:front>0};
 }
 // 只在 View 整体销毁 / 热重载时调用；setWorld 与 fx/pops/casings 释放循环不得触碰共享缓存。
 dispose(){disposeFrontierWeapons();disposeFrontierFx();}
}
function smooth(v,p,dt){if(!v.smoothed)v.smoothed=new T.Vector3(p.x,p.y,p.z);_p.set(p.x,p.y,p.z);if(v.smoothed.distanceToSquared(_p)>15)v.smoothed.copy(_p);else v.smoothed.lerp(_p,1-Math.exp(-dt*27));}
