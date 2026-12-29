// Rig humanoide modular (jogador das 4 classes e NPCs).
// Hierarquia: root → yaw (virar) → body (colapso/queda) → pelve → {coluna → pescoço → cabeça,
// ombros → cotovelos → mãos → grip} e {quadris → joelhos → tornozelos}.
// Toda a animação é procedural: cada estado gera uma pose-alvo (ângulos), que é perseguida com
// amortecimento exponencial para transições suaves.
import { Color3 } from '../babylon';
import type { AbstractMesh, Mesh, Scene, StandardMaterial, TransformNode } from '../babylon';
import type { Appearance, ClassId, EquipSlot, WeaponType } from '../../sim/types';
import type { CreateHumanoid, HumanoidLook, HumanoidRig, PoseInput } from '../contracts';
import { Kit, PI, clamp, col, dampK, dyn, easeOut, lerp, ownMat, seg, shade, smooth } from './kit';
import { buildEquipment, torsoShell } from './equipment';
import { HeroSkin } from './heroSkin';
import type { EquipBuild } from './equipment';
import { BODY } from './rigTypes';
import type { BaseParts, HumanBones, WeaponVisual } from './rigTypes';

// ------------------------------------------------------------------ pose

/** Campos da pose (radianos, exceto by/glow/draw/arrow). */
const FIELDS = [
  'by', 'bx', 'bz', 'byaw',
  'px', 'py', 'sx', 'sy', 'sz', 'hx', 'hy',
  'aLx', 'aLy', 'aLz', 'eL', 'wL',
  'aRx', 'aRy', 'aRz', 'eR', 'wR',
  'lLx', 'lLz', 'kL', 'lRx', 'lRz', 'kR',
  'glowR', 'glowL', 'draw', 'arrow',
] as const;
type Field = (typeof FIELDS)[number];
type Pose = Record<Field, number>;
type Key = [number, Partial<Pose>];

function zeroPose(): Pose {
  const p = {} as Pose;
  for (const f of FIELDS) p[f] = 0;
  return p;
}

/** Aplica keyframes (t em 0..1) sobre a pose base, com interpolação suave entre chaves. */
function keys(p: number, base: Pose, ks: Key[]): void {
  if (p <= ks[0][0]) {
    Object.assign(base, ks[0][1]);
    return;
  }
  const last = ks[ks.length - 1];
  if (p >= last[0]) {
    Object.assign(base, last[1]);
    return;
  }
  let i = 0;
  while (i < ks.length - 2 && p >= ks[i + 1][0]) i++;
  const [t0, a] = ks[i];
  const [t1, b] = ks[i + 1];
  const u = smooth((p - t0) / (t1 - t0));
  const src: Pose = { ...base };
  for (const f of Object.keys(a) as Field[]) base[f] = lerp(a[f] as number, b[f] ?? src[f], u);
  for (const f of Object.keys(b) as Field[]) if (!(f in a)) base[f] = lerp(src[f], b[f] as number, u);
}

// Estados sem amortecimento angular (rotação inteira)
const DIRECT: Field[] = ['byaw'];

/** Ângulo de 3/4: quanto o personagem gira em direção à câmera (que olha para +z). */
const TURN = 0.68;

// ------------------------------------------------------------------ construção do corpo

interface BodyBuild {
  bones: HumanBones;
  base: BaseParts;
  skinMeshes: Mesh[];
}

