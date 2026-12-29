// Visual GLB (malha com esqueleto) para o herói, dirigido pelo rig procedural do humanoide.
// A animação continua 100% procedural (humanoid.ts): a cada quadro, a rotação de cada osso
// procedural é copiada para o osso equivalente do esqueleto do Tripo ("retarget" em tempo real).
// Assim o modelo novo faz exatamente os mesmos movimentos do boneco antigo.
//
// Como funciona:
// 1. Ao carregar, o rig procedural vai para a pose de repouso (ângulos zero) e as juntas dele são
//    movidas para coincidir com as juntas do esqueleto do GLB (mesmas alturas de quadril, ombro etc.).
//    Isso mantém pés no chão e a arma na mão do modelo novo.
// 2. Para cada par (osso procedural P, osso do GLB T) guarda O = T0 · P0⁻¹ (no espaço do nó "yaw").
// 3. A cada quadro: T = O · P (mesma variação de orientação que o osso procedural sofreu).
import { Matrix, Quaternion, TransformNode, Vector3 } from '../babylon';
import type { AbstractMesh, Scene } from '../babylon';
import { instantiateCharacterModel, loadCharacterModel, modelInfo, type ModelInstance } from './glbModels';
import type { HumanBones } from './rigTypes';

type ProcKey = keyof HumanBones;

/** Ossos procedurais (em ordem pai → filho) e o nome do osso do esqueleto Tripo (lado do próprio personagem). */
const MAP: [ProcKey, string][] = [
  ['pelvis', 'Hip'],
  ['spine', 'Waist'],
  ['neck', 'NeckTwist01'],
  ['head', 'Head'],
  ['shoulderL', '{L}_Upperarm'], ['elbowL', '{L}_Forearm'], ['handL', '{L}_Hand'],
  ['shoulderR', '{R}_Upperarm'], ['elbowR', '{R}_Forearm'], ['handR', '{R}_Hand'],
  ['hipL', '{L}_Thigh'], ['kneeL', '{L}_Calf'], ['ankleL', '{L}_Foot'],
  ['hipR', '{R}_Thigh'], ['kneeR', '{R}_Calf'], ['ankleR', '{R}_Foot'],
];

/** Abertura lateral dos braços em repouso (tangente): evita que mãos grandes entrem no tronco. */
const ARM_OPEN = 0.22;

interface Pair { p: TransformNode; t: TransformNode; o: Matrix; root: boolean }

/** Recalcula a matriz de mundo de n e de todos os ancestrais até (excluindo) stop, de cima para baixo. */
function forceChain(n: TransformNode, stop: TransformNode): Matrix {
  const chain: TransformNode[] = [];
  for (let c: TransformNode | null = n; c && c !== stop; c = c.parent as TransformNode | null) chain.push(c);
  for (let i = chain.length - 1; i >= 0; i--) chain[i].computeWorldMatrix(true);
  return n.getWorldMatrix();
}

export class HeroSkin {
  meshes: AbstractMesh[] = [];
  private inst: ModelInstance | null = null;
  private holder: TransformNode | null = null;
  private pairs: Pair[] = [];
  private disposed = false;
  // temporários (sem alocação por quadro)
  private mYawInv = new Matrix();
  private mRel = new Matrix();
  private mT = new Matrix();
  private mPInv = new Matrix();
  private sc = new Vector3();
  private q = new Quaternion();
  private tr = new Vector3();

  /** onReady é chamado quando o modelo entra (para trocar visibilidade e sombras). */
  constructor(private scene: Scene, private b: HumanBones, private id: string, private prefix: string, private onReady: (s: HeroSkin) => void) {
    if (!modelInfo(id)) return;
    void loadCharacterModel(scene, id).then((c) => { if (c && !this.disposed) this.attach(); });
  }

  get active(): boolean { return !!this.inst; }

