// Construtores procedurais de equipamento para o humanoide.
// Cada peça é montada com primitivas low-poly e presa aos ossos do rig.
// Convenções de montagem (espaço local do "grip" da mão):
//   - espada: lâmina ao longo de +z (perpendicular ao punho), face plana voltada para ±x
//   - cajado: haste ao longo de +y (topo = +y)
//   - adagas: lâmina ao longo de -y (prolongamento do braço)
//   - arco:   (mão esquerda) braços ao longo de ±z, corda do lado +y, barriga do arco em 0
import { Vector3 } from '@babylonjs/core';
import type { Mesh, TransformNode } from '@babylonjs/core';
import type { Appearance, EquipSlot } from '../../sim/types';
import { Kit, PI, arcPath, dyn, shade, stretchBetween } from './kit';
import type { PartOpts } from './kit';
import { BODY } from './rigTypes';
import type { BaseParts, HumanBones, WeaponVisual } from './rigTypes';

/** Resultado de montar uma peça: o rig guarda para remover depois. */
export interface EquipBuild {
  weapon?: WeaponVisual;
  /** quais partes base esconder enquanto esta peça estiver equipada */
  hides?: (keyof BaseParts)[];
}

/** Família do modelo: 'espada_larga' -> 'espada'. */
export function family(model: string): string {
  const i = model.indexOf('_');
  return i < 0 ? model : model.slice(0, i);
}
/** Variante do modelo: 'espada_larga' -> 'larga'. */
function variant(model: string): string {
  const i = model.indexOf('_');
  return i < 0 ? '' : model.slice(i + 1);
}

/** Opções de material para partes de destaque (accent), com brilho quando a peça tem glow. */
function acc(app: Appearance, o: PartOpts = {}): PartOpts {
  return app.glow ? { ...o, glow: app.glow, glowAmt: 0.75 } : o;
}
function main(app: Appearance, o: PartOpts = {}): PartOpts {
  return app.glow ? { ...o, glow: app.glow, glowAmt: 0.18 } : o;
}
const accent = (app: Appearance) => app.accent ?? shade(app.color, -0.4);

// =====================================================================================
// ARMAS
// =====================================================================================

function buildSword(k: Kit, grip: TransformNode, app: Appearance): WeaponVisual {
  const v = variant(app.model);
  const a = accent(app);
  const dims: Record<string, [number, number]> = {
    curta: [0.55, 0.075], larga: [0.8, 0.13], runica: [0.76, 0.09], serrilhada: [0.7, 0.1], astral: [0.88, 0.085],
  };
  const [L, W] = dims[v] ?? dims.curta;
  const root = k.node(grip, 'espada');
  // cabo + pomo
  k.cyl(root, 0.18, 0.035, 0.04, a, { rot: [PI / 2, 0, 0], tess: 6 });
  k.sph(root, 0.06, v === 'astral' ? a : app.color, v === 'astral' ? acc(app, { pos: [0, 0, -0.11], seg: 3 }) : { pos: [0, 0, -0.11], seg: 3 });
  // guarda
  if (v === 'runica') {
    k.box(root, 0.04, 0.12, 0.04, a, acc(app, { pos: [0, 0.06, 0.1], rot: [-0.5, 0, 0] }));
    k.box(root, 0.04, 0.12, 0.04, a, acc(app, { pos: [0, -0.06, 0.1], rot: [0.5, 0, 0] }));
  } else {
    const gw = v === 'larga' ? 0.34 : v === 'astral' ? 0.28 : 0.22;
    k.box(root, 0.05, gw, 0.045, v === 'astral' ? app.color : a, main(app, { pos: [0, 0, 0.1] }));
  }
  if (v === 'astral') k.poly(root, 1, 0.035, a, acc(app, { pos: [0.03, 0, 0.1], glow: app.glow ?? a }));
  // lâmina
  const z0 = 0.12;
  k.box(root, 0.022, W, L, app.color, main(app, { pos: [0, 0, z0 + L / 2] }));
  const tip = k.cyl(root, W * 1.2, 0, W * 1.25, app.color, main(app, { pos: [0, 0, z0 + L + W * 0.55], rot: [PI / 2, 0, 0], tess: 4 }));
  tip.scaling.x = 0.25;
  if (v === 'larga') k.box(root, 0.028, W * 0.25, L * 0.8, shade(app.color, -0.3), { pos: [0, 0, z0 + L * 0.45] });
  if (v === 'runica') {
    for (let i = 0; i < 3; i++) k.box(root, 0.03, 0.025, 0.07, a, acc(app, { pos: [0, 0, z0 + 0.15 + i * 0.2], glow: app.glow ?? a, glowAmt: 0.9 }));
  }
  if (v === 'serrilhada') {
    for (let i = 0; i < 6; i++) k.box(root, 0.018, 0.05, 0.05, app.color, main(app, { pos: [0, W / 2, z0 + 0.08 + i * 0.1], rot: [PI / 4, 0, 0] }));
  }
  if (v === 'astral') {
    k.torus(root, 0.2, 0.018, a, acc(app, { pos: [0, 0, z0 + 0.2], rot: [PI / 2, 0, 0], glow: app.glow ?? a, tess: 10 }));
    k.box(root, 0.026, W * 0.3, L * 0.85, a, acc(app, { pos: [0, 0, z0 + L * 0.47], glow: app.glow ?? a }));
  }
  const tipN = k.node(root, 'ponta', [0, 0, z0 + L + W]);
  return { type: 'espada', tip: tipN };
}

