# Direção de arte — Lâminas de Kardavel

Regras visuais do jogo (29/12/2026). O prompt completo do agente designer está em `.claude/agents/designer-jogo.md`.

## Princípios
1. **Referência de estilo: o Guerreiro.** Proporção chibi (cabeça ≈ 1/3 da altura), formas cheias, textura pintada à mão, cor saturada.
2. **Um traço que só aquele personagem tem.** Se a silhueta preta não diz quem é, o modelo volta.
3. **Poucos polígonos, bem gastos.** Heróis e NPCs 4,6–6 mil triângulos; inimigos normais ~6 mil; elites ~9 mil; chefes ~12 mil. Textura 1024 (2048 em elites e chefes).
4. **Nenhuma região divide ruína, estátua, coluna ou portal com outra.**
5. **O visual não muda o jogo.** Hitboxes, tamanhos da tabela e movimentos ficam na simulação.

## Heróis
| Classe | Traço único |
|---|---|
| Guerreiro | cabelo vermelho em chamas, corpo aberto (modelo do Wendel) |
| Mago | capuz azul enorme com constelação bordada, franja prateada |
| Arqueiro | cabelo de folhas e capa que é uma asa de folhagem |
| Assassino | capa que é asa de mariposa e antenas |

## NPCs
Cada NPC tem modelo e gesto próprios (`NPC_IDLE` em `humanoid.ts`): Bruno (ferreiro, braço em brasa), Ilsa (a loja nas costas),
Oriana (trança branca longa), Tavin (leque de pergaminhos), Doran (armadura de pedra), Lia (menina de botas grandes), Sael (chapéu largo e capa rasgada).

## Inimigos e chefes
Os 29 foram vistos lado a lado; 22 ficaram. Refeitos por motivo concreto:

| Inimigo | Problema | Agora |
|---|---|---|
| Embalsamado | parecia robô | capuz funerário dourado e colar turquesa gigante |
| Golem de Quartzo | parecia robô | gorila de quartzo com coroa de cristais nas costas |
| Lanceiro | lança não aparecia | legionário de crista vermelha, lança em pé, rígida na mão |
| Ossada Rastejante | pernas cruzadas | coveiro curvado carregando a própria lápide |
| Escorpião | cauda caída | cauda alta com ferrão de âmbar |
| Lamentador | mancha clara sem leitura | véu turquesa com rosto vazio |
| Turbilhão Vivo | mancha clara sem leitura | funil com máscara e mãos de osso |

O Escorpião usa o modelo estático com movimento procedural: o rig octópode do Tripo derrubava a cauda.
**Chefes mudam de aparência por fase**: 3 fragmentos de energia orbitando na 2ª fase, 6 na 3ª, 9 na 4ª (`setShards` em `monsters.ts`, 1 draw call).

## Regiões (`src/render/environment/regional.ts`)
| Região | Ideia |
|---|---|
| Vila de Pedraluz | madeira e telha |
| Bosque | raízes vivas |
| Catacumbas de Ossovéu | ossos e luto (portão-caveira) |
| Dunas de Sarkhen | império enterrado (rosto de rei) |
| Cidadela Rubra | ferro, chifre e lava |
| Picos Etéreos | cristal partido e eclipse |

O mapa do mundo é uma ilustração (`src/ui/menus/telas/mapaArte.ts`), com cada região desenhada no próprio tema.

## Cenário esculpido (29/12/2026)
O fundo e o chão usam as mesmas peças que o jogador vê de perto, então perto e longe têm o mesmo traço.

1. **Peças:** 26 modelos do Tripo em `public/assets/scenery/*.glb` (ids em `tools/cenario/ids.tsv`, altura em metros em `pecas.json`). Preparo: `node tools/cenario/processar.mjs`.
2. **Perto:** `props.ts` (`PECAS`), `regional.ts` (`MARCOS`) e as plataformas em `terrain.ts` desenham as peças com thin instances.
3. **Longe:** `dev/assar.ts` monta 3 camadas por região (64, 128 e 256 m) com relevo, sombra e névoa, e grava texturas que repetem sem emenda. Cada camada custa 1 draw call.
4. **Chão:** frente feita com as rochas da região, borda pendente (capim, neve, areia ou pedra), moitas e piso pintado (`tools/cenario/pintura.py`, que também pinta os céus).

Para refazer: `npx vite`, `node tools/cenario/assar.cjs <pasta> [tema:alvo]`, `python3 tools/cenario/fechar.py <pasta>`.
Na bancada, `dev/environment.html?level=bosque_1&x=40` mostra a fase e `dev/pecas.html?ids=vila_casa` mostra a peça. `?glb=0` volta ao cenário procedural.

**Regras:** o fundo é sempre mais claro e menos contrastado que o plano de jogo; moitas não nascem na faixa em que se luta; cada região usa só as próprias peças.
**Ainda procedurais** (com relevo pintado por cima): cactos, obeliscos, colunas, lápides, cercas, placas, pinheiros dos Picos, gárgulas e fogueiras.
