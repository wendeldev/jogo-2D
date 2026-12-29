// Wrapper comum dos monstros: escala pela hitbox, virar (3/4), telegraph (tremor + brilho),
// fases de chefe, elite (maior + aura), piscar de dano, morte (tombar ou dissolver).
import { Color3, Matrix, MeshBuilder, Quaternion, Vector3 } from '../babylon';
import type { AbstractMesh, Mesh, Scene, StandardMaterial, TransformNode } from '../babylon';
import type { EnemyDef } from '../../sim/types';
import type { CreateMonster, MonsterRig } from '../contracts';
import { Kit, PI, clamp, col, dampK, lerp, ownMat, seg, smooth } from './kit';
import { attackCurve } from './monsterKit';
import type { AnimCtx, MonsterBuild, MonsterMats, MonsterPose } from './monsterKit';
import { BODIES } from './monsterBodies';
import { instantiateCharacterModel, loadCharacterModel, modelInfo } from './glbModels';
import type { ModelInstance } from './glbModels';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';

const TURN = 0.45;
const WHITE = new Color3(1, 1, 1);

class Monster implements MonsterRig {
  readonly root: TransformNode;
  private k: Kit;
  private yaw: TransformNode;
  private shake: TransformNode;
  private model: TransformNode;
  private build: MonsterBuild;
  private mats: MonsterMats;
  private aura: Mesh[] = [];
  private auraMat: StandardMaterial | null = null;
  private yawCur: number;
  private t = 0;
  private gait = 0;
  private moving = 0;
  private run = 0;
  private castS = 0;
  private air = 0;
  private wind = 0;
  private strike = 0;
  private baseScale: number;
  private lastOverlay = '';
  private lastVis = -1;
  private eyeBase: Color3;
  private glowBase: Color3;
  private flying: boolean;
  // ---- modelo GLB (Tripo AI). Enquanto não carrega (ou se falhar), o procedural fica visível.
  private glb: ModelInstance | null = null;
  private glbNode: TransformNode | null = null;
  private glbAnim: TransformNode | null = null;
  private glbH = 1;
  private glbW = 1;
  private clip: AnimationGroup | null = null;
  private clipKey = '';
  private disposed = false;
  /** Fragmentos de energia que orbitam o chefe: 3 na 2ª fase, 6 na 3ª, 9 na 4ª (1 draw call). */
  private shards: Mesh | null = null;
  private shardPhase = 0;
  /** Chamado quando as malhas visíveis mudam (troca procedural -> GLB), para sombras. */
  onMeshesChanged?: (meshes: AbstractMesh[]) => void;

  constructor(scene: Scene, private def: EnemyDef, private elite: boolean) {
    this.k = new Kit(scene, `mon_${def.id}_${Math.floor(Math.random() * 1e6)}`);
    const k = this.k;
    this.root = k.node(null, 'root');
    this.yaw = k.node(this.root, 'yaw');
    this.shake = k.node(this.yaw, 'shake');
    this.model = k.node(this.shake, 'model');
    const look = def.look;
    this.eyeBase = col(look.eye).clone();
    this.glowBase = col(look.accent).clone();
    this.mats = {
      eye: ownMat(scene, `${k.prefix}_eye`, look.eye, 0.9),
      glow: ownMat(scene, `${k.prefix}_glow`, look.accent, 0.6),
    };
    const builder = BODIES[look.body] ?? BODIES.humanoide;
    this.build = builder({ k, root: this.model, def, mats: this.mats, color: look.color, accent: look.accent, eye: look.eye });
    k.optimize(k.meshes.slice()); // funde peças estáticas (menos draw calls)
    // escala: casa a altura nominal com a hitbox; largura ajustada levemente ao longo da frente (z local)
    const s = def.h / this.build.h;
    const stretch = clamp(def.w / (this.build.w * s), 0.8, 1.3);
    this.baseScale = s * (elite ? 1.15 : 1);
    this.model.scaling.set(this.baseScale, this.baseScale, this.baseScale * stretch);
    this.flying = !!def.flying;
    this.yawCur = PI / 2 + (this.build.turn ?? TURN);
    this.yaw.rotation.y = this.yawCur;
    if (elite) this.makeAura(scene);
    if (modelInfo(def.id)) {
      if (!this.attachGlb(scene)) {
        void loadCharacterModel(scene, def.id).then((c) => { if (c && !this.disposed) this.attachGlb(scene); });
      }
    }
  }

