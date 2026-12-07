"""FAZ 6 · ficha de fabricación NPX-D5 (JSON), lámina contra la referencia y paquete zip."""
import sys, os, json, glob, zipfile, numpy as np
from PIL import Image, ImageDraw, ImageFont
SP = sys.argv[1]; FZ = f'{SP}/faz'; FI = f'{FZ}/final'; R = f'{FZ}/r'
pz = json.load(open(f'{FI}/piezas.json')); fa = json.load(open(f'{FZ}/funcional_a.json')); tf = json.load(open(f'{FZ}/tf.json'))
ficha = dict(pieza='NPX-D5 · D — máscara de cara (escultura, pase demonio)', version=2, impresora='Ender 3 V3 Plus (300×300×330) + Photon Mono 2 para lentes e inserto',
    origen='fusión NPX-D3 (TRELLIS + Hunyuan3D) simetrizada, rellena y re-esculpida en Blender',
    calce=dict(cabeza_ref='nucleo/cabeza.head (taller)', escala=tf['s'], inclinacion_grados=tf['pitch'], avance_mm=tf['oy'], ojos_de_D='sobre los ojos del usuario (x=±32, z=0)',
               holgura_cara_mm=5.0, base_mm=3.0, borde_trasero='curvo: y = 50 + 22·((z+15)/90)²'),
    escultura=dict(remesh_mm=0.3, simetria='mitad izquierda espejada', relieve='pinceladas de la textura TRELLIS (pasa-altos) + fibra procedural en manojos',
                   bordes='redondeados (franja 0,45–2,7 mm de la cara interior)', cables_mejilla=6, cuernos='media luna rescatados del corte'),
    vision=fa['vision'], mascara=pz['mascara'], ojos_led=pz['ojos_led'], lentes=pz['lentes'], delta=pz['delta'], correa=pz['correa'], aire=pz['aire'],
    impresion=dict(mascara=dict(material='PLA o PETG', capa_mm=0.12, paredes=3, relleno='giroide 10 %', orientacion='cara hacia arriba', soportes='árbol, solo bajo cuernos y colmillos'),
                   resina=dict(lentes='transparente roja o barnizada; cúpula arriba', delta='transparente; pintar de negro el centro rebajado')),
    materiales=dict(leds='6 LED rojos de 3 mm + 1 LED o tira corta para la Δ', resistencias='7 × 150 Ω (5 V)', energia='power bank USB 5 V o 3×AAA con interruptor',
                    vision='película roja (acetato) o malla negra pegada por dentro de cada ventana', correa='elástico de 25 mm por las dos orejas',
                    acolchado='goma EVA de 5 mm en frente y pómulos', halo='opcional en exhibición: anillo + 2 varillas acrílicas'),
    pintura=dict(piel='carmesí profundo; lavado negro en cavidades; pincel seco rojo claro en fibras', placa='gris metal oscuro con laca', colmillos='marfil sucio',
                 cables='violeta brillante', guia='usar los renders como mapa de color'))
for k_, f_ in (('impresion', 'impresion.json'), ('qa', 'qa.json'), ('soporte', 'soporte.json')):
    try: ficha[k_] = json.load(open(f'{FI}/{f_}'))
    except Exception: pass
