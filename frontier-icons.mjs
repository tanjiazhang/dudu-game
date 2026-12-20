// 原创科幻图标层 / FRONTIER ICON SET
// 纯字符串资产：顶层不访问 document / window，可被 Node 直接 import()。
// 统一 id 前缀 fi-：installFrontierIcons() 注入 <symbol id="fi-<key>">，
// 其它渲染点用 <svg><use href="#fi-<key>"></use></svg> 复用。
// 视觉语言：切角八边形外框、顶/左 2px 强调、识别菱形、发光条、准星刻度，currentColor 上色。

const OPEN = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const CLOSE = '</svg>';

// 每个图标共享的识别框：八边倒角 panel + 顶/左强调 + 四向刻度 + 菱形识别块 + 底部发光条
function frame() {
  return `<path d="M14 4H34L44 14V34L34 44H14L4 34V14Z" opacity=".38"/>`
    + `<path d="M4 34V14L14 4H34" stroke-width="2.6" opacity=".95"/>`
    + `<path d="M6 24h4M24 6v4M42 24h-4M24 42v-4" opacity=".5"/>`
    + `<path d="M24 8l2.4 2.4L24 12.8l-2.4-2.4z" fill="currentColor" stroke="none" opacity=".9"/>`
    + `<path d="M18 40h12" stroke-width="2.4" opacity=".7"/>`;
}
function make(body) { return OPEN + frame() + body + CLOSE; }

// 武器：哨兵手枪 / 长夜狙击 / 断齿短刃（weapon-N 为按槽位取用的别名）
const PISTOL = make(`<path d="M10 19h27v6H23l-2 10h-5l2-10h-8z"/>`
  + `<path d="M13 23h18" stroke-width="2.4" opacity=".85"/>`
  + `<path d="M33 20v4M16 35h5"/><path d="M36 24l3 3-3 3-3-3z" fill="currentColor" stroke="none" opacity=".8"/>`);
const SNIPER = make(`<path d="M6 23h36v4H6z"/>`
  + `<path d="M16 19h14v4H16z"/><path d="M19 19v-2h8v2"/>`
  + `<path d="M12 27l-2 7h7l1-7"/><path d="M42 22v6M8 27h4"/>`
  + `<path d="M9 25h20" stroke-width="2.4" opacity=".8"/>`
  + `<path d="M23 14v4" opacity=".6"/><path d="M34 25h6" opacity=".55"/>`);
const KNIFE = make(`<path d="M38 10L24 26l-4-4L34 8z"/><path d="M24 26l-10 10-4-4 10-10z"/>`
  + `<path d="M34 14l4 4" stroke-width="2.4" opacity=".85"/>`
  + `<path d="M30 18l2 2 2-2 2 2" opacity=".7"/><path d="M12 30l4 4"/><path d="M16 34l2 2"/>`);

const FRAG = make(`<path d="M18 17h12l5 5v10l-5 5H18l-5-5V22z"/>`
  + `<path d="M20 17v-4h8v4M28 13l4-3"/><path d="M17 25h14M17 29h14M24 21v11" opacity=".55"/>`
  + `<path d="M19 34h10" stroke-width="2"/>`);
const FIRE = make(`<path d="M19 20h10l3 5v10l-3 3H19l-3-3V25z"/><path d="M21 20v-5h6v5"/>`
  + `<path d="M24 34c-3 0-5-2-5-5 0-3 5-6 5-9 3 3 5 6 5 9 0 3-2 5-5 5z" fill="currentColor" stroke="none" opacity=".9"/>`
  + `<path d="M16 25h3M29 25h3" opacity=".6"/>`);
const FLASH = make(`<path d="M19 18h10v18H19z"/><path d="M19 18h10l-2-4h-6z"/><path d="M21 36h6"/>`
  + `<path d="M24 12v-3M14 24h-4M38 24h-4M16 16l-3-3M32 16l3-3" stroke-width="2"/>`
  + `<path d="M24 21l1.8 3.7 3.7 1.8-3.7 1.8L24 32l-1.8-3.7-3.7-1.8 3.7-1.8z" fill="currentColor" stroke="none"/>`);

