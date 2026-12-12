/**
 * Ponto único de importação da Babylon.js.
 * Importar de '@babylonjs/core' (índice) traz o motor inteiro (~7,6 MB). Aqui importamos só os
 * módulos usados, mais os "side effects" que registram componentes de cena e métodos de protótipo
 * (instâncias, thin instances, partículas, sombras, sprites, glow). Ao usar uma nova classe da
 * Babylon, exporte-a por aqui.
 */
import '@babylonjs/core/Meshes/instancedMesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Particles/particleSystemComponent';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Sprites/spriteSceneComponent';
import '@babylonjs/core/Layers/effectLayerSceneComponent';

export { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
export { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
export { Constants } from '@babylonjs/core/Engines/constants';
export { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
export { Engine } from '@babylonjs/core/Engines/engine';
export { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
export { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
export { Mesh } from '@babylonjs/core/Meshes/mesh';
export { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
export { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
export { PointLight } from '@babylonjs/core/Lights/pointLight';
export { Scene } from '@babylonjs/core/scene';
export { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
export { Sprite } from '@babylonjs/core/Sprites/sprite';
export { SpriteManager } from '@babylonjs/core/Sprites/spriteManager';
export { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
export { Texture } from '@babylonjs/core/Materials/Textures/texture';
export { TransformNode } from '@babylonjs/core/Meshes/transformNode';
export { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
export { Quaternion } from '@babylonjs/core/Maths/math.vector';
export { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
export { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
export { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
export { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
export { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
export { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
