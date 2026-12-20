// 50 关战役元数据总表：只做数据聚合，不 import 任何含 DOM/window 的模块。
// world.mjs 继续从此处导入并 re-export STAGES，保持既有 import 路径不变。
import {STAGES_A} from './stage-data-a.mjs';
import {STAGES_B} from './stage-data-b.mjs';
import {STAGES_C} from './stage-data-c.mjs';
import {STAGES_D} from './stage-data-d.mjs';
import {STAGES_E} from './stage-data-e.mjs';

export const STAGES=Object.freeze([...STAGES_A,...STAGES_B,...STAGES_C,...STAGES_D,...STAGES_E]);
export const STAGE_COUNT=STAGES.length;
export const FINAL_STAGE=STAGE_COUNT-1;

export const zoneOf=n=>STAGES[n]?.zone??'hall';
export const matOf=n=>STAGES[n]?.mat??'metal';
export const mechanicOf=n=>STAGES[n]?.mechanic??'none';