function buildStaff(k: Kit, grip: TransformNode, app: Appearance): WeaponVisual {
  const v = variant(app.model);
  const a = accent(app);
  const root = k.node(grip, 'cajado');
  const top = 0.86;
  let focus: Mesh;
  if (v === 'galho') {
    // haste torta em 3 segmentos
    k.cyl(root, 0.62, 0.045, 0.05, app.color, { pos: [0, -0.32, 0], rot: [0.05, 0, 0], tess: 5 });
    k.cyl(root, 0.5, 0.04, 0.045, app.color, { pos: [0, 0.22, 0.01], rot: [-0.08, 0, 0.04], tess: 5 });
    k.cyl(root, 0.32, 0.03, 0.04, app.color, { pos: [0, 0.62, 0.0], rot: [0.12, 0, 0], tess: 5 });
    k.cyl(root, 0.2, 0.01, 0.025, app.color, { pos: [0, top - 0.02, 0.06], rot: [0.6, 0, 0], tess: 4 });
    k.cyl(root, 0.2, 0.01, 0.025, app.color, { pos: [0, top - 0.02, -0.06], rot: [-0.6, 0, 0], tess: 4 });
    focus = k.poly(root, 1, 0.05, a, acc(app, { pos: [0, top + 0.03, 0], glow: app.glow ?? a, glowAmt: 0.6 }));
  } else {
    k.cyl(root, 1.5, 0.045, 0.05, app.color, main(app, { pos: [0, 0.13, 0], tess: 6 }));
    k.cyl(root, 0.08, 0.07, 0.07, a, acc(app, { pos: [0, -0.1, 0], tess: 6 })); // empunhadura
    k.cyl(root, 0.1, 0.02, 0.06, a, { pos: [0, -0.66, 0], tess: 5 }); // ponteira
    if (v === 'orbe') {
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * PI * 2;
        k.cyl(root, 0.2, 0.012, 0.03, app.color, main(app, { pos: [Math.sin(ang) * 0.05, top - 0.02, Math.cos(ang) * 0.05], rot: [Math.cos(ang) * 0.4, 0, -Math.sin(ang) * 0.4], tess: 4 }));
      }
      focus = k.sph(root, 0.17, a, acc(app, { pos: [0, top + 0.06, 0], glow: app.glow ?? a, glowAmt: 0.7, seg: 6 }));
    } else if (v === 'cristal') {
      k.cyl(root, 0.08, 0.1, 0.05, app.color, main(app, { pos: [0, top - 0.06, 0], tess: 6 }));
      focus = k.poly(root, 1, 0.08, a, acc(app, { pos: [0, top + 0.1, 0], scale: [0.8, 1.8, 0.8], glow: app.glow ?? a, glowAmt: 0.75 }));
      k.poly(root, 1, 0.03, a, acc(app, { pos: [0.12, top + 0.12, 0], scale: [1, 1.6, 1], glow: app.glow ?? a }));
      k.poly(root, 1, 0.025, a, acc(app, { pos: [-0.1, top + 0.02, 0.04], scale: [1, 1.6, 1], glow: app.glow ?? a }));
    } else if (v === 'chifre') {
      const path: Vector3[] = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        const ang = t * PI * 1.5;
        path.push(new Vector3(0, top - 0.05 + Math.sin(ang) * 0.12 * (1 - t * 0.4) + t * 0.05, -Math.cos(ang) * 0.12 * (1 - t * 0.4) + 0.12));
      }
      k.tube(root, path, 0.03, a, { radiusFn: (i) => 0.035 * (1 - i / 10), tess: 5 });
      focus = k.sph(root, 0.1, app.glow ?? a, acc(app, { pos: [0, top + 0.02, 0.1], glow: app.glow ?? a, glowAmt: 0.7, seg: 4 }));
    } else {
      // astral (e padrão): anel vertical ao redor de uma estrela
      k.torus(root, 0.26, 0.022, a, acc(app, { pos: [0, top + 0.12, 0], rot: [0, 0, PI / 2], glow: app.glow ?? a, tess: 12 }));
      focus = k.poly(root, 1, 0.07, app.glow ?? a, acc(app, { pos: [0, top + 0.12, 0], glow: app.glow ?? a, glowAmt: 0.9 }));
      k.cyl(root, 0.06, 0.08, 0.08, a, acc(app, { pos: [0, top - 0.02, 0], tess: 6 }));
      k.cyl(root, 0.06, 0.08, 0.08, a, acc(app, { pos: [0, 0.4, 0], tess: 6 }));
    }
  }
  const tipN = k.node(root, 'ponta', [0, top + 0.08, 0]);
  return { type: 'cajado', tip: tipN, focus };
}

