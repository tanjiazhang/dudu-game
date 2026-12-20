# 导入 CC0 实录拟音素材到采样库。
# 来源：Kenney "Impact Sounds" (https://kenney.nl/assets/impact-sounds)，CC0 1.0 公有领域，可商用、无需署名。
# 该包是真实录音的撞击/脚步/拟音，用于替换离线 DSP 生成的对应材质组，提升材质与瞬态的真实感。
# 输出为 32kHz / 16-bit / 单声道 WAV，浏览器 decodeAudioData 全平台可解码（含 iOS Safari）。
# 用法：python tools/import-real-audio.py [zip路径]
# 缺省时自动向 kenney.nl 请求签名下载地址并缓存到 .kenney-impact.zip。

import io
import json
import os
import sys
import urllib.request
import zipfile

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'audio', 'sfx')
RATE = 32000
PEAK = 10 ** (-1.0 / 20)
ZIP = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.kenney-impact.zip')
ID = '6173736574732f696d706163742d736f756e6473'  # hex of "assets/impact-sounds"

# 采样组 -> 实录类别（每个类别 5 个 take，取 4 个作为 round-robin 变体）
REAL = {
    'stepConcrete': ['footstep_concrete'],
    'stepSand': ['footstep_grass', 'footstep_snow'],
    'stepMetal': ['impactTin_medium', 'impactMetal_light'],
    'impactConcrete': ['impactPlate_light', 'impactGeneric_light'],
    'impactMetal': ['impactMetal_light', 'impactTin_medium'],
    'impactSand': ['impactSoft_medium', 'footstep_carpet'],
    'break': ['impactGlass_heavy', 'impactGlass_medium'],
    'shield': ['impactBell_heavy', 'impactMetal_medium'],
    'mech': ['impactPlate_light', 'impactGeneric_light'],
    'pop': ['impactGlass_light'],
    'hurt': ['impactPunch_heavy', 'impactSoft_heavy'],
    'death': ['impactPunch_medium', 'impactSoft_heavy'],
    'land': ['impactSoft_heavy', 'impactPlank_medium'],
    'boom': ['impactMining', 'impactPlate_heavy'],
    'pickup': ['impactPlate_light', 'impactGeneric_light'],
    'switch': ['impactTin_medium'],
    'arm': ['impactPlate_light'],
    'throw': ['impactGeneric_light'],
}

# 部分实录样本偏长/偏轻，按组做时长与响度收敛，避免与 DSP 组混在一起时响度不一致
GAIN = {'stepMetal': 0.62, 'boom': 1.0, 'hurt': 0.9, 'death': 0.9}
MAXLEN = {'boom': 1.1, 'stepMetal': 0.22, 'mech': 0.16, 'pickup': 0.12,
          'switch': 0.1, 'arm': 0.12, 'throw': 0.12, 'pop': 0.12}


def fetch_zip():
    if os.path.exists(ZIP) and os.path.getsize(ZIP) > 100000:
        return
    req = urllib.request.Request('https://kenney.nl/download-link/' + ID,
                                 headers={'User-Agent': 'Mozilla/5.0',
                                          'Referer': 'https://kenney.nl/assets/impact-sounds'})
    with urllib.request.urlopen(req, timeout=20) as r:
        url = json.load(r)['url']
    print('下载 CC0 素材包:', url)
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=180) as r:
        data = r.read()
    with open(ZIP, 'wb') as f:
        f.write(data)


def prepare(data, sr, key):
    if data.ndim > 1:
        data = data.mean(axis=1)
    data = np.asarray(data, dtype=np.float64)
    if sr != RATE:
        from math import gcd
        g = gcd(int(sr), RATE)
        data = resample_poly(data, RATE // g, int(sr) // g)
    # 去首尾静音：以峰值的 0.6% 为阈值，保留 12ms 前后余量
    thr = max(1e-5, np.max(np.abs(data)) * 0.006)
    idx = np.flatnonzero(np.abs(data) > thr)
    if len(idx):
        pad = int(RATE * 0.012)
        a, b = max(0, idx[0] - pad), min(len(data), idx[-1] + pad)
        data = data[a:b]
    limit = MAXLEN.get(key)
    if limit and len(data) > int(RATE * limit):
        data = data[:int(RATE * limit)]
    # 2ms 淡入 + 8ms 淡出，循环/连续触发时不爆音
    fi, fo = int(RATE * 0.002), int(RATE * 0.008)
    if len(data) > fi + fo + 16:
        data[:fi] *= np.linspace(0, 1, fi)
        data[-fo:] *= np.linspace(1, 0, fo)
    peak = np.max(np.abs(data))
    if peak > 0:
        data *= PEAK * GAIN.get(key, 1.0) / peak
    return np.clip(data, -1, 1).astype(np.float32)


def main():
    fetch_zip()
    os.makedirs(OUT, exist_ok=True)
    z = zipfile.ZipFile(ZIP)
    pool = {}
    for name in z.namelist():
        if not name.lower().endswith('.ogg'):
            continue
        stem = os.path.basename(name)[:-4]
        cat = '_'.join(stem.split('_')[:-1])
        pool.setdefault(cat, []).append(name)
    for v in pool.values():
        v.sort()
    written, total = 0, 0
    for key, cats in REAL.items():
        picks = []
        for cat in cats:
            picks += pool.get(cat, [])[:4]
        picks = picks[:4]
        if len(picks) < 4:
            print('跳过（实录 take 不足）:', key, len(picks))
            continue
        for i, name in enumerate(picks):
            raw, sr = sf.read(io.BytesIO(z.read(name)), dtype='float64', always_2d=True)
            wav = prepare(raw, sr, key)
            path = os.path.join(OUT, f'{key}_{i}.wav')
            sf.write(path, wav, RATE, subtype='PCM_16')
            written += 1
            total += os.path.getsize(path)
        print(f'{key:16s} 4 变体  <- {", ".join(os.path.basename(p)[:-4] for p in picks)}')
    print(f'完成：{written} 个实录 WAV，{total / 1024:.0f} KB，输出 {OUT}')
    print('授权：Kenney Impact Sounds, CC0 1.0 (https://kenney.nl/assets/impact-sounds)')


if __name__ == '__main__':
    main()
