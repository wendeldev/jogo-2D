// Construtores de corpo de cada tipo de monstro (def.look.body).
// Frente local = +z, cima = +y, pés em y = 0. As medidas nominais (h/w) são usadas pelo wrapper
// para escalar o modelo até a hitbox do inimigo.
import { Vector3 } from '@babylonjs/core';
import type { Mesh, TransformNode } from '@babylonjs/core';
import { PI, col, dyn, lerp, shade } from './kit';
import { animBiped, bipedLimbs, makeBiped, waveChain } from './monsterKit';
import type { AnimCtx, BuildArgs, MonsterBuild } from './monsterKit';

type Builder = (a: BuildArgs) => MonsterBuild;

// ------------------------------------------------------------------ helpers

function luminance(hex: string): number {
  const c = col(hex);
  return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
}

/** Par de olhos. Olhos escuros ganham esclera branca; claros brilham (material de olho do rig). */
function eyes(a: BuildArgs, parent: TransformNode, x: number, y: number, z: number, d: number, n = 2): Mesh[] {
  const out: Mesh[] = [];
  const dark = luminance(a.eye) < 0.25;
  const xs = n === 1 ? [0] : [-x, x];
  for (const ex of xs) {
    if (dark) {
      out.push(a.k.sph(parent, d, '#f4f0e8', { pos: [ex, y, z], seg: 4 }));
      out.push(a.k.sph(parent, d * 0.55, a.eye, { pos: [ex, y, z + d * 0.32], seg: 3 }));
    } else {
      out.push(a.k.sph(parent, d, a.eye, { pos: [ex, y, z], seg: 4, mat: a.mats.eye }));
    }
  }
  return out;
}

/** Triângulo achatado (asas, espinhos planos): prisma de 3 lados. */
function tri(a: BuildArgs, parent: TransformNode, size: number, hex: string, o: { pos?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number]; glow?: boolean; alpha?: number } = {}): Mesh {
  const m = a.k.cyl(parent, 0.02, size, size, hex, {
    tess: 3, pos: o.pos, rot: o.rot, scale: o.scale, alpha: o.alpha,
    mat: o.glow ? a.mats.glow : undefined,
  });
  return m;
}

/** Ciclo de passada de pernas de inseto (tripé alternado). */
function bugLegs(legs: TransformNode[][], c: AnimCtx, amp = 0.5): void {
  legs.forEach((l, i) => {
    const ph = c.gait * 1.5 + (i % 2 === 0 ? 0 : PI) + (i >> 1) * 0.3;
    l[0].rotation.y = Math.sin(ph) * amp * c.moving;
    l[1].rotation.z = (l[0].metadata as number) * (0.2 + Math.max(0, Math.cos(ph)) * 0.35 * c.moving);
  });
}

// =====================================================================================
// GOSMA
// =====================================================================================
const gosma: Builder = (a) => {
  const { k, root } = a;
  const body = k.node(root, 'gosma');
  const blob = k.sph(body, 0.95, a.color, { pos: [0, 0.4, 0], seg: 7 });
  blob.scaling.set(1, 0.82, 1);
  k.sph(body, 0.5, a.accent, { pos: [-0.05, 0.66, -0.06], seg: 5, scale: [1, 0.45, 1] });
  k.sph(body, 0.14, shade(a.accent, 0.5), { pos: [0.15, 0.7, 0.18], seg: 3, scale: [1, 0.6, 1] });
  k.sph(body, 0.16, a.accent, { pos: [0.12, 0.3, -0.1], seg: 3 });
  k.sph(body, 0.1, a.accent, { pos: [-0.15, 0.22, 0.05], seg: 3 });
  const face = k.node(body, 'rosto', [0, 0.45, 0.36]);
  eyes(a, face, 0.15, 0.04, 0, 0.17);
  k.box(face, 0.14, 0.03, 0.04, shade(a.color, -0.6), { pos: [0, -0.12, 0.04] });
  return {
    h: 0.8, w: 0.95,
    anim(c) {
      const hop = c.moving * Math.abs(Math.sin(c.gait * 0.8));
      const wob = Math.sin(c.t * 3.2) * 0.04;
      let sy = 1 + wob - c.wind * 0.3 + c.strike * 0.35 + hop * 0.15;
      let sx = 1 - wob + c.wind * 0.25 - c.strike * 0.15;
      let y = hop * 0.35 + c.strike * 0.4 + c.air * 0.2;
      if (c.dead > 0) { sy = lerp(sy, 0.18, c.dead); sx = lerp(sx, 1.7, c.dead); y = 0; }
      body.scaling.set(sx, sy, sx);
      body.position.y = y;
      body.position.z = c.strike * 0.25;
      face.rotation.x = -c.hurt * 0.4;
    },
  };
};

// =====================================================================================
// QUADRÚPEDE (lobo, javali, cão infernal)
// =====================================================================================
function quadBody(a: BuildArgs, parent: TransformNode, o: { boar?: boolean; hell?: boolean; griffin?: boolean }) {
  const { k } = a;
  const torso = k.node(parent, 'torso', [0, 0.62, 0]);
  const L = 0.95;
  const bodyM = k.box(torso, 0.42, 0.42, L, a.color, { pos: [0, 0.02, -0.02] });
  bodyM.scaling.set(1, 1, 1);
  k.box(torso, 0.48, 0.5, 0.42, a.color, { pos: [0, 0.05, 0.26] }); // peito
  if (!o.griffin) k.box(torso, 0.2, 0.08, L * 0.9, a.accent, { pos: [0, 0.25, -0.03] }); // dorso
  // cabeça
  const neck = k.node(torso, 'pescoco', [0, 0.14, 0.45]);
  const head = k.node(neck, 'cabeca', [0, 0.1, 0.12]);
  const headCol = o.griffin ? a.accent : a.color;
  k.box(head, 0.3, 0.28, 0.3, headCol, { pos: [0, 0.02, 0.05] });
  if (o.griffin) {
    k.cyl(head, 0.26, 0, 0.16, '#e0a020', { pos: [0, -0.02, 0.3], rot: [PI / 2 + 0.35, 0, 0], tess: 4 });
  } else {
    k.box(head, 0.18, 0.15, 0.26, shade(a.color, o.boar ? 0.1 : -0.1), { pos: [0, -0.05, 0.28] }); // focinho
    k.box(head, 0.08, 0.06, 0.04, '#141010', { pos: [0, -0.01, 0.41] });
  }
  const jaw = k.node(head, 'mandibula', [0, -0.1, 0.15]);
  if (!o.griffin) k.box(jaw, 0.15, 0.05, 0.2, shade(a.color, -0.25), { pos: [0, -0.02, 0.1] });
  eyes(a, head, 0.09, 0.08, 0.19, 0.07);
  for (const s of [-1, 1]) {
    if (o.boar) {
      k.cyl(head, 0.16, 0, 0.05, a.accent, { pos: [s * 0.09, -0.06, 0.36], rot: [-0.6, 0, s * 0.3], tess: 4 });
    } else if (!o.griffin) {
      k.cyl(head, 0.16, 0, 0.1, o.hell ? a.accent : a.color, { pos: [s * 0.1, 0.2, -0.02], rot: [-0.2, 0, s * -0.2], tess: 4, mat: o.hell ? a.mats.glow : undefined });
    }
  }
  if (o.hell || o.boar) {
    for (let i = 0; i < 5; i++) {
      k.cyl(torso, 0.18 - i * 0.015, 0, 0.09, a.accent, { pos: [0, 0.3, 0.32 - i * 0.18], rot: [-0.5, 0, 0], tess: 4, mat: o.hell ? a.mats.glow : undefined });
    }
  }
  // pernas
  const legs: TransformNode[][] = [];
  for (const [x, z] of [[-0.16, 0.32], [0.16, 0.32], [-0.16, -0.36], [0.16, -0.36]]) {
    const hip = k.node(torso, 'perna', [x, -0.1, z]);
    const knee = k.node(hip, 'joelho', [0, -0.27, 0]);
    k.limb(hip, 0.28, 0.14, 0.1, a.color, { tess: 5 });
    k.limb(knee, 0.27, 0.09, 0.07, shade(a.color, -0.15), { tess: 5 });
    k.box(knee, 0.11, 0.06, 0.14, o.griffin && z > 0 ? '#e0a020' : shade(a.color, -0.35), { pos: [0, -0.27, 0.03] });
    legs.push([hip, knee]);
  }
  // cauda
  const tail: TransformNode[] = [];
  let tp: TransformNode = k.node(torso, 'cauda', [0, 0.15, -0.48], [-0.9, 0, 0]);
  for (let i = 0; i < 3; i++) {
    tail.push(tp);
    k.limb(tp, 0.16, o.boar ? 0.05 : 0.1 - i * 0.02, 0.08 - i * 0.02, i === 2 && !o.boar ? a.accent : a.color, { tess: 4 });
    tp = k.node(tp, 'cauda', [0, -0.15, 0]);
  }
  return { torso, neck, head, jaw, legs, tail };
}

