import type { Attributes, Element, StatMods, Stats, StatusEffect } from './types';

export function emptyAttr(): Attributes { return { forca: 0, defesa: 0, vitalidade: 0, velocidade: 0, intelecto: 0 }; }

/** Soma modificadores (in-place em `into`). */
export function addMods(into: StatMods, m: StatMods | undefined, scale = 1): StatMods {
  if (!m) return into;
  for (const k of Object.keys(m) as (keyof StatMods)[]) {
    if (k === 'resist') {
      const r = (into.resist ??= {});
      for (const [e, v] of Object.entries(m.resist ?? {})) r[e as Element] = (r[e as Element] ?? 0) + (v as number) * scale;
    } else {
      (into as any)[k] = ((into as any)[k] ?? 0) + ((m as any)[k] as number) * scale;
    }
  }
  return into;
}

/** Bônus de status ativos (buffs/debuffs) convertidos em modificadores. */
export function statusMods(list: StatusEffect[]): StatMods {
  const m: StatMods = {};
  for (const s of list) {
    switch (s.id) {
      case 'furia': m.atkPct = (m.atkPct ?? 0) + s.power; m.magPct = (m.magPct ?? 0) + s.power; break;
      case 'fortificado': m.defPct = (m.defPct ?? 0) + s.power; break;
      case 'pressa': m.moveSpeedPct = (m.moveSpeedPct ?? 0) + s.power; m.atkSpeedPct = (m.atkSpeedPct ?? 0) + s.power; break;
      case 'foco': m.crit = (m.crit ?? 0) + s.power; m.critDmg = (m.critDmg ?? 0) + s.power; break;
      case 'lentidao': m.moveSpeedPct = (m.moveSpeedPct ?? 0) - s.power; m.atkSpeedPct = (m.atkSpeedPct ?? 0) - s.power * 0.5; break;
      case 'fraqueza': m.atkPct = (m.atkPct ?? 0) - s.power; m.defPct = (m.defPct ?? 0) - s.power; break;
      case 'regeneracao': m.hpRegen = (m.hpRegen ?? 0) + s.power; break;
      default: break;
    }
  }
  return m;
}

/** Converte atributos + modificadores em estatísticas de combate. */
export function deriveStats(attr: Attributes, level: number, mods: StatMods, baseRes: number, baseResRegen: number): Stats {
  const A = {
    forca: attr.forca + (mods.forca ?? 0),
    defesa: attr.defesa + (mods.defesa ?? 0),
    vitalidade: attr.vitalidade + (mods.vitalidade ?? 0),
    velocidade: attr.velocidade + (mods.velocidade ?? 0),
    intelecto: attr.intelecto + (mods.intelecto ?? 0),
  };
  const maxHp = Math.round((80 + A.vitalidade * 14 + level * 10 + (mods.maxHp ?? 0)) * (1 + (mods.maxHpPct ?? 0)));
  const maxRes = Math.round(baseRes + A.intelecto * 2 + (mods.maxRes ?? 0));
  const atk = Math.round((6 + A.forca * 2.2 + level * 1.5 + (mods.atk ?? 0)) * (1 + (mods.atkPct ?? 0)));
  const mag = Math.round((6 + A.intelecto * 2.4 + level * 1.5 + (mods.mag ?? 0)) * (1 + (mods.magPct ?? 0)));
  const def = Math.round((2 + A.defesa * 1.8 + level * 0.8 + (mods.def ?? 0)) * (1 + (mods.defPct ?? 0)));
  const resist: Partial<Record<Element, number>> = {};
  for (const [e, v] of Object.entries(mods.resist ?? {})) resist[e as Element] = Math.max(-1, Math.min(0.8, v as number));
  return {
    maxHp: Math.max(1, maxHp), maxRes: Math.max(1, maxRes), atk: Math.max(1, atk), mag: Math.max(1, mag), def: Math.max(0, def),
    crit: Math.min(0.75, 0.05 + A.velocidade * 0.004 + (mods.crit ?? 0)),
    critDmg: 1.5 + (mods.critDmg ?? 0),
    moveSpeed: 6.2 * Math.max(0.35, 1 + A.velocidade * 0.006 + (mods.moveSpeedPct ?? 0)),
    atkSpeed: Math.max(0.4, 1 + A.velocidade * 0.008 + (mods.atkSpeedPct ?? 0)),
    hpRegen: 0.4 + A.vitalidade * 0.05 + (mods.hpRegen ?? 0),
    resRegen: baseResRegen + (mods.resRegen ?? 0),
    lifesteal: Math.min(0.3, mods.lifesteal ?? 0),
    cdr: Math.min(0.5, mods.cdr ?? 0),
    resist,
  };
}

/** Fórmula de dano: redução por defesa com retorno decrescente + resistência elemental. */
export function computeDamage(power: number, mult: number, def: number, element: Element, resist: Partial<Record<Element, number>>, critRoll: number, crit: number, critDmg: number): { dmg: number; crit: boolean } {
  const raw = power * mult;
  const reduced = raw * (100 / (100 + def * 2.2));
  const r = resist[element] ?? 0;
  const isCrit = critRoll < crit;
  let dmg = reduced * (1 - r) * (isCrit ? critDmg : 1);
  dmg = Math.max(1, Math.round(dmg));
  return { dmg, crit: isCrit };
}
