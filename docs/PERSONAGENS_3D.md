# Personagens 3D (Tripo AI) — Lâminas de Kardavel

Registro da geração dos 29 inimigos da tabela de tamanhos com o Tripo AI e da integração no Babylon.js.
Atualizado em 29/12/2026 (ver "Rodada 3" no fim).

## Resumo

| Item | Resultado |
|---|---|
| Personagens na tabela | 29 |
| Gerados no Tripo | **29** (Smart Mesh Nexus v2, texturizados) |
| Exportados e no projeto | **29** GLB em `public/assets/characters/{normal,elite,subboss,boss}/` (servidos como `assets/characters/...`) |
| Formato | GLB (glTF 2.0) com `EXT_meshopt_compression` + `KHR_mesh_quantization`, texturas WebP (1024 px normais, 2048 px elites/chefes) |
| Tamanho total | **16,4 MB** (carregado por fase, só os inimigos dela) |
| Triângulos | 5,1k–6,6k (normais), 7,7k–10k (elites), 10,7k–13,4k (chefes) |
| Dimensões verificadas | 29/29 (altura exata da tabela; comprimento lateral ajustado, ver tabela) |
| Com esqueleto (rig) | **24** — 18 bípedes (78 ossos) + 4 quadrúpedes, 1 hexápode, 1 octópode |
| Com animações | **24** — 18 bípedes com 8 clipes (parado, andar, correr, pular, atacar, conjurar, dano, morte); 6 com o clipe de andar (único preset do Tripo para essas anatomias) |
| Integrados ao Babylon.js | 29/29 (fallback procedural automático se o GLB faltar ou falhar) |
| Sem rig | 5 sem esqueleto possível no Tripo (Musgoso, Lamentador, Turbilhão, Velador, Ysmaar): animação procedural |

## Direção de arte usada nos prompts
Todos os prompts terminam com o mesmo bloco de estilo (em `tools/tripo/characters.json`): RPG de ação de
fantasia estilizado, low poly de boa qualidade, texturas pintadas à mão com cores vivas, silhueta legível de
perfil, personagem único, sem base/chão/texto. Descrições e nomes são originais do jogo.

## Tabela por personagem

Altura medida = altura do arquivo (m). "Perfil" = comprimento visto de lado no arquivo → no jogo (o jogo
estica/encolhe só esse eixo, no máximo ±20–30%, para se aproximar da largura da tabela sem deformar o modelo).
O perfil foi medido nos modelos estáticos (rodada 1); nos que ganharam esqueleto a pose de bind (braços abertos) muda pouco esse valor.