function buildBow(k: Kit, grip: TransformNode, app: Appearance): WeaponVisual {
  const v = variant(app.model);
  const a = accent(app);
  const root = k.node(grip, 'arco');
  const h = v === 'recurvo' || v === 'astral' ? 0.62 : 0.56;
  const b = 0.2;
  const n = 10;
  const path: Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const z = -h + (2 * h * i) / n;
    const u = z / h;
    let y = b * u * u;
    if (v === 'recurvo' && Math.abs(u) > 0.75) y -= (Math.abs(u) - 0.75) * 0.5; // pontas recurvadas
    path.push(new Vector3(0, y, z));
  }
  const thick = v === 'lunar' ? 0.045 : 0.024;
  k.tube(root, path, thick, app.color, main(app, {
    tess: 5,
    radiusFn: v === 'lunar' ? (i) => 0.012 + 0.035 * Math.sin((i / n) * PI) : undefined,
  }));
  // empunhadura
  k.cyl(root, 0.13, 0.05, 0.05, a, acc(app, { rot: [PI / 2, 0, 0], tess: 6 }));
  const tipY = path[0].y;
  if (v === 'espinhos') {
    for (const z of [-0.42, -0.25, 0.25, 0.42]) {
      const u = z / h;
      k.cyl(root, 0.09, 0, 0.035, a, acc(app, { pos: [0, b * u * u - 0.05, z], rot: [PI, 0, 0], tess: 4 }));
    }
  }
  if (v === 'astral' || v === 'lunar') {
    k.poly(root, 1, 0.04, a, acc(app, { pos: [0, tipY, -h], glow: app.glow ?? a }));
    k.poly(root, 1, 0.04, a, acc(app, { pos: [0, tipY, h], glow: app.glow ?? a }));
  }
  if (v === 'astral') k.torus(root, 0.14, 0.014, a, acc(app, { rot: [0, 0, PI / 2], glow: app.glow ?? a, tess: 10 }));
  // corda (2 segmentos que seguem o ponto de encaixe)
  const strCol = v === 'lunar' || v === 'astral' ? (app.glow ?? '#e8f0ff') : '#e8e0c8';
  const s1 = k.cyl(root, 1, 0.008, 0.008, strCol, { tess: 3, glow: v === 'lunar' || v === 'astral' ? strCol : undefined });
  const s2 = k.cyl(root, 1, 0.008, 0.008, strCol, { tess: 3, glow: v === 'lunar' || v === 'astral' ? strCol : undefined });
  dyn(s1);
  dyn(s2);
  const pA = new Vector3(0, tipY, -h);
  const pB = new Vector3(0, tipY, h);
  const nock = new Vector3(0, tipY, 0);
  // flecha encaixada
  const arrow = k.node(root, 'flecha');
  const shaftL = 0.72;
  k.cyl(arrow, shaftL, 0.014, 0.014, '#b08850', { pos: [0, -shaftL / 2, 0], tess: 4 });
  k.cyl(arrow, 0.07, 0, 0.04, '#c8ccd0', { pos: [0, -shaftL - 0.03, 0], rot: [PI, 0, 0], tess: 4 });
  k.box(arrow, 0.005, 0.09, 0.05, a, { pos: [0, -0.05, 0.02] });
  k.box(arrow, 0.005, 0.09, 0.05, a, { pos: [0, -0.05, -0.02] });
  let last = -1;
  const tipN = k.node(root, 'ponta', [0, -0.05, 0]);
  return {
    type: 'arco',
    tip: tipN,
    update(draw: number, showArrow: boolean) {
      arrow.setEnabled(showArrow);
      if (Math.abs(draw - last) < 0.002) return;
      last = draw;
      nock.y = tipY + draw * 0.42;
      stretchBetween(s1, pA, nock);
      stretchBetween(s2, nock, pB);
      arrow.position.y = nock.y;
    },
  };
}

