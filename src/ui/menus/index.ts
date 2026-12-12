import type { MenuCtx, MenuKind, Menus } from './types';
/** Implementação provisória (substituída pelo módulo completo de menus). */
export function createMenus(root: HTMLElement, ctx: MenuCtx): Menus {
  let open = false;
  return {
    open(kind: MenuKind) { open = true; root.innerHTML = `<div class="painel"><h2>${kind}</h2><button class="btn">Fechar</button></div>`; root.querySelector('button')!.onclick = () => this.close(); void ctx; },
    close() { open = false; root.innerHTML = ''; },
    isOpen: () => open,
    update() {},
  };
}