function animQuad(q: ReturnType<typeof quadBody>, c: AnimCtx, run: number) {
  const g = c.gait;
  const amp = (0.45 + run * 0.35) * c.moving;
  q.legs.forEach((l, i) => {
    const ph = g + (i === 0 || i === 3 ? 0 : PI) + (run > 0.5 && i >= 2 ? 0.6 : 0);
    l[0].rotation.x = Math.sin(ph) * amp;
    l[1].rotation.x = Math.max(0, Math.cos(ph)) * 0.6 * c.moving * (i < 2 ? -1 : 1);
  });
  q.torso.position.y = 0.62 + Math.abs(Math.sin(g)) * 0.04 * c.moving - c.wind * 0.08 + Math.sin(c.t * 2) * 0.01;
  q.torso.rotation.x = run * 0.06 * Math.sin(g * 2) + c.wind * -0.15 + c.strike * 0.18 - c.hurt * 0.25;
  q.torso.position.z = c.strike * 0.25 - c.wind * 0.1;
  q.neck.rotation.x = -c.wind * 0.3 + c.strike * 0.35 + Math.sin(c.t * 2) * 0.03 + c.cast * -0.5;
  q.jaw.rotation.x = Math.max(c.wind * 0.5, c.cast * 0.6) - c.strike * 0.2;
  waveChain(q.tail, c.t, 0.15 + c.moving * 0.15, 6, 'z');
  if (c.dead > 0) q.legs.forEach((l) => { l[0].rotation.x = lerp(l[0].rotation.x, 0.6, c.dead); });
}

const quadrupede: Builder = (a) => {
  const id = a.def.id;
  const q = quadBody(a, a.root, { boar: id.includes('javali'), hell: a.def.family === 'demonio' });
  return {
    h: 1.0, w: 1.45,
    anim(c) { animQuad(q, c, c.run); },
  };
};

// =====================================================================================
// COGUMELO
// =====================================================================================
const cogumelo: Builder = (a) => {
  const { k, root } = a;
  const body = k.node(root, 'cogumelo');
  const stem = k.cyl(body, 0.62, 0.32, 0.44, a.accent, { pos: [0, 0.36, 0], tess: 8 });
  void stem;
  const capN = k.node(body, 'chapeu', [0, 0.66, 0]);
  const cap = k.sph(capN, 1.0, a.color, { slice: 0.55, seg: 7, pos: [0, -0.05, 0] });
  cap.scaling.set(1, 0.75, 1);
  k.cyl(capN, 0.04, 0.95, 0.9, shade(a.color, -0.35), { pos: [0, -0.04, 0], tess: 10 });
  for (const [x, y, z, d] of [[0.2, 0.26, 0.25, 0.16], [-0.25, 0.2, 0.15, 0.13], [0, 0.34, -0.15, 0.18], [0.3, 0.15, -0.2, 0.12], [-0.15, 0.25, -0.3, 0.1]]) {
    k.sph(capN, d, '#f6f0e4', { pos: [x, y, z], seg: 3, scale: [1, 0.5, 1] });
  }
  eyes(a, body, 0.09, 0.45, 0.2, 0.1);
  k.box(body, 0.1, 0.04, 0.04, shade(a.accent, -0.5), { pos: [0, 0.33, 0.22] });
  const feet: Mesh[] = [];
  for (const s of [-1, 1]) feet.push(dyn(k.box(body, 0.14, 0.08, 0.2, shade(a.accent, -0.2), { pos: [s * 0.13, 0.04, 0.05] })));
  return {
    h: 1.2, w: 0.95,
    anim(c) {
      const wad = Math.sin(c.gait * 1.4) * c.moving;
      body.rotation.z = wad * 0.12;
      body.position.y = Math.abs(wad) * 0.06;
      feet[0].position.z = 0.05 + wad * 0.1;
      feet[1].position.z = 0.05 - wad * 0.1;
      capN.rotation.x = -c.wind * 0.4 + c.strike * 0.45 + Math.sin(c.t * 2) * 0.03 - c.hurt * 0.3;
      const puff = 1 + c.strike * 0.15 - c.wind * 0.08 + c.cast * 0.1;
      capN.scaling.set(puff, 1 / puff, puff);
      body.scaling.y = 1 - c.dead * 0.5;
    },
  };
};

// =====================================================================================
// BRUTO (urso-musgo)
// =====================================================================================
const bruto: Builder = (a) => {
  const { k, root } = a;
  const b = makeBiped(k, root, { hipY: 0.62, thigh: 0.3, shin: 0.3, torso: 0.75, shX: 0.42, upper: 0.42, fore: 0.42, hipX: 0.22 });
  const t = k.sph(b.spine, 1.05, a.color, { pos: [0, 0.4, 0.04], seg: 6 });
  t.scaling.set(1, 0.95, 0.85);
  k.sph(b.spine, 0.7, shade(a.color, 0.15), { pos: [0, 0.3, 0.2], seg: 5, scale: [1, 1, 0.6] }); // barriga
  for (const [x, y, z, d] of [[0, 0.75, -0.2, 0.45], [0.25, 0.6, -0.3, 0.3], [-0.28, 0.55, -0.25, 0.32], [0.1, 0.85, 0.05, 0.25]]) {
    k.poly(b.spine, 2, d * 0.5, a.accent, { pos: [x, y, z] }); // musgo
  }
  k.box(b.head, 0.42, 0.36, 0.4, a.color, { pos: [0, 0.12, 0.12] });
  k.box(b.head, 0.24, 0.18, 0.2, shade(a.color, 0.2), { pos: [0, 0.04, 0.38] });
  k.box(b.head, 0.1, 0.06, 0.04, '#141010', { pos: [0, 0.1, 0.48] });
  for (const s of [-1, 1]) k.sph(b.head, 0.14, a.color, { pos: [s * 0.18, 0.33, 0.05], seg: 3 });
  eyes(a, b.head, 0.11, 0.2, 0.32, 0.07);
  bipedLimbs(k, b, { arm: a.color, leg: a.color, armD: 0.28, legD: 0.3, hand: shade(a.color, -0.2), foot: shade(a.color, -0.3) });
  for (const ha of [b.haL, b.haR]) for (const x of [-0.08, 0, 0.08]) k.cyl(ha, 0.12, 0, 0.05, '#e8dcc0', { pos: [x, -0.28, 0.08], rot: [-0.4, 0, 0], tess: 4 });
  b.neck.position.z = 0.25;
  b.neck.position.y = 0.72;
  return {
    h: 1.95, w: 1.5,
    anim(c) { animBiped(b, c, { attack: 'smash', hunch: 0.35, gaitAmp: 0.4, heavy: 1 }); },
  };
};