function buildBody(k: Kit, look: HumanoidLook, classId: ClassId | undefined, npc: boolean): BodyBuild {
  const cloth = look.cloth;
  const pants = shade(cloth, -0.38);
  const boot = '#3b2a20';
  const skin = look.skin;
  const hair = look.hair;
  const acc = look.accent;

  const yaw = k.node(null, 'yaw');
  const body = k.node(yaw, 'body');
  const pelvis = k.node(body, 'pelvis', [0, BODY.hipY, 0]);
  const spine = k.node(pelvis, 'spine', [0, 0.04, 0]);
  const chest = k.node(spine, 'chest', [0, BODY.torso / 2, 0]);
  const neck = k.node(spine, 'neck', [0, BODY.torso + 0.02, 0]);
  const head = k.node(neck, 'head', [0, 0.02, 0]);

  const arm = (s: number) => {
    const sh = k.node(spine, `ombro${s}`, [s * BODY.shoulderX, BODY.torso - 0.06, 0]);
    const el = k.node(sh, `cotovelo${s}`, [0, -BODY.upperArm, 0]);
    const ha = k.node(el, `mao${s}`, [0, -BODY.foreArm, 0]);
    const gr = k.node(ha, `grip${s}`, [0, -0.05, 0.0]);
    return [sh, el, ha, gr] as const;
  };
  const leg = (s: number) => {
    const hp = k.node(pelvis, `quadril${s}`, [s * BODY.hipX, -0.02, 0]);
    const kn = k.node(hp, `joelho${s}`, [0, -BODY.thigh, 0]);
    const an = k.node(kn, `tornozelo${s}`, [0, -BODY.shin, 0]);
    return [hp, kn, an] as const;
  };
  const [shoulderL, elbowL, handL, gripL] = arm(-1);
  const [shoulderR, elbowR, handR, gripR] = arm(1);
  const [hipL, kneeL, ankleL] = leg(-1);
  const [hipR, kneeR, ankleR] = leg(1);
  const bones: HumanBones = {
    yaw, body, pelvis, spine, chest, neck, head,
    shoulderL, elbowL, handL, gripL, shoulderR, elbowR, handR, gripR,
    hipL, kneeL, ankleL, hipR, kneeR, ankleR,
  };
  const skinMeshes: Mesh[] = [];
  const base: BaseParts = { hairTop: [], classHat: [], robe: [] };

  // tronco + quadril
  torsoShell(k, spine, cloth, 1);
  const hips = k.cyl(pelvis, 0.2, 0.33, 0.3, pants, { pos: [0, -0.04, 0], tess: 6 });
  hips.scaling.z = 0.66;
  k.cyl(pelvis, 0.06, 0.34, 0.34, acc, { pos: [0, 0.05, 0], tess: 6 }).scaling.z = 0.66; // cinto
  k.box(pelvis, 0.07, 0.06, 0.03, shade(acc, 0.3), { pos: [0, 0.05, 0.12] }); // fivela
  // pescoço + cabeça
  skinMeshes.push(k.cyl(neck, 0.1, 0.09, 0.1, skin, { pos: [0, 0, 0], tess: 6 }));
  const headM = k.sph(head, BODY.headR * 2, skin, { pos: [0, 0.14, 0], seg: 6 });
  headM.scaling.set(0.95, 1.02, 1);
  skinMeshes.push(headM);
  k.sph(head, 0.045, skin, { pos: [0, 0.12, 0.15], seg: 3 }); // nariz
  for (const s of [-1, 1]) k.box(head, 0.035, 0.05, 0.02, '#1a1418', { pos: [s * 0.055, 0.15, 0.135] }); // olhos
  for (const s of [-1, 1]) k.box(head, 0.05, 0.015, 0.02, shade(hair, -0.2), { pos: [s * 0.058, 0.195, 0.14], rot: [0, 0, s * -0.15] }); // sobrancelhas

  // cabelo base (topo/costas)
  const hairTop = k.sph(head, 0.33, hair, { pos: [0, 0.16, -0.015], slice: 0.55, seg: 6 });
  hairTop.scaling.set(1, 1.05, 1.05);
  base.hairTop.push(hairTop);
  const hairBack = k.box(head, 0.28, 0.2, 0.1, hair, { pos: [0, 0.1, -0.1] });
  void hairBack;

  // braços
  for (const [sh, el, ha] of [[shoulderL, elbowL, handL], [shoulderR, elbowR, handR]] as const) {
    k.sph(sh, 0.13, cloth, { seg: 4 });
    k.limb(sh, BODY.upperArm, 0.11, 0.095, cloth, { tess: 6 });
    skinMeshes.push(k.limb(el, BODY.foreArm, 0.09, 0.075, skin, { tess: 6 }));
    k.cyl(el, 0.08, 0.1, 0.1, shade(cloth, -0.15), { pos: [0, -0.03, 0], tess: 6 }); // punho da manga
    skinMeshes.push(k.box(ha, 0.08, 0.09, 0.09, skin, { pos: [0, -0.045, 0] }));
  }
  // pernas
  for (const [hp, kn, an] of [[hipL, kneeL, ankleL], [hipR, kneeR, ankleR]] as const) {
    k.limb(hp, BODY.thigh, 0.14, 0.11, pants, { tess: 6 });
    k.limb(kn, BODY.shin, 0.11, 0.09, pants, { tess: 6 });
    k.box(an, 0.12, 0.08, 0.23, boot, { pos: [0, -0.02, 0.045] });
    k.cyl(kn, 0.16, 0.115, 0.11, boot, { pos: [0, -BODY.shin + 0.08, 0], tess: 6 }); // cano da bota
  }

  // --- traços de classe / NPC
  const hat = look.hat;
  if (classId === 'mago') {
    // túnica longa + chapéu pontudo macio
    const robe = k.cyl(pelvis, 0.62, 0.36, 0.56, cloth, { pos: [0, -0.3, 0], tess: 8 });
    robe.scaling.z = 0.75;
    const hem = k.torus(pelvis, 0.56, 0.025, acc, { pos: [0, -0.6, 0], tess: 10 });
    hem.scaling.z = 0.75;
    base.robe.push(robe, hem);
    const brim = k.cyl(head, 0.03, 0.46, 0.46, cloth, { pos: [0, 0.25, -0.01], tess: 10 });
    const cone = k.cyl(head, 0.36, 0.02, 0.27, cloth, { pos: [0, 0.43, -0.05], rot: [-0.3, 0, 0], tess: 8 });
    const band = k.cyl(head, 0.05, 0.28, 0.28, acc, { pos: [0, 0.28, -0.01], tess: 8 });
    base.classHat.push(brim, cone, band);
    // cabelo comprido
    k.box(head, 0.26, 0.3, 0.08, hair, { pos: [0, 0.0, -0.12] });
  } else if (classId === 'arqueiro') {
    // capuz caído, aljava nas costas, rabo de cavalo
    const cowl = k.torus(spine, 0.3, 0.08, acc, { pos: [0, BODY.torso - 0.01, -0.01], tess: 10 });
    cowl.scaling.z = 0.8;
    const quiver = k.node(spine, 'aljava', [0.08, 0.28, -0.16], [0.35, 0, -0.35]);
    k.cyl(quiver, 0.48, 0.11, 0.09, '#6a4628', { tess: 6 });
    k.cyl(quiver, 0.05, 0.12, 0.12, acc, { pos: [0, 0.2, 0], tess: 6 });
    for (let i = 0; i < 3; i++) {
      k.cyl(quiver, 0.2, 0.012, 0.012, '#b08850', { pos: [(i - 1) * 0.03, 0.32, 0], tess: 3 });
      k.box(quiver, 0.004, 0.07, 0.04, '#e8e0d0', { pos: [(i - 1) * 0.03, 0.4, 0] });
    }
    k.cyl(head, 0.24, 0.03, 0.07, hair, { pos: [0, 0.1, -0.2], rot: [0.5, 0, 0], tess: 5 });
  } else if (classId === 'assassino') {
    // máscara/lenço sobre a boca + capuz
    const mask = k.cyl(head, 0.12, 0.31, 0.27, acc, { pos: [0, 0.05, 0.012], tess: 8 });
    mask.scaling.z = 1.02;
    k.box(head, 0.05, 0.16, 0.03, acc, { pos: [0.02, 0.0, -0.15], rot: [0.5, 0, 0.2] }); // ponta do lenço
    const hood = k.sph(head, 0.36, cloth, { pos: [0, 0.15, -0.02], slice: 0.6, seg: 6 });
    hood.rotation.x = -0.25;
    hood.scaling.set(1.02, 1.05, 1.1);
    base.classHat.push(hood);
    // faixa na cintura
    k.box(pelvis, 0.06, 0.24, 0.03, acc, { pos: [0.12, -0.1, 0.1], rot: [0, 0, 0.2] });
  } else if (classId === 'guerreiro') {
    // alça diagonal e ombreira simples de couro
    k.box(spine, 0.05, 0.6, 0.02, acc, { pos: [0, 0.27, 0.125], rot: [0, 0, -0.6] });
    k.box(head, 0.26, 0.08, 0.2, hair, { pos: [0, 0.27, 0.02] }); // franja curta
  }

  // chapéus de NPC
  if (npc && hat) {
    if (hat === 'avental') {
      k.box(spine, 0.3, 0.36, 0.02, '#8a7a60', { pos: [0, 0.2, 0.13] });
      k.box(pelvis, 0.32, 0.42, 0.02, '#8a7a60', { pos: [0, -0.2, 0.13] });
      k.box(spine, 0.03, 0.3, 0.02, '#6a5a40', { pos: [-0.12, 0.42, 0.06], rot: [0.3, 0, 0] });
    } else if (hat === 'lenco') {
      const sc = k.sph(head, 0.35, acc, { pos: [0, 0.155, -0.01], slice: 0.56, seg: 6 });
      sc.scaling.set(1.02, 1.04, 1.06);
      k.box(head, 0.06, 0.12, 0.05, acc, { pos: [0, 0.07, -0.17], rot: [0.4, 0, 0] });
      base.classHat.push(sc);
    } else if (hat === 'capuz') {
      const hood = k.sph(head, 0.4, cloth, { pos: [0, 0.15, -0.03], slice: 0.62, seg: 6 });
      hood.rotation.x = -0.3;
      k.cyl(head, 0.3, 0.02, 0.2, cloth, { pos: [0, 0.02, -0.2], rot: [-1.1, 0, 0], tess: 6 });
      base.classHat.push(hood);
      if (classId !== 'mago') {
        const robe = k.cyl(pelvis, 0.7, 0.36, 0.58, cloth, { pos: [0, -0.33, 0], tess: 8 });
        robe.scaling.z = 0.75;
        base.robe.push(robe);
      }
    } else if (hat === 'elmo') {
      const d = k.sph(head, 0.36, '#9aa0a8', { pos: [0, 0.13, 0], slice: 0.55, seg: 6 });
      d.scaling.set(1, 1.05, 1.05);
      k.torus(head, 0.34, 0.03, '#6a6a72', { pos: [0, 0.14, 0], tess: 12 });
      k.box(head, 0.035, 0.12, 0.03, '#9aa0a8', { pos: [0, 0.08, 0.175] });
      base.hairTop.push(hairTop);
      hairTop.setEnabled(false);
      // tabardo da guarda
      k.box(spine, 0.22, 0.44, 0.02, acc, { pos: [0, 0.24, 0.13] });
    }
  }
  return { bones, base, skinMeshes };
}

