import type { Attributes } from './types';

export const MAX_LEVEL = 30;
export const ATTR_POINTS_PER_LEVEL = 3;
export const SKILL_POINTS_PER_LEVEL = 1;

/** Experiência necessária para sair do nível `level` para o próximo. */
export function xpToNext(level: number): number {
  if (level >= MAX_LEVEL) return Infinity;
  return Math.round(60 * Math.pow(level, 1.75) + 40 * level);
}

/** Atributos automáticos pelo nível (crescimento da classe), antes dos pontos distribuídos. */
export function levelAttributes(base: Attributes, growth: Attributes, level: number): Attributes {
  const o = {} as Attributes;
  for (const k of Object.keys(base) as (keyof Attributes)[]) o[k] = Math.floor(base[k] + growth[k] * (level - 1));
  return o;
}

export interface XpState { level: number; xp: number; attrPoints: number; skillPoints: number }

/** Aplica XP e retorna quantos níveis foram ganhos. */
export function gainXp(s: XpState, amount: number): number {
  let ups = 0;
  s.xp += Math.max(0, Math.round(amount));
  while (s.level < MAX_LEVEL && s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level); s.level++; ups++;
    s.attrPoints += ATTR_POINTS_PER_LEVEL; s.skillPoints += SKILL_POINTS_PER_LEVEL;
  }
  if (s.level >= MAX_LEVEL) s.xp = 0;
  return ups;
}
