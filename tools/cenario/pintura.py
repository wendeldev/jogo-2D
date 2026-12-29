"""Pinta os céus e os pisos de cada região (texturas repetíveis, sem costura).
Uso: python3 tools/cenario/pintura.py <pasta_saida> [tema ...]
Céus: nuvens de ruído distorcido iluminadas a partir do sol. Pisos: relevo esculpido (altura) com luz, oclusão e
borda clara. Tudo passa por um filtro de pincel (Kuwahara), para casar com a pintura à mão dos personagens."""
import sys, os
import numpy as np
from PIL import Image, ImageFilter

def hx(s): return np.array([int(s[i:i+2], 16) for i in (1, 3, 5)], float) / 255
def lerp(a, b, t): return a + (b - a) * t
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def vnoise(X, Y, px, py, seed):
    """Ruído de valor periódico (px × py células)."""
    r = np.random.default_rng(seed).random((py, px))
    xi, yi = np.floor(X).astype(int), np.floor(Y).astype(int)
    fx, fy = X - xi, Y - yi
    fx, fy = fx**3 * (fx * (fx * 6 - 15) + 10), fy**3 * (fy * (fy * 6 - 15) + 10)
    a = r[yi % py, xi % px]; b = r[yi % py, (xi + 1) % px]; c = r[(yi + 1) % py, xi % px]; d = r[(yi + 1) % py, (xi + 1) % px]
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy)

def fbm(U, V, px, py, seed, octs=5, gain=0.5):
    s = n = 0; a = 1
    for o in range(octs):
        s = s + a * vnoise(U * px, V * py, px, py, seed + o * 17); n += a; a *= gain; px *= 2; py *= 2
    return s / n

def blur(a, r):  # caixa periódica 3× ≈ gaussiana
    r = max(1, int(r))
    for _ in range(3):
        for ax in (0, 1):
            c = np.cumsum(np.concatenate([np.take(a, range(-r - 1, 0), ax), a, np.take(a, range(0, r), ax)], ax), ax)
            n = a.shape[ax]
            a = (np.take(c, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, range(0, n), ax)) / (2 * r + 1)
    return a

