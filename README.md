# Lâminas de Kardavel

RPG de ação lateral **2.5D** original, feito em **Babylon.js + TypeScript + Vite**, pensado para
**Android com controles touch** (também funciona com teclado e gamepad no navegador).

Quatro classes (Guerreiro, Mago, Arqueiro, Assassino), cinco regiões com fases geradas proceduralmente,
30 inimigos, chefes com várias fases, itens com raridade, lojas, ferreiro, missões, progressão e save.
Todos os modelos, cenários, efeitos e sons são gerados por código: o projeto não tem assets externos.

## Rodar
```bash
npm install
npm run dev        # servidor de desenvolvimento
npm run build      # build de produção em dist/
npm test           # 81 testes unitários (simulação e áudio)
npm run e2e        # teste no navegador (precisa de build e Playwright)
npm run bench      # benchmark de renderização
```
Parâmetros de teste na URL: `?auto=guerreiro&fase=bosque_1&q=baixa&touch=1`.

## Controles
| Ação | Teclado | Touch |
|---|---|---|
| Mover | A/D ou setas | joystick (metade esquerda) |
| Pular / atravessar plataforma | Espaço ou Z / (S ou ↓) + pular | botão Pular / joystick para baixo + Pular |
| Atacar (combo) | X ou H | botão Atacar |
| Defender | Shift ou V | botão Defender |
| Habilidades / definitiva | 1–4 / R | botões de habilidade |
| Poção / interagir | Q / E | botões acima |
| Menus | Esc, I, K, J, C, M | botão ☰ |

## Estrutura
- `src/sim` — simulação pura (física, combate, IA, itens, missões, save), sem Babylon/DOM, testável em Node.
- `src/data` — classes, habilidades, itens, inimigos, NPCs, regiões e missões.
- `src/render` — renderização Babylon (personagens, cenários, efeitos) que só lê o estado da simulação.
- `src/audio` — síntese procedural de música e efeitos (Web Audio).
- `src/ui` — HUD, entrada (touch/teclado/gamepad) e menus.

## Documentação
- [docs/STATUS.md](docs/STATUS.md) — registro: agentes, concluído, testes, pendências, limitações.
- [docs/inventario/INVENTARIO_APK.md](docs/inventario/INVENTARIO_APK.md) — inventário técnico do APK de referência.
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) e [docs/ANDROID.md](docs/ANDROID.md).