// =====================================================================================
// ÁRVORE (guardião das raízes)
// =====================================================================================
const arvore: Builder = (a) => {
  const { k, root } = a;
  const b = makeBiped(k, root, { hipY: 0.95, thigh: 0.5, shin: 0.48, torso: 1.6, shX: 0.55, upper: 0.7, fore: 0.7, hipX: 0.3 });
  const bark = a.color;
  const dark = shade(bark, -0.35);
  k.cyl(b.spine, 1.7, 0.75, 1.05, bark, { pos: [0, 0.8, 0], tess: 7 });
  k.cyl(b.pelvis, 0.4, 1.0, 0.8, dark, { pos: [0, -0.05, 0], tess: 7 });
  // rosto no tronco
  const face = k.node(b.spine, 'rosto', [0, 1.1, 0.38]);
  eyes(a, face, 0.17, 0.05, 0, 0.16);
  k.box(face, 0.4, 0.1, 0.06, '#1a0e06', { pos: [0, -0.3, 0.02] });
  k.box(face, 0.5, 0.06, 0.08, dark, { pos: [0, 0.17, 0.01], rot: [0, 0, 0.1] });
  // copa (folhas brilham mais nas fases)
  const crown = k.node(b.spine, 'copa', [0, 1.65, -0.05]);
  const leaves: [number, number, number, number][] = [[0, 0.35, 0, 0.55], [0.45, 0.15, 0.05, 0.42], [-0.45, 0.2, -0.05, 0.45], [0.2, 0.15, -0.35, 0.4], [-0.15, 0.6, 0.1, 0.35], [-0.3, 0.05, 0.3, 0.3]];
  for (const [x, y, z, s] of leaves) k.poly(crown, 2, s * 0.55, a.accent, { pos: [x, y, z] });
  k.poly(crown, 2, 0.22, a.accent, { pos: [0.1, 0.45, 0.35], mat: a.mats.glow });
  k.poly(crown, 2, 0.18, a.accent, { pos: [-0.4, 0.4, -0.2], mat: a.mats.glow });
  for (let i = 0; i < 3; i++) k.cyl(crown, 0.6, 0.05, 0.14, dark, { pos: [(i - 1) * 0.3, 0.1, 0], rot: [0, 0, (i - 1) * 0.5], tess: 5 });
  // braços-galho
  for (const [sh, el, ha, s] of [[b.shL, b.elL, b.haL, -1], [b.shR, b.elR, b.haR, 1]] as const) {
    k.limb(sh, 0.72, 0.3, 0.22, bark, { tess: 6 });
    k.limb(el, 0.72, 0.22, 0.14, bark, { tess: 6 });
    for (let i = 0; i < 3; i++) k.cyl(ha, 0.4, 0.02, 0.08, dark, { pos: [(i - 1) * 0.07, -0.18, 0.05], rot: [-0.3, 0, (i - 1) * 0.5], tess: 4 });
    k.poly(el, 2, 0.15, a.accent, { pos: [s * 0.12, -0.2, -0.05] });
  }
  for (const [hp, kn, ft] of [[b.hipL, b.knL, b.ftL], [b.hipR, b.knR, b.ftR]] as const) {
    k.limb(hp, 0.5, 0.36, 0.3, dark, { tess: 6 });
    k.limb(kn, 0.48, 0.3, 0.34, dark, { tess: 6 });
    for (let i = 0; i < 3; i++) k.cyl(ft, 0.38, 0.03, 0.12, dark, { pos: [(i - 1) * 0.12, 0.04, 0.14], rot: [PI / 2 - 0.25, (i - 1) * 0.5, 0], tess: 4 });
  }
  return {
    h: 3.5, w: 2.2,
    anim(c) {
      animBiped(b, c, { attack: c.pose.comboIndex % 2 === 1 ? 'smash' : 'swing', hunch: 0.08, gaitAmp: 0.32, heavy: 0.8 });
      crown.rotation.z = Math.sin(c.t * 1.3) * 0.05;
      crown.rotation.x = Math.sin(c.t * 1.1) * 0.04;
    },
  };
};

// =====================================================================================
// ESQUELETO (ossada, lanceiro, arqueiro, arauto)
// =====================================================================================
const esqueleto: Builder = (a) => {
  const { k, root, def } = a;
  const bone = a.color;
  const boss = def.rank === 'chefe' || def.rank === 'lendario';
  const crawler = def.id.includes('menor');
  const b = makeBiped(k, root, { hipY: 0.92, thigh: 0.44, shin: 0.42, torso: 0.55, shX: 0.2, upper: 0.29, fore: 0.27, hipX: 0.1 });
  k.cyl(b.spine, 0.55, 0.05, 0.05, bone, { pos: [0, 0.27, -0.04], tess: 5 }); // coluna
  for (let i = 0; i < 3; i++) {
    const r = k.torus(b.spine, 0.34 - i * 0.05, 0.035, bone, { pos: [0, 0.42 - i * 0.11, 0.0], tess: 8 });
    r.scaling.set(1, 1, 0.7);
  }
  k.box(b.pelvis, 0.28, 0.1, 0.14, bone, { pos: [0, 0, 0] });
  k.box(b.pelvis, 0.3, 0.22, 0.2, a.accent, { pos: [0, -0.1, 0.02] }); // trapos
  const skull = k.sph(b.head, 0.3, bone, { pos: [0, 0.15, 0.0], seg: 5 });
  skull.scaling.set(0.9, 1, 1);
  const jaw = k.node(b.head, 'mandibula', [0, 0.04, 0.04]);
  k.box(jaw, 0.18, 0.06, 0.14, bone, { pos: [0, -0.03, 0.04] });
  for (const s of [-1, 1]) k.sph(b.head, 0.09, '#140c10', { pos: [s * 0.06, 0.16, 0.11], seg: 3 });
  eyes(a, b.head, 0.06, 0.16, 0.14, 0.055);
  bipedLimbs(k, b, { arm: bone, leg: bone, armD: 0.06, legD: 0.075, joint: shade(bone, -0.1), tess: 5 });
  let attack: 'swing' | 'thrust' | 'bow' | 'scythe' | 'claw' = crawler ? 'claw' : 'swing';
  if (def.id.includes('lanceiro')) {
    attack = 'thrust';
    const sp = k.node(b.haR, 'lanca', [0, -0.03, 0], [PI / 2, 0, 0]);
    k.cyl(sp, 1.9, 0.04, 0.04, shade(a.accent, 0.1), { pos: [0, 0.35, 0], tess: 5 });
    k.cyl(sp, 0.25, 0, 0.09, '#b8bcc0', { pos: [0, 1.4, 0], tess: 4 });
  } else if (def.id.includes('arqueiro')) {
    attack = 'bow';
    const bw = k.node(b.haL, 'arco', [0, -0.04, 0]);
    const path: Vector3[] = [];
    for (let i = 0; i <= 8; i++) { const z = -0.5 + i / 8; path.push(new Vector3(0, 0.16 * (z / 0.5) ** 2, z)); }
    k.tube(bw, path, 0.025, a.accent, { tess: 4 });
    k.cyl(bw, 1.0, 0.01, 0.01, '#d0c8b0', { pos: [0, 0.16, 0], rot: [PI / 2, 0, 0], tess: 3 });
  } else if (boss) {
    attack = 'scythe';
    // manto rasgado, coroa e foice
    const robe = k.cyl(b.spine, 1.4, 0.45, 0.85, a.accent, { pos: [0, -0.2, -0.04], tess: 8, alpha: 0.92 });
    robe.scaling.z = 0.7;
    k.torus(b.neck, 0.36, 0.08, a.accent, { pos: [0, -0.02, 0], tess: 10 });
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * PI * 2;
      k.cyl(b.head, 0.14, 0, 0.05, '#c0a040', { pos: [Math.sin(ang) * 0.12, 0.33, Math.cos(ang) * 0.12], tess: 4 });
    }
    const sc = k.node(b.haR, 'foice', [0, -0.03, 0], [0, 0, 0]);
    k.cyl(sc, 2.0, 0.045, 0.045, '#3a2a30', { pos: [0, 0.4, 0], tess: 5 });
    const blade: Vector3[] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; blade.push(new Vector3(0, 1.38 - t * t * 0.35, t * 0.9)); }
    k.tube(sc, blade, 0.06, '#c8d0d8', { radiusFn: (i) => 0.07 * (1 - i / 9) + 0.008, tess: 3, mat: undefined });
    k.tube(sc, blade.map((p) => p.add(new Vector3(0, -0.04, 0))), 0.02, a.eye, { tess: 3, mat: a.mats.glow });
  } else {
    // espada enferrujada
    const sw = k.node(b.haR, 'espada', [0, -0.03, 0]);
    k.box(sw, 0.02, 0.07, 0.6, '#8a8478', { pos: [0, 0, 0.35] });
    k.box(sw, 0.04, 0.16, 0.04, a.accent, { pos: [0, 0, 0.04] });
  }
  return {
    h: crawler ? 1.6 : 1.8, w: 0.9,
    anim(c) {
      animBiped(b, c, { attack, hunch: crawler ? 0.5 : boss ? 0.15 : 0.05, jerky: true, gaitAmp: 0.5, armsForward: crawler ? 0.3 : 0 });
      jaw.rotation.x = 0.1 + Math.max(c.wind, c.cast) * 0.4 + Math.abs(Math.sin(c.t * 7)) * 0.05;
    },
  };
};

