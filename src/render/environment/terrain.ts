// CHÃO PROCEDURAL 2.5D: blocos extrudados com profundidade, topo temático com borda
// irregular, laterais em estratos, plataformas, paredes, quebráveis e perigos.
// Tudo que é estático vira UM mesh por material (geometria acumulada em Geo).
import {
  Color3, Color4, Matrix, Mesh, MeshBuilder, Quaternion, Scene, StandardMaterial, Vector3, type AbstractMesh,
} from '../babylon';
import type { LevelData, Solid } from '../../sim/types';
import type { Quality } from '../contracts';
import type { ThemeDef } from './themes';
import {
  brickTexture, glowCrackTexture, lavaTexture, platformTexture, poisonTexture, strataTexture, topTexture,
} from './textures';
import { LIFT, PREFIX, loadScenery, placeScenery, sceneryTexture, sculpted } from './scenery';
import { Geo, Rand, freezeMesh, hex, litMat, mix, noise1, shade, unlitMat } from './util';

/** Profundidade dos blocos de chão (frente → fundo). */
export const Z_FRONT = -3;
export const Z_BACK = 10;
const Z_WALL_BACK = 5;
const Y_BOTTOM = -14;

export interface TerrainHandle {
  meshes: Mesh[];               // estáticos (para sombras)
  receivers: Mesh[];
  breakables: Map<number, Mesh>;
  lightSpots: { x: number; y: number; z: number; color: Color3 }[];
  update(dt: number, t: number): void;
  breakSolid(id: number): void;
  dispose(): void;
}

interface Debris { m: AbstractMesh; vx: number; vy: number; vz: number; rx: number; life: number }

