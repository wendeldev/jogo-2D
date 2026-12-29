// Ponto de entrada do cenário: monta fundo, chão, decoração, portais/baús, luzes,
// névoa e partículas ambientais de uma fase, e devolve o EnvironmentHandle.
import {
  Color3, Color4, DirectionalLight, HemisphericLight, Mesh, PointLight, Scene, ShadowGenerator, Vector3,
} from '../babylon';
import type { BuildEnvironment, EnvironmentHandle } from '../contracts';
import { buildAmbient } from './ambient';
import { buildBackground } from './background';
import { buildPaintedBackground } from './fundoPintado';
import { buildInteractive } from './interactive';
import { buildProps } from './props';
import { buildLandmarks } from './regional';
import { releaseScenery, sculpted } from './scenery';
import { buildTerrain } from './terrain';
import { THEMES } from './themes';
import { Rand, hex, softDot } from './util';

export { THEMES } from './themes';
export { PORTAL_COLORS } from './interactive';

/** Luzes pontuais reais só na qualidade 'alta' e no máximo 4 (reatribuídas às fontes mais próximas da câmera). */
const MAX_POINT_LIGHTS = 4;

export const buildEnvironment: BuildEnvironment = (scene: Scene, level, quality): EnvironmentHandle => {
  const th = THEMES[level.theme];
  const rnd = new Rand(level.seed ^ 0xe7);
  const alta = quality === 'alta';
  // hemisférica + direcional (+ até 4 pontuais na alta)
  const maxLights = alta ? 2 + MAX_POINT_LIGHTS : 2;

  // ---------------------------------------------------------------- ambiente da cena
  const prev = { clear: scene.clearColor.clone(), fogMode: scene.fogMode, fogColor: scene.fogColor.clone(), fogDensity: scene.fogDensity, ambient: scene.ambientColor.clone() };
  const horizon = hex(th.horizon);
  scene.clearColor = new Color4(horizon.r, horizon.g, horizon.b, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = hex(th.fog);
  scene.fogDensity = th.fogDensity;

  const hemi = new HemisphericLight('env_hemi', new Vector3(0.2, 1, -0.4), scene);
  hemi.diffuse = hex(th.hemi.sky); hemi.groundColor = hex(th.hemi.ground); hemi.intensity = th.hemi.intensity;
  hemi.specular = Color3.Black();
  const dirV = new Vector3(...th.dir.dir).normalize();
  const sun = new DirectionalLight('env_sun', dirV, scene);
  sun.diffuse = hex(th.dir.color); sun.intensity = th.dir.intensity; sun.specular = hex(th.dir.color).scale(0.3);
  sun.position = new Vector3(level.spawn.x, 40, -30);

  let shadow: ShadowGenerator | undefined;
  if (alta) {
    sun.autoUpdateExtends = false;
    sun.orthoLeft = -30; sun.orthoRight = 30; sun.orthoTop = 22; sun.orthoBottom = -22;
    sun.shadowMinZ = 1; sun.shadowMaxZ = 140;
    shadow = new ShadowGenerator(1024, sun);
    shadow.usePercentageCloserFiltering = true;
    shadow.filteringQuality = ShadowGenerator.QUALITY_LOW;
    shadow.bias = 0.002; shadow.normalBias = 0.02;
    shadow.darkness = 0.35;
  }

  // ---------------------------------------------------------------- sistemas
  const dot = softDot('env_dot_tex', scene, 64);
  const cast = (m: Mesh): void => { shadow?.addShadowCaster(m, false); };
  const bg = (sculpted() ? buildPaintedBackground : buildBackground)(scene, level, quality, rnd);
  const terrain = buildTerrain(scene, level, th, quality, rnd, maxLights, cast);
  const props = buildProps(scene, level, th, quality, rnd, maxLights, cast);
  const marks = buildLandmarks(scene, level, th, maxLights, cast);
  const inter = buildInteractive(scene, level, th, quality, dot, maxLights);
  const ambient = buildAmbient(scene, th, quality, dot);

  if (shadow) {
    for (const m of [...terrain.meshes, ...props.casters, ...inter.casters]) shadow.addShadowCaster(m, false);
    for (const m of terrain.receivers) m.receiveShadows = true;
    for (const m of terrain.meshes) m.receiveShadows = true;
  }

  // ---------------------------------------------------------------- luzes pontuais (alta)
  const spots = [...props.lightSpots, ...terrain.lightSpots, ...inter.lightSpots];
  const points: PointLight[] = [];
  if (alta) {
    for (let k = 0; k < Math.min(MAX_POINT_LIGHTS, spots.length); k++) {
      const p = new PointLight('env_point_' + k, new Vector3(0, -100, 0), scene);
      p.range = 9; p.intensity = 0; p.specular = Color3.Black();
      points.push(p);
    }
  }

  let time = 0;
  let lastCam = { x: level.spawn.x, y: level.spawn.y + 4 };
  ambient.update(lastCam.x, lastCam.y);
  bg.update(0, lastCam.x, lastCam.y, 0);

  return {
    shadow,
    update(dt, camX, camY) {
      time += dt;
      lastCam = { x: camX, y: camY };
      bg.update(dt, camX, camY, time);
      terrain.update(dt, time);
      props.update(dt, time);
      inter.update(dt, time);
      ambient.update(camX, camY);
      if (shadow) {
        sun.position.set(camX - dirV.x * 60, camY - dirV.y * 60, -dirV.z * 60);
      }
      if (points.length) {
        // escolhe as fontes mais próximas da câmera (lista curta: ordenação parcial simples)
        const near = spots
          .map((s) => ({ s, d: Math.abs(s.x - camX) + Math.abs(s.y - camY) * 0.5 }))
          .sort((a, b) => a.d - b.d)
          .slice(0, points.length);
        points.forEach((p, k) => {
          const n = near[k];
          if (!n || n.d > 30) { p.intensity = 0; return; }
          p.position.set(n.s.x, n.s.y, n.s.z - 0.6);
          p.diffuse = n.s.color;
          p.intensity = 1.1 + 0.15 * Math.sin(time * 11 + k * 1.7) + 0.08 * Math.sin(time * 23 + k);
        });
      }
    },
    breakSolid(id) { terrain.breakSolid(id); },
    setPortalLocked(id, locked) { inter.setPortalLocked(id, locked); },
    openChest(id) { inter.openChest(id); },
    dispose() {
      ambient.dispose(); inter.dispose(); marks.dispose(); props.dispose(); terrain.dispose(); bg.dispose(); releaseScenery(scene);
      for (const p of points) p.dispose();
      shadow?.dispose(); sun.dispose(); hemi.dispose(); dot.dispose();
      scene.clearColor = prev.clear; scene.fogMode = prev.fogMode; scene.fogColor = prev.fogColor; scene.fogDensity = prev.fogDensity; scene.ambientColor = prev.ambient;
    },
  };
};
