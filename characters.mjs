import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {TEAMS} from './world.mjs';
import {applyFingerMotion,bindFingers,createHumanoidRig,VIEW_EQUIPMENT_MOTION} from './character-motion.mjs';

export const DEFAULT_CHARACTER_STYLE='frontier';
export const CHARACTER_STYLE_LABELS=Object.freeze({classic:'经典体素',voxel:'精制体素',imported:'现成模型',frontier:'原创科幻',delta:'三角洲干员'});
export function resolveCharacterStyle(style,explicit=true){
 return Object.hasOwn(CHARACTER_STYLE_LABELS,style)&&(style!=='classic'||explicit)?style:DEFAULT_CHARACTER_STYLE;
}

const box=new T.BoxGeometry(1,1,1), sphere=new T.SphereGeometry(.5,12,8), diamond=new T.OctahedronGeometry(.5), cylinder=new T.CylinderGeometry(.5,.5,1,12), taper=new T.CylinderGeometry(.47,.36,1,10);
const panel=(()=>{const p=new T.Shape();p.moveTo(-.37,-.5);p.lineTo(.37,-.5);p.lineTo(.5,-.28);p.lineTo(.5,.30);p.lineTo(.32,.5);p.lineTo(-.32,.5);p.lineTo(-.5,.30);p.lineTo(-.5,-.28);p.closePath();const g=new T.ExtrudeGeometry(p,{depth:.68,bevelThickness:.07,bevelSize:.055,bevelSegments:1,steps:1,curveSegments:1});g.center();g.computeBoundingBox();const s=g.boundingBox.getSize(new T.Vector3());return g.scale(1/s.x,1/s.y,1/s.z);})();
const neutral=(c,roughness,metalness=0)=>new T.MeshStandardMaterial({color:c,roughness,metalness});
// A style defines characters, every enemy kind and every weapon. Geometry and挂点 stay shared; only the look changes.
const WEAPON_STYLES=Object.freeze({
 classic:Object.freeze({frame:0x485967,grip:0x202831,barrel:0x485967,edge:0xfec978,accent:0x82dbff,geometry:box}),
 voxel:Object.freeze({frame:0x9fb0bd,grip:0x3b4756,barrel:0x6d7f8b,edge:0xffbd6a,accent:0x9ce9ff,geometry:panel}),
 imported:Object.freeze({frame:0x806a55,grip:0x33283a,barrel:0xb08d5e,edge:0x9ee8c5,accent:0xffd18a,geometry:taper}),
 frontier:Object.freeze({frame:0x3f4d5b,grip:0x19212d,barrel:0x7d93a2,edge:0x8ce6e8,accent:0x82dbff,geometry:panel}),
 delta:Object.freeze({frame:0x4a4b3d,grip:0x262b25,barrel:0x8f8a6b,edge:0xffc477,accent:0x9ee0ff,geometry:box})
});
const weaponStyles=new Map();
export function weaponStyle(style){
 const key=resolveCharacterStyle(style);if(weaponStyles.has(key))return weaponStyles.get(key);
 const s=WEAPON_STYLES[key],materials=Object.freeze({
  frame:neutral(s.frame,.58,.36),grip:neutral(s.grip,.83,.08),barrel:neutral(s.barrel,.48,.48),
  edge:new T.MeshStandardMaterial({color:s.edge,emissive:s.edge,emissiveIntensity:.55,roughness:.41}),
  accent:new T.MeshStandardMaterial({color:s.accent,emissive:s.accent,emissiveIntensity:.90,roughness:.35}),
  hands:neutral(s.grip,.84,.05)
 });
 const entry=Object.freeze({style:key,materials,geometry:s.geometry});weaponStyles.set(key,entry);return entry;
}
// Meshes are tagged with wpnRole by the weapon builders; wpnOwn marks materials owned by a throwable instance.
export function applyWeaponStyle(root,style){
 const s=weaponStyle(style);let count=0;
 root.traverse(o=>{if(!o.isMesh)return;const role=o.userData.wpnRole,m=s.materials[role];if(!m)return;
  if(o.userData.wpnOwn){if(!o.userData.wpnKind){o.material.color.copy(m.color);if(o.material.emissive&&m.emissive)o.material.emissive.copy(m.emissive);}o.material.emissiveIntensity=m.emissiveIntensity??0;o.material.roughness=m.roughness;o.material.metalness=m.metalness;}
  else o.material=m;
  o.geometry=s.geometry;count++;
 });
 return count;
}
const stages=[0xff8e57,0x60e6d9,0xff9b4f,0xd6a0ff,0x7ba7ff];
// 30 关复用 5 档配色：前 5 关保持原色，之后按 stage%5 循环，stage>=5 不再取到 undefined。
const stageColor=stage=>stages[((Math.trunc(Number(stage))||0)%5+5)%5];
const layouts={charge:'prow',shield:'shield',web:'cells',summon:'beacon',crane:'prow',eel:'fins',shock:'cells',fan:'fins',mines:'cells',push:'prow',hook:'tool',leap:'fins',flame:'tool',link:'beacon',molten:'prow',clone:'fins',pierce:'tool',silence:'beacon',flank:'fins',reflect:'shield',gravity:'cells',lock:'tool',twin:'shield',demolish:'tool',latch:'beacon'};
const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);parent?.add(g);return g;};
const element=(parent,geometry,material,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>{const o=new T.Mesh(geometry,material);o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(rx,ry,rz);parent.add(o);return o;};
const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.22}),ghostSurface=surface.clone();Object.assign(ghostSurface,{transparent:true,opacity:.38,depthWrite:false});
function batch(g){
 const byMaterial=new Map();
 for(const o of [...g.children]){if(!o.isMesh)continue;o.updateMatrix();const copy=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();copy.applyMatrix4(o.matrix);const lit=o.material.emissiveIntensity>0&&o.material.emissive.getHex()!==0,m=lit?o.material:o.material.transparent?ghostSurface:surface;
  if(!lit){const c=o.material.color,col=new Float32Array(copy.attributes.position.count*3);for(let i=0;i<col.length;i+=3){col[i]=c.r;col[i+1]=c.g;col[i+2]=c.b;}copy.setAttribute('color',new T.BufferAttribute(col,3));}
  const parts=byMaterial.get(m)??[];parts.push(copy);byMaterial.set(m,parts);g.remove(o);
 }
 for(const [m,parts] of byMaterial){const geo=parts.length===1?parts[0]:mergeGeometries(parts);if(parts.length>1)for(const part of parts)part.dispose();geo.computeBoundingSphere();const o=new T.Mesh(geo,m);o.castShadow=true;g.add(o);}
}
function palette(style,e,stage){
 const warm=e.ally?(TEAMS[e.team]??TEAMS.blue).color:e.kind==='crawler'?0xa3ee76:e.kind==='boss'?0xff854f:e.elite?stageColor(stage):0xeea076;
 const color=new T.Color(warm),ghost=e.kind==='cloneDecoy';
 const skin=neutral(color.clone().lerp(new T.Color(style==='voxel'?0x364459:0x172233),e.ally?.66:.77),.64,.27);
 const shell=neutral(e.ally?(style==='voxel'?0xb4bfca:0xd3dbe4):style==='voxel'?0x687482:0x384453,.43,.37);
 const joint=neutral(style==='voxel'?0x2d3745:0x18212d,.81,.17), trim=neutral(color,.53,.22), glow=new T.MeshStandardMaterial({color:color.clone().multiplyScalar(.66),emissive:color,emissiveIntensity:.85,roughness:.41});
 if(ghost)for(const m of [skin,shell,joint,trim,glow])Object.assign(m,{transparent:true,opacity:.38,depthWrite:false});
 return {skin,shell,joint,trim,glow};
}
function glove(g,m,style,s=1){
 const shell=style==='classic'?box:style==='voxel'?panel:sphere,fingers=[];
 element(g,shell,m.joint,0,-.012,.035,.127,.117,.086);
 element(g,panel,m.shell,0,.005,.080,.108,.077,.031,0,0,s*.095);
 element(g,box,m.trim,0,-.026,.083,.068,.021,.017);
 for(const [i,name] of ['index','middle','ring','pinky','thumb'].entries()){
  const thumb=name==='thumb',len=[.052,.059,.055,.043,.042][i],x=thumb?s*(-.052):s*(i-1.5)*.026;
  const a=group(g,x,thumb?-.026:-.058,thumb?.009:.017);a.name=`finger_${name}_01`;a.rotation.z=thumb?-s*.77:s*(i-1.5)*.047;a.rotation.x=thumb?.40:.04;
  const b=group(a,0,-len,0);b.name=`finger_${name}_02`;
  element(a,style==='voxel'?box:panel,m.joint,0,-len*.48,0,.023,len,.031);
  element(a,box,m.skin,0,-len*.33,.013,.022,len*.62,.012);
  element(b,style==='voxel'?box:panel,m.joint,0,-len*.27,0,.022,len*.57,.027);batch(a);batch(b);
  fingers.push({name,segments:[a,b],sign:1});
 }
 return fingers;
}
function limb(parent,x,y,lenA,lenB){const upper=group(parent,x,y,0),lower=group(upper,0,-lenA,0),end=group(lower,0,-lenB,0);return {upper,lower,end,lenA,lenB};}
function armor(style,e,stage){
 const root=group(),body=group(root,0,1.01),head=group(body,0,.56),accessory=group(body),m=palette(style,e,stage),voxel=style==='voxel',elite=e.elite,boss=e.kind==='boss',crawler=e.kind==='crawler',heavy=boss||['shield','reflect','crane','molten','twin','charge'].includes(e.kind),layout=layouts[e.kind]??(boss?'prow':'fins');
 const plate=voxel?box:panel, rounded=voxel?panel:sphere;
 const part=(g,key,x,y,z,w,h,d,rx=0,ry=0,rz=0,geo=plate)=>element(g,geo,m[key],x,y,z,w,h,d,rx,ry,rz);
 part(body,'joint',0,-.045,0,.50,.60,.34,0,0,0,rounded);
 part(body,'skin',0,.083,-.006,heavy?.68:.60,.43,.414,-.08);
 part(body,'shell',0,.11,-.184,heavy?.56:.48,.31,.11,-.12);
 part(body,'joint',0,-.30,0,.47,.16,.34);
 part(body,'trim',0,-.30,-.17,.48,.05,.025);
 part(body,'shell',0,-.30,-.202,.12,.08,.036);
 for(const s of [-1,1]){
  part(body,'skin',s*.252,-.265,-.036,.12,.14,.29,0,s*.12);
  part(body,'joint',s*.13,-.102,-.18,.092,.15,.065,0,0,s*.18);
  part(body,'trim',s*.20,.18,-.226,.048,.21,.021,0,0,s*.42);
  part(body,'trim',s*.22,.068,.20,.06,.35,.04,0,0,-s*.16);
 }
 part(body,'joint',0,.092,.208,.38,.42,.16);
 part(body,'shell',0,.103,.284,.27,.35,.047);
 for(let y=0;y<3;y++)part(body,'trim',0,-.006+y*.091,.315,.17,.025,.016);
 part(body,'joint',0,.112,-.238,.23,.22,.038,0,0,voxel?0:Math.PI/4,panel);
 part(body,'glow',0,.112,-.262,elite?.14:.12,elite?.15:.09,.034,0,0,voxel?0:Math.PI/4,voxel?box:diamond);
 part(head,'joint',0,-.142,0,.22,.22,.25,0,0,0,rounded);
 part(head,'skin',0,.012,0,.426,.365,.382,.05,0,0,rounded);
 part(head,'shell',0,.081,-.009,.436,.225,.403,.13,0,0,plate);
 part(head,'joint',0,.011,-.197,.373,.135,.075,-.08,0,0,panel);
 part(head,'shell',0,-.098,-.186,.265,.075,.079,-.17);
 for(const s of [-1,1]){
  part(head,'glow',s*.089,.018,-.239,.145,.043,.027,-.09,s*.10,-s*(elite?.13:.035),panel);
  part(head,'skin',s*.207,.002,-.025,.064,.148,.191,0,0,s*.12,panel);
  part(head,'trim',s*.229,.011,-.036,.026,.071,.112);
  if(elite||boss)part(head,'shell',s*.154,.182,.029,.097,.195,.114,-.23,0,-s*.26,panel);
 }
 if(e.ally)part(head,'trim',-.187,.20,.088,.043,.146,.05,-.14,0,.09);
 const arms=[],legs=[];
 for(const s of [-1,1]){
  const l=limb(root,s*.163,.69,.29,.32),a=limb(body,s*(heavy?.348:.321),.209,.307,.302);legs.push(l);arms.push(a);
  part(l.upper,'joint',0,-.106,0,.235,.295,.244,0,0,0,rounded);
  part(l.upper,'skin',0,-.12,-.087,.227,.255,.154,.09,0,s*.05);
  part(l.lower,'joint',0,-.158,0,.198,.326,.206,0,0,0,rounded);
  part(l.lower,'shell',0,-.055,-.099,.192,.137,.106,-.13);
  part(l.lower,'skin',0,-.179,-.071,.195,.189,.137,.07);
  part(l.lower,'trim',s*.067,-.186,-.142,.024,.115,.025);
  part(l.end,'joint',0,-.022,-.059,.23,.12,.337);
  part(l.end,'skin',0,.019,-.073,.216,.104,.302,-.1);
  part(l.end,'shell',0,-.012,-.194,.17,.055,.073);
  part(a.upper,'joint',0,-.118,0,.168,.305,.177,0,0,0,rounded);
  part(a.upper,'shell',s*.018,.001,-.017,heavy?.183:.164,.124,.184,-.10,0,-s*.18,panel);
  part(a.upper,'skin',s*.013,-.146,-.047,.159,.158,.130,.05,0,-s*.06);
  part(a.upper,'trim',s*.023,-.114,-.119,.088,.035,.018,0,0,-s*.10);
  part(a.lower,'joint',0,-.005,0,.143,.128,.142,0,0,0,rounded);
  part(a.lower,'joint',0,-.149,0,.153,.285,.153,0,0,0,rounded);
  part(a.lower,'skin',s*.014,-.132,-.043,.177,.198,.163,.08,0,s*.073);
  part(a.lower,'shell',s*.021,-.154,-.116,.139,.156,.051,.08);
  part(a.lower,'trim',s*.031,-.207,-.137,.104,.028,.015);
  part(a.lower,'joint',0,-.268,0,.123,.055,.128);
  a.fingers=glove(a.end,m,style,s);a.slot=group(a.end,0,-.046,0);a.slot.name=`grip_${s<0?'L':'R'}`;
 }
 if(!e.ally){const a=arms[1];if(!elite&&!crawler&&!boss){part(a.lower,'joint',.053,-.15,-.16,.19,.19,.31,0,0,0,panel);part(a.lower,'glow',.055,-.16,-.319,.102,.063,.028,0,0,0,panel);}
  if(elite||boss){const q=layout==='shield'?arms[0].lower:layout==='tool'?a.lower:accessory;
   if(layout==='shield'){
    part(q,'joint',-.10,-.04,-.20,.54,.70,.12,0,-.10,.12,panel);part(q,'shell',-.10,-.04,-.274,.48,.63,.065,0,-.10,.12,panel);part(q,'trim',-.10,-.04,-.312,.36,.47,.024,0,-.10,.12,panel);part(q,'skin',-.10,-.04,-.330,.29,.40,.025,0,-.10,.12,panel);part(q,'glow',-.10,-.04,-.350,.10,.21,.019,0,-.10,.12,diamond);
   }else if(layout==='tool'){
    const long=e.kind==='pierce'||e.kind==='hook';part(q,'skin',.065,-.14,-.17,.225,.21,long?.44:.30,.12,0,0,panel);part(q,'shell',.065,-.13,-.17,.183,.13,long?.45:.31,.12,0,0,panel);part(q,'glow',.071,-.14,long?-.40:-.34,.107,.085,.031,0,0,0,panel);
   }else for(const s of [-1,1]){
    const z=layout==='prow'?.17:.26,h=layout==='fins'?.34:layout==='beacon'?.43:.29,x=boss?.30:heavy?.202:.174;
    part(q,'skin',s*x,.284,z,.139,h,.173,-.32,0,-s*.21,panel);
    part(q,'shell',s*(x+.018),.32,z+.034,.095,h*.80,.077,-.27,0,-s*.26,panel);
    part(q,'glow',s*(x+.025),.325,z+.078,.027,h*.47,.021,-.27,0,-s*.26,panel);
    if(layout==='cells'||layout==='beacon')part(q,'glow',s*.135,.24,z+.106,.070,.198,.074,.21,0,-s*.20,voxel?box:cylinder);
   }
   for(let i=0;i<1+(Object.keys(layouts).indexOf(e.kind)+5)%3;i++)part(head,'trim',(i-.5)*.047,.132,-.213,.024,.026,.019);
  }
 }
 for(const g of [body,head,accessory,...arms.flatMap(a=>[a.upper,a.lower,a.end]),...legs.flatMap(a=>[a.upper,a.lower,a.end])])batch(g);
 return {root,body,head,accessory,legs,arms,glow:m.glow};
}
const armorCache=new Map();
function cloneArmor(style,e,stage){
 const key=`${style}/${e.kind}/${e.team??''}/${e.elite?1:0}/${stage}`;let source=armorCache.get(key);if(!source){source=armor(style,e,stage);armorCache.set(key,source);}
 const root=source.root.clone(true),lookup=new Map();function pair(a,b){lookup.set(a,b);for(let i=0;i<a.children.length;i++)pair(a.children[i],b.children[i]);}pair(source.root,root);
 const glow=source.glow.clone();root.traverse(o=>{if(o.material===source.glow)o.material=glow;});
 const limb=a=>({...a,upper:lookup.get(a.upper),lower:lookup.get(a.lower),end:lookup.get(a.end),slot:lookup.get(a.slot),fingers:a.fingers?.map(f=>({...f,segments:f.segments.map(n=>lookup.get(n))}))});
 return {root,body:lookup.get(source.body),head:lookup.get(source.head),accessory:lookup.get(source.accessory),legs:source.legs.map(limb),arms:source.arms.map(limb),glow,dispose:()=>glow.dispose()};
}

