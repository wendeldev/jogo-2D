import type { ThemeId } from '../sim/types';

export interface RegionDef {
  id: string; name: string; theme: ThemeId; desc: string;
  levelRange: [number, number];
  stages: number;                // fases normais antes da fase do chefe
  pool: { enemy: string; weight: number }[];
  elites: string[];
  boss: string;
  reqQuest?: string;             // missão principal concluída para liberar
  music: string;
  hazard: 'espinhos' | 'lava' | 'veneno';
  material: string;
}

/** Regiões do mundo de Kardavel, em ordem de progressão. */
export const REGIONS: RegionDef[] = [
  { id: 'bosque', name: 'Bosque Sussurrante', theme: 'bosque', desc: 'Florestas antigas onde as raízes começaram a se mover sozinhas.',
    levelRange: [1, 6], stages: 2, music: 'bosque', hazard: 'espinhos', material: 'mat_couro',
    pool: [{ enemy: 'musgoso', weight: 3 }, { enemy: 'lobo_cinza', weight: 2 }, { enemy: 'cogumelo', weight: 2 }, { enemy: 'javali', weight: 1.4 }],
    elites: ['urso_musgo'], boss: 'guardiao_raizes' },
  { id: 'catacumbas', name: 'Catacumbas de Ossovéu', theme: 'catacumbas', desc: 'Criptas sob a colina onde os mortos não descansam.',
    levelRange: [5, 10], stages: 2, music: 'catacumbas', hazard: 'espinhos', material: 'mat_osso', reqQuest: 'p2_selo',
    pool: [{ enemy: 'carnical', weight: 3 }, { enemy: 'esq_lanceiro', weight: 2.5 }, { enemy: 'esq_arqueiro', weight: 2 }, { enemy: 'fantasma', weight: 2 }, { enemy: 'ossada_menor', weight: 1.5 }],
    elites: ['espectro_vela'], boss: 'arauto_ossos' },
  { id: 'dunas', name: 'Dunas de Sarkhan', theme: 'dunas', desc: 'Um deserto de vidro e areia sobre um império enterrado.',
    levelRange: [10, 15], stages: 2, music: 'dunas', hazard: 'espinhos', material: 'mat_atadura', reqQuest: 'p4_arauto',
    pool: [{ enemy: 'mumia', weight: 3 }, { enemy: 'escaravelho', weight: 2.5 }, { enemy: 'escorpiao', weight: 2 }, { enemy: 'sacerdote', weight: 1.6 }],
    elites: ['colosso_areia'], boss: 'rainha_ataduras' },
  { id: 'cidadela', name: 'Cidadela Rubra', theme: 'cidadela', desc: 'Uma fortaleza tomada por demônios sobre um rio de magma.',
    levelRange: [15, 20], stages: 2, music: 'cidadela', hazard: 'lava', material: 'mat_brasa', reqQuest: 'p5_rainha',
    pool: [{ enemy: 'diabrete', weight: 2.5 }, { enemy: 'cao_infernal', weight: 2.5 }, { enemy: 'feiticeiro_rubro', weight: 1.8 }],
    elites: ['cavaleiro_brasa'], boss: 'rei_cinzas' },
  { id: 'picos', name: 'Picos Etéreos', theme: 'picos', desc: 'Ilhas flutuantes de cristal sob um céu rachado.',
    levelRange: [20, 25], stages: 2, music: 'picos', hazard: 'veneno', material: 'mat_cristal', reqQuest: 'p6_rei',
    pool: [{ enemy: 'golem_cristal', weight: 2 }, { enemy: 'fada_sombria', weight: 2.5 }, { enemy: 'elemental_vento', weight: 2 }],
    elites: ['grifo'], boss: 'devorador' },
];

export const REGION_BY_ID: Record<string, RegionDef> = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

/** IDs das fases: `<regiao>_<n>` (1..stages) e `<regiao>_chefe`. A vila é `vila`. */
export function stageIds(r: RegionDef): string[] {
  const ids: string[] = [];
  for (let i = 1; i <= r.stages; i++) ids.push(`${r.id}_${i}`);
  ids.push(`${r.id}_chefe`);
  return ids;
}

export function allStageIds(): string[] { return ['vila', ...REGIONS.flatMap(stageIds)]; }