| Personagem | Categoria | Arquivo | KB | Triângulos | Tabela L × A (m) | Altura medida | Perfil (m) arquivo → jogo | Rig / animação |
|---|---|---|---:|---:|---|---:|---|---|
| Musgoso | normal | `normal/musgoso.glb` | 303 | 6454 | 0.9 × 0.8 | 0.80 | 0.84 → 0.90 | estático + procedural |
| Escaravelho Rubi | normal | `normal/escaravelho.glb` | 283 | 6315 | 1.1 × 0.8 | 0.80 | 1.31 → 1.10 | esqueleto + andar (resto procedural) |
| Fada do Crepúsculo | normal | `normal/fada_sombria.glb` | 587 | 6095 | 0.8 × 0.9 | 0.90 | 0.40 → 0.52 | esqueleto + 8 clipes |
| Lobo de Cinzas | normal | `normal/lobo_cinza.glb` | 138 | 6308 | 1.4 × 0.9 | 0.90 | 1.51 → 1.40 | esqueleto + andar (resto procedural) |
| Diabrete de Brasa | normal | `normal/diabrete.glb` | 531 | 6146 | 0.9 × 1 | 1.00 | 0.97 → 0.90 | esqueleto + 8 clipes |
| Escorpião das Dunas | normal | `normal/escorpiao.glb` | 169 | 6071 | 1.7 × 1 | 1.00 | refeito na rodada 3 | estático + procedural |
| Cão do Abismo | normal | `normal/cao_infernal.glb` | 321 | 6616 | 1.5 × 1 | 1.00 | 1.75 → 1.50 | esqueleto + andar (resto procedural) |
| Javali Espinhento | normal | `normal/javali.glb` | 264 | 5361 | 1.5 × 1.1 | 1.10 | 1.57 → 1.50 | esqueleto + andar (resto procedural) |
| Fungo Cuspidor | normal | `normal/cogumelo.glb` | 560 | 5666 | 0.9 × 1.2 | 1.20 | 0.73 → 0.90 | esqueleto + 8 clipes |
| Ossada Rastejante | normal | `normal/ossada_menor.glb` | 542 | 5591 | 0.9 × 1.3 | 1.30 | refeito na rodada 3 | esqueleto + 8 clipes |
| Lamentador | normal | `normal/fantasma.glb` | 101 | 5506 | 1 × 1.4 | 1.40 | refeito na rodada 3 | estático + procedural |
| Carniçal | normal | `normal/carnical.glb` | 643 | 6038 | 1 × 1.8 | 1.80 | 1.17 → 1.00 | esqueleto + 8 clipes |
| Lanceiro | normal | `normal/esq_lanceiro.glb` | 553 | 5938 | 1 × 1.8 | 1.80 | refeito na rodada 3 | esqueleto + 8 clipes |
| Arqueiro | normal | `normal/esq_arqueiro.glb` | 668 | 5403 | 1 × 1.8 | 1.80 | 1.52 → 1.21 | esqueleto + 8 clipes |
| Embalsamado | normal | `normal/mumia.glb` | 570 | 5676 | 1 × 1.9 | 1.90 | refeito na rodada 3 | esqueleto + 8 clipes |
| Sacerdote | normal | `normal/sacerdote.glb` | 679 | 6260 | 1 × 1.9 | 1.90 | 0.74 → 0.96 | esqueleto + 8 clipes |
| Feiticeiro Rubro | normal | `normal/feiticeiro_rubro.glb` | 596 | 6107 | 1.1 × 2 | 2.00 | 1.63 → 1.30 | esqueleto + 8 clipes |
| Turbilhão Vivo | normal | `normal/elemental_vento.glb` | 157 | 5942 | 1.1 × 2 | 2.00 | refeito na rodada 3 | estático + procedural |
| Golem de Quartzo | normal | `normal/golem_cristal.glb` | 579 | 5722 | 1.6 × 2.2 | 2.20 | refeito na rodada 3 | esqueleto + 8 clipes |
| Grifo Trovejante | elite | `elite/grifo.glb` | 666 | 9273 | 2 × 1.8 | 1.80 | 2.27 → 2.00 | esqueleto + andar (resto procedural) |
| Urso-Musgo Ancião | elite | `elite/urso_musgo.glb` | 829 | 7756 | 2 × 2 | 2.00 | 1.24 → 1.61 | esqueleto + 8 clipes |
| Velador Espectral | elite | `elite/espectro_vela.glb` | 484 | 8527 | 1.2 × 2 | 2.00 | 1.70 → 1.36 | estático + procedural |
| Cavaleiro de Brasa | elite | `elite/cavaleiro_brasa.glb` | 710 | 9028 | 1.4 × 2.4 | 2.40 | 1.56 → 1.40 | esqueleto + 8 clipes |
| Colosso de Arenito | elite | `elite/colosso_areia.glb` | 933 | 10026 | 2.2 × 2.8 | 2.80 | 1.61 → 2.10 | esqueleto + 8 clipes |
| Nefer-Sa | boss | `boss/rainha_ataduras.glb` | 945 | 12020 | 2 × 3.2 | 3.20 | 1.46 → 1.90 | esqueleto + 8 clipes |
| Arauto de Ossovéu | boss | `boss/arauto_ossos.glb` | 1133 | 12309 | 2.2 × 3.4 | 3.40 | 3.22 → 2.57 | esqueleto + 8 clipes |
| Guardião das Raízes Tortas | subboss | `subboss/guardiao_raizes.glb` | 908 | 10714 | 2.6 × 3.6 | 3.60 | 2.48 → 2.60 | esqueleto + 8 clipes |
| Vharok | boss | `boss/rei_cinzas.glb` | 762 | 13352 | 2.6 × 3.8 | 3.80 | 3.31 → 2.64 | esqueleto + 8 clipes |
| Ysmaar | boss | `boss/devorador.glb` | 386 | 12208 | 3 × 4 | 4.00 | 4.65 (asas abertas, de frente) | estático + procedural |
Desvios de largura que ficaram (o limite de ajuste evita deformar o modelo):
- **Fada do Crepúsculo (0,52 m)**, **Golem de Quartzo (1,10 m)**, **Urso-Musgo (1,61 m)**, **Colosso (2,10 m)**,
  **Nefer-Sa (1,90 m)**: de perfil são mais estreitos que a tabela (a largura da tabela corresponde a vê-los de frente, com asas/braços abertos).