// =====================================================================================
// HUMANOIDE (zumbi, múmia, sacerdote, feiticeiro, rainha)
// =====================================================================================
const humanoide: Builder = (a) => {
  const { k, root, def } = a;
  const fam = def.family;
  const caster = def.ai === 'caster';
  const boss = def.rank === 'chefe' || def.rank === 'lendario';
  const skin = a.color;
  const b = makeBiped(k, root, { hipY: 0.92, thigh: 0.44, shin: 0.42, torso: 0.55, shX: 0.22, upper: 0.29, fore: 0.27, hipX: 0.11 });
  const cloth = fam === 'mumia' ? shade(skin, -0.1) : a.accent;
  const t = k.cyl(b.spine, 0.55, 0.42, 0.34, fam === 'zumbi' ? cloth : skin, { pos: [0, 0.27, 0], tess: 6 });
  t.scaling.z = 0.62;
  k.cyl(b.pelvis, 0.2, 0.34, 0.32, cloth, { pos: [0, -0.03, 0], tess: 6 }).scaling.z = 0.66;
  const head = k.sph(b.head, 0.3, skin, { pos: [0, 0.15, 0.01], seg: 5 });
  head.scaling.set(0.95, 1.05, 1);
  eyes(a, b.head, 0.06, 0.16, 0.13, 0.055);
  bipedLimbs(k, b, { arm: skin, leg: fam === 'zumbi' ? shade(cloth, -0.3) : skin, armD: 0.1, legD: 0.12, hand: skin });
  if (fam === 'mumia') {
    // faixas de atadura
    const band = shade(skin, -0.22);
    for (let i = 0; i < 4; i++) k.torus(b.spine, 0.36 - i * 0.015, 0.02, band, { pos: [0, 0.1 + i * 0.13, 0], rot: [0.15 * (i % 2 ? 1 : -1), 0, 0], tess: 8 }).scaling.z = 0.65;
    for (let i = 0; i < 2; i++) k.torus(b.head, 0.31, 0.018, band, { pos: [0, 0.1 + i * 0.1, 0.01], rot: [0.2 * (i ? 1 : -1), 0, 0], tess: 8 });
    for (const n of [b.shL, b.shR, b.hipL, b.hipR]) k.torus(n, 0.13, 0.02, band, { pos: [0, -0.15, 0], rot: [0.3, 0, 0], tess: 6 });
  }
  if (fam === 'zumbi') {
    k.box(b.spine, 0.3, 0.12, 0.05, shade(cloth, -0.2), { pos: [0.05, 0.2, 0.12], rot: [0, 0, 0.3] }); // rasgos
    k.sph(b.head, 0.12, shade(skin, -0.3), { pos: [-0.07, 0.26, 0.05], seg: 3 });
  }
  let staffTip: TransformNode | null = null;
  if (caster || boss) {
    // manto/túnica longa
    const robe = k.cyl(b.pelvis, 0.85, 0.38, 0.7, a.accent, { pos: [0, -0.4, 0], tess: 8 });
    robe.scaling.z = 0.75;
    k.torus(b.neck, 0.34, 0.06, a.accent, { pos: [0, -0.03, 0], tess: 10 }).scaling.z = 0.8;
    if (fam === 'demonio') {
      for (const s of [-1, 1]) {
        const path: Vector3[] = [];
        for (let i = 0; i <= 5; i++) { const u = i / 5; path.push(new Vector3(s * (0.1 + u * 0.12), 0.26 + Math.sin(u * 2) * 0.12, -0.02 - u * 0.08)); }
        k.tube(b.head, path, 0.035, '#2a1a1a', { radiusFn: (i) => 0.04 * (1 - i / 6) + 0.005, tess: 4 });
      }
      const hood = k.sph(b.head, 0.38, a.accent, { pos: [0, 0.15, -0.03], slice: 0.55, seg: 6 });
      hood.rotation.x = -0.4;
    }
    if (boss) {
      // toucado real
      const crown = k.node(b.head, 'toucado', [0, 0.22, -0.02]);
      k.cyl(crown, 0.35, 0.5, 0.3, a.accent, { pos: [0, 0.12, -0.02], rot: [-0.25, 0, 0], tess: 6 });
      k.box(crown, 0.08, 0.1, 0.04, '#e0c040', { pos: [0, 0.05, 0.16], mat: a.mats.glow });
      for (const s of [-1, 1]) k.box(b.head, 0.06, 0.4, 0.22, a.accent, { pos: [s * 0.17, 0.0, -0.06] });
      k.torus(b.spine, 0.42, 0.05, '#e0c040', { pos: [0, 0.5, 0], tess: 10 }).scaling.z = 0.7;
      // chicote de linho
      const whip = k.node(b.haR, 'chicote', [0, -0.04, 0]);
      const path: Vector3[] = [];
      for (let i = 0; i <= 8; i++) { const u = i / 8; path.push(new Vector3(0, -u * 0.45, u * 0.75 + Math.sin(u * 5) * 0.08)); }
      k.tube(whip, path, 0.03, shade(skin, -0.15), { tess: 4 });
    } else if (fam === 'mumia') {
      k.cyl(b.head, 0.16, 0.24, 0.32, a.accent, { pos: [0, 0.3, -0.02], tess: 6 });
    }
    if (caster && !boss) {
      const st = k.node(b.haR, 'cajado', [0, -0.03, 0.02]);
      k.cyl(st, 1.5, 0.04, 0.04, '#4a3020', { pos: [0, 0.15, 0], tess: 5 });
      staffTip = k.node(st, 'ponta', [0, 0.95, 0]);
      k.poly(staffTip, 1, 0.08, a.eye, { mat: a.mats.glow });
    }
  }
  return {
    h: 1.85, w: 0.9,
    anim(c) {
      animBiped(b, c, {
        attack: boss ? 'whip' : caster ? 'punch' : fam === 'zumbi' ? 'claw' : 'swing',
        hunch: fam === 'zumbi' ? 0.35 : fam === 'mumia' && !caster ? 0.15 : 0,
        armsForward: fam === 'zumbi' || (fam === 'mumia' && !caster && !boss) ? 0.75 * (1 - c.cast) : 0,
        gaitAmp: fam === 'zumbi' || fam === 'mumia' ? 0.35 : 0.5,
        heavy: fam === 'zumbi' ? 1 : 0.3,
      });
      if (staffTip) staffTip.rotation.y = c.t * 2;
    },
  };
};

// =====================================================================================
// ESPECTRO (flutuante, semitransparente, cauda)
// =====================================================================================
const espectro: Builder = (a) => {
  const { k, root } = a;
  const al = 0.62;
  const body = k.node(root, 'espectro', [0, 0.75, 0]);
  // capuz pontudo com o rosto em sombra
  k.cyl(body, 0.62, 0.0, 0.54, a.color, { pos: [0, 0.5, -0.04], rot: [-0.3, 0, 0], tess: 8, alpha: al });
  k.sph(body, 0.36, shade(a.color, -0.8), { pos: [0, 0.36, 0.05], seg: 5 });
  eyes(a, body, 0.065, 0.38, 0.2, 0.065);
  k.cyl(body, 0.5, 0.48, 0.62, a.color, { pos: [0, 0.05, 0], tess: 8, alpha: al });
  // cauda em cadeia
  const tail: TransformNode[] = [];
  let p: TransformNode = k.node(body, 'cauda', [0, -0.2, 0]);
  for (let i = 0; i < 4; i++) {
    tail.push(p);
    const d = 0.55 - i * 0.12;
    k.cyl(p, 0.24, d, d - 0.12, i % 2 ? a.color : shade(a.color, -0.1), { pos: [0, -0.12, 0], tess: 7, alpha: al });
    p = k.node(p, 'cauda', [0, -0.22, -0.02]);
  }
  // braços fantasmagóricos
  const arms: TransformNode[] = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, 'braco', [s * 0.27, 0.15, 0.05]);
    k.limb(sh, 0.45, 0.14, 0.04, a.color, { tess: 5, alpha: al });
    k.sph(sh, 0.1, a.accent, { pos: [0, -0.46, 0], seg: 3, mat: a.mats.glow });
    arms.push(sh);
  }
  if (a.def.id.includes('vela')) {
    // vela/lanterna flutuante sobre a cabeça
    k.cyl(body, 0.2, 0.1, 0.1, '#f0e8d0', { pos: [0, 0.72, 0], tess: 6 });
    k.sph(body, 0.12, a.accent, { pos: [0, 0.9, 0], seg: 4, mat: a.mats.glow, scale: [0.8, 1.4, 0.8] });
  }
  return {
    h: 1.5, w: 1.0, dissolve: true, center: 0.9,
    anim(c) {
      body.position.y = 0.75 + Math.sin(c.t * 2.2) * 0.08;
      body.rotation.x = c.moving * 0.25 - c.wind * 0.2 + c.strike * 0.3 - c.hurt * 0.3;
      waveChain(tail, c.t, 0.18 + c.moving * 0.1, 3.5, 'x', 0, 0.12 + c.moving * 0.15);
      waveChain(tail, c.t * 0.8, 0.12, 3, 'z', 1);
      const reach = Math.max(c.strike, c.cast);
      arms.forEach((s, i) => {
        s.rotation.x = -0.4 - c.wind * 1.6 * (i ? 1 : 0.6) - reach * 1.3 + Math.sin(c.t * 3 + i) * 0.15;
        s.rotation.z = (i ? 1 : -1) * (0.3 + c.cast * 0.5);
      });
    },
  };
};

