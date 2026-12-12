# Inventário técnico do APK de referência

APK analisado: pacote Android `1.0.3` enviado pelo Wendel como **referência técnica apenas**.
Nenhum asset, texto, código, nome ou marca do APK foi copiado para este jogo. Este documento
registra somente **metadados** (caminho, formato, tamanho, estrutura de cabeçalho).

- Tabela completa, um arquivo por linha: [`arquivos.csv`](arquivos.csv) — colunas: caminho, formato,
  tamanho, categoria, função (inferida), dependências (inferidas), estado da análise, possibilidade
  de conversão e detalhes técnicos (dimensões, canais/taxa/duração, estrutura de tabela etc.).
- Ferramentas (reexecutáveis): [`tools/apk_inventario.py`](../../tools/apk_inventario.py) gera o JSON
  a partir do APK extraído; [`tools/inventario_docs.py`](../../tools/inventario_docs.py) gera o CSV e o resumo.

## Critérios de estado

| Estado | Significado |
|---|---|
| **interpretado** | Formato decodificado e estrutura validada por verificação objetiva (ex.: tamanho calculado = tamanho real, cabeçalho Vorbis lido, dimensões PNG lidas). |
| **parcial** | Contêiner ou cabeçalho decodificado, mas o conteúdo interno não foi totalmente entendido. |
| **identificado** | Só o tipo foi reconhecido; conteúdo não examinado a fundo. |
| **não interpretado** | Formato proprietário sem estrutura reconhecida; nada é afirmado sobre o conteúdo. |

Nenhum arquivo foi considerado analisado apenas por ter o nome listado: todos os 1.609 tiveram os
bytes lidos, assinatura (magic) registrada e SHA-1 calculado.

## Resumo por formato e estado

Total: **1609 arquivos**, 15.3 MiB. parcial: 921, nao_interpretado: 459, interpretado: 228, identificado: 1.

| Estado | Formato | Categoria | Arquivos | Tamanho total |
|---|---|---|---:|---:|
| interpretado | .ogg | audio Ogg Vorbis | 84 | 6,520.2 KiB |
| interpretado | .zt1 | dados/script compactado (zlib) | 65 | 104.9 KiB |
| interpretado | .png | imagem PNG | 56 | 1,275.5 KiB |
| interpretado | .html | pagina HTML | 16 | 107.6 KiB |
| interpretado | .zip | arquivo ZIP | 2 | 174.6 KiB |
| interpretado | .gif | imagem GIF | 1 | 8.7 KiB |
| interpretado | .bmp | imagem BMP | 1 | 47.8 KiB |
| interpretado | .RSA | assinatura | 1 | 1.0 KiB |
| interpretado | .SF | assinatura | 1 | 120.5 KiB |
| interpretado | .MF | manifesto de assinatura | 1 | 120.5 KiB |
| parcial | .zt1 | dados/script compactado (zlib) | 533 | 366.7 KiB |
| parcial | .pzx | pacote de sprites/imagens (proprietario) | 326 | 3,205.5 KiB |
| parcial | .pzf | quadros/frames (proprietario) | 31 | 43.4 KiB |
| parcial | .xml | XML Android (binario AXML) | 16 | 34.3 KiB |
| parcial | .pza | animacao (proprietario) | 11 | 5.0 KiB |
| parcial | .so | biblioteca nativa ELF ARM | 2 | 1,418.8 KiB |
| parcial | .dex | bytecode Dalvik | 1 | 1,378.4 KiB |
| parcial | .arsc | tabela de recursos Android | 1 | 20.3 KiB |
| identificado | .gestures | biblioteca de gestos Android | 1 | 2.9 KiB |
| nao_interpretado | .mpl | paleta/variante de sprite (proprietario) | 222 | 60.5 KiB |
| nao_interpretado | .pzd | dados de mapa/sprite (proprietario) | 171 | 514.8 KiB |
| nao_interpretado | .ptc | definicao de particula (proprietario) | 59 | 3.0 KiB |
| nao_interpretado | .ft2 | fonte bitmap (proprietario) | 6 | 115.6 KiB |
| nao_interpretado | .gse | desconhecido (cabecalho GSE) | 1 | 2.4 KiB |

## O que foi decodificado (interpretado)

- **`.zt1` (contêiner)**: `[u32 tamanho compactado][u32 tamanho descompactado]` + fluxo zlib. Verificado
  em todos os 598 arquivos (o tamanho declarado confere após descompactar).