function buildDagger(k: Kit, grip: TransformNode, app: Appearance, side: string): TransformNode {
  const v = variant(app.model);
  const a = accent(app);
  const root = k.node(grip, `adaga${side}`);
  k.cyl(root, 0.11, 0.032, 0.036, a, { tess: 5 });
  k.box(root, 0.03, 0.03, 0.12, v === 'astrais' ? a : app.color, acc(app, { pos: [0, -0.06, 0] }));
  const y0 = -0.07;
  let L = 0.3;
  if (v === 'curvas') {
    k.box(root, 0.016, 0.17, 0.055, app.color, main(app, { pos: [0, y0 - 0.085, 0] }));
    const t = k.cyl(root, 0.17, 0, 0.06, app.color, main(app, { pos: [0, y0 - 0.23, 0.035], rot: [-0.45, 0, 0], tess: 4 }));
    t.scaling.x = 0.25;
    L = 0.3;
  } else if (v === 'lunares') {
    k.tube(root, arcPath(0.16, -PI / 2 - 0.1, -PI / 2 + 1.5, 7, 0, y0 + 0.16 - 0.16, -0.0), 0.02, app.color, main(app, {
      radiusFn: (i) => 0.008 + 0.022 * Math.sin((i / 7) * PI), tess: 4,
    }));
    L = 0.28;
  } else if (v === 'presas') {
    k.cyl(root, 0.2, 0.035, 0.06, app.color, main(app, { pos: [0, y0 - 0.1, 0], tess: 5 }));
    k.cyl(root, 0.16, 0, 0.035, app.color, main(app, { pos: [0, y0 - 0.27, 0.02], rot: [-0.3, 0, 0], tess: 5 }));
    k.sph(root, 0.035, a, acc(app, { pos: [0, y0, 0.03], glow: app.glow ?? a, seg: 3 }));
    L = 0.34;
  } else {
    L = v === 'astrais' ? 0.34 : 0.26;
    k.box(root, 0.016, L, 0.055, app.color, main(app, { pos: [0, y0 - L / 2, 0] }));
    const t = k.cyl(root, 0.08, 0, 0.07, app.color, main(app, { pos: [0, y0 - L - 0.04, 0], rot: [PI, 0, 0], tess: 4 }));
    t.scaling.x = 0.25;
    if (v === 'astrais') k.box(root, 0.02, L * 0.8, 0.015, a, acc(app, { pos: [0, y0 - L / 2, 0], glow: app.glow ?? a }));
  }
  return k.node(root, 'ponta', [0, y0 - L - 0.05, 0]);
}

// =====================================================================================
// ESCUDO (antebraço esquerdo, face voltada para -x local)
// =====================================================================================

