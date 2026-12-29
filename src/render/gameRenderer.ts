import { Engine, Scene, UniversalCamera, Vector3, Matrix, MeshBuilder, StandardMaterial, Color3, Mesh, type AbstractMesh, TransformNode } from './babylon';
import type { Game } from '../sim/game';
import type { Enemy } from '../sim/actor';
import type { Actor } from '../sim/actor';
import type { GameEvent } from '../core/events';
import { NPCS } from '../data/npcs';
import { RARITY_INFO } from '../data/items';
import { baseOf } from '../sim/items';
import { EQUIP_SLOTS, type Appearance } from '../sim/types';
import { buildEnvironment } from './environment';
import { createFx } from './fx';
import { createHumanoid, createMonster } from './characters';
import { preloadCharacterModels } from './characters/glbModels';
import type { EnvironmentHandle, FxSystem, HumanoidRig, MonsterRig, PoseInput, Quality } from './contracts';

interface ProjView { h: ReturnType<FxSystem['projectile']> }

/**
 * Renderizador do jogo: sincroniza o estado da simulação (Game/World) com a cena Babylon.
 * A simulação nunca conhece o renderizador; ele lê o estado e reage a eventos.
 */
export class GameRenderer {
  engine: Engine; scene: Scene; camera: UniversalCamera;
  quality: Quality;
  env: EnvironmentHandle | null = null;
  fx: FxSystem;
  private playerRig: HumanoidRig | null = null;
  private playerEquipKey = '';
  private enemyRigs = new Map<number, MonsterRig>();
  private npcRigs: { rig: HumanoidRig; x: number; y: number; facing: 1 | -1; t: number }[] = [];
  private projViews = new Map<number, ProjView>();
  private pickupMeshes = new Map<number, AbstractMesh>();
  /** Protótipos de saco de saque por raridade (instâncias compartilham material → 1 draw call por raridade). */
  private bagByRarity = new Map<string, Mesh>();
  private coinProto: Mesh; private bagProto: Mesh;
  private worldUid = -1;
  private camX = 0; private camY = 0; private shakeT = 0; private shakePow = 0;
  private game: Game;
  private unsub: () => void;
  private brokenQueue: number[] = [];
  private camTarget = new Vector3();
  /** Resolução adaptativa: nível base (qualidade escolhida) e nível atual de hardware scaling. */
  private baseScale = 1; private curScale = 1;
  private perfAcc = 0; private perfFrames = 0; private perfGood = 0;
  /** Desativa a resolução adaptativa (benchmarks/testes). */
  adaptive = true;
  /** true enquanto o contexto WebGL estiver perdido (o jogo deve pausar). */
  contextLost = false;