// =====================================================================================
// INSETO (escaravelho)
// =====================================================================================
const inseto: Builder = (a) => {
  const { k, root } = a;
  const body = k.node(root, 'inseto', [0, 0.38, 0]);
  const shell = k.sph(body, 0.9, a.color, { slice: 0.55, seg: 7, pos: [0, -0.04, -0.05] });
  shell.scaling.set(0.85, 0.8, 1.15);
  k.sph(body, 0.92, a.accent, { slice: 0.55, seg: 7, pos: [0, -0.035, -0.05], scale: [0.08, 0.81, 1.16] });
  k.sph(body, 0.12, a.accent, { pos: [0.18, 0.2, -0.1], seg: 3, scale: [1, 0.5, 1] });
  k.sph(body, 0.12, a.accent, { pos: [-0.18, 0.2, -0.1], seg: 3, scale: [1, 0.5, 1] });
  k.box(body, 0.66, 0.1, 0.9, shade(a.color, -0.5), { pos: [0, -0.04, -0.05] }); // ventre
  const head = k.node(body, 'cabeca', [0, 0.0, 0.5]);
  k.sph(head, 0.36, shade(a.color, -0.35), { seg: 5, scale: [1, 0.8, 0.9] });
  k.cyl(head, 0.3, 0, 0.08, a.accent, { pos: [0, 0.18, 0.08], rot: [0.5, 0, 0], tess: 4 }); // chifre
  eyes(a, head, 0.11, 0.06, 0.13, 0.08);
  const mand: TransformNode[] = [];
  for (const s of [-1, 1]) {
    const m = k.node(head, 'mandibula', [s * 0.08, -0.06, 0.14]);
    k.cyl(m, 0.18, 0, 0.05, shade(a.color, -0.6), { pos: [s * 0.02, 0, 0.08], rot: [PI / 2, 0, -s * 0.5], tess: 4 });
    mand.push(m);
  }
  const legs: TransformNode[][] = [];
  for (const s of [-1, 1]) for (const z of [0.25, 0, -0.25]) {
    const hip = k.node(body, 'perna', [s * 0.3, -0.06, z]);
    hip.metadata = s;
    const kn = k.node(hip, 'joelho', [s * 0.18, 0.06, 0]);
    k.cyl(hip, 0.22, 0.04, 0.05, shade(a.color, -0.5), { pos: [s * 0.09, 0.03, 0], rot: [0, 0, s * -1.2], tess: 4 });
    k.cyl(kn, 0.36, 0.02, 0.04, shade(a.color, -0.5), { pos: [s * 0.04, -0.16, 0], rot: [0, 0, s * 0.25], tess: 4 });
    kn.metadata = s;
    legs.push([hip, kn]);
  }
  return {
    h: 0.8, w: 1.1,
    anim(c) {
      bugLegs(legs, c, 0.45);
      body.position.y = 0.38 + c.air * 0.15 + c.strike * 0.12 - c.wind * 0.08;
      body.rotation.x = -c.wind * 0.2 + c.strike * 0.2 - c.hurt * 0.3;
      head.rotation.x = Math.sin(c.t * 3) * 0.05 + c.strike * 0.3;
      mand[0].rotation.y = -0.2 - Math.max(c.wind, 0) * 0.5 + c.strike * 0.4;
      mand[1].rotation.y = 0.2 + Math.max(c.wind, 0) * 0.5 - c.strike * 0.4;
      if (c.dead > 0) { body.rotation.z = c.dead * PI; body.position.y = 0.38 + c.dead * 0.1; }
    },
  };
};

// =====================================================================================
// ESCORPIÃO
// =====================================================================================
const escorpiao: Builder = (a) => {
  const { k, root } = a;
  const body = k.node(root, 'escorpiao', [0, 0.32, 0]);
  const seg1 = k.sph(body, 0.62, a.color, { seg: 6, pos: [0, 0, 0.1] });
  seg1.scaling.set(1, 0.55, 1.2);
  const seg2 = k.sph(body, 0.5, shade(a.color, -0.1), { seg: 5, pos: [0, 0.01, -0.3] });
  seg2.scaling.set(1, 0.55, 1);
  for (let i = 0; i < 3; i++) k.box(body, 0.5 - i * 0.06, 0.03, 0.05, a.accent, { pos: [0, 0.17, 0.25 - i * 0.18] });
  const head = k.node(body, 'cabeca', [0, 0.02, 0.48]);
  k.box(head, 0.32, 0.14, 0.18, shade(a.color, -0.2), {});
  eyes(a, head, 0.07, 0.08, 0.07, 0.05);
  // pinças
  const claws: { arm: TransformNode; top: TransformNode }[] = [];
  for (const s of [-1, 1]) {
    const arm = k.node(head, 'pinca', [s * 0.16, 0, 0.02], [0, s * 0.5, 0]);
    k.cyl(arm, 0.32, 0.06, 0.07, a.color, { pos: [0, 0, 0.15], rot: [PI / 2, 0, 0], tess: 5 });
    const fore = k.node(arm, 'ante', [0, 0, 0.3], [0, -s * 0.9, 0]);
    k.cyl(fore, 0.28, 0.06, 0.07, a.color, { pos: [0, 0, 0.13], rot: [PI / 2, 0, 0], tess: 5 });
    const hand = k.node(fore, 'garra', [0, 0, 0.28]);
    k.sph(hand, 0.18, a.color, { seg: 4, scale: [0.8, 0.7, 1.1] });
    k.cyl(hand, 0.22, 0, 0.08, shade(a.color, -0.25), { pos: [0, -0.03, 0.15], rot: [PI / 2, 0, 0], tess: 4 });
    const top = k.node(hand, 'dedo', [0, 0.03, 0.05]);
    k.cyl(top, 0.22, 0, 0.07, shade(a.color, -0.25), { pos: [0, 0.0, 0.12], rot: [PI / 2, 0, 0], tess: 4 });
    claws.push({ arm, top });
  }
  // pernas
  const legs: TransformNode[][] = [];
  for (const s of [-1, 1]) for (const z of [0.2, 0.02, -0.16, -0.32]) {
    const hip = k.node(body, 'perna', [s * 0.24, -0.02, z]);
    hip.metadata = s;
    const kn = k.node(hip, 'joelho', [s * 0.18, 0.08, 0]);
    kn.metadata = s;
    k.cyl(hip, 0.24, 0.035, 0.045, shade(a.color, -0.3), { pos: [s * 0.09, 0.04, 0], rot: [0, 0, s * -1.1], tess: 4 });
    k.cyl(kn, 0.34, 0.015, 0.035, shade(a.color, -0.3), { pos: [s * 0.04, -0.16, 0], rot: [0, 0, s * 0.25], tess: 4 });
    legs.push([hip, kn]);
  }
  // cauda curvada com ferrão
  const tail: TransformNode[] = [];
  let p: TransformNode = k.node(body, 'cauda', [0, 0.06, -0.5], [0.9, 0, 0]);
  for (let i = 0; i < 6; i++) {
    tail.push(p);
    const d = 0.27 - i * 0.02;
    k.sph(p, d, i % 2 ? a.color : shade(a.color, 0.08), { seg: 4, pos: [0, 0, -0.1], scale: [1, 0.9, 1.3] });
    p = k.node(p, 'cauda', [0, 0, -0.19]);
  }
  k.sph(p, 0.15, a.accent, { seg: 4 });
  k.cyl(p, 0.22, 0, 0.07, a.accent, { pos: [0, -0.06, 0.08], rot: [2.2, 0, 0], tess: 4, mat: a.mats.glow });
  return {
    h: 1.05, w: 1.6,
    anim(c) {
      bugLegs(legs, c, 0.4);
      body.position.y = 0.32 + Math.sin(c.t * 2) * 0.01;
      body.rotation.x = -c.hurt * 0.2;
      // cauda: curvada para cima e para frente; no golpe, dá o bote
      const coil = 0.5 + c.wind * 0.2 - c.strike * 0.35;
      tail.forEach((n, i) => {
        n.rotation.x = (i === 0 ? 0.5 : 0) + coil + Math.sin(c.t * 2.5 - i * 0.6) * 0.05;
        n.rotation.y = Math.sin(c.t * 1.7 - i * 0.5) * 0.06;
      });
      claws.forEach((cl, i) => {
        const open = 0.3 + Math.max(c.wind, c.cast) * 0.5 + Math.sin(c.t * 4 + i) * 0.1;
        cl.top.rotation.x = -open;
        cl.arm.rotation.x = -c.wind * 0.4 + c.strike * 0.2;
      });
    },
  };
};