// ------------------------------------------------------------------ rig

interface SlotEntry {
  meshes: AbstractMesh[];
  nodes: TransformNode[];
  build: EquipBuild;
}

class Humanoid implements HumanoidRig {
  readonly root: TransformNode;
  private k: Kit;
  private b: HumanBones;
  private base: BaseParts;
  private slots = new Map<EquipSlot, SlotEntry>();
  private weapon: WeaponVisual | null = null;
  private cur: Pose = zeroPose();
  private tgt: Pose = zeroPose();
  private yawCur: number;
  private time = 0;
  private walkPh = 0;
  private castMat: StandardMaterial;
  private glowR: Mesh;
  private glowL: Mesh;
  private lastFlash = -1;
  private lastVis = -1;
  private castHex = '';
  private npcId?: string;
  /** Visual GLB do herói (por classe), dirigido por este rig. null = só o boneco procedural. */
  private skin: HeroSkin | null = null;
  private bodyMeshes: AbstractMesh[] = [];
  /** Chamado quando as malhas visíveis mudam (para registrar sombras). */
  onMeshesChanged?: (meshes: AbstractMesh[]) => void;

  constructor(private scene: Scene, look: HumanoidLook, opts: { classId?: ClassId; npc?: boolean; npcId?: string; scale?: number } = {}) {
    this.k = new Kit(scene, `hum${Math.floor(Math.random() * 1e6)}`);
    this.root = this.k.node(null, 'root');
    const built = buildBody(this.k, look, opts.classId, !!opts.npc);
    this.b = built.bones;
    this.base = built.base;
    // partes alternáveis não podem ser fundidas
    for (const key of Object.keys(this.base) as (keyof BaseParts)[]) for (const m of this.base[key]) dyn(m);
    this.bodyMeshes = this.k.optimize(this.k.meshes.slice());
    this.b.yaw.parent = this.root;
    if (opts.scale) this.root.scaling.setAll(opts.scale);
    this.yawCur = PI / 2 + TURN;
    this.b.yaw.rotation.y = this.yawCur;
    // esferas de brilho nas mãos (conjuração)
    this.castMat = ownMat(scene, `${this.k.prefix}_cast`, '#80c0ff', 1, 0.85);
    this.castMat.disableLighting = true;
    this.glowR = this.k.sph(this.b.handR, 0.16, '#ffffff', { mat: this.castMat, pos: [0, -0.08, 0.02], seg: 4 });
    this.glowL = this.k.sph(this.b.handL, 0.16, '#ffffff', { mat: this.castMat, pos: [0, -0.08, 0.02], seg: 4 });
    this.glowR.setEnabled(false);
    this.glowL.setEnabled(false);
    dyn(this.glowR);
    dyn(this.glowL);
    // pose inicial = idle sem amortecimento
    this.computeTarget({
      state: 'idle', stateTime: 0, facing: 1, speed: 0, vy: 0, onGround: true, attackPhase: 0, comboIndex: 0,
      hurtFlash: 0, invisible: false, weapon: null,
    });
    Object.assign(this.cur, this.tgt);
    this.apply();
    this.npcId = opts.npcId;
    // modelo 3D próprio da classe ou do NPC (o boneco procedural é a reserva se o GLB falhar)
    const skinId = opts.npcId ? `npc_${opts.npcId}` : !opts.npc && opts.classId ? HERO_MODELS[opts.classId] : undefined;
    if (skinId) {
      this.skin = new HeroSkin(scene, this.b, skinId, this.k.prefix, (sk) => {
        this.refreshVisibility();
        this.lastFlash = -1;
        this.lastVis = -1;
        this.onMeshesChanged?.(sk.meshes);
      });
    }
  }

  /** Com o modelo GLB ativo, o corpo procedural e as peças vestidas somem; arma e escudo continuam. */
  private refreshVisibility(): void {
    const glb = !!this.skin?.active;
    for (const m of this.bodyMeshes) m.setEnabled(!glb);
    for (const [slot, e] of this.slots) {
      const keep = slot === 'arma' || slot === 'escudo';
      for (const m of e.meshes) m.setEnabled(keep || !glb);
    }
    this.refreshBaseParts();
  }

  // ---------------------------------------------------------------- equipamento

  setEquipment(slot: EquipSlot, app: Appearance | null): void {
    const old = this.slots.get(slot);
    if (old) {
      for (const m of old.meshes) this.k.remove(m);
      for (const n of old.nodes) {
        const i = this.k.nodes.indexOf(n);
        if (i >= 0) this.k.nodes.splice(i, 1);
        n.dispose();
      }
      if (old.build.weapon) this.weapon = null;
      this.slots.delete(slot);
    }
    if (app) {
      const m0 = this.k.meshes.length;
      const n0 = this.k.nodes.length;
      const build = buildEquipment(this.k, this.b, slot, app);
      const meshes = this.k.optimize(this.k.meshes.slice(m0));
      this.slots.set(slot, { meshes, nodes: this.k.nodes.slice(n0), build });
      if (build.weapon) this.weapon = build.weapon;
    }
    this.refreshVisibility();
    // reaplica efeitos de transparência/piscar às malhas novas
    this.lastFlash = -1;
    this.lastVis = -1;
  }