function buildShield(k: Kit, b: HumanBones, app: Appearance): void {
  const v = variant(app.model);
  const a = accent(app);
  const root = k.node(b.elbowL, 'escudo', [-0.075, -0.15, 0.02]);
  if (v === 'torre') {
    k.box(root, 0.05, 0.78, 0.46, app.color, main(app));
    k.box(root, 0.06, 0.08, 0.48, a, acc(app, { pos: [0, 0.2, 0] }));
    k.box(root, 0.06, 0.08, 0.48, a, acc(app, { pos: [0, -0.2, 0] }));
    k.sph(root, 0.1, a, acc(app, { pos: [-0.03, 0, 0], seg: 4 }));
    return;
  }
  if (v === 'astral') {
    const kite = k.box(root, 0.045, 0.42, 0.42, app.color, main(app, { rot: [PI / 4, 0, 0] }));
    kite.scaling.set(1, 1.25, 0.85);
    k.box(root, 0.055, 0.34, 0.34, a, acc(app, { rot: [PI / 4, 0, 0], scale: [1, 1.2, 0.8] })).position.x = -0.006;
    k.poly(root, 1, 0.07, app.glow ?? a, acc(app, { pos: [-0.05, 0, 0], glow: app.glow ?? a }));
    return;
  }
  const d = 0.52;
  k.cyl(root, 0.045, d, d, app.color, main(app, { rot: [0, 0, PI / 2], tess: 10 }));
  k.torus(root, d, 0.035, a, acc(app, { rot: [0, 0, PI / 2], tess: 10 }));
  k.sph(root, 0.12, a, acc(app, { pos: [-0.025, 0, 0], seg: 4 }));
  if (v === 'lua') {
    k.tube(root, arcPath(0.16, 0.6, PI * 2 - 0.6, 8, -0.035, 0, 0), 0.025, app.glow ?? a, acc(app, { tess: 4, glow: app.glow ?? a, glowAmt: 0.5 }));
  } else if (v === 'espinhos') {
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * PI * 2;
      k.cyl(root, 0.1, 0, 0.045, a, acc(app, { pos: [-0.06, Math.sin(ang) * 0.17, Math.cos(ang) * 0.17], rot: [0, 0, PI / 2], tess: 4 }));
    }
    k.cyl(root, 0.14, 0, 0.06, a, acc(app, { pos: [-0.1, 0, 0], rot: [0, 0, PI / 2], tess: 4 }));
  } else {
    // redondo: tábuas
    k.box(root, 0.05, 0.03, d * 0.92, shade(app.color, -0.25), { pos: [-0.003, 0.09, 0] });
    k.box(root, 0.05, 0.03, d * 0.92, shade(app.color, -0.25), { pos: [-0.003, -0.09, 0] });
  }
}

// =====================================================================================
// CAPACETE (cabeça: centro da esfera em y=0.14, raio 0.15)
// =====================================================================================

function buildHelmet(k: Kit, b: HumanBones, app: Appearance): void {
  const v = variant(app.model);
  const a = accent(app);
  const hy = 0.14;
  const root = k.node(b.head, 'elmo', [0, hy, 0]);
  if (v === 'coroa') {
    k.cyl(root, 0.08, 0.33, 0.32, app.color, main(app, { pos: [0, 0.1, 0], tess: 10 }));
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * PI * 2;
      k.cyl(root, 0.1, 0, 0.05, app.color, main(app, { pos: [Math.sin(ang) * 0.15, 0.18, Math.cos(ang) * 0.15], tess: 4 }));
    }
    k.poly(root, 1, 0.035, app.glow ?? a, acc(app, { pos: [0, 0.1, 0.165], glow: app.glow ?? a }));
    return;
  }
  const dome = k.sph(root, 0.36, app.color, main(app, { slice: 0.55, seg: 6 }));
  dome.position.y = -0.015;
  dome.scaling.set(1, 1.05, 1.05);
  k.torus(root, 0.34, 0.03, a, acc(app, { pos: [0, -0.01, 0], tess: 12 }));
  k.box(root, 0.035, 0.13, 0.03, app.color, main(app, { pos: [0, -0.06, 0.175] })); // protetor nasal
  if (v === 'crista') {
    const crest = k.box(root, 0.035, 0.12, 0.34, a, acc(app, { pos: [0, 0.2, -0.04] }));
    crest.rotation.x = 0.15;
    k.box(root, 0.03, 0.1, 0.1, a, acc(app, { pos: [0, 0.16, -0.22], rot: [0.6, 0, 0] }));
  } else if (v === 'alado') {
    for (const s of [-1, 1]) {
      const w = k.node(root, 'asa', [s * 0.17, 0.05, -0.02], [0.3, s * 0.35, s * -0.5]);
      k.box(w, 0.02, 0.09, 0.2, a, acc(app, { pos: [0, 0.05, -0.04] }));
      k.box(w, 0.02, 0.07, 0.16, a, acc(app, { pos: [0, 0.13, -0.08] }));
      k.box(w, 0.02, 0.05, 0.12, a, acc(app, { pos: [0, 0.2, -0.11] }));
    }
  } else if (v === 'chifres') {
    for (const s of [-1, 1]) {
      const path: Vector3[] = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        path.push(new Vector3(s * (0.15 + t * 0.16), 0.06 + Math.sin(t * PI * 0.8) * 0.16, 0.02 + t * 0.05));
      }
      k.tube(root, path, 0.04, a, acc(app, { radiusFn: (i) => 0.042 * (1 - i / 7) + 0.004, tess: 5 }));
    }
  } else {
    // simples: rebites
    k.sph(root, 0.04, a, { pos: [0, 0.18, 0], seg: 3 });
  }
}

