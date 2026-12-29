# Registro do projeto — Lâminas de Kardavel

RPG de ação lateral 2.5D original em Babylon.js para Android/touch. Atualizado em 28/12/2026.
Branch de trabalho: `claude/project-thread-s4lc4g` (PR draft; não mesclado na `main`).

## Agentes e responsabilidades

O diretor técnico (sessão principal) definiu a arquitetura e os contratos (`src/sim/types.ts`,
`src/render/contracts.ts`) para que especialistas trabalhassem em paralelo sem conflito.

| # | Papel | Executado por | Entregue |
|---|---|---|---|
| 1 | Análise do APK / inventário | diretor | `docs/inventario/*`, `tools/*.py` |
| 2 | Arquitetura e integração | diretor | contratos, `src/main.ts`, `src/render/gameRenderer.ts` |
| 3 | Personagens e animações | agente dedicado | `src/render/characters/*` (rigs procedurais, 17 corpos de monstro, equipamento modular) |
| 4 | Cenários 2.5D | agente dedicado | `src/render/environment/*` (fundo procedural, camada intermediária, chão procedural) |
| 5 | Efeitos visuais | agente dedicado | `src/render/fx/*` (partículas, telegrafias, projéteis em pool) |
| 6 | Áudio | agente dedicado | `src/audio/*` (59 SFX e 9 faixas sintetizadas) + 43 testes |
| 7 | Física, movimento e combate | diretor | `src/sim/physics.ts`, `player.ts`, `world.ts` |
| 8 | Inimigos, IA e chefes | diretor | `src/sim/ai.ts`, `src/data/enemies.ts` |
| 9 | Itens, lojas, ferreiro, progressão, missões | diretor | `src/sim/items.ts`, `progression.ts`, `quests.ts`, `src/data/*` |
| 10 | Interface (HUD, menus, touch) | agente dedicado + diretor | HUD/entrada pelo diretor; menus iniciados pelo agente (interrompido por limite de uso) e concluídos pelo diretor |
| 11 | Otimização Android | agente dedicado + diretor | agente criou `tests/e2e/bench.mjs` antes do limite de uso; diretor fez as otimizações |
| 12 | QA / testes | diretor | `tests/unit/*`, `tests/e2e/*` |

## Concluído e testado
- **Classes**: Guerreiro (Fúria), Mago (Mana), Arqueiro (Foco), Assassino (Energia); combos próprios; 8 habilidades
  cada (ativas, passivas, definitiva), árvore por níveis, barra de atalhos. Estados: parado, andar, correr, pular,
  atacar, habilidade, conjurar, defender, dano, morte.
- **Movimento/combate**: gravidade, colisão AABB, plataformas atravessáveis, coyote time, buffer e pulo variável,
  pulo duplo, combos, projéteis (teleguiados, perfurantes, explosivos), defesa com redução, knockback, invulnerabilidade,
  críticos, estados (veneno, queimadura, lentidão, atordoamento, sangramento…), morte e ressurgimento (perde 10% do ouro).
- **Mundo**: vila + 5 regiões × 3 fases (15 fases + vila) geradas de forma determinística, áreas secretas,
  paredes quebráveis, baús, perigos por tema, portais, mapa do mundo, minimapa.
- **Inimigos**: 30 tipos (walker, ranged, voador, investida, saltador, conjurador), elites, subchefe e 4 chefes com 3–4 fases.
- **Itens**: 5 tiers, 5 raridades (comum a lendário) com afixos, 6 lendários únicos, consumíveis, materiais; lojas (mercadora/ferreiro),
  aprimoramento +10, reforja, venda.
- **Progressão**: XP até nível 30, +3 atributos e +1 ponto de habilidade por nível, redistribuição paga.
- **Missões/NPCs**: 7 principais + 8 secundárias (matar, coletar, alcançar, conversar), 7 NPCs com diálogos.
- **Interface**: HUD completo, números de dano, toasts, barra de chefe; menus de pausa, inventário, personagem,
  habilidades, missões, mapa, NPC (diálogo/loja/forja/mestre) e configurações; touch, teclado e gamepad.
- **Save**: 3 espaços no localStorage, salvamento automático a cada 30 s e ao sair/minimizar.
- **Personagens 3D (Tripo AI, 13/12/2026)**: os 29 inimigos gerados no Tripo, exportados em GLB (meshopt + WebP)
  em `public/assets/characters/{normal,elite,subboss,boss}`, integrados ao Babylon com hitbox da simulação intacta
  e modelo procedural como reserva (`?glb=0`). 18 bípedes com esqueleto e 8 animações; 6 quadrúpedes/insetos com
  esqueleto e clipe de andar; 5 sem rig possível (procedurais). Detalhes: `docs/PERSONAGENS_3D.md`.
- **Caça aos bugs (28/12/2026)**: 22 correções, pendências e dúvidas de design em `docs/BUGS.md`.
- **Direção de arte (29/12/2026)**: 4 heróis e 7 NPCs com modelo próprio, 7 inimigos refeitos, mudança visual por fase dos chefes,
  peças/marcos/portais por região e mapa ilustrado. Regras em `docs/DIRECAO_DE_ARTE.md`; agente em `.claude/agents/designer-jogo.md`.
- **Desempenho**: ver `docs/PERFORMANCE.md`. **Android**: ver `docs/ANDROID.md`.

## Testes realizados (12/12/2026)
| Suite | Comando | Resultado |
|---|---|---|
| Tipos | `npm run typecheck` | sem erros |
| Unitários (simulação + áudio + regressões) | `npm test` | 105/105 (28/12) |
| E2E no navegador (4 classes, 7 fases, chefe com GLB, touch, save) | `npm run build && npm run e2e` | 32/32 em 4 de 5 rodadas (28/12); ver `docs/BUGS.md` |
| Regressões no navegador | `npm run build && npm run e2e:bugs` | 12/12 (28/12) |
| Menus (todas as telas, desktop 1280×720 e celular 844×390) | script Playwright manual | sem erros de console; missão aceita; compra efetuada |
| Benchmark | `npm run bench` | sem erros; números em `docs/PERFORMANCE.md` |

## Em andamento / próximas tarefas
1. Personagens 3D: inimigos completos; herói Guerreiro com modelo GLB próprio (14/12, movimentos procedurais mantidos). Falta o mesmo para os outros heróis (1 draw call com esqueleto).
2. Teste em aparelho Android real e geração de APK com Capacitor (exige Android SDK).
3. Balanceamento fino de dano/XP após sessões de jogo reais.
4. Mais conteúdo: classes extras (a estrutura de `ClassDef` aceita novas), mais regiões e missões.

## Problemas conhecidos e limitações
- Nenhum teste em hardware Android real; desempenho medido com GPU emulada (SwiftShader).
- No celular, o aviso "Comprado" pode cobrir parcialmente o botão de compra por ~2 s.
- Formatos proprietários do APK de referência não foram decodificados (ver `docs/inventario/INVENTARIO_APK.md`);
  nenhum asset dele é usado.
- Chefes podem ser enfrentados de novo (recompensas reduzidas não implementadas).