  /** Troca o visual procedural pelo GLB. A hitbox (def.w/def.h na simulação) não muda. */
  private attachGlb(scene: Scene): boolean {
    const info = modelInfo(this.def.id);
    if (!info || this.glb) return !!this.glb;
    const inst = instantiateCharacterModel(scene, this.def.id, this.k.prefix);
    if (!inst) return false;
    this.glb = inst;
    const node = this.k.node(this.shake, 'glb');
    const anim = this.k.node(node, 'glbAnim');
    inst.root.parent = anim;
    inst.root.position.set(0, 0, 0);
    // correção de orientação: depois dela a frente do modelo fica em +z local (como os corpos procedurais)
    node.rotation.y = info.yaw;
    // o arquivo já está em metros com a altura da tabela; comprimento lateral ajustado de leve para a largura da tabela
    inst.root.computeWorldMatrix(true);
    const bb = inst.root.getHierarchyBoundingVectors(true);
    const ex = bb.max.x - bb.min.x, ez = bb.max.z - bb.min.z;
    const frontIsX = Math.abs(Math.sin(info.yaw)) > 0.7; // eixo do arquivo que vira "comprimento" no perfil
    const len = Math.max(frontIsX ? ex : ez, 0.05);
    const stretch = clamp(info.w / len, 0.8, 1.3);
    const es = this.elite ? 1.15 : 1;
    // multiplica (não substitui): o __root__ do glTF carrega a conversão de mão (escala z = -1)
    inst.root.scaling.multiplyInPlace(new Vector3(frontIsX ? es * stretch : es, es, frontIsX ? es : es * stretch));
    this.glbH = info.h * es;
    this.glbW = info.w * es;
    this.glbNode = node;
    this.glbAnim = anim;
    this.model.setEnabled(false);
    for (const m of inst.meshes) { m.isPickable = false; m.alwaysSelectAsActiveMesh = false; }
    this.lastOverlay = '~'; // força reaplicar visibilidade/overlay nas malhas novas
    this.onMeshesChanged?.(inst.meshes);
    return true;
  }

  /** Toca o clipe do estado (modelos com esqueleto). Retorna false se não houver clipe. */
  private playClip(key: string, loop: boolean, speed: number, phase?: number): boolean {
    if (!this.glb) return false;
    const g = this.glb.anims.get(key);
    if (!g) return false;
    if (this.clipKey !== key) {
      this.clip?.stop();
      g.start(loop, speed, g.from, g.to, false);
      this.clip = g;
      this.clipKey = key;
    } else {
      g.speedRatio = speed;
      if (phase === undefined && !g.isPlaying) g.play(loop);
    }
    if (phase !== undefined) {
      g.pause();
      g.goToFrame(g.from + (g.to - g.from) * clamp(phase, 0, 0.999));
    }
    return true;
  }