  constructor(canvas: HTMLCanvasElement, game: Game, quality: Quality) {
    this.game = game; this.quality = quality;
    this.engine = new Engine(canvas, quality !== 'baixa', { stencil: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', doNotHandleContextLost: false }, false);
    const dpr = Math.min(window.devicePixelRatio || 1, quality === 'alta' ? 2 : quality === 'media' ? 1.5 : 1);
    this.baseScale = this.curScale = 1 / dpr;
    this.engine.setHardwareScalingLevel(this.curScale);
    // Android: o sistema pode descartar o contexto WebGL (app em segundo plano, pouca memória).
    // A Babylon recria os recursos sozinha; aqui só sinalizamos para o jogo pausar.
    this.engine.onContextLostObservable.add(() => { this.contextLost = true; });
    this.engine.onContextRestoredObservable.add(() => { this.contextLost = false; this.engine.resize(); });
    this.scene = new Scene(this.engine);
    this.scene.skipPointerMovePicking = true;
    this.scene.autoClear = true;
    this.camera = new UniversalCamera('cam', new Vector3(0, 6, -19), this.scene);
    this.camera.fov = 0.78; this.camera.minZ = 0.5; this.camera.maxZ = 600;
    this.camera.inputs.clear();
    this.fx = createFx(this.scene, quality);
    // protótipos de coleta (instanciados)
    const coinMat = new StandardMaterial('coinMat', this.scene); coinMat.diffuseColor = new Color3(1, 0.8, 0.2); coinMat.emissiveColor = new Color3(0.6, 0.45, 0.05); coinMat.specularColor = new Color3(1, 1, 0.6);
    this.coinProto = MeshBuilder.CreateCylinder('coin', { diameter: 0.32, height: 0.06, tessellation: 10 }, this.scene); this.coinProto.material = coinMat; this.coinProto.position.y = -1e4; // fonte das instâncias: fica ativa, porém fora da câmera
    const bagMat = new StandardMaterial('bagMat', this.scene); bagMat.diffuseColor = new Color3(0.6, 0.45, 0.3); bagMat.specularColor = Color3.Black();
    this.bagProto = MeshBuilder.CreatePolyhedron('bag', { type: 1, size: 0.22 }, this.scene); this.bagProto.material = bagMat; this.bagProto.setEnabled(false);
    this.unsub = game.events.on((e) => this.onEvent(e));
    window.addEventListener('resize', this.onResize);
  }

  private onResize = (): void => { this.engine.resize(); };

  setGame(game: Game): void { this.unsub(); this.game = game; this.unsub = game.events.on((e) => this.onEvent(e)); this.worldUid = -1; }

  private onEvent(e: GameEvent): void {
    switch (e.type) {
      case 'fx':
        if (e.name === 'telegraph') this.fx.telegraph(e.x, e.y, e.radius ?? 1, e.scale ?? 1, e.dir ?? 0.5);
        else this.fx.spawn(e.name, e.x, e.y, { dir: e.dir, color: e.color, radius: e.radius, scale: e.scale });
        break;
      case 'shake': if (e.power >= this.shakePow || this.shakeT <= 0) { this.shakePow = e.power; this.shakeT = e.time; } break;
      case 'breakable': this.brokenQueue.push(e.id); break;
      default: break;
    }
  }

  /** (Re)constrói a cena quando a fase muda. */
  private buildLevel(): void {
    const w = this.game.world; const level = w.level;
    this.env?.dispose();
    for (const r of this.enemyRigs.values()) r.dispose(); this.enemyRigs.clear();
    for (const n of this.npcRigs) n.rig.dispose(); this.npcRigs = [];
    for (const p of this.projViews.values()) p.h.dispose(); this.projViews.clear();
    for (const m of this.pickupMeshes.values()) m.dispose(); this.pickupMeshes.clear();
    this.playerRig?.dispose(); this.playerRig = null; this.playerEquipKey = '';
    this.env = buildEnvironment(this.scene, level, this.quality);
    // modelos GLB dos inimigos desta fase (e das invocações dos chefes) começam a carregar já
    void preloadCharacterModels(this.scene, w.enemies.flatMap((e) => [e.def.id, ...e.def.attacks.map((a) => a.summon).filter((x): x is string => !!x)]));
    for (const c of w.chests) if (c.opened) this.env.openChest(c.id);
    // paredes já quebradas nesta visita (renderizador recriado) e descarte de avisos da fase anterior
    this.brokenQueue.length = 0;
    w.grid.solids.forEach((s, i) => { if (s.kind === 'breakable' && (s.hp ?? 0) <= 0) this.env!.breakSolid(s.id ?? i); });
    for (const [id, locked] of Object.entries(w.portalsLocked)) this.env.setPortalLocked(id, locked);
    for (const n of level.npcs) {
      const def = NPCS[n.npc];
      const rig = createHumanoid(this.scene, { skin: def.look.skin, hair: def.look.hair, cloth: def.look.cloth, accent: '#c9a24a', hat: def.look.hat }, { npc: true, npcId: def.id });
      (rig as HumanoidRig & { onMeshesChanged?: (m: AbstractMesh[]) => void }).onMeshesChanged = (m) => this.addShadow(m);
      rig.root.position.set(n.x, n.y, 0.6);
      this.addShadow(rig.meshes());
      this.npcRigs.push({ rig, x: n.x, y: n.y, facing: -1, t: Math.random() * 5 });
    }
    this.worldUid = w.uid;
    const p = w.player.body; this.camX = p.x; this.camY = p.y;
    this.scene.blockfreeActiveMeshesAndRenderingGroups = false;
  }

  private addShadow(meshes: AbstractMesh[]): void { const sg = this.env?.shadow; if (sg) for (const m of meshes) sg.addShadowCaster(m, false); }

  private equipKey(): string { const e = this.game.data.equip; return EQUIP_SLOTS.map((s) => (e[s] ? `${e[s]!.baseId}:${e[s]!.rarity}` : '-')).join('|'); }

  private syncPlayerEquip(): void {
    const key = this.equipKey(); if (key === this.playerEquipKey || !this.playerRig) return;
    this.playerEquipKey = key;
    for (const s of EQUIP_SLOTS) {
      const it = this.game.data.equip[s];
      if (!it) { this.playerRig.setEquipment(s, null); continue; }
      const b = baseOf(it);
      const app: Appearance | null = b.appearance ? { ...b.appearance } : null;
      if (app && !app.glow && (it.rarity === 'epico' || it.rarity === 'lendario')) app.glow = RARITY_INFO[it.rarity].color;
      if (app && it.upgrade >= 7 && !app.glow) app.glow = '#80c0ff';
      this.playerRig.setEquipment(s, app);
    }
  }

  private pose(a: Actor, weapon: PoseInput['weapon']): PoseInput {
    return {
      state: a.state, stateTime: a.stateTime, facing: a.facing, speed: Math.abs(a.body.vx), vy: a.body.vy, onGround: a.body.onGround,
      attackPhase: a.attackPhase, comboIndex: a.comboIndex, hurtFlash: a.flash, invisible: a.intangible || (a.invuln > 0 && a.team === 'player' && Math.floor(a.invuln * 12) % 2 === 0 && a.invuln < 1.5 && a.state !== 'skill' && a.state !== 'cast'),
      castColor: a.castColor, weapon,
    };
  }

  /** Atualiza a cena a partir do estado da simulação e renderiza um quadro. */
  render(dt: number): void {
    const g = this.game; const w = g.world;
    if (this.worldUid !== w.uid) this.buildLevel();
    const env = this.env!;
    while (this.brokenQueue.length) env.breakSolid(this.brokenQueue.pop()!);
    for (const c of w.chests) if (c.opened && !(c as { _shown?: boolean })._shown) { (c as { _shown?: boolean })._shown = true; env.openChest(c.id); }
    for (const [id, locked] of Object.entries(w.portalsLocked)) {
      const k = `_pl_${id}`; const prev = (w as unknown as Record<string, boolean>)[k];
      if (prev !== locked) { (w as unknown as Record<string, boolean>)[k] = locked; env.setPortalLocked(id, locked); }
    }

    // jogador
    const p = g.player;
    if (!this.playerRig) {
      const pal = g.cls.palette;
      this.playerRig = createHumanoid(this.scene, { skin: pal.skin, hair: pal.hair, cloth: pal.cloth, accent: pal.accent }, { classId: g.data.classId });
      this.addShadow(this.playerRig.meshes());
      (this.playerRig as HumanoidRig & { onMeshesChanged?: (m: AbstractMesh[]) => void }).onMeshesChanged = (m) => this.addShadow(m);
    }
    this.syncPlayerEquip();
    this.playerRig.root.position.set(p.body.x, p.body.y, 0);
    this.playerRig.update(dt, this.pose(p, g.cls.weapon));

    // inimigos
    const alive = new Set<number>();
    for (const e of w.enemies) {
      alive.add(e.id);
      let rig = this.enemyRigs.get(e.id);
      if (!rig) {
        if (Math.abs(e.body.x - p.body.x) > 40) continue; // cria sob demanda perto da câmera
        rig = createMonster(this.scene, e.def, e.elite); this.enemyRigs.set(e.id, rig); this.addShadow(rig.meshes());
        (rig as MonsterRig & { onMeshesChanged?: (m: AbstractMesh[]) => void }).onMeshesChanged = (m) => this.addShadow(m);
      }
      const visible = Math.abs(e.body.x - this.camX) < 30 && (e as Enemy).ai !== 'hidden';
      rig.root.setEnabled(visible);
      if (!visible) { rig.sleep?.(); continue; }
      rig.root.position.set(e.body.x, e.body.y, 0);
      rig.update(dt, { ...this.pose(e, null), telegraph: e.telegraph, phase: e.phase });
    }
    for (const [id, rig] of this.enemyRigs) if (!alive.has(id)) { rig.dispose(); this.enemyRigs.delete(id); }

    // NPCs olham para o jogador
    for (const n of this.npcRigs) {
      n.t += dt; n.facing = p.body.x >= n.x ? 1 : -1;
      n.rig.update(dt, { state: 'idle', stateTime: n.t, facing: n.facing, speed: 0, vy: 0, onGround: true, attackPhase: 0, comboIndex: 0, hurtFlash: 0, invisible: false, weapon: null });
    }

    // projéteis
    const live = new Set<number>();
    for (const pr of w.projectiles) {
      live.add(pr.id);
      let v = this.projViews.get(pr.id);
      if (!v) { v = { h: this.fx.projectile(pr.visual, pr.x, pr.y, pr.size) }; this.projViews.set(pr.id, v); }
      v.h.set(pr.x, pr.y, pr.angle);
    }
    for (const [id, v] of this.projViews) if (!live.has(id)) { v.h.dispose(); this.projViews.delete(id); }

    // coletáveis
    const livePk = new Set<number>();
    for (const pk of w.pickups) {
      livePk.add(pk.id);
      let m = this.pickupMeshes.get(pk.id);
      if (!m) {
        if (pk.kind === 'gold') { m = this.coinProto.createInstance('c' + pk.id); m.rotation.x = Math.PI / 2; }
        else m = this.bagProtoFor(pk.rarity ?? 'comum').createInstance('b' + pk.id);
        m.setEnabled(true); this.pickupMeshes.set(pk.id, m);
      }
      m.position.set(pk.x, pk.y + 0.22 + Math.sin(pk.age * 4 + pk.id) * 0.06, 0);
      m.rotation.y += dt * 3;
    }
    for (const [id, m] of this.pickupMeshes) if (!livePk.has(id)) { m.dispose(); this.pickupMeshes.delete(id); }

    this.updateCamera(dt);
    env.update(dt, this.camera.position.x, this.camera.position.y);
    this.fx.update(dt);
    this.scene.render();
    this.adaptResolution(dt);
  }

  /**
   * Resolução adaptativa: mede o tempo médio de quadro a cada ~2 s. Abaixo de ~45 FPS reduz a
   * resolução interna em passos de 15% (até 55% da base); acima de ~57 FPS sustentado por 3 janelas
   * volta gradualmente para a resolução escolhida na qualidade.
   */
  private adaptResolution(dt: number): void {
    if (!this.adaptive || dt <= 0) return;
    this.perfAcc += this.engine.getDeltaTime(); this.perfFrames++;
    if (this.perfAcc < 2000) return;
    const avg = this.perfAcc / this.perfFrames; this.perfAcc = 0; this.perfFrames = 0;
    const max = this.baseScale / 0.55;
    if (avg > 22 && this.curScale < max) { this.curScale = Math.min(max, this.curScale * 1.15); this.perfGood = 0; this.engine.setHardwareScalingLevel(this.curScale); }
    else if (avg < 17.5 && this.curScale > this.baseScale) {
      if (++this.perfGood >= 3) { this.perfGood = 0; this.curScale = Math.max(this.baseScale, this.curScale / 1.15); this.engine.setHardwareScalingLevel(this.curScale); }
    } else this.perfGood = 0;
  }

  private bagProtoFor(rarity: string): Mesh {
    let proto = this.bagByRarity.get(rarity);
    if (!proto) {
      const col = Color3.FromHexString(RARITY_INFO[rarity as keyof typeof RARITY_INFO]?.color ?? '#dddddd');
      const mat = new StandardMaterial('bm_' + rarity, this.scene); mat.diffuseColor = col; mat.emissiveColor = col.scale(0.6); mat.specularColor = Color3.Black();
      proto = this.bagProto.clone('bag_' + rarity) as Mesh; proto.material = mat; proto.setEnabled(true); proto.position.y = -1e4;
      this.bagByRarity.set(rarity, proto);
    }
    return proto;
  }

  /** Escala de resolução atual relativa à escolhida (1 = cheia). */
  get resolutionFactor(): number { return this.baseScale / this.curScale; }

  private updateCamera(dt: number): void {
    const w = this.game.world; const p = w.player.body; const lv = w.level;
    const aspect = this.engine.getRenderWidth() / Math.max(1, this.engine.getRenderHeight());
    const portrait = aspect < 1.1;
    const dist = portrait ? 19 : 14.5;
    let tx = p.x + w.player.facing * (portrait ? 1 : 2.2) + p.vx * 0.12;
    let ty = p.y + 1.2;
    // arena do chefe: enquadra jogador e chefe
    if (w.bossActive && w.boss && lv.boss) { tx = (p.x * 0.6 + w.boss.body.x * 0.4); ty = Math.max(ty, lv.boss.arena.y + 2.5); }
    const halfW = Math.tan(this.camera.fov / 2) * dist * aspect * 0.92;
    tx = Math.max(halfW * 0.55, Math.min(lv.width - halfW * 0.55, tx));
    const k = 1 - Math.exp(-dt * 5); const ky = 1 - Math.exp(-dt * (p.onGround ? 4 : 1.8));
    this.camX += (tx - this.camX) * k; this.camY += (ty - this.camY) * ky;
    if (Math.abs(this.camX - tx) > 25) { this.camX = tx; this.camY = ty; }
    let sx = 0, sy = 0;
    if (this.shakeT > 0) { this.shakeT -= dt; const s = this.shakePow * Math.min(1, this.shakeT * 4); sx = (Math.random() - 0.5) * s; sy = (Math.random() - 0.5) * s; }
    this.camera.position.set(this.camX + sx, this.camY + 3.4 + sy, -dist);
    this.camTarget.set(this.camX + sx * 0.5, this.camY + 2.1 + sy * 0.5, 0);
    this.camera.setTarget(this.camTarget);
  }

  /** Converte coordenada do mundo em pixels CSS da tela (para números de dano e rótulos). */
  worldToScreen(x: number, y: number, z = 0): { x: number; y: number } {
    const v = Vector3.Project(new Vector3(x, y, z), Matrix.IdentityReadOnly, this.scene.getTransformMatrix(), this.camera.viewport.toGlobal(this.engine.getRenderWidth(), this.engine.getRenderHeight()));
    const scale = this.engine.getHardwareScalingLevel();
    return { x: v.x * scale, y: v.y * scale };
  }

  dispose(): void { this.unsub(); window.removeEventListener('resize', this.onResize); this.fx.dispose(); this.env?.dispose(); this.env = null; this.scene.dispose(); this.engine.dispose(); }
}

export { TransformNode };