// =====================================================================================
// ARMADURA (peito/ombros/saias)
// =====================================================================================

/** Formato do tronco (mesmo da roupa base) em escala maior para "vestir" por cima. */
export function torsoShell(k: Kit, parent: TransformNode, hex: string, s: number, o: PartOpts = {}): Mesh {
  const m = k.cyl(parent, BODY.torso * 0.98, 0.42 * s, 0.33 * s, hex, { ...o, pos: [0, BODY.torso / 2, 0], tess: 6 });
  m.scaling.z = 0.62;
  m.rotation.y = PI / 6; // aresta da frente/lados mais chapadas
  return m;
}

function pauldron(k: Kit, shoulder: TransformNode, side: number, hex: string, o: PartOpts, size = 0.2): Mesh {
  const p = k.sph(shoulder, size, hex, { ...o, slice: 0.6, seg: 5, pos: [side * 0.02, 0.02, 0] });
  p.scaling.set(1.1, 0.8, 1.1);
  return p;
}

function buildArmor(k: Kit, b: HumanBones, app: Appearance): EquipBuild {
  const v = app.model === 'manto' ? 'manto' : variant(app.model);
  const a = accent(app);
  if (v === 'manto') {
    torsoShell(k, b.spine, app.color, 1.06, main(app));
    // gola/capuz caído
    const hood = k.torus(b.spine, 0.3, 0.07, app.color, main(app, { pos: [0, BODY.torso + 0.0, -0.02], tess: 10 }));
    hood.scaling.z = 0.8;
    k.box(b.spine, 0.05, 0.42, 0.03, a, acc(app, { pos: [0, 0.25, 0.135] })); // faixa frontal
    // saia longa
    const skirt = k.cyl(b.pelvis, 0.72, 0.36, 0.62, app.color, main(app, { pos: [0, -0.34, 0], tess: 8 }));
    skirt.scaling.z = 0.75;
    k.cyl(b.pelvis, 0.06, 0.37, 0.37, a, acc(app, { pos: [0, 0.02, 0], tess: 8 })).scaling.z = 0.75;
    const hem = k.torus(b.pelvis, 0.62, 0.03, a, acc(app, { pos: [0, -0.69, 0], tess: 10 }));
    hem.scaling.z = 0.75;
    // mangas largas
    for (const [sh, s] of [[b.elbowL, -1], [b.elbowR, 1]] as const) {
      k.cyl(sh, 0.16, 0.1, 0.15, app.color, main(app, { pos: [0, -0.12, 0], tess: 6 }));
      void s;
    }
    return { hides: ['robe'] };
  }
  const isPlate = v === 'placas' || v === 'espinhos' || v === 'astral';
  const s = v === 'couro' ? 1.07 : 1.1;
  torsoShell(k, b.spine, app.color, s, main(app));
  // cinto
  k.cyl(b.pelvis, 0.07, 0.36, 0.36, a, acc(app, { pos: [0, 0.04, 0], tess: 6 })).scaling.z = 0.66;
  if (v === 'couro') {
    const strap = k.box(b.spine, 0.06, 0.62, 0.03, a, { pos: [0, 0.27, 0.13] });
    strap.rotation.z = 0.6;
    k.box(b.spine, 0.06, 0.62, 0.03, a, { pos: [0, 0.27, -0.13], rot: [0, 0, 0.6] });
  }
  if (v === 'malha' || isPlate) {
    // fraldão de malha/placas
    const sk = k.cyl(b.pelvis, 0.26, 0.38, 0.46, v === 'malha' ? shade(app.color, -0.15) : app.color, main(app, { pos: [0, -0.12, 0], tess: 8 }));
    sk.scaling.z = 0.7;
  }
  if (v === 'malha') {
    k.torus(b.spine, 0.3, 0.04, a, acc(app, { pos: [0, BODY.torso - 0.01, 0], tess: 10 })).scaling.z = 0.75;
    pauldron(k, b.shoulderL, -1, shade(app.color, -0.1), main(app), 0.17);
    pauldron(k, b.shoulderR, 1, shade(app.color, -0.1), main(app), 0.17);
  }
  if (isPlate) {
    // placa peitoral frontal e ombreiras grandes
    k.box(b.spine, 0.3, 0.26, 0.05, shade(app.color, 0.12), main(app, { pos: [0, 0.34, 0.12], rot: [-0.12, 0, 0] }));
    k.box(b.spine, 0.04, 0.24, 0.06, a, acc(app, { pos: [0, 0.34, 0.145], rot: [-0.12, 0, 0] }));
    for (const [sh, sd] of [[b.shoulderL, -1], [b.shoulderR, 1]] as const) {
      pauldron(k, sh, sd, app.color, main(app), 0.24);
      k.torus(sh, 0.2, 0.025, a, acc(app, { pos: [sd * 0.02, -0.02, 0], tess: 10 }));
      if (v === 'espinhos') {
        k.cyl(sh, 0.14, 0, 0.06, a, acc(app, { pos: [sd * 0.08, 0.1, 0], rot: [0, 0, -sd * 0.6], tess: 4 }));
        k.cyl(sh, 0.1, 0, 0.05, a, acc(app, { pos: [sd * 0.04, 0.1, -0.07], rot: [-0.4, 0, -sd * 0.4], tess: 4 }));
      }
    }
    if (v === 'espinhos') k.cyl(b.spine, 0.1, 0, 0.05, a, acc(app, { pos: [0, 0.36, 0.17], rot: [PI / 2, 0, 0], tess: 4 }));
    if (v === 'astral') {
      k.poly(b.spine, 1, 0.055, app.glow ?? a, acc(app, { pos: [0, 0.36, 0.165], glow: app.glow ?? a }));
      // capa curta nas costas
      const cape = k.plane(b.spine, 0.42, 0.85, a, acc(app, { pos: [0, 0.05, -0.15], rot: [0.12, 0, 0] }));
      cape.scaling.z = 1;
    }
  }
  return {};
}

