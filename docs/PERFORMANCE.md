# Desempenho

## Medição
`npm run build && npm run bench` (Playwright + Chromium com **SwiftShader**, ou seja, GPU emulada na CPU).
Cada fase recebe 10 inimigos extras perto do jogador. Variáveis: `BENCH_FASES`, `BENCH_Q`, `BENCH_SECS`,
`BENCH_SHOTS`. O tempo de quadro absoluto no SwiftShader **não** representa um celular; use os números
de forma relativa. Os indicadores que valem para qualquer GPU são CPU de `render()`, draw calls e malhas.

Resultado em 12/12/2026 (1280×720, resolução adaptativa desligada):

| Fase | Qualidade | Quadro médio (ms) | CPU render() (ms) | Draw calls | Malhas ativas | Construção da fase (ms) |
|---|---|---:|---:|---:|---:|---:|
| vila | baixa | 67.2 | 4.52 | 248 | 246 | 108 |
| bosque_1 | baixa | 65.6 | 4.36 | 238 | 236 | 54 |
| cidadela_1 | baixa | 82.7 | 5.71 | 329 | 326 | 70 |
| picos_chefe | baixa | 142.2 | 5.15 | 311 | 308 | 56 |
| vila | media | 114.8 | 4.74 | 251 | 250 | 124 |
| bosque_1 | media | 120.6 | 4.56 | 238 | 238 | 68 |
| cidadela_1 | media | 130.2 | 6.33 | 342 | 339 | 64 |
| picos_chefe | media | 229.6 | 7.59 | 317 | 315 | 69 |

Leitura: o custo de JavaScript por quadro (simulação + `render()`) fica em 4–8 ms, dentro do orçamento
de 16 ms. O gargalo no SwiftShader é a rasterização (GPU emulada). Em GPU real o fator dominante esperado
são as **~240–340 draw calls** com multidão de inimigos.

## Otimizações aplicadas
| Otimização | Efeito |
|---|---|
| Importações profundas da Babylon (`src/render/babylon.ts`) | JS principal 7,66 MB → **2,07 MB** (534 KB gzip); shaders carregados sob demanda |
| Resolução adaptativa (`GameRenderer.adaptResolution`) | reduz a resolução interna em passos de 15% (até 55%) abaixo de ~45 FPS e recupera acima de ~57 FPS |
| Perda de contexto WebGL | jogo salva e pausa; retoma quando o contexto volta |
| Qualidade por nível | sombras, luzes pontuais e glow só na Alta; partículas da Baixa ≈ 40% da Média |
| Densidade de pixels limitada | 1× / 1,5× / 2× por qualidade |
| Passo fixo de simulação 60 Hz, máx. 5 passos por quadro | evita "espiral da morte" em quedas de FPS |
| Cenário com thin instances e malhas mescladas (agente de ambientes) | ~24 draw calls para todo o cenário |
| Pools de partículas/quads/projéteis (agente de efeitos) | sem alocação por golpe |
| Moedas e sacos de saque como instâncias (1 draw call por raridade) | antes: 1 malha + 1 material por moeda |
| `skipPointerMovePicking`, vetores reutilizados na câmera | menos trabalho e lixo por quadro |

## Próximas otimizações (não feitas)
1. **Personagens com 1 draw call**: cada rig humanoide/monstro tem ~15–35 peças, uma draw call cada.
   Mesclar as peças numa malha com esqueleto (pesos rígidos por osso) reduziria o total para ~1 por personagem.
2. Teste e calibração em aparelho Android real (não houve nesta etapa).

## Inimigos em GLB (13/12/2026)
Com os 28 modelos do Tripo (malha única por inimigo), `npm run bench` no mesmo SwiftShader mediu **83–151 draw calls**
(antes 238–342) e CPU de `render()` de ~2,9–4,2 ms, sem erros. Os GLB somam ~9,2 MB (meshopt + texturas WebP) e são
carregados por fase, só para os inimigos dela.

## Inimigos com esqueleto animado (13/12/2026, rodada 2)
Com 24 dos 29 modelos animados por esqueleto, o mesmo `npm run bench` mediu **83–150 draw calls** (sem mudança) e CPU de
`render()` de **5–7 ms** (antes 2,9–4,2 ms com modelos estáticos), sem erros. O custo extra é a avaliação das animações;
próximo passo é pausar as animações de inimigos fora da tela. Os GLB somam ~16 MB e continuam carregados por fase.

## Animações pausadas fora da tela (28/12/2026)
Feito. Medição e limites em `docs/BUGS.md` (seção Desempenho).

## Heróis, NPCs, cenário regional e 7 inimigos refeitos (29/12/2026)
Mesma máquina, builds seguidos, qualidade média, 3 s por fase (SwiftShader; poucas amostras, trate a CPU como estimativa):

| Fase | Draw calls antes → depois | CPU render() (ms) antes → depois |
|---|---|---|
| vila | 120 → 68 | 7.72 → 10.24 |
| bosque_1 | 56 → 58 | 6.66 → 7.27 |
| cidadela_1 | 90 → 95 | 10.14 → 10.72 |
| picos_chefe | 75 → 79 | 11.57 → 11.13 |

A vila cai quase pela metade porque cada NPC virou uma malha só; em troca, os esqueletos de NPC custam CPU ali.
"Antes" = branch `claude/project-thread-khycj3`.

## Cenário esculpido (29/12/2026)
Mesma máquina, builds seguidos, qualidade média, 6 s por fase (SwiftShader, sem GPU; só serve para comparar):

| Fase | Draw calls antes → depois | CPU render() (ms) | Quadro (ms, rasterização por software) |
|---|---|---|---|
| vila | 70 → 58 | 10,67 → 10,92 | 168 → 179 |
| bosque_1 | 59 → 55 | 7,07 → 7,78 | 193 → 191 |
| cidadela_1 | 86 → 82 | 9,17 → 9,31 | 181 → 206 |

O fundo inteiro custa 4 draw calls (céu + 3 camadas). O pacote ganha cerca de 6 MB. As peças são descartadas ao trocar de fase.
"Antes" = commit `b836e9b`. Falta medir em Android real.