export function buildTerrain(scene: Scene, level: LevelData, th: ThemeDef, quality: Quality, rnd: Rand, maxLights: number, cast: (m: Mesh) => void = () => {}): TerrainHandle {
  const esc = sculpted(), lift = LIFT[level.theme];
  const own: { dispose(): void }[] = [];
  const meshes: Mesh[] = [];
  const seed = level.seed;
  const lightSpots: TerrainHandle['lightSpots'] = [];

  // ------------------------------------------------------------ materiais
  const strata = esc ? sceneryTexture(scene, `${level.theme}_face`) : strataTexture(scene, th, seed);
  const bodyMat = litMat('env_body_mat', scene, maxLights);
  bodyMat.diffuseTexture = strata;
  if (esc) { const k = { vila: 0.1, bosque: 0.4, catacumbas: 0.35, dunas: 0.1, cidadela: 0.45, picos: 0.12 }[level.theme]; bodyMat.emissiveColor = new Color3(k, k, k); }
  if (th.glowCracks && !esc) {
    const gc = glowCrackTexture(scene, th.glowCracks, seed);
    // rachaduras somadas DEPOIS da iluminação (não multiplicadas pela textura de estratos)
    bodyMat.emissiveTexture = gc; bodyMat.emissiveColor = Color3.Black(); bodyMat.useEmissiveAsIllumination = true;
    own.push(gc);
  }
  const topTex = esc ? sceneryTexture(scene, `${level.theme}_piso`) : topTexture(scene, th, seed);
  const topMat = litMat('env_top_mat', scene, maxLights);
  topMat.diffuseTexture = topTex;
  if (th.top === 'neve' && !esc) topMat.emissiveColor = new Color3(0.12, 0.1, 0.2);
  const platTex = platformTexture(scene, th, seed);
  const platMat = litMat('env_plat_mat', scene, maxLights);
  platMat.diffuseTexture = platTex;
  const brick = esc ? sceneryTexture(scene, `${level.theme}_face`) : brickTexture(scene, th, seed, false);
  const wallMat = litMat('env_wall_mat', scene, maxLights);
  wallMat.diffuseTexture = brick;
  const brickC = brickTexture(scene, th, seed, true);
  const breakMat = litMat('env_break_mat', scene, maxLights);
  breakMat.diffuseTexture = brickC;
  breakMat.emissiveColor = new Color3(0.08, 0.06, 0.03);
  own.push(strata, bodyMat, topTex, topMat, platTex, platMat, brick, wallMat, brickC, breakMat);

  // ------------------------------------------------------------ chão e paredes
  const body = new Geo(), top = new Geo(), walls = new Geo(), plats = new Geo();
  const lips = new Geo(), tufts = new Geo();   // bordas e moitas assadas
  const topUv = esc ? 8 : 4;
  const white = new Color3(1, 1, 1);
  const lipCol = hex(th.lip);
  const lipDark = shade(lipCol, 0.7);
  const jag = th.top === 'grama' ? 0.55 : th.top === 'neve' ? 0.45 : th.top === 'areia' ? 0.3 : 0.18;
  const tuft = th.top === 'grama' ? 0.22 : th.top === 'neve' ? 0.08 : 0.03;

  const grounds = level.solids.filter((s) => s.kind === 'ground' || s.kind === 'secret');
  /** Trechos [a,b] do topo de s que não estão cobertos por outro bloco apoiado em cima. */
  const openSpans = (s: Solid): [number, number][] => {
    let spans: [number, number][] = [[s.x, s.x + s.w]];
    for (const o of grounds) {
      if (o === s || Math.abs(o.y - (s.y + s.h)) > 0.05) continue;
      const a = o.x, b = o.x + o.w;
      spans = spans.flatMap(([p, q]): [number, number][] => {
        if (b <= p || a >= q) return [[p, q]];
        const out: [number, number][] = [];
        if (a > p) out.push([p, a]);
        if (b < q) out.push([b, q]);
        return out;
      });
    }
    return spans.filter(([p, q]) => q - p > 0.05);
  };

  /** Altura até onde a lateral de s (em x) fica escondida por um vizinho encostado. */
  const coveredTo = (s: Solid, x: number): number => {
    let c = -Infinity;
    for (const o of grounds) {
      if (o === s || o.y > s.y + 0.01 || o.y + o.h <= s.y) continue;
      if (Math.abs(o.x - x) < 0.02 || Math.abs(o.x + o.w - x) < 0.02) c = Math.max(c, o.y + o.h);
    }
    return c;
  };
  /** Borda pendente (frente e lados) e moitas de um trecho de topo. */
  const dress = (s: Solid, a: number, b: number, y: number, left: boolean, right: boolean): void => {
    const yt = y + 0.35, yb = y - 1.15, z = Z_FRONT - 0.05, w: [number, number, number] = [0, 0.5, -0.86];
    lips.quad([a, yb, z], [b, yb, z], [b, yt, z], [a, yt, z], w, [[a / 8, 0], [b / 8, 0], [b / 8, 1], [a / 8, 1]], [white, white, white, white]);
    const lado = (x: number, n: 1 | -1): void => {
      const za = n === 1 ? Z_FRONT : Z_BACK, zb = n === 1 ? Z_BACK : Z_FRONT;
      lips.quad([x, yb, za], [x, yb, zb], [x, yt, zb], [x, yt, za], [n * 0.86, 0.5, 0], [[za / 8, 0], [zb / 8, 0], [zb / 8, 1], [za / 8, 1]], [white, white, white, white]);
    };
    if (left) lado(a - 0.05, -1);
    if (right) lado(b + 0.05, 1);
    const r = new Rand(seed ^ Math.floor(s.x * 97 + a * 13));
    const passo = quality === 'baixa' ? 2.6 : 1.25;
    for (let x = a + 0.8; x < b - 0.8; x += r.range(0.4, 1.6) * passo) {
      if (level.hazards.some((h) => x > h.x - 1 && x < h.x + h.w + 1)) continue;
      // nunca na faixa de z em que se luta: ou na beirada da frente, ou atrás
      const frente = r.chance(0.3), zt = frente ? r.range(-2.9, -2.2) : r.range(1.6, 9), e = (frente ? 0.55 : 0.8) * r.range(0.7, 1.25);
      const k = Math.floor(r.next() * 4), u0 = r.chance(0.5) ? k / 4 : (k + 1) / 4, u1 = u0 === k / 4 ? (k + 1) / 4 : k / 4, c = shade(white, r.range(0.82, 1.08));
      tufts.quad([x - 0.75 * e, y - 0.03, zt], [x + 0.75 * e, y - 0.03, zt], [x + 0.75 * e, y + 1.5 * e, zt], [x - 0.75 * e, y + 1.5 * e, zt], [0, 1, 0], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], [shade(c, 0.6), shade(c, 0.6), c, c]);
    }
  };
  for (const s of grounds) {
    const x0 = s.x, x1 = s.x + s.w, y1 = s.y + s.h;
    const y0 = s.y <= 0.01 ? Y_BOTTOM : s.y;
    // frente: faixa superior (sombra de contato sob a borda) + corpo escurecendo para baixo
    const mid = Math.max(y0, y1 - 1.0);
    const low = s.y <= 0.01 ? Math.max(y0, mid - 5) : y0;
    const bands: [number, number, number, number][] = [[mid, y1, 0.72, 1]];   // [yb, yt, kTopo, kBase]
    if (s.y <= 0.01) {
      bands.push([low, mid, 1, 0.5]);
      if (low > y0) bands.push([y0, low, 0.5, 0.22]);
    } else if (mid > y0) bands.push([y0, mid, 1, 0.7]);
    const kAt = (y: number): number => {
      for (const [yb, yt, kt, kb] of bands) if (y >= yb - 1e-6 && y <= yt + 1e-6) return kb + (kt - kb) * ((y - yb) / Math.max(1e-6, yt - yb));
      return 1;
    };
    for (const [yb, yt, kt, kb] of bands) body.box(x0, yb, Z_FRONT, x1, yt, Z_BACK, 8, shade(white, kt), shade(white, kb), { front: true, bottom: s.y > 0.01 && yb === y0 });
    // laterais só no trecho exposto (evita costuras entre blocos vizinhos)
    const cl = Math.max(y0, coveredTo(s, x0)), cr = Math.max(y0, coveredTo(s, x1));
    if (cl < y1 - 0.01) body.box(x0, cl, Z_FRONT, x1, y1, Z_BACK, 8, shade(white, kAt(y1)), shade(white, kAt(cl)), { left: true });
    if (cr < y1 - 0.01) body.box(x0, cr, Z_FRONT, x1, y1, Z_BACK, 8, shade(white, kAt(y1)), shade(white, kAt(cr)), { right: true });
    // topo (somente trechos descobertos)
    for (const [a, b] of openSpans(s)) {
      top.box(a, y1, Z_FRONT, b, y1, Z_BACK, topUv, white, white, { top: true });
      if (esc) {
        dress(s, a, b, y1, a === x0 && cl < y1 - 0.05, b === x1 && cr < y1 - 0.05);
        continue;
      }
      addLip(top, a, b, y1, Z_FRONT - 0.03, seed + Math.floor(a * 13), lipCol, lipDark, jag, tuft);
      // lábios laterais curtos (borda de degrau exposta)
      if (a === x0 && cl < y1 - 0.05) addSideLip(top, x0, y1, -1, lipCol, lipDark, jag);
      if (b === x1 && cr < y1 - 0.05) addSideLip(top, x1, y1, 1, lipCol, lipDark, jag);
    }
  }
  for (const s of level.solids.filter((q) => q.kind === 'wall')) {
    walls.box(s.x, s.y, Z_FRONT + 0.4, s.x + s.w, s.y + s.h, Z_WALL_BACK, esc ? 8 : 2, white, shade(white, 0.7), { front: true, left: true, right: true, top: true });
  }
  for (const s of level.solids.filter((q) => q.kind === 'platform')) {
    const zf = -1.7, zb = 1.7;
    plats.box(s.x, s.y, zf, s.x + s.w, s.y + s.h, zb, 2, white, shade(white, 0.65), { front: true, left: true, right: true, top: true, bottom: true });
    // vigas de apoio sob as plataformas de madeira; mísulas de pedra nas outras
    const bc = th.platform === 'madeira' ? shade(white, 0.55) : shade(white, 0.75);
    for (const bx of [s.x + 0.35, s.x + s.w - 0.35]) {
      plats.box(bx - 0.12, s.y - 0.55, zf + 0.15, bx + 0.12, s.y, zf + 0.45, 2, bc, shade(bc, 0.6), { front: true, left: true, right: true });
    }
  }

  const mk = (g: Geo, name: string, mat: StandardMaterial): Mesh | null => {
    if (g.count === 0) return null;
    const m = g.build(name, scene); m.material = mat; freezeMesh(m); meshes.push(m); own.push(m); return m;
  };
  const receivers0: Mesh[] = [];
  const bodyMesh = mk(body, 'env_ground_body', bodyMat);
  const topMesh = mk(top, 'env_ground_top', topMat);
  mk(walls, 'env_walls', wallMat);
  const platMesh = mk(plats, 'env_platforms', platMat);
  let morto = false;
  if (esc) {
    for (const [g, nome, tex] of [[lips, 'env_lip', 'borda'], [tufts, 'env_tuft', 'tufo']] as const) {
      if (!g.count) continue;
      const t = sceneryTexture(scene, `${level.theme}_${tex}`, false); t.hasAlpha = true;
      const mat = litMat(nome + '_mat', scene, maxLights);
      mat.diffuseTexture = t; mat.specularColor = Color3.Black(); mat.emissiveColor = new Color3(0.12, 0.12, 0.12); mat.backFaceCulling = false;
      mat.alphaCutOff = 0.45; // hasAlpha + recorte: grava profundidade, não precisa ordenar
      const m = g.build(nome, scene); m.material = mat; freezeMesh(m); own.push(m, mat, t);
      if (nome === 'env_lip') receivers0.push(m);
    }
    const lista = level.solids.filter((q) => q.kind === 'platform');
    if (lista.length) void loadScenery(scene, `${PREFIX[level.theme]}_plat`).then((p) => {
      if (!p || morto) return;
      const alt = 0.62, k = alt / p.size.y, buf: number[] = [], prof = 3.1 / p.size.z;
      for (const s of lista) {
        const n = Math.max(1, Math.round(s.w / (p.size.x * k * 1.25))), sx = s.w / n / p.size.x;
        for (let i = 0; i < n; i++) {
          buf.push(sx, 0, 0, 0, 0, k, 0, 0, 0, 0, prof, 0, s.x + (i + 0.5) * (s.w / n), s.y + s.h - alt, 0, 1);
        }
      }
      const m = placeScenery(p, 'env_plat_sc', new Float32Array(buf), null, maxLights, lift);
      m.receiveShadows = true; cast(m); own.push(m);
      platMesh?.setEnabled(false);
    });
  }
  const receivers = [bodyMesh, topMesh, ...receivers0].filter((m): m is Mesh => !!m);
  for (const m of meshes) if (m.name === 'env_platforms' || m.name === 'env_walls') receivers.push(m);

  // ------------------------------------------------------------ quebráveis (um mesh cada)
  const breakables = new Map<number, Mesh>();
  for (const s of level.solids.filter((q) => q.kind === 'breakable')) {
    const g = new Geo();
    g.box(s.x, s.y, Z_FRONT + 0.3, s.x + s.w, s.y + s.h, Z_WALL_BACK, 1.6, white, shade(white, 0.75), { front: true, left: true, right: true, top: true });
    const m = g.build('env_breakable_' + s.id, scene);
    m.material = breakMat; freezeMesh(m);
    breakables.set(s.id ?? -1, m); own.push(m);
  }

  // ------------------------------------------------------------ perigos
  const groundTopAt = (x: number): number => {
    let best = -Infinity;
    for (const s of grounds) if (x >= s.x && x <= s.x + s.w && s.y <= 0.01) best = Math.max(best, s.y + s.h);
    return best;
  };
  const spikes = level.hazards.filter((h) => h.kind === 'espinhos');
  const lavas = level.hazards.filter((h) => h.kind === 'lava');
  const poisons = level.hazards.filter((h) => h.kind === 'veneno');
  const pits = level.hazards.filter((h) => h.kind === 'abismo');
  const animMats: { mat: StandardMaterial; speed: number; pulse: number }[] = [];

  if (spikes.length) {
    const spikeCol = level.theme === 'bosque' ? '#5a3f2a' : level.theme === 'catacumbas' ? '#cfc8ae' : level.theme === 'dunas' ? '#8e8a84' : '#9a96a8';
    const sm = MeshBuilder.CreateCylinder('env_spike', { height: 0.8, diameterTop: 0, diameterBottom: 0.32, tessellation: 5 }, scene);
    sm.position.y = 0.4; sm.bakeCurrentTransformIntoVertices();
    const smat = litMat('env_spike_mat', scene, maxLights);
    smat.diffuseColor = hex(spikeCol); smat.specularColor = new Color3(0.35, 0.35, 0.35); smat.specularPower = 24;
    sm.material = smat; sm.isPickable = false;
    const mats: number[] = [];
    const tmp = new Matrix();
    for (const h of spikes) {
      for (let x = h.x + 0.15; x < h.x + h.w; x += 0.32) for (let z = Z_FRONT + 0.25; z < 3.2; z += 0.55) {
        const s = rnd.range(0.7, 1.25);
        Matrix.ComposeToRef(new Vector3(s, s * rnd.range(0.8, 1.3), s),
          Quaternion.FromEulerAngles(rnd.range(-0.15, 0.15), rnd.range(0, 3), rnd.range(-0.15, 0.15)),
          new Vector3(x + rnd.range(-0.06, 0.06), h.y - 0.05, z + rnd.range(-0.1, 0.1)), tmp);
        for (let k = 0; k < 16; k++) mats.push(tmp.m[k]);
      }
    }
    sm.thinInstanceSetBuffer('matrix', new Float32Array(mats), 16, true);
    sm.thinInstanceRefreshBoundingInfo(false);
    freezeMesh(sm); meshes.push(sm); own.push(sm, smat);
  }

  const pool = (list: typeof lavas, name: string, makeTex: () => ReturnType<typeof lavaTexture>, emissive: Color3, light: Color3, speed: number, pulse: number) => {
    if (!list.length) return;
    const tex = makeTex();
    const g = new Geo();
    const c = white;
    for (const h of list) {
      const y = h.y + 0.07;
      // superfície (levemente afundada no chão) + cascata na frente do bloco
      g.quad([h.x, y, Z_FRONT - 0.04], [h.x + h.w, y, Z_FRONT - 0.04], [h.x + h.w, y, 4], [h.x, y, 4], [0, 1, 0],
        [[h.x / 2, 0], [(h.x + h.w) / 2, 0], [(h.x + h.w) / 2, 3.5], [h.x / 2, 3.5]], [c, c, c, c]);
      // escorridos na frente: línguas de larguras e comprimentos diferentes, com ponta arredondada
      const zf = Z_FRONT - 0.09, rr = new Rand(seed ^ Math.floor(h.x * 31));
      for (let x = h.x; x < h.x + h.w - 0.05;) {
        const lw = Math.min(h.x + h.w - x, rr.range(0.22, 0.6)), len = rr.range(0.45, 1.7), m = 5;
        let ant: [number, number] | null = null;
        for (let i = 0; i <= m; i++) {
          const t = i / m, yy = y - len * t, f = (1 - 0.35 * t) * Math.sqrt(Math.max(0.02, 1 - t ** 6)), cx = x + lw / 2, hw = (lw / 2 + 0.02) * f, k = 1 - 0.35 * t;
          const cc = new Color4(k, k, k, 1);
          const l = g.vert([cx - hw, yy, zf], [0, 0, -1], [(cx - hw) / 2, -yy / 2], cc), r2 = g.vert([cx + hw, yy, zf], [0, 0, -1], [(cx + hw) / 2, -yy / 2], cc);
          if (ant) { g.tri(l, r2, ant[1]); g.tri(l, ant[1], ant[0]); }
          ant = [l, r2];
        }
        x += lw;
      }
      lightSpots.push({ x: h.x + h.w / 2, y: h.y + 0.8, z: -1, color: light });
    }
    // sem iluminação: cor final = emissive (pulso ≤ 1) × textura
    const mat = new StandardMaterial(name + '_mat', scene);
    mat.specularColor = Color3.Black();
    mat.diffuseTexture = tex; mat.emissiveColor = emissive; mat.disableLighting = true;
    mat.zOffset = -1; // evita z-fighting com o topo do chão
    const m = g.build(name, scene); m.material = mat; freezeMesh(m);
    own.push(m, mat, tex);
    animMats.push({ mat, speed, pulse });
  };
  pool(lavas, 'env_lava', () => lavaTexture(scene, seed), new Color3(1, 1, 1), new Color3(1, 0.45, 0.1), 0.06, 0.12);
  pool(poisons, 'env_poison', () => poisonTexture(scene, seed), new Color3(1, 1, 1), new Color3(0.3, 1, 0.2), 0.035, 0.1);

  if (pits.length) {
    const g = new Geo();
    const deep = new Color4(0, 0, 0, 1);
    const rim = mix(hex(th.strata[2] ?? th.strata[0]), Color3.Black(), 0.75);
    for (const h of pits) {
      const hl = groundTopAt(h.x - 0.05), hr = groundTopAt(h.x + h.w + 0.05);
      const yt = Math.min(isFinite(hl) ? hl : 3, isFinite(hr) ? hr : 3) - 0.6;
      // fundo do poço (z = Z_BACK) e "escuridão" na frente
      g.quad([h.x, Y_BOTTOM, Z_BACK - 0.05], [h.x + h.w, Y_BOTTOM, Z_BACK - 0.05], [h.x + h.w, yt + 0.6, Z_BACK - 0.05], [h.x, yt + 0.6, Z_BACK - 0.05], [0, 0, -1],
        [[0, 0], [0, 0], [0, 0], [0, 0]], [deep, deep, rim, rim]);
      g.quad([h.x - 0.01, Y_BOTTOM, Z_FRONT - 0.02], [h.x + h.w + 0.01, Y_BOTTOM, Z_FRONT - 0.02], [h.x + h.w + 0.01, yt - 1.6, Z_FRONT - 0.02], [h.x - 0.01, yt - 1.6, Z_FRONT - 0.02], [0, 0, -1],
        [[0, 0], [0, 0], [0, 0], [0, 0]], [deep, deep, shade(rim, 0.6), shade(rim, 0.6)]);
      // chão do poço escuro (y baixo) para não ver o céu por baixo
      g.quad([h.x, -2.2, Z_FRONT], [h.x + h.w, -2.2, Z_FRONT], [h.x + h.w, -2.2, Z_BACK], [h.x, -2.2, Z_BACK], [0, 1, 0],
        [[0, 0], [0, 0], [0, 0], [0, 0]], [deep, deep, deep, deep]);
    }
    const mat = unlitMat('env_pit_mat', scene, true);
    const m = g.build('env_pits', scene); m.material = mat; freezeMesh(m);
    own.push(m, mat);
  }

  // ------------------------------------------------------------ animação de quebra
  const debris: Debris[] = [];
  let debrisBase: Mesh | null = null;

  return {
    meshes, receivers, breakables, lightSpots,
    update(dt, t) {
      for (const a of animMats) {
        const tex = a.mat.diffuseTexture as { uOffset: number; vOffset: number } | null;
        if (tex) { tex.uOffset = (tex.uOffset + dt * a.speed) % 1; tex.vOffset = (t * a.speed * 0.6) % 1; }
        const k = 1 - a.pulse + Math.sin(t * 2.3) * a.pulse;
        a.mat.emissiveColor.set(k, k, k);
      }
      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        d.life -= dt; d.vy -= 22 * dt;
        d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
        d.m.rotation.x += d.rx * dt; d.m.rotation.z += d.rx * 0.7 * dt;
        const s = Math.max(0, Math.min(1, d.life / 0.4));
        d.m.scaling.setAll(s);
        if (d.life <= 0) { d.m.dispose(); debris.splice(i, 1); }
      }
    },
    breakSolid(id) {
      const m = breakables.get(id);
      if (!m) return;
      breakables.delete(id);
      const bb = m.getBoundingInfo().boundingBox;
      const min = bb.minimumWorld, max = bb.maximumWorld;
      m.dispose();
      if (!debrisBase) {
        debrisBase = MeshBuilder.CreateBox('env_debris', { size: 1 }, scene);
        debrisBase.material = breakMat; debrisBase.isVisible = false; debrisBase.isPickable = false;
        own.push(debrisBase);
      }
      const n = quality === 'baixa' ? 6 : 12;
      for (let k = 0; k < n; k++) {
        const inst = debrisBase.createInstance('env_debris_i');
        const sz = rnd.range(0.25, 0.6);
        inst.scaling.setAll(sz);
        inst.position.set(rnd.range(min.x, max.x), rnd.range(min.y, max.y), rnd.range(Z_FRONT + 0.3, 0.5));
        debris.push({ m: inst, vx: rnd.range(-5, 5), vy: rnd.range(2, 8), vz: rnd.range(-3, 1), rx: rnd.range(-8, 8), life: rnd.range(0.7, 1.1) });
      }
    },
    dispose() {
      morto = true;
      for (const d of debris) d.m.dispose();
      debris.length = 0;
      for (const m of breakables.values()) m.dispose();
      for (const o of own.reverse()) o.dispose();
    },
  };
}

