// Prepara as peças de cenário do Tripo: altura em metros, pivô na base, textura WebP.
// Uso: node tools/cenario/processar.mjs [id ...]   (lê /tmp/tripo/raw/<id>.glb, grava public/assets/scenery/<id>.glb)
import fs from 'node:fs';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { textureCompress, prune, dedup, meshopt, flatten, join } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const H = JSON.parse(fs.readFileSync(new URL('./pecas.json', import.meta.url), 'utf8'));
const out = new URL('../../public/assets/scenery/', import.meta.url).pathname;
fs.mkdirSync(out, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const GRAUS = { vila_plat: 180, dunas_plat: 180, cida_plat: 180 };
for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(H)) {
  const raw = `/tmp/tripo/raw/${id}.glb`;
  if (!fs.existsSync(raw)) { console.log('falta', id); continue; }
  const doc = await io.read(raw), root = doc.getRoot(), scene = root.listScenes()[0];
  const size = H[id] >= 5 ? 1024 : 512;
  // o Tripo entrega a frente em +X: gira para a frente olhar para a câmera do jogo
  const a = (GRAUS[id] ?? 90) * Math.PI / 360;
  const g = doc.createNode('giro').setRotation([0, Math.sin(a), 0, Math.cos(a)]);
  for (const n of scene.listChildren()) { scene.removeChild(n); g.addChild(n); }
  scene.addChild(g);
  const b = getBounds(scene), s = H[id] / (b.max[1] - b.min[1]);
  const w = doc.createNode(id).setScale([s, s, s]).setTranslation([-(b.min[0] + b.max[0]) / 2 * s, -b.min[1] * s, -(b.min[2] + b.max[2]) / 2 * s]);
  for (const n of scene.listChildren()) { scene.removeChild(n); w.addChild(n); }
  scene.addChild(w);
  await doc.transform(flatten(), join(), dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 84 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${out}${id}.glb`, doc);
  const tris = root.listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + p.getIndices().getCount() / 3, 0);
  console.log(id, Math.round(fs.statSync(`${out}${id}.glb`).size / 1024) + ' KB', tris, 'tri', b.max.map((v, i) => +((v - b.min[i]) * s).toFixed(1)).join('×'));
}