const HEALTH = make(`<path d="M14 15h20l4 4v14l-4 4H14l-4-4V19z"/><path d="M18 15v-3h12v3"/>`
  + `<path d="M21 20h6v5h5v6h-5v5h-6v-5h-5v-6h5z" fill="currentColor" stroke="none"/>`);
const AMMO = make(`<path d="M15 30V20l3-5 3 5v10z"/><path d="M24 30V20l3-5 3 5v10z"/><path d="M33 30V20l3-5 3 5v10z"/>`
  + `<path d="M15 30h6M24 30h6M33 30h6"/><path d="M15 34h24" stroke-width="2.2"/>`
  + `<path d="M18 22v5M27 22v5M36 22v5" opacity=".55"/>`);
const ARMOR = make(`<path d="M24 13l11 4v9l-4 8-7 4-7-4-4-8v-9z"/>`
  + `<path d="M24 18l7 3v6l-3 5-4 2-4-2-3-5v-6z" opacity=".6"/>`
  + `<path d="M20 26h8" stroke-width="2.4"/>`);

const BLUE = make(`<path d="M24 12l12 12-12 12-12-12z"/>`
  + `<path d="M24 18l6 6-6 6-6-6z" fill="currentColor" stroke="none" opacity=".55"/>`
  + `<path d="M24 12v6M36 24h-6M24 36v-6M12 24h6" stroke-width="2.2"/>`);
const RED = make(`<path d="M24 12l12 22H12z"/>`
  + `<path d="M24 20l6 12H18z" fill="currentColor" stroke="none" opacity=".5"/>`
  + `<path d="M18 30h12" stroke-width="2.2"/><path d="M24 12v6" opacity=".6"/>`);
const MONSTER = make(`<path d="M24 14l4 4 6-2-2 6 4 4-4 4 2 6-6-2-4 4-4-4-6 2 2-6-4-4 4-4-2-6 6 2z"/>`
  + `<path d="M24 21l3 5-3 5-3-5z" fill="currentColor" stroke="none"/>`
  + `<path d="M24 14v-3M24 38v3M12 26h-3M36 26h3" stroke-width="2" opacity=".8"/>`);

const ASSAULT = make(`<path d="M13 17l9 7-9 7M24 17l9 7-9 7" stroke-width="2.2"/>`
  + `<path d="M13 33h22" stroke-width="2" opacity=".7"/><path d="M36 24h4" stroke-width="2"/>`);
const PRECISION = make(`<circle cx="24" cy="24" r="11"/><circle cx="24" cy="24" r="6" opacity=".7"/>`
  + `<path d="M24 20v8M20 24h8" stroke-width="2.2"/>`
  + `<path d="M24 13V9M24 35v4M13 24H9M35 24h4" stroke-width="2"/>`);
const GUARD = make(`<path d="M24 13l11 4v9c0 6-4 10-11 12-7-2-11-6-11-12v-9z"/>`
  + `<path d="M24 18l6 3v6l-6 5-6-5v-6z"/><path d="M24 21v8" stroke-width="2"/>`);

const STAND = make(`<circle cx="24" cy="15" r="3.5"/>`
  + `<path d="M24 19v11M24 22l-6 4M24 22l6 4M24 30l-5 8M24 30l5 8"/><path d="M14 38h20" opacity=".6"/>`);
const CROUCH = make(`<circle cx="21" cy="19" r="3.4"/>`
  + `<path d="M21 23l7 3-3 6M21 26l-5 4-3 6M18 32h12l4 4"/><path d="M13 38h24" opacity=".6"/>`);
const PRONE = make(`<circle cx="13" cy="27" r="3.2"/>`
  + `<path d="M17 27h13l6-5M30 27l6 5M24 27l-3 7"/><path d="M12 36h26" stroke-width="2"/>`);
const SLIDE = make(`<circle cx="18" cy="18" r="3"/>`
  + `<path d="M18 22l8 6 8-4M18 22l-4 10M26 28l6 6"/><path d="M10 36h10M12 32h6" opacity=".7"/>`);
const RELOAD = make(`<path d="M34 24a10 10 0 1 1-4-8"/><path d="M30 12v5h5"/>`
  + `<path d="M19 22h10v12H19z"/><path d="M19 27h10" stroke-width="2"/>`);
