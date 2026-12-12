// Tipos internos compartilhados entre o rig humanoide e os construtores de equipamento.
import type { Mesh, TransformNode } from '@babylonjs/core';
import type { WeaponType } from '../../sim/types';

/** Ossos (TransformNodes) do humanoide. Frente local = +z, direita = +x, cima = +y. */
export interface HumanBones {
  yaw: TransformNode;
  body: TransformNode;
  pelvis: TransformNode;
  spine: TransformNode;
  chest: TransformNode;   // ponto de fixação do peitoral (filho da coluna)
  neck: TransformNode;
  head: TransformNode;
  shoulderL: TransformNode; elbowL: TransformNode; handL: TransformNode; gripL: TransformNode;
  shoulderR: TransformNode; elbowR: TransformNode; handR: TransformNode; gripR: TransformNode;
  hipL: TransformNode; kneeL: TransformNode; ankleL: TransformNode;
  hipR: TransformNode; kneeR: TransformNode; ankleR: TransformNode;
}

/** Medidas do corpo (metros). */
export const BODY = {
  hipY: 0.92,
  thigh: 0.44,
  shin: 0.42,
  torso: 0.52,
  upperArm: 0.28,
  foreArm: 0.26,
  shoulderX: 0.21,
  hipX: 0.1,
  headR: 0.15,
};

/** Visual de arma montado nas mãos. */
export interface WeaponVisual {
  type: WeaponType;
  /** ponto de saída de efeitos/projéteis */
  tip: TransformNode;
  /** chamado a cada quadro: draw 0..1 (arco), arrow = flecha encaixada visível */
  update?(draw: number, arrow: boolean): void;
  /** malhas que devem brilhar na conjuração (orbe/cristal) */
  focus?: Mesh;
}

/** Partes do corpo base que o equipamento pode esconder/mostrar. */
export interface BaseParts {
  hairTop: Mesh[];      // cabelo do topo (escondido por capacete)
  classHat: Mesh[];     // chapéu/capuz da classe (escondido por capacete)
  robe: Mesh[];         // saia/túnica da classe
}