- **Escorpião (1,43 m)**: a cauda erguida ocupa altura; ficou mais curto que 1,7 m.
- **Feiticeiro (1,30 m)**, **Arqueiro (1,21 m)**, **Velador (1,36 m)**, **Arauto (2,57 m)**: cajado, arco, lanterna e foice passam da largura.

## Escala, orientação e colisão
- 1 unidade = 1 metro. `tools/tripo/process.mjs` envolve a cena num nó `<id>` com escala para a altura da tabela,
  pivô na base e centro em x/z; os metadados (`extras.kardavel`) registram id, nome, categoria e tamanho alvo.
- A frente de cada arquivo é corrigida pelo campo `yaw` do manifesto (`src/render/characters/modelManifest.ts`,
  gerado de `tools/tripo/report.json`). Conferido com a vitrine em 4 ângulos.
- **A hitbox não muda**: a simulação continua usando `w`/`h` de `src/data/enemies.ts`. O GLB é só visual.
  O teste e2e `chefe usa modelo GLB e mantém a hitbox` confere isso no chefe do bosque.

## Integração no Babylon.js
- `src/render/characters/glbModels.ts`: registra só o loader glTF, sob demanda (chunk separado; o JS principal continua em ~2,1 MB),
  carrega cada arquivo uma vez em `AssetContainer` e clona por inimigo (geometria e texturas compartilhadas).
  O decodificador meshopt vai junto do jogo (`public/vendor/meshopt_decoder.js`), sem CDN, para funcionar offline no APK.
- `src/render/characters/monsters.ts`: o inimigo nasce com o modelo procedural; quando o GLB fica pronto, troca o visual.
  Telegrafia, piscar de dano, aura de elite, virar 3/4, morte e transparência continuam funcionando.
  Modelos com esqueleto tocam o clipe do estado (o ataque segue a fase do golpe da simulação); modelos estáticos
  recebem movimento procedural (passo, flutuar, investida, recuo, respiração, achatamento da gosma).
- `src/render/gameRenderer.ts`: pré-carrega os GLB dos inimigos de cada fase (e das invocações dos chefes) e registra as malhas nas sombras.
- `?glb=0` na URL desliga os modelos (volta 100% procedural) para comparação.
- O deslocamento horizontal do quadril nas animações do Tripo ("root motion") é removido no pós-processamento: quem move o personagem é a simulação.
  Em quadrúpedes/insetos vale o primeiro osso do esqueleto.
- Nos modelos com esqueleto a escala do nó `<id>` é "assada" nos ossos, vértices e matrizes de bind, para não haver nó com escala acima do esqueleto.
- O rig do Tripo vira alguns bípedes em relação ao modelo estático. `tools/tripo/facing.mjs` mede a frente pelos ossos do quadril;
  Lanceiro (+63°), Cavaleiro (+26°), Diabrete (+17°) e Ossada (−14°) receberam correção de `yaw`.
- Quem só tem "andar" (Lobo, Cão, Javali, Grifo, Escaravelho, Escorpião) para no 1º quadro do clipe quando não está andando;
  ataque, dano e morte continuam procedurais.