  private refreshBaseParts(): void {
    const hidden = new Set<keyof BaseParts>();
    for (const e of this.slots.values()) for (const h of e.build.hides ?? []) hidden.add(h);
    const glb = !!this.skin?.active;
    for (const key of Object.keys(this.base) as (keyof BaseParts)[]) {
      for (const m of this.base[key]) m.setEnabled(!glb && !hidden.has(key));
    }
  }

  // ---------------------------------------------------------------- pose-alvo

  private computeTarget(p: PoseInput): void {
    const t = this.tgt;
    for (const f of FIELDS) t[f] = 0;
    const w: WeaponType | null = p.weapon ?? this.weapon?.type ?? null;
    const time = this.time;
    const breath = Math.sin(time * 2.2);

    // ---- base de guarda por arma (idle) ---------------------------------
    const stance = (crouch = 0) => {
      t.aLz = -0.1; t.aRz = 0.1; t.eL = -0.2; t.eR = -0.2;
      t.lLx = -0.12; t.lRx = 0.12; t.kL = 0.12 + crouch; t.kR = 0.12 + crouch;
      t.lLz = -0.04; t.lRz = 0.04;
      t.by = -crouch * 0.12;
      t.wR = -0.4; t.wL = -0.3;
      switch (w) {
        case 'espada':
          t.aRx = -0.3; t.eR = -0.95; t.wR = -1.05; t.aRz = 0.15;
          t.aLx = -0.25; t.eL = -0.55; t.aLz = -0.15;
          break;
        case 'cajado':
          t.aRx = -0.35; t.eR = -0.55; t.wR = 0.12;
          t.aLx = 0.05; t.eL = -0.3;
          break;
        case 'arco':
          t.aLx = -0.35; t.eL = -0.5; t.wL = -1.25; t.aLz = -0.2;
          t.aRx = 0.1; t.eR = -0.3;
          break;
        case 'adagas':
          t.aRx = -0.45; t.eR = -1.35; t.wR = -0.75; t.aRz = 0.25;
          t.aLx = -0.15; t.eL = -1.5; t.wL = -1.3; t.aLz = -0.25;
          t.sx = 0.12;
          break;
        default:
          t.aRx = 0.05; t.aLx = 0.05;
      }
    };

    const ph = p.attackPhase;
    const st = p.stateTime;
    switch (p.state) {
      case 'idle': {
        stance(w === 'adagas' ? 0.25 : 0.05);
        t.sx += breath * 0.025;
        t.by += Math.sin(time * 2.2 + 0.6) * 0.008;
        t.aLz -= breath * 0.03; t.aRz += breath * 0.03;
        t.hx = -breath * 0.02;
        if (this.npcId) NPC_IDLE[this.npcId]?.(t, time);
        break;
      }
      case 'walk':
      case 'run': {
        const run = p.state === 'run' || p.speed > 4.8;
        stance(0);
        const ang = this.walkPh;
        const A = run ? 0.95 : 0.5;
        const s = Math.sin(ang);
        const c = Math.cos(ang);
        t.lLx = -A * s; t.lRx = A * s;
        t.kL = 0.1 + (run ? 1.5 : 0.8) * Math.max(0, c);
        t.kR = 0.1 + (run ? 1.5 : 0.8) * Math.max(0, -c);
        t.lLz = 0; t.lRz = 0;
        t.by = run ? -0.07 + Math.abs(s) * 0.06 : -0.015 + Math.abs(s) * 0.025;
        t.sx = run ? 0.3 : 0.06; t.hx = run ? -0.2 : -0.03;
        t.sy = -s * (run ? 0.18 : 0.1);
        t.py = s * 0.1;
        const armA = run ? 0.9 : 0.45;
        // braço livre balança oposto à perna; braço armado mantém a guarda e balança menos
        const freeL = w !== 'arco';
        const freeR = w !== 'espada' && w !== 'cajado' && w !== 'adagas';
        if (freeL) { t.aLx = armA * s - (run ? 0.2 : 0); t.eL = run ? -1.3 : -0.3; }
        else { t.aLx += armA * 0.3 * s; }
        if (freeR) { t.aRx = -armA * s - (run ? 0.2 : 0); t.eR = run ? -1.3 : -0.3; }
        else { t.aRx += -armA * 0.3 * s; if (run && w === 'espada') { t.aRx = 0.25 - armA * 0.25 * s; t.eR = -1.35; t.wR = -1.25; } }
        if (w === 'adagas' && run) { t.aRx = 0.7; t.eR = -0.4; t.wR = 0.6; t.aLx = 0.6; t.eL = -0.4; t.wL = 0.6; t.sx = 0.45; }
        break;
      }
      case 'jump': {
        stance(0);
        t.lLx = -1.1; t.kL = 1.7; t.lRx = 0.25; t.kR = 0.6;
        t.sx = 0.1; t.hx = -0.15;
        if (w !== 'arco') { t.aLx = -0.9; t.aLz = -0.5; t.eL = -0.6; }
        if (!w || w === 'arco') { t.aRx = 0.6; t.aRz = 0.5; t.eR = -0.4; }
        break;
      }
      case 'fall': {
        stance(0);
        const fl = Math.sin(time * 9) * 0.08;
        t.lLx = -0.45; t.kL = 0.55; t.lRx = 0.1; t.kR = 0.35 + fl;
        t.aLz = -1.0 + fl; t.eL = -0.4;
        if (!w || w === 'arco') { t.aRz = 1.0 - fl; t.eR = -0.4; }
        t.sx = -0.05; t.hx = 0.1;
        break;
      }
      case 'attack':
        stance(0.1);
        this.attackPose(t, w, ph, p.comboIndex);
        break;
      case 'skill':
        stance(0.15);
        this.skillPose(t, w, ph);
        break;
      case 'cast': {
        stance(0.05);
        const up = easeOut(seg(ph, 0, 0.35));
        const pulse = 0.5 + 0.5 * Math.sin(time * 14);
        t.aRx = lerp(t.aRx, -2.5, up); t.aRz = 0.35; t.eR = lerp(t.eR, -0.25, up);
        t.aLx = lerp(t.aLx, -2.2, up); t.aLz = -0.45; t.eL = lerp(t.eL, -0.35, up);
        t.wR = lerp(t.wR, w === 'cajado' ? 0.2 : -1.6, up); t.wL = lerp(t.wL, -2.0, up);
        t.sx = -0.15 * up; t.hx = -0.25 * up; t.by -= 0.04;
        t.glowR = up * (0.75 + 0.25 * pulse) * (1 - seg(ph, 0.85, 1));
        t.glowL = t.glowR * 0.8;
        break;
      }
      case 'defend': {
        stance(0.2);
        const hasShield = this.slots.has('escudo');
        if (hasShield) {
          t.aLx = -1.45; t.aLy = 1.15; t.aLz = 0; t.eL = -1.55;
          t.aRx = 0.1; t.eR = -0.9; t.wR = -0.3;
        } else if (w === 'adagas') {
          t.aRx = -1.3; t.aRy = 0.6; t.eR = -1.6; t.wR = -2.4;
          t.aLx = -1.3; t.aLy = -0.6; t.eL = -1.6; t.wL = -2.4;
        } else if (w === 'cajado') {
          t.aRx = -1.1; t.eR = -0.6; t.aRy = 0.5; t.wR = 1.1;
          t.aLx = -1.2; t.aLy = 0.4; t.eL = -0.9;
        } else {
          t.aRx = -1.3; t.eR = -1.1; t.aRy = 0.4; t.wR = -1.3;
          t.aLx = -1.0; t.eL = -1.4; t.aLy = 0.6;
        }
        t.sx = 0.15; t.hx = -0.05;
        break;
      }
      case 'hurt': {
        stance(0.15);
        const r = 1 - seg(st, 0, 0.4);
        const sh = Math.sin(st * 40) * 0.05 * r;
        t.sx = -0.45 * r; t.hx = 0.35 * r + sh; t.bx = -0.12 * r;
        t.aRx -= 0.5 * r; t.aRz += 0.4 * r; t.aLx -= 0.6 * r; t.aLz -= 0.5 * r;
        t.kL += 0.3 * r; t.kR += 0.2 * r; t.lRx += 0.3 * r;
        break;
      }
      case 'dead': {
        stance(0);
        const kneel = easeOut(seg(st, 0, 0.25));
        const fall = easeOut(seg(st, 0.15, 0.65));
        const bounce = Math.sin(seg(st, 0.65, 0.95) * PI) * 0.06;
        t.kL = 0.9 * kneel * (1 - fall) + 0.15; t.kR = 0.7 * kneel * (1 - fall) + 0.1;
        t.lLx = -0.5 * kneel * (1 - fall) - 0.1 * fall; t.lRx = -0.3 * kneel * (1 - fall) + 0.15 * fall;
        t.by = -0.3 * kneel * (1 - fall) + fall * 0.14 + bounce;
        t.bx = -PI / 2 * fall;
        t.aRx = -0.5 * fall; t.aRz = 1.3 * fall; t.eR = -0.3;
        t.aLx = -0.3 * fall; t.aLz = -1.2 * fall; t.eL = -0.5;
        t.hx = 0.3 * fall; t.hy = 0.5 * fall; t.sx = 0;
        break;
      }
    }
  }