  private animateGlb(ctx: AnimCtx, pose: MonsterPose): void {
    const a = this.glbAnim!;
    const st = pose.state;
    const h = this.glbH, wdt = this.glbW;
    const skel = this.glb!.anims.size > 0;
    // quadrúpedes/insetos do Tripo só têm "andar": fora dele, o clipe para no 1º quadro e o resto é procedural
    const full = this.glb!.anims.has('idle');
    let clipOk = false;
    if (skel) {
      const mv = Math.max(pose.speed, 0.5);
      if (st === 'dead') clipOk = this.playClip('death', false, 1);
      else if (st === 'hurt') clipOk = this.playClip('hurt', false, 1.3);
      else if (st === 'attack' || (st === 'skill' && !this.glb!.anims.has('cast'))) clipOk = this.playClip('attack', false, 1, pose.attackPhase);
      else if (st === 'skill' || st === 'cast') clipOk = this.playClip('cast', true, 1);
      else if (st === 'jump' || st === 'fall') clipOk = this.playClip('jump', false, 1);
      else if (st === 'run' || (st === 'walk' && pose.speed > 4.5)) clipOk = this.playClip('run', true, clamp(mv / 5, 0.6, 1.6)) || this.playClip('walk', true, clamp(mv / 2.5, 0.6, 2));
      else if (st === 'walk') clipOk = this.playClip('walk', true, clamp(mv / 2.5, 0.6, 2));
      if (!clipOk) clipOk = this.playClip('idle', true, 1);
      if (!clipOk) this.playClip('walk', false, 1, 0);
    }
    // movimento procedural por transformação (complementa clipes ou substitui em modelos sem esqueleto)
    const k = full ? 0.35 : 1;
    const walkClip = skel && this.clipKey === 'walk' && st === 'walk';
    const step = Math.abs(Math.sin(ctx.gait));
    const hover = this.flying ? Math.sin(ctx.t * 2.6) * 0.06 * h : 0;
    const bob = (skel ? 0 : step * 0.05 * h * ctx.moving) + hover;
    const breathe = 1 + Math.sin(ctx.t * 2.2) * 0.012 * (1 - ctx.moving);
    a.position.y = bob + ctx.air * 0.02 * h;
    a.position.z = (ctx.strike * 0.14 - ctx.wind * 0.07) * wdt * k;
    a.rotation.x = (ctx.strike * 0.16 - ctx.wind * 0.1) * k + (skel ? 0 : ctx.moving * 0.05);
    a.rotation.z = skel ? 0 : Math.sin(ctx.gait) * 0.04 * ctx.moving;
    const squash = full ? 0 : (!walkClip && this.def.look.body === 'gosma' ? Math.sin(ctx.gait * 2) * 0.08 * ctx.moving : 0) + ctx.wind * 0.05;
    const cast = 1 + ctx.cast * 0.04 * Math.sin(ctx.t * 9);
    a.scaling.set((1 + squash * 0.6) * cast, breathe * (1 - squash) * cast, (1 + squash * 0.6) * cast);
  }

  private makeAura(scene: Scene): void {
    const k = this.k;
    const m = ownMat(scene, `${k.prefix}_aura`, this.def.look.accent, 1, 0.5);
    m.disableLighting = true;
    this.auraMat = m;
    const r = Math.max(this.def.w, 0.8) * 1.1;
    const cy = this.flying && this.build.center ? this.build.center * this.baseScale : 0.04;
    const a1 = k.torus(this.yaw, r, 0.05, '#fff', { mat: m, pos: [0, cy, 0], tess: 18 });
    const a2 = k.torus(this.yaw, r * 0.75, 0.03, '#fff', { mat: m, pos: [0, cy + 0.05, 0], tess: 14 });
    this.aura.push(a1, a2);
  }