sys.path.insert(0, FZ); from CICLOS import CICLOS
B = {str(b['ciclo']): b for b in json.load(open(f'{FZ}/bitacora.json'))}
try: ficha['demonio'] = json.load(open(f'{FZ}/demonio.json'))
except Exception: pass
ficha['ciclos'] = [dict(n=n, tipo=t, cambio=c, medido_en=m, medicion={k: B[m][k] for k in ('espesor_mm', 'holgura_min_mm', 'vision', 'volumen_cm3', 'voladizo_exterior_cm2') if m in B and k in B[m]}) for n, t, c, m in CICLOS]
json.dump(ficha, open(f'{FI}/npx-d5.json', 'w'), indent=1, ensure_ascii=False)
# lámina antes / después
pares = [(f'{FZ}/dem/arcilla_heroe.png', 'ANTES · ARCILLA'), (f'{R}/d5_arcilla_heroe.png', 'D5 · ARCILLA'), (f'{R}/d4_boca.png' if os.path.exists(f'{R}/d4_boca.png') else f'{FZ}/dem/c32_boca.png', 'ANTES · BOCA'), (f'{R}/d5_boca.png', 'D5 · BOCA')]
pares = [(p_, l_) for p_, l_ in pares if os.path.exists(p_)]; He = 640
th = [Image.open(p_).convert('RGB') for p_, _ in pares]; th = [im.resize((int(im.width * He / im.height), He)) for im in th]
E = Image.new('RGB', (sum(i.width for i in th) + 20 * (len(th) + 1), He + 130), (8, 8, 10)); de = ImageDraw.Draw(E); xx = 20
f3 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 30)
de.text((20, 20), 'NPX-D5 · pase demonio: colmillos, rasgos y definición', font=f3, fill=(230, 230, 235))
for im, (_, lb) in zip(th, pares): E.paste(im, (xx, 75)); de.text((xx, 85 + He), lb, font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', 22), fill=(205, 60, 70) if 'D5' in lb else (170, 170, 180)); xx += im.width + 20
E.save(f'{FZ}/antes_despues_d5.png')
ref = Image.open(f'{SP}/npx5/anat/ref/referencia_d.jpg').convert('RGB'); w, h = ref.size; ref = ref.crop((int(w * 0.28), 0, int(w * 0.70), int(h * 0.92)))
H = 1000; fit = lambda im: im.resize((int(im.width * H / im.height), H))
ims = [fit(ref)] + [fit(Image.open(f'{R}/d5_{v}.png').convert('RGB')) for v in ('heroe', 'boca', 'detalle') if os.path.exists(f'{R}/d5_{v}.png')]
Wd = sum(i.width for i in ims) + 20 * (len(ims) + 1); sh = Image.new('RGB', (Wd, H + 150), (8, 8, 10)); dr = ImageDraw.Draw(sh)
f1 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 36); f2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', 22)
x = 20
for im, lb in zip(ims, ['REFERENCIA (imagen)', 'NPX-D5 · 3/4', 'NPX-D5 · BOCA', 'NPX-D5 · DETALLE']):
    sh.paste(im, (x, 90)); dr.text((x, 100 + H), lb, font=f2, fill=(205, 60, 70) if 'NPX' in lb else (170, 170, 180)); x += im.width + 20
dr.text((20, 24), 'NPX-D5 · D — máscara de cara esculpida · TRELLIS + Hunyuan3D + Blender · Ender 3 V3 Plus', font=f1, fill=(230, 230, 235))
sh.save(f'{FZ}/lamina_d5.png')
z = zipfile.ZipFile(f'{FZ}/npx-d5-mascara.zip', 'w', zipfile.ZIP_DEFLATED)
for f in sorted(glob.glob(f'{FI}/*.stl')): z.write(f, 'stl/' + os.path.basename(f))
for f in [x for x in glob.glob(f'{FI}/*.json')]: z.write(f, 'datos/' + os.path.basename(f))
z.write(f'{FZ}/bitacora.json', 'datos/bitacora_analisis.json'); z.write(f'{FZ}/GUIA.md', 'GUIA.md')
for f in sorted(g for g in glob.glob(f'{R}/d5_*.png') if '_giro_' not in g) + sorted(glob.glob(f'{R}/zonas_*.png')) + sorted(glob.glob(f'{R}/d5_giro.mp4')) + [f'{FZ}/lamina_d5.png', f'{FZ}/antes_despues_d5.png']:
    if '_giro_' not in f: z.write(f, 'renders/' + os.path.basename(f))

z.close(); print('zip', round(os.path.getsize(f'{FZ}/npx-d5-mascara.zip') / 1e6, 1), 'MB')
