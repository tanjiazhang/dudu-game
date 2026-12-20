// 49 关结构蓝图总表与只读校验：只 import 五个纯数据模块，顶层不依赖 DOM/window。
// 第 1 关沿用 legacy 骨架，故 BLUEPRINTS[0] 固定为 null，1..49 依次对应 A/B/C/D/E 五组。
import {BLUEPRINTS_A} from './blueprints-a.mjs';
import {BLUEPRINTS_B} from './blueprints-b.mjs';
import {BLUEPRINTS_C} from './blueprints-c.mjs';
import {BLUEPRINTS_D} from './blueprints-d.mjs';
import {BLUEPRINTS_E} from './blueprints-e.mjs';

export const BLUEPRINT_COUNT=49;
const ENTRIES=[...BLUEPRINTS_A,...BLUEPRINTS_B,...BLUEPRINTS_C,...BLUEPRINTS_D,...BLUEPRINTS_E];
export const BLUEPRINTS=[null,...Array.from({length:BLUEPRINT_COUNT},(_,i)=>ENTRIES[i]??null)];
export function blueprintOf(index){return BLUEPRINTS[index]??null;}

const SITES=['indoor','outdoor','road','arena'];
const SHAPES=['rect','square','long','cross','atrium'];
const EPS=1e-6;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const isEmpty=v=>v==null||(Array.isArray(v)&&v.length===0);
// 坐标容器允许 [x,z,...] 元组或 {x,z,...} 对象，兼容蓝图数据的两种写法。
function xzOf(p){
 if(Array.isArray(p))return finite(p[0])&&finite(p[1])?[p[0],p[1]]:null;
 if(p&&typeof p==='object')return finite(p.x)&&finite(p.z)?[p.x,p.z]:null;
 return null;
}
// pads 为 {name:[x,f,z]} 映射或数组，统一成 [标签,值] 列表；楼层在中位（world.mjs 的 p(id,x,f,z) 约定）。
function padList(pads){
 if(Array.isArray(pads))return pads.map((v,j)=>[j,v]);
 if(pads&&typeof pads==='object')return Object.entries(pads);
 return null;
}
function padXZ(pd){
 if(Array.isArray(pd)){
  if(pd.length>=3&&finite(pd[0])&&finite(pd[2]))return [pd[0],pd[2]];
  return finite(pd[0])&&finite(pd[1])?[pd[0],pd[1]]:null;
 }
 return xzOf(pd);
}
// 房屋包围盒：中心 x/z 加整尺寸 w/d（兼容 width/depth/sx/sz 与 [x,z,w,d,levels] 元组）。
function houseBox(h){
 let x,z,w,d;
 if(Array.isArray(h))[x,z,w,d]=h;
 else if(h&&typeof h==='object'){x=h.x;z=h.z;w=h.w??h.width??h.sx;d=h.d??h.depth??h.sz;}
 else return null;
 if(!finite(x)||!finite(z)||!finite(w)||!finite(d)||w<=0||d<=0)return null;
 return {x,z,w,d};
}
const houseLevels=h=>Array.isArray(h)?h[4]:h?.levels;
const inField=(v,limit)=>finite(v)&&v>=-limit-EPS&&v<=limit+EPS;

