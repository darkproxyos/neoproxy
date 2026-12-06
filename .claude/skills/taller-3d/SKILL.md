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
   Opcionales: `boca` (ranuras), `vision` (x, z, r), `corte_y` (por defecto -20: detrás de la parte más ancha de la
   cabeza, para que el frente entre por delante y la nuca por detrás), `cama` (mm).
4. Revisar `informe.json`: cada pieza `estanca: true` y `entra_en_la_cama: true`. Cuernos que cruzan el corte quedan
   partidos: cortarlos con espiga o mover `corte_y`.
5. `estudio.py` para fotos y video.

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