  /** Golpes básicos (attackPhase 0..1: antecipação → impacto → recuperação). */
  private attackPose(t: Pose, w: WeaponType | null, ph: number, combo: number): void {
    switch (w) {
      case 'espada': {
        if (combo % 4 === 0) {
          // corte descendente diagonal
          keys(ph, t, [
            [0, { aRx: -0.4, eR: -0.9, wR: -1.0 }],
            [0.28, { aRx: -2.9, aRz: 0.3, eR: -0.7, wR: -3.4, sx: -0.18, sy: 0.35, hx: 0.05 }],
            [0.5, { aRx: -0.65, aRz: 0.15, eR: -0.1, wR: 0.3, sx: 0.32, sy: -0.4, lLx: -0.5, kL: 0.5, by: -0.1 }],
            [0.72, { aRx: -0.5, eR: -0.2, wR: 0.25, sx: 0.28, sy: -0.3, lLx: -0.45, kL: 0.45, by: -0.08 }],
            [1, { aRx: -0.3, eR: -0.9, wR: -1.0 }],
          ]);
        } else if (combo % 4 === 1) {
          // corte ascendente reverso
          keys(ph, t, [
            [0, { aRx: -0.3, eR: -0.9, wR: -1.0 }],
            [0.25, { aRx: 0.75, aRz: 0.35, eR: -0.25, wR: 1.6, sx: 0.25, sy: -0.4, by: -0.08 }],
            [0.5, { aRx: -2.5, aRz: 0.2, eR: -0.25, wR: -2.6, sx: -0.12, sy: 0.35, lRx: 0.4, lLx: -0.4, kL: 0.3 }],
            [0.75, { aRx: -2.2, eR: -0.35, wR: -2.3, sx: -0.08, sy: 0.25 }],
            [1, { aRx: -0.3, eR: -0.9, wR: -1.0 }],
          ]);
        } else if (combo % 4 === 2) {
          // golpe pesado com salto e esmagamento (duas mãos)
          keys(ph, t, [
            [0, { aRx: -0.4, eR: -0.9, wR: -1.0, aLx: -0.3, eL: -0.5 }],
            [0.35, { aRx: -3.0, eR: -0.5, wR: -3.6, aLx: -2.9, aLz: 0.25, eL: -0.7, sx: -0.3, by: 0.18, lLx: -0.8, kL: 1.2, lRx: 0.2, kR: 0.6, hx: 0.1 }],
            [0.55, { aRx: -0.6, eR: -0.05, wR: 0.4, aLx: -0.5, aLz: 0.35, eL: -0.3, sx: 0.55, by: -0.3, lLx: -0.8, kL: 1.3, lRx: 0.5, kR: 0.9, hx: -0.2 }],
            [0.8, { aRx: -0.55, eR: -0.1, wR: 0.35, aLx: -0.4, aLz: 0.3, eL: -0.35, sx: 0.5, by: -0.28, lLx: -0.8, kL: 1.2, lRx: 0.5, kR: 0.9 }],
            [1, { aRx: -0.3, eR: -0.9, wR: -1.0, aLx: -0.25, eL: -0.55 }],
          ]);
        } else {
          // estocada
          keys(ph, t, [
            [0, { aRx: -0.3, eR: -0.9, wR: -1.0 }],
            [0.3, { aRx: 0.3, eR: -1.8, wR: 0, sx: -0.1, sy: 0.4, lRx: 0.3 }],
            [0.5, { aRx: -1.5, eR: 0, wR: 0, sx: 0.3, sy: -0.3, lLx: -0.7, kL: 0.6, lRx: 0.5, by: -0.12 }],
            [1, { aRx: -0.3, eR: -0.9, wR: -1.0 }],
          ]);
        }
        break;
      }
      case 'adagas': {
        const c = combo % 4;
        if (c === 0 || c === 1) {
          // estocadas rápidas alternando as mãos
          const R = c === 0;
          const pre: Partial<Pose> = R ? { aRx: 0.5, eR: -1.9, wR: -0.6, sy: 0.35 } : { aLx: 0.5, eL: -1.9, wL: -0.6, sy: -0.35 };
          const hit: Partial<Pose> = R
            ? { aRx: -1.55, eR: -0.05, wR: -1.65, sy: -0.45, sx: 0.35, lLx: -0.6, kL: 0.6, lRx: 0.4 }
            : { aLx: -1.55, eL: -0.05, wL: -1.65, sy: 0.45, sx: 0.35, lLx: -0.6, kL: 0.6, lRx: 0.4 };
          keys(ph, t, [[0, {}], [0.22, pre], [0.42, hit], [0.65, hit], [1, {}]]);
        } else if (c === 2) {
          // corte cruzado com as duas lâminas
          keys(ph, t, [
            [0, {}],
            [0.25, { aRx: -2.6, aRz: 0.6, eR: -0.4, wR: -2.6, aLx: -2.6, aLz: -0.6, eL: -0.4, wL: -2.6, sx: -0.15, by: 0.04 }],
            [0.5, { aRx: -0.6, aRz: -0.3, eR: -0.1, wR: -0.8, aLx: -0.6, aLz: 0.3, eL: -0.1, wL: -0.8, sx: 0.4, by: -0.14, lLx: -0.6, kL: 0.7 }],
            [0.7, { aRx: -0.5, aRz: -0.3, eR: -0.1, wR: -0.7, aLx: -0.5, aLz: 0.3, eL: -0.1, wL: -0.7, sx: 0.35, by: -0.12, lLx: -0.6, kL: 0.7 }],
            [1, {}],
          ]);
        } else {
          // pirueta finalizadora
          const spin = easeOut(seg(ph, 0.1, 0.6));
          t.byaw = -spin * PI * 2;
          const air = Math.sin(seg(ph, 0.05, 0.7) * PI);
          t.by = air * 0.35;
          t.aRz = 1.4 * air; t.aLz = -1.4 * air; t.eR = -0.2; t.eL = -0.2;
          t.aRx = -0.4; t.aLx = -0.4; t.wR = -1.2; t.wL = -1.2;
          t.lLx = -0.9 * air; t.kL = 1.5 * air; t.lRx = -0.3 * air; t.kR = 1.2 * air;
        }
        break;
      }
      case 'arco': {
        const heavy = combo % 4 === 2;
        const rel = heavy ? 0.7 : 0.6;
        const draw = smooth(seg(ph, 0.08, rel - 0.05));
        const after = seg(ph, rel, 1);
        const aim: Partial<Pose> = {
          aLx: -1.5, aLz: -0.1, eL: -0.05, wL: -1.57,
          aRx: -1.45, aRz: -0.35, aRy: 0, sy: -0.35, sx: heavy ? -0.12 : 0, hx: 0.05, hy: 0.3,
          lLx: -0.35, lRx: 0.3, kL: 0.2, kR: 0.15,
        };
        keys(ph, t, [[0, {}], [0.12, aim], [rel, aim], [rel + 0.15, aim], [1, {}]]);
        // mão da corda recua com o puxar
        const pull = ph < rel ? draw : 1 - smooth(seg(ph, rel, rel + 0.08));
        t.eR = lerp(t.eR, -2.3, pull * (ph < rel + 0.4 ? 1 : 1 - after));
        t.aRz -= 0.1 * pull;
        t.draw = ph < rel ? draw : Math.max(0, 1 - seg(ph, rel, rel + 0.05));
        t.arrow = ph < rel ? 1 : 0;
        if (ph >= rel && ph < rel + 0.15) { t.aRx += 0.4; t.aRz += 0.35; } // mão abre após soltar
        break;
      }
      case 'cajado': {
        const c = combo % 3;
        if (c === 0 || c === 1) {
          // estocada com o cajado (arremesso de orbe)
          keys(ph, t, [
            [0, {}],
            [0.3, { aRx: 0.3, eR: -1.2, wR: -0.4, sx: -0.15, sy: 0.3, lRx: 0.25 }],
            [0.5, { aRx: -1.35, eR: -0.1, wR: 1.25, sx: 0.3, sy: -0.3, lLx: -0.6, kL: 0.5, aLx: 0.4, eL: -0.6 }],
            [0.7, { aRx: -1.3, eR: -0.15, wR: 1.2, sx: 0.25, sy: -0.25, lLx: -0.55, kL: 0.5 }],
            [1, {}],
          ]);
          t.glowR = Math.sin(seg(ph, 0.25, 0.65) * PI) * 0.8;
        } else {
          // giro por cima da cabeça e golpe forte
          keys(ph, t, [
            [0, {}],
            [0.35, { aRx: -2.8, eR: -0.4, wR: -1.2, aLx: -2.6, eL: -0.5, aLz: 0.2, sx: -0.25, by: 0.06, hx: 0.1 }],
            [0.55, { aRx: -1.1, eR: -0.1, wR: 1.2, aLx: -1.0, eL: -0.3, aLz: 0.3, sx: 0.45, by: -0.16, lLx: -0.7, kL: 0.8 }],
            [0.8, { aRx: -1.0, eR: -0.1, wR: 1.15, aLx: -0.9, eL: -0.3, sx: 0.4, by: -0.15, lLx: -0.7, kL: 0.8 }],
            [1, {}],
          ]);
          t.glowR = Math.sin(seg(ph, 0.3, 0.8) * PI);
        }
        break;
      }
      default: {
        // soco (NPC ou desarmado)
        const R = combo % 2 === 0;
        keys(ph, t, [
          [0, {}],
          [0.3, R ? { aRx: 0.3, eR: -2.0, sy: 0.3 } : { aLx: 0.3, eL: -2.0, sy: -0.3 }],
          [0.5, R ? { aRx: -1.5, eR: -0.1, sy: -0.3, sx: 0.2 } : { aLx: -1.5, eL: -0.1, sy: 0.3, sx: 0.2 }],
          [1, {}],
        ]);
      }
    }
  }

