// 关卡专属几何模板注册表：三组同名 MAP_TEMPLATES 以别名导入后合并，键数 16 且无重名。
// 顶层无 DOM；模板只经 ctx.add/ctx.put 追加部件，不修改已有 parts。
import {MAP_TEMPLATES as SCI} from './maps-sci-fi.mjs';
import {MAP_TEMPLATES as INDUSTRIAL} from './maps-industrial.mjs';
import {MAP_TEMPLATES as VARIED} from './maps-varied.mjs';

export const WORLD_TEMPLATES=Object.freeze({...SCI,...INDUSTRIAL,...VARIED});

// 未知 template 或非法模板时安全 no-op，保证 30 关公共骨架始终可生成。
export function applyTemplate(cfg,ctx){
 const fn=WORLD_TEMPLATES[cfg?.template];
 if(typeof fn==='function')fn(ctx);
}