const ADS = make(`<path d="M14 18v-4h4M30 14h4v4M34 30v4h-4M18 34h-4v-4"/>`
  + `<circle cx="24" cy="24" r="5"/><path d="M24 16v4M24 28v4M16 24h4M28 24h4" stroke-width="2"/>`);
const LOW_HEALTH = make(`<path d="M24 14c5 5 9 9 9 14a9 9 0 0 1-18 0c0-5 4-9 9-14z"/>`
  + `<path d="M24 22v8M20 26h8" stroke-width="2.2"/><path d="M14 37h20" stroke-width="2.2"/>`);
const DOWN = make(`<path d="M24 13v18M18 25l6 6 6-6"/><path d="M13 36h22" stroke-width="2.2"/>`
  + `<path d="M18 15h12" opacity=".6"/>`);
const INVULN = make(`<path d="M24 12l11 6v12l-11 6-11-6V18z"/>`
  + `<path d="M24 19l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z" fill="currentColor" stroke="none"/>`);
const BLIND = make(`<path d="M10 24c5-6 9-9 14-9s9 3 14 9c-5 6-9 9-14 9s-9-3-14-9z"/>`
  + `<circle cx="24" cy="24" r="4.5"/><path d="M13 35l22-22" stroke-width="2.6"/>`);
const STUN = make(`<circle cx="24" cy="24" r="13" opacity=".45"/>`
  + `<path d="M26 11l-9 14h7l-3 12 10-15h-7z" fill="currentColor" stroke="none"/>`);
const COVER = make(`<path d="M12 33V22l6-4 6 4 6-4 6 4v11z"/>`
  + `<path d="M12 26h24M24 18v15" opacity=".6"/><path d="M10 37h28" stroke-width="2.2"/>`);
const INTERACT = make(`<path d="M14 16h16l4 4v12H14z"/>`
  + `<path d="M18 22h8v6h-8z" fill="currentColor" stroke="none"/>`
  + `<path d="M18 34h12" stroke-width="2.2"/><path d="M34 24h5m-3-3 3 3-3 3"/>`);

const CROSSHAIR = make(`<circle cx="24" cy="24" r="9" opacity=".55"/>`
  + `<path d="M24 6v10M24 32v10M6 24h10M32 24h10" stroke-width="2"/>`
  + `<path d="M24 22v4M22 24h4" stroke-width="2.4"/>`
  + `<path d="M15 15l3 3M33 33l-3-3M33 15l-3 3M15 33l3-3" opacity=".5"/>`);
const DIAMOND = make(`<path d="M24 8l16 16-16 16-16-16z"/>`
  + `<path d="M24 16l8 8-8 8-8-8z" fill="currentColor" stroke="none" opacity=".8"/>`
  + `<path d="M24 4v4M24 40v4M4 24h4M40 24h4" stroke-width="2"/>`);
const CHEVRON = make(`<path d="M14 12l12 12-12 12M26 12l12 12-12 12" stroke-width="2.4"/>`
  + `<path d="M10 24h4" opacity=".6"/>`);
const HEX = make(`<path d="M24 7l15 8.5v17L24 41 9 32.5v-17z"/>`
  + `<path d="M24 15l8 4.5v9L24 33l-8-4.5v-9z" opacity=".6"/><path d="M24 20v8M20 24h8" stroke-width="2"/>`);

const HIT = make(`<path d="M24 14v8M24 26v8M14 24h8M26 24h8" stroke-width="2.2"/>`
  + `<path d="M17 17l4 4M31 17l-4 4M17 31l4-4M31 31l-4-4"/>`
  + `<circle cx="24" cy="24" r="3" fill="currentColor" stroke="none"/>`);
const ENERGY = make(`<path d="M12 32h24"/><path d="M16 26h16M18 20h12M20 14h8" stroke-width="2.2"/>`
  + `<path d="M24 34v4" opacity=".6"/>`);
const SCOPE = make(`<circle cx="24" cy="24" r="14"/><circle cx="24" cy="24" r="8" opacity=".6"/>`
  + `<path d="M24 8v32M8 24h32" opacity=".55"/><path d="M24 21v6M21 24h6" stroke-width="2.2"/>`);
