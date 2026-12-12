// Utilidades compartilhadas pelos construtores de monstros: contexto de animação, curvas de
// ataque e um esqueleto bípede genérico (esqueletos, zumbis, golens, cavaleiros, brutos...).
import type { Mesh, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { EnemyDef } from '../../sim/types';
import type { PoseInput } from '../contracts';
import { Kit, clamp, easeOut, lerp, seg, smooth } from './kit';

export type MonsterPose = PoseInput & { telegraph: number; phase: number };

/** Contexto de animação calculado pelo wrapper e repassado a cada construtor. */
export interface AnimCtx {
  t: number;          // tempo acumulado (s)
  dt: number;
  pose: MonsterPose;
  gait: number;       // fase do ciclo de passos (rad)
  moving: number;     // 0..1 (suavizado)
  run: number;        // 0..1 (suavizado)
  wind: number;       // 0..1 antecipação do golpe (inclui telegraph)
  strike: number;     // 0..1 golpe estendido
  cast: number;       // 0..1 conjurando
  hurt: number;       // 0..1 recuo de dano
  dead: number;       // 0..1 progresso da morte
  tele: number;       // telegraph 0..1
  phase: number;      // fase do chefe (0,1,2,...)
  air: number;        // 0..1 no ar (pulo/queda)
}

/** Resultado de um construtor de monstro. */
export interface MonsterBuild {
  /** altura/largura nominais do modelo em escala 1 (para casar com a hitbox) */
  h: number;
  w: number;
  anim(c: AnimCtx): void;
  /** se true, a morte é um "desfazer" (encolhe/dissolve) em vez de tombar */
  dissolve?: boolean;
  /** quanto o modelo gira em direção à câmera (rad); padrão 0.45 */
  turn?: number;
  /** altura do centro do corpo (aura de elite para voadores) */
  center?: number;
}

/** Materiais próprios do rig (brilho animado por telegraph/fase). */
export interface MonsterMats {
  eye: StandardMaterial;   // olhos/núcleos
  glow: StandardMaterial;  // detalhes de energia na cor accent
}

export interface BuildArgs {
  k: Kit;
  root: TransformNode;
  def: EnemyDef;
  mats: MonsterMats;
  color: string;
  accent: string;
  eye: string;
}

/** Curva de golpe a partir do attackPhase: antecipação (0..0.35) → impacto (0.35..0.5) → recuperação. */
export function attackCurve(ph: number): { wind: number; strike: number } {
  const wind = ph < 0.35 ? smooth(ph / 0.35) : 1 - smooth(seg(ph, 0.35, 0.47));
  const strike = ph < 0.35 ? 0 : ph < 0.72 ? easeOut(seg(ph, 0.35, 0.47)) : 1 - smooth(seg(ph, 0.72, 1));
  return { wind, strike };
}

// ------------------------------------------------------------------ bípede genérico

export interface BipedDims {
  hipY: number; thigh: number; shin: number; torso: number;
  shX: number; upper: number; fore: number; hipX: number;
}

export interface Biped {
  d: BipedDims;
  pelvis: TransformNode; spine: TransformNode; neck: TransformNode; head: TransformNode;
  shL: TransformNode; elL: TransformNode; haL: TransformNode;
  shR: TransformNode; elR: TransformNode; haR: TransformNode;
  hipL: TransformNode; knL: TransformNode; ftL: TransformNode;
  hipR: TransformNode; knR: TransformNode; ftR: TransformNode;
}

export function makeBiped(k: Kit, parent: TransformNode, d: BipedDims): Biped {
  const pelvis = k.node(parent, 'pelve', [0, d.hipY, 0]);
  const spine = k.node(pelvis, 'coluna', [0, 0.02, 0]);
  const neck = k.node(spine, 'pescoco', [0, d.torso, 0]);
  const head = k.node(neck, 'cabeca', [0, 0.02, 0]);
  const arm = (s: number) => {
    const sh = k.node(spine, 'ombro', [s * d.shX, d.torso * 0.9, 0]);
    const el = k.node(sh, 'cotovelo', [0, -d.upper, 0]);
    const ha = k.node(el, 'mao', [0, -d.fore, 0]);
    return [sh, el, ha] as const;
  };
  const leg = (s: number) => {
    const hp = k.node(pelvis, 'quadril', [s * d.hipX, 0, 0]);
    const kn = k.node(hp, 'joelho', [0, -d.thigh, 0]);
    const ft = k.node(kn, 'pe', [0, -d.shin, 0]);
    return [hp, kn, ft] as const;
  };
  const [shL, elL, haL] = arm(-1);
  const [shR, elR, haR] = arm(1);
  const [hipL, knL, ftL] = leg(-1);
  const [hipR, knR, ftR] = leg(1);
  return { d, pelvis, spine, neck, head, shL, elL, haL, shR, elR, haR, hipL, knL, ftL, hipR, knR, ftR };
}

/** Malhas padrão de membros (cilindros) para um bípede. */
export function bipedLimbs(
  k: Kit, b: Biped,
  o: { arm: string; leg: string; armD: number; legD: number; tess?: number; joint?: string; foot?: string; hand?: string },
): Mesh[] {
  const out: Mesh[] = [];
  const tess = o.tess ?? 6;
  for (const [sh, el, ha] of [[b.shL, b.elL, b.haL], [b.shR, b.elR, b.haR]] as const) {
    out.push(k.limb(sh, b.d.upper, o.armD, o.armD * 0.85, o.arm, { tess }));
    out.push(k.limb(el, b.d.fore, o.armD * 0.85, o.armD * 0.7, o.arm, { tess }));
    if (o.joint) out.push(k.sph(el, o.armD * 1.05, o.joint, { seg: 3 }));
    out.push(k.box(ha, o.armD * 0.9, o.armD * 1.1, o.armD * 0.9, o.hand ?? o.arm, { pos: [0, -o.armD * 0.5, 0] }));
  }
  for (const [hp, kn, ft] of [[b.hipL, b.knL, b.ftL], [b.hipR, b.knR, b.ftR]] as const) {
    out.push(k.limb(hp, b.d.thigh, o.legD, o.legD * 0.85, o.leg, { tess }));
    out.push(k.limb(kn, b.d.shin, o.legD * 0.85, o.legD * 0.7, o.leg, { tess }));
    if (o.joint) out.push(k.sph(kn, o.legD * 1.05, o.joint, { seg: 3 }));
    out.push(k.box(ft, o.legD * 1.0, o.legD * 0.55, o.legD * 1.9, o.foot ?? o.leg, { pos: [0, o.legD * 0.2, o.legD * 0.45] }));
  }
  return out;
}

export type BipedAttack = 'swing' | 'smash' | 'thrust' | 'claw' | 'bow' | 'scythe' | 'whip' | 'punch';

export interface BipedStyle {
  attack: BipedAttack;
  hunch?: number;          // inclinação do tronco para frente
  armsForward?: number;    // zumbi: braços esticados à frente
  gaitAmp?: number;
  heavy?: number;          // 0..1 passos pesados (balanço lateral)
  jerky?: boolean;         // movimento "quebrado" (esqueletos)
}

/** Animação genérica de bípede (idle/andar/golpes/conjuração/dano/morte). */
export function animBiped(b: Biped, c: AnimCtx, st: BipedStyle): void {
  const amp = st.gaitAmp ?? 0.55;
  const g = st.jerky ? c.gait + Math.sin(c.gait * 3) * 0.25 : c.gait;
  const s = Math.sin(g);
  const co = Math.cos(g);
  const mv = c.moving;
  const breath = Math.sin(c.t * 2) * 0.03;
  const hunch = st.hunch ?? 0;
  const af = st.armsForward ?? 0;

  // pernas
  let lL = -amp * s * mv, lR = amp * s * mv;
  let kL = 0.08 + mv * 0.75 * Math.max(0, co), kR = 0.08 + mv * 0.75 * Math.max(0, -co);
  // tronco
  let sx = hunch + breath + mv * 0.08;
  let sy = -s * 0.12 * mv;
  let sz = (st.heavy ?? 0) * s * 0.1 * mv;
  let hx = -hunch * 0.6 - breath;
  let by = -Math.abs(co) * 0.03 * mv;
  // braços
  let aLx = amp * 0.8 * s * mv - af * 1.4, aRx = -amp * 0.8 * s * mv - af * 1.4;
  let aLz = -0.12, aRz = 0.12;
  let eL = -0.25 - af * 0.1, eR = -0.25 - af * 0.1;
  let aLy = 0, aRy = 0;

  // golpes
  const w = c.wind, k = c.strike;
  switch (st.attack) {
    case 'swing':
      aRx += -2.7 * w - 0.9 * k; eR += -0.5 * w + 0.15 * k; sx += -0.2 * w + 0.35 * k; sy += 0.3 * w - 0.35 * k;
      break;
    case 'smash':
      aRx += -2.8 * w - 1.0 * k; aLx += -2.8 * w - 1.0 * k; eR += -0.4 * w; eL += -0.4 * w;
      sx += -0.3 * w + 0.6 * k; by += 0.05 * w - 0.15 * k; kL += 0.5 * k; kR += 0.5 * k; lL += -0.4 * k;
      break;
    case 'thrust':
      aRx += 0.4 * w - 1.6 * k; eR += -1.5 * w; sx += -0.15 * w + 0.35 * k; lL += -0.5 * k; kL += 0.4 * k; sy += 0.3 * w - 0.3 * k;
      break;
    case 'claw':
      aRx += -2.0 * w - 1.0 * k; aLx += -1.4 * w - 0.7 * k; eR += -0.6 * w; sx += -0.15 * w + 0.5 * k; hx += 0.2 * k; lL += -0.4 * k; kL += 0.4 * k;
      break;
    case 'punch':
      aRx += 0.5 * w - 1.9 * k; eR += -1.6 * w + 1.4 * k; sx += -0.1 * w + 0.3 * k; sy += 0.4 * w - 0.4 * k;
      break;
    case 'bow': {
      const aim = Math.max(w, k);
      aLx = lerp(aLx, -1.5, aim); eL = lerp(eL, 0, aim); aLz = -0.1;
      aRx = lerp(aRx, -1.45, aim); aRz = -0.3 * aim; eR = lerp(eR, -2.2, w);
      sy += -0.3 * aim;
      break;
    }
    case 'scythe':
      aRx += -2.4 * w - 1.0 * k; aLx += -2.2 * w - 0.9 * k; eR += -0.3 * w; eL += -0.6 * w;
      sy += 0.6 * w - 0.7 * k; sx += -0.2 * w + 0.35 * k;
      break;
    case 'whip':
      aRx += -2.9 * w - 1.3 * k; eR += -1.0 * w; sx += -0.2 * w + 0.3 * k; sy += 0.4 * w - 0.4 * k;
      break;
  }
  // conjuração: braços erguidos
  if (c.cast > 0) {
    const u = c.cast;
    aRx = lerp(aRx, -2.4, u); aLx = lerp(aLx, -2.2, u); aRz = lerp(aRz, 0.45, u); aLz = lerp(aLz, -0.45, u);
    eR = lerp(eR, -0.3, u); eL = lerp(eL, -0.3, u); sx = lerp(sx, -0.15, u); hx = lerp(hx, -0.3, u);
  }
  // dano: recuo
  if (c.hurt > 0) {
    const h = c.hurt;
    sx -= 0.45 * h; hx += 0.3 * h; aRz += 0.4 * h; aLz -= 0.4 * h; aRx -= 0.3 * h; aLx -= 0.3 * h;
  }
  // no ar
  if (c.air > 0) {
    lL = lerp(lL, -0.9, c.air); kL = lerp(kL, 1.3, c.air); lR = lerp(lR, 0.2, c.air); kR = lerp(kR, 0.5, c.air);
  }
  // morte: joelhos cedem (o wrapper tomba o corpo)
  if (c.dead > 0) {
    const d = c.dead;
    kL = lerp(kL, 1.2, d); kR = lerp(kR, 1.0, d); lL = lerp(lL, -0.6, d); lR = lerp(lR, -0.4, d);
    by = lerp(by, -0.25 * b.d.hipY, d); aRz = lerp(aRz, 0.9, d); aLz = lerp(aLz, -0.9, d); hx = lerp(hx, 0.4, d);
  }
  b.pelvis.position.y = b.d.hipY + by * b.d.hipY;
  b.pelvis.rotation.y = s * 0.1 * mv;
  b.spine.rotation.set(sx, sy, sz);
  b.head.rotation.set(hx - sx * 0.3, -sy * 0.5, 0);
  b.shL.rotation.set(aLx, aLy, aLz);
  b.shR.rotation.set(aRx, aRy, aRz);
  b.elL.rotation.x = Math.min(0, eL);
  b.elR.rotation.x = Math.min(0, eR);
  b.hipL.rotation.x = lL;
  b.hipR.rotation.x = lR;
  b.knL.rotation.x = Math.max(0, kL);
  b.knR.rotation.x = Math.max(0, kR);
  b.ftL.rotation.x = -(lL + kL) * 0.8;
  b.ftR.rotation.x = -(lR + kR) * 0.8;
}

/** Ondulação de uma cadeia de nós (caudas, tentáculos). */
export function waveChain(nodes: TransformNode[], t: number, amp: number, freq: number, axis: 'x' | 'z' = 'x', offset = 0, base = 0): void {
  for (let i = 0; i < nodes.length; i++) {
    nodes[i].rotation[axis] = base + Math.sin(t * freq - i * 0.7 + offset) * amp;
  }
}

export { clamp };