  update(dt: number, pose: MonsterPose): void {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const st = pose.state;
    const kk = dampK(10, dt);
    const isMove = st === 'walk' || st === 'run';
    this.moving += ((isMove ? 1 : 0) - this.moving) * kk;
    this.run += ((st === 'run' || pose.speed > 4.5 ? 1 : 0) - this.run) * kk;
    this.castS += ((st === 'cast' ? 1 : 0) - this.castS) * dampK(12, dt);
    this.air += ((st === 'jump' || st === 'fall' ? 1 : 0) - this.air) * kk;
    if (isMove) this.gait += (Math.max(pose.speed, 1) / (1.2 * Math.max(this.baseScale, 0.6))) * PI * dt;
    // golpe: attackPhase durante attack/skill; telegraph antecipa a pose
    let w = 0, s = 0;
    if (st === 'attack' || st === 'skill') {
      const ac = attackCurve(pose.attackPhase);
      w = ac.wind; s = ac.strike;
    }
    w = Math.max(w, pose.telegraph * 0.9);
    this.wind += (w - this.wind) * dampK(25, dt);
    this.strike += (s - this.strike) * dampK(30, dt);
    const hurt = st === 'hurt' ? 1 - seg(pose.stateTime, 0, 0.4) : 0;
    const dead = st === 'dead' ? smooth(seg(pose.stateTime, 0, 0.7)) : 0;

    const ctx: AnimCtx = {
      t: this.t, dt, pose, gait: this.gait, moving: this.moving * (1 - dead), run: this.run,
      wind: this.wind * (1 - dead), strike: this.strike * (1 - dead), cast: this.castS * (1 - dead), hurt, dead,
      tele: pose.telegraph, phase: pose.phase, air: this.air,
    };
    if (this.glb) this.animateGlb(ctx, pose);
    else this.build.anim(ctx);

    // virar
    const turn = this.build.turn ?? TURN;
    const target = pose.facing >= 0 ? PI / 2 + turn : (3 * PI) / 2 - turn;
    this.yawCur += (target - this.yawCur) * dampK(9, dt);
    this.yaw.rotation.y = this.yawCur;

    // tremor do telegraph e recuo de dano
    const tr = pose.telegraph * 0.035 * Math.min(this.baseScale, 2);
    this.shake.position.x = Math.sin(this.t * 70) * tr;
    this.shake.position.z = -hurt * 0.12 + Math.cos(this.t * 55) * tr * 0.6;

    // morte: tomba de lado (ou dissolve) e some
    const fade = st === 'dead' ? 1 - seg(pose.stateTime, 1.3, 2.2) : 1;
    const skelDeath = !!this.glb?.anims.has('death');
    if (this.build.dissolve && !this.glb) {
      const sc = lerp(1, 0.2, dead);
      this.shake.scaling.set(lerp(1, 1.4, dead), sc, lerp(1, 1.4, dead));
      this.shake.rotation.y = dead * PI;
      this.shake.rotation.z = 0;
    } else {
      this.shake.scaling.setAll(1);
      // tomba para longe da câmera (lado local -x quando olha para +x)
      this.shake.rotation.z = skelDeath ? 0 : dead * (PI / 2) * 0.92 * (pose.facing >= 0 ? 1 : -1);
      this.shake.position.y = st === 'dead' ? -seg(pose.stateTime, 1.0, 2.2) * 0.4 * this.baseScale : 0;
    }

    // brilho: olhos/energia crescem com telegraph e fase
    const ph = Math.max(0, pose.phase);
    const pulse = 0.5 + 0.5 * Math.sin(this.t * (6 + pose.telegraph * 18));
    const eyeI = (0.85 + ph * 0.25 + pose.telegraph * 0.8 * pulse + (this.elite ? 0.2 : 0)) * (1 - dead * 0.8);
    this.mats.eye.emissiveColor.copyFrom(this.eyeBase).scaleInPlace(eyeI);
    const glowI = (0.5 + ph * 0.3 + pose.telegraph * 0.9 * pulse + this.castS * 0.5) * (1 - dead * 0.7);
    // chefes em fases avançadas puxam a cor de energia para o branco/quente
    const tint = Math.min(ph, 3) / 3;
    this.mats.glow.emissiveColor.set(
      lerp(this.glowBase.r, 1, tint * 0.5) * glowI,
      lerp(this.glowBase.g, 0.55, tint * 0.4) * glowI,
      lerp(this.glowBase.b, 0.5, tint * 0.3) * glowI,
    );
    if (this.def.ai === 'boss' && ph !== this.shardPhase) this.setShards(ph);
    if (this.shards) {
      this.shards.rotation.y = this.t * (0.8 + ph * 0.35);
      this.shards.position.y = this.def.h * 0.62 + Math.sin(this.t * 1.7) * 0.12;
      this.shards.visibility = fade * (1 - dead);
    }
    if (this.aura.length && this.auraMat) {
      this.aura[0].rotation.y = this.t * 1.5;
      this.aura[1].rotation.y = -this.t * 2.2;
      const ap = 1 + Math.sin(this.t * 4) * 0.06;
      this.aura[0].scaling.set(ap, 1, ap);
      this.auraMat.alpha = (0.35 + 0.2 * pulse) * fade * (1 - dead);
    }

    // overlay: piscar de dano (branco) ou telegraph (cor de energia)
    let key = '';
    let oc = WHITE;
    let oa = 0;
    if (pose.hurtFlash > 0.02) {
      oa = 0.25 + clamp(pose.hurtFlash, 0, 1) * 0.6;
      key = `h${Math.round(oa * 20)}`;
    } else if (pose.telegraph > 0.05 && st !== 'dead') {
      oc = this.glowBase;
      oa = pose.telegraph * 0.45 * (0.6 + 0.4 * pulse);
      key = `t${Math.round(oa * 20)}`;
    }
    const vis = (pose.invisible ? 0.35 : 1) * fade;
    const visQ = Math.round(vis * 40) / 40;
    if (key !== this.lastOverlay || visQ !== this.lastVis) {
      this.lastOverlay = key;
      this.lastVis = visQ;
      for (const m of this.visibleMeshes()) {
        m.visibility = visQ;
        if (oa > 0) {
          m.renderOverlay = true;
          m.overlayColor = oc;
          m.overlayAlpha = Math.round(oa * 20) / 20;
        } else if (m.renderOverlay) m.renderOverlay = false;
      }
      this.root.setEnabled(visQ > 0.01);
    }
  }