// =====================================================================================
// GOLEM (arenito/quartzo)
// =====================================================================================
const golem: Builder = (a) => {
  const { k, root } = a;
  const b = makeBiped(k, root, { hipY: 0.75, thigh: 0.38, shin: 0.36, torso: 0.85, shX: 0.55, upper: 0.42, fore: 0.45, hipX: 0.24 });
  const stone = a.color;
  const dark = shade(stone, -0.25);
  k.box(b.spine, 1.0, 0.85, 0.65, stone, { pos: [0, 0.45, 0], rot: [0.05, 0, 0] });
  k.box(b.spine, 0.7, 0.3, 0.55, dark, { pos: [0, 0.05, 0] });
  k.box(b.pelvis, 0.7, 0.25, 0.5, dark, {});
  const core = k.poly(b.spine, 1, 0.13, a.eye, { pos: [0, 0.5, 0.33], mat: a.mats.eye, scale: [1, 1.3, 0.6] });
  void core;
  k.box(b.head, 0.38, 0.32, 0.36, stone, { pos: [0, 0.12, 0.12] });
  k.box(b.head, 0.3, 0.06, 0.05, a.eye, { pos: [0, 0.16, 0.31], mat: a.mats.eye });
  b.neck.position.z = 0.1;
  for (const [sh, el, ha, s] of [[b.shL, b.elL, b.haL, -1], [b.shR, b.elR, b.haR, 1]] as const) {
    k.poly(sh, 2, 0.26, dark, { pos: [s * 0.05, 0.05, 0] });
    k.box(sh, 0.3, 0.42, 0.3, stone, { pos: [0, -0.22, 0] });
    k.box(el, 0.36, 0.42, 0.36, stone, { pos: [0, -0.22, 0] });
    k.box(ha, 0.42, 0.34, 0.42, dark, { pos: [0, -0.12, 0] });
  }
  for (const [hp, kn, ft] of [[b.hipL, b.knL, b.ftL], [b.hipR, b.knR, b.ftR]] as const) {
    k.box(hp, 0.34, 0.4, 0.34, stone, { pos: [0, -0.18, 0] });
    k.box(kn, 0.36, 0.36, 0.36, stone, { pos: [0, -0.18, 0] });
    k.box(ft, 0.4, 0.14, 0.5, dark, { pos: [0, 0.03, 0.06] });
  }
  // cristais nas costas/ombros
  for (const [n, x, y, z, s] of [[b.spine, 0.25, 0.95, -0.2, 0.18], [b.spine, -0.2, 0.9, -0.25, 0.14], [b.spine, 0.0, 1.0, -0.1, 0.22], [b.shL, -0.1, 0.25, 0, 0.12], [b.shR, 0.1, 0.25, 0, 0.12]] as const) {
    k.poly(n, 1, s, a.accent, { pos: [x, y, z], scale: [0.7, 1.8, 0.7], rot: [0.2, 0, x * 1.2] });
  }
  return {
    h: 2.25, w: 1.5,
    anim(c) { animBiped(b, c, { attack: c.pose.comboIndex % 2 ? 'punch' : 'smash', hunch: 0.15, gaitAmp: 0.35, heavy: 1 }); },
  };
};

// =====================================================================================
// DIABRETE (asas de morcego)
// =====================================================================================
function batWing(a: BuildArgs, parent: TransformNode, s: number, size: number, hex: string, glow = false): TransformNode {
  const w = a.k.node(parent, 'asa', [s * 0.12, 0, -0.08]);
  const ribs: [number, number][] = [[0.0, 1.0], [-0.35, 0.8], [-0.7, 0.6]];
  for (const [ang, len] of ribs) {
    tri(a, w, size * len, hex, { pos: [s * size * 0.32 * len, -size * 0.1, 0], rot: [0, 0, s * (PI / 2) + ang * s], scale: [1.7, 1, 0.45], glow });
  }
  a.k.cyl(w, size * 0.9, 0.02, 0.035, shade(hex, -0.3), { pos: [s * size * 0.42, size * 0.1, 0], rot: [0, 0, s * -1.2], tess: 4 });
  return w;
}

const diabrete: Builder = (a) => {
  const { k, root } = a;
  const body = k.node(root, 'diabrete', [0, 0.5, 0]);
  k.sph(body, 0.46, a.color, { seg: 6, pos: [0, 0.05, 0], scale: [1, 1.1, 0.9] });
  k.sph(body, 0.3, shade(a.color, 0.2), { seg: 4, pos: [0, 0.0, 0.1], scale: [1, 1, 0.6] });
  const head = k.node(body, 'cabeca', [0, 0.36, 0.05]);
  k.sph(head, 0.34, a.color, { seg: 5 });
  for (const s of [-1, 1]) {
    k.cyl(head, 0.2, 0, 0.07, a.accent, { pos: [s * 0.1, 0.18, -0.02], rot: [-0.3, 0, -s * 0.4], tess: 4 });
    k.cyl(head, 0.14, 0, 0.06, a.color, { pos: [s * 0.18, 0.04, -0.02], rot: [0, 0, -s * 1.2], tess: 3 });
  }
  eyes(a, head, 0.07, 0.03, 0.14, 0.07);
  k.box(head, 0.12, 0.025, 0.03, '#200808', { pos: [0, -0.07, 0.15] });
  const wings = [batWing(a, body, -1, 0.5, shade(a.color, -0.25)), batWing(a, body, 1, 0.5, shade(a.color, -0.25))];
  wings.forEach((w) => (w.position.y = 0.15));
  const arms: TransformNode[] = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, 'braco', [s * 0.2, 0.12, 0.05]);
    k.limb(sh, 0.26, 0.07, 0.05, a.color, { tess: 4 });
    for (const x of [-0.02, 0.02]) k.cyl(sh, 0.06, 0, 0.025, a.accent, { pos: [x, -0.29, 0.01], rot: [PI, 0, 0], tess: 3 });
    arms.push(sh);
    const leg = k.node(body, 'perna', [s * 0.1, -0.15, 0]);
    k.limb(leg, 0.25, 0.08, 0.05, a.color, { tess: 4, rot: [0.6, 0, 0] });
  }
  const tail: TransformNode[] = [];
  let p: TransformNode = k.node(body, 'cauda', [0, -0.12, -0.18], [-0.6, 0, 0]);
  for (let i = 0; i < 4; i++) {
    tail.push(p);
    k.limb(p, 0.13, 0.04, 0.03, a.color, { tess: 4 });
    p = k.node(p, 'cauda', [0, -0.13, 0]);
  }
  tri(a, p, 0.14, a.accent, { rot: [0, 0, PI / 2], pos: [0, -0.04, 0], scale: [1, 1, 1] });
  // chama na mão (bola de fogo)
  const flame = dyn(k.sph(arms[1], 0.14, a.accent, { pos: [0, -0.32, 0.04], seg: 4, mat: a.mats.glow }));
  return {
    h: 1.0, w: 0.9, center: 0.55,
    anim(c) {
      const flap = Math.sin(c.t * 16);
      wings[0].rotation.y = 0.35 + flap * 0.65;
      wings[1].rotation.y = -0.35 - flap * 0.65;
      body.position.y = 0.5 + Math.sin(c.t * 4) * 0.06 - flap * 0.02;
      body.rotation.x = c.moving * 0.3 + c.strike * 0.3 - c.hurt * 0.4;
      const throwA = Math.max(c.wind * 1.0, c.cast) * -2.3 + c.strike * -1.2;
      arms[1].rotation.x = -0.3 + throwA;
      arms[0].rotation.x = -0.3 + c.strike * -0.8 + c.cast * -1.6;
      arms[0].rotation.z = -0.3; arms[1].rotation.z = 0.3;
      flame.scaling.setAll(0.4 + Math.max(c.wind, c.cast) * 1.2 + Math.sin(c.t * 20) * 0.1);
      head.rotation.x = Math.sin(c.t * 3) * 0.08 - c.hurt * 0.3;
      waveChain(tail, c.t, 0.25, 5, 'x', 0, -0.1);
    },
  };
};

