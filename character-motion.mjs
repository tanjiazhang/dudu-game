import {Euler,Group,Matrix4,Quaternion,Vector3} from 'three';

const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
export const RIG_VERSION=1;
export const EQUIPMENT_MOTION=Object.freeze([
 Object.freeze({main:[0,-.085,.035],support:[-.047,-.117,.04],service:[0,-.203,.04],carry:false}),
 Object.freeze({main:[0,-.09,.02],support:[-.048,-.049,-.171],service:[0,-.088,-.127],carry:false}),
 Object.freeze({main:[0,0,.02],support:null,service:null,carry:true})
]);
export const VIEW_EQUIPMENT_MOTION=Object.freeze([
 Object.freeze({...EQUIPMENT_MOTION[0],main:[0,-.172,.055],support:[-.077,-.153,.062],service:[0,-.252,.055]}),
 Object.freeze({...EQUIPMENT_MOTION[1],main:[0,-.17,.047],support:[-.058,-.07,-.29],service:[0,-.115,-.19]}),
 Object.freeze({...EQUIPMENT_MOTION[2],main:[0,-.039,.079]})
]);

// Phase, carrier pitch/yaw/roll, hand offset, finger closure, service contact, part visibility.
const reloadKeys=[
 [0,0,0,0,0,0,0,.88,0,0], [.13,-.16,-.12,.36,-.055,-.065,.069,.01,0,0],
 [.26,-.29,-.20,.67,0,0,0,.74,1,0], [.39,-.30,-.195,.65,-.064,-.145,.091,.95,1,1],
 [.51,-.27,-.17,.53,-.142,-.175,.129,.92,1,.25], [.61,-.25,-.16,.49,-.097,-.113,.077,.91,1,1],
 [.75,-.25,-.16,.47,0,0,0,.89,1,1], [.84,-.18,-.10,.31,-.016,.028,-.039,.09,.53,0],
 [1,0,0,0,0,0,0,.88,0,0]
];
// Phase, normalized wrist translation, wrist pitch/yaw/roll and free-hand counterbalance.
const swingKeys=[
 [0,0,0,0,0,0,0,0], [.17,.135,.185,.10,-.90,.50,-.73,.6],
 [.39,-.19,.14,-.19,.34,-1.27,.61,1], [.61,-.225,-.025,-.095,.57,-.92,.68,.8],
 [.82,-.08,-.035,.055,.27,-.34,.25,.29], [1,0,0,0,0,0,0,0]
];
function sampleKeys(keys,t,out){let i=1;while(i<keys.length-1&&t>keys[i][0])i++;const a=keys[i-1],b=keys[i],u=smooth((t-a[0])/(b[0]-a[0]));for(let j=1;j<a.length;j++)out[j-1]=mix(a[j],b[j],u);return out;}
const vector=()=>new Vector3(), quat=()=>new Quaternion();
export function createMotionPose(){return {carrier:vector(),carrierQ:quat(),supportQ:quat(),supportOffset:vector(),spine:vector(),head:vector(),arms:[vector(),vector()],forearms:[vector(),vector()],palms:[vector(),vector()],legs:[vector(),vector()],knees:[vector(),vector()],feet:[vector(),vector()],curl:[0,0],trigger:0,contact:0,part:0,stance:'stand',action:'idle',swingPhase:0,keys:[],slash:[]};}
export function sampleCharacterMotion(p,out=createMotionPose()){
 const move=clamp(p.strength||0),g=p.gait??0,t=p.t||0,phase=p.phase||0,beat=Math.sin(g),breathe=Math.sin(t*3.1+phase),run=clamp(p.run??(move-.58)*2.4),side=clamp(p.moveX||0,-1,1),back=p.moveZ<-.2?-1:1;
 const pitch=clamp(p.pitch||0,-.8,.84),wind=clamp(p.wind||0),hit=clamp(p.stagger||0),shoot=clamp(p.kick??p.shoot??0,0,1.35),swing=clamp(p.swing||0),reload=clamp(p.reload||0),rp=clamp(p.rp||0),swap=clamp(p.swap||0);
 const low=!!p.low,crawl=!!p.crawl,slide=!!p.slide,crouch=!!p.crouch,air=!!p.airborne||p.hop>.16,armed=p.wid>=0,blade=p.wid===2,dir=p.dir<0?-1:1;
 const snap=slide?.7:low?.85:0;
 out.stance=low?'prone':slide?'slide':air?'air':crouch?'crouch':'stand';
 out.action=swap>.04?'equip':reload>.035?'reload':swing>0?'swing':wind>.15?`cast:${p.castStyle??'raise'}`:shoot>.08?'fire':hit>.1?'hit':move>.1?(run>.45?'run':'walk'):'idle';
 out.spine.set(-.035*breathe+.09*move+.12*hit-.13*wind,beat*move*(.13+.15*run)-dir*.09*swing,side*.10+beat*move*.045+hit*.10);
 out.head.set((low?-.78:slide?-.49:crawl?-.28:crouch?-.16:0)+pitch*.36+.05*hit-.07*wind,Math.sin(t*1.6+phase)*.075-.13*beat*move,-beat*move*.026-hit*.055);
 for(let i=0;i<2;i++){
  const s=i?1:-1,u=Math.sin(g+(i?0:Math.PI)),lift=Math.max(0,-u),stride=(.40+run*.53)*move*back;
  out.legs[i].set(slide?(i?-.66:-.36):low?.11*s:air?(i?-.65:-.26):u*stride-.16*Number(crouch),side*.15*move,s*(.028+.064*move));
  out.knees[i].set(slide?.65:low?.31:air?(i?1.12:.66):.07+lift*(.59+run*.53)*move+(crouch?.49:0),0,0);
  out.feet[i].set(-out.knees[i].x*.48-out.legs[i].x*.34,side*.10,0);
  out.arms[i].set(-u*(.34+run*.30)*move+(slide?-.85:low?-.40:crawl?-.42:0)+hit*.25,side*.11,s*(.08+move*.12+snap*.13));
  out.forearms[i].set(-.11-lift*(.29+.46*run)*move-(low?.42:0),s*.08,0);
  out.palms[i].set(.12+beat*.09*move,0,s*.095);out.curl[i]=.28+lift*.19*move;
 }
 if(!armed){
  const action=p.castStyle??'raise',reach=smooth(wind/.68);
  if(action==='guard'){out.arms[0].x-=reach*1.10;out.forearms[0].x-=reach*1.04;out.palms[0].z-=reach*.47;}
  else if(action==='tool'){out.arms[1].x-=reach*1.05;out.forearms[1].x-=reach*.54;out.palms[1].x+=reach*.30;}
  else {out.arms[0].x-=reach*.67;out.arms[1].x-=reach*1.44;out.forearms[0].x-=reach*.65;out.forearms[1].x-=reach*.78;out.palms[1].z+=reach*.44;out.curl[1]*=1-reach*.9;}
  out.arms[1].x-=shoot*.64;out.forearms[1].x-=shoot*.38;out.palms[1].x-=shoot*.27;
 }
 const r=sampleKeys(reloadKeys,rp,out.keys),k=sampleKeys(swingKeys,1-swing,out.slash),ads=clamp(p.ads||0),armSway=move*(1-ads*.79),sprint=run*(1-ads)*.8;
 out.carrier.set(blade?.22:mix(.177,.117,ads),blade?.957:mix(1.112,1.194,ads),blade?-.255:p.wid===1?-.181:-.246);
 const reloadDrop=reload*(.105*Math.sin(Math.PI*rp));
 out.carrier.x+=beat*.032*armSway+side*.029+dir*k[0];out.carrier.y+=breathe*.009+Math.cos(g*2)*.03*armSway-.17*sprint-reloadDrop-.27*swap+k[1];
 out.carrier.z+=shoot*(p.wid===1?.098:.07)+.052*swap+k[2];
 const rx=(armed?pitch:0)+shoot*.18-.27*sprint+r[0]*reload-swap*.63+k[3],ry=side*.04+r[1]*reload+dir*k[4],rz=beat*.066*armSway+r[2]*reload+swap*.59+dir*k[5];
 if(p.view){out.carrier.set(mix(.334,.024,ads)+beat*.021*armSway+dir*k[0]*1.34,mix(-.272,-.223,ads)+breathe*.012+Math.cos(g*2)*.026*armSway-.12*sprint-reloadDrop*.72-.25*swap+k[1]*1.25,-.558+shoot*.098+.035*swap+k[2]);}
 out.carrierQ.setFromEuler(euler.set(rx,ry-(p.view&&blade?.16:0),rz-(p.view&&blade?.37:0),'YXZ'));
 out.supportQ.setFromEuler(euler.set(-.53+.73*reload*r[7],.27-reload*.55*r[7],.34+reload*.71*r[7],'YXZ'));
 out.supportOffset.set(r[3]*reload,r[4]*reload,r[5]*reload);
 out.contact=reload*r[7];out.part=reload*r[8];out.swingPhase=swing?1-swing:0;
 if(armed){out.curl[1]=blade?.98:.93;out.curl[0]=blade?.23+k[6]*.32:mix(.87,r[6],reload);out.trigger=blade?0:clamp(shoot*1.45);}
 if(blade){out.arms[0].x-=k[6]*.57;out.forearms[0].x-=k[6]*.66;out.palms[0].z-=k[6]*.65;}
 return out;
}
const euler=new Euler(), axisX=new Vector3(1,0,0), fingerQ=new Quaternion();
export function bindFingers(fingers=[]){return fingers.map(f=>({name:f.name,segments:f.segments.map(n=>({node:n,rest:n.quaternion.clone(),axis:(f.axis??axisX).clone(),sign:f.sign??1}))}));}
export function applyFingerMotion(fingers,curl,trigger=0,armed=false){for(const f of fingers){const amount=f.name==='index'&&armed?mix(.33,curl,trigger):f.name==='thumb'?curl*.76:curl;for(const [k,s] of f.segments.entries())s.node.quaternion.copy(s.rest).multiply(fingerQ.setFromAxisAngle(s.axis,(k?.98:.91)*amount*s.sign));}}

