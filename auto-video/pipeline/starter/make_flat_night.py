# night copies of the outdoor flat pictures: stars, moon, lit windows, street lamps.  python3 make_flat_night.py <backgrounds dir> [name ...]
import json, os, sys, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
OUT = sys.argv[1]; only = sys.argv[2:]
# sky: a point of the sky colour, hor: nothing below this is sky, win: window colours + where to look, lamps: x, y, glow size, ground y (0 = no light on the ground)
P = {
    'aangan': dict(sky=(0.05, 0.03), hor=0.14, win=['#8ec6e8', '#8cc7ea'], box=(0.1, 0.3, 0.95, 0.7), lit=1.0, moon=(0.12, 0.055), lamps=[(0.92, 0.7, 0.16, 0)]),
    'cafe_out': dict(sky=(0.02, 0.03), hor=0.75, win=['#ffffff', '#fffdf6'], box=(0.0, 0.3, 0.36, 0.75), lit=0.6, moon=(0.33, 0.12), lamps=[(0.25, 0.28, 0.2, 0.76), (0.54, 0.55, 0.34, 0.78)], keep=(0.4, 0.43, 0.7, 0.72)),
    'khet': dict(sky=(0.3, 0.04), hor=0.5, win=[], lit=0, moon=(0.62, 0.13), lamps=[(0.84, 0.45, 0.1, 0)]),
    'market': dict(sky=(0.02, 0.04), hor=0.6, win=['#ffffff'], box=(0.0, 0.17, 1.0, 0.36), lit=0.6, moon=(0.5, 0.07), lamps=[(0.09, 0.44, 0.17, 0.76), (0.91, 0.44, 0.17, 0.76), (0.31, 0.4, 0.12, 0), (0.5, 0.4, 0.12, 0), (0.7, 0.4, 0.12, 0)]),
    'park': dict(sky=(0.35, 0.04), hor=0.5, win=['#ffffff'], box=(0.0, 0.3, 1.0, 0.5), lit=0.6, moon=(0.62, 0.1), lamps=[(0.55, 0.23, 0.22, 0.62)]),
    'parking': dict(sky=(0.5, 0.05), hor=0.55, win=['#d5e3ef', '#dbe7f0', '#dfe8f0'], box=(0.0, 0.2, 1.0, 0.56), lit=0.45, moon=(0.2, 0.1), lamps=[(0.915, 0.36, 0.24, 0.8)]),
    'platform': dict(sky=(0.35, 0.19), hor=0.24, win=['#bfe6f5', '#d8f0f8', '#c5e9f5'], box=(0.0, 0.26, 1.0, 0.45), lit=1.0, moon=None, lamps=[(0.17, 0.2, 0.22, 0.75), (0.5, 0.2, 0.22, 0.75), (0.83, 0.2, 0.22, 0.75)]),
    'road': dict(sky=(0.03, 0.04), hor=0.62, win=['#ffffff'], box=(0.0, 0.08, 1.0, 0.6), lit=0.55, moon=(0.5, 0.09), lamps=[(0.15, 0.23, 0.2, 0.68), (0.62, 0.23, 0.2, 0.68)]),
    'village': dict(sky=(0.03, 0.04), hor=0.73, win=[], lit=0, moon=(0.85, 0.12), lamps=[(0.17, 0.66, 0.13, 0.76), (0.7, 0.64, 0.12, 0.74)]),
    'village_lane': dict(sky=(0.03, 0.04), hor=0.5, win=['#8ec6e8', '#8cc7ea'], box=(0.05, 0.5, 0.26, 0.62), lit=1.0, moon=(0.68, 0.1), lamps=[(0.14, 0.57, 0.18, 0.76), (0.79, 0.6, 0.13, 0.76)]),
}
hx = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)
def near(a, c, tol): return np.abs(a - c).max(axis=2) <= tol
def one(k, c):
    src = os.path.join(OUT, 'bg_flat_' + k); im = Image.open(os.path.join(src, 'image.jpg')).convert('RGB'); W, H = im.size; a = np.asarray(im).astype(float); yy, xx = np.mgrid[0:H, 0:W]; rnd = random.Random(k)
    sky = near(a, a[int(c['sky'][1] * H), int(c['sky'][0] * W)], 14) & (yy < c['hor'] * H)
    lab, n = ndimage.label(sky); sizes = ndimage.sum(sky, lab, range(1, n + 1)); big = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > W * H * 0.0004]); sky = big
    # clouds and the sun: bright shapes that sit in the sky above the houses
    white = (a.min(axis=2) > 246) & (yy < min(0.22, c['hor']) * H); lw, nw = ndimage.label(white); sz = ndimage.sum(white, lw, range(1, nw + 1)); cloud = np.isin(lw, [i + 1 for i, s in enumerate(sz) if s > W * H * 0.0022])
    sun = (a[..., 0] > 240) & (a[..., 1] > 225) & (a[..., 2] > 130) & (a[..., 2] < 200) & (yy < 0.22 * H); ls, ns = ndimage.label(sun); sz = ndimage.sum(sun, ls, range(1, ns + 1)); sun = np.isin(ls, [i + 1 for i, s in enumerate(sz) if s > W * H * 0.0008])
    m = ndimage.binary_dilation(sky | cloud | sun, iterations=4) & ((sky | cloud | sun) | (a.min(axis=2) > 120)) & (yy < c['hor'] * H)
    night = a * np.array([0.36, 0.42, 0.66]) + np.array([6, 9, 30])
    S = Image.new('RGB', (W, H)); d = ImageDraw.Draw(S); h1 = int(c['hor'] * H)
    for y in range(H): t = min(1, y / h1); d.line([(0, y), (W, y)], fill=(int(20 + 34 * t), int(24 + 36 * t), int(62 + 52 * t)))
    for _ in range(90): x, y, r = rnd.random() * W, rnd.random() ** 1.3 * h1, rnd.choice([3, 4, 6]); d.ellipse([x - r, y - r, x + r, y + r], fill=(246, 240, 205))
    if c['moon']:
        mx, my = c['moon'][0] * W, c['moon'][1] * H; g = Image.new('RGB', (W, H)); ImageDraw.Draw(g).ellipse([mx - 260, my - 260, mx + 260, my + 260], fill=(70, 74, 92)); g = g.resize((W // 8, H // 8)).filter(ImageFilter.GaussianBlur(14)).resize((W, H)); S = Image.fromarray(np.clip(np.asarray(S).astype(int) + np.asarray(g), 0, 255).astype('uint8')); d = ImageDraw.Draw(S); r = 0.036 * H; d.ellipse([mx - r, my - r, mx + r, my + r], fill=(250, 244, 214)); d.ellipse([mx - r * 0.45, my - r * 0.4, mx - r * 0.1, my - r * 0.05], fill=(232, 224, 190)); d.ellipse([mx + r * 0.15, my + r * 0.1, mx + r * 0.42, my + r * 0.37], fill=(232, 224, 190))
    s = np.asarray(S).astype(float); s = np.where(cloud[..., None], s * 0.86 + np.array([20, 24, 40]), s); out = np.where(m[..., None], s, night)
    if c['win']:
        x0, y0, x1, y1 = c['box']; inb = (xx > x0 * W) & (xx < x1 * W) & (yy > y0 * H) & (yy < y1 * H); w = np.zeros((H, W), bool)
        for col in c['win']: w |= near(a, hx(col), 12)
        w &= inb & ~m; lb, nb = ndimage.label(w); sz = ndimage.sum(w, lb, range(1, nb + 1)); on = [i + 1 for i, q in enumerate(sz) if 300 < q < W * H * 0.02 and rnd.random() < c['lit']]; lit = np.isin(lb, on); out = np.where(lit[..., None], np.array([255, 206, 116.]), out)
    if c.get('keep'): x0, y0, x1, y1 = c['keep']; kp = (xx > x0 * W) & (xx < x1 * W) & (yy > y0 * H) & (yy < y1 * H); out = np.where(kp[..., None], a * np.array([0.94, 0.8, 0.58]), out)
    # light: a soft glow round each lamp and a pool on the ground, as if the lamp showed the day colours again
    L = Image.new('L', (W // 8, H // 8)); base = np.zeros((H // 8, W // 8))
    for x, y, r, gy in c['lamps']:
        yy8, xx8 = np.mgrid[0:H // 8, 0:W // 8]; q = np.hypot(xx8 - x * W / 8, yy8 - y * H / 8) / (r * H / 8 * 1.5); base = np.maximum(base, np.clip(1 - q, 0, 1) ** 1.6 * 0.85)
        if gy: q = np.hypot((xx8 - x * W / 8) / 2.6, (yy8 - (gy + 0.05) * H / 8)) / (0.13 * H / 8); base = np.maximum(base, np.clip(1 - q, 0, 1) ** 1.3 * 0.55)
    lm = np.asarray(Image.fromarray((base * 255).astype('uint8')).resize((W, H), Image.BICUBIC)).astype(float)[..., None] / 255
    warm = a * np.array([1.0, 0.84, 0.56]); out = out * (1 - lm) + np.where(m[..., None], out + np.array([110, 80, 36]), warm) * lm
    id_ = 'bg_flat_' + k + '_night'; os.makedirs(os.path.join(OUT, id_), exist_ok=True); Image.fromarray(np.clip(out, 0, 255).astype('uint8')).save(os.path.join(OUT, id_, 'image.jpg'), quality=90)
    mf = os.path.join(src, 'background.json'); b = json.load(open(mf)); b['twin'] = id_; json.dump(b, open(mf, 'w'), indent=2); nb = {**b, 'id': id_, 'file': f'backgrounds/{id_}/image.jpg', 'name': b['name'] + ' (night)', 'twin': 'bg_flat_' + k, 'time': 'night', 'tags': b['tags'] + ['night', 'raat']}; nb.pop('rev', None); json.dump(nb, open(os.path.join(OUT, id_, 'background.json'), 'w'), indent=2); print('ok', id_, flush=True)
for k, c in P.items():
    if not only or k in only: one(k, c)