const castOf={shield:'guard',tool:'tool',prow:'tool',cells:'raise',beacon:'raise',fins:'raise'};
export function builtCharacter(style,e,stage){
 const a=cloneArmor(style,e,stage),rig=createHumanoidRig(a.root,a),castStyle=castOf[layouts[e.kind]??(e.kind==='boss'?'prow':'fins')];
 return {...a,rig,weaponHand:rig.mount,pose(p,weapon){
  a.accessory.rotation.x=(p.wind||0)*.22+Math.sin(p.t*5+p.phase)*.046;
  a.glow.emissiveIntensity=p.stagger>0?1.15+p.stagger*1.45:p.ward?1.5:1+Math.sin(p.t*3+p.phase)*.14+(p.wind||0)*.9;
  return rig.apply({...p,castStyle},weapon);
 }};
}

const supplied={};
let pendingAssets,pendingDeltaAssets;
export function loadCharacterAssets(){
 if(pendingAssets)return pendingAssets;
 const loaderModule=import('three/addons/loaders/GLTFLoader.js').catch(()=>import('./vendor/three-addons/loaders/GLTFLoader.js?retry=1'));
 const skeletonModule=import('three/addons/utils/SkeletonUtils.js').catch(()=>import('./vendor/three-addons/utils/SkeletonUtils.js?retry=1'));
 pendingAssets=Promise.all([loaderModule,skeletonModule]).then(async([{GLTFLoader},{clone}])=>{
  const loader=new GLTFLoader();const [operative,elite]=await Promise.all(['kaykit-operative.glb','kaykit-elite.glb'].map(name=>loader.loadAsync(new URL(name,import.meta.url).href)));
  const templates=[operative,elite];
  for(const asset of templates)if(!asset.scene.getObjectByName('chest'))throw Error('角色资源缺少躯干骨骼');
  primeCharacterAssets({operative,elite,clone});
 }).catch(err=>{pendingAssets=null;throw err;});
 return pendingAssets;
}
export function bindKayKitRig(root,model,height){
 const get=name=>model.getObjectByName(name);
 const gripBasis=new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2,0,0));
 const arms=['l','r'].map(s=>({upper:get(`upperarm${s}`),lower:get(`lowerarm${s}`),end:get(`hand${s}`),slot:get(`handslot${s}`),socketBasis:gripBasis}));
 const legs=['l','r'].map(s=>({upper:get(`upperleg${s}`),lower:get(`lowerleg${s}`),end:get(`foot${s}`)}));
 return {arms,legs,rig:createHumanoidRig(root,{arms,legs,body:get('chest'),head:get('head'),height})};
}
const DELTA_BONES=['Hips','Spine','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
export function loadDeltaAssets(){
 if(pendingDeltaAssets)return pendingDeltaAssets;
 const loaderModule=import('three/addons/loaders/GLTFLoader.js').catch(()=>import('./vendor/three-addons/loaders/GLTFLoader.js?retry=1'));
 const skeletonModule=import('three/addons/utils/SkeletonUtils.js').catch(()=>import('./vendor/three-addons/utils/SkeletonUtils.js?retry=1'));
 pendingDeltaAssets=Promise.all([loaderModule,skeletonModule]).then(async([{GLTFLoader},{clone}])=>{
  const asset=await new GLTFLoader().loadAsync(new URL('delta-operator.glb',import.meta.url).href);
  for(const name of DELTA_BONES)if(!asset.scene.getObjectByName(name))throw Error(`三角洲干员资源缺少骨骼：${name}`);
  primeCharacterAssets({delta:asset,clone});
 }).catch(err=>{pendingDeltaAssets=null;throw err;});
 return pendingDeltaAssets;
}
// Mixamo-style bones in a centimeter armature (Armature scale .01): grip slots are placed in bone-local units.
export function bindDeltaRig(root,model,height=1.82){
 root.updateWorldMatrix(true,true);
 const fromRoot=new T.Quaternion();root.getWorldQuaternion(fromRoot).invert();
 const grip=hand=>{
  const basis=new T.Quaternion();hand.getWorldQuaternion(basis).premultiply(fromRoot);
  const scale=new T.Vector3();hand.getWorldScale(scale);
  const slot=group(hand,0,.085/Math.max(1e-6,scale.y),0);slot.name=`grip_${hand.name}`;slot.quaternion.copy(basis).invert();
  return slot;
 };
 const get=name=>model.getObjectByName(name);
 const arms=['Left','Right'].map(side=>{const end=get(`${side}Hand`);return {upper:get(`${side}Arm`),lower:get(`${side}ForeArm`),end,slot:end?grip(end):null};});
 const legs=['Left','Right'].map(side=>({upper:get(`${side}UpLeg`),lower:get(`${side}Leg`),end:get(`${side}Foot`)}));
 return {arms,legs,rig:createHumanoidRig(root,{arms,legs,body:get('Spine'),head:get('Head'),height})};
}
export function deltaCharacter(e,stage){
 if(!supplied.clone||!supplied.delta)return null;
 const boss=e.kind==='boss',crawl=e.kind==='crawler',ghost=e.kind==='cloneDecoy',heavy=e.elite||boss,layout=layouts[e.kind]??(boss?'prow':'fins');
 const root=group(),model=supplied.clone(supplied.delta.scene);root.add(model);model.rotation.y=Math.PI;
 model.scale.setScalar(boss?1.30:e.elite?1.04:crawl?.78:e.ally?1:.92);
 if(crawl)root.scale.set(1.08,.55,1.20);
 const m=palette('frontier',e,stage),tinted=new Map(),skeletons=new Set();
 model.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;if(o.isSkinnedMesh){o.frustumCulled=false;skeletons.add(o.skeleton);}
  if(!tinted.has(o.material)){const material=o.material.clone();material.color.lerp(m.trim.color,e.ally?.40:.50);material.roughness=.78;if(ghost)Object.assign(material,{transparent:true,opacity:.34,depthWrite:false});tinted.set(o.material,material);}o.material=tinted.get(o.material);
 });
 const badge=group(root,0,boss?1.68:e.elite?1.40:crawl?.62:e.ally?1.32:1.22,-.245),core=element(badge,heavy?diamond:panel,m.glow,0,0,-.025,heavy?.134:.095,.065,.045);
 const {arms,rig}=bindDeltaRig(root,model,boss?2.40:e.elite?1.92:crawl?1.10:e.ally?1.85:1.70),[leftArm,rightArm]=arms;
 const extras=group(root,0,boss?1.56:heavy?1.30:1.18,0);
 // Bone-local units are 100x world meters for the centimeter armature; compensate so accessories keep their size.
 const attach=(bone,x,y,z)=>{const scale=new T.Vector3();bone.getWorldScale(scale);const g=group(bone,x/scale.x,y/scale.y,z/scale.z);g.scale.setScalar(1/scale.x);g.userData.owned=true;return g;};
 if(heavy){
  for(const s of [-1,1]){
   const tall=layout==='beacon'||layout==='fins',x=layout==='prow'?.232:.180;
   element(extras,panel,m.skin,s*x,tall?.16:.11,.235,.136,tall?.32:.19,.164,-.20,0,-s*.24);
   element(extras,panel,m.shell,s*(x+.023),tall?.19:.143,.291,.108,tall?.23:.13,.070,-.20,0,-s*.26);
   element(extras,panel,m.glow,s*(x+.029),tall?.22:.15,.330,.028,tall?.16:.065,.017,-.22,0,-s*.27);
  }
  if(layout==='shield'&&leftArm.lower){const shield=attach(leftArm.lower,0,.10,-.18);element(shield,panel,m.skin,0,0,-.03,.48,.63,.13,0,0,.19);element(shield,panel,m.trim,0,0,-.101,.36,.49,.04,0,0,.19);element(shield,diamond,m.glow,0,0,-.13,.09,.19,.03);batch(shield);}
  if(layout==='tool'&&rightArm.lower){const tool=attach(rightArm.lower,0,.11,-.14);element(tool,panel,m.shell,0,0,-.07,.23,.27,.22);element(tool,panel,m.glow,0,0,-.19,.085,.12,.025);batch(tool);}
  batch(extras);extras.userData.owned=true;
 }
 return {root,rig,weaponHand:rig.mount,pose(p,weapon){
  const wind=p.wind||0;extras.rotation.x=wind*.25+Math.sin(p.gait||0)*p.strength*.08;core.material.emissiveIntensity=.96+wind*1.2+p.stagger*.79+(p.ward?.55:0);
  return rig.apply({...p,castStyle:castOf[layout]},weapon);
 },dispose(){for(const skeleton of skeletons)skeleton.dispose();for(const material of tinted.values())material.dispose();for(const material of Object.values(m))material.dispose();root.traverse(o=>{if(o.userData.owned)for(const child of o.children)if(child.isMesh)child.geometry.dispose();});}};
}
export function importedCharacter(e,stage){
 if(!supplied.clone)return null;
 const boss=e.kind==='boss',crawl=e.kind==='crawler',ghost=e.kind==='cloneDecoy',heavy=e.elite||boss,layout=layouts[e.kind]??(boss?'prow':'fins');
 const asset=heavy?supplied.elite:supplied.operative,root=group(),model=supplied.clone(asset.scene);root.add(model);model.rotation.y=Math.PI;
 model.scale.setScalar(boss?1.12:e.elite?.79:crawl?.60:e.ally?.80:.71);
 if(crawl)root.scale.set(1.08,.55,1.20);
 const m=palette('frontier',e,stage),tinted=new Map(),skeletons=new Set();
 model.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;if(o.isSkinnedMesh){o.frustumCulled=false;skeletons.add(o.skeleton);}
  if(!tinted.has(o.material)){const material=o.material.clone();material.color.lerp(m.trim.color,.53);material.roughness=.75;if(ghost)Object.assign(material,{transparent:true,opacity:.34,depthWrite:false});tinted.set(o.material,material);}o.material=tinted.get(o.material);
 });
 const badge=group(root,0,boss?1.44:e.elite?1.12:crawl?.56:e.ally?1.0:.93,-.231),core=element(badge,heavy?diamond:panel,m.glow,0,0,-.025,heavy?.134:.095,.065,.045);
 const {arms,rig}=bindKayKitRig(root,model,boss?2.32:e.elite?1.83:crawl?1.08:e.ally?1.73:1.59),[leftArm,rightArm]=arms;
 const extras=group(root,0,boss?1.34:heavy?1.07:1.0,0);
 if(heavy){
  for(const s of [-1,1]){
   const tall=layout==='beacon'||layout==='fins',x=layout==='prow'?.232:.180;
   element(extras,panel,m.skin,s*x,tall?.16:.11,.235,.136,tall?.32:.19,.164,-.20,0,-s*.24);
   element(extras,panel,m.shell,s*(x+.023),tall?.19:.143,.291,.108,tall?.23:.13,.070,-.20,0,-s*.26);
   element(extras,panel,m.glow,s*(x+.029),tall?.22:.15,.330,.028,tall?.16:.065,.017,-.22,0,-s*.27);
  }
  if(layout==='shield'&&leftArm.lower){const shield=group(leftArm.lower,0,.10,-.18);element(shield,panel,m.skin,0,0,-.03,.48,.63,.13,0,0,.19);element(shield,panel,m.trim,0,0,-.101,.36,.49,.04,0,0,.19);element(shield,diamond,m.glow,0,0,-.13,.09,.19,.03);batch(shield);shield.userData.owned=true;}
  if(layout==='tool'&&rightArm.lower){const tool=group(rightArm.lower,0,.11,-.14);element(tool,panel,m.shell,0,0,-.07,.23,.27,.22);element(tool,panel,m.glow,0,0,-.19,.085,.12,.025);batch(tool);tool.userData.owned=true;}
  batch(extras);extras.userData.owned=true;
 }
 return {root,rig,weaponHand:rig.mount,pose(p,weapon){
  const wind=p.wind||0;extras.rotation.x=wind*.25+Math.sin(p.gait||0)*p.strength*.08;core.material.emissiveIntensity=.96+wind*1.2+p.stagger*.79+(p.ward?.55:0);
  return rig.apply({...p,castStyle:castOf[layout]},weapon);
 },dispose(){for(const skeleton of skeletons)skeleton.dispose();for(const material of tinted.values())material.dispose();for(const material of Object.values(m))material.dispose();root.traverse(o=>{if(o.userData.owned)for(const child of o.children)if(child.isMesh)child.geometry.dispose();});}};
}