  /** Pose de golpe especial (habilidade). */
  private skillPose(t: Pose, w: WeaponType | null, ph: number): void {
    switch (w) {
      case 'espada': {
        // giro com a lâmina estendida
        const spin = smooth(seg(ph, 0.15, 0.85));
        t.byaw = spin * PI * 2 * 1;
        t.aRx = -1.4; t.aRz = 0.9 * (ph > 0.1 ? 1 : ph * 10); t.eR = -0.05; t.wR = -0.2;
        t.aLx = -0.4; t.aLz = -1.0; t.eL = -0.4;
        t.lLx = -0.6; t.kL = 0.7; t.lRx = 0.5; t.kR = 0.5; t.by = -0.16; t.sx = 0.2;
        break;
      }
      case 'cajado': {
        // ergue o cajado com as duas mãos e crava à frente
        keys(ph, t, [
          [0, {}],
          [0.4, { aRx: -3.0, eR: -0.2, wR: -0.2, aLx: -2.9, eL: -0.3, aLz: 0.25, sx: -0.3, hx: 0.25, by: 0.04 }],
          [0.6, { aRx: -1.2, eR: -0.2, wR: 0.5, aLx: -1.1, eL: -0.4, aLz: 0.3, sx: 0.35, by: -0.18, lLx: -0.8, kL: 0.9 }],
          [1, { aRx: -1.1, eR: -0.2, wR: 0.4, aLx: -1.0, eL: -0.4, sx: 0.3, by: -0.15, lLx: -0.7, kL: 0.8 }],
        ]);
        t.glowR = 0.6 + 0.4 * Math.sin(this.time * 16);
        break;
      }
      case 'arco': {
        // mira para o alto (chuva de flechas)
        const draw = smooth(seg(ph, 0.1, 0.55));
        t.aLx = -2.4; t.eL = -0.05; t.wL = -2.4; t.aLz = -0.1;
        t.aRx = -2.35; t.aRz = -0.3; t.eR = lerp(-0.3, -2.2, ph < 0.6 ? draw : 1 - seg(ph, 0.6, 0.7));
        t.sx = -0.35; t.hx = -0.35; t.sy = -0.3;
        t.lLx = -0.4; t.lRx = 0.4; t.kR = 0.4; t.by = -0.06;
        t.draw = ph < 0.6 ? draw : 0;
        t.arrow = ph < 0.6 ? 1 : 0;
        break;
      }
      case 'adagas': {
        // investida baixa, lâminas para trás
        const lunge = easeOut(seg(ph, 0, 0.3));
        t.sx = 0.7 * lunge; t.hx = -0.5 * lunge; t.by = -0.28 * lunge;
        t.lLx = -1.1 * lunge; t.kL = 1.4 * lunge; t.lRx = 0.8 * lunge; t.kR = 0.3;
        t.aRx = 1.1 * lunge; t.eR = -0.2; t.wR = 1.0; t.aRz = 0.3;
        t.aLx = 1.0 * lunge; t.eL = -0.2; t.wL = 1.0; t.aLz = -0.3;
        if (ph > 0.65) {
          const s = easeOut(seg(ph, 0.65, 0.85));
          t.aRx = lerp(t.aRx, -1.6, s); t.aLx = lerp(t.aLx, -1.4, s); t.wR = lerp(1, -1.6, s); t.wL = lerp(1, -1.4, s);
        }
        break;
      }
      default: {
        t.aRx = -2.6; t.aLx = -2.6; t.aRz = 0.5; t.aLz = -0.5; t.sx = -0.2;
      }
    }
  }

