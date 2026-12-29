# Caça aos bugs — 28/12/2026

Feito pelo agente de `.claude/agents/caca-bugs.md` sobre o commit `8dd859a`. Cada item da tabela tem uma causa
encontrada no código. Os testes ficam em `tests/unit/regressao.test.ts` (U) e `tests/e2e/regressao.mjs` (N, no
navegador); rodados no código original, 22 dos 23 primeiros testes U e 8 das 12 verificações N falhavam.
"—" na coluna Teste quer dizer corrigido por leitura do código, sem teste próprio.

## Corrigidos

| Prioridade | O que o jogador via | Causa | Arquivo | Teste |
|---|---|---|---|---|
| Crítica | Sair para o título e abrir outro espaço gravava o herói antigo por cima; save apagado voltava | o jogo anterior continuava vivo após sair | `src/main.ts` | N |
| Crítica | Save incompleto ou com valor inválido não abria; o ilegível aparecia como vazio e seria sobrescrito | migração só completava 3 campos | `src/sim/game.ts` | U |
| Alta | Compra recusada por falta de espaço entregava parte dos itens de graça; coleta duplicava itens | entrada parcial na pilha antes de recusar | `src/sim/items.ts` | U |
| Alta | Missão de coleta pagava mesmo depois de gastar o material na forja | missão não reconferia o inventário | `src/sim/quests.ts`, `game.ts` | U |
| Alta | Inimigos (até um elite) nasciam sobre o abismo e morriam sozinhos em 8 fases | posição não considerava a lacuna | `src/sim/levelgen.ts` | U |
| Alta | Investida de inimigo morto ou interrompido continuava ferindo; chuva de chefe morto também | golpe não verificava o dono | `src/sim/world.ts`, `ai.ts` | U |
| Alta | Inimigo teleportava para dentro do abismo | destino sem conferir o chão | `src/sim/ai.ts` | U |
| Alta | Com Shift (defesa) segurado, as teclas 1–4 falhavam ou ficavam presas | leitura pelo caractere, que muda com Shift | `src/ui/input.ts` | N |
| Alta | Título cortado no topo em celular deitado, com dica de teclado | centralização com conteúdo maior que a tela | `src/style.css`, `main.ts` | N |
| Média | Parede quebrada reaparecia ao trocar a qualidade | cenário recriado sem o estado da fase | `src/render/gameRenderer.ts` | N |
| Média | Trocar a qualidade deixava o renderizador antigo preso à janela | ouvinte de redimensionamento não removido | `src/render/gameRenderer.ts` | N |
| Média | Trocar a qualidade durante o carregamento podia reaproveitar modelos destruídos | cache sobrevivia à cena | `src/render/characters/glbModels.ts` | — |
| Média | Item raro, épico ou lendário vinha com menos atributos que o prometido | afixo repetido era descartado | `src/sim/items.ts` | U |
| Média | Morrer com efeito ativo podia deixar vida no morto; morto usava poção e pergaminho e fugia da penalidade | faltava conferir a morte | `src/sim/game.ts` | U |
| Média | Efeito renovado mais forte só valia depois | mudança detectada só pela quantidade de efeitos | `src/sim/game.ts` | U |
| Média | Ataque em área mirando jogador sobre o abismo ia para altura infinita | sem chão, a altura era `-Infinity` | `src/sim/ai.ts` | U |
| Média | Jogador que saísse por baixo do mapa ficava caindo | sem retorno fora do mapa | `src/sim/world.ts` | — |
| Baixa | Botão segurado na troca de fase disparava a ação de novo | entrada anterior era zerada | `src/sim/game.ts` | U |
| Baixa | Voador em patrulha saía da altura; inimigo longe de casa tremia no lugar | altura sem alvo; direção invertida a cada quadro | `src/sim/ai.ts` | U |
| Baixa | Poção, antídoto ou pergaminho gastos sem efeito | uso não verificava se havia o que fazer | `src/sim/game.ts` | U |
| Baixa | Baús flutuando ou afundados até 0,33 em 6 fases | altura fixa em vez da altura da plataforma | `src/sim/levelgen.ts` | — |
| Baixa | Botão de toque ficava aceso e o analógico podia ficar preso ao perder o foco | estado não era limpo | `src/ui/input.ts` | — |

## Desempenho

- Animações de inimigos fora da tela agora pausam. Depois de percorrer a bosque_1 inteira e voltar ao começo:
  de 16–17 animações tocando para 3; CPU por quadro (mediana, 2 medições de cada) de 2,6–2,9 ms para 2,2–2,5 ms.
- No `npm run bench` (qualidade baixa, inimigos juntados ao redor do jogador) **não há ganho**: 5,8–8,0 ms antes,
  5,8–8,1 ms depois, diferença dentro do ruído.
- Tudo medido com GPU emulada (SwiftShader). Os FPS de lá não representam um celular.

## Verificado e sem defeito

- As fases vão da entrada à saída com um robô que só anda e pula (Guerreiro, invulnerável, chefe removido).
  Isso prova que o caminho existe, não que a dificuldade está boa.
- 4 classes × todas as fases com comandos aleatórios, sem valores inválidos na simulação.
- Trocar de fase várias vezes não acumula objetos na cena; perda de contexto WebGL se recupera; Enter não reabre a pausa.

## Testes que falhavam de vez em quando (defeito do teste, não do jogo)

- **Travessia das fases** (parava na picos_2 em 7 a 11 de cada 150 tentativas): o robô nunca ataca e tinha a vida
  recarregada, então arrastava cerca de 20 inimigos até o muro de 4 m da sala secreta e levava golpe a cada pulo.
  Um robô que luta terminou a fase em 80 de 80. O teste agora deixa o jogador invulnerável, porque só verifica o
  caminho; passou 40 vezes seguidas.
- **"Move para a direita" do `npm run e2e`**: segurava a tecla por tempo de relógio, e em máquina lenta o jogo simula
  menos que isso (limite de passos por quadro). Com a CPU sobrecarregada falhava nas 3 rodadas; medido em tempo de
  jogo, passou nas 3. É a causa provável do 31/32 de 28/12, mas a saída daquela rodada não foi guardada para confirmar.

## Em aberto

- Nada foi testado em Android real.

## Decisões de design (não alteradas)

- A recarga das habilidades zera ao trocar de fase ou morrer.
- Itens de missão não podem ser descartados.
- Sair para o título estando morto evita a perda de 10% do ouro.
- O baú do chefe pode ser aberto durante a luta.
- O efeito "fúria" do chefe não muda os atributos dele.