// All joint deltas and IK targets live in the rig's +X right, +Y up, -Z forward space.
export function createHumanoidRig(root,{body=null,head=null,arms=[],legs=[],height=1.73}={}){
 const inverse=new Matrix4(),matrix=new Matrix4(),pos=vector(),zero=vector(),scale=vector(),a=vector(),b=vector(),c=vector(),d=vector(),pole=vector(),goal=vector(),aux=vector(),mainQ=quat(),auxQ=quat(),tempQ=quat(),rot=quat(),parent=quat(),want=quat();
 const targets={main:vector(),support:vector()},supportPose=quat(),bindCenter=vector(),rightOrigin=vector(),leftOrigin=vector(),rightWrist=vector(),leftWrist=vector(),handGap=vector(),shift=vector(),carryPosition=vector(),reachData=vector(),bends=[new Vector3(-.85,-.70,.31),new Vector3(.85,-.70,.31)],state=createMotionPose();
 const rootPosition=node=>{node.updateWorldMatrix(true,false);return pos.setFromMatrixPosition(node.matrixWorld).applyMatrix4(inverse);};
 const rootRotation=(node,out)=>{if(!node||node===root)return out.identity();node.updateWorldMatrix(true,false);matrix.multiplyMatrices(inverse,node.matrixWorld).decompose(zero,out,scale);return out;};
 const setQ=(node,value)=>node.quaternion.copy(rootRotation(node.parent,parent).invert()).multiply(value).normalize();
 root.updateWorldMatrix(true,false);inverse.copy(root.matrixWorld).invert();
 const joint=node=>node?{node,rest:node.quaternion.clone(),basis:rootRotation(node,quat())}:null;
 const bind=(chain,i)=>{if(!chain?.upper)return null;const {upper,lower=null,end=null,slot=end,fingers=[]}=chain;
  const grip=slot??end,base=joint(upper);return {upper:base,lower:joint(lower),end:joint(end),slot:grip,hasIK:!!grip&&!!end,handBasis:chain.handBasis?.clone?.()??rootRotation(end,quat()),socketBasis:chain.socketBasis?.clone?.()??rootRotation(grip,quat()),fingers:bindFingers(fingers),side:i};};
 const arm=[bind(arms[0],0),bind(arms[1],1)],leg=[bind(legs[0],0),bind(legs[1],1)],torso=joint(body),skull=joint(head);
 const mount=new Group();mount.name='equipment_mount';(arm[1]?.slot??root).add(mount);
 const capabilities={arm:arm.map(Boolean),elbow:arm.map(x=>!!x?.lower),wrist:arm.map(x=>!!x?.end),fingers:arm.map(x=>x?.fingers.length??0),support:!!arm[0]?.hasIK,legs:leg.map(Boolean)};
 const factor=clamp(height/1.73,.45,1.65);
 const shoulder=arm[1]?.upper.node??arm[0]?.upper.node;
 if(shoulder){bindCenter.copy(rootPosition(shoulder));if(arm[0]&&arm[1])bindCenter.lerp(rootPosition(arm[0].upper.node),.5);bindCenter.x=0;}
 const fk=(j,r)=>{if(j)j.node.quaternion.copy(j.rest).multiply(tempQ.copy(j.basis).invert().multiply(rot.setFromEuler(euler.set(r.x,r.y,r.z,'YXZ'))).multiply(j.basis));};
 function turn(node,tip,direction){
  a.copy(rootPosition(node));b.copy(rootPosition(tip)).sub(a).normalize();if(direction.lengthSq()<1e-8||b.lengthSq()<1e-8)return;
  rootRotation(node,tempQ);want.setFromUnitVectors(b,direction.normalize()).multiply(tempQ);setQ(node,want);
 }
 function wristTarget(x,target,gripQ,out,handQ){
  handQ.copy(gripQ).multiply(tempQ.copy(x.socketBasis).invert()).multiply(x.handBasis);
  a.copy(rootPosition(x.end.node));b.copy(rootPosition(x.slot)).sub(a);rootRotation(x.end.node,tempQ).invert();b.applyQuaternion(tempQ).applyQuaternion(handQ);
  return out.copy(target).sub(b);
 }
 function reachOf(x,origin){
  origin.copy(rootPosition(x.upper.node));a.copy(rootPosition(x.lower.node));b.copy(rootPosition(x.end.node));
  return Math.max(0,origin.distanceTo(a)+a.distanceTo(b)-.012);
 }
 function driveHand(x,target,gripQ){
  if(!x?.hasIK)return;const {upper,lower,end,side}=x,u=upper.node,e=end.node,l=lower?.node,handQ=side?mainQ:auxQ;
  wristTarget(x,target,gripQ,goal,handQ);a.copy(rootPosition(u));
  if(!l){d.copy(goal).sub(a);turn(u,e,d);setQ(e,handQ);return;}
  b.copy(rootPosition(l));c.copy(rootPosition(e));const la=a.distanceTo(b),lb=b.distanceTo(c);if(la<.001||lb<.001)return;
  d.copy(goal).sub(a);const length=d.length();if(length<1e-6)d.set(0,-1,0);else d.multiplyScalar(1/length);
  const gap=Math.min(.005,Math.min(la,lb)*.25),reach=clamp(length,Math.abs(la-lb)+gap,la+lb-gap),xAlong=(la*la-lb*lb+reach*reach)/(2*reach);
  pole.copy(bends[side]).addScaledVector(d,-bends[side].dot(d));if(pole.lengthSq()<1e-5)pole.set(0,0,1).addScaledVector(d,-d.z);pole.normalize();
  c.copy(d).multiplyScalar(xAlong).addScaledVector(pole,Math.sqrt(Math.max(0,la*la-xAlong*xAlong)));
  aux.copy(d).multiplyScalar(reach).sub(c);turn(u,l,c);turn(l,e,aux);setQ(e,handQ);
 }
 return {mount,capabilities,targets,motion:state,apply(p,weapon,profile=EQUIPMENT_MOTION[p.wid]??EQUIPMENT_MOTION[0]){
  const s=sampleCharacterMotion(p,state);root.updateWorldMatrix(true,false);inverse.copy(root.matrixWorld).invert();
  fk(torso,s.spine);fk(skull,s.head);
  for(let i=0;i<2;i++){const l=leg[i],h=arm[i];if(l){fk(l.upper,s.legs[i]);fk(l.lower,s.knees[i]);fk(l.end,s.feet[i]);}if(h){fk(h.upper,s.arms[i]);fk(h.lower,s.forearms[i]);fk(h.end,s.palms[i]);}}
  if(weapon){
   carryPosition.copy(s.carrier).multiplyScalar(factor);
   if(shoulder)carryPosition.y+=bindCenter.y-1.219*factor;
   const l=arm[0],r=arm[1],twoHands=!!profile.support;
   if(twoHands){
    handGap.fromArray(profile.support).lerp(b.fromArray(profile.service??profile.support),s.contact).sub(b.fromArray(profile.main)).add(s.supportOffset).applyQuaternion(s.carrierQ);
    supportPose.copy(s.carrierQ).multiply(s.supportQ);
    if(l?.lower&&l.hasIK&&r?.lower&&r.hasIK){
     reachData.set(reachOf(r,rightOrigin),reachOf(l,leftOrigin),0);
     for(let i=0;i<3;i++){
      wristTarget(r,carryPosition,s.carrierQ,rightWrist,mainQ);leftWrist.copy(carryPosition).add(handGap);wristTarget(l,leftWrist,supportPose,leftWrist,auxQ);
      shift.copy(leftWrist).sub(leftOrigin);const ld=shift.length();if(ld>reachData.y)carryPosition.addScaledVector(shift,reachData.y/ld-1);
      rightWrist.add(shift.multiplyScalar(ld>reachData.y?reachData.y/ld-1:0));shift.copy(rightWrist).sub(rightOrigin);const rd=shift.length();if(rd>reachData.x)carryPosition.addScaledVector(shift,reachData.x/rd-1);
     }
    }
   }
   targets.main.copy(carryPosition);driveHand(r,targets.main,s.carrierQ);
   const slot=arm[1]?.slot;if(slot){mount.position.set(0,0,0);setQ(mount,s.carrierQ);slot.updateWorldMatrix(true,false);matrix.multiplyMatrices(inverse,slot.matrixWorld).decompose(zero,rot,scale);mount.scale.set(1/scale.x,1/scale.y,1/scale.z);}
   else {mount.position.copy(targets.main);mount.quaternion.copy(s.carrierQ);}
   if(weapon.parent!==mount)mount.add(weapon);weapon.position.fromArray(profile.main).negate();weapon.quaternion.identity();
   if(profile.support){
    targets.support.copy(handGap).add(rootPosition(mount));driveHand(l,targets.support,supportPose);
   }
  }
  applyFingerMotion(arm[0]?.fingers??[],s.curl[0]);applyFingerMotion(arm[1]?.fingers??[],s.curl[1],s.trigger,!!weapon&&!profile.carry);return s;
 }};
}
