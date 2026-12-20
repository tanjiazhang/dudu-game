import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const box=new T.BoxGeometry(),yAxis=new T.Vector3(0,1,0);
const standard=(color,roughness=.64,metalness=.14)=>new T.MeshStandardMaterial({color,roughness,metalness});
const lit=(color,intensity)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.58});
const flat=(color,extra={})=>new T.MeshBasicMaterial({color,...extra});

function plate(cut){
 const p=new T.Shape();p.moveTo(-.5+cut,-.5);p.lineTo(.5-cut,-.5);p.lineTo(.5,-.5+cut);p.lineTo(.5,.5-cut);p.lineTo(.5-cut,.5);p.lineTo(-.5+cut,.5);p.lineTo(-.5,.5-cut);p.lineTo(-.5,-.5+cut);p.closePath();
 return new T.ExtrudeGeometry(p,{depth:1,bevelEnabled:false}).translate(0,0,-.5);
}
const cutPlate=plate(.090),steepPlate=plate(.20);
const gradientVertex=`varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const orbitFragment=`varying vec3 v;
void main(){float r=length(v.xy);float f=sin(r*13.0)*.12+sin(r*4.4)*.18;float edge=smoothstep(20.,21.3,r)*(1.-smoothstep(25.4,27.,r));float gap=1.-.83*exp(-17.*abs(r-23.));vec3 c=mix(vec3(.19,.27,.43),vec3(.48,.46,.54),.5+f);gl_FragColor=vec4(c,edge*gap*.59);}`;
const gradientFragment=`varying vec3 v;
void main(){vec3 d=normalize(v);float up=smoothstep(-.2,.67,d.y);float band=exp(-7.0*abs(d.y-.08));float sun=pow(max(0.0,dot(d,normalize(vec3(.76,.23,-.42)))),19.0);
vec3 c=mix(vec3(.069,.087,.142),vec3(.013,.019,.056),up)+band*vec3(.13,.115,.17)+sun*vec3(.52,.29,.17);
gl_FragColor=vec4(c,1.0);}`;
const planetFragment=`varying vec3 v;
void main(){vec3 n=normalize(v);vec3 l=normalize(vec3(-.72,.52,.12));float diffuse=smoothstep(-.14,.76,dot(n,l));
float b=sin(n.y*39.0+sin(n.x*7.0)*.85+sin(n.z*5.0)*.66)*.5+.5;float broad=sin(n.y*12.0+sin(n.z*8.0)*.28)*.5+.5;
vec3 surface=mix(vec3(.21,.33,.49),vec3(.69,.65,.65),.19+.37*b+.35*broad);gl_FragColor=vec4(surface*(.18+.82*diffuse),1.0);}`;

export function buildRelayScene(root,world){
 const own=root.userData.disposable,batches=new Map(),p=new T.Vector3(),s=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(),mx=new T.Matrix4(),ax=new T.Vector3();
 const m={deck:standard(0x666e75,.83,.05),lane:standard(0x3d4b56,.75,.12),rubber:standard(0x292f39,.86,.08),shadow:standard(0x323944,.76,.2),bay:standard(0x485466,.72,.24),steel:standard(0x6d7b87,.55,.31),porcelain:standard(0xa3a4a0,.60,.22),warm:standard(0x9b7453,.69,.22),housing:standard(0x4c565f,.49,.39),glass:standard(0x263849,.43,.34),white:lit(0xffe9c8,.73),cyan:lit(0x71deec,1.03),amber:lit(0xf0ae68,.47),blue:standard(0x477d93,.6,.2),red:standard(0x9a5548,.6,.2),orbit:new T.ShaderMaterial({vertexShader:gradientVertex,fragmentShader:orbitFragment,side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false})};
 Object.values(m).forEach(a=>own.push(a));
 function add(g,mat,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  const key=mat;let list=batches.get(key);if(!list){list=[];batches.set(key,list);}
  const geo=g.index?g.toNonIndexed():g.clone();mx.compose(p.set(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),s.set(w,h,d));geo.applyMatrix4(mx);list.push(geo);
 }
 function beam(mat,a,b,w,d=w){
  const geo=box.toNonIndexed();p.fromArray(a);ax.fromArray(b).sub(p);const len=ax.length();p.addScaledVector(ax,.5);q.setFromUnitVectors(yAxis,ax.normalize());mx.compose(p,q,s.set(w,len,d));geo.applyMatrix4(mx);
  const list=batches.get(mat)??[];list.push(geo);batches.set(mat,list);
 }
 const B=(mat,...v)=>add(box,mat,...v),P=(mat,...v)=>add(cutPlate,mat,...v),H=(mat,...v)=>add(steepPlate,mat,...v);
 const frame=(geometry,material)=>{const object=new T.Mesh(geometry,material);root.add(object);return object;};
 const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;
 const shadowCtx=shadowCanvas.getContext('2d'),falloff=shadowCtx.createRadialGradient(32,32,8,32,32,32);
 falloff.addColorStop(0,'rgba(12,16,24,.56)');falloff.addColorStop(.61,'rgba(12,16,24,.27)');falloff.addColorStop(1,'rgba(12,16,24,0)');
 shadowCtx.fillStyle=falloff;shadowCtx.fillRect(0,0,64,64);
 const shadowMap=new T.CanvasTexture(shadowCanvas),groundShade=flat(0xffffff,{map:shadowMap,transparent:true,depthWrite:false});own.push(shadowMap,groundShade);
 const groundPlane=new T.PlaneGeometry();
 const sky=frame(new T.SphereGeometry(123,24,12),new T.ShaderMaterial({vertexShader:gradientVertex,fragmentShader:gradientFragment,side:T.BackSide,depthWrite:false,toneMapped:false}));own.push(sky.material);sky.renderOrder=-3;sky.name='relay-sky';
 const planet=frame(new T.SphereGeometry(18,32,16),new T.ShaderMaterial({vertexShader:gradientVertex,fragmentShader:planetFragment,toneMapped:false}));own.push(planet.material);planet.position.set(27,15,-77);planet.name='relay-planet';
 const orbit=frame(new T.RingGeometry(20,27,64),m.orbit);orbit.material.side=T.DoubleSide;orbit.position.copy(planet.position);orbit.rotation.set(1.32,.30,-.21);
 let seed=74;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const stars=[];for(let i=0;i<224;i++){const phase=rand()*Math.PI*2,y=.13+rand()*.86,r=Math.sqrt(1-y*y);stars.push(Math.cos(phase)*r*111,y*111,Math.sin(phase)*r*111);}
 const starGeo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(stars,3)),starMat=new T.PointsMaterial({color:0xaac0d6,size:1.05,sizeAttenuation:false,transparent:true,opacity:.63,depthWrite:false,fog:false,toneMapped:false});own.push(starMat);root.add(new T.Points(starGeo,starMat));

 // The pedestrian deck uses broad calm fields; brighter lines only mark decisions.
 B(m.deck,0,-.20,0,48,.40,52);
 B(m.lane,0,.008,0,10,.016,37.2);
 for(const side of [-1,1]){
  B(m.rubber,side*22.63,.011,0,2.56,.019,50.7);
  B(m.shadow,side*16.9,.010,0,7.7,.014,46);
  for(const x of [5.05,13.02,20.70])B(m.rubber,side*x,.016,0,.064,.017,45.2);
  for(const z of [-20,-13,-6,1,8,15,22]){
   B(m.shadow,side*9.03,.016,z,7.85,.011,.045);
   B(m.lane,side*16.87,.020,z,7.6,.012,.06);
  }
  for(const z of [-15.7,-8.2,8.2,15.7]){
   B(m.porcelain,side*6.12,.021,z,1.7,.012,.072);
   B(m.porcelain,side*6.94,.020,z-.59,.072,.010,1.24);
  }
  B(side>0?m.blue:m.red,0,.020,side*21.83,7.8,.017,6.55);
  for(const x of [-3.7,3.7])B(m.porcelain,x,.034,side*21.8,.12,.013,5.7);
  for(let i=0;i<6;i++)B(m.warm,(i-2.5)*.38,.027,side*17.66,.23,.018,.24,0,side*.57);
 }

 for(const b of world.parts){
  const {art,x,y,z,w,h,d}=b;if(!art)continue;
  if(['corePlinth','module','console','gatePost'].includes(art))add(groundPlane,groundShade,x,.039,z,w+.7,d+.75,1,-Math.PI/2);
  if(art==='corePlinth'){
   P(m.housing,x,y,z,w,h,d);B(m.rubber,x,.57,z,w*.87,.065,d*.87);
   for(const side of [-1,1]){
    B(m.amber,0,.61,side*2.795,4.62,.055,.038);
    B(m.warm,side*3.55,.36,0,.06,.24,3.6);
   }
  }else if(art==='coreBlock'){
   P(m.steel,x,y,z,w,h,d);B(m.housing,x,2.12,z,w*.89,.11,d*.8);
   for(const side of [-1,1]){
    P(m.shadow,0,1.41,side*2.12,3.65,.91,.06);P(m.porcelain,0,1.41,side*2.16,3.42,.72,.075);
    B(m.lane,0,1.38,side*2.21,1.56,.21,.035);
    for(const u of [-1.58,1.58])B(m.cyan,u,1.4,side*2.213,.064,.18,.025);
   }
  }else if(art==='module'||art==='console'){
   const tall=art==='module',coat=tall?m.porcelain:m.steel;
   P(m.shadow,x,y,z,w,h,d);
   P(coat,x,y+.05,z,w*1.006,h*.83,d*1.006);
   B(m.rubber,x,.14,z,w*.98,.17,d*1.014);
   for(const side of [-1,1]){
    P(m.housing,x,y-.06,z+side*d*.505,w*.74,h*.61,.068);
    B(tall?m.bay:m.glass,x,y+(tall?.02:.10),z+side*(d*.505+.051),w*.61,h*.27,.043);
    for(let k=0;k<3;k++)B(m.shadow,x+(k-1)*w*.18,y-h*.16,z+side*(d*.505+.055),w*.097,.059,.028);
    if(tall)B(m.warm,x,y+h*.33,z+side*d*.51,w*.77,.12,.048);
    else B(m.porcelain,x,y+h*.264,z+side*d*.506,w*.60,.058,.052);
   }
   for(const side of [-1,1]){
    P(m.housing,x+side*w*.507,y-.03,z,d*.72,h*.64,.09,0,side*Math.PI/2);
    B(m.bay,x+side*w*.532,y+.03,z,.065,h*.35,d*.61);
    for(let k=-2;k<=2;k++)B(m.shadow,x+side*w*.549,y-h*.11,z+k*d*.095,.04,.045,d*.061);
    if(tall)B(m.warm,x+side*w*.55,y+h*.25,z,.036,.115,d*.56);
   }
   if(!tall){P(m.housing,x,h-.02,z,w*.90,.106,d*.79);B(m.glass,x,h+.038,z,w*.56,.027,d*.46);}
  }else if(art==='gatePost'){
   H(m.steel,x,y,z,w,h,d);P(m.porcelain,x,y+.13,z,w*.82,h*.82,d*1.025);
   const inside=x-Math.sign(x)*w*.38;
   B(m.housing,inside,y,z,w*.20,h*.76,d*1.06);
   for(const side of [-1,1])B(m.white,inside,y+.22,z+side*d*.543,.075,h*.57,.044);
  }else if(art==='gateHeader'){
   const side=Math.sign(z);P(m.porcelain,x,y,z,w,h,d);B(m.shadow,x,y-.24,z,w*.82,.12,d*1.035);
   B(m.white,x,y-h*.48,z,w*.8,.041,d*.48);
   for(const x of [-1,1])beam(m.steel,[x*4.49,4.51,z],[x*5.69,3.04,z],.44,.97);
   for(const x of [-2.6,2.6])B(m.warm,x,y+.22,z+side*(d/2+.017),.87,.095,.04);
  }else if(art==='canopy'){
   const side=Math.sign(x);P(m.shadow,x,y,z,w,h,d);
   B(m.warm,side*18.01,y-.07,z,.16,.23,3.75);B(m.white,x,y-.15,z,3.5,.06,.16);
  }else if(art==='endWall'){
   const side=Math.sign(z);B(m.bay,0,1.87,z,w,3.74,d);
   B(m.housing,0,6.75,z,w,.9,d);
   for(let j=-3;j<=3;j++){
    const x=j*6.9;P(m.steel,x,2.15,z-side*.40,6.52,3.15,.38);
    P(j===0?(side>0?m.blue:m.red):m.shadow,x,1.91,z-side*.619,5.70,2.24,.12);
    B(m.porcelain,x,3.22,z-side*.69,4.84,.19,.075);
    if(j!==0)for(let k=-2;k<=2;k++)B(m.rubber,x+k*.43,1.14,z-side*.695,.23,.48,.10);
    B(m.housing,x-3.45,4.86,z,.55,5.1,1.02);
   }
  }else if(art==='gallery'){
   const side=Math.sign(x);B(m.bay,x,1.34,z,w,2.68,d);
   B(m.housing,x,6.36,z,.94,1.44,d);
   for(const at of [-22,-14,-6,2,10,18,25]){
    P(m.porcelain,x-side*.43,1.84,at,5.96,2.45,.21,0,-side*Math.PI/2);
    P(m.housing,x-side*.61,1.22,at,5.62,.86,.19,0,-side*Math.PI/2);
    B(m.steel,x-side*.13,3.10,at-3.65,.72,6.22,.45);
    beam(m.housing,[x-side*.30,2.6,at+2.6],[x-side*.30,5.6,at+3.31],.30,.36);
    if(Math.abs(at)<22)B(m.white,x-side*.91,4.4,at,.094,.082,2.9);
    if(side<0&&Math.abs(at)<20){
     P(m.shadow,x+.39,4.40,at-.32,5.42,2.28,.27,0,Math.PI/2);
     for(let fin=0;fin<5;fin++)B(m.housing,x+.59,3.68+fin*.35,at-.32,.17,.106,4.67);
     B(m.amber,x+.69,5.29,at-.32,.049,.063,1.98);
    }else if(side>0&&Math.abs(at)<20){
     B(m.steel,x-.50,3.24,at-.32,.43,.18,5.35);
     B(m.bay,x-.73,3.33,at-.32,.088,.072,4.72);
    }
   }
  }
 }

 // The relay antenna, its load-bearing cradle and a sparse equipment layer.
 for(const side of [-1,1]){
  beam(m.porcelain,[side*2.99,1.73,.81],[side*2.20,3.65,.18],.43,.82);
  beam(m.porcelain,[side*2.99,1.73,-.81],[side*2.20,3.65,-.18],.43,.82);
  beam(m.housing,[side*2.45,2.04,-.54],[side*2.52,3.78,0],.37,.52);
  for(const z of [-12,12]){
   beam(m.steel,[side*23.0,6.3,z],[side*12.0,8.25,z],.42,.45);
   beam(m.housing,[side*23,8.65,z],[side*12.0,8.25,z],.29,.36);
   beam(m.housing,[side*18.5,7.1,z],[side*19,8.49,z],.18,.25);
   B(m.white,side*13.72,7.91,z,.98,.052,.20);
  }
 }
 const segments=40,cy=5.55,rad=3.40;
 for(let i=0;i<segments;i++){
  const a=i*Math.PI*2/segments,cs=Math.cos(a),sn=Math.sin(a),tw=Math.PI/segments;
  H(i%10<7?m.porcelain:m.steel,cs*rad,cy+sn*rad,0,.69,2*rad*Math.tan(tw)*.978,1.13,0,0,a);
  B(m.housing,cs*(rad-.24),cy+sn*(rad-.24),0,.178,2*(rad-.24)*Math.tan(tw)*1.01,1.19,0,0,a);
  for(const side of [-1,1]){
   B(i%10===0?m.warm:m.shadow,cs*(rad+.11),cy+sn*(rad+.11),side*.561,.22,2*(rad+.11)*Math.tan(tw)*.89,.074,0,0,a);
   if(i%10!==0)B(m.cyan,cs*(rad-.163),cy+sn*(rad-.163),side*.593,.061,2*(rad-.16)*Math.tan(tw)*.93,.052,0,0,a);
  }
 }
 const yoke=frame(new T.TorusGeometry(1.40,.052,7,36),m.warm);yoke.position.y=cy;yoke.rotation.set(.38,.47,-.18);
 const rotor=new T.Group();rotor.name='relay-rotor';rotor.position.y=cy;root.add(rotor);
 const spin=new T.Mesh(new T.TorusGeometry(1.06,.038,6,32),m.cyan),hub=new T.Mesh(new T.OctahedronGeometry(1),m.steel),signal=new T.Mesh(new T.OctahedronGeometry(.41),m.white);
 spin.rotation.set(.32,1.06,.41);hub.scale.set(.53,1.06,.53);signal.scale.set(1.13,.65,1.12);rotor.add(spin,hub,signal);

 function placard(x,y,z,angle,w,h,label,sub,tint){
  const c=document.createElement('canvas');c.width=512;c.height=192;const ctx=c.getContext('2d');
  ctx.fillStyle='#1c2633';ctx.fillRect(0,0,512,192);ctx.fillStyle=tint;ctx.fillRect(0,0,512,9);
  ctx.fillStyle='#344756';ctx.fillRect(25,146,462,2);ctx.fillStyle='#ecede6';ctx.font='bold 78px monospace';ctx.fillText(label,24,114);
  ctx.fillStyle='#c9d3d3';ctx.font='bold 23px monospace';ctx.fillText(sub,26,174);ctx.fillStyle=tint;ctx.fillRect(448,156,36,14);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;const material=flat(0xffffff,{map});own.push(map,material);
  const surface=frame(new T.PlaneGeometry(w,h),material);surface.position.set(x,y,z);surface.rotation.y=angle;
 }
 for(const side of [-1,1]){
  const a=side>0?0:Math.PI,tint=side>0?'#80d0e7':'#e18673';
  placard(0,4.63,side*17.50,a,3.10,.57,'R-07','RELAY ARRAY',tint);
  placard(0,2.37,side*25.65,-a+Math.PI,4.22,1.51,side>0?'A / 01':'B / 02','AIRLOCK',tint);
  placard(0,1.65,side*2.24,a,2.3,.31,'R-07','SIGNAL CONTROL','#b6b69e');
  placard(side*-6.85,1.54,side*8.94,a,1.48,.54,'S-03','COOLANT','#c39b6d');
  placard(side*23.55,2.01,side*10,-side*Math.PI/2,3.18,1.09,side>0?'E / 01':'W / 02',side>0?'OBSERVATION':'SERVICE','#c39b6d');
 }
 groundPlane.dispose();
 for(const [material,list] of batches){
  const geometry=mergeGeometries(list);for(const g of list)g.dispose();geometry.computeBoundingSphere();const object=frame(geometry,material);object.receiveShadow=true;
 }
 return {tick(time,low){rotor.rotation.y=low?.28:time*.36;rotor.rotation.z=low?.15:.15+Math.sin(time*.57)*.15;}};
}
