// Pós-processa um GLB exportado do Tripo para o jogo.
// Uso: node tools/tripo/process.mjs <id> <arquivo_bruto.glb> [--tex 1024] [--anims idle,walk,...] [--hold R|L]
//  --anims: nomes dos clipes na ordem em que foram passados ao export do Tripo
//  - mantém EXT_meshopt_compression (o decodificador vai junto do jogo em public/vendor, sem CDN)
//  - reamostra animações (remove quadros redundantes), converte texturas para WebP no tamanho pedido
//  - envolve a cena num nó "<id>" com escala para a ALTURA da tabela (1 unidade = 1 m), pivô na base, centro em x/z
//  - preserva a versão anterior em assets-archive/characters/<id>/ antes de sobrescrever
//  - grava public/assets/characters/<tier>/<id>.glb e atualiza tools/tripo/report.json
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { textureCompress, prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const [id, raw, ...rest] = process.argv.slice(2);
const texArg = rest.indexOf('--tex');
const chars = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/tripo/characters.json'), 'utf8')).characters;
const c = chars.find((x) => x.id === id);
if (!c || !raw) { console.error('uso: process.mjs <id> <raw.glb> [--tex N]'); process.exit(1); }
const animArg = rest.indexOf('--anims');
const animNames = animArg >= 0 ? rest[animArg + 1].split(',') : [];
const texSize = texArg >= 0 ? Number(rest[texArg + 1]) : (c.tier === 'normal' ? 1024 : 2048);

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(raw);
const root = doc.getRoot();
await doc.transform(resample(), dedup(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texSize, texSize], quality: 88 }));

