// Wrapper comum dos monstros: escala pela hitbox, virar (3/4), telegraph (tremor + brilho),
// fases de chefe, elite (maior + aura), piscar de dano, morte (tombar ou dissolver).
import { Color3 } from '@babylonjs/core';
import type { AbstractMesh, Mesh, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { EnemyDef } from '../../sim/types';
import type { CreateMonster, MonsterRig } from '../contracts';
import { Kit, PI, clamp, col, dampK, lerp, ownMat, seg, smooth } from './kit';
import { attackCurve } from './monsterKit';
import type { AnimCtx, MonsterBuild, MonsterMats, MonsterPose } from './monsterKit';
import { BODIES } from './monsterBodies';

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
    this.build.anim(ctx);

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
    if (this.build.dissolve) {
      const sc = lerp(1, 0.2, dead);
      this.shake.scaling.set(lerp(1, 1.4, dead), sc, lerp(1, 1.4, dead));
      this.shake.rotation.y = dead * PI;
      this.shake.rotation.z = 0;
    } else {
      this.shake.scaling.setAll(1);
      // tomba para longe da câmera (lado local -x quando olha para +x)
      this.shake.rotation.z = dead * (PI / 2) * 0.92 * (pose.facing >= 0 ? 1 : -1);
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
      for (const m of this.k.meshes) {
        if (this.aura.includes(m as Mesh)) continue;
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

  meshes(): AbstractMesh[] {
    return this.k.meshes.filter((m) => !this.aura.includes(m as Mesh));
  }

  dispose(): void {
    this.k.dispose();
    this.mats.eye.dispose();
    this.mats.glow.dispose();
    this.auraMat?.dispose();
  }
}

export const createMonster: CreateMonster = (scene, def, elite) => new Monster(scene, def, elite);
