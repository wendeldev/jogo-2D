// Gera src/render/characters/modelManifest.ts a partir de tools/tripo/report.json.
// Campos opcionais por personagem em report.json: "yaw" (correção de orientação, radianos), "disabled" (true = usar procedural).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const rep = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/tripo/report.json'), 'utf8'));
const lines = Object.entries(rep)
  .filter(([, r]) => !r.disabled)
  .map(([id, r]) => `  ${id}: { file: '${r.file}', tier: '${r.tier}', h: ${r.target.h}, w: ${r.target.w}, yaw: ${(r.yaw ?? Math.PI / 2).toFixed(4)}, skinned: ${!!r.skinned} },`);
const out = `// GERADO por tools/tripo/manifest.mjs a partir de tools/tripo/report.json. Não edite à mão.
export interface CharacterModelInfo { file: string; tier: string; h: number; w: number; yaw: number; skinned: boolean }
export const CHARACTER_MODELS: Record<string, CharacterModelInfo> = {
${lines.join('\n')}
};
`;
fs.writeFileSync(path.join(ROOT, 'src/render/characters/modelManifest.ts'), out);
console.log(`${lines.length} modelos no manifesto`);
