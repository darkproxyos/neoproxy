"""FAZ 6 · ficha de fabricación NPX-D7 CYBORG (JSON), lámina contra la referencia, evolución de los ciclos 39–44,
rúbrica de comparación profesional y paquete zip."""
import sys, os, json, glob, zipfile, numpy as np
from PIL import Image, ImageDraw, ImageFont
SP = sys.argv[1]; FZ = f'{SP}/faz'; FI = f'{FZ}/final'; R = f'{FZ}/r'
pz = json.load(open(f'{FI}/piezas.json')); oj = json.load(open(f'{FZ}/ojos.json')); tf = json.load(open(f'{FZ}/tf.json'))
RUBRICA = dict(criterios=['silueta y formas primarias', 'jerarquía focal y zonas de descanso', 'expresión demoníaca', 'flujo anatómico secundario',
                          'detalle terciario', 'integración cyborg (carne/metal, tornillería)', 'diseño de luz', 'materiales', 'producción (visión, peso, paredes, QA)'],
               referentes='hannya y oni tallados (formas planas, foco en ojos y boca), escultura de criaturas de taller de cine (primario/secundario/terciario con descanso), hard surface cyborg (biseles, tornillería con lógica, carne que reacciona al implante, emisivo con jerarquía)',
               D6=[8, 5, 8, 7, 6, 3, 5, 6, 7], D7=[8, 7, 8, 7, 7, 7, 8, 7, 8],
               nota='autoevaluación razonada, no un jurado: sirve para decidir el siguiente ciclo, no como certificado')
ficha = dict(pieza='NPX-D7 · D CYBORG — máscara de cara, ocho ojos en racimo', version=4, impresora='Ender 3 V3 Plus (máscara) + Photon Mono 2 (domos, iris, inserto Δ)',
    origen='D6 (fusión TRELLIS + Hunyuan3D re-esculpida, pase demonio, microdetalle) + ciclos 39–45 de ojos cyborg',
    calce=dict(escala=tf['s'], inclinacion_grados=tf['pitch'], avance_mm=tf['oy'], holgura_cara_mm=5.0),
    ojos=oj['ojos'], domo=oj['domo'], iris=oj['iris'], anillo_fibra_vision=oj['anillo_fibra_vision'], carne=oj['carne'], fibras=oj['fibras'], fibra=oj['fibra'],
    mascara=pz['mascara'], leds=pz['ojos_led'], delta=pz['delta'], correa=pz.get('correa'), aire=pz.get('aire'), electronica=pz.get('electronica'),
    impresion=dict(mascara=dict(material='PLA o PETG', capa_mm=0.12, paredes=3, relleno='giroide 10 %', orientacion='ver impresion.json (inclinada, cara arriba)', soportes='árbol'),
                   resina=dict(domos='transparente teñida roja; pulir y barnizar (los de visión deben quedar claros: se mira a través)', iris='negra, 0,8 mm, planos sobre la cama',
                               delta='transparente; pintar de negro el centro rebajado')),
    montaje=['domo a presión en el bisel (tapón de 3 mm, 0,15 mm de holgura): una gota de UV o cianoacrilato en el borde',
             'iris detrás del tapón, con la pupila vertical alineada al eje vertical de la cara',
             'LED rojo de 5 mm a presión en el fondo de cada ojo LED (nervios de 0,25 mm); cables por los canales hasta el bolsillo de la Δ',
             'fibra óptica de brillo lateral de 1,5 mm en las ranuras (pómulos, mejillas, espina) y en el anillo de cada bisel de visión; el extremo entra al interior por su agujero y se ilumina con un LED',
             'acolchado EVA de 5 mm en frente y pómulos; correa elástica de 25 mm'],
    materiales=dict(leds='6 LED rojos de 5 mm (ojos) + LED o tira corta para la Δ + 2–4 LED para las fibras', resistencias='150 Ω por LED a 5 V',
                    fibra='≈ 1,2 m de fibra óptica de brillo lateral de 1,5 mm', energia='power bank USB 5 V con interruptor'),
    pintura=dict(piel='carmesí profundo; lavado negro en cavidades; pincel seco rojo claro en relieves', biseles='metal oscuro (gunmetal), aristas pulidas',
                 placa='metal satinado oscuro, poca laca', colmillos='cromo oscuro: base negra, puntas plata', cables='violeta brillante'),
    rubrica_profesional=RUBRICA)
