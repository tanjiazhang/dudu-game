import * as T from 'three';
import {makeWorld,STANCES,aim,rayWorld,partActive,partPosition,clamp} from './world.mjs';
const soft=new T.Vector3(), _p=new T.Vector3(), _q=new T.Vector3(), _d=new T.Vector3();
const boxGeo=new T.BoxGeometry(1,1,1),ringGeo=new T.RingGeometry(.88,1,28),circleGeo=new T.CircleGeometry(1,28);
ringGeo.rotateX(-Math.PI/2);circleGeo.rotateX(-Math.PI/2);
const mat=(color,more={})=>new T.MeshStandardMaterial({color,roughness:.84,...more});
const neon=(c,int=.8)=>mat(c,{emissive:c,emissiveIntensity:int,roughness:.41});
function texture(base,kind){
 const cv=document.createElement('canvas');cv.width=cv.height=32;const ctx=cv.getContext('2d');const rgb=new T.Color(base).getHexString().match(/../g).map(x=>parseInt(x,16));
 let seed=base+31;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const px=(x,y,q)=>{ctx.fillStyle=`rgb(${rgb.map(c=>Math.round(clamp(c*q,0,255))).join(',')})`;ctx.fillRect(x,y,1,1);};
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  let v=.87+rnd()*.24;
  if(kind==='deck'||kind==='wall'||kind==='foundation'){const line=kind==='wall'?(y%16===0||(x+(y>=16?8:0))%16===0):x===0||y===0;if(line)v*=.57;else if(x%16===1||y%16===1)v*=1.13;}
  if(kind==='crate'){v*=y%8===0?.55:y%8===1?1.22:.91+rnd()*.17;if(x<2||x>29)v*=.75;if((x-y+32)%32<3)v*=.75;}
  if(kind==='sand'){if(y%8===0)v*=.50;else if((x+(y%16>=8?6:0))%16<2)v*=.75;}
  if(['steel','panel','cart','duct','pipe'].includes(kind)){if(x===0||y===0)v*=.55;else if(x===1||y===1)v*=1.2;if(y===4&&x%8===3)v*=.4;}
  if(['mark','belt'].includes(kind))v*=((x+y)%12<6?.52:1.23);
  if(kind==='water')v*=.78+(y%4===0?.32:0)+Math.sin(x*1.8+y)*.10;
  if(kind==='lava')v*=.77+Math.sin(x*.6+Math.cos(y*.7)*2)*.24;
  px(x,y,v);
 }
 const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestMipmapLinearFilter;tex.anisotropy=4;return tex;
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
const names=['charge','shield','web','summon','crane','eel','shock','fan','mines','push','hook','leap','flame','link','molten','clone','pierce','silence','flank','reflect','gravity','lock','twin','demolish','latch'];
function actor(e,stage){
 const group=new T.Group(),model=new T.Group();group.add(model);
 const ally=e.ally,crawl=e.kind==='crawler',boss=e.kind==='boss',elite=e.elite;
 const n=Math.max(0,names.indexOf(e.kind)),arm=mat(ally?0x43827f:crawl?0x536844:elite?schemes[stage]:0x677174),dark=mat(ally?0x233c46:elite?new T.Color(schemes[stage]).multiplyScalar(.26):0x32343f),core=neon(ally?0x8cfff3:crawl?0xbaf365:boss?0xff8563:elite?schemes[stage]:0xffbd72,elite?1.16:.9);
 const legs=[],arms=[],shape=elite?.05*(n%4):0;
 for(const a of [-1,1]){
  const leg=new T.Group();leg.position.set(a*.21,.61,0);model.add(leg);legs.push(leg);addBox(leg,0,-.23,0,.29,.49,.31,dark);addBox(leg,0,-.51,-.075,.32,.18,.44,ink);addBox(leg,0,-.12,-.145,.24,.18,.10,arm);
  const b=new T.Group();b.position.set(a*(.53+shape),1.19,0);model.add(b);arms.push(b);addBox(b,0,-.19,0,.25,.53,.29,dark);addBox(b,0,.07,0,.35+shape,.31,.39,arm);addBox(b,0,-.47,-.035,.22,.18,.25,ink);
  if(elite){addBox(b,a*.16,.14,.02,.11,.47,.31,metal);addBox(b,a*.19,.24,-.1,.12,.09,.12,core);}
 }
 addBox(model,0,.68,0,.58,.23,.36,ink);addBox(model,0,1.02,0,.68+shape,.60,.43,arm);addBox(model,0,1.02,-.23,.41,.38,.10,metal);addBox(model,0,1.11,-.292,.23,.14,.045,core);addBox(model,0,1.62,0,.49+shape,.45,.43,arm);addBox(model,0,1.56,-.235,.37,.19,.09,ink);
 addBox(model,-.10,1.58,-.292,.12,.08,.046,core);addBox(model,.1,1.58,-.292,.12,.08,.046,core);
 if(ally){addBox(model,0,1.75,0,.59,.13,.53,ink);addBox(model,0,1.01,.30,.61,.62,.25,ink);addBox(arms[1],0,-.37,-.28,.24,.23,.52,metal);}
 if(elite){for(const x of [-.24,.24]){const a=addBox(model,x,1.9,.03,.15,.26+shape,.14,metal);a.rotation.z=x>0?-.22:.22;}addBox(model,0,1.01,.27,.4,.48,.18,dark);addBox(model,0,1.13,.39,.26,.16,.07,core);}
 if(e.kind==='shield'||e.kind==='reflect'){const shield=addBox(model,-.52,1.12,-.37,.70,1.19,.15,metal);addBox(model,-.52,1.1,-.46,.60,.13,.041,core);shield.rotation.z=.12;}
 if(['web','mines','gravity','shock'].includes(e.kind)){for(const x of [-.38,.38])addBox(model,x,1.41,.25,.23,.54,.23,core);}
 if(['pierce','flame','hook','push','fan','grunt','lock'].includes(e.kind))addBox(arms[1],0,-.36,-.28,.23,.28,.77,elite?arm:metal);
 if(boss){for(const x of [-.69,.69]){addBox(model,x,1.36,.19,.37,.79,.62,metal);addBox(model,x,1.62,-.16,.33,.23,.17,core);}addBox(model,0,1.18,-.34,.42,.34,.08,core);model.scale.set(1.83,1.76,1.57);}
 else if(crawl){model.scale.set(.95,.47,1.14);model.rotation.x=.10;}
 else if(elite)model.scale.setScalar(1.07);
 else if(!ally)model.scale.y=.85;
 if(e.kind==='cloneDecoy'){for(const m of [arm,dark,core])Object.assign(m,{transparent:true,opacity:.31,depthWrite:false});}
 const indicator=new T.Mesh(ringGeo,new T.MeshBasicMaterial({color:elite?schemes[stage]:0xff825c,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));indicator.scale.setScalar(boss?1.5:.77);indicator.position.y=.035;group.add(indicator);
 group.traverse(a=>{if(a.isMesh&&a!==indicator){a.castShadow=true;a.receiveShadow=false;}});
 return {group,model,legs,arms,indicator,core,last:new T.Vector3(Infinity,0,0),gait:0,own:[arm,dark,core,indicator.material]};
}
const kinds={health:0x78f6a6,ammo:0xf9bc62,armor:0x71dfff};
function pickup(kind){const g=new T.Group(),m=neon(kinds[kind],.9);addBox(g,0,0,0,.42,.30,.32,ink);addBox(g,0,.14,0,.44,.10,.34,m);
 if(kind==='health'){addBox(g,0,0,-.18,.20,.064,.035,m);addBox(g,0,0,-.18,.064,.19,.035,m);}else for(let j=-1;j<=1;j++)addBox(g,j*.105,0,-.18,.055,.17,.045,m);
 const mesh=new T.Mesh(ringGeo,new T.MeshBasicMaterial({color:kinds[kind],transparent:true,opacity:.63,depthWrite:false,side:T.DoubleSide}));mesh.position.y=-.29;mesh.scale.setScalar(.46);g.add(mesh);return {g,m:[m,mesh.material]};}
const heat={web:0xc3aeff,silence:0xb3a1ff,gravity:0xb7a8ff,shock:0x6ee9ff,fan:0x7be3ef,push:0x8ecdea,latch:0xa5b7ff,link:0xf38df2};
function danger(h){const g=new T.Group(),col=heat[h.kind]??0xff703c;
 const fill=new T.MeshBasicMaterial({color:col,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4});const rim=fill.clone();rim.opacity=.82;
 if(h.long){addBox(g,0,-.009,0,h.rad*2,.015,h.long*2,fill);for(const s of [-1,1])addBox(g,s*h.rad,.006,0,.054,.035,h.long*2,rim);}
 else if(h.cone){const f=new T.CircleGeometry(h.rad,22,Math.PI*.5+h.angle-h.cone,2*h.cone);f.rotateX(-Math.PI/2);const a=new T.Mesh(f,fill);a.rotation.y=Math.PI;g.add(a);g.userData.geo=f;}
 else {const a=new T.Mesh(circleGeo,fill),b=new T.Mesh(ringGeo,rim);a.scale.setScalar(h.rad);b.scale.setScalar(h.rad);b.position.y=.012;g.add(a,b);}
 if(h.hp){const a=addBox(g,0,.32,0,.43,.57,.43,neon(col,.92));a.rotation.y=.75;g.userData.marker=a;}
 return {g,fill,rim};}
function clearScene(obj){const g=new Set(),m=new Set();obj.traverse(o=>{if(o.geometry&&o.geometry!==boxGeo&&o.geometry!==circleGeo&&o.geometry!==ringGeo)g.add(o.geometry);if(o.material&&o.userData.dispose)m.add(o.material);});for(const o of g)o.dispose();for(const o of m)o.dispose();}
function gunModel(i){const g=new T.Group(),emit=neon(i===2?0x93e5ef:0xfec978,.38);
 if(i===2){addBox(g,0,-.02,.06,.12,.17,.32,ink);addBox(g,0,.02,-.20,.20,.07,.06,metal);addBox(g,0,.025,-.43,.10,.071,.46,metal);addBox(g,-.044,.061,-.43,.038,.023,.45,emit);addBox(g,0,.029,-.67,.059,.062,.07,metal);}
 else{const isR=i===1,L=isR?.86:.41;addBox(g,0,0,-L*.28,.17,.19,L,metal);addBox(g,0,.095,-L*.30,.174,.104,L*.91,ink);addBox(g,0,-.14,.05,.15,.27,.21,ink);addBox(g,0,.03,-L*.85,.083,.085,isR?.41:.14,metal);addBox(g,0,.158,-L*.68,.045,.045,.07,emit);if(isR){addBox(g,0,.19,-.21,.09,.13,.15,metal);addBox(g,0,.255,-.23,.15,.147,.40,ink);addBox(g,0,.255,-.442,.108,.103,.027,blue);addBox(g,0,.04,.34,.19,.22,.34,ink);}else addBox(g,0,.14,.033,.116,.04,.081,metal);}
 addBox(g,.105,-.23,.16,.19,.18,.28,ink);addBox(g,-.106,-.24,-.26,.20,.17,.29,ink);return g;}
export class View{
 constructor(canvas){
  this.canvas=canvas;this.draw=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});this.draw.setClearColor(0x26323e);this.draw.outputColorSpace=T.SRGBColorSpace;this.draw.toneMapping=T.ACESFilmicToneMapping;this.draw.toneMappingExposure=1.13;
  this.draw.shadowMap.enabled=true;this.draw.shadowMap.type=T.PCFShadowMap;
  this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(74,1,.055,155);this.scene.add(this.camera);
  this.hemi=new T.HemisphereLight(0xc6e2ff,0x776151,2.04);this.scene.add(this.hemi);
  this.sun=new T.DirectionalLight(0xffdfc1,2.55);this.sun.position.set(-19,31,15);this.sun.target.position.set(0,3,0);this.sun.castShadow=true;this.sun.shadow.mapSize.set(1536,1536);Object.assign(this.sun.shadow.camera,{left:-31,right:31,top:31,bottom:-31,near:1,far:100});this.sun.shadow.normalBias=.073;this.sun.shadow.bias=-.00022;this.sun.shadow.radius=2;this.scene.add(this.sun,this.sun.target);
  this.lamps=[];for(let i=0;i<6;i++){const l=new T.PointLight(0xffaa70,46,12,1.34);this.lamps.push(l);this.scene.add(l);}
  this.spot=new T.SpotLight(0xffd09a,62,20,Math.PI*.36,.76,1.28);this.spot.castShadow=true;this.spot.shadow.mapSize.set(768,768);this.spot.shadow.normalBias=.035;this.spot.shadow.bias=-.00026;this.scene.add(this.spot,this.spot.target);
  this.fp=new T.Group();this.camera.add(this.fp);this.guns=[0,1,2].map(i=>gunModel(i));this.fp.add(...this.guns);this.entities=new Map();this.pickups=new Map();this.haz=new Map();this.fx=[];this.dynamic=new Map();this.recoil=0;this.lastTime=0;this.size=[0,0];this.setWorld(0);
  this.draw.compile(this.scene,this.camera);
 }
 quality(k){this.draw.shadowMap.enabled=k!=='low';this.dpr=k==='high'?1.65:k==='low'?.86:1.25;this.size=[0,0];}
 setWorld(i){
  this.i=i;if(this.map){this.scene.remove(this.map);clearScene(this.map);for(const m of Object.values(this.mats)){m.map?.dispose();m.dispose();}for(const o of this.map.userData.disposable??[])o.dispose();}
  for(const key of ['entities','pickups','haz'])for(const id of this[key].keys())this.remove(key,id);
  for(const e of this.fx){this.scene.remove(e.a);e.a.geometry?.dispose();e.a.material?.dispose();}this.fx=[];
  this.map=new T.Group();this.map.userData.disposable=[];this.scene.add(this.map);this.world=makeWorld(i);const cfg=this.world.cfg;this.mats=materials(cfg);this.dynamic.clear();
  this.scene.background=new T.Color(cfg.colors[4]).multiplyScalar(.68);this.scene.fog=new T.FogExp2(cfg.colors[4],.017);this.sun.color.setHex(cfg.colors[3]);this.hemi.color.setHex(i===0?0xc5d7ec:0xc7e3ff);
  const batches=new Map();
  for(const b of this.world.parts){if(b.move||b.active||b.hp||b.kind==='beam'){
   const ms=new T.Mesh(geometry([{...b,x:0,y:0,z:0}]),this.mats[b.kind]);ms.position.set(b.x,b.y,b.z);ms.castShadow=!['water','lava','beam'].includes(b.kind);ms.receiveShadow=true;this.map.add(ms);this.dynamic.set(b.id,{b,ms});
  }else{const key=`${b.kind}:${Math.round(b.y/4)}`;if(!batches.has(key))batches.set(key,[]);batches.get(key).push(b);}}
  const decor=(kind,x,y,z,w,h,d)=>{const key=`${kind}:decor`;if(!batches.has(key))batches.set(key,[]);batches.get(key).push({kind,x,y,z,w,h,d});};
  for(let j=0;j<16;j++){
   const x=-46+j*6.1,hh=4+((j*29+i*11)%12);decor(i===0?'crate':'wall',x,4+hh/2,-34-(j%3)*3.4,3+j%4,hh,5+j%3);
   decor('trim',x,4+hh,-34-(j%3)*3.4,4+j%4,.23,5+j%3);if(j%3===1)decor('light',x,4+hh+.15,-34-(j%3)*3.4,.36,.36,.36);
   if(j<8)for(const s of [-1,1])decor('pillar',s*(32+j%2*4),4+(j*3%11)/2,-25+j*7,3+j%2,4+j*3%11,3.1);
  }
  for(const b of batches.values()){const name=b[0].kind,a=new T.Mesh(geometry(b),this.mats[name]);a.castShadow=!['trim','light','mark','belt','step'].includes(name);a.receiveShadow=true;this.map.add(a);}
  for(let f=0;f<3;f++)for(let side=0;side<2;side++){
   const idx=f*2+side,l=this.lamps[idx];l.color.setHex(side?cfg.colors[3]:i===0?0x74b7db:0x76afff);l.position.set(side?11:-11,f*4+2.76,side?-12:7);}
  for(const pad of this.world.pads){const g=new T.Group();g.position.set(pad.x,pad.y+.026,pad.z);const nm=pad.type==='exit'?blue:pad.type==='supply'?green:signal;const ring=new T.Mesh(ringGeo,nm);ring.scale.setScalar(.84);g.add(ring);addBox(g,0,1.23,0,.13,.25,.13,nm);this.map.add(g);}
  this.visualY=null;this.smoothed=null;this.recoil=0;
 }
 remove(key,id){const table=this[key],o=table.get(id);const g=o.group??o.g;this.scene.remove(g);for(const m of o.own??o.m??[]){m.dispose();}if(key==='haz'){o.fill.dispose();o.rim.dispose();g.userData.geo?.dispose();g.userData.marker?.material.dispose();}table.delete(id);}
 event(e,me){
  if(e.type==='shot'&&e.from===me)this.recoil=e.w===1?.44:e.w===2?.36:.21;
  if(['shot','beam','enemyShot'].includes(e.type)&&e.w!==2){const a=new T.Vector3(e.x,e.y,e.z),b=new T.Vector3(e.ex,e.ey,e.ez);if(a.distanceTo(b)>17)a.lerp(b,.24);
   const g=new T.BufferGeometry().setFromPoints([a,b]);const line=new T.Line(g,new T.LineBasicMaterial({color:e.type==='enemyShot'?0xff695e:e.type==='beam'?0xf4a4ff:0xffd395,transparent:true,opacity:.9,depthWrite:false}));line.frustumCulled=false;this.scene.add(line);this.fx.push({a:line,life:e.type==='beam'?.34:.105,total:e.type==='beam'?.34:.105});}
  if(['death','break','hit'].includes(e.type)&&Number.isFinite(e.x)){
   const n=e.type==='hit'?5:13;const g=new T.BufferGeometry();const p=[],v=[];for(let i=0;i<n;i++){p.push(e.x,e.y,e.z);v.push((Math.random()-.5)*6,Math.random()*5+.5,(Math.random()-.5)*6);}g.setAttribute('position',new T.Float32BufferAttribute(p,3));const m=new T.PointsMaterial({color:e.weak?0xffe0a0:e.type==='death'?0xff8b55:0xa8e3ef,size:.11,transparent:true,opacity:1,depthWrite:false});const a=new T.Points(g,m);a.frustumCulled=false;this.scene.add(a);this.fx.push({a,life:.51,total:.51,v});}
 }
 render(state,me,look,meta,dt,now){
  const w=this.canvas.clientWidth,h=this.canvas.clientHeight;if(w<10||h<10)return;
  if(this.size[0]!==w||this.size[1]!==h){this.size=[w,h];this.draw.setPixelRatio(Math.min(window.devicePixelRatio||1,this.dpr??1.25));this.draw.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
  const t=now*.001,vis=state?.time??t;
  if(state&&state.stage!==this.i)this.setWorld(state.stage);
  const m=state?.m??{on:false,railX:Math.sin(t*.6)*10,carts:{}},dead=state?.destroyed??{};
  for(const {b,ms} of this.dynamic.values()){ms.visible=partActive(b,m,dead);const p=partPosition(b,m);ms.position.x=p.x;ms.position.z=p.z;if(b.kind==='beam'){const active=b.x===(m.on?9:-9);ms.visible=active;ms.material.opacity=.22+.26*Math.max(0,Math.sin(vis*2.1));}}
  const floor=me?clamp(Math.floor((me.y+.75)/4),0,2):2;this.spot.position.set(-5.7,3.72+4*floor,16);this.spot.target.position.set(1,4*floor,5);this.spot.color.setHex(this.world.cfg.colors[3]);
  if(!me){this.fp.visible=false;this.camera.fov=49;this.camera.updateProjectionMatrix();this.camera.position.set(29+Math.sin(t*.18)*7,17+Math.sin(t*.31)*2,31+Math.cos(t*.18)*6);this.camera.lookAt(-5,3,-6);}
  else{
   const p=meta.pred??me,dead=me.down||me.dead;smooth(this,p,dt);const dir=aim(look.yaw,look.pitch);
   const bob=(!dead&&meta.moving)?Math.sin(t*(p.stance==='stand'?12:9))*.037:0;
   const height=dead?.47:STANCES[p.stance]-.12, targetY=this.smoothed.y+height+bob;
   this.visualY??=targetY;this.visualY=T.MathUtils.lerp(this.visualY,targetY,1-Math.exp(-dt*15));
   _p.set(this.smoothed.x,this.visualY,this.smoothed.z);const first=!meta.third||(meta.ads&&me.weapon===1)||!!dead;
   const fov=meta.ads&&me.weapon===1?26:meta.ads?61:meta.sprint?77:72;if(Math.abs(this.camera.fov-fov)>.03){this.camera.fov=T.MathUtils.lerp(this.camera.fov,fov,1-Math.exp(-dt*13));this.camera.updateProjectionMatrix();}
   _q.copy(_p).addScaledVector(_d.set(dir.x,dir.y,dir.z),25);
   if(first)this.camera.position.copy(_p);
   else{const s=meta.shoulder??1,a=Math.cos(look.yaw)*.65*s,b=-Math.sin(look.yaw)*.65*s;
    soft.set(-dir.x*3.5+a,-dir.y*3.5+.30,-dir.z*3.5+b);const len=soft.length();soft.normalize();const hit=rayWorld(this.world,m,state.destroyed,_p,soft,len);
    this.camera.position.copy(_p).addScaledVector(soft,Math.max(.05,hit.t-.25));}
   this.camera.lookAt(_q);this.fp.visible=first&&!dead&&!(meta.ads&&me.weapon===1);this.recoil=T.MathUtils.lerp(this.recoil,0,1-Math.exp(-dt*13));
   this.fp.position.set(meta.ads?.04:.32+Math.sin(t*4)*.008,-.28+Math.abs(bob)*.45,-.56+this.recoil*.18);this.fp.rotation.set(this.recoil*.25,me.weapon===2?-.14-this.recoil*1.42:0,me.weapon===2?-.36-this.recoil:.02);
   for(let j=0;j<this.guns.length;j++)this.guns[j].visible=j===me.weapon;
  }
  const all=[...(state?.mob??[]),...(state?.players??[]).map(p=>({...p,ally:true,kind:'ally',face:p.yaw}))];
  const live=new Set();for(const e of all){live.add(e.id);let a=this.entities.get(e.id);if(!a){a=actor(e,this.i);this.entities.set(e.id,a);this.scene.add(a.group);}
   a.group.visible=!(e.id===me?.id&&(!meta.third||(meta.ads&&me.weapon===1)||me.down||me.dead))&&!e.dead;
   const x=e.id===me?.id?(meta.pred?.x??e.x):e.x,y=e.id===me?.id?(meta.pred?.y??e.y):e.y,z=e.id===me?.id?(meta.pred?.z??e.z):e.z;
   if(a.last.x===Infinity||a.last.distanceToSquared(_p.set(x,y,z))>24)a.last.set(x,y,z);const diff=a.last.distanceTo(_p.set(x,y,z));a.last.lerp(_p,1-Math.exp(-dt*22));a.group.position.copy(a.last);a.group.rotation.y=e.ally?e.face:Math.PI+e.face;
   const stance=e.id===me?.id?(meta.pred?.stance??e.stance):e.stance,low=e.down||stance==='prone',crouch=stance==='crouch'||stance==='slide';if(e.ally){a.model.rotation.x=low?1.39:crouch?.22:0;a.model.position.y=low?.19:0;a.model.scale.y=crouch?.67:1;}
   a.gait+=dt*(diff>.055?12:2);const strength=diff>.055?.69:.03;for(let k=0;k<2;k++){a.legs[k].rotation.x=Math.sin(a.gait)*(k===0?1:-1)*strength;a.arms[k].rotation.x=-a.legs[k].rotation.x*.62-(e.ally?.31:0);}
   a.indicator.material.opacity=e.cast>vis?.82:e.ward>vis?.55:e.elite?.24:0;a.core.emissiveIntensity=e.hit>vis?2.5:e.ward>vis?1.65:.87;
  }for(const id of this.entities.keys())if(!live.has(id))this.remove('entities',id);
  const active=new Set();for(const u of state?.drops??[]){if(u.owner&&u.owner!==me?.id)continue;active.add(u.id);let o=this.pickups.get(u.id);if(!o){o=pickup(u.kind);this.pickups.set(u.id,o);this.scene.add(o.g);}o.g.position.set(u.x,u.y+.30+Math.sin(t*3+u.x)*.08,u.z);o.g.rotation.y=t*1.11;}
  for(const id of this.pickups.keys())if(!active.has(id))this.remove('pickups',id);
  active.clear();for(const u of state?.haz??[]){active.add(u.id);let o=this.haz.get(u.id);if(!o){o=danger(u);this.haz.set(u.id,o);this.scene.add(o.g);}o.g.position.set(u.x,u.y+.055,u.z);o.fill.opacity=vis<u.start?.10+Math.sin(t*15)*.04:.34;o.rim.opacity=vis<u.start?.48:.92;if(o.g.userData.marker)o.g.userData.marker.rotation.y=t*1.6;}
  for(const id of this.haz.keys())if(!active.has(id))this.remove('haz',id);
  for(let i=this.fx.length-1;i>=0;i--){const f=this.fx[i];f.life-=dt;if(f.life<=0){this.fx.splice(i,1);this.scene.remove(f.a);f.a.geometry.dispose();f.a.material.dispose();continue;}
   f.a.material.opacity=clamp(f.life/f.total,0,1);if(f.v){const arr=f.a.geometry.attributes.position;for(let k=0;k<arr.array.length;k++){arr.array[k]+=f.v[k]*dt;if(k%3===1)f.v[k]-=dt*9;}arr.needsUpdate=true;}}
  this.draw.render(this.scene,this.camera);
 }
}
function smooth(v,p,dt){if(!v.smoothed)v.smoothed=new T.Vector3(p.x,p.y,p.z);_p.set(p.x,p.y,p.z);if(v.smoothed.distanceToSquared(_p)>15)v.smoothed.copy(_p);else v.smoothed.lerp(_p,1-Math.exp(-dt*27));}
