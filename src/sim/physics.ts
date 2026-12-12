import type { Rect, Solid } from './types';

/** Corpo físico. x = centro horizontal, y = base (pés). */
export interface Body {
  x: number; y: number; w: number; h: number;
  vx: number; vy: number;
  onGround: boolean;
  groundId: number;           // índice do sólido em que está apoiado (-1 = nenhum)
  dropThrough: number;        // tempo restante atravessando plataformas de mão única
  gravityScale: number;
  noClip?: boolean;           // fantasmas atravessam paredes
  hitWallL?: boolean; hitWallR?: boolean; hitCeil?: boolean;
}

export const GRAVITY = 34;
export const MAX_FALL = 26;

export function makeBody(x: number, y: number, w: number, h: number): Body {
  return { x, y, w, h, vx: 0, vy: 0, onGround: false, groundId: -1, dropThrough: 0, gravityScale: 1 };
}

export function overlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function bodyRect(b: Body): Rect { return { x: b.x - b.w / 2, y: b.y, w: b.w, h: b.h }; }

/** Grade espacial 1D (por colunas em x) para consultas rápidas de sólidos. */
export class SolidGrid {
  private cells = new Map<number, number[]>();
  constructor(public solids: Solid[], private cell = 8) { this.rebuild(); }
  rebuild(): void {
    this.cells.clear();
    this.solids.forEach((s, i) => {
      if (s.hp !== undefined && s.hp <= 0) return;
      const a = Math.floor(s.x / this.cell), b = Math.floor((s.x + s.w) / this.cell);
      for (let c = a; c <= b; c++) {
        let arr = this.cells.get(c); if (!arr) this.cells.set(c, (arr = []));
        arr.push(i);
      }
    });
  }
  query(x0: number, x1: number, out: number[] = []): number[] {
    out.length = 0;
    const a = Math.floor(x0 / this.cell), b = Math.floor(x1 / this.cell);
    for (let c = a; c <= b; c++) {
      const arr = this.cells.get(c); if (!arr) continue;
      for (const i of arr) if (!out.includes(i)) out.push(i);
    }
    return out;
  }
  isActive(i: number): boolean { const s = this.solids[i]; return !(s.hp !== undefined && s.hp <= 0); }
}

const tmp: number[] = [];

/** Integra um corpo por dt segundos e resolve colisões contra os sólidos (eixo a eixo). */
export function stepBody(b: Body, dt: number, grid: SolidGrid, worldW: number): void {
  b.hitWallL = b.hitWallR = b.hitCeil = false;
  if (b.dropThrough > 0) b.dropThrough -= dt;
  b.vy -= GRAVITY * b.gravityScale * dt;
  if (b.vy < -MAX_FALL) b.vy = -MAX_FALL;

  const wasGroundId = b.groundId;
  // --- eixo X
  b.x += b.vx * dt;
  const half = b.w / 2;
  if (b.x - half < 0) { b.x = half; b.hitWallL = true; }
  if (b.x + half > worldW) { b.x = worldW - half; b.hitWallR = true; }
  if (!b.noClip) {
    grid.query(b.x - half - 1, b.x + half + 1, tmp);
    for (const i of tmp) {
      const s = grid.solids[i];
      if (s.oneWay || !grid.isActive(i)) continue;
      if (b.y + 0.001 >= s.y + s.h || b.y + b.h <= s.y + 0.001) continue;
      if (b.x + half > s.x && b.x - half < s.x + s.w) {
        const stepUp = s.y + s.h - b.y;
        if (stepUp > 0 && stepUp <= 0.35 && b.vy <= 0.01) { b.y = s.y + s.h; continue; } // degraus baixos
        // empurra para o lado de menor penetração
        const penL = b.x + half - s.x, penR = s.x + s.w - (b.x - half);
        if (penL < penR) { b.x = s.x - half; b.hitWallR = true; if (b.vx > 0) b.vx = 0; }
        else { b.x = s.x + s.w + half; b.hitWallL = true; if (b.vx < 0) b.vx = 0; }
      }
    }
  }

  // --- eixo Y
  const prevY = b.y;
  b.y += b.vy * dt;
  b.onGround = false; b.groundId = -1;
  if (!b.noClip) {
    grid.query(b.x - half, b.x + half, tmp);
    for (const i of tmp) {
      const s = grid.solids[i];
      if (!grid.isActive(i)) continue;
      if (b.x + half <= s.x + 0.001 || b.x - half >= s.x + s.w - 0.001) continue;
      const top = s.y + s.h;
      if (s.oneWay) {
        if (b.dropThrough > 0) continue;
        if (b.vy <= 0 && prevY >= top - 0.05 && b.y <= top) { b.y = top; b.vy = 0; b.onGround = true; b.groundId = i; }
        continue;
      }
      if (b.y < top && b.y + b.h > s.y) {
        if (b.vy <= 0 && prevY >= top - 0.25) { b.y = top; b.vy = 0; b.onGround = true; b.groundId = i; }
        else if (b.vy > 0 && prevY + b.h <= s.y + 0.25) { b.y = s.y - b.h; b.vy = 0; b.hitCeil = true; }
      }
    }
    // pequena "cola" ao descer rampas/degraus baixos
    if (!b.onGround && wasGroundId >= 0 && b.vy <= 0) {
      for (const i of tmp) {
        const s = grid.solids[i]; if (!grid.isActive(i) || (s.oneWay && b.dropThrough > 0)) continue;
        const top = s.y + s.h;
        if (b.x + half > s.x && b.x - half < s.x + s.w && b.y >= top - 0.01 && b.y - top < 0.35) {
          b.y = top; b.vy = 0; b.onGround = true; b.groundId = i; break;
        }
      }
    }
  }
  if (b.y < -20) b.y = -20; // segurança; abismos tratados como hazards
}

/** Altura do chão mais alto abaixo de (x, y). Retorna -Infinity se não houver. */
export function groundBelow(grid: SolidGrid, x: number, y: number): number {
  let best = -Infinity;
  grid.query(x, x, tmp);
  for (const i of tmp) {
    const s = grid.solids[i];
    if (!grid.isActive(i)) continue;
    if (x < s.x || x > s.x + s.w) continue;
    const top = s.y + s.h;
    if (top <= y + 0.01 && top > best) best = top;
  }
  return best;
}

/** Existe sólido bloqueando o segmento horizontal à altura y? (usado pela IA para paredes) */
export function solidAt(grid: SolidGrid, x: number, y: number): boolean {
  grid.query(x, x, tmp);
  for (const i of tmp) {
    const s = grid.solids[i];
    if (!grid.isActive(i) || s.oneWay) continue;
    if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return true;
  }
  return false;
}