## Testes
| Teste | Resultado |
|---|---|
| `npm run typecheck` | sem erros |
| `npm test` | 81/81 |
| `npm run build && npm run e2e` | 32/32 (inclui GLB do chefe + hitbox) |
| Vitrine `dev/models.html` (4 ângulos, `game=1`, estados parado/andar/atacar) | 29 modelos carregam sem erros de console |
| `npm run bench` | draw calls 83–150 (antes dos GLB: 238–342); CPU de `render()` 5–7 ms com os esqueletos animados (era 3–4 ms com modelos estáticos). Ver `docs/PERFORMANCE.md` |

## Rodada 2 (13/12/2026, créditos recarregados)
- Ysmaar gerado (12k faces) e integrado. Visto de frente: asas de 4,65 m; a altura é a da tabela (4 m).
- Rig bípede em 17 modelos e quadrúpede/hexápode/octópode em 6; 142 retargets de presets do Tripo
  (`idle, walk, run, jump, slash` — `shoot` no Arqueiro —, `cast_a_spell, hurt, defeat_02`).
- Não existe preset de defesa no Tripo: o estado de defesa usa o clipe parado + inclinação procedural.
- IDs de rig e de cada animação: `tools/tripo/ids.tsv` (linhas `rig2:` e `anim:`).

## Herói Guerreiro (14/12/2026)

- Modelo enviado pelo Wendel (GLB do Tripo Studio dele, 5.002 triângulos, sem esqueleto). Importado na conta
  conectada, esqueleto bípede do Tripo (78 ossos), exportado e processado (`heroi_guerreiro`, 1,8 m, textura WebP 1024,
  141 KB) em `public/assets/characters/hero/heroi_guerreiro.glb`.
- **Só o visual mudou.** Os movimentos continuam os procedurais de `humanoid.ts` (nenhum clipe do Tripo é usado):
  `src/render/characters/heroSkin.ts` copia a cada quadro a rotação de 16 ossos procedurais para os ossos equivalentes
  do esqueleto do GLB (retarget em tempo real). As juntas do rig procedural são movidas para coincidir com as do modelo,
  então pés ficam no chão e a arma/escudo seguem na mão do modelo novo.
- Arma e escudo equipados continuam aparecendo; as demais peças vestidas (capacete, armadura, luvas, botas, anel,
  amuleto) e o corpo procedural ficam ocultos enquanto o GLB está ativo. Hitbox, estados e lógica da classe não mudam.
- Outras classes e NPCs continuam com o boneco procedural (`HERO_MODELS` em `humanoid.ts`). `?glb=0` volta ao boneco antigo.
- Limitação visual conhecida: a cabeça/cabelo grandes do modelo podem cobrir a espada quando o golpe a leva para trás da cabeça.

## Rodada 3 (29/12/2026, agente designer)
- Novos: Mago, Arqueiro, Assassino e os 7 NPCs (pastas `hero/` e `npc/`), todos com `heroSkin.ts` (movimentos procedurais mantidos).
- Refeitos: 7 inimigos (motivos em `docs/DIRECAO_DE_ARTE.md`). Total: 40 modelos, 18 MB.
- `yaw` do Guerreiro corrigido: ele andava para um lado olhando para outro. Os braços dos heróis são alinhados ao repouso procedural.
- `process.mjs --hold R`: prende a arma comprida ao osso da mão e mantém o braço na pose esculpida fora do ataque (usado no Lanceiro).
- Escorpião sem esqueleto: o rig octópode deformava a cauda.
- IDs: linhas `v2:`, `v2rig:` e `v2anim:` de `tools/tripo/ids.tsv` (gen dos heróis/NPCs não listado; vale o id do modelo rigado).

## Como refazer um modelo
1. Exportar do Tripo (GLB, com as animações na ordem desejada) e baixar: `tools/tripo/fetch.sh <id> '<url>'`.
2. `node tools/tripo/process.mjs <id> /tmp/tripo/raw/<id>.glb --anims idle,walk,run,jump,attack,cast,hurt,death` (ou `--anims walk`).
3. `node tools/tripo/manifest.mjs` e conferir em `dev/models.html?ids=<id>&turn=1` e `&game=1&state=walk`.

IDs de tarefas e modelos do Tripo: `tools/tripo/ids.tsv`. Versões anteriores dos GLB ficam no histórico do git
(o `process.mjs` também copia a anterior para `assets-archive/`, pasta local ignorada pelo git).