const scene = root.listScenes()[0];
const b0 = getBounds(scene);
const h0 = b0.max[1] - b0.min[1];
const s = c.h / h0;
const wrap = doc.createNode(id);
for (const n of scene.listChildren()) { scene.removeChild(n); wrap.addChild(n); }
const cx = (b0.max[0] + b0.min[0]) / 2, cz = (b0.max[2] + b0.min[2]) / 2;
wrap.setScale([s, s, s]).setTranslation([-cx * s, -b0.min[1] * s, -cz * s]);
scene.addChild(wrap);
wrap.setExtras({ kardavel: { id, name: c.name, tier: c.tier, targetW: c.w, targetH: c.h, source: 'Tripo AI (Smart Mesh)', units: 'meters' } });
root.listMaterials().forEach((m, i) => m.setName(`${id}_mat${i}`));
root.listMeshes().forEach((m, i) => m.setName(`${id}_mesh${i}`));
root.listAnimations().forEach((a, i) => { if (animNames[i]) a.setName(animNames[i]); });
// remove o deslocamento horizontal do quadril ("root motion"): quem move o personagem é a simulação, não o clipe.
// O eixo local do quadril é girado em relação ao modelo, então a conta é feita no espaço do modelo (pai em pose de repouso):
// trava X/Z do modelo no valor do 1º quadro e mantém Y (balanço do passo, agachar). A morte mantém tudo (queda natural).
function mul3(m, v) { return [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]]; }
function invAffine(m) {
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  const r = [A / det, B / det, C / det, 0, -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det, 0, (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det, 0, 0, 0, 0, 1];
  const t = mul3(r, [m[12], m[13], m[14]]);
  r[12] = -t[0]; r[13] = -t[1]; r[14] = -t[2];
  return r;
}
// --hold R|L (personagem com arma comprida modelada na mão):
//  1. a arma (peça solta da malha, quase tão alta quanto o corpo) fica 100% presa ao osso da mão; o rig automático
//     distribui os pesos entre dedos e pés e a haste se parte ao andar;
//  2. fora do ataque e da morte o braço fica na pose em que o modelo foi esculpido (arma em pé), senão a ponta entra no chão.
const holdArg = rest.indexOf('--hold');
if (holdArg >= 0) {
  const side = rest[holdArg + 1];
  const joints = root.listSkins()[0].listJoints(), ibm = root.listSkins()[0].getInverseBindMatrices();
  const hand = joints.findIndex((j) => j.getName() === `${side}_Hand`);
  let moved = 0;
  for (const prim of root.listMeshes()[0].listPrimitives()) {
    const P = prim.getAttribute('POSITION'), I = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0'), X = prim.getIndices();
    const ids = new Map(), par = [], of = [];
    const find = (x) => (par[x] === x ? x : (par[x] = find(par[x])));
    for (let i = 0; i < P.getCount(); i++) { // une vértices por posição (as costuras de UV duplicam vértices)
      const k = P.getElement(i, []).map((v) => v.toFixed(4)).join();
      if (!ids.has(k)) { ids.set(k, par.length); par.push(par.length); }
      of.push(ids.get(k));
    }
    for (let k = 0; k < X.getCount(); k += 3) for (const q of [1, 2]) par[find(of[X.getScalar(k + q)])] = find(of[X.getScalar(k)]);
    const parts = new Map();
    of.forEach((v, i) => { const c = find(v); if (!parts.has(c)) parts.set(c, []); parts.get(c).push(i); });
    const body = [...parts.values()].sort((a, b) => b.length - a.length)[0];
    for (const vs of parts.values()) {
      const ys = vs.map((i) => P.getElement(i, [])[1]);
      if (vs === body || Math.max(...ys) - Math.min(...ys) < h0 * 0.6) continue;
      for (const i of vs) { I.setElement(i, [hand, 0, 0, 0]); W.setElement(i, [1, 0, 0, 0]); moved++; }
    }
  }
  const bindRot = (node) => { // rotação local na pose de bind = IBM(pai) · IBM(osso)⁻¹
    const at = (n) => ibm.getElement(joints.indexOf(n), []);
    const A = at(node.getParentNode()), B = invAffine(at(node)), m = [];
    for (let j = 0; j < 3; j++) { const c = [0, 1, 2].map((i) => A[i] * B[j * 4] + A[4 + i] * B[j * 4 + 1] + A[8 + i] * B[j * 4 + 2]); const l = Math.hypot(...c); m.push(c.map((v) => v / l)); }
    const [[a, b, c], [d, e, f], [g, h, i]] = m; // colunas
    const q = [Math.sqrt(Math.max(0, 1 + a - e - i)) / 2, Math.sqrt(Math.max(0, 1 - a + e - i)) / 2, Math.sqrt(Math.max(0, 1 - a - e + i)) / 2, Math.sqrt(Math.max(0, 1 + a + e + i)) / 2];
    if (q[3] > 1e-3) return [Math.sign(f - h || 1) * q[0], Math.sign(g - c || 1) * q[1], Math.sign(b - d || 1) * q[2], q[3]];
    return q;
  };
  const re = new RegExp(`^${side}_(Clavicle|Upperarm|Forearm|Hand)$`);
  let n = 0;
  for (const a of root.listAnimations()) {
    if (['attack', 'death'].includes(a.getName())) continue;
    for (const ch of a.listChannels()) {
      const t = ch.getTargetNode();
      if (ch.getTargetPath() !== 'rotation' || !t || !re.test(t.getName())) continue;
      const smp = ch.getSampler(), out = smp.getOutput().clone(), q = bindRot(t);
      out.setNormalized(false).setArray(new Float32Array(out.getCount() * 4).map((_, i) => q[i % 4]));
      smp.setOutput(out); n++;
    }
  }
  console.log(`hold ${side}: ${moved} vértices da arma, ${n} canais`);
}
// quadrúpedes/insetos não têm "Hip": nesse caso vale o primeiro osso do esqueleto que tenha translação animada.
const rootJoints = new Set(root.listSkins().map((sk) => sk.listJoints()[0]).filter(Boolean));
for (const a of root.listAnimations()) {
  if (a.getName() === 'death') continue;
  for (const ch of a.listChannels()) {
    const n = ch.getTargetNode();
    if (ch.getTargetPath() !== 'translation' || !n || !(/^(hip|hips|pelvis)$/i.test(n.getName()) || rootJoints.has(n))) continue;
    const parent = n.getParentNode();
    const M = parent ? parent.getWorldMatrix() : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const Mi = invAffine(M);
    const out = ch.getSampler().getOutput();
    const arr = out.getArray().slice();
    const w0 = mul3(M, [arr[0], arr[1], arr[2]]);
    for (let k = 0; k < arr.length; k += 3) {
      const wv = mul3(M, [arr[k], arr[k + 1], arr[k + 2]]);
      const l = mul3(Mi, [w0[0], wv[1], w0[2]]);
      arr[k] = l[0]; arr[k + 1] = l[1]; arr[k + 2] = l[2];
    }
    out.setArray(arr);
  }
}


// Malha com esqueleto: a escala/posição do nó "wrap" é "assada" no esqueleto e nos vértices, para o arquivo não ter
// nenhum nó com escala acima dos ossos (leitores divergem nesse caso; assim o resultado não depende disso).
//  - translações de todos os nós do esqueleto (repouso e animação) × s; o wrap vira identidade e o Armature recebe t;
//  - vértices v' = W·v e matrizes de bind IBM' = S·IBM·W⁻¹ (assim J'·IBM'·v' = W·J·IBM·v, o mesmo resultado);
//  - a malha com skin vai para a raiz da cena com transformação identidade (a especificação glTF a ignora).
function mul4(a, b) { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; }
if (root.listSkins().length) {
  const W = wrap.getMatrix();
  const Wi = invAffine(W);
  const S = [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1];
  const skinned = root.listNodes().filter((n) => n.getSkin() && n.getMesh());
  const rigNodes = new Set();
  const visit = (n) => { if (!skinned.includes(n)) rigNodes.add(n); n.listChildren().forEach(visit); };
  wrap.listChildren().forEach(visit);
  for (const n of rigNodes) n.setTranslation(n.getTranslation().map((v) => v * s));
  const scaledOut = new Set();
  for (const a of root.listAnimations()) for (const ch of a.listChannels()) {
    if (ch.getTargetPath() !== 'translation' || !rigNodes.has(ch.getTargetNode())) continue;
    const out = ch.getSampler().getOutput();
    if (scaledOut.has(out)) continue;
    scaledOut.add(out);
    out.setArray(out.getArray().map((v) => v * s));
  }
  const t = wrap.getTranslation();
  for (const top of wrap.listChildren()) if (rigNodes.has(top)) top.setTranslation(top.getTranslation().map((v, i) => v + t[i]));
  wrap.setScale([1, 1, 1]).setTranslation([0, 0, 0]);
  const doneIbm = new Set(), donePos = new Set();
  for (const node of skinned) {
    for (const prim of node.getMesh().listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos || donePos.has(pos)) continue;
      donePos.add(pos);
      const arr = pos.getArray().slice();
      for (let k = 0; k < arr.length; k += 3) { const v = mul3(W, [arr[k], arr[k + 1], arr[k + 2]]); arr[k] = v[0]; arr[k + 1] = v[1]; arr[k + 2] = v[2]; }
      pos.setArray(arr);
    }
    const acc = node.getSkin().getInverseBindMatrices();
    if (!doneIbm.has(acc)) {
      doneIbm.add(acc);
      const ibm = acc.getArray().slice();
      for (let j = 0; j < ibm.length; j += 16) { const m = mul4(mul4(S, Array.from(ibm.slice(j, j + 16))), Wi); for (let k = 0; k < 16; k++) ibm[j + k] = m[k]; }
      acc.setArray(ibm);
    }
    const parent = node.getParentNode();
    if (parent) parent.removeChild(node);
    node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
    wrap.addChild(node);
  }
}