def kuwahara(img, r):
    """Filtro de pincel: cada ponto recebe a média do quadrante mais uniforme."""
    best = None; bv = None
    L = img @ np.array([.3, .59, .11])
    def box(a, dx, dy):
        k = r + 1; o = 0
        for ax, d in ((1, dx), (0, dy)):
            a = np.roll(a, -d * r // 2 if d else 0, ax); s = 0
            for i in range(-(k // 2), k - k // 2): s = s + np.roll(a, i, ax)
            a = s / k
        return a
    for dx in (-1, 1):
        for dy in (-1, 1):
            m = box(L, dx, dy); v = box(L * L, dx, dy) - m * m
            c = np.stack([box(img[..., k], dx, dy) for k in range(3)], -1)
            if best is None: best, bv = c, v
            else: w = v < bv; best = np.where(w[..., None], c, best); bv = np.where(w, v, bv)
    return best

def save(img, path, q=88):
    Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=q, method=6); print(path, os.path.getsize(path) // 1024, 'KB')

def grid(w, h):
    x, y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); return x, y

# ------------------------------------------------------------------------------------------------ céus
# grad: de cima para baixo · luz/sombra das nuvens · cob: cobertura · faixa: (topo, base) onde há nuvem · sol: (u, v)
CEU = {
 'vila':       dict(grad=['#2f78cf', '#5fa8e6', '#a9d8f2', '#f6ecd2'], luz='#fffaf0', som='#8fb2dc', cob=.53, faixa=(.18, .92), sol=(.62, .52), cor='#fff0c0', halo=.5, px=5, py=4),
 'bosque':     dict(grad=['#2d6a62', '#6fa886', '#d9d79a', '#ffeeb4'], luz='#fff6cf', som='#8fb491', cob=.55, faixa=(.1, .8), sol=(.4, .62), cor='#fff0b0', halo=.85, px=4, py=5),
 'catacumbas': dict(grad=['#03090c', '#0a2226', '#164247', '#2a6a66'], luz='#4fb8a8', som='#071a1e', cob=.5, faixa=(.3, 1.1), sol=(.5, .85), cor='#58d8c0', halo=.35, px=4, py=4),
 'dunas':      dict(grad=['#2f7fc0', '#7dbcd0', '#f5d49a', '#ffdf9e'], luz='#fff3d6', som='#d99a6a', cob=.57, faixa=(.15, .8), sol=(.56, .4), cor='#fff6d0', halo=.8, px=3, py=8),
 'cidadela':   dict(grad=['#16040c', '#4a0c18', '#b0301a', '#ff8a30'], luz='#ff7a3a', som='#2a0610', cob=.46, faixa=(-.1, .9), sol=(.42, .8), cor='#ffb050', halo=.7, px=4, py=5),
 'picos':      dict(grad=['#080522', '#231a63', '#5b45b4', '#b79af0'], luz='#d9c8ff', som='#2c2170', cob=.55, faixa=(.35, 1.05), sol=(.6, .4), cor='#e8dcff', halo=.45, px=4, py=6),
}
def ceu(t, out):
    c = CEU[t]; W, H = 1024, 512; U, V = grid(W, H)
    g = [hx(x) for x in c['grad']]; k = np.clip(V, 0, 1) * 3; i = np.minimum(k.astype(int), 2)
    G = np.array(g); img = G[i] + (G[i + 1] - G[i]) * ss(0, 1, k - i)[..., None]
    du = np.minimum(np.abs(U - c['sol'][0]), 1 - np.abs(U - c['sol'][0])) * 2; dv = V - c['sol'][1]
    d = np.hypot(du, dv)
    if t == 'picos':  # estrelas e via láctea
        r = np.random.default_rng(5); band = np.exp(-((V - .25 - .12 * np.sin(U * 2 * np.pi)) / .16) ** 2) * fbm(U, V, 5, 4, 77)
        img = img + band[..., None] * hx('#8a6ae0') * .7
        for _ in range(520):
            x, y, s = r.integers(W), int(r.random() ** 1.5 * H * .75), r.random()
            img[y, x] += .3 + s * .7
            if s > .93:
                for q in range(1, 5): 
                    for ax, ay in ((q, 0), (-q, 0), (0, q), (0, -q)): img[(y + ay) % H, (x + ax) % W] += .7 / q ** 1.3
        # aurora
        for a, (cc, off) in enumerate((('#58f0d8', .3), ('#c070ff', .42))):
            y0 = off + .08 * np.sin(U * 2 * np.pi * 2 + a * 2) + .05 * np.sin(U * 2 * np.pi * 5 + a)
            f = np.where(V < y0, np.exp((V - y0) / .16), np.exp(-(V - y0) / .075)) * (.45 + .55 * vnoise(U * 40, V * 1, 40, 1, 9 + a))
            img = img + f[..., None] * hx(cc) * .42
    w1 = fbm(U, V, c['px'], c['py'], 11, 4) - .5; w2 = fbm(U, V, c['px'], c['py'], 23, 4) - .5
    def dens(u, v): return fbm(u + w1 * .22, v + w2 * .22, c['px'], c['py'], 41, 6, .52)
    D = dens(U, V); m = ss(c['faixa'][0], c['faixa'][0] + .25, V) * (1 - ss(c['faixa'][1] - .3, c['faixa'][1], V))
    A = ss(c['cob'], c['cob'] + .12, D * (.86 + .14 * m)) * m
    ux, uy = np.sign(((c['sol'][0] - U + .5) % 1) - .5) * .012, np.sign(c['sol'][1] - V) * .02
    lit = np.clip((D - dens(U + ux * .8, V - .03)) * 6 + .5, 0, 1); lit = ss(.12, .9, lit * (1.15 - A * .25))
    warm = np.exp(-(d / .35) ** 2)[..., None]
    cl = lerp(hx(c['som']), hx(c['luz']), lit[..., None]); cl = lerp(cl, hx(c['cor']), warm * .55)
    cl = lerp(cl, img, (.18 + .5 * ss(.55, 1, V))[..., None])
    img = lerp(img, cl, (A * .95)[..., None])
    img = img + (np.exp(-(d / .5) ** 1.3) * c['halo'] * .55)[..., None] * hx(c['cor']) + (np.exp(-(d / .13) ** 2) * c['halo'] * .5)[..., None]
    save(kuwahara(np.clip(img, 0, 1), 4) if t != 'picos' else img, f'{out}/{t}_ceu.webp', 90)

# ------------------------------------------------------------------------------------------------ pisos (1024 = 8 m)
def relevo(h, cor, forca, ao=.9, borda=.8, luz=(-.5, -.65)):
    """Luz + oclusão + borda clara a partir de um mapa de altura."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * forca; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * forca
    nz = 1 / np.sqrt(1 + gx * gx + gy * gy); lam = np.clip((gx * luz[0] + gy * luz[1] + .85) * nz, 0, 1.6) / .85
    occ = np.clip(1 + (h - blur(h, 14)) * ao * 2.2, .35, 1.15); ed = np.clip(h - blur(h, 4), 0, 1) * borda
    return cor * (lam * occ)[..., None] + ed[..., None] * (cor * .6 + .35)

def voronoi(W, H, n, seed, aniso=1.0, jitter=.85):
    """Pedras periódicas: distância à borda (F2−F1), id e centro."""
    r = np.random.default_rng(seed); nx, ny = n; U, V = grid(W, H); X, Y = U * nx, V * ny
    jx, jy, ids = r.random((ny, nx)) * jitter, r.random((ny, nx)) * jitter, r.random((ny, nx))
    xi, yi = np.floor(X).astype(int), np.floor(Y).astype(int)
    f1 = np.full((H, W), 9.); f2 = f1.copy(); idm = np.zeros((H, W))
    for a in range(-2, 3):
        for b in range(-2, 3):
            cx, cy = xi + a, yi + b; m = (cy % ny, cx % nx)
            dd = np.hypot((cx + jx[m] + (cy % 2) * .5 * (1 - jitter) - X) * aniso, cy + jy[m] - Y)
            n1 = dd < f1; f2 = np.where(n1, f1, np.minimum(f2, dd)); idm = np.where(n1, ids[m], idm); f1 = np.where(n1, dd, f1)
    return f2 - f1, idm, f1

def pincel(cv, cor, x, y, L, w, ang):
    pass

def grama(W, H, cores, flores, seed, n=15000):
    """Touceiras pintadas em camadas, da sombra para a luz."""
    from PIL import ImageDraw
    r = np.random.default_rng(seed); S = 2
    U, V = grid(W, H); big = fbm(U, V, 5, 5, seed, 4)
    base = hx(cores[3]) * .8; im = Image.new('RGB', (W * S, H * S), tuple(int(c * 255) for c in base)); d = ImageDraw.Draw(im)
    pal = [hx(c) for c in (cores[3], cores[0], cores[1], cores[2])]
    for k in range(n):
        t = k / n; x, y = r.random() * W, r.random() * H; b = big[int(y), int(x)]
        lvl = np.clip(t * 2.6 + (b - .5) * 3.2 + r.normal(0, .35), 0, 2.99); i = int(lvl); c = lerp(pal[i], pal[i + 1], lvl - i) * (.92 + r.random() * .16)
        L, w = r.uniform(12, 26), r.uniform(3, 5.5); a = r.normal(0, .5); dx, dy = np.sin(a) * L, -np.cos(a) * L
        col = tuple(int(min(1, v) * 255) for v in c)
        for ox in (-W, 0, W):
            for oy in (-H, 0, H):
                X, Y = x + ox, y + oy
                if -30 < X < W + 30 and -30 < Y < H + 30:
                    d.polygon([((X - w) * S, Y * S), ((X + w) * S, Y * S), ((X + dx * .6 + w * .5) * S, (Y + dy * .6) * S), ((X + dx) * S, (Y + dy) * S), ((X + dx * .5 - w * .6) * S, (Y + dy * .55) * S)], fill=col)
    for k in range(flores[1]):
        x, y = r.random() * (W - 20) + 10, r.random() * (H - 20) + 10; c = hx(flores[0][r.integers(len(flores[0]))]); col = tuple(int(v * 255) for v in c)
        for p in range(5):
            a = p * 1.2566; q = 4.2; d.ellipse([(x + np.cos(a) * q - 3.4) * S, (y + np.sin(a) * q * .8 - 3) * S, (x + np.cos(a) * q + 3.4) * S, (y + np.sin(a) * q * .8 + 3) * S], fill=col)
        d.ellipse([(x - 2.4) * S, (y - 2.2) * S, (x + 2.4) * S, (y + 2.2) * S], fill=(250, 214, 90))
    return np.asarray(im.resize((W, H), Image.LANCZOS), float) / 255

def piso(t, out):
    W = H = 1024; U, V = grid(W, H)
    if t == 'vila': img = grama(W, H, ['#5fa038', '#86c44c', '#bfe070', '#3a7a30'], (['#ffffff', '#ffd9ec', '#fff0a0'], 70), 3)
    elif t == 'bosque':
        img = grama(W, H, ['#3f7a35', '#5f9a3c', '#a3b84a', '#1f4f30'], (['#ffb050', '#ffd080'], 14), 8)
        r = np.random.default_rng(4)  # folhas caídas
    elif t == 'catacumbas':
        e, i, f = voronoi(W, H, (6, 6), 7, .9, .55); n = fbm(U, V, 8, 8, 5, 6)
        h = ss(.02, .2, e) * (.75 + i * .35) + n * .28
        cor = lerp(hx('#3f5a58'), hx('#8aa094'), (i * .6 + n * .5)[..., None]); musgo = ss(.5, .62, fbm(U, V, 5, 5, 31, 5)) * (1 - ss(.12, .3, e) * .5)
        cor = lerp(cor, hx('#2f6a5c'), musgo[..., None] * .75); cor = lerp(hx('#142526'), cor, ss(.0, .1, e)[..., None]); img = relevo(h, cor, 26)
    elif t == 'dunas':
        w = fbm(U, V, 4, 4, 3, 4); rip = .5 + .5 * np.sin((V * 22 + w * 5 + .3 * np.sin(U * 2 * np.pi * 2)) * 2 * np.pi); n = fbm(U, V, 6, 6, 9, 5)
        h = rip ** 1.6 * .32 * (.45 + n) + n * .6
        cor = lerp(hx('#d99a55'), hx('#ffdf9c'), (rip * .45 + n * .6)[..., None]); img = relevo(h, cor, 6, .4, .3)
        e, i, f = voronoi(W, H, (7, 7), 21); p = (i > .82) * ss(.0, .1, .2 - f); img = lerp(img, relevo(p * 1.0, np.broadcast_to(hx('#c08a58'), img.shape), 30), ss(0, .4, p)[..., None])
    elif t == 'cidadela':
        e, i, f = voronoi(W, H, (7, 7), 17, 1, .75); n = fbm(U, V, 8, 8, 6, 6); h = ss(.03, .16, e) * (.6 + i * .6) + n * .25
        cor = lerp(hx('#33262c'), hx('#6d5352'), (i * .7 + n * .4)[..., None]); img = relevo(h, cor, 26)
        veio = (1 - ss(.0, .07, e)) * ss(.5, .66, fbm(U, V, 4, 4, 12, 4)); br = blur(veio, 9)
        img = img + (br * 1.1)[..., None] * hx('#ff4a10'); img = lerp(img, hx('#ffb040'), np.clip(veio * 1.3, 0, 1)[..., None])
    elif t == 'picos':
        n = fbm(U, V, 4, 4, 3, 5); f = fbm(U, V, 14, 7, 8, 5); dr = .5 + .5 * np.sin((V * 9 + n * 6) * 2 * np.pi); h = n * 1.1 + dr * .16 + f * .2
        cor = lerp(hx('#a99be0'), hx('#fbf8ff'), ss(.3, .75, n * .7 + f * .3)[..., None]); img = relevo(h, cor, 6.5, .5, .4)
        e, i, _ = voronoi(W, H, (5, 5), 9); gelo = ss(.6, .72, fbm(U, V, 3, 3, 19, 3)); g = lerp(hx('#6a7fe0'), hx('#bfeaff'), ss(0, .5, e)[..., None]) + ((1 - ss(0, .035, e)) * .5)[..., None]
        img = lerp(img, g, gelo[..., None] * .85)
        r = np.random.default_rng(2)
        for _ in range(260): img[r.integers(H), r.integers(W)] = 1.2
    save(kuwahara(np.clip(img, 0, 1), 3 if t in ('vila', 'bosque') else 5), f'{out}/{t}_piso.webp', 86)

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for t in sys.argv[2:] or CEU: ceu(t, out); piso(t, out)
