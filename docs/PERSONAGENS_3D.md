# Personagens 3D (Tripo AI) — Lâminas de Kardavel

Registro da geração dos 29 inimigos da tabela de tamanhos com o Tripo AI e da integração no Babylon.js.
Atualizado em 13/12/2026.

## Resumo

| Item | Resultado |
|---|---|
| Personagens na tabela | 29 |
| Gerados no Tripo | **28** (Smart Mesh Nexus v2, texturizados) |
| Exportados e no projeto | **28** GLB em `public/assets/characters/{normal,elite,subboss,boss}/` (servidos como `assets/characters/...`) |
| Formato | GLB (glTF 2.0) com `EXT_meshopt_compression` + `KHR_mesh_quantization`, texturas WebP (1024 px normais, 2048 px elites/chefes) |
| Tamanho total | **9,1 MB** (média 330 KB; maior: Arauto 699 KB) |
| Triângulos | 5,1k–6,6k (normais), 7,7k–10k (elites), 10,7k–13,4k (chefes) |
| Dimensões verificadas | 28/28 (altura exata da tabela; comprimento lateral ajustado, ver tabela) |
| Com esqueleto (rig) | 1 — Carniçal (rig bípede do Tripo, 78 ossos) |
| Com animações | 1 — Carniçal: parado, andar, correr, pular, atacar, conjurar, dano, morte |
| Integrados ao Babylon.js | 28/28 (fallback procedural automático se o GLB faltar ou falhar) |
| Pendentes | Ysmaar (não gerado) e rig/animações dos outros 27 — créditos do Tripo esgotaram em 13/12/2026 00:31 UTC |

## Direção de arte usada nos prompts
Todos os prompts terminam com o mesmo bloco de estilo (em `tools/tripo/characters.json`): RPG de ação de
fantasia estilizado, low poly de boa qualidade, texturas pintadas à mão com cores vivas, silhueta legível de
perfil, personagem único, sem base/chão/texto. Descrições e nomes são originais do jogo.

## Tabela por personagem

Altura medida = altura do arquivo (m). "Perfil" = comprimento visto de lado no arquivo → no jogo (o jogo
estica/encolhe só esse eixo, no máximo ±20–30%, para se aproximar da largura da tabela sem deformar o modelo).