  // ---------------------------------------------------------------- aplicação

  private apply(): void {
    const c = this.cur;
    const b = this.b;
    b.body.position.y = c.by;
    b.body.rotation.set(c.bx, 0, c.bz);
    b.pelvis.rotation.set(c.px, c.py, 0);
    b.spine.rotation.set(c.sx, c.sy, c.sz);
    b.head.rotation.set(c.hx - c.sx * 0.4, c.hy - c.sy * 0.5, 0);
    b.shoulderL.rotation.set(c.aLx, c.aLy, c.aLz);
    b.elbowL.rotation.x = c.eL;
    b.shoulderR.rotation.set(c.aRx, c.aRy, c.aRz);
    b.elbowR.rotation.x = c.eR;
    // punho: o ângulo da arma é absoluto em relação ao tronco
    b.handR.rotation.x = c.wR - c.aRx - c.eR;
    b.handL.rotation.x = c.wL - c.aLx - c.eL;
    b.hipL.rotation.set(c.lLx, 0, c.lLz);
    b.kneeL.rotation.x = c.kL;
    b.hipR.rotation.set(c.lRx, 0, c.lRz);
    b.kneeR.rotation.x = c.kR;
    // pés tendem a ficar paralelos ao chão
    b.ankleL.rotation.x = -(c.lLx + c.kL + c.px) * 0.8 - c.bx * 0;
    b.ankleR.rotation.x = -(c.lRx + c.kR + c.px) * 0.8;
  }

  update(dt: number, pose: PoseInput): void {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    // ciclo de passada baseado na distância percorrida (pés não deslizam)
    if (pose.state === 'walk' || pose.state === 'run') {
      const run = pose.state === 'run' || pose.speed > 4.8;
      const stride = run ? 2.1 : 1.35;
      this.walkPh += (Math.max(pose.speed, run ? 3 : 1.2) / stride) * PI * 2 * dt;
    }
    this.computeTarget(pose);
    // amortecimento: golpes respondem rápido, transições gerais mais suaves
    const fast = pose.state === 'attack' || pose.state === 'skill';
    const kk = dampK(fast ? 30 : pose.state === 'dead' ? 14 : pose.state === 'hurt' ? 22 : 15, dt);
    const c = this.cur;
    const t = this.tgt;
    for (const f of FIELDS) c[f] = DIRECT.includes(f) ? t[f] : c[f] + (t[f] - c[f]) * kk;
    if (Math.abs(t.byaw) < 1e-6) c.byaw = 0;
    this.apply();

    // virar: rotação Y suave, passando pela frente (rosto para a câmera)
    const target = pose.facing >= 0 ? PI / 2 + TURN : (3 * PI) / 2 - TURN;
    this.yawCur += (target - this.yawCur) * dampK(16, dt);
    this.b.yaw.rotation.y = this.yawCur + c.byaw * (pose.facing >= 0 ? 1 : -1);
    this.skin?.update();

    // arco: corda/flecha
    if (this.weapon?.update) this.weapon.update(clamp(c.draw, 0, 1), c.arrow > 0.5 && pose.state !== 'dead');

    // brilho de conjuração
    const g = Math.max(c.glowR, 0);
    const hex = pose.castColor ?? (this.weapon?.type === 'cajado' ? '#9fd4ff' : '#ffe9a0');
    if (hex !== this.castHex) {
      this.castHex = hex;
      const cc = col(hex);
      this.castMat.diffuseColor.copyFrom(cc);
      this.castMat.emissiveColor.copyFrom(cc);
    }
    const focusOnStaff = this.weapon?.type === 'cajado';
    if (g > 0.03) {
      this.glowR.setEnabled(true);
      const s = 0.5 + g * (pose.state === 'cast' ? 1.1 : 0.9) + Math.sin(this.time * 25) * 0.08;
      this.glowR.scaling.setAll(s);
      if (focusOnStaff && this.weapon) {
        this.glowR.parent = this.weapon.tip;
        this.glowR.position.set(0, 0, 0);
      } else {
        this.glowR.parent = this.b.handR;
        this.glowR.position.set(0, -0.08, 0.02);
      }
    } else this.glowR.setEnabled(false);
    if (c.glowL > 0.03) {
      this.glowL.setEnabled(true);
      this.glowL.scaling.setAll(0.4 + c.glowL * 0.8);
    } else this.glowL.setEnabled(false);

    this.applyEffects(pose);
  }

