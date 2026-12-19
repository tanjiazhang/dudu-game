import * as T from 'three';
import {makeWorld,STANCES,TEAMS,aim,rayWorld,partActive,partPosition,clamp} from './world.mjs';
const soft=new T.Vector3(), _p=new T.Vector3(), _q=new T.Vector3(), _d=new T.Vector3();
const boxGeo=new T.BoxGeometry(1,1,1),ringGeo=new T.RingGeometry(.88,1,28),circleGeo=new T.CircleGeometry(1,28);
ringGeo.rotateX(-Math.PI/2);circleGeo.rotateX(-Math.PI/2);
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
const names=['charge','shield','web','summon','crane','eel','shock','fan','mines','push','hook','leap','flame','link','molten','clone','pierce','silence','flank','reflect','gravity','lock','twin','demolish','latch'];
const actorMaps=new Map();
function actorMap(key){if(!actorMaps.has(key))actorMaps.set(key,texture(key==='armor'?0xb7bfc4:0x778592,key));return actorMaps.get(key);}
let rigSurface=null;
function batchRig(root,own,core,decoy){rigSurface??=mat(0xffffff,{map:actorMap('armor'),vertexColors:true,roughness:.65,metalness:.16});const all=root.children.filter(o=>o.isMesh);
 const jobs=decoy?[...new Set(all.map(o=>o.material))].map(m=>[all.filter(o=>o.material===m),m]):[[all.filter(o=>o.material!==core),rigSurface],[all.filter(o=>o.material===core),core]];
 for(const [a,material] of jobs){if(a.length<2&&material!==rigSurface||!a.length)continue;
  const geo=geometry(a.map(()=>({x:0,y:0,z:0,w:1,h:1,d:1}))),pos=geo.getAttribute('position'),norm=geo.getAttribute('normal'),color=geo.getAttribute('color');
  const v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();let at=0;for(const m of a){m.updateMatrix();nm.getNormalMatrix(m.matrix);const c=m.material.color;for(let i=0;i<24;i++,at++){v.fromBufferAttribute(pos,at).applyMatrix4(m.matrix);n.fromBufferAttribute(norm,at).applyMatrix3(nm).normalize();pos.setXYZ(at,v.x,v.y,v.z);norm.setXYZ(at,n.x,n.y,n.z);const shade=color.getX(at);color.setXYZ(at,shade*c.r,shade*c.g,shade*c.b);}}
  geo.computeBoundingBox();geo.computeBoundingSphere();own.push(geo);root.remove(...a);root.add(new T.Mesh(geo,material));}}
