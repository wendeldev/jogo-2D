"""Gera docs/inventario/arquivos.csv e o resumo de docs/inventario/INVENTARIO_APK.md
a partir do JSON produzido por tools/apk_inventario.py (somente metadados; nenhum asset é copiado).
Uso: python3 tools/inventario_docs.py inv.json docs/inventario
"""
import sys, json, csv, collections, os

inv = json.load(open(sys.argv[1])); out = sys.argv[2]

# Função e dependências: INFERIDAS da pasta/formato (marcadas como inferência; não confirmadas por execução).
def funcao(x):
    p = x['caminho']; e = x['ext']; i = x.get('info') or {}
    nome = p.split('/')[-1]
    if e == 'zt1':
        if i.get('tabela') == 'GXL': return 'tabela numérica de dados do jogo (balanceamento/config.)', 'lida por libgameDSO.so'
        if i.get('tabela', '').startswith('GST'): return 'tabela de textos (strings localizadas)', 'lida por libgameDSO.so'
        if p.startswith('assets/map/'): return 'dados de mapa (layout de fase, inferido pela pasta)', 'pzx/pzd de cenário; libgameDSO.so'
        if p.startswith('assets/script/quest'): return 'script de missão (inferido pela pasta)', 'tabelas Str*; libgameDSO.so'
        if p.startswith('assets/script/map'): return 'script de eventos de mapa (inferido pela pasta)', 'assets/map/*.zt1; libgameDSO.so'
        if p.startswith('assets/script/call'): return 'script chamado por eventos (inferido pela pasta)', 'libgameDSO.so'
        return 'dados compactados de uso não determinado', 'libgameDSO.so (provável)'
    if e == 'pzx':
        pasta = p.split('/')[1] if p.count('/') >= 2 else ''
        alvo = {'char': 'personagens/inimigos', 'obj': 'objetos de cenário', 'projectile': 'projéteis', 'dynamic': 'objetos dinâmicos',
                'face': 'retratos de diálogo', 'com': 'elementos comuns de interface', 'pc': 'partes do personagem jogável'}.get(pasta, 'interface/efeitos')
        return f'pacote de sprites: {alvo} (inferido pela pasta)', 'mpl (paletas), pza/pzf (animação), libgameDSO.so'
    if e == 'mpl': return 'paleta/variação de cor de sprite (inferido: pares com pzx/pzd de mesmo nome)', 'pzx/pzd correspondente'
    if e == 'pzd': return 'partes de equipamento/sprite do personagem (inferido pela pasta assets/pc)', 'mpl de mesmo nome'
    if e in ('pza', 'pzf'): return 'animação/quadros de sprite (inferido pela extensão)', 'pzx correspondente'
    if e == 'ptc': return 'definição de efeito de partícula (inferido pela pasta)', 'assets/ptcimg.pzx'
    if e == 'ft2': return 'fonte bitmap (inferido pelo nome)', 'libgameDSO.so'
    if e == 'gse': return 'não determinada', '—'
    if e == 'ogg': return 'música ou efeito sonoro (decodificável; conteúdo protegido)', 'res/raw; tocado via Java/nativo'
    if e in ('png', 'gif', 'bmp'): return 'imagem de interface Android/SDKs (inferido pelo nome)', 'res/layout*.xml'
    if e == 'html': return 'página de ajuda/termos exibida em WebView', 'res/layout webview'
    if e == 'xml': return 'manifesto ou layout/recurso Android compilado', 'resources.arsc'
    if e == 'so': return 'código nativo (lógica do jogo ou plugin)', 'libGLESv1_CM, libc, JNI (classes.dex)'
    if e == 'dex': return 'código Java/Dalvik: atividade, SDKs de anúncios/estatística/pagamento', 'libgameDSO.so via JNI'
    if e == 'arsc': return 'tabela de recursos Android compilados', 'res/**'
    if e == 'zip': return 'arquivo compactado auxiliar de SDK', '—'
    if e == 'gestures': return 'biblioteca de gestos Android', '—'
    if e in ('SF', 'RSA', 'MF'): return 'assinatura do APK', 'todos os arquivos'
    return 'não determinada', '—'

def conversao(x):
    e = x['ext']
    if e == 'zt1' and (x.get('info') or {}).get('tabela'): return 'sim (estrutura); conteúdo não reutilizado — dados protegidos'
    if e == 'zt1': return 'parcial: descompacta; formato interno não decodificado'
    if e == 'ogg': return 'tecnicamente sim; NÃO reutilizado (áudio protegido) — trilhas originais procedurais criadas'
    if e in ('png', 'gif', 'bmp', 'html'): return 'tecnicamente sim; NÃO reutilizado (material de terceiros)'
    if e in ('pzx', 'pza', 'pzf'): return 'não: formato proprietário só com cabeçalho identificado'
    if e in ('mpl', 'pzd', 'ptc', 'ft2', 'gse'): return 'não: formato proprietário não interpretado'
    if e in ('so', 'dex'): return 'não aplicável (código proprietário; não copiado)'
    return 'não aplicável'

def detalhe(x):
    i = x.get('info') or {}
    if not i: return f"magic={x.get('magic','')}"
    return '; '.join(f'{k}={v}' for k, v in i.items())

os.makedirs(out, exist_ok=True)
with open(f'{out}/arquivos.csv', 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['caminho', 'formato', 'tamanho_bytes', 'categoria', 'funcao_inferida', 'dependencias_inferidas', 'estado_analise', 'conversao', 'detalhes_tecnicos'])
    for x in sorted(inv, key=lambda x: x['caminho']):
        fn, dep = funcao(x)
        w.writerow([x['caminho'], x['ext'], x['tamanho'], x['categoria'], fn, dep, x['estado'], conversao(x), detalhe(x)])

# resumo markdown (tabelas agregadas por formato e estado)
por = collections.defaultdict(lambda: [0, 0])
for x in inv: k = (x['estado'], x['ext'], x['categoria']); por[k][0] += 1; por[k][1] += x['tamanho']
est = collections.Counter(x['estado'] for x in inv)
linhas = ['| Estado | Formato | Categoria | Arquivos | Tamanho total |', '|---|---|---|---:|---:|']
ordem = {'interpretado': 0, 'parcial': 1, 'identificado': 2, 'nao_interpretado': 3}
for (e, ext, cat), (n, t) in sorted(por.items(), key=lambda kv: (ordem.get(kv[0][0], 9), -kv[1][0])):
    linhas.append(f'| {e} | .{ext} | {cat} | {n} | {t/1024:,.1f} KiB |')
open(f'{out}/resumo_gerado.md', 'w').write(
    f"<!-- gerado por tools/inventario_docs.py; não editar à mão -->\n\nTotal: **{len(inv)} arquivos**, {sum(x['tamanho'] for x in inv)/1048576:,.1f} MiB. "
    + ', '.join(f'{k}: {v}' for k, v in est.most_common()) + '.\n\n' + '\n'.join(linhas) + '\n')
print('ok', len(inv))