const b = getBounds(scene);
const size = [0, 1, 2].map((i) => +(b.max[i] - b.min[i]).toFixed(3));
let tris = 0;
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const idx = p.getIndices(); tris += (idx ? idx.getCount() : p.getAttribute('POSITION').getCount()) / 3; }

const outDir = path.join(ROOT, 'public/assets/characters', c.tier);
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `${id}.glb`);
if (fs.existsSync(out)) {
  const arch = path.join(ROOT, 'assets-archive/characters', id);
  fs.mkdirSync(arch, { recursive: true });
  const n = fs.readdirSync(arch).length + 1;
  fs.copyFileSync(out, path.join(arch, `${id}.v${n}.glb`));
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, doc);
const kb = Math.round(fs.statSync(out).size / 1024);

const repPath = path.join(ROOT, 'tools/tripo/report.json');
const rep = fs.existsSync(repPath) ? JSON.parse(fs.readFileSync(repPath, 'utf8')) : {};
rep[id] = {
  ...(rep[id] ?? {}), name: c.name, tier: c.tier, file: `assets/characters/${c.tier}/${id}.glb`, kb, tris, texture: texSize,
  target: { w: c.w, h: c.h }, measured: { x: size[0], y: size[1], z: size[2] },
  skinned: root.listSkins().length > 0, animations: root.listAnimations().map((a) => a.getName()),
};
fs.writeFileSync(repPath, JSON.stringify(Object.fromEntries(Object.entries(rep).sort()), null, 2) + '\n');
console.log(JSON.stringify({ id, kb, tris, size, target: [c.w, c.h], skins: root.listSkins().length, anims: root.listAnimations().length }));
