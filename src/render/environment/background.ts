// FUNDO PROCEDURAL 2.5D: céu em gradiente, sol/lua, estrelas, camadas de silhuetas
// geradas por ruído (z 20..200), nuvens móveis e cenários especiais por tema.
// Todo o fundo é não iluminado (cores pré-calculadas com névoa atmosférica) e não usa
// scene.fog — assim o plano de jogo (iluminado) se destaca claramente.
import {
  Color3, Color4, Constants, InstancedMesh, Matrix, Mesh, MeshBuilder, Quaternion, Scene, StandardMaterial, Vector3,
} from '@babylonjs/core';
import type { LevelData } from '../../sim/types';
import type { Quality } from '../contracts';
import { THEMES, type LayerDef, type ThemeDef } from './themes';
import { Geo, Rand, canvasTex, fbm1, freezeMesh, hex, mix, paint, ridge1, noise1, unlitMat, css, shade } from './util';

export interface BackgroundHandle {
  update(dt: number, camX: number, camY: number, time: number): void;
  dispose(): void;
}

interface Disposable { dispose(): void }

const SKY_Z = 420;

export function buildBackground(scene: Scene, level: LevelData, quality: Quality, rnd: Rand): BackgroundHandle {
  const th = THEMES[level.theme];
  const own: Disposable[] = [];
  const horizon = hex(th.horizon);
  const followers: { m: Mesh; kx: number; ky: number; ox: number; oy: number }[] = [];
  const updaters: ((dt: number, camX: number, camY: number, t: number) => void)[] = [];

  // ---------------------------------------------------------------- céu
  const skyTex = canvasTex('env_sky_tex', scene, 4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    for (const [t, c] of th.sky) gr.addColorStop(t, c);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { mip: false });
  const skyMat = unlitMat('env_sky_mat', scene);
  skyMat.diffuseTexture = skyTex; // com disableLighting: cor = emissive(branco) * textura
  skyMat.freeze();
  const sky = MeshBuilder.CreatePlane('env_sky', { width: 1400, height: 560 }, scene);
  sky.material = skyMat; sky.isPickable = false; sky.infiniteDistance = false;
  sky.applyFog = false;
  own.push(sky, skyMat, skyTex);
  followers.push({ m: sky, kx: 1, ky: 1, ox: 0, oy: -40 });
  sky.position.z = SKY_Z;

  // ---------------------------------------------------------------- estrelas
  if (th.stars > 0) {
    const starTex = canvasTex('env_star_tex', scene, 512, 512, (g, w, h) => {
      const r = new Rand(level.seed ^ 0x5157);
      for (let k = 0; k < th.stars; k++) {
        const x = r.next() * w, y = r.next() * h, big = r.chance(0.08);
        const rad = big ? r.range(1.6, 2.6) : r.range(0.5, 1.2);
        const gr = g.createRadialGradient(x, y, 0, x, y, rad * 2.5);
        const col = r.pick(['255,255,255', '220,210,255', '200,230,255', '255,230,240']);
        gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(0.4, `rgba(${col},0.6)`); gr.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = gr; g.fillRect(x - rad * 3, y - rad * 3, rad * 6, rad * 6);
        if (big) { g.fillStyle = `rgba(${col},0.5)`; g.fillRect(x - rad * 4, y - 0.5, rad * 8, 1); g.fillRect(x - 0.5, y - rad * 4, 1, rad * 8); }
      }
    }, { alpha: true, wrap: true });
    starTex.uScale = 3; starTex.vScale = 1.2;
    const starMat = unlitMat('env_star_mat', scene);
    starMat.diffuseTexture = starTex; starMat.useAlphaFromDiffuseTexture = true;
    starMat.alphaMode = Constants.ALPHA_ADD; starMat.alpha = 0.95;
    const stars = MeshBuilder.CreatePlane('env_stars', { width: 1400, height: 330 }, scene);
    stars.material = starMat; stars.isPickable = false; stars.position.z = SKY_Z - 10;
    own.push(stars, starMat, starTex);
    followers.push({ m: stars, kx: 1, ky: 1, ox: 0, oy: 70 });
    updaters.push((_dt, _x, _y, t) => { starMat.alpha = 0.8 + 0.2 * Math.sin(t * 1.7); });
  }

  // ---------------------------------------------------------------- sol / lua
  const disc = th.sun ?? th.moon;
  if (disc) {
    const isSun = !!th.sun;
    const col = hex(disc.color);
    const tex = canvasTex('env_sun_tex', scene, 256, 256, (g, w) => {
      const r = w / 2;
      const gr = g.createRadialGradient(r, r, 0, r, r, r);
      const core = isSun ? 0.16 : 0.2;
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(core, css(mix(col, Color3.White(), 0.4), 1));
      gr.addColorStop(core + 0.02, css(col, isSun ? 0.55 : 0.35));
      gr.addColorStop(0.45, css(col, isSun ? 0.18 : 0.1));
      gr.addColorStop(1, css(col, 0));
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
      if (!isSun) { // crateras suaves da lua
        const rr = new Rand(77);
        for (let k = 0; k < 7; k++) {
          const a = rr.next() * Math.PI * 2, d = rr.next() * r * 0.14;
          g.fillStyle = 'rgba(120,110,150,0.25)';
          g.beginPath(); g.arc(r + Math.cos(a) * d, r + Math.sin(a) * d, rr.range(3, 8), 0, Math.PI * 2); g.fill();
        }
      }
    }, { alpha: true });
    const mat = unlitMat('env_sun_mat', scene);
    mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true; mat.alphaMode = Constants.ALPHA_ADD;
    const size = disc.size * (isSun ? 5 * (th.sun?.glow ?? 1) : 5);
    const sun = MeshBuilder.CreatePlane('env_sun', { size }, scene);
    sun.material = mat; sun.isPickable = false; sun.position.z = SKY_Z - 20;
    own.push(sun, mat, tex);
    followers.push({ m: sun, kx: 0.97, ky: 0.9, ox: disc.dx, oy: disc.y });
  }

  // ---------------------------------------------------------------- camadas de silhuetas
  const x0 = -260, x1 = level.width + 260;
  const layerMat = unlitMat('env_layer_mat', scene);
  layerMat.backFaceCulling = false;
  layerMat.freeze();
  own.push(layerMat);
  const layerCount = quality === 'baixa' ? Math.min(3, th.layers.length) : th.layers.length;
  // em 'baixa' mantém as camadas mais distantes e a mais próxima
  const layers = quality === 'baixa' && th.layers.length > 3
    ? [th.layers[0], th.layers[Math.floor(th.layers.length / 2)], th.layers[th.layers.length - 1]]
    : th.layers.slice(0, layerCount);
  const glowBase = level.theme === 'cidadela' ? hex('#ff5a1a') : null;
  layers.forEach((L, li) => {
    const m = buildLayer(scene, L, li, x0, x1, level.seed, horizon, glowBase);
    m.material = layerMat;
    own.push(m);
    // parallax extra: as camadas distantes acompanham parte do movimento da câmera
    const k = Math.min(0.55, L.z / 360);
    followers.push({ m, kx: k, ky: k * 0.9, ox: 0, oy: 0 });
  });

  // ---------------------------------------------------------------- nuvens
  if (th.clouds) {
    const C = th.clouds;
    const n = Math.max(2, Math.round(C.count * (quality === 'baixa' ? 0.5 : quality === 'alta' ? 1.3 : 1)));
    const ctex = canvasTex('env_cloud_tex', scene, 256, 128, (g, w, h) => {
      const r = new Rand(level.seed ^ 0xc10d);
      for (let k = 0; k < 26; k++) {
        const x = w * (0.18 + 0.64 * r.next());
        const edge = 1 - Math.abs(x / w - 0.5) * 2;          // 1 no centro, 0 nas pontas
        const y = h * (0.66 - 0.22 * edge * r.range(0.5, 1));
        // raio limitado para o puff nunca encostar na borda da textura (evita corte reto)
        const rad = Math.min(r.range(12, 30) * (0.45 + 0.55 * edge), h - y - 3, y - 3, x - 3, w - x - 3);
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        const shadeV = Math.round(255 - 28 * (y / h));
        gr.addColorStop(0, `rgba(${shadeV},${shadeV},${shadeV},1)`);
        gr.addColorStop(0.55, `rgba(${shadeV},${shadeV},${shadeV},0.7)`);
        gr.addColorStop(1, `rgba(${shadeV},${shadeV},${shadeV},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
      }
    }, { alpha: true });
    const cmat = unlitMat('env_cloud_mat', scene);
    cmat.diffuseTexture = ctex; cmat.useAlphaFromDiffuseTexture = true;
    cmat.emissiveColor = hex(C.color); cmat.alpha = C.opacity;
    const base = MeshBuilder.CreatePlane('env_cloud', { width: 1, height: 0.5 }, scene);
    base.material = cmat; base.isPickable = false; base.isVisible = false; // só instâncias aparecem
    own.push(base, cmat, ctex);
    const clouds: { inst: InstancedMesh; speed: number }[] = [];
    for (let k = 0; k < n; k++) {
      const inst = base.createInstance('env_cloud_' + k);
      const z = rnd.range(110, 200);
      const sc = rnd.range(40, 80) * (z / 150);
      inst.scaling.set(sc * (rnd.chance(0.5) ? -1 : 1), sc, 1);
      inst.position.set(rnd.range(x0, x1), rnd.range(C.yMin, C.yMax), z);
      inst.isPickable = false;
      clouds.push({ inst, speed: rnd.range(0.6, 2.2) });
    }
    updaters.push((dt, camX) => {
      for (const c of clouds) {
        c.inst.position.x += c.speed * dt;
        const span = 420;
        if (c.inst.position.x > camX + span) c.inst.position.x -= span * 2;
        else if (c.inst.position.x < camX - span) c.inst.position.x += span * 2;
      }
    });
  }

  // ---------------------------------------------------------------- especiais por tema
  const special = buildSpecial(scene, level, th, quality, rnd, horizon);
  own.push(...special.own);
  updaters.push(...special.updaters);

  return {
    update(dt, camX, camY, time) {
      for (const f of followers) {
        f.m.position.x = camX * f.kx + f.ox;
        f.m.position.y = camY * f.ky + f.oy;
      }
      for (const u of updaters) u(dt, camX, camY, time);
    },
    dispose() { for (const d of own.reverse()) d.dispose(); },
  };
}

/** Uma camada de silhueta (fita vertical) com relevo gerado por ruído. */
function buildLayer(scene: Scene, L: LayerDef, li: number, x0: number, x1: number, seed: number, horizon: Color3, glowBase: Color3 | null): Mesh {
  const geo = new Geo();
  const s = (seed + li * 977) | 0;
  const step = Math.max(0.6, L.z / 45);
  const haze = Math.min(0.6, L.z / 420);
  const base = mix(hex(L.color), horizon, haze);
  const top = shade(base, 1.18);
  let bot = mix(base, horizon, 0.5);
  if (glowBase) bot = mix(base, glowBase, 0.55 - li * 0.1);
  const snow = L.snowColor ? mix(hex(L.snowColor), horizon, haze * 0.6) : null;
  const yBot = -170;
  const height = (x: number): number => {
    const f = x * L.freq;
    switch (L.kind) {
      case 'montanha': return Math.pow(ridge1(f, s, 5), 1.3);
      case 'serra': { const r = ridge1(f * 1.4, s, 6); return Math.pow(r, 1.7) * 0.9 + 0.1 * noise1(x * 0.8, s + 5); }
      case 'colina': return fbm1(f, s, 3);
      case 'duna': { const v = fbm1(f, s, 2); return 0.25 + 0.75 * v * (0.75 + 0.25 * Math.sin(f * 9 + v * 3)); }
      case 'mesa': { const v = fbm1(f, s, 3); return v > 0.55 ? 0.82 + 0.04 * noise1(x * 0.3, s) : v * 0.55; }
      case 'floresta': {
        const crowns = Math.abs(Math.sin(x * L.freq * 9 + noise1(x * 0.1, s) * 6));
        return 0.45 * fbm1(f, s, 2) + 0.55 * Math.pow(crowns, 0.5);
      }
      case 'pinheiros': {
        const pw = 1.2 + L.z / 30;
        const i = Math.floor(x / pw); const t = x / pw - i;
        const tooth = 1 - Math.abs(2 * t - 1);
        return 0.35 * fbm1(f, s, 2) + 0.65 * tooth * (0.55 + 0.45 * noise1(i * 1.7, s + 9));
      }
      case 'caverna': return ridge1(f, s, 4);
    }
  };
  let prev: { t: number; m: number; b: number } | null = null;
  for (let x = x0; x <= x1 + step; x += step) {
    const hn = height(x);
    const y = L.base + L.amp * hn;
    const cTop = snow && L.snow !== undefined && hn > L.snow ? mix(top, snow, Math.min(1, (hn - L.snow) / 0.12)) : top;
    const ym = y - Math.max(1.5, L.amp * 0.14);
    const t = geo.vert([x, y, L.z], [0, 0, -1], [0, 0], cTop);
    const m = geo.vert([x, ym, L.z], [0, 0, -1], [0, 0], base);
    const b = geo.vert([x, yBot, L.z], [0, 0, -1], [0, 0], bot);
    if (prev) {
      // (BL, BR, TR) e (BL, TR, TL) — vistos da câmera
      geo.tri(prev.m, m, t); geo.tri(prev.m, t, prev.t);
      geo.tri(prev.b, b, m); geo.tri(prev.b, m, prev.m);
    }
    prev = { t, m, b };
  }
  const mesh = geo.build('env_layer_' + li, scene);
  mesh.alwaysSelectAsActiveMesh = true;
  return mesh;
}

/** Protótipo de silhueta + thin instances com cor por instância (névoa por distância). */
function silhouetteInstances(scene: Scene, name: string, proto: Mesh, mat: StandardMaterial,
  items: { x: number; y: number; z: number; s: number; sy?: number; rotZ?: number; col: Color3 }[]): Mesh {
  proto.material = mat;
  proto.isPickable = false;
  const mats = new Float32Array(items.length * 16);
  const cols = new Float32Array(items.length * 4);
  items.forEach((it, k) => {
    const m = Matrix.Compose(new Vector3(it.s, it.sy ?? it.s, it.s), Quaternion.RotationAxis(Vector3.Forward(), it.rotZ ?? 0), new Vector3(it.x, it.y, it.z));
    m.copyToArray(mats, k * 16);
    cols.set([it.col.r, it.col.g, it.col.b, 1], k * 4);
  });
  proto.thinInstanceSetBuffer('matrix', mats, 16, false);
  proto.thinInstanceSetBuffer('color', cols, 4, true);
  proto.thinInstanceRefreshBoundingInfo(false);
  proto.alwaysSelectAsActiveMesh = true;
  proto.name = name;
  instBuffers.set(proto, mats);
  return proto;
}
const instBuffers = new WeakMap<Mesh, Float32Array>();

function merged(parts: Mesh[], name: string): Mesh {
  const m = Mesh.MergeMeshes(parts, true, true);
  if (!m) throw new Error('falha ao mesclar ' + name);
  m.name = name;
  return m;
}

function buildSpecial(scene: Scene, level: LevelData, th: ThemeDef, quality: Quality, rnd: Rand, horizon: Color3): {
  own: Disposable[]; updaters: ((dt: number, camX: number, camY: number, t: number) => void)[];
} {
  const own: Disposable[] = [];
  const updaters: ((dt: number, camX: number, camY: number, t: number) => void)[] = [];
  const W = level.width;
  const q = quality === 'baixa' ? 0.5 : quality === 'alta' ? 1.4 : 1;
  const haze = (c: Color3, z: number) => mix(c, horizon, Math.min(0.75, z / 260));

  if (level.theme === 'bosque') {
    // troncos gigantes atrás do plano de jogo (sensação de floresta densa)
    const mat = unlitMat('env_trunk_mat', scene); own.push(mat);
    const trunk = paint(MeshBuilder.CreateCylinder('p', { height: 1, diameterTop: 0.7, diameterBottom: 1, tessellation: 7 }, scene), Color3.White());
    trunk.position.y = 0.5; trunk.bakeCurrentTransformIntoVertices();
    const items: { x: number; y: number; z: number; s: number; sy: number; col: Color3 }[] = [];
    for (let x = -30; x < W + 30; x += rnd.range(5, 11) / q) {
      const z = rnd.range(13, 34);
      items.push({ x, y: -20, z, s: rnd.range(1.2, 2.4), sy: 70, col: haze(mix(hex('#2a2016'), hex('#3a4a30'), rnd.next()), z * 2.2) });
    }
    own.push(silhouetteInstances(scene, 'env_trunks', trunk, mat, items));
    // feixes de luz dourada filtrada
    const shaftTex = canvasTex('env_shaft_tex', scene, 64, 256, (g, w, h) => {
      const gx = g.createLinearGradient(0, 0, w, 0);
      gx.addColorStop(0, 'rgba(255,230,160,0)'); gx.addColorStop(0.5, 'rgba(255,230,160,1)'); gx.addColorStop(1, 'rgba(255,230,160,0)');
      g.fillStyle = gx; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-in';
      const gy = g.createLinearGradient(0, 0, 0, h);
      gy.addColorStop(0, 'rgba(0,0,0,0.9)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gy; g.fillRect(0, 0, w, h);
    }, { alpha: true });
    const smat = unlitMat('env_shaft_mat', scene);
    smat.diffuseTexture = shaftTex; smat.useAlphaFromDiffuseTexture = true; smat.alphaMode = Constants.ALPHA_ADD;
    smat.emissiveColor = new Color3(0.55, 0.45, 0.25); smat.backFaceCulling = false;
    const shaft = MeshBuilder.CreatePlane('env_shaft', { width: 1, height: 1 }, scene);
    shaft.material = smat; shaft.isVisible = false; shaft.isPickable = false;
    own.push(shaft, smat, shaftTex);
    const shafts: InstancedMesh[] = [];
    for (let x = 0; x < W; x += rnd.range(14, 26) / q) {
      const s = shaft.createInstance('env_shaft_i');
      s.scaling.set(rnd.range(3, 7), 46, 1);
      s.position.set(x, 12, rnd.range(10, 26));
      s.rotation.z = -0.38;
      shafts.push(s);
    }
    updaters.push((_dt, _x, _y, t) => { smat.alpha = 0.75 + 0.25 * Math.sin(t * 0.6); });
  }

  if (level.theme === 'catacumbas') {
    // parede de fundo de cripta com nichos em arco
    const wallTex = canvasTex('env_crypt_tex', scene, 512, 256, (g, w, h) => {
      g.fillStyle = '#132626'; g.fillRect(0, 0, w, h);
      const r = new Rand(31);
      for (let y = 0; y < h; y += 16) for (let x = -((y / 16) % 2) * 20; x < w; x += 40) {
        const v = r.range(0.75, 1.1);
        g.fillStyle = `rgb(${Math.round(30 * v)},${Math.round(54 * v)},${Math.round(54 * v)})`;
        g.fillRect(x + 1, y + 1, 38, 14);
      }
      // nichos em arco com ossos/caveiras
      for (let k = 0; k < 4; k++) {
        const cx = 64 + k * 128, top = 70, bw = 70;
        g.fillStyle = '#050c0c';
        g.beginPath(); g.moveTo(cx - bw / 2, 230); g.lineTo(cx - bw / 2, top + bw / 2); g.arc(cx, top + bw / 2, bw / 2, Math.PI, 0); g.lineTo(cx + bw / 2, 230); g.fill();
        g.strokeStyle = '#2f5250'; g.lineWidth = 5; g.stroke();
        for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
          g.fillStyle = r.chance(0.6) ? '#8f9a86' : '#5f6a5c';
          g.beginPath(); g.arc(cx - 24 + i * 16, 150 + j * 24, 6, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#050c0c'; g.fillRect(cx - 27 + i * 16, 150 + j * 24, 2, 2); g.fillRect(cx - 22 + i * 16, 150 + j * 24, 2, 2);
        }
      }
    }, { wrap: true });
    wallTex.uScale = (W + 400) / 64; wallTex.vScale = 4;
    const wmat = unlitMat('env_crypt_mat', scene);
    wmat.diffuseTexture = wallTex; wmat.emissiveColor = new Color3(0.75, 0.85, 0.85);
    const wall = MeshBuilder.CreatePlane('env_crypt_wall', { width: W + 400, height: 128 }, scene);
    wall.position.set(W / 2, 30, 70); wall.material = wmat; wall.isPickable = false;
    own.push(wall, wmat, wallTex);
    // colunata com arcos (recortada por alfa) mais à frente
    const arcTex = canvasTex('env_arch_tex', scene, 256, 256, (g, w, h) => {
      g.fillStyle = '#0a1414'; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.moveTo(40, h); g.lineTo(40, 110); g.arc(128, 110, 88, Math.PI, 0); g.lineTo(216, h); g.fill();
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = '#1d3535'; g.lineWidth = 8;
      g.beginPath(); g.arc(128, 110, 92, Math.PI, 0); g.stroke();
      for (let y = 10; y < h; y += 26) { g.fillStyle = '#132424'; g.fillRect(0, y, 34, 3); g.fillRect(222, y, 34, 3); }
    }, { alpha: true, wrap: true });
    arcTex.uScale = (W + 300) / 18; arcTex.vScale = 1;
    const amat = unlitMat('env_arch_mat', scene);
    amat.diffuseTexture = arcTex; arcTex.hasAlpha = true; amat.emissiveColor = new Color3(1, 1, 1);
    const arches = MeshBuilder.CreatePlane('env_arches', { width: W + 300, height: 18 }, scene);
    arches.position.set(W / 2, 7, 34); arches.material = amat; arches.isPickable = false;
    own.push(arches, amat, arcTex);
    // teto com estalactites
    const ceil = new Geo();
    const cc = hex('#081212');
    let prev: [number, number] | null = null;
    for (let x = -200; x <= W + 200; x += 1.2) {
      const hn = Math.pow(ridge1(x * 0.12, level.seed + 3, 3), 3);
      const y = 21 - hn * 7 - noise1(x * 0.05, 9) * 2;
      const a = ceil.vert([x, y, 30], [0, 0, -1], [0, 0], cc);
      const b = ceil.vert([x, 140, 30], [0, 0, -1], [0, 0], cc);
      if (prev) { ceil.tri(prev[0], a, b); ceil.tri(prev[0], b, prev[1]); }
      prev = [a, b];
    }
    const cmat = unlitMat('env_ceil_mat', scene); cmat.backFaceCulling = false;
    const cm = ceil.build('env_ceiling', scene); cm.material = cmat;
    own.push(cm, cmat);
    // pilares escuros próximos
    const pmat = unlitMat('env_pillar_mat', scene); own.push(pmat);
    const pillar = merged([
      paint(MeshBuilder.CreateBox('a', { width: 1.6, height: 1, depth: 1.6 }, scene), Color3.White()),
    ], 'env_pillar');
    const items: { x: number; y: number; z: number; s: number; sy: number; col: Color3 }[] = [];
    for (let x = 0; x < W; x += rnd.range(9, 16) / q) items.push({ x, y: 8, z: rnd.range(14, 22), s: rnd.range(1, 1.6), sy: 40, col: hex('#0d1c1c') });
    own.push(silhouetteInstances(scene, 'env_pillars', pillar, pmat, items));
  }

  if (level.theme === 'dunas') {
    const mat = unlitMat('env_pyr_mat', scene); own.push(mat);
    // pirâmide: lado iluminado + lado em sombra (cores de vértice)
    const g = new Geo();
    const lit = new Color3(1, 1, 1), dark = new Color3(0.68, 0.6, 0.56);
    g.vert([-1, 0, 0], [0, 0, -1], [0, 0], dark); g.vert([0, 0, -0.5], [0, 0, -1], [0, 0], dark); g.vert([0, 1, 0], [0, 0, -1], [0, 0], dark);
    g.tri(0, 1, 2);
    g.vert([0, 0, -0.5], [0, 0, -1], [0, 0], lit); g.vert([1, 0, 0], [0, 0, -1], [0, 0], lit); g.vert([0, 1, 0], [0, 0, -1], [0, 0], lit);
    g.tri(3, 4, 5);
    const pyr = g.build('env_pyr', scene);
    const items: { x: number; y: number; z: number; s: number; sy: number; col: Color3 }[] = [];
    for (let x = -60; x < W + 60; x += rnd.range(60, 120)) {
      const z = rnd.range(150, 190); const s = rnd.range(18, 34);
      items.push({ x, y: -2, z, s, sy: s * 0.75, col: haze(hex('#d9a56a'), z) });
    }
    own.push(silhouetteInstances(scene, 'env_pyramids', pyr, mat, items));
    // colunas de ruína distantes
    const cmat = unlitMat('env_dcol_mat', scene); own.push(cmat);
    const col = merged([
      paint(MeshBuilder.CreateCylinder('a', { height: 1, diameter: 0.18, tessellation: 6 }, scene), Color3.White()),
    ], 'env_dcol');
    const citems: { x: number; y: number; z: number; s: number; sy: number; col: Color3 }[] = [];
    for (let x = 0; x < W; x += rnd.range(10, 30) / q) {
      const z = rnd.range(40, 80);
      citems.push({ x, y: rnd.range(-2, 1), z, s: rnd.range(8, 12), sy: rnd.range(6, 14), col: haze(hex('#b98a58'), z) });
    }
    own.push(silhouetteInstances(scene, 'env_dcols', col, cmat, citems));
  }

  if (level.theme === 'cidadela') {
    // brilho de magma no horizonte: quad aditivo com cor de vértice (preto em cima = nada somado)
    const gg = new Geo();
    const top = new Color4(0, 0, 0, 1), mid = new Color4(0.55, 0.16, 0.03, 1), bot = new Color4(0.9, 0.42, 0.1, 1);
    const gx0 = -350, gx1 = W + 350;
    gg.quad([gx0, -5, 0], [gx1, -5, 0], [gx1, 35, 0], [gx0, 35, 0], [0, 0, -1], [[0, 0], [0, 0], [0, 0], [0, 0]], [mid, mid, top, top]);
    gg.quad([gx0, -45, 0], [gx1, -45, 0], [gx1, -5, 0], [gx0, -5, 0], [0, 0, -1], [[0, 0], [0, 0], [0, 0], [0, 0]], [bot, bot, mid, mid]);
    const glow = gg.build('env_magma_glow', scene);
    const gmat = unlitMat('env_magma_mat', scene);
    gmat.alphaMode = Constants.ALPHA_ADD; gmat.alpha = 0.99;
    glow.position.z = 200; glow.material = gmat; glow.alwaysSelectAsActiveMesh = true;
    own.push(glow, gmat);
    updaters.push((_dt, _x, camY, t) => { gmat.alpha = 0.85 + 0.15 * Math.sin(t * 1.3) * Math.sin(t * 0.7 + 1); glow.position.y = camY * 0.5 - 6; });
    // torres negras com janelas incandescentes
    const tg = new Geo();
    const black = new Color3(1, 1, 1);
    tg.box(-1, 0, -1, 1, 10, 1, 1, black, black, { front: true, left: true, right: true });
    tg.box(-1.3, 10, -1.3, 1.3, 11, 1.3, 1, black, black, { front: true, left: true, right: true, top: true });
    // agulha
    const a = tg.vert([-1.3, 11, -1.3], [0, 0, -1], [0, 0], black), b = tg.vert([1.3, 11, -1.3], [0, 0, -1], [0, 0], black), c = tg.vert([0, 17, 0], [0, 0, -1], [0, 0], black);
    tg.tri(a, b, c);
    const win = new Color4(12, 4, 1.5, 1); // multiplicado pela cor da instância (bem escura) → laranja
    for (let k = 0; k < 4; k++) {
      const y = 2 + k * 2.1; const w0 = (k % 2 ? 0.2 : -0.5);
      tg.quad([w0, y, -1.01], [w0 + 0.3, y, -1.01], [w0 + 0.3, y + 0.8, -1.01], [w0, y + 0.8, -1.01], [0, 0, -1], [[0, 0], [0, 0], [0, 0], [0, 0]], [win, win, win, win]);
    }
    const tower = tg.build('env_tower', scene);
    const tmat = unlitMat('env_tower_mat', scene); own.push(tmat);
    const items: { x: number; y: number; z: number; s: number; sy: number; col: Color3 }[] = [];
    for (let x = -80; x < W + 80; x += rnd.range(16, 34) / q) {
      const z = rnd.range(45, 160);
      items.push({ x, y: -12, z, s: rnd.range(1.4, 2.6) * (z / 90), sy: rnd.range(1.6, 3) * (z / 90), col: mix(hex('#0b0405'), horizon, Math.min(0.45, z / 400)) });
    }
    own.push(silhouetteInstances(scene, 'env_towers', tower, tmat, items));
  }

  if (level.theme === 'picos') {
    // ilhas flutuantes de cristal que balançam suavemente
    const g = new Geo();
    const rock = new Color3(0.32, 0.27, 0.5), rockD = new Color3(0.16, 0.13, 0.3), snow = new Color3(0.85, 0.82, 1);
    const seg = 9;
    const top0: number[] = [], bottom = g.vert([0, -4.5, 0], [0, 0, -1], [0, 0], rockD);
    for (let k = 0; k <= seg; k++) {
      const a = Math.PI + (k / seg) * Math.PI; // meia volta voltada para a câmera
      const x = Math.cos(a) * 2.2, z = Math.sin(a) * 1.2;
      top0.push(g.vert([x, 0.25 * Math.sin(k * 2.1), z], [0, 0, -1], [0, 0], rock));
    }
    for (let k = 0; k < seg; k++) g.tri(top0[k], bottom, top0[k + 1]);
    // tampa de neve
    const sc = g.vert([0, 0.5, 0.4], [0, 1, 0], [0, 0], snow);
    for (let k = 0; k < seg; k++) {
      const a = g.vert([Math.cos(Math.PI + (k / seg) * Math.PI) * 2.25, 0.32, Math.sin(Math.PI + (k / seg) * Math.PI) * 1.2], [0, 1, 0], [0, 0], snow);
      const b = g.vert([Math.cos(Math.PI + ((k + 1) / seg) * Math.PI) * 2.25, 0.32, Math.sin(Math.PI + ((k + 1) / seg) * Math.PI) * 1.2], [0, 1, 0], [0, 0], snow);
      g.tri(a, b, sc);
    }
    // cristais (cor de vértice > 1 = brilho, sem iluminação)
    const cr = new Color4(1.6, 2.4, 3, 1), crD = new Color4(0.7, 1.2, 1.9, 1);
    for (const [cx, h, w] of [[-0.6, 2.2, 0.35], [0.1, 3.2, 0.45], [0.8, 1.6, 0.3], [-1.3, 1.2, 0.25]] as const) {
      const p0 = g.vert([cx - w, 0.3, 0], [0, 0, -1], [0, 0], crD), p1 = g.vert([cx, 0.3, -w * 0.6], [0, 0, -1], [0, 0], cr);
      const p2 = g.vert([cx + w, 0.3, 0], [0, 0, -1], [0, 0], crD), tip = g.vert([cx + w * 0.2, 0.3 + h, 0], [0, 0, -1], [0, 0], cr);
      g.tri(p0, p1, tip); g.tri(p1, p2, tip);
    }
    const island = g.build('env_island', scene);
    const imat = unlitMat('env_island_mat', scene); imat.backFaceCulling = false; own.push(imat);
    const base: { x: number; y: number; z: number; s: number; col: Color3; ph: number }[] = [];
    for (let x = -60; x < W + 60; x += rnd.range(14, 30) / q) {
      const z = rnd.range(55, 160);
      base.push({ x, y: rnd.range(14, 34) + z * 0.15, z, s: rnd.range(0.9, 2) * (0.5 + z / 110), col: mix(Color3.White(), hex('#4a3a8a'), Math.min(0.7, z / 200)), ph: rnd.range(0, 6.28) });
    }
    own.push(silhouetteInstances(scene, 'env_islands', island, imat, base));
    const mats = instBuffers.get(island);
    updaters.push((_dt, _x, _y, t) => {
      if (!mats) return;
      // só a translação y muda (escala uniforme, sem rotação) — atualiza in-place
      for (let k = 0; k < base.length; k++) mats[k * 16 + 13] = base[k].y + Math.sin(t * 0.5 + base[k].ph) * 0.8;
      island.thinInstanceBufferUpdated('matrix');
    });
  }
  return { own, updaters };
}