| Personagem | Categoria | Arquivo | KB | Triângulos | Tabela L × A (m) | Altura medida | Perfil (m) arquivo → jogo | Rig / animação |
|---|---|---|---:|---:|---|---:|---|---|
| Musgoso | normal | `normal/musgoso.glb` | 303 | 6454 | 0.9 × 0.8 | 0.80 | 0.84 → 0.90 | estático + procedural |
| Escaravelho Rubi | normal | `normal/escaravelho.glb` | 229 | 6315 | 1.1 × 0.8 | 0.80 | 1.31 → 1.10 | estático + procedural |
| Fada do Crepúsculo | normal | `normal/fada_sombria.glb` | 191 | 6095 | 0.8 × 0.9 | 0.90 | 0.40 → 0.52 | estático + procedural |
| Lobo de Cinzas | normal | `normal/lobo_cinza.glb` | 108 | 6308 | 1.4 × 0.9 | 0.90 | 1.51 → 1.40 | estático + procedural |
| Diabrete de Brasa | normal | `normal/diabrete.glb` | 147 | 6146 | 0.9 × 1 | 1.00 | 0.97 → 0.90 | estático + procedural |
| Escorpião das Dunas | normal | `normal/escorpiao.glb` | 302 | 6338 | 1.7 × 1 | 1.00 | 1.10 → 1.43 | estático + procedural |
| Cão do Abismo | normal | `normal/cao_infernal.glb` | 263 | 6616 | 1.5 × 1 | 1.00 | 1.75 → 1.50 | estático + procedural |
| Javali Espinhento | normal | `normal/javali.glb` | 214 | 5361 | 1.5 × 1.1 | 1.10 | 1.57 → 1.50 | estático + procedural |
| Fungo Cuspidor | normal | `normal/cogumelo.glb` | 170 | 5666 | 0.9 × 1.2 | 1.20 | 0.73 → 0.90 | estático + procedural |
| Ossada Rastejante | normal | `normal/ossada_menor.glb` | 286 | 6486 | 0.9 × 1.3 | 1.30 | 1.58 → 1.27 | estático + procedural |
| Lamentador | normal | `normal/fantasma.glb` | 211 | 5148 | 1 × 1.4 | 1.40 | 0.96 → 1.00 | estático + procedural |
| Carniçal | normal | `normal/carnical.glb` | 642 | 6038 | 1 × 1.8 | 1.80 | 1.17 → 1.00 | esqueleto + 8 clipes |
| Lanceiro | normal | `normal/esq_lanceiro.glb` | 295 | 6406 | 1 × 1.8 | 1.80 | 1.31 → 1.05 | estático + procedural |
| Arqueiro | normal | `normal/esq_arqueiro.glb` | 259 | 5403 | 1 × 1.8 | 1.80 | 1.52 → 1.21 | estático + procedural |
| Embalsamado | normal | `normal/mumia.glb` | 296 | 6380 | 1 × 1.9 | 1.90 | 0.77 → 1.00 | estático + procedural |
| Sacerdote | normal | `normal/sacerdote.glb` | 275 | 6260 | 1 × 1.9 | 1.90 | 0.74 → 0.96 | estático + procedural |
| Feiticeiro Rubro | normal | `normal/feiticeiro_rubro.glb` | 200 | 6107 | 1.1 × 2 | 2.00 | 1.63 → 1.30 | estático + procedural |
| Turbilhão Vivo | normal | `normal/elemental_vento.glb` | 292 | 6613 | 1.1 × 2 | 2.00 | 1.03 → 1.10 | estático + procedural |
| Golem de Quartzo | normal | `normal/golem_cristal.glb` | 148 | 6082 | 1.6 × 2.2 | 2.20 | 0.85 → 1.10 | estático + procedural |
| Grifo Trovejante | elite | `elite/grifo.glb` | 594 | 9273 | 2 × 1.8 | 1.80 | 2.27 → 2.00 | estático + procedural |
| Urso-Musgo Ancião | elite | `elite/urso_musgo.glb` | 427 | 7756 | 2 × 2 | 2.00 | 1.24 → 1.61 | estático + procedural |
| Velador Espectral | elite | `elite/espectro_vela.glb` | 484 | 8527 | 1.2 × 2 | 2.00 | 1.70 → 1.36 | estático + procedural |
| Cavaleiro de Brasa | elite | `elite/cavaleiro_brasa.glb` | 320 | 9028 | 1.4 × 2.4 | 2.40 | 1.56 → 1.40 | estático + procedural |
| Colosso de Arenito | elite | `elite/colosso_areia.glb` | 510 | 10026 | 2.2 × 2.8 | 2.80 | 1.61 → 2.10 | estático + procedural |
| Nefer-Sa | boss | `boss/rainha_ataduras.glb` | 535 | 12020 | 2 × 3.2 | 3.20 | 1.46 → 1.90 | estático + procedural |
| Arauto de Ossovéu | boss | `boss/arauto_ossos.glb` | 699 | 12309 | 2.2 × 3.4 | 3.40 | 3.22 → 2.57 | estático + procedural |
| Guardião das Raízes Tortas | subboss | `subboss/guardiao_raizes.glb` | 505 | 10714 | 2.6 × 3.6 | 3.60 | 2.48 → 2.60 | estático + procedural |
| Vharok | boss | `boss/rei_cinzas.glb` | 368 | 13352 | 2.6 × 3.8 | 3.80 | 3.31 → 2.64 | estático + procedural |
| Ysmaar | boss | — | — | — | 3 × 4 | — | — | **pendente** (créditos do Tripo esgotados) |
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

## Testes
| Teste | Resultado |
|---|---|
| `npm run typecheck` | sem erros |
| `npm test` | 81/81 |
| `npm run build && npm run e2e` | 32/32 (inclui GLB do chefe + hitbox) |
| Vitrine `dev/models.html` (4 ângulos e modo `game=1`) | 28 modelos carregam sem erros de console |
| `npm run bench` | ver `docs/PERFORMANCE.md` (draw calls caíram de 238–342 para 83–151) |

## Como continuar quando houver créditos
1. Ysmaar: gerar com o prompt de `tools/tripo/characters.json` (face_limit 12000), exportar GLB (2048) e rodar
   `tools/tripo/fetch.sh devorador '<url>'` + `node tools/tripo/process.mjs devorador /tmp/tripo/raw/devorador.glb` + `node tools/tripo/manifest.mjs`.
2. Rig dos bípedes (Lanceiro, Arqueiro, Embalsamado, Sacerdote, Feiticeiro, Diabrete, Golem, Urso, Cavaleiro, Colosso, Nefer-Sa,
   Arauto, Guardião, Vharok, Fada, Fungo): `tripo_rig_model` (biped) + retarget dos presets `idle, walk, run, jump, slash,
   cast_a_spell, hurt, defeat_02`, exportar com as animações nessa ordem e processar com
   `--anims idle,walk,run,jump,attack,cast,hurt,death`.
3. Quadrúpedes (Lobo, Cão, Javali, Grifo), Escaravelho (hexápode) e Escorpião (octópode): o Tripo só oferece o preset `walk`.
   Os demais estados seguem procedurais.
4. Sem rig no Tripo (Musgoso, Lamentador, Turbilhão, Velador, Ysmaar): continuam com animação procedural por transformação.
5. Defesa: não há preset de defesa no Tripo; usa o clipe parado + inclinação procedural.

IDs de tarefas e modelos do Tripo: `tools/tripo/ids.tsv`. Cada versão gerada fica na conta do Tripo; se um GLB do
projeto for substituído, o anterior é copiado para `assets-archive/characters/<id>/` pelo `process.mjs`.
