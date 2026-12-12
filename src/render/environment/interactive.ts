// Portais (anel brilhante + disco giratório + partículas) e baús (tampa que abre).
import {
  Color3, Color4, Matrix, Mesh, MeshBuilder, ParticleSystem, Quaternion, Scene, TransformNode, Vector3, type InstancedMesh, type Texture,
} from '@babylonjs/core';
import type { LevelData, Portal } from '../../sim/types';
import type { Quality } from '../contracts';
import type { ThemeDef } from './themes';
import { portalTexture } from './textures';
import { Rand, freezeMesh, hex, litMat, paint, shade, unlitMat } from './util';

export const PORTAL_COLORS: Record<Portal['kind'], string> = {
  saida: '#4cc9ff', entrada: '#7dff9a', chefe: '#c05aff', cidade: '#ffcc4a', secreto: '#ff7ae0',
};
const LOCKED = new Color3(0.9, 0.12, 0.1);

export interface InteractiveHandle {
  casters: Mesh[];
  lightSpots: { x: number; y: number; z: number; color: Color3 }[];
  update(dt: number, t: number): void;
  setPortalLocked(id: string, locked: boolean): void;
  openChest(id: string): void;
  dispose(): void;
}

export function buildInteractive(scene: Scene, level: LevelData, th: ThemeDef, quality: Quality, dot: Texture, maxLights: number): InteractiveHandle {
  const own: { dispose(): void }[] = [];
  const casters: Mesh[] = [];
  const lightSpots: InteractiveHandle['lightSpots'] = [];
  const r = new Rand(level.seed ^ 0x0b0);

  // ------------------------------------------------------------------ portais
  const portals = level.portals;
  const RING_Y = 1.55;
  const ring = MeshBuilder.CreateTorus('env_portal_ring', { diameter: 2.7, thickness: 0.24, tessellation: 40 }, scene);
  ring.rotation.x = Math.PI / 2; ring.bakeCurrentTransformIntoVertices();
  const ringMat = unlitMat('env_portal_ring_mat', scene, false);
  ring.material = ringMat; ring.isPickable = false;
  const disk = MeshBuilder.CreatePlane('env_portal_disk', { size: 2.6 }, scene);
  const ptex = portalTexture(scene);
  const diskMat = unlitMat('env_portal_disk_mat', scene, false);
  diskMat.diffuseTexture = ptex; diskMat.useAlphaFromDiffuseTexture = true; diskMat.alphaMode = 1; // ALPHA_ADD
  disk.material = diskMat; disk.isPickable = false;
  own.push(ring, ringMat, disk, diskMat, ptex);
  // moldura de pedra (base + dois pilares) — mesclada, iluminada
  const frameMat = litMat('env_portal_frame_mat', scene, maxLights);
  const stone = hex(th.stone);
  const frameParts: Mesh[] = [];
  for (const p of portals) {
    const b = MeshBuilder.CreateBox('p', { width: 3.4, height: 0.35, depth: 1.4 }, scene); b.position.set(p.x, p.y + 0.17, 0.4);
    frameParts.push(paint(b, shade(stone, 0.8)));
    for (const sx of [-1.45, 1.45]) {
      const c = MeshBuilder.CreateBox('p', { width: 0.38, height: 2.4, depth: 0.5 }, scene); c.position.set(p.x + sx, p.y + 1.3, 0.4);
      frameParts.push(paint(c, stone));
      const cap = MeshBuilder.CreateBox('p', { width: 0.55, height: 0.25, depth: 0.65 }, scene); cap.position.set(p.x + sx, p.y + 2.6, 0.4);
      frameParts.push(paint(cap, shade(stone, 0.85)));
    }
  }
  let frame: Mesh | null = null;
  if (frameParts.length) {
    frameParts.forEach((m) => m.bakeCurrentTransformIntoVertices());
    frame = Mesh.MergeMeshes(frameParts, true, true);
    if (frame) { frame.name = 'env_portal_frames'; frame.material = frameMat; freezeMesh(frame); casters.push(frame); own.push(frame); }
  }
  own.push(frameMat);

  const pState = portals.map((p) => ({ p, locked: !!p.locked, ps: null as ParticleSystem | null, k: 0 }));
  const ringM = new Float32Array(Math.max(1, portals.length) * 16), ringC = new Float32Array(Math.max(1, portals.length) * 4);
  const diskM = new Float32Array(Math.max(1, portals.length) * 16), diskC = new Float32Array(Math.max(1, portals.length) * 4);
  const tmp = new Matrix();
  const colorOf = (s: (typeof pState)[number]) => s.locked ? LOCKED.scale(0.55) : hex(PORTAL_COLORS[s.p.kind] ?? '#ffffff').scale(1.5);
  const writeColors = () => {
    pState.forEach((s, i) => {
      const c = colorOf(s);
      ringC.set([c.r, c.g, c.b, 1], i * 4);
      const d = s.locked ? 0.25 : 0.9;
      diskC.set([c.r * d, c.g * d, c.b * d, 1], i * 4);
    });
  };
  pState.forEach((s, i) => {
    Matrix.TranslationToRef(s.p.x, s.p.y + RING_Y, 0.3, tmp); tmp.copyToArray(ringM, i * 16);
    tmp.copyToArray(diskM, i * 16);
    lightSpots.push({ x: s.p.x, y: s.p.y + RING_Y, z: -0.5, color: hex(PORTAL_COLORS[s.p.kind] ?? '#ffffff') });
  });
  writeColors();
  if (portals.length) {
    ring.thinInstanceSetBuffer('matrix', ringM, 16, true);
    ring.thinInstanceSetBuffer('color', ringC, 4, false);
    disk.thinInstanceSetBuffer('matrix', diskM, 16, false);
    disk.thinInstanceSetBuffer('color', diskC, 4, false);
    ring.thinInstanceRefreshBoundingInfo(false); disk.thinInstanceRefreshBoundingInfo(false);
    disk.alwaysSelectAsActiveMesh = true;
  } else { ring.isVisible = false; disk.isVisible = false; }

  const pCount = quality === 'baixa' ? 16 : quality === 'media' ? 40 : 80;
  for (const s of pState) {
    const ps = new ParticleSystem('env_portal_ps_' + s.p.id, pCount, scene);
    ps.particleTexture = dot;
    ps.emitter = new Vector3(s.p.x, s.p.y + RING_Y, 0.2);
    ps.particleEmitterType = ps.createBoxEmitter(new Vector3(-0.2, 0.6, 0), new Vector3(0.2, 1.4, 0), new Vector3(-1.1, -1.2, -0.1), new Vector3(1.1, 1.0, 0.1));
    const c = hex(PORTAL_COLORS[s.p.kind] ?? '#ffffff');
    ps.color1 = new Color4(c.r, c.g, c.b, 1); ps.color2 = new Color4(1, 1, 1, 0.9); ps.colorDead = new Color4(c.r, c.g, c.b, 0);
    ps.minSize = 0.06; ps.maxSize = 0.18; ps.minLifeTime = 0.8; ps.maxLifeTime = 1.8;
    ps.minEmitPower = 0.3; ps.maxEmitPower = 0.8; ps.emitRate = pCount / 1.3;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    ps.updateSpeed = 1 / 60;
    if (!s.locked) ps.start();
    s.ps = ps; own.push(ps);
  }

  // ------------------------------------------------------------------ baús
  const chestState = new Map<string, { lid: TransformNode; t: number; open: boolean }>();
  const makeChestProtos = (gold: boolean) => {
    const wood = gold ? hex('#c89a3a') : hex('#7a4f2c');
    const metal = gold ? hex('#fff0a0') : hex('#8a8580');
    const parts: Mesh[] = [];
    const add = (m: Mesh, c: Color3, x: number, y: number, z: number) => { m.position.set(x, y, z); m.bakeCurrentTransformIntoVertices(); parts.push(paint(m, c, 0.08, r)); };
    add(MeshBuilder.CreateBox('p', { width: 1.1, height: 0.62, depth: 0.75 }, scene), wood, 0, 0.31, 0);
    for (const x of [-0.42, 0.42]) add(MeshBuilder.CreateBox('p', { width: 0.1, height: 0.64, depth: 0.78 }, scene), metal, x, 0.32, 0);
    add(MeshBuilder.CreateBox('p', { width: 1.12, height: 0.08, depth: 0.77 }, scene), shade(metal, 0.8), 0, 0.06, 0);
    const base = Mesh.MergeMeshes(parts, true, true)!;
    base.name = gold ? 'env_chest_gold' : 'env_chest';
    // tampa com origem na dobradiça (borda de trás, topo da base)
    const lp: Mesh[] = [];
    const addL = (m: Mesh, c: Color3, x: number, y: number, z: number, rx = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.bakeCurrentTransformIntoVertices(); lp.push(paint(m, c, 0.08, r)); };
    addL(MeshBuilder.CreateCylinder('p', { height: 1.1, diameter: 0.75, tessellation: 14, arc: 0.5 }, scene), wood, 0, 0, -0.375, 0, Math.PI / 2);
    for (const x of [-0.42, 0.42]) addL(MeshBuilder.CreateCylinder('p', { height: 0.1, diameter: 0.79, tessellation: 14, arc: 0.5 }, scene), metal, x, 0, -0.375, 0, Math.PI / 2);
    addL(MeshBuilder.CreateBox('p', { width: 0.18, height: 0.22, depth: 0.06 }, scene), gold ? hex('#ffffff') : hex('#d8c060'), 0, 0.0, -0.78);
    const lid = Mesh.MergeMeshes(lp, true, true)!;
    lid.name = base.name + '_lid';
    const mat = litMat(base.name + '_mat', scene, maxLights);
    if (gold) { mat.specularColor = new Color3(0.6, 0.5, 0.2); mat.specularPower = 32; mat.emissiveColor = new Color3(0.12, 0.09, 0.02); }
    base.material = mat; lid.material = mat;
    base.isVisible = false; lid.isVisible = false; base.isPickable = false; lid.isPickable = false;
    own.push(base, lid, mat);
    casters.push(base, lid);
    return { base, lid };
  };
  let normalP: ReturnType<typeof makeChestProtos> | null = null, goldP: ReturnType<typeof makeChestProtos> | null = null;
  const chestGlowMat = unlitMat('env_chest_glow_mat', scene, false);
  chestGlowMat.emissiveColor = new Color3(1.6, 1.25, 0.5);
  own.push(chestGlowMat);
  for (const c of level.chests) {
    const gold = !!c.secret || c.tier >= 3;
    const P = gold ? (goldP ??= makeChestProtos(true)) : (normalP ??= makeChestProtos(false));
    const root = new TransformNode('env_chest_' + c.id, scene);
    root.position.set(c.x, c.y, 0.7);
    const sc = 0.85 + Math.min(4, c.tier) * 0.08;
    root.scaling.setAll(sc);
    const b: InstancedMesh = P.base.createInstance('env_chest_b_' + c.id); b.parent = root; b.isPickable = false;
    const hinge = new TransformNode('env_chest_h_' + c.id, scene); hinge.parent = root; hinge.position.set(0, 0.62, 0.375);
    const l: InstancedMesh = P.lid.createInstance('env_chest_l_' + c.id); l.parent = hinge; l.isPickable = false;
    const glow = MeshBuilder.CreatePlane('env_chest_glow_' + c.id, { width: 0.95, height: 0.6 }, scene);
    glow.parent = root; glow.position.set(0, 0.625, 0); glow.rotation.x = Math.PI / 2; glow.material = chestGlowMat; glow.isPickable = false;
    own.push(root, hinge, b, l, glow);
    chestState.set(c.id, { lid: hinge, t: 0, open: false });
  }

  return {
    casters, lightSpots,
    update(dt, t) {
      pState.forEach((s, i) => {
        const spin = s.locked ? 0.3 : 1.6;
        const pulse = 1 + 0.06 * Math.sin(t * 3 + i);
        Matrix.ComposeToRef(new Vector3(pulse, pulse, 1), Quaternion.RotationAxis(Vector3.Forward(), -t * spin), new Vector3(s.p.x, s.p.y + RING_Y, 0.32), tmp);
        tmp.copyToArray(diskM, i * 16);
      });
      if (portals.length) disk.thinInstanceBufferUpdated('matrix');
      for (const st of chestState.values()) {
        if (!st.open || st.t >= 1) continue;
        st.t = Math.min(1, st.t + dt * 2.2);
        const e = 1 - Math.pow(1 - st.t, 3);
        st.lid.rotation.x = 1.95 * e; // positivo: a borda da frente sobe e a tampa tomba para trás
      }
    },
    setPortalLocked(id, locked) {
      const s = pState.find((q) => q.p.id === id);
      if (!s || s.locked === locked) return;
      s.locked = locked;
      writeColors();
      ring.thinInstanceBufferUpdated('color'); disk.thinInstanceBufferUpdated('color');
      if (locked) s.ps?.stop(); else s.ps?.start();
    },
    openChest(id) {
      const s = chestState.get(id);
      if (s && !s.open) { s.open = true; s.t = 0; }
    },
    dispose() { for (const o of own.reverse()) o.dispose(); },
  };
}
