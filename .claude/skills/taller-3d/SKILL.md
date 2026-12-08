---
name: taller-3d
description: Taller 3D de NeoProxy con Blender (bpy) y mallas — usar al modelar, renderizar o animar piezas físicas (máscaras, cascos, órganos, espadas), al convertir un modelo esculpido (Meshy, TRELLIS, Hunyuan3D, GLB/OBJ/STL) en un casco usable e imprimible, o al preparar STL para la Ender 3 V3 Plus o la Photon Mono 2.
---

# Taller 3D (tools/3d)

## Instalar (una vez por sesión, ~40 s)
```bash
bash tools/3d/setup.sh          # crea /opt/taller3d: Blender 5.0.1 (bpy), scipy, trimesh, manifold3d, pymeshlab
PY=/opt/taller3d/bin/python     # usar SIEMPRE este python para las herramientas de abajo
```
Si el entorno de la sesión ya trae /opt/taller3d (script de configuración del entorno), saltear.

## Herramientas
| archivo | para qué |
|---|---|
| `tools/3d/prep.py entrada salida.npz [voxel_mm] [escala] [tris]` | importa GLB/GLTF/OBJ/FBX/STL con Blender, une todo, rehace la malla con vóxeles (cerrada, sin agujeros) y la decima |
| `tools/3d/vestir.py config.json` | busto macizo → casco usable: calce a la cabeza de referencia, vaciado con luz y orejas, pared mínima, cuello, ojos de visión, ranuras de boca, banda de unión con imanes 10×3 y espigas de filamento, corte frente/nuca, chequeo de cama, STL + `calce.png` + `informe.json` |
| `tools/3d/estudio.py salida muestras res vistas pieza:material …` | render de estudio (Cycles) y video de giro 360° (`giro`, con `PULSO=1` lo emisivo late) |
| `tools/3d/nucleo/` | `dc.py` (dual contouring de campos de distancia), `engine.py` (primitivas SDF), `cabeza.py` (cabeza de referencia y utilidades de malla) |

## Flujo para una máscara/casco desde una imagen
1. La escultura orgánica (carne, cuernos, venas) NO sale bien con primitivas SDF: se genera con IA de imagen a 3D.
   Desde el celular: meshy.ai → Image to 3D → descargar GLB (o STL/OBJ) → subirlo al chat. Gratis: demos de
   Hunyuan3D-2 o TRELLIS en Hugging Face. Recortar la imagen a la cabeza, sin base, cuadrada.
2. `$PY tools/3d/prep.py modelo.glb busto.npz 0.6` (si el GLB viene en metros, la escala se ajusta sola a ~300 mm).
3. Config de `vestir.py`: `escala`, `offset` y `rot` para que los ojos de la escultura caigan sobre los del usuario
   (x = ±32, z ≈ 0); mirar `calce.png` (rojo = escultura, azul = cavidad) y `cavidad_fuera_de_escultura_pct` ≈ 0.
   Opcionales: `boca` (ranuras), `vision` (x, z, r; ovalada con rx, rz; `null` sin visión), `corte_y` (por defecto -20: detrás de la parte más ancha de la
   cabeza, para que el frente entre por delante y la nuca por detrás), `cama` (mm).
4. Revisar `informe.json`: cada pieza `estanca: true` y `entra_en_la_cama: true`. Cuernos que cruzan el corte quedan
   partidos: cortarlos con espiga o mover `corte_y`.
5. `estudio.py` para fotos y video. Material `vc` pinta con los colores por vértice del npz (`C`, RGB lineal);
   `EMIS_<material>` cambia el brillo de un solo material emisivo (p. ej. `EMIS_violeta=2`).

## Fusionar dos IA (TRELLIS + Hunyuan3D, receta de NPX-D3)
TRELLIS trae el diseño (placas, cuernos, colmillos, textura) pero en láminas abiertas y de baja resolución; Hunyuan3D trae
volumen estanco y piel, pero con escalones de vóxel y partes lisas. Juntos:
1. Ejes glTF → taller con `M = [[-1,0,0],[0,0,1],[0,1,0]]`; cortar base/poste en el cuello (perfil de ancho por z).
2. Alinear TRELLIS sobre Hunyuan: centros + escala por alto, luego `trimesh.registration.icp(..., scale=True)`.
3. Hunyuan: cortar con tapa (`Manifold.trim_by_plane`) y Taubin (numpy, 24 pasadas). TRELLIS: Solidify 1,6 mm con
   `use_even_offset=False` y `thickness_clamp=1` → unir ambos objetos en Blender y Remesh por vóxel (0,6 mm) = unión
   volumétrica limpia; quedarse con la isla mayor; Decimate a ~1,2 M.