// =====================================================================================
// CAVALEIRO (armadura com chifres; rei das cinzas)
// =====================================================================================
const cavaleiro: Builder = (a) => {
  const { k, root, def } = a;
  const boss = def.rank === 'chefe' || def.rank === 'lendario';
  const b = makeBiped(k, root, { hipY: 0.95, thigh: 0.45, shin: 0.45, torso: 0.62, shX: 0.3, upper: 0.32, fore: 0.32, hipX: 0.14 });
  const metal = a.color;
  const light = shade(metal, 0.25);
  const t = k.cyl(b.spine, 0.62, 0.62, 0.42, metal, { pos: [0, 0.31, 0], tess: 6 });
  t.scaling.z = 0.7;
  k.box(b.spine, 0.06, 0.4, 0.04, a.accent, { pos: [0, 0.32, 0.2], mat: a.mats.glow }); // fenda incandescente
  k.cyl(b.pelvis, 0.32, 0.44, 0.52, metal, { pos: [0, -0.1, 0], tess: 6 }).scaling.z = 0.7;
  // elmo com chifres
  k.box(b.head, 0.32, 0.36, 0.34, metal, { pos: [0, 0.17, 0.02] });
  k.box(b.head, 0.24, 0.04, 0.02, a.eye, { pos: [0, 0.2, 0.19], mat: a.mats.eye });
  for (const s of [-1, 1]) {
    const path: Vector3[] = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6; path.push(new Vector3(s * (0.15 + u * 0.25), 0.25 + Math.sin(u * 2.2) * 0.3, 0.0 - u * 0.1)); }
    k.tube(b.head, path, 0.06, '#d8c8a8', { radiusFn: (i) => 0.065 * (1 - i / 7) + 0.006, tess: 5 });
  }
  if (boss) {
    for (let i = 0; i < 5; i++) {
      k.cyl(b.head, 0.2, 0, 0.07, a.accent, { pos: [(i - 2) * 0.07, 0.42, 0.1 - Math.abs(i - 2) * 0.03], tess: 4, mat: a.mats.glow });
    }
  }
  // capa
  const cape = k.node(b.spine, 'capa', [0, 0.6, -0.2]);
  k.plane(cape, 0.62, 1.4, shade(a.accent, -0.55), { pos: [0, -0.7, 0], rot: [0, 0, 0] });
  // braços/pernas com placas
  bipedLimbs(k, b, { arm: metal, leg: metal, armD: 0.15, legD: 0.17, hand: light, foot: shade(metal, -0.2) });
  for (const [sh, s] of [[b.shL, -1], [b.shR, 1]] as const) {
    const p = k.sph(sh, 0.32, light, { slice: 0.6, seg: 5, pos: [s * 0.03, 0.03, 0] });
    p.scaling.set(1.1, 0.8, 1.1);
    k.cyl(sh, 0.2, 0, 0.08, a.accent, { pos: [s * 0.08, 0.16, 0], rot: [0, 0, -s * 0.5], tess: 4 });
  }
  // espadão
  const sw = k.node(b.haR, 'espadao', [0, -0.08, 0]);
  const L = boss ? 1.5 : 1.15;
  k.cyl(sw, 0.3, 0.05, 0.05, '#2a1a10', { rot: [PI / 2, 0, 0], tess: 5 });
  k.box(sw, 0.07, 0.4, 0.07, light, { pos: [0, 0, 0.15] });
  k.box(sw, 0.04, 0.17, L, shade(metal, 0.1), { pos: [0, 0, 0.18 + L / 2] });
  k.box(sw, 0.05, 0.04, L * 0.95, a.accent, { pos: [0, 0.075, 0.18 + L / 2], mat: a.mats.glow });
  k.box(sw, 0.05, 0.04, L * 0.95, a.accent, { pos: [0, -0.075, 0.18 + L / 2], mat: a.mats.glow });
  return {
    h: 2.35, w: 1.2,
    anim(c) {
      animBiped(b, c, { attack: c.pose.comboIndex % 2 ? 'thrust' : 'swing', hunch: 0.06, gaitAmp: 0.45, heavy: 0.6 });
      // arma apontada para frente/cima na guarda
      b.haR.rotation.x = -0.8 + c.strike * 1.5 - c.wind * 0.5;
      cape.rotation.x = 0.15 + c.moving * 0.35 + Math.sin(c.t * 2.5) * 0.05;
    },
  };
};

// =====================================================================================
// FADA (asas brilhantes)
// =====================================================================================
const fada: Builder = (a) => {
  const { k, root } = a;
  const body = k.node(root, 'fada', [0, 0.45, 0]);
  k.cyl(body, 0.36, 0.1, 0.26, a.color, { pos: [0, 0.0, 0], tess: 6 });
  const head = k.node(body, 'cabeca', [0, 0.28, 0]);
  k.sph(head, 0.22, '#e8d8f0', { seg: 5 });
  k.sph(head, 0.25, a.color, { pos: [0, 0.04, -0.03], seg: 5, slice: 0.6 });
  k.cyl(head, 0.25, 0.01, 0.08, a.color, { pos: [0, 0.0, -0.15], rot: [-1.1, 0, 0], tess: 4 });
  eyes(a, head, 0.045, 0.0, 0.095, 0.045);
  const wings: TransformNode[] = [];
  for (const s of [-1, 1]) {
    const w = k.node(body, 'asa', [s * 0.05, 0.08, -0.08]);
    const up = k.sph(w, 0.42, a.accent, { pos: [s * 0.22, 0.12, -0.02], seg: 4, alpha: 0.55, mat: undefined, glow: a.accent, glowAmt: 0.7 });
    up.scaling.set(1, 0.6, 0.1);
    up.rotation.z = s * -0.5;
    const lo = k.sph(w, 0.3, a.accent, { pos: [s * 0.16, -0.12, -0.02], seg: 4, alpha: 0.55, glow: a.accent, glowAmt: 0.7 });
    lo.scaling.set(1, 0.6, 0.1);
    lo.rotation.z = s * 0.6;
    wings.push(w);
  }
  const arms: TransformNode[] = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, 'braco', [s * 0.09, 0.12, 0]);
    k.limb(sh, 0.18, 0.04, 0.03, '#e8d8f0', { tess: 4 });
    arms.push(sh);
  }
  const sparks: Mesh[] = [];
  for (let i = 0; i < 3; i++) sparks.push(dyn(k.poly(body, 1, 0.035, a.accent, { mat: a.mats.glow })));
  return {
    h: 0.95, w: 0.8, dissolve: true, center: 0.5,
    anim(c) {
      const flap = Math.sin(c.t * 20);
      wings[0].rotation.y = 0.5 + flap * 0.5;
      wings[1].rotation.y = -0.5 - flap * 0.5;
      body.position.y = 0.45 + Math.sin(c.t * 3) * 0.07;
      body.rotation.x = c.moving * 0.35 - c.hurt * 0.4;
      const reach = Math.max(c.cast, c.strike, c.wind * 0.6);
      arms.forEach((s, i) => { s.rotation.x = -0.2 - reach * 1.6; s.rotation.z = (i ? 1 : -1) * (0.3 + reach * 0.4); });
      sparks.forEach((m, i) => {
        const an = c.t * (2 + reach * 4) + (i * PI * 2) / 3;
        m.position.set(Math.cos(an) * 0.35, Math.sin(an * 1.3) * 0.15 + 0.05, Math.sin(an) * 0.35);
      });
    },
  };
};

// =====================================================================================
// GRIFO (asas, bico)
// =====================================================================================
const grifo: Builder = (a) => {
  const { k, root } = a;
  const holder = k.node(root, 'grifo', [0, 0.1, 0]);
  const q = quadBody(a, holder, { griffin: true });
  // penas no peito
  k.sph(q.torso, 0.5, a.accent, { pos: [0, 0.1, 0.34], seg: 4, scale: [1, 1, 0.8] });
  k.cyl(q.head, 0.25, 0, 0.12, a.accent, { pos: [0, 0.18, -0.12], rot: [-1.0, 0, 0], tess: 4 }); // penacho
  const wings: TransformNode[] = [];
  for (const s of [-1, 1]) {
    const w = k.node(q.torso, 'asa', [s * 0.2, 0.22, 0.12]);
    const inner = k.node(w, 'asa2', [s * 0.55, 0, 0]);
    k.box(w, 0.6, 0.05, 0.42, a.color, { pos: [s * 0.3, 0, -0.05] });
    for (let i = 0; i < 4; i++) {
      k.box(inner, 0.6 - i * 0.08, 0.03, 0.12, i % 2 ? a.accent : shade(a.color, 0.15), { pos: [s * (0.3 - i * 0.03), 0, -0.12 * i + 0.1], rot: [0, s * i * 0.15, 0] });
    }
    wings.push(w, inner);
  }
  return {
    h: 1.5, w: 1.6, center: 0.8,
    anim(c) {
      animQuad(q, { ...c, moving: c.moving * 0.4 }, 0);
      const flap = Math.sin(c.t * (6 + c.moving * 3));
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1;
        const dive = c.strike;
        wings[i * 2].rotation.z = s * (0.25 + flap * 0.6 * (1 - dive) - c.wind * 0.6 + dive * 0.9);
        wings[i * 2 + 1].rotation.z = s * (0.2 + flap * 0.35 * (1 - dive));
      }
      holder.position.y = 0.1 + Math.sin(c.t * 3) * 0.08;
      holder.rotation.x = c.strike * 0.4 - c.wind * 0.2;
      q.legs.forEach((l, i) => { l[0].rotation.x = (i < 2 ? -0.6 : 0.6) * (0.4 + c.moving * 0.6); });
    },
  };
};