// 逐项只读校验，不修改蓝图对象，也不在模块加载时执行或抛异常。
export function validateBlueprints(){
 const errors=[];
 const tag=(i,key)=>`#${i}[${typeof key==='string'&&key?key:'?'}]`;
 const fail=(i,key,msg)=>errors.push(`${tag(i,key)} ${msg}`);
 if(BLUEPRINTS.length!==BLUEPRINT_COUNT+1)errors.push(`BLUEPRINTS 长度应为 ${BLUEPRINT_COUNT+1}，实际 ${BLUEPRINTS.length}`);
 if(BLUEPRINTS[0]!==null)errors.push('BLUEPRINTS[0] 必须为 null（第 1 关 legacy 骨架）');
 const keys=new Map();
 for(let i=1;i<=BLUEPRINT_COUNT;i++){
  const bp=BLUEPRINTS[i];
  if(!bp||typeof bp!=='object'||Array.isArray(bp)){fail(i,null,'蓝图缺失或不是对象');continue;}
  const key=bp.key;
  // 1. key 唯一
  if(typeof key!=='string'||!key)fail(i,key,'key 缺失或不是非空字符串');
  else if(keys.has(key))fail(i,key,`key 与 #${keys.get(key)} 重复`);
  else keys.set(key,i);
  if(Number.isInteger(bp.index)&&bp.index!==i)fail(i,key,`index 应为 ${i}，实际 ${bp.index}`);
  const {site,shape,levels,hx,hz,main,houses}=bp;
  // 2. 枚举与层数范围
  if(!SITES.includes(site))fail(i,key,`site 非法：${site}`);
  if(!SHAPES.includes(shape))fail(i,key,`shape 非法：${shape}`);
  const levelsOk=Number.isInteger(levels)&&levels>=1&&levels<=4;
  if(!levelsOk)fail(i,key,`levels 必须为 1..4 整数，实际 ${levels}`);
  const hxOk=finite(hx)&&hx>0, hzOk=finite(hz)&&hz>0;
  if(!hxOk)fail(i,key,`hx 必须为正数，实际 ${hx}`);
  if(!hzOk)fail(i,key,`hz 必须为正数，实际 ${hz}`);
  // 3. indoor 与 houses/main 互斥
  const indoor=site==='indoor';
  if(indoor){
   if(!isEmpty(houses))fail(i,key,'site=indoor 时 houses 必须为空');
   if(!main||typeof main!=='object')fail(i,key,'site=indoor 时 main 必须非空');
  }else{
   if(main!==null&&main!==undefined)fail(i,key,'非 indoor 时 main 必须为 null');
   if(!Array.isArray(houses))fail(i,key,'非 indoor 时 houses 必须是数组');
  }
  // 4. levels 与主楼/房屋群一致
  const list=Array.isArray(houses)?houses:[];
  const expected=main?main.levels:Math.max(1,...list.map(houseLevels));
  if(!finite(expected)||levels!==expected)fail(i,key,`levels(${levels}) 应等于 ${main?'main.levels':'max(1,...houses.levels)'}(${expected})`);
  // 5. 房屋层数、边界与互不重叠
  const boxes=[];
  if(!indoor&&Array.isArray(houses)){
   const bx=hxOk?hx-3:0, bz=hzOk?hz-3:0;
   for(let j=0;j<houses.length;j++){
    const h=houses[j],lv=houseLevels(h),box=houseBox(h);
    if(lv!==1&&lv!==2)fail(i,key,`houses[${j}].levels 必须为 1 或 2，实际 ${lv}`);
    if(!box){fail(i,key,`houses[${j}] 坐标/尺寸缺失或非法`);continue;}
    if(!inField(box.x,bx)||!inField(box.z,bz))fail(i,key,`houses[${j}] 中心坐标超出 ±${bx}/±${bz}`);
    if(Math.abs(box.x)+box.w/2>bx+EPS||Math.abs(box.z)+box.d/2>bz+EPS)
     fail(i,key,`houses[${j}] 包围盒（坐标+尺寸）超出 ±${bx}/±${bz}`);
    boxes.push({j,box});
   }
   for(let a=0;a<boxes.length;a++)for(let b=a+1;b<boxes.length;b++){
    const u=boxes[a].box,v=boxes[b].box;
    if(Math.abs(u.x-v.x)+EPS<(u.w+v.w)/2&&Math.abs(u.z-v.z)+EPS<(u.d+v.d)/2)
     fail(i,key,`houses[${boxes[a].j}] 与 houses[${boxes[b].j}] 重叠`);
   }
  }
  // 6. spawn/exit/pads 坐标在场地内；exit[2] 在 0..levels-1；road 类型 hx<hz
  if(hxOk&&hzOk){
   const spawn=xzOf(bp.spawn),exit=xzOf(bp.exit);
   if(!spawn)fail(i,key,'spawn 坐标缺失或非法');
   else if(!inField(spawn[0],hx)||!inField(spawn[1],hz))fail(i,key,`spawn(${spawn}) 超出 ±${hx}/±${hz}`);
   if(!exit)fail(i,key,'exit 坐标缺失或非法');
   else if(!inField(exit[0],hx)||!inField(exit[1],hz))fail(i,key,`exit(${exit}) 超出 ±${hx}/±${hz}`);
   const pads=padList(bp.pads);
   if(!pads)fail(i,key,'pads 必须是数组或对象集合');
   else pads.forEach(([label,pd])=>{
    if(pd===null||typeof pd!=='object')return;
    const c=padXZ(pd);
    if(!c)fail(i,key,`pads.${label} 坐标缺失或非法`);
    else if(!inField(c[0],hx)||!inField(c[1],hz))fail(i,key,`pads.${label}(${c}) 超出 ±${hx}/±${hz}`);
   });
  }
  const ef=Array.isArray(bp.exit)?bp.exit[2]:(bp.exit&&typeof bp.exit==='object'?bp.exit.f??bp.exit.level??bp.exit.floor:undefined);
  if(!Number.isInteger(ef)||!levelsOk||ef<0||ef>=levels)
   fail(i,key,`exit[2] 应在 0..${levels-1} 且为整数，实际 ${ef}`);
  if(site==='road'&&hxOk&&hzOk&&!(hx<hz))fail(i,key,`road 类型要求 hx<hz，实际 hx=${hx},hz=${hz}`);
 }
 return {ok:errors.length===0,errors};
}