4. Ojos y Δ: rayos ortogonales desde el frente, color de la textura en cada impacto → mapa con coordenadas 3D exactas.
5. Detalle procedural donde las IA dejaron liso (cables con abrazaderas que siguen el cráneo, fibra por desplazamiento
   normal enmascarada por el color de la textura), calce (escala/offset por booleanas), `vestir.py`, luego ojos LED,
   ventanas, insertos y halo; transferir la textura a las piezas finales para el render y como guía de pintura.

## De busto a máscara de cara (receta NPX-D4, `tools/3d/recetas/npx-d4/`)
Simetrizar (espejar la mejor mitad), rellenar el cuenco abierto detrás de la cara, calce con los ojos de la escultura
sobre los del usuario (escala + inclinación + avance, medido por booleanas), base de 3,6 mm que abraza la cara solo cerca
de la escultura (borde orgánico), borde trasero curvo, cuernos rescatados del corte, remesh 0,3 mm, relieve desde la
textura (pasa-altos) y ciclos con `g7_analisis.py` (espesor por rayos, voladizos, holgura, campo de visión) y
`g10_qa.py` (autointersecciones con BVH de Blender).

## Convenciones
- Ejes: x derecha, y adelante (la cara mira a +y), z arriba; mm. Cabeza de referencia `nucleo/cabeza.head`.
- Camas: Ender 3 V3 Plus 300×300×330 (FDM, cascos); Photon Mono 2 143×89×165 (resina, piezas chicas y lentes).
- Parámetros de fabricación de cada pieza física en JSON antes de producirla (regla del repo).

## Lecciones (cosas que ya fallaron)
- Cámara de Blender: `clip_end` por defecto 1000 → con DIST > 1000 el render sale negro (estudio.py ya lo sube).
- Rutas de salida de Blender: usar absolutas (estudio.py ya lo hace).
- `trimesh.contains` y mallas de >1 M triángulos se quedan sin memoria: decimar en `prep.py` y medir calce con
  booleanas de manifold3d (volumen de la cavidad fuera de la escultura).
- Relieves (fibras, surcos) que salen hacia afuera se comen las holguras entre piezas separadas: hacerlos hacia adentro
  o apagarlos cerca de los apoyos.
- Agujeros de LED cerca de bolsillos NFC: dejar ≥1,5 mm entre ambos o el mallado deja picos.
- Probar en grilla gruesa (1–1,4 mm) para iterar la forma; la final a 0,3–0,5 mm.
- Solidify con `use_even_offset=True` sobre mallas de IA (caras degeneradas) dispara vértices a metros de distancia y el
  remesh los convierte en púas: usar `use_even_offset=False`, `thickness_clamp=1` y comprobar la caja contra la entrada.
- `pymeshlab` y `bpy` no se pueden importar en el mismo proceso (choque de embree): suavizados en numpy (Taubin).
- Las texturas de TRELLIS vienen muy oscuras (rojo ≈ 0,06): umbrales de color relativos (tono), no absolutos, y subir
  el valor conservando el tono para el render.
- Los cortes de manifold dejan láminas de volumen 0 como islas: filtrar por volumen (> 50 mm³) antes de exportar.
- Cortadores que se tocan cara con cara (agujero + túnel, ventana + bolsillo, franjas desplazadas) dejan
  autointersecciones: solaparlos 0,3 mm; terminar con `Manifold.simplify(0.005)` (902 → 12 en NPX-D4).
- Al editar un script de render con reemplazos de texto, no partir líneas con `;`: un material quedó dentro de un `if`.
- Los análisis por rayos sobre 1,4 M de triángulos se quedan sin memoria: decimar a ~350k y tirar rayos en tandas.
- El microdetalle por desplazamiento normal (grietas, venas, anillos) hace chocar las paredes en pliegues estrechos y
  bases de cuernos (3978 pares en NPX-D6). Después de desplazar, contar cruces con `BVHTree.overlap` y atenuar el
  relieve solo alrededor de las caras que chocan, en pasadas (4490 → 82 → 0, ~1 min sobre 3,6 M de triángulos):
  ver `recetas/npx-d4/g4e_micro.py`.
- Implantes cyborg sobre escultura (D7): bisel como un solo perfil de revolución (sin caras coincidentes), la perforación
  define la abertura, la carne reacciona (hinchazón + pliegues + manga con grietas de cuero) y cada malla de campo se
  verifica con BVH y se regenera si trae cruces. Ver `recetas/npx-d4/g4f_ojos.py` y el README (lecciones D7).
- Reel vertical en Cycles con CPU de 4 núcleos: ~60–110 s por cuadro a 720×1280; bajar a 648 px, 20 muestras + OIDN,
  datos persistentes y escalar en posproducción. Recursos libres por npm cuando la red bloquea los sitios
  (`@pmndrs/assets` HDRI CC0, `@fontsource/*` OFL; PIL lee .woff).