  /** Piscar de dano (overlay) e transparência (furtividade). */
  private applyEffects(pose: PoseInput): void {
    const flash = pose.hurtFlash > 0.02 ? Math.round(clamp(pose.hurtFlash, 0, 1) * 20) / 20 : 0;
    const vis = pose.invisible ? 0.32 : 1;
    if (flash === this.lastFlash && vis === this.lastVis) return;
    this.lastFlash = flash;
    this.lastVis = vis;
    for (const m of this.skin?.active ? [...this.k.meshes, ...this.skin.meshes] : this.k.meshes) {
      if (m === this.glowR || m === this.glowL) continue;
      m.visibility = vis;
      if (flash > 0) {
        m.renderOverlay = true;
        m.overlayColor = WHITE;
        m.overlayAlpha = 0.25 + flash * 0.6;
      } else if (m.renderOverlay) m.renderOverlay = false;
    }
  }

  getHandWorld(): { x: number; y: number; z: number } {
    const n = this.weapon?.tip ?? this.b.handR;
    n.computeWorldMatrix(true);
    const p = n.getAbsolutePosition();
    return { x: p.x, y: p.y, z: p.z };
  }

  meshes(): AbstractMesh[] {
    const own = this.k.meshes.filter((m) => m !== this.glowR && m !== this.glowL);
    return this.skin?.active ? [...own, ...this.skin.meshes] : own;
  }

  dispose(): void {
    this.skin?.dispose();
    this.k.dispose();
    this.castMat.dispose();
  }
}

const WHITE = new Color3(1, 1, 1);

/** Pulso suave 0→1→0 que acontece uma vez a cada `period` segundos e dura `dur`. */
const beat = (time: number, period: number, dur: number, off = 0): number => {
  const x = ((time + off) % period) / dur;
  return x < 1 ? Math.sin(x * PI) ** 2 : 0;
};

/** Atuação parada de cada NPC: postura e um gesto próprio, somados à respiração. */
const NPC_IDLE: Record<string, (t: Pose, time: number) => void> = {
  // ferreiro: curvado, braços pesados; de tempos em tempos bate o punho na palma
  bruno: (t, time) => {
    const k = beat(time, 5.5, 1.6); const hit = Math.max(0, Math.sin(time * 9)) * k;
    t.sx += 0.2; t.hx -= 0.12; t.aLz = -0.3; t.aRz = 0.3;
    t.aLx = -0.7 * k; t.eL = -0.35 - 0.95 * k; t.aRx = -0.9 * k + hit * 0.25; t.eR = -0.35 - 1.0 * k + hit * 0.45;
  },
  // mercadora: balança com o peso da loja nas costas e acena chamando freguês
  ilsa: (t, time) => {
    const k = beat(time, 6, 2.2);
    t.sx += 0.1; t.sz += Math.sin(time * 1.6) * 0.05; t.aLx = -0.35; t.eL = -1.2;
    t.aRx = -2.3 * k; t.aRz = 0.1 + 0.45 * k; t.eR = -0.3 - (0.35 + 0.3 * Math.sin(time * 11)) * k; t.hy = 0.2 * k;
  },
  // anciã: mãos juntas, cabeça baixa, escuta o chão
  oriana: (t, time) => {
    const k = beat(time, 7, 3);
    t.sx += 0.22 + 0.12 * k; t.hx += 0.1 + 0.15 * k; t.aLx = -0.5; t.aRx = -0.5; t.eL = -1.15; t.eR = -1.15; t.aLz = 0.2; t.aRz = -0.2;
    t.sz += Math.sin(time * 0.9) * 0.03;
  },
  // mestre: braços para trás, imóvel; às vezes ergue a guarda e volta
  tavin: (t, time) => {
    const k = smooth(beat(time, 8, 2));
    t.sx -= 0.06; t.aLx = lerp(0.55, -1.0, k); t.aRx = lerp(0.55, -0.75, k); t.eL = lerp(-0.5, -1.3, k); t.eR = lerp(-0.5, -1.7, k); t.by -= 0.08 * k; t.kL += 0.25 * k; t.kR += 0.25 * k; t.lLx -= 0.2 * k; t.lRx += 0.15 * k;
  },
  // capitão: sentinela de peito aberto que vigia os dois lados
  doran: (t, time) => {
    t.sx -= 0.04; t.aLz = -0.32; t.aRz = 0.32; t.eL = -0.35; t.eR = -0.35; t.lLz = -0.08; t.lRz = 0.08;
    t.hy = Math.sin(time * 0.7) > 0 ? 0.45 : -0.45;
  },
  // menina: na ponta dos pés, mão na testa, procurando o gato
  lia: (t, time) => {
    const k = beat(time, 4.5, 2.4);
    t.aRx = -1.9 * k; t.eR = -0.2 - 1.75 * k; t.sx += 0.14 * k; t.hy = Math.sin(time * 2.4) * 0.5 * k; t.by += Math.abs(Math.sin(time * 5)) * 0.035 * (1 - k); t.aLz = -0.35;
  },
  // errante: quase não respira; ergue o rosto devagar para o céu
  sael: (t, time) => {
    const k = beat(time, 9, 4.5);
    t.sx += 0.08 - 0.16 * k; t.hx -= 0.42 * k; t.aLx = -0.15; t.aRx = -0.15 - 0.5 * k; t.eR = -0.3 - 0.5 * k; t.sz += Math.sin(time * 0.6) * 0.03;
  },
};

/** Modelo GLB de cada classe do herói (id em modelManifest). Classes sem entrada usam o boneco procedural. */
const HERO_MODELS: Partial<Record<ClassId, string>> = {
  guerreiro: 'heroi_guerreiro', mago: 'heroi_mago', arqueiro: 'heroi_arqueiro', assassino: 'heroi_assassino',
};

export const createHumanoid: CreateHumanoid = (scene, look, opts) => new Humanoid(scene, look, opts);