// Test hook and central style dispatch: every enemy kind must be produced by the selected style.
export function primeCharacterAssets(values){Object.assign(supplied,values);}
export function characterVisual(style,e,stage){
 if(style==='imported')return importedCharacter(e,stage);
 if(style==='delta')return deltaCharacter(e,stage);
 return builtCharacter(style==='voxel'?'voxel':'frontier',e,stage);
}

const lodCache=new Map();
export function characterLod(style,e,stage){
 if(style==='classic')return null;
 const key=`${style}/${e.kind}/${Number(!!e.elite)}/${stage}`;
 if(!lodCache.has(key)){
  const root=group(),m=palette(style==='imported'||style==='delta'?'frontier':style,e,stage),voxel=style==='voxel',imported=style==='imported',delta=style==='delta',heavy=e.elite||e.kind==='boss',crawl=e.kind==='crawler';
  const shell=voxel?box:panel,face=imported||delta?sphere:shell,military=imported||delta;
  if(imported){m.skin.color.setHex(heavy?0x546173:0x4d445e);m.shell.color.setHex(heavy?0xc5ccd3:0x8c84a6);}
  else if(delta){m.joint.color.setHex(0x2d3429);m.skin.color.setHex(heavy?0x786c4a:0x606b4e);m.shell.color.setHex(heavy?0xa89b72:0x8b8a6d);}
  element(root,shell,m.joint,0,.72,0,.45,.27,.34);
  element(root,shell,m.skin,0,1.07,0,heavy?.67:.56,.52,.40);
  element(root,shell,m.shell,0,1.16,-.18,heavy?.55:.47,.29,.10);
  element(root,face,m.skin,0,1.62,0,military?.58:.44,military?.45:.36,.40);
  element(root,shell,m.joint,0,1.62,-.198,military?.37:.30,.13,.050);
  element(root,voxel?box:panel,m.glow,0,1.627,-.226,military?.24:.30,.038,.024);
  element(root,voxel?box:diamond,m.glow,0,1.15,-.241,heavy?.14:.107,.126,.043);
  for(const s of [-1,1]){
   element(root,shell,m.joint,s*.158,.31,.015,.198,.62,.208);
   element(root,shell,m.skin,s*.158,.16,-.060,.204,.30,.18);
   element(root,shell,m.skin,s*(heavy?.387:.344),1.07,0,.155,.306,.152,0,0,s*.18);
   element(root,shell,m.shell,s*(heavy?.426:.375),.805,-.068,.156,.275,.168,0,0,s*.17);
   if(heavy)element(root,shell,m.skin,s*.20,1.23,.245,.135,.40,.17,-.19,0,-s*.18);
  }
  if(military)element(root,panel,m.skin,0,.82,.255,heavy?.48:.39,.69,.13,.09);
  if(layouts[e.kind]==='shield'){
   element(root,shell,m.skin,-.446,.99,-.24,.41,.59,.10,0,0,-.13);
   element(root,diamond,m.glow,-.446,1.01,-.30,.103,.22,.019,0,0,-.13);
  }
  batch(root);root.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  if(crawl)root.scale.set(.95,.45,1.14);else if(!heavy)root.scale.y=.90;
  lodCache.set(key,root);
 }
 const lod=lodCache.get(key).clone();lod.name=`character-lod-${style}`;return lod;
}