  private attach(): void {
    const info = modelInfo(this.id);
    const inst = info && instantiateCharacterModel(this.scene, this.id, this.prefix);
    if (!info || !inst) return;
    const b = this.b;
    const holder = new TransformNode(`${this.prefix}_heroSkin`, this.scene);
    holder.parent = b.yaw;
    holder.rotation.y = info.yaw; // frente do arquivo -> +z local, como o corpo procedural
    inst.root.parent = holder;
    inst.root.position.set(0, 0, 0);

    // nós das juntas do GLB, por nome (sem o prefixo de instância)
    const byName = new Map<string, TransformNode>();
    for (const n of inst.root.getDescendants(false)) {
      const nm = n.name.startsWith(`${this.prefix}_`) ? n.name.slice(this.prefix.length + 1) : n.name;
      if (n instanceof TransformNode && !byName.has(nm)) byName.set(nm, n);
    }
    const need = ['Hip', 'Waist', 'Head', 'L_Upperarm', 'R_Upperarm', 'L_Thigh', 'R_Thigh'];
    if (need.some((n) => !byName.has(n))) {
      console.warn('[heroSkin] esqueleto inesperado; mantendo o modelo procedural');
      holder.dispose();
      inst.dispose();
      return;
    }

    // pose de repouso do rig procedural (guarda a atual para restaurar)
    const all = Object.values(b) as TransformNode[];
    const saved = all.map((n) => ({ n, r: n.rotation.clone(), p: n.position.clone() }));
    for (const n of all) if (n !== b.yaw) n.rotation.setAll(0);
    b.body.position.set(0, 0, 0);
    inst.root.computeWorldMatrix(true);
    for (const n of inst.root.getDescendants(false)) (n as TransformNode).computeWorldMatrix?.(true);

    // lado: "L_" do Tripo é o lado do personagem; descobre em qual x (local do yaw) ele está
    const yawInv = b.yaw.computeWorldMatrix(true).clone().invert();
    const local = (n: TransformNode) => Vector3.TransformCoordinates(n.getAbsolutePosition(), yawInv);
    const tL = local(byName.get('L_Upperarm')!).x;
    const procL = local(b.shoulderL).x;
    const side = { L: Math.sign(tL) === Math.sign(procL) ? 'L' : 'R', R: Math.sign(tL) === Math.sign(procL) ? 'R' : 'L' };
    const tName = (s: string) => s.replace('{L}', side.L).replace('{R}', side.R);

    // braços: modelos chegam em pose "T"/"A"; o rig procedural repousa com os braços para baixo.
    // Para cada segmento, R leva a direção do osso do GLB até "para baixo, levemente aberto".
    const armFix = new Map<ProcKey, Matrix>();
    const armLen = new Map<ProcKey, number>();
    const armDir = (sx: number) => new Vector3(sx * ARM_OPEN, -1, 0).normalize();
    for (const s of ['L', 'R'] as const) {
      const [u, f, h] = ['Upperarm', 'Forearm', 'Hand'].map((n) => byName.get(`${side[s]}_${n}`));
      if (!u || !f || !h) continue;
      const pu = local(u), pf = local(f), ph = local(h);
      const down = armDir(Math.sign(pu.x) || 1);
      const fix = (a: Vector3, z: Vector3) => {
        const q = new Quaternion();
        Quaternion.FromUnitVectorsToRef(z.subtract(a).normalize(), down, q);
        return Matrix.FromQuaternionToRef(q, new Matrix());
      };
      const rf = fix(pf, ph);
      armFix.set(`shoulder${s}`, fix(pu, pf)); armFix.set(`elbow${s}`, rf); armFix.set(`hand${s}`, rf);
      armLen.set(`elbow${s}`, Vector3.Distance(pu, pf)); armLen.set(`hand${s}`, Vector3.Distance(pf, ph));
    }

    // juntas procedurais passam a coincidir com as do GLB (repouso)
    for (const [pk, tn] of MAP) {
      const t = byName.get(tName(tn));
      if (!t) continue;
      const p = b[pk];
      const parent = p.parent as TransformNode;
      const pInv = parent.computeWorldMatrix(true).clone().invert();
      const len = armLen.get(pk);
      if (len !== undefined) p.position.copyFrom(armDir(Math.sign(local(parent).x) || 1).scaleInPlace(len));
      else p.position.copyFrom(Vector3.TransformCoordinates(t.getAbsolutePosition(), pInv));
      p.computeWorldMatrix(true);
    }
    // grip: mesmo deslocamento relativo, mas proporcional à mão do modelo
    // (mantém a arma na palma; o modelo tem mãos menores que o boneco antigo)

    // offsets (espaço do yaw)
    const yawW = b.yaw.computeWorldMatrix(true);
    yawW.invertToRef(this.mYawInv);
    for (const [pk, tn] of MAP) {
      const t = byName.get(tName(tn));
      if (!t) continue;
      const p = b[pk];
      const pRel = p.computeWorldMatrix(true).multiply(this.mYawInv);
      let tRel = t.computeWorldMatrix(true).multiply(this.mYawInv);
      const fix = armFix.get(pk);
      if (fix) { tRel = tRel.multiply(fix); tRel.setTranslation(pRel.getTranslation()); }
      const o = tRel.multiply(pRel.clone().invert());
      if (!t.rotationQuaternion) t.rotationQuaternion = Quaternion.FromEulerVector(t.rotation);
      this.pairs.push({ p, t, o, root: pk === 'pelvis' });
    }

    // restaura a pose (as posições das juntas ficam as novas)
    for (const s of saved) {
      s.n.rotation.copyFrom(s.r);
      if (s.n === b.body) s.n.position.copyFrom(s.p);
    }

    this.inst = inst;
    this.holder = holder;
    this.meshes = inst.meshes;
    for (const m of inst.meshes) { m.isPickable = false; }
    this.update();
    this.onReady(this);
  }

  /** Copia a pose procedural atual para o esqueleto do GLB. Chamar depois de posar o rig. */
  update(): void {
    if (!this.inst) return;
    this.b.yaw.computeWorldMatrix(true).invertToRef(this.mYawInv);
    const yawW = this.b.yaw.getWorldMatrix();
    for (const pr of this.pairs) {
      // T_mundo = O · P_rel · Yaw
      pr.p.computeWorldMatrix(true).multiplyToRef(this.mYawInv, this.mRel);
      pr.o.multiplyToRef(this.mRel, this.mT);
      this.mT.multiplyToRef(yawW, this.mRel);
      // local = T_mundo · pai⁻¹ (recalcula a cadeia de pais: há ossos intermediários sem par)
      forceChain(pr.t.parent as TransformNode, this.holder!).invertToRef(this.mPInv);
      this.mRel.multiplyToRef(this.mPInv, this.mT);
      this.mT.decompose(this.sc, this.q, this.tr);
      pr.t.rotationQuaternion!.copyFrom(this.q);
      if (pr.root) pr.t.position.copyFrom(this.tr);
      pr.t.computeWorldMatrix(true);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.inst?.dispose();
    this.holder?.dispose();
    this.inst = null;
  }
}
