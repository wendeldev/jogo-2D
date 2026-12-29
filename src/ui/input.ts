import { emptyInput, type InputState } from '../sim/player';

/** Números pela posição física: com Shift (defesa) segurado, e.key vira '!' e a tecla '1' falhava ou ficava presa. */
function keyName(e: KeyboardEvent): string { return /^Digit\d$/.test(e.code) ? e.code.slice(5) : e.key.toLowerCase(); }

/**
 * Entrada unificada: teclado, controles touch (joystick virtual + botões) e gamepad.
 * Tudo é combinado num único InputState consumido pela simulação.
 */
export class InputManager {
  private keys = new Set<string>();
  private touch = emptyInput();
  private stickId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  private stickEl!: HTMLElement; private knobEl!: HTMLElement;
  private buttonPointers = new Map<number, string>();
  onMenuKey: (k: string) => void = () => {};
  touchRoot: HTMLElement;
  enabled = true;

  constructor(touchRoot: HTMLElement) {
    this.touchRoot = touchRoot;
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = keyName(e);
      if (['escape', 'tab', 'i', 'k', 'm', 'j', 'c', 'p'].includes(k) && !e.repeat) { this.onMenuKey(k); if (k === 'tab') e.preventDefault(); }
      this.keys.add(k);
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(keyName(e)));
    addEventListener('blur', () => { this.keys.clear(); this.resetTouch(); });
    this.buildTouch();
  }

  /** Mostra controles touch quando o dispositivo tem toque (ou forçado). */
  static isTouchDevice(): boolean { return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window; }

  private resetTouch(): void { this.touch = emptyInput(); this.stickId = null; this.buttonPointers.clear(); this.knobEl.style.transform = 'translate(-50%,-50%)'; this.stickEl.classList.remove('ativo'); this.touchRoot.querySelectorAll('.press').forEach((b) => b.classList.remove('press')); }

  private buildTouch(): void {
    const r = this.touchRoot;
    r.innerHTML = `
      <div class="t-zona-stick"></div>
      <div class="t-stick"><div class="t-knob"></div></div>
      <div class="t-botoes">
        <button class="t-btn t-ataque" data-b="attack" aria-label="Atacar">⚔</button>
        <button class="t-btn t-pulo" data-b="jump" aria-label="Pular">⤒</button>
        <button class="t-btn t-defesa" data-b="defend" aria-label="Defender">⛨</button>
        <button class="t-btn t-skill t-s0" data-b="s0"><span class="ic"></span><i class="cd"></i></button>
        <button class="t-btn t-skill t-s1" data-b="s1"><span class="ic"></span><i class="cd"></i></button>
        <button class="t-btn t-skill t-s2" data-b="s2"><span class="ic"></span><i class="cd"></i></button>
        <button class="t-btn t-skill t-s3" data-b="s3"><span class="ic"></span><i class="cd"></i></button>
        <button class="t-btn t-skill t-ult" data-b="s4"><span class="ic"></span><i class="cd"></i></button>
      </div>
      <button class="t-btn t-pocao" data-b="potion" aria-label="Poção">✚<b class="qt"></b></button>
      <button class="t-btn t-interagir" data-b="interact" aria-label="Interagir">💬</button>`;
    this.stickEl = r.querySelector('.t-stick') as HTMLElement;
    this.knobEl = r.querySelector('.t-knob') as HTMLElement;
    const zone = r.querySelector('.t-zona-stick') as HTMLElement;
    const R = 56;
    zone.addEventListener('pointerdown', (e) => {
      if (this.stickId !== null) return;
      this.stickId = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch { /* ponteiro sintético */ }
      this.stickOrigin = { x: e.clientX, y: e.clientY };
      this.stickEl.style.left = `${e.clientX}px`; this.stickEl.style.top = `${e.clientY}px`;
      this.stickEl.classList.add('ativo');
      e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      let dx = e.clientX - this.stickOrigin.x; let dy = e.clientY - this.stickOrigin.y;
      const d = Math.hypot(dx, dy); if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.touch.moveX = Math.abs(dx) < 8 ? 0 : dx / R;
      this.touch.down = dy > R * 0.55; this.touch.up = dy < -R * 0.6;
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null; this.touch.moveX = 0; this.touch.down = false; this.touch.up = false;
      this.knobEl.style.transform = 'translate(-50%,-50%)'; this.stickEl.classList.remove('ativo');
    };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end); zone.addEventListener('lostpointercapture', end);

    r.querySelectorAll<HTMLButtonElement>('.t-btn').forEach((btn) => {
      const b = btn.dataset.b!;
      const set = (v: boolean) => {
        btn.classList.toggle('press', v);
        if (b.startsWith('s')) this.touch.skills[parseInt(b.slice(1), 10)] = v;
        else (this.touch as unknown as Record<string, boolean>)[b] = v;
      };
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch { /* ponteiro sintético */ } this.buttonPointers.set(e.pointerId, b); set(true); if (navigator.vibrate) try { navigator.vibrate(8); } catch { /* sem vibração */ } });
      const up = (e: PointerEvent) => { if (this.buttonPointers.get(e.pointerId) === b) { this.buttonPointers.delete(e.pointerId); set(false); } };
      btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  read(): InputState {
    const k = this.keys; const t = this.touch;
    const i = emptyInput();
    if (!this.enabled) return i;
    const left = k.has('a') || k.has('arrowleft'); const right = k.has('d') || k.has('arrowright');
    i.moveX = (right ? 1 : 0) - (left ? 1 : 0) || t.moveX;
    i.up = k.has('w') || k.has('arrowup') || t.up;
    i.down = k.has('s') || k.has('arrowdown') || t.down;
    i.jump = k.has(' ') || k.has('z') || t.jump;
    i.attack = k.has('x') || k.has('h') || t.attack;
    i.defend = k.has('shift') || k.has('v') || t.defend;
    i.potion = k.has('q') || t.potion;
    i.interact = k.has('e') || k.has('enter') || t.interact;
    i.skills = [k.has('1') || t.skills[0], k.has('2') || t.skills[1], k.has('3') || t.skills[2], k.has('4') || t.skills[3], k.has('r') || k.has('5') || t.skills[4]];
    // gamepad (mapeamento padrão)
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      const ax = gp.axes[0] ?? 0; if (Math.abs(ax) > 0.2) i.moveX = ax;
      const ay = gp.axes[1] ?? 0; if (ay > 0.6) i.down = true; if (ay < -0.6) i.up = true;
      const bt = (n: number) => !!gp.buttons[n]?.pressed;
      if (bt(14)) i.moveX = -1; if (bt(15)) i.moveX = 1; if (bt(12)) i.up = true; if (bt(13)) i.down = true;
      i.jump ||= bt(0); i.attack ||= bt(2); i.defend ||= bt(6) || bt(4); i.interact ||= bt(3);
      i.skills[0] ||= bt(1); i.skills[1] ||= bt(5); i.skills[2] ||= bt(7); i.skills[3] ||= bt(10); i.skills[4] ||= bt(11);
      i.potion ||= bt(8);
      break;
    }
    return i;
  }
}
