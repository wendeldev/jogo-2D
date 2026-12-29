"""Fecha as texturas assadas: preenche a cor sob o alfa (sem halo escuro) e grava WebP em public/assets/scenery.
Uso: python3 tools/cenario/fechar.py <pasta_png> [nome ...]"""
import sys, glob, os
import numpy as np
from PIL import Image, ImageFilter
src = sys.argv[1]; nomes = sys.argv[2:] or [os.path.basename(p)[:-4] for p in sorted(glob.glob(src + '/*.png'))]
out = os.path.join(os.path.dirname(__file__), '../../public/assets/scenery')
for n in nomes:
    im = Image.open(f'{src}/{n}.png').convert('RGBA'); a = np.asarray(im).astype(np.float32)
    if n.endswith('_face'):
        c = a[..., :3]
        if n.startswith('picos'): c = c.mean(-1, keepdims=True) * .42 + c * .58   # roxo menos gritante: o chão não compete com os heróis
        Image.fromarray(c.astype('uint8')).save(f'{out}/{n}.webp', quality=82, method=6)
    else:
        al = a[..., 3:4] / 255; rgb = a[..., :3]; acc, w = rgb * (al > 0.5), (al > 0.5).astype(np.float32)
        for r in (2, 6, 18, 60):   # espalha a cor das bordas para dentro do vazio
            f = lambda x, e: np.stack([np.asarray(Image.fromarray(np.clip(x[..., c] * e, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / e for c in range(x.shape[-1])], -1)
            aw = f(w, 255); viz = f(acc, 1) / np.maximum(aw, 1e-4); novo = (w < 0.5) & (aw > 0.02)
            acc = np.where(novo, viz, acc); w = np.where(novo, 1, w).astype(np.float32)
        media = (rgb * al).sum((0, 1)) / max(1, al.sum()); acc = np.where(w > 0.5, acc, media)
        cor = np.where(al > 0.98, rgb, acc)
        if n[-3:-1] == '_l':   # a última linha se repete para baixo no jogo: some com o detalhe para não virar listras
            k = 70; faixa = cor[-k:]; larga = np.tile(faixa.mean(0, keepdims=True), (1, 3, 1)); nucleo = np.hanning(601); nucleo /= nucleo.sum(); W = cor.shape[1]
            liso = np.stack([np.convolve(larga[0, :, c], nucleo, 'same')[W:2 * W] for c in range(3)], -1)[None]
            t = np.linspace(0, 1, k)[:, None, None] ** .8; cor = cor.copy(); cor[-k:] = faixa * (1 - t) + liso * t
        Image.fromarray(np.concatenate([np.clip(cor, 0, 255), a[..., 3:4]], -1).astype('uint8'), 'RGBA').save(f'{out}/{n}.webp', quality=80, alpha_quality=85, method=6, exact=True)
    print(n, os.path.getsize(f'{out}/{n}.webp') // 1024, 'KB')