// =====================================================================================
// LUVAS, BOTAS, ANEL, AMULETO
// =====================================================================================

function buildGloves(k: Kit, b: HumanBones, app: Appearance): void {
  const v = variant(app.model);
  const a = accent(app);
  for (const [hand, elbow] of [[b.handL, b.elbowL], [b.handR, b.elbowR]] as const) {
    k.cyl(elbow, 0.12, 0.1, 0.085, app.color, main(app, { pos: [0, -BODY.foreArm + 0.06, 0], tess: 6 }));
    k.box(hand, 0.095, 0.1, 0.1, app.color, main(app, { pos: [0, -0.045, 0] }));
    if (v === 'placas' || v === 'astrais') k.box(hand, 0.03, 0.06, 0.1, a, acc(app, { pos: [0, -0.06, 0.03] }));
    if (v === 'malha') k.torus(elbow, 0.1, 0.02, a, { pos: [0, -BODY.foreArm + 0.12, 0], tess: 8 });
    if (v === 'garras') {
      for (const x of [-0.03, 0, 0.03]) k.cyl(hand, 0.1, 0, 0.022, a, acc(app, { pos: [x, -0.1, 0.05], rot: [-0.5, 0, 0], tess: 4 }));
    }
    if (v === 'astrais') k.poly(hand, 1, 0.025, app.glow ?? a, acc(app, { pos: [0, -0.04, 0.055], glow: app.glow ?? a }));
  }
}