// =====================================================================================
// ELEMENTAL (redemoinho de partes)
// =====================================================================================
const elemental: Builder = (a) => {
  const { k, root } = a;
  const body = k.node(root, 'elemental', [0, 0, 0]);
  const core = dyn(k.sph(body, 0.42, a.accent, { pos: [0, 1.3, 0], seg: 5, mat: a.mats.glow }));
  const head = k.node(body, 'cabeca', [0, 1.62, 0]);
  k.poly(head, 2, 0.17, a.color, { alpha: 0.85 });
  eyes(a, head, 0.07, 0.02, 0.14, 0.06);
  const chunks: { m: Mesh; r: number; y: number; ph: number; sp: number }[] = [];
  const N = 16;
  for (let i = 0; i < N; i++) {
    const y = 0.2 + (i / N) * 1.6;
    const r = 0.12 + (i / N) * 0.48;
    const m = k.poly(body, i % 3 === 0 ? 1 : 0, 0.07 + (i / N) * 0.08, i % 4 === 0 ? a.accent : a.color, { alpha: 0.8 });
    chunks.push({ m: dyn(m), r, y, ph: i * 2.4, sp: 3 + (i % 3) });
  }
  const rings: Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const rg = k.torus(body, 0.5 + i * 0.35, 0.03, a.color, { pos: [0, 0.5 + i * 0.45, 0], tess: 14, alpha: 0.5 });
    rings.push(dyn(rg));
  }
  const arms: TransformNode[] = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, 'braco', [s * 0.4, 1.35, 0]);
    k.poly(sh, 0, 0.12, a.color, { pos: [s * 0.15, -0.1, 0], alpha: 0.85 });
    k.poly(sh, 0, 0.09, a.accent, { pos: [s * 0.3, -0.25, 0.05], mat: a.mats.glow });
    arms.push(sh);
  }
  return {
    h: 2.0, w: 1.2, dissolve: true, center: 1.1,
    anim(c) {
      const spin = 1 + c.wind * 2 + c.cast * 1.5 + c.strike;
      for (const ch of chunks) {
        const an = c.t * ch.sp * spin * 0.6 + ch.ph;
        const rr = ch.r * (1 + c.strike * 0.3 + c.cast * 0.2);
        ch.m.position.set(Math.cos(an) * rr, ch.y + Math.sin(c.t * 2 + ch.ph) * 0.05, Math.sin(an) * rr);
        ch.m.rotation.y = an;
      }
      rings.forEach((r, i) => { r.rotation.y = c.t * (1 + i) * spin; r.rotation.x = Math.sin(c.t + i) * 0.2; });
      core.scaling.setAll(1 + Math.sin(c.t * 6) * 0.08 + c.wind * 0.3);
      head.position.y = 1.62 + Math.sin(c.t * 2) * 0.05;
      arms.forEach((s, i) => { s.rotation.z = (i ? 1 : -1) * (0.2 + c.cast * 0.8 + Math.sin(c.t * 3) * 0.1); s.rotation.x = -c.strike * 1.0; });
      body.rotation.x = c.moving * 0.12 - c.hurt * 0.2;
    },
  };
};

// =====================================================================================
// DEVORADOR (chefe lendário cósmico)
// =====================================================================================
const devorador: Builder = (a) => {
  const { k, root } = a;
  const body = k.node(root, 'devorador', [0, 2.3, 0]);
  const shellM = k.sph(body, 2.0, a.color, { seg: 8 });
  shellM.scaling.set(1, 1.05, 0.9);
  // placas/escamas escuras e veias brilhantes
  for (let i = 0; i < 6; i++) {
    const an = (i / 6) * PI * 2;
    k.box(body, 0.06, 1.2, 0.04, a.accent, { pos: [Math.sin(an) * 0.98, 0, Math.cos(an) * 0.88], rot: [0, an, 0], mat: a.mats.glow });
  }
  // olho
  const eyeN = k.node(body, 'olho', [0, 0.05, 0.78]);
  eyeN.scaling.setAll(1.3);
  const sclera = k.sph(eyeN, 0.9, a.eye, { seg: 7, mat: a.mats.eye });
  sclera.scaling.set(1, 0.85, 0.5);
  k.torus(eyeN, 0.98, 0.1, shade(a.color, 0.2), { rot: [PI / 2, 0, 0], tess: 14 }).scaling.set(1, 1, 0.85);
  const iris = dyn(k.sph(eyeN, 0.48, a.accent, { pos: [0, 0, 0.2], seg: 6, mat: a.mats.glow }));
  iris.scaling.z = 0.4;
  const pupil = dyn(k.box(eyeN, 0.1, 0.36, 0.06, '#05000a', { pos: [0, 0, 0.3] }));
  // pálpebras
  const lidT = dyn(k.sph(eyeN, 1.0, shade(a.color, 0.1), { slice: 0.5, seg: 6, pos: [0, 0, -0.02] }));
  lidT.scaling.set(1.02, 1, 0.55);
  // coroa de espinhos
  for (let i = 0; i < 7; i++) {
    const an = -1.2 + (i / 6) * 2.4;
    k.cyl(body, 0.7 - Math.abs(i - 3) * 0.1, 0, 0.18, a.accent, { pos: [Math.sin(an) * 0.75, 0.85 + Math.cos(an) * 0.1, Math.cos(an) * 0.1 - 0.1], rot: [-0.2, 0, -an * 0.8], tess: 4, mat: i % 2 ? a.mats.glow : undefined });
  }
  // anéis orbitais
  const rings: Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const rg = k.torus(body, 2.6 + i * 0.5, 0.05, a.accent, { tess: 20, mat: i === 1 ? a.mats.glow : undefined, alpha: i === 1 ? undefined : 0.7 });
    rings.push(dyn(rg));
  }
  // tentáculos
  const tents: TransformNode[][] = [];
  const NT = 6;
  for (let i = 0; i < NT; i++) {
    const an = (i / NT) * PI * 2 + 0.3;
    let p: TransformNode = k.node(body, 'tentaculo', [Math.sin(an) * 0.7, -0.75, Math.cos(an) * 0.55], [Math.cos(an) * 0.5, 0, -Math.sin(an) * 0.5]);
    const chain: TransformNode[] = [];
    for (let j = 0; j < 5; j++) {
      chain.push(p);
      k.sph(p, 0.34 - j * 0.05, j % 2 ? a.color : shade(a.color, 0.15), { seg: 4, pos: [0, -0.15, 0] });
      if (j === 4) k.sph(p, 0.12, a.accent, { pos: [0, -0.32, 0], seg: 3, mat: a.mats.glow });
      p = k.node(p, 'tentaculo', [0, -0.3, 0]);
    }
    tents.push(chain);
  }
  // estrelas orbitando
  const stars: Mesh[] = [];
  for (let i = 0; i < 5; i++) stars.push(dyn(k.poly(body, 1, 0.09, a.eye, { mat: a.mats.eye })));
  return {
    h: 4.0, w: 3.0, center: 2.3, turn: 1.15,
    anim(c) {
      const ph = c.phase;
      const rage = Math.min(ph, 3) / 3;
      body.position.y = 2.3 + Math.sin(c.t * 1.4) * 0.12;
      body.rotation.x = -c.wind * 0.12 + c.strike * 0.15 - c.hurt * 0.15;
      rings.forEach((r, i) => {
        r.rotation.x = 1.2 + Math.sin(c.t * 0.3 + i) * 0.4 + i * 0.3;
        r.rotation.z = c.t * (0.4 + i * 0.25) * (1 + rage * 1.5) + i;
        r.scaling.setAll(1 + c.cast * 0.1 + c.wind * 0.05);
      });
      tents.forEach((ch, i) => {
        ch.forEach((n, j) => {
          n.rotation.x = (j === 0 ? n.rotation.x * 0 + Math.cos((i / NT) * PI * 2) * 0.5 : 0) + Math.sin(c.t * (1.6 + rage) - j * 0.8 + i) * (0.25 + c.strike * 0.3);
          n.rotation.z = Math.cos(c.t * 1.3 - j * 0.7 + i * 1.7) * 0.25;
        });
      });
      // olho: dilata no ataque, treme no telegraph
      const blink = Math.max(0, Math.sin(c.t * 0.7) - 0.97) * 30;
      lidT.rotation.x = -0.9 + Math.min(1, blink) * 0.9 + c.dead * 0.9;
      pupil.scaling.set(1 + c.wind * 1.5 + c.cast, 1 - c.wind * 0.3, 1);
      iris.position.x = Math.sin(c.t * 0.9) * 0.06 + (Math.random() - 0.5) * c.tele * 0.05;
      stars.forEach((m, i) => {
        const an = c.t * (0.8 + i * 0.1) * (1 + rage) + (i * PI * 2) / 5;
        m.position.set(Math.cos(an) * 1.7, Math.sin(an * 0.7 + i) * 0.6, Math.sin(an) * 1.5);
        m.rotation.y = c.t * 3;
      });
    },
  };
};

export const BODIES: Record<string, Builder> = {
  gosma, quadrupede, cogumelo, bruto, arvore, esqueleto, humanoide, espectro, inseto,
  escorpiao, golem, diabrete, cavaleiro, fada, grifo, elemental, devorador,
};