function actor(e,stage){
 const group=new T.Group(),model=new T.Group(),head=new T.Group(),own=[];group.add(model);model.add(head);head.position.y=1.36;
 const ally=e.ally,crawl=e.kind==='crawler',boss=e.kind==='boss',elite=e.elite;
 const n=Math.max(0,names.indexOf(e.kind)),team=TEAMS[e.team??'monster'],role=ally?team.color:crawl?0x99c75f:elite?schemes[stage]:0xb38c71;
 const arm=mat(role,{map:actorMap('armor'),metalness:.20,roughness:.57}),dark=mat(ally?0x506780:elite?new T.Color(schemes[stage]).multiplyScalar(.43):0x5b575d,{map:actorMap('fiber')}),core=neon(ally?team.color:crawl?0xbaf365:boss?0xff8563:elite?schemes[stage]:0xffbd72,elite?1.16:.71);
 const patch=mat(ally?0xe8edf2:0xa4938c,{map:actorMap('armor'),roughness:.56}), plates=ally?metal:ink;own.push(arm,dark,core,patch);
 const legs=[],arms=[],shape=elite?.05*(n%4):0;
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
 if(ally){addBox(head,0,.413,0,.41,.068,.38,plates);addBox(head,.26,.434,.105,.04,.19,.04,patch);addBox(head,.26,.528,.105,.054,.062,.054,core);addBox(model,0,1.01,.30,.56,.56,.25,ink);for(const x of [-.17,.17]){addBox(model,x,1.00,.449,.15,.39,.07,arm);addBox(model,x,1.09,.491,.095,.14,.03,core);}addBox(arms[1],0,-.37,-.28,.24,.23,.52,metal);}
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
 const indicator=new T.Mesh(ringGeo,new T.MeshBasicMaterial({color:ally?team.color:elite?schemes[stage]:0xff825c,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));indicator.scale.setScalar(boss?1.5:.77);indicator.position.y=.035;group.add(indicator);own.push(indicator.material);
 let marker=null;if(ally){const geo=new T.BufferGeometry().setFromPoints((e.team==='red'?[[0,.22,0],[-.17,-.11,0],[.17,-.11,0]]:[[0,.20,0],[-.15,0,0],[0,-.20,0],[.15,0,0]]).map(v=>new T.Vector3(...v)));geo.setIndex(e.team==='red'?[0,1,2]:[0,1,2,0,2,3]);const m=new T.MeshBasicMaterial({color:team.color,side:T.DoubleSide});marker=new T.Mesh(geo,m);marker.position.y=2.12;group.add(marker);own.push(geo,m);}
 for(const rig of [model,head,...legs,...arms])batchRig(rig,own,core,e.kind==='cloneDecoy');
 const lod=new T.Group();group.add(lod);lod.visible=false;addBox(lod,0,1.10,0,.76,.75,.46,arm);addBox(lod,0,1.63,0,.51,.42,.43,arm);for(const s of [-1,1]){addBox(lod,s*.23,.37,0,.33,.75,.35,dark);addBox(lod,s*.52,1.03,0,.22,.52,.32,dark);}batchRig(lod,own,core,false);if(crawl)lod.scale.y=.45;else if(!elite&&!ally)lod.scale.y=.85;
 group.traverse(a=>{if(a.isMesh&&a!==indicator&&a!==marker){a.castShadow=true;a.receiveShadow=false;}});
 return {group,model,lod,head,legs,arms,indicator,marker,core,last:new T.Vector3(Infinity,0,0),gait:0,speed:0,phase:n*.37,own};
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
  this.canvas=canvas;this.draw=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});this.draw.setClearColor(0x26323e);this.draw.outputColorSpace=T.SRGBColorSpace;this.draw.toneMapping=T.ACESFilmicToneMapping;this.draw.toneMappingExposure=1.13;
  this.draw.shadowMap.enabled=false;this.draw.shadowMap.type=T.PCFShadowMap;
  this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(74,1,.055,155);this.scene.add(this.camera);
  this.hemi=new T.HemisphereLight(0xc6e2ff,0x776151,2.04);this.scene.add(this.hemi);
  this.sun=new T.DirectionalLight(0xffdfc1,2.55);this.sun.position.set(-19,31,15);this.sun.target.position.set(0,3,0);this.sun.castShadow=true;this.sun.shadow.mapSize.set(1536,1536);Object.assign(this.sun.shadow.camera,{left:-31,right:31,top:31,bottom:-31,near:1,far:100});this.sun.shadow.normalBias=.073;this.sun.shadow.bias=-.00022;this.sun.shadow.radius=2;this.scene.add(this.sun,this.sun.target);
  this.lamps=[];for(let i=0;i<6;i++){const l=new T.PointLight(0xffaa70,46,12,1.34);this.lamps.push(l);this.scene.add(l);}
  this.spot=new T.SpotLight(0xffd09a,62,20,Math.PI*.36,.76,1.28);this.spot.castShadow=true;this.spot.shadow.mapSize.set(768,768);this.spot.shadow.normalBias=.035;this.spot.shadow.bias=-.00026;this.scene.add(this.spot,this.spot.target);
  this.fp=new T.Group();this.camera.add(this.fp);this.guns=[0,1,2].map(i=>gunModel(i));this.fp.add(...this.guns);this.entities=new Map();this.pickups=new Map();this.haz=new Map();this.fx=[];this.dynamic=new Map();this.recoil=0;this.lastTime=0;this.size=[0,0];this.setWorld(0);
  this.bulletTrails=new Map();for(const team of Object.keys(TEAMS)){const g=new T.BufferGeometry(),a=new T.BufferAttribute(new Float32Array(256*6),3).setUsage(T.DynamicDrawUsage);g.setAttribute('position',a);g.setDrawRange(0,0);const line=new T.LineSegments(g,new T.LineBasicMaterial({color:TEAMS[team].color,transparent:true,opacity:.98}));line.frustumCulled=false;this.scene.add(line);const heads=new T.InstancedMesh(boxGeo,new T.MeshBasicMaterial({color:team==='monster'?0xffddb2:team==='blue'?0xcaf3ff:0xffbcb2}),256);heads.count=0;heads.frustumCulled=false;heads.instanceMatrix.setUsage(T.DynamicDrawUsage);this.scene.add(heads);this.bulletTrails.set(team,{g,a,heads,n:0});}
  this.bulletMatrix=new T.Matrix4();this.quality('low');
 }
 quality(k){this.low=k==='low';this.draw.shadowMap.enabled=!this.low;this.dpr=k==='high'?1.65:this.low?.78:1.15;this.size=[0,0];this.lightFloor=-1;}
 updateLights(floor){if(floor===this.lightFloor)return;this.lightFloor=floor;for(let i=0;i<this.lamps.length;i++)this.lamps[i].visible=!this.low||Math.floor(i/2)===floor;this.spot.visible=!this.low;this.hemi.intensity=this.low?2.55:2.04;this.spot.position.set(-5.7,3.72+4*floor,16);this.spot.target.position.set(1,4*floor,5);this.spot.color.setHex(this.world.cfg.colors[3]);}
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
  this.visualY=null;this.smoothed=null;this.recoil=0;this.lightFloor=-1;
 }
 remove(key,id){const table=this[key],o=table.get(id);const g=o.group??o.g;this.scene.remove(g);for(const m of o.own??o.m??[]){m.dispose();}if(key==='haz'){o.fill.dispose();o.rim.dispose();g.userData.geo?.dispose();g.userData.marker?.material.dispose();}table.delete(id);}
 event(e,me){
  if(e.type==='shot'&&e.from===me)this.recoil=e.w===1?.44:e.w===2?.36:.21;
  if(e.type==='beam'||e.type==='impact'&&e.short){const beam=e.type==='beam',a=new T.Vector3(e.x,e.y,e.z),b=beam?new T.Vector3(e.ex,e.ey,e.ez):new T.Vector3(e.x-e.dx*.55,e.y-e.dy*.55,e.z-e.dz*.55);
   const g=new T.BufferGeometry().setFromPoints([a,b]),line=new T.Line(g,new T.LineBasicMaterial({color:beam?0xf4a4ff:TEAMS[e.team].color,transparent:true,opacity:.9,depthWrite:false})),life=beam?.34:.105;line.frustumCulled=false;this.scene.add(line);this.fx.push({a:line,life,total:life});}
  if((!this.low||this.fx.length<8)&&['death','break','hit','impact'].includes(e.type)&&Number.isFinite(e.x)){
   const n=this.low?3:e.type==='hit'||e.type==='impact'?5:13;const g=new T.BufferGeometry();const p=[],v=[];for(let i=0;i<n;i++){p.push(e.x,e.y,e.z);v.push((Math.random()-.5)*6,Math.random()*5+.5,(Math.random()-.5)*6);}g.setAttribute('position',new T.Float32BufferAttribute(p,3));const m=new T.PointsMaterial({color:e.weak?0xffe0a0:e.type==='death'?0xff8b55:0xa8e3ef,size:.11,transparent:true,opacity:1,depthWrite:false});const a=new T.Points(g,m);a.frustumCulled=false;this.scene.add(a);this.fx.push({a,life:.51,total:.51,v});}
 }
 render(state,me,look,meta,dt,now){
  const w=this.canvas.clientWidth,h=this.canvas.clientHeight;if(w<10||h<10)return;
  if(this.size[0]!==w||this.size[1]!==h){this.size=[w,h];this.draw.setPixelRatio(Math.min(window.devicePixelRatio||1,this.dpr??1.25));this.draw.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
  const t=now*.001,vis=state?.time??t;
  if(state!==this.netState){this.netState=state;this.netAt=t;}
  if(state&&state.stage!==this.i)this.setWorld(state.stage);
  const m=state?.m??{on:false,railX:Math.sin(t*.6)*10,carts:{}},dead=state?.destroyed??{};
  for(const {b,ms} of this.dynamic.values()){ms.visible=partActive(b,m,dead);const p=partPosition(b,m);ms.position.x=p.x;ms.position.z=p.z;if(b.kind==='beam'){const active=b.x===(m.on?9:-9);ms.visible=active;ms.material.opacity=.22+.26*Math.max(0,Math.sin(vis*2.1));}}
  const floor=me?clamp(Math.floor((me.y+.75)/4),0,2):2;this.updateLights(floor);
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
   else{const s=meta.shoulder??1,a=Math.cos(look.yaw)*1.15*s,b=-Math.sin(look.yaw)*1.15*s;
    soft.set(-dir.x*5.2+a,-dir.y*5.2+.40,-dir.z*5.2+b);const len=soft.length();soft.normalize();const hit=rayWorld(this.world,m,state.destroyed,_p,soft,len);
    this.camera.position.copy(_p).addScaledVector(soft,Math.max(.05,hit.t-.25));}
   this.camera.lookAt(_q);this.fp.visible=first&&!dead&&!(meta.ads&&me.weapon===1);this.recoil=T.MathUtils.lerp(this.recoil,0,1-Math.exp(-dt*13));
   this.fp.position.set(meta.ads?.04:.32+Math.sin(t*4)*.008,-.28+Math.abs(bob)*.45,-.56+this.recoil*.18);this.fp.rotation.set(this.recoil*.25,me.weapon===2?-.14-this.recoil*1.42:0,me.weapon===2?-.36-this.recoil:.02);
   for(let j=0;j<this.guns.length;j++)this.guns[j].visible=j===me.weapon;
  }
  const all=[...(state?.mob??[]),...(state?.players??[]).map(p=>({...p,ally:true,kind:'ally',face:p.yaw}))];
  const live=new Set();for(const e of all){live.add(e.id);let a=this.entities.get(e.id);if(!a){a=actor(e,this.i);this.entities.set(e.id,a);this.scene.add(a.group);}
   const self=e.id===me?.id,x=self?(meta.pred?.x??e.x):e.x,y=self?(meta.pred?.y??e.y):e.y,z=self?(meta.pred?.z??e.z):e.z;
   const distance=me?Math.hypot(x-me.x,z-me.z):0;
   a.group.visible=!(self&&(!meta.third||(meta.ads&&me.weapon===1)||me.down||me.dead))&&!e.dead&&(!this.low||!me||distance<76&&Math.abs(y-me.y)<9);
   const far=this.low&&distance>23&&!e.ally&&e.kind!=='boss'&&e.kind!=='cloneDecoy';a.model.visible=!far;a.lod.visible=far;
   if(!a.group.visible){a.last.set(x,y,z);continue;}
   if(a.last.x===Infinity||a.last.distanceToSquared(_p.set(x,y,z))>24)a.last.set(x,y,z);
   const ox=a.last.x,oz=a.last.z;a.last.lerp(_p.set(x,y,z),1-Math.exp(-dt*23));a.speed=T.MathUtils.lerp(a.speed,Math.hypot(a.last.x-ox,a.last.z-oz)/dt,1-Math.exp(-dt*9));a.group.position.copy(a.last);
   const heading=e.ally?e.face:Math.PI+e.face,turn=Math.atan2(Math.sin(heading-a.group.rotation.y),Math.cos(heading-a.group.rotation.y));a.group.rotation.y+=turn*Math.min(1,dt*15);
   const stance=self?(meta.pred?.stance??e.stance):e.stance,low=e.down||stance==='prone',slide=stance==='slide',crouch=stance==='crouch',crawl=e.kind==='crawler',boss=e.kind==='boss';
   const strength=clamp(a.speed/3,0,1),wind=e.cast>vis?.7+.30*Math.sin(t*24):0,shoot=e.fireAt>vis?clamp((e.fireAt-vis)*3.8,0,1):0,stagger=e.hit>vis?clamp((e.hit-vis)*3.7,0,1):0;
   a.gait+=dt*(3+strength*(crawl?18:e.dash?22:11));const w=Math.sin(a.gait),breath=Math.sin(t*4+a.phase)*.035;
   const lean=low?1.44:slide?.76:crouch?.28:crawl?.26+strength*.18:e.dash?.62:-wind*.22+strength*.22-stagger*.32;
   const hop=e.leapAt>vis?Math.sin(clamp(1-(e.leapAt-vis)/.72,0,1)*Math.PI)*1.15:0;
   if(far){a.lod.rotation.x=lean;a.lod.position.y=breath+Math.abs(w)*strength*.08+hop;a.indicator.material.opacity=e.cast>vis?.72:0;continue;}
   a.model.rotation.x=T.MathUtils.lerp(a.model.rotation.x,lean,Math.min(1,dt*11));a.model.rotation.z=(crawl?.18:.11)*w*strength+stagger*.14;
   a.model.position.y=(low?.20:slide?.08:0)+breath+Math.abs(w)*strength*(crawl?.04:boss?.06:.10)+hop;
   if(e.ally)a.model.scale.y=slide?.57:crouch?.70:1;
   a.head.rotation.y=Math.sin(t*2+a.phase)*(.10+strength*.08);a.head.rotation.x=-lean*.48+stagger*.19;
   for(let k=0;k<2;k++){const s=k===0?1:-1;a.legs[k].rotation.x=slide?-.62+(.45*k):s*w*(crawl?.85:.7)*strength+(low?.19*s:0);a.arms[k].rotation.x=slide?-.82:-a.legs[k].rotation.x*.79-(e.ally?.42:crawl?.49:0)-wind*(.93+k*.38)+shoot*.56;a.arms[k].rotation.z=s*(crawl?.55:wind*.55+strength*.13);}
   if(a.marker){a.marker.position.y=low?.82:slide?1.18:crouch?1.53:2.12;a.marker.rotation.set(0,Math.atan2(this.camera.position.x-x,this.camera.position.z-z)-a.group.rotation.y,0);}
   a.indicator.material.opacity=e.cast>vis?.82:e.ward>vis?.55:e.ally?.49:e.elite?.24:0;a.core.emissiveIntensity=e.hit>vis?2.5:e.ward>vis?1.65:.87;
  }for(const id of this.entities.keys())if(!live.has(id))this.remove('entities',id);
  const active=new Set();for(const u of state?.drops??[]){if(u.owner&&u.owner!==me?.id)continue;active.add(u.id);let o=this.pickups.get(u.id);if(!o){o=pickup(u.kind);this.pickups.set(u.id,o);this.scene.add(o.g);}o.g.position.set(u.x,u.y+.30+Math.sin(t*3+u.x)*.08,u.z);o.g.rotation.y=t*1.11;}
  for(const id of this.pickups.keys())if(!active.has(id))this.remove('pickups',id);
  active.clear();for(const u of state?.haz??[]){active.add(u.id);let o=this.haz.get(u.id);if(!o){o=danger(u);this.haz.set(u.id,o);this.scene.add(o.g);}o.g.position.set(u.x,u.y+.055,u.z);o.fill.opacity=vis<u.start?.10+Math.sin(t*15)*.04:.34;o.rim.opacity=vis<u.start?.48:.92;if(o.g.userData.marker)o.g.userData.marker.rotation.y=t*1.6;}
  for(const id of this.haz.keys())if(!active.has(id))this.remove('haz',id);
  for(const o of this.bulletTrails.values())o.n=0;
  const ahead=state?.paused?0:clamp(t-(this.netAt??t),0,.068);
  for(const b of state?.bullets??[]){const o=this.bulletTrails.get(b.team);if(!o||o.n>=256)continue;const q=b.d,lead=b.speed*ahead,length=Math.min(b.w===1?2.6:1.65,b.speed*Math.max(.016,vis-b.born+ahead)),x=b.x+q.x*lead,y=b.y+q.y*lead,z=b.z+q.z*lead;
   const idx=o.n*2;o.a.setXYZ(idx,x,y,z);o.a.setXYZ(idx+1,x-q.x*length,y-q.y*length,z-q.z*length);const size=b.team==='monster'?.105:.078;
   o.heads.setMatrixAt(o.n++,this.bulletMatrix.makeScale(size,size,size).setPosition(x,y,z));}
  for(const o of this.bulletTrails.values()){o.g.setDrawRange(0,o.n*2);o.heads.count=o.n;if(o.n){o.a.needsUpdate=true;o.heads.instanceMatrix.needsUpdate=true;}}
  for(let i=this.fx.length-1;i>=0;i--){const f=this.fx[i];f.life-=dt;if(f.life<=0){this.fx.splice(i,1);this.scene.remove(f.a);f.a.geometry.dispose();f.a.material.dispose();continue;}
   f.a.material.opacity=clamp(f.life/f.total,0,1);if(f.v){const arr=f.a.geometry.attributes.position;for(let k=0;k<arr.array.length;k++){arr.array[k]+=f.v[k]*dt;if(k%3===1)f.v[k]-=dt*9;}arr.needsUpdate=true;}}
  this.draw.render(this.scene,this.camera);
 }
}
function smooth(v,p,dt){if(!v.smoothed)v.smoothed=new T.Vector3(p.x,p.y,p.z);_p.set(p.x,p.y,p.z);if(v.smoothed.distanceToSquared(_p)>15)v.smoothed.copy(_p);else v.smoothed.lerp(_p,1-Math.exp(-dt*27));}