function buildBoots(k: Kit, b: HumanBones, app: Appearance): void {
  const v = variant(app.model);
  const a = accent(app);
  for (const [ankle, knee, sd] of [[b.ankleL, b.kneeL, -1], [b.ankleR, b.kneeR, 1]] as const) {
    k.box(ankle, 0.13, 0.1, 0.25, app.color, main(app, { pos: [0, -0.02, 0.05] }));
    k.cyl(knee, 0.24, 0.13, 0.12, app.color, main(app, { pos: [0, -BODY.shin + 0.14, 0], tess: 6 }));
    k.cyl(knee, 0.04, 0.14, 0.14, a, acc(app, { pos: [0, -BODY.shin + 0.25, 0], tess: 6 }));
    if (v === 'placas' || v === 'espinhos' || v === 'astrais') k.sph(knee, 0.12, a, acc(app, { pos: [0, 0, 0.04], seg: 4 }));
    if (v === 'espinhos') k.cyl(knee, 0.1, 0, 0.05, a, acc(app, { pos: [0, 0.02, 0.1], rot: [PI / 2, 0, 0], tess: 4 }));
    if (v === 'astrais') {
      const w = k.box(ankle, 0.02, 0.1, 0.12, app.glow ?? a, acc(app, { pos: [sd * 0.075, 0.04, -0.04], rot: [0.5, 0, 0], glow: app.glow ?? a }));
      void w;
    }
  }
}

function buildRing(k: Kit, b: HumanBones, app: Appearance): void {
  const v = variant(app.model);
  const a = accent(app);
  const r = k.torus(b.handL, 0.06, 0.018, app.color, main(app, { pos: [0, -0.07, 0.03], rot: [0, 0, PI / 2], tess: 8 }));
  void r;
  const gemCol = v === 'rubi' ? '#e02040' : v === 'simples' ? app.color : a;
  const gem = k.poly(b.handL, 1, v === 'simples' ? 0.012 : 0.022, gemCol, { pos: [-0.035, -0.07, 0.03], glow: app.glow ?? (v === 'simples' ? undefined : gemCol), glowAmt: 0.6 });
  void gem;
}

function buildAmulet(k: Kit, b: HumanBones, app: Appearance): void {
  const v = variant(app.model);
  const a = accent(app);
  const chain = k.torus(b.spine, 0.24, 0.012, app.color, main(app, { pos: [0, BODY.torso - 0.06, 0.02], rot: [0.5, 0, 0], tess: 10 }));
  chain.scaling.z = 0.8;
  const p = k.node(b.spine, 'pingente', [0, 0.36, 0.17]);
  const g = app.glow ?? a;
  if (v === 'osso') {
    k.box(p, 0.03, 0.09, 0.02, '#e8e0c8', {});
    k.sph(p, 0.035, '#e8e0c8', { pos: [0, 0.045, 0], seg: 3 });
  } else if (v === 'lua') {
    k.tube(p, arcPath(0.04, 0.4, PI * 2 - 0.4, 6), 0.012, g, { glow: g, glowAmt: 0.5, tess: 4 }).rotation.y = PI / 2;
  } else if (v === 'olho') {
    k.sph(p, 0.07, app.color, main(app, { seg: 4 }));
    k.sph(p, 0.04, g, { pos: [0, 0, 0.025], glow: g, glowAmt: 0.9, seg: 3 });
  } else {
    k.poly(p, 1, 0.035, g, { glow: app.glow ?? (v === 'astral' ? g : undefined), glowAmt: 0.7, scale: [1, 1.4, 1] });
  }
}

// =====================================================================================
// ENTRADA
// =====================================================================================

/** Monta a peça visual de um slot. Retorna informações para o rig (arma, partes a esconder). */
export function buildEquipment(k: Kit, b: HumanBones, slot: EquipSlot, app: Appearance): EquipBuild {
  const fam = family(app.model);
  switch (slot) {
    case 'arma': {
      if (fam === 'cajado') return { weapon: buildStaff(k, b.gripR, app) };
      if (fam === 'arco') return { weapon: buildBow(k, b.gripL, app) };
      if (fam === 'adagas') {
        const tip = buildDagger(k, b.gripR, app, 'R');
        buildDagger(k, b.gripL, app, 'L');
        return { weapon: { type: 'adagas', tip } };
      }
      return { weapon: buildSword(k, b.gripR, app) };
    }
    case 'escudo':
      buildShield(k, b, app);
      return {};
    case 'capacete':
      buildHelmet(k, b, app);
      return { hides: ['hairTop', 'classHat'] };
    case 'armadura':
      return buildArmor(k, b, app);
    case 'luvas':
      buildGloves(k, b, app);
      return {};
    case 'botas':
      buildBoots(k, b, app);
      return {};
    case 'anel':
      buildRing(k, b, app);
      return {};
    case 'amuleto':
      buildAmulet(k, b, app);
      return {};
  }
  return {};
}