const WARNING = make(`<path d="M24 11l14 25H10z"/><path d="M24 19v9" stroke-width="2.4"/>`
  + `<path d="M24 31v2" stroke-width="2.6"/>`);

const ICONS = {
  // 武器槽（world.mjs WEAPONS 顺序）
  pistol: PISTOL, sniper: SNIPER, knife: KNIFE,
  'weapon-0': PISTOL, 'weapon-1': SNIPER, 'weapon-2': KNIFE,
  // 投掷物（NADES.kind）
  frag: FRAG, fire: FIRE, flash: FLASH,
  // 空投拾取物（drops: health / ammo / armor）
  health: HEALTH, ammo: AMMO, armor: ARMOR,
  // 队伍标记（TEAMS）
  blue: BLUE, red: RED, monster: MONSTER,
  // 天赋（game.mjs TALENTS：突击 / 精确 / 坚守）
  assault: ASSAULT, precision: PRECISION, guard: GUARD,
  // 姿态与状态
  stand: STAND, crouch: CROUCH, prone: PRONE, slide: SLIDE,
  reload: RELOAD, ads: ADS, lowHealth: LOW_HEALTH, down: DOWN,
  invuln: INVULN, blind: BLIND, stun: STUN, cover: COVER, interact: INTERACT,
  // HUD 装饰
  crosshair: CROSSHAIR, diamond: DIAMOND, chevron: CHEVRON, hex: HEX,
  // 辅助反馈
  hit: HIT, energy: ENERGY, scope: SCOPE, warning: WARNING
};

/** key -> '<svg viewBox="0 0 48 48">...</svg>' */
export const FRONTIER_ICONS = Object.freeze(ICONS);
/** 统一 symbol id 前缀 */
export const FRONTIER_ICON_PREFIX = 'fi-';
/** 全部键名，便于测试与集成 */
export const FRONTIER_ICON_KEYS = Object.freeze(Object.keys(FRONTIER_ICONS));

const SVG_NS = 'http://www.w3.org/2000/svg';
const SPRITE_ID = 'frontier-icon-sprite';
const FALLBACK = 'diamond';

/** 把 FRONTIER_ICONS 作为隐藏 <svg><symbol id="fi-..."></symbol></svg> sprite 注入 body，幂等；返回 sprite 或 null */
export function installFrontierIcons() {
  if (typeof document === 'undefined' || !document.body) return null;
  const existing = document.getElementById(SPRITE_ID);
  if (existing) return existing;
  const sprite = document.createElementNS(SVG_NS, 'svg');
  sprite.setAttribute('id', SPRITE_ID);
  sprite.setAttribute('data-icon-sprite', 'frontier');
  sprite.setAttribute('aria-hidden', 'true');
  sprite.setAttribute('focusable', 'false');
  sprite.style.position = 'absolute';
  sprite.style.width = '0';
  sprite.style.height = '0';
  sprite.style.overflow = 'hidden';
  sprite.style.pointerEvents = 'none';
  let html = '';
  for (const key of FRONTIER_ICON_KEYS) {
    const raw = FRONTIER_ICONS[key];
    const inner = /^<svg[^>]*>([\s\S]*)<\/svg>$/.exec(raw);
    if (!inner) continue;
    // symbol 只保留 viewBox：fill/stroke 由使用处 CSS 的 svg[data-icon] / use 规则控制，
    // 避免 presentation attribute 覆盖 data-filled 的 fill 切换。
    html += `<symbol id="${FRONTIER_ICON_PREFIX}${key}" viewBox="0 0 48 48">${inner[1]}</symbol>`;
  }
  sprite.innerHTML = html; // 仅限本函数自己创建的容器
  document.body.appendChild(sprite);
  return sprite;
}

/** 返回带 data-icon=id 的 <svg><use href="#fi-..."></use></svg> 元素；尺寸与颜色由 CSS 控制 */
export function frontierIcon(id, className = '') {
  const key = Object.prototype.hasOwnProperty.call(FRONTIER_ICONS, id) ? id : FALLBACK;
  if (typeof document === 'undefined') return null;
  installFrontierIcons();
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('data-icon', String(id));
  if (className) svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${FRONTIER_ICON_PREFIX}${key}`);
  svg.appendChild(use);
  return svg;
}