/** Borda irregular (grama/areia/pedra) pendendo na frente do topo. */
function addLip(g: Geo, x0: number, x1: number, y: number, z: number, seed: number, col: Color3, dark: Color3, jag: number, tuft: number): void {
  const step = 0.28;
  let prev: [number, number] | null = null;
  for (let x = x0; x <= x1 + 1e-6; x += step) {
    const xx = Math.min(x, x1);
    const edge = xx === x0 || xx >= x1 - 1e-6;
    const n = noise1(xx * 1.7, seed), n2 = noise1(xx * 6.1, seed + 3);
    const yb = y - (edge ? jag * 0.5 : jag * (0.35 + 0.65 * n) * (0.6 + 0.4 * n2));
    const yt = y + (edge ? 0.02 : tuft * n2);
    const t = g.vert([xx, yt, z], [0, 0.4, -1], [xx / 2, 1], col);
    const b = g.vert([xx, yb, z], [0, 0, -1], [xx / 2, 0.8], dark);
    if (prev) { g.tri(prev[1], b, t); g.tri(prev[1], t, prev[0]); }
    prev = [t, b];
    if (xx >= x1) break;
  }
}

/** Borda curta na lateral do bloco (vista de lado, para degraus). */
function addSideLip(g: Geo, x: number, y: number, side: 1 | -1, col: Color3, dark: Color3, jag: number): void {
  const xx = x + side * 0.03;
  const zs = [Z_FRONT, -1, 1, 3, 5, Z_BACK];
  let prev: [number, number] | null = null;
  for (const z of zs) {
    const t = g.vert([xx, y + 0.02, z], [side, 0, 0], [z / 2, 1], col);
    const b = g.vert([xx, y - jag * (0.5 + 0.3 * Math.sin(z * 2.3)), z], [side, 0, 0], [z / 2, 0.8], dark);
    if (prev) {
      // vista do lado +x: (z cresce para a direita)
      if (side === 1) { g.tri(prev[1], b, t); g.tri(prev[1], t, prev[0]); }
      else { g.tri(b, prev[1], prev[0]); g.tri(b, prev[0], t); }
    }
    prev = [t, b];
  }
}