for k_, f_ in (('impresion', 'impresion.json'), ('qa', 'qa.json'), ('soporte', 'soporte.json')):
    try: ficha[k_] = json.load(open(f'{FI}/{f_}'))
    except Exception: pass
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, FZ); from CICLOS import CICLOS
B = {str(b['ciclo']): b for b in json.load(open(f'{FZ}/bitacora.json'))}
ficha['ciclos'] = [dict(n=n, tipo=t, cambio=c, medido_en=m, medicion={k: B[m][k] for k in ('espesor_mm', 'holgura_min_mm', 'vision', 'volumen_cm3', 'voladizo_exterior_cm2') if m in B and k in B[m]}) for n, t, c, m in CICLOS]
for f_ in glob.glob(f'{FI}/npx-d[456].json'): os.remove(f_)
json.dump(ficha, open(f'{FI}/npx-d7.json', 'w'), indent=1, ensure_ascii=False)
f1 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 34); f2 = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', 22)
# evolución 39 → 44
ev = [('d7a', '39 · 8 ojos'), ('d7b', '41 · iris + vidrio'), ('d7c', '42 · manga (falló)'), ('d7d', '43 · manga orgánica'), ('d7e', '44 · luces + placa')]
ev = [(k, l) for k, l in ev if os.path.exists(f'{R}/{k}_macro_ojo.png')]; He = 430
E = Image.new('RGB', (len(ev) * (He * 9 // 10 + 16) + 30, 2 * He + 170), (8, 8, 10)); de = ImageDraw.Draw(E)
de.text((20, 18), 'NPX-D7 · evolución de los ciclos cyborg (frente y ojo)', font=f1, fill=(230, 230, 235)); xx = 20
for k, l in ev:
    a_ = Image.open(f'{R}/{k}_frente.png').convert('RGB'); b_ = Image.open(f'{R}/{k}_macro_ojo.png').convert('RGB')
    a_ = a_.crop((int(a_.width * 0.18), int(a_.height * 0.22), int(a_.width * 0.82), int(a_.height * 0.86))).resize((He * 9 // 10, He)); b_ = b_.resize((He * 9 // 10, He))
    E.paste(a_, (xx, 70)); E.paste(b_, (xx, 80 + He)); de.text((xx, 92 + 2 * He), l, font=f2, fill=(205, 60, 70)); xx += He * 9 // 10 + 16
E.save(f'{FZ}/evolucion_d7.png')
# lámina contra la referencia
ref = Image.open(f'{SP}/npx5/anat/ref/referencia_d.jpg').convert('RGB'); w, h = ref.size; ref = ref.crop((int(w * 0.28), 0, int(w * 0.70), int(h * 0.92)))
H = 1000; fit = lambda im: im.resize((int(im.width * H / im.height), H))
vs = [(v, l) for v, l in (('heroe', 'NPX-D7 · 3/4'), ('frente', 'NPX-D7 · FRENTE'), ('macro_ojo', 'NPX-D7 · OJO'), ('macro_boca', 'NPX-D7 · BOCA')) if os.path.exists(f'{R}/d7f_{v}.png')]
ims = [fit(ref)] + [fit(Image.open(f'{R}/d7f_{v}.png').convert('RGB')) for v, _ in vs]
sh = Image.new('RGB', (sum(i.width for i in ims) + 20 * (len(ims) + 1), H + 150), (8, 8, 10)); dr = ImageDraw.Draw(sh); x = 20
for im, lb in zip(ims, ['REFERENCIA (imagen principal)'] + [l for _, l in vs]):
    sh.paste(im, (x, 90)); dr.text((x, 100 + H), lb, font=f2, fill=(205, 60, 70) if 'NPX' in lb else (170, 170, 180)); x += im.width + 20
dr.text((20, 24), 'NPX-D7 · D CYBORG — 8 ojos en racimo · biseles · iris mecánicos · fibra luminosa · Ender 3 V3 Plus + Photon Mono 2', font=f1, fill=(230, 230, 235))
sh.save(f'{FZ}/lamina_d7.png')
# rúbrica
Wr, Hr = 1500, 120 + 56 * len(RUBRICA['criterios']) + 80; RB = Image.new('RGB', (Wr, Hr), (10, 10, 12)); dr = ImageDraw.Draw(RB)
dr.text((30, 26), 'Comparación con estándar profesional (0–10) · D6 gris · D7 rojo', font=f1, fill=(230, 230, 235))
for i, (c, a6, a7) in enumerate(zip(RUBRICA['criterios'], RUBRICA['D6'], RUBRICA['D7'])):
    y = 100 + i * 56; dr.text((30, y + 8), c, font=f2, fill=(200, 198, 205)); x0 = 640
    dr.rectangle([x0, y + 6, x0 + 80 * a6, y + 22], fill=(110, 110, 118)); dr.rectangle([x0, y + 28, x0 + 80 * a7, y + 44], fill=(205, 52, 44))
    dr.text((x0 + 80 * a7 + 10, y + 22), f'{a6} → {a7}', font=f2, fill=(230, 230, 235))
dr.text((30, Hr - 56), RUBRICA['nota'], font=f2, fill=(150, 150, 158)); RB.save(f'{FZ}/rubrica_d7.png')
z = zipfile.ZipFile(f'{FZ}/npx-d7-mascara.zip', 'w', zipfile.ZIP_DEFLATED)
for f in sorted(glob.glob(f'{FI}/*.stl')):
    if 'lente_ojo' in f: continue
    z.write(f, 'stl/' + os.path.basename(f))
for f in [f'{FI}/npx-d7.json', f'{FI}/piezas.json', f'{FI}/qa.json', f'{FI}/impresion.json', f'{FI}/soporte.json', f'{FZ}/ojos.json', f'{FZ}/micro.json', f'{FZ}/demonio.json']:
    if os.path.exists(f): z.write(f, 'datos/' + os.path.basename(f))
z.write(f'{FZ}/bitacora.json', 'datos/bitacora_analisis.json'); z.write(f'{FZ}/GUIA.md' if os.path.exists(f'{FZ}/GUIA.md') else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'GUIA.md'), 'GUIA.md')
for f in sorted(glob.glob(f'{R}/d7f_*.png')) + [f'{FZ}/lamina_d7.png', f'{FZ}/evolucion_d7.png', f'{FZ}/rubrica_d7.png']:
    if os.path.exists(f): z.write(f, 'renders/' + os.path.basename(f))
z.close(); print('zip', round(os.path.getsize(f'{FZ}/npx-d7-mascara.zip') / 1e6, 1), 'MB')