// frontier 第一人称专用合批：与 batch() 相同的按材质分组/释放流程，但改用专属装甲表面，
// 使非发光分件的 roughness/metalness 落在 .43-.64/.27-.37，发光识别条保留自身材质。
function frontierBatch(g,skin){
 const byMaterial=new Map();
 for(const o of [...g.children]){if(!o.isMesh)continue;o.updateMatrix();const copy=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();copy.applyMatrix4(o.matrix);const lit=o.material.emissiveIntensity>0&&o.material.emissive.getHex()!==0,m=lit?o.material:skin;
  if(!lit){const c=o.material.color,col=new Float32Array(copy.attributes.position.count*3);for(let i=0;i<col.length;i+=3){col[i]=c.r;col[i+1]=c.g;col[i+2]=c.b;}copy.setAttribute('color',new T.BufferAttribute(col,3));}
  const parts=byMaterial.get(m)??[];parts.push(copy);byMaterial.set(m,parts);g.remove(o);
 }
 for(const [m,parts] of byMaterial){const geo=parts.length===1?parts[0]:mergeGeometries(parts);if(parts.length>1)for(const part of parts)part.dispose();geo.computeBoundingSphere();const o=new T.Mesh(geo,m);o.castShadow=true;g.add(o);}
}
// frontier 第一人称手套：sphere 圆角关节 + 八边倒角 panel 分层壳体、队伍色 trim、青色发光识别条与琥珀警示点。
// 手指链坐标、finger_*_01/02 命名与返回结构与 glove() 一致，bindFingers/applyFingerMotion 语义不变。
function frontierGlove(g,m,sign){
 const F=m.fp,fingers=[];
 element(g,sphere,F.joint,0,-.012,.030,.116,.108,.082);
 element(g,panel,F.shellDark,0,.002,.050,.112,.086,.058);
 element(g,panel,F.shell,0,.014,.084,.102,.068,.030,0,0,sign*.10);
 element(g,panel,F.shellDark,0,.050,0,.120,.048,.104,0,0,Math.PI/4);
 element(g,box,F.trim,0,-.026,.084,.060,.018,.014);
 element(g,box,F.glow,0,.040,.102,.068,.010,.010);
 element(g,diamond,F.amber,sign*.044,.008,.100,.018,.018,.012);
 for(const s of [-1,1])element(g,box,F.plate,s*.046,-.024,.068,.012,.050,.012);
 for(const [i,name] of ['index','middle','ring','pinky','thumb'].entries()){
  const thumb=name==='thumb',len=[.052,.059,.055,.043,.042][i],x=thumb?sign*(-.052):sign*(i-1.5)*.026;
  const a=group(g,x,thumb?-.026:-.058,thumb?.009:.017);a.name=`finger_${name}_01`;a.rotation.z=thumb?-sign*.77:sign*(i-1.5)*.047;a.rotation.x=thumb?.40:.04;
  const b=group(a,0,-len,0);b.name=`finger_${name}_02`;
  element(a,panel,F.joint,0,-len*.48,0,.023,len,.030);
  element(a,panel,F.shell,0,-len*.44,.016,.019,len*.78,.014);
  element(a,box,F.trim,0,-len*.30,.024,.010,len*.28,.006);
  element(b,panel,F.joint,0,-len*.27,0,.022,len*.57,.027);
  element(b,panel,F.shellDark,0,-len*.26,.014,.018,len*.46,.012);
  frontierBatch(a,F.surface);frontierBatch(b,F.surface);
  fingers.push({name,segments:[a,b],sign:1});
 }
 return fingers;
}
// frontier 第一人称前臂/上臂：沿局部 -Y 由腕部(y=0)延伸到肘部(y≈-.34)，供 place() 的 segment() 拉伸对齐；
// 相比原 taper 圆柱略收截面，用分层壳体、切角护腕、散热缝、卡扣、刻线与发光识别条替换纯色大面片。
function frontierArmSegments(forearm,upper,m,sign){
 const F=m.fp;
 element(forearm,panel,F.joint,0,-.17,0,.126,.345,.132);
 element(forearm,panel,F.shellDark,0,-.166,.010,.120,.300,.124);
 element(forearm,panel,F.shell,0,-.106,.050,.114,.126,.068);
 element(forearm,panel,F.shell,0,-.248,.046,.104,.130,.060);
 element(forearm,panel,F.plate,sign*.056,-.176,.008,.020,.276,.108);
 element(forearm,panel,F.shellDark,0,-.020,0,.132,.060,.136,0,0,Math.PI/4);
 element(forearm,diamond,F.plate,0,-.026,.074,.046,.046,.028,0,0,Math.PI/4);
 element(forearm,box,F.glow,sign*.030,-.176,.090,.014,.212,.012);
 element(forearm,box,F.teal,-sign*.040,-.176,.086,.010,.186,.011);
 element(forearm,box,F.trim,0,-.062,.086,.068,.016,.014);
 element(forearm,box,F.trim,0,-.292,.082,.060,.016,.014);
 element(forearm,diamond,F.amber,sign*.046,-.074,.094,.022,.022,.014);
 for(let k=0;k<3;k++)element(forearm,box,F.joint,-sign*.014,-.224+k*.028,.096,.046,.007,.008);
 element(forearm,box,F.plate,0,-.164,.098,.078,.006,.006);
 frontierBatch(forearm,F.surface);
 element(upper,panel,F.joint,0,-.150,0,.132,.320,.140);
 element(upper,panel,F.shellDark,0,-.152,.010,.126,.280,.128);
 element(upper,panel,F.shell,0,-.102,.046,.118,.134,.064);
 element(upper,panel,F.plate,0,-.246,.044,.110,.098,.054);
 element(upper,panel,F.shellDark,0,-.018,0,.136,.058,.140,0,0,Math.PI/4);
 element(upper,box,F.glow,sign*.030,-.150,.082,.012,.178,.011);
 element(upper,box,F.mint,-sign*.036,-.150,.080,.008,.156,.010);
 element(upper,box,F.trim,0,-.052,.078,.064,.014,.013);
 element(upper,diamond,F.amber,-sign*.044,-.062,.084,.020,.020,.013);
 for(let k=0;k<2;k++)element(upper,box,F.joint,0,-.196+k*.030,.080,.050,.006,.008);
 frontierBatch(upper,F.surface);
}
const fpPalettes=new Map();
export function firstPersonHands(style,team,index){
 const key=`${style}/${team}`,classic=style==='classic',imported=style==='imported',delta=style==='delta',frontier=style==='frontier';
 if(!fpPalettes.has(key)){
  const m=palette(style,{ally:true,team},0);
  if(classic)for(const material of [m.joint,m.skin,m.shell,m.trim])material.color.setHex(0x202831);
  else if(imported){m.joint.color.setHex(0x262035);m.skin.color.setHex(0x615372);m.shell.color.setHex(0xc8aec0);m.trim.color.setHex(0xffc982);}
  else if(delta){m.joint.color.setHex(0x33382c);m.skin.color.setHex(0x7a7457);m.shell.color.setHex(0xb9ac86);m.trim.color.setHex(0xf5c572);}
  else if(frontier){
   // 原创科幻第一人称装甲专用调色：与第三人称 armor() 同一套白/青分层语言，不触碰 palette() 全局分支。
   const lit=(c,intensity,roughness,metalness)=>new T.MeshStandardMaterial({color:new T.Color(c).multiplyScalar(.58),emissive:c,emissiveIntensity:intensity,roughness,metalness});
   m.fp=Object.freeze({
    surface:new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.52,metalness:.31}),
    shell:neutral(0xd3dbe4,.45,.36),shellDark:neutral(0x384453,.56,.34),joint:neutral(0x18212d,.62,.27),
    plate:neutral(0x9fb0bd,.50,.35),trim:neutral(m.trim.color.getHex(),.53,.31),
    glow:lit(0x82dbff,.95,.44,.30),teal:lit(0x8ce6e8,.85,.46,.30),mint:lit(0x97e4d2,.80,.48,.29),amber:lit(0xffc477,.92,.43,.27)
   });
  }
  fpPalettes.set(key,m);
 }
 const m=fpPalettes.get(key),g=group(),rightHand=group(g),leftHand=group(g),shape=classic?box:style==='voxel'||imported||delta?panel:taper;g.name=`view-hands-${style}`;
 const profile=VIEW_EQUIPMENT_MOTION[index],rightGrip=new T.Vector3().fromArray(profile.main),leftGrip=new T.Vector3().fromArray(profile.support??[-.34,-.18,.22]);
 const rightSocket=group(rightHand,0,-.046,0),leftSocket=group(leftHand,0,-.046,0),anchors=[rightSocket,leftSocket],hands=[rightHand,leftHand],fingerSets=[],forearms=[];
 for(const [i,part] of hands.entries()){
  const sign=i===0?1:-1,forearm=group(g),upper=group(g);forearms.push({forearm,upper});
  if(frontier){
   fingerSets.push(bindFingers(frontierGlove(part,m,sign)));frontierBatch(part,m.fp.surface);
   frontierArmSegments(forearm,upper,m,sign);
  }else{
   fingerSets.push(bindFingers(glove(part,m,style,sign)));batch(part);
   element(forearm,shape,m.joint,0,-.17,0,.146,.35,.154);
   element(forearm,panel,m.skin,0,-.155,.045,.145,.233,.116);
   element(forearm,panel,m.shell,0,-.152,.09,.105,.170,.053);
   element(forearm,box,m.trim,0,-.118,.121,.073,.037,.012);batch(forearm);
   element(upper,shape,m.joint,0,-.15,0,.156,.32,.167);element(upper,panel,m.skin,0,-.12,.055,.151,.21,.097);batch(upper);
  }
 }
 const foreStart=new T.Vector3(),elbow=new T.Vector3(),anchor=new T.Vector3(),axis=new T.Vector3(),offset=new T.Vector3(),down=new T.Vector3(0,-1,0);
 const holdQ=new T.Quaternion().setFromEuler(new T.Euler(-.34,.02,-.07)),inv=new T.Quaternion();
 const prop=group(g);
 if(frontier){
  const F=m.fp;element(prop,panel,F.joint,0,-.028,0,.070,.100,.086);element(prop,panel,F.shell,0,-.022,.044,.058,.078,.018);element(prop,box,F.glow,0,.018,.056,.044,.009,.008);element(prop,box,F.trim,0,.027,.015,.054,.015,.050);frontierBatch(prop,F.surface);
 }else{element(prop,panel,m.joint,0,-.028,0,.073,.104,.091);element(prop,panel,m.skin,0,-.02,.047,.060,.081,.019);element(prop,box,m.trim,0,.027,.015,.054,.015,.050);batch(prop);}
 prop.visible=false;
 const rightTarget=new T.Vector3(),leftTarget=new T.Vector3();
 function place(i,target,orientation,carrier){
  const hand=hands[i],socket=anchors[i],{forearm,upper}=forearms[i],sign=i===0?1:-1;
  hand.quaternion.copy(orientation);hand.position.copy(target).sub(offset.copy(socket.position).applyQuaternion(orientation));
  inv.copy(carrier.quaternion).invert();anchor.set(sign*(i===0?.47:.36),-.61,-.03).sub(carrier.position).applyQuaternion(inv);
  elbow.copy(anchor).lerp(hand.position,.48);elbow.x+=sign*.10;elbow.y-=.083;
  const segment=(mesh,a,b)=>{mesh.position.copy(a);axis.copy(b).sub(a);mesh.scale.y=Math.max(.05,axis.length()/.34);mesh.quaternion.setFromUnitVectors(down,axis.normalize());};
  foreStart.copy(hand.position).add(offset.set(0,.033,.042).applyQuaternion(orientation));segment(forearm,foreStart,elbow);segment(upper,elbow,anchor);
 }
 return {root:g,anchors,hands,fingerSets,prop,update(motion,carrier){
  place(0,rightTarget.copy(rightGrip),holdQ,carrier);
  leftTarget.copy(leftGrip);if(profile.service)leftTarget.lerp(offset.fromArray(profile.service),motion.contact).add(motion.supportOffset);
  else leftTarget.y+=motion.swingPhase>0?Math.sin(Math.PI*motion.swingPhase)*.19:0;
  place(1,leftTarget,motion.supportQ,carrier);
  applyFingerMotion(fingerSets[0],motion.curl[1],motion.trigger,!profile.carry);applyFingerMotion(fingerSets[1],motion.curl[0]);
  prop.visible=motion.part>.02&&!!profile.service;if(prop.visible){prop.position.copy(leftTarget);prop.quaternion.copy(motion.supportQ);prop.scale.setScalar(.58+.42*motion.part);}
 },dispose(){g.traverse(o=>{if(o.isMesh)o.geometry.dispose();});}};
}