- **GXL (dentro do zt1, 65 arquivos `Xls*`)**: tabela binária — `"GXL"`, versão, `u16` bytes por linha,
  `u16` colunas, `u16` linhas, 1 byte de tipo por coluna, depois linhas de largura fixa. Validação:
  `10 + colunas + bytes_por_linha × linhas` = tamanho real em **65/65** tabelas. Os nomes indicam
  balanceamento, chefes, ações do personagem, minimapa e tremor de câmera; `XlsPCAction` tem três
  variantes, o que indica **três classes jogáveis** no jogo de referência. Os valores **não** foram usados:
  todo o balanceamento deste jogo foi criado do zero.
- **GST (24 arquivos `Str*`)**: tabelas de strings com contagem `u16` no cabeçalho (há versão em inglês em
  `assets/data/Eng`). Textos não foram reproduzidos.
- **`.ogg`**: 84 arquivos Ogg Vorbis, 44,1 kHz, ~276 s no total (o maior tem ~24,8 s). Decodificáveis, mas
  protegidos: a trilha e os efeitos deste jogo são **sintetizados proceduralmente** (`src/audio`).
- **`.png/.gif/.bmp/.html`**: imagens e páginas de interface Android e de SDKs de terceiros (anúncios,
  loja, autenticação, ajuda). Fora do escopo do jogo e não reutilizadas.
- **META-INF**: assinatura JAR padrão (MANIFEST.MF, CERT.SF, CERT.RSA).

## Parcialmente compreendidos

- **`.zt1` sem GXL/GST (509)**: descompactam corretamente, mas o formato interno (assinatura `01000000`
  nos mapas) não foi decodificado. Pela pasta: 139 mapas (`assets/map`), 268 scripts de missão,
  74 scripts de mapa, 24 scripts de chamada. A função é **inferida pelo caminho**, não confirmada.
- **`.pzx` (326)**: cabeçalho `PZX\x01` reconhecido; dados internos (sprites) em formato proprietário.
- **`.pza` (11) / `.pzf` (31)**: animação e quadros proprietários; apenas cabeçalho reconhecido.
- **`libgameDSO.so`** (ELF32 ARM, ~1,4 MB): contém a lógica do jogo, renderiza com OpenGL ES 1.x
  (`libGLESv1_CM`). Não foi desmontado nem copiado.
- **`libARMPlugin.so`**: biblioteca nativa auxiliar (ELF ARM), função não determinada.
- **`classes.dex`**: atividade Android e SDKs de terceiros (estatística, ofertas, plataforma da editora).
- **`AndroidManifest.xml` e 15 XML de layout (AXML binário)**, **`resources.arsc`**: estruturas Android
  compiladas; do manifesto foram lidos pacote, versão e permissões (internet, vibração, cobrança).

## Não interpretados

`.mpl` (222, aparentam paletas/variações por estarem pareados com `.pzd`/`.pzx` de mesmo nome),
`.pzd` (171, partes de equipamento em `assets/pc/{weapon,weapon2,head,armor}/{0,1,2}` — a divisão
em 3 subpastas reforça as 3 classes), `.ptc` (59, partículas), `.ft2` (6 fontes bitmap),
`certi_ex.gse` (1, cabeçalho `GSE`). Nada é afirmado sobre o conteúdo além do que está acima.

## Sistemas do jogo de referência × este projeto

| Sistema observado no APK (por estrutura/nome) | Neste projeto (implementação original) |
|---|---|
| 3 classes (variantes de `XlsPCAction`, pastas `pc/*/0..2`) | 4 classes: Guerreiro, Mago, Arqueiro, Assassino (`src/data/classes.ts`) |
| Equipamento visual por partes (arma, arma 2, cabeça, armadura) | Equipamento modular em rigs 3D (`src/render/characters/equipment.ts`) |
| Mapas + scripts de mapa/missão | Gerador procedural determinístico de fases (`src/sim/levelgen.ts`) + 15 missões |
| Tabelas de chefes e balanceamento | 30 inimigos, 5 chefes com 2–4 fases (`src/data/enemies.ts`) |
| Minimapa | Minimapa em canvas no HUD (`src/ui/hud.ts`) |
| Tremor de câmera | Shake por evento (`src/render/gameRenderer.ts`) |
| Partículas (`.ptc`) | Sistema de efeitos próprio (`src/render/fx`) |
| Música/efeitos OGG | Áudio procedural Web Audio (`src/audio`, 59 SFX, 9 faixas) |

## Limitações técnicas

1. Formatos PZX/PZA/PZF/PZD/MPL/PTC/FT2/GSE são proprietários e sem documentação pública; decodificá-los
   exigiria engenharia reversa do binário nativo, o que **não** foi feito (e não é necessário, pois
   nenhum asset será reutilizado).
2. O formato interno dos mapas e scripts zt1 não foi decodificado; as funções listadas são inferidas pelo caminho.
3. A lógica de `libgameDSO.so` não foi analisada por desmontagem.
4. Os valores das tabelas GXL e os textos GST foram lidos só para validar a estrutura; não foram usados.