  /** Mudança visível de fase: o GLB não tem os materiais de brilho do corpo procedural. */
  private setShards(phase: number): void {
    this.shardPhase = phase;
    this.shards?.dispose();
    this.shards = null;
    const n = Math.min(9, phase * 3);
    if (n <= 0) return;
    const m = MeshBuilder.CreatePolyhedron(`${this.k.prefix}_shards`, { type: 1, size: 0.13 }, this.root.getScene());
    m.material = this.mats.glow; m.isPickable = false; m.parent = this.root;
    const buf = new Float32Array(n * 16);
    const r = this.def.w * 0.62 + 0.5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2, s = 1 + (i % 3) * 0.35;
      Matrix.Compose(new Vector3(s * 0.7, s * 1.9, s * 0.7), Quaternion.FromEulerAngles(0.2, a, 0.25), new Vector3(Math.cos(a) * r, ((i % 3) - 1) * this.def.h * 0.2, Math.sin(a) * r)).copyToArray(buf, i * 16);
    }
    m.thinInstanceSetBuffer('matrix', buf, 16, true);
    this.shards = m;
  }

  private visibleMeshes(): AbstractMesh[] {
    if (this.glb) return this.glb.meshes;
    return this.k.meshes.filter((m) => !this.aura.includes(m as Mesh));
  }

  meshes(): AbstractMesh[] {
    return this.visibleMeshes();
  }

  /** true quando o visual atual é o GLB do Tripo (para testes/telemetria). */
  usesGlb(): boolean { return !!this.glb; }

  /** Fora da tela o esqueleto não precisa ser avaliado; playClip retoma do mesmo quadro. */
  sleep(): void { if (this.clip?.isPlaying) this.clip.pause(); }

  dispose(): void {
    this.disposed = true;
    this.clip?.stop();
    this.shards?.dispose();
    this.glb?.dispose();
    this.k.dispose();
    this.mats.eye.dispose();
    this.mats.glow.dispose();
    this.auraMat?.dispose();
  }
}

export const createMonster: CreateMonster = (scene, def, elite) => new Monster(scene, def, elite);
