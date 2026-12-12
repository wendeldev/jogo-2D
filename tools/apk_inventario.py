# Gera inventario tecnico (somente metadados) de um APK extraido.
import sys,os,zlib,struct,json,collections,hashlib,re
root=sys.argv[1]; out=sys.argv[2]
def rd(p): return open(p,'rb').read()
CAT={'zt1':'dados/script compactado (zlib)','pzx':'pacote de sprites/imagens (proprietario)','mpl':'paleta/variante de sprite (proprietario)','pzd':'dados de mapa/sprite (proprietario)','pza':'animacao (proprietario)','pzf':'quadros/frames (proprietario)','ptc':'definicao de particula (proprietario)','ogg':'audio Ogg Vorbis','png':'imagem PNG','xml':'XML Android (binario AXML)','html':'pagina HTML','ft2':'fonte bitmap (proprietario)','zip':'arquivo ZIP','so':'biblioteca nativa ELF ARM','dex':'bytecode Dalvik','gse':'desconhecido (cabecalho GSE)','gif':'imagem GIF','bmp':'imagem BMP','arsc':'tabela de recursos Android','gestures':'biblioteca de gestos Android','SF':'assinatura','RSA':'assinatura','MF':'manifesto de assinatura'}
def gxl(d):
    rowsz,ncols,nrows=struct.unpack('<HHH',d[4:10]); types=list(d[10:10+ncols])
    ok = 10+ncols+rowsz*nrows==len(d)
    return {'tabela':'GXL','bytes_por_linha':rowsz,'colunas':ncols,'linhas':nrows,'tipos_colunas':types,'tamanho_confere':ok}
def gst(d):
    n=struct.unpack('<H',d[4:6])[0]; return {'tabela':'GST (strings)','qtd_strings_cabecalho':n}
def zt1(b):
    if len(b)<10: return None
    c,u=struct.unpack('<II',b[:8])
    try: d=zlib.decompress(b[8:])
    except Exception: return {'zlib':False}
    r={'zlib':True,'descompactado':len(d),'tam_declarado_ok':u==len(d)}
    if d[:3]==b'GXL': r.update(gxl(d))
    elif d[:3]==b'GST': r.update(gst(d))
    else: r['assinatura_interna']=d[:4].hex()
    return r
def png(b):
    if b[:8]!=b'\x89PNG\r\n\x1a\n': return {'png_valido':False}
    w,h=struct.unpack('>II',b[16:24]); return {'largura':w,'altura':h}
def ogg(b):
    i=b.find(b'\x01vorbis'); r={}
    if i>=0:
        ch=b[i+11]; sr=struct.unpack('<I',b[i+12:i+16])[0]; r.update(canais=ch,taxa=sr)
        j=b.rfind(b'OggS')
        if j>=0 and sr: r['duracao_s']=round(struct.unpack('<q',b[j+6:j+14])[0]/sr,2)
    return r
def pz(b):
    r={'magic':b[:4].decode('latin1')}
    if b[:3] in (b'PZX',b'PZA',b'PZF'):
        r['versao']=b[3]
        if b[:3]==b'PZX':
            r['zlib_interno']= b.find(b'\x78\x9c')>=0 and b.find(b'\x78\x9c')<64
    return r
files=[]
for dp,dn,fn in os.walk(root):
    for f in sorted(fn):
        p=os.path.join(dp,f); rel=os.path.relpath(p,root); b=rd(p)
        ext=f.rsplit('.',1)[-1] if '.' in f else f
        e={'caminho':rel,'ext':ext,'tamanho':len(b),'sha1':hashlib.sha1(b).hexdigest()[:12],'categoria':CAT.get(ext,'desconhecido'),'magic':b[:4].hex()}
        info=None;estado='identificado'
        if ext=='zt1':
            info=zt1(b)
            if info and info.get('zlib'):
                estado='interpretado' if info.get('tabela')=='GXL' and info.get('tamanho_confere') else 'parcial'
        elif ext=='png': info=png(b); estado='interpretado'
        elif ext=='ogg': info=ogg(b); estado='interpretado'
        elif ext in('pzx','pza','pzf'): info=pz(b); estado='parcial' if b[:3] in(b'PZX',b'PZA',b'PZF') else 'nao_interpretado'
        elif ext in('mpl','pzd','ptc','ft2','gse'): estado='nao_interpretado'
        elif ext in('html','gif','bmp','zip','MF','SF','RSA'): estado='interpretado'
        elif ext in('xml','arsc','dex','so'): estado='parcial'
        e['estado']=estado
        if info: e['info']=info
        files.append(e)
json.dump(files,open(out,'w'),ensure_ascii=False,indent=1)
c=collections.Counter(f['estado'] for f in files); print(c, len(files))
