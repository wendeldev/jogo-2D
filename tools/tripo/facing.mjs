// Mede para onde o esqueleto (Tripo, bípede) está virado: ângulo da frente no plano XZ a partir dos ossos do quadril
// e dos pés. 90° = mesmo sentido do Golem (correto no jogo); a correção de yaw do manifesto é (90 − quadril) graus.
// Uso: node tools/tripo/facing.mjs public/assets/characters/*/<id>.glb ...
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const sk = doc.getRoot().listSkins()[0];
  const W = (n)=>{const j=sk.listJoints().find(x=>x.getName()===n); if(!j) return null; const m=j.getWorldMatrix(); return [m[12],m[13],m[14]];};
  const L=W('L_Thigh'), R=W('R_Thigh'), lf=W('L_Foot'), lt=W('L_ToeBase'), rf=W('R_Foot'), rt=W('R_ToeBase');
  if(!L){console.log(f.split('/').pop(),'sem L_Thigh');continue;}
  const a=[L[0]-R[0],L[1]-R[1],L[2]-R[2]]; const fw=[-a[2],0,a[0]];
  const toe=[(lt[0]-lf[0]+rt[0]-rf[0]),(lt[2]-lf[2]+rt[2]-rf[2])];
  console.log(f.split('/').pop().padEnd(22), 'hips', (Math.atan2(fw[0],fw[2])*180/Math.PI).toFixed(0).padStart(5), 'toes', (Math.atan2(toe[0],toe[1])*180/Math.PI).toFixed(0).padStart(5));
}
