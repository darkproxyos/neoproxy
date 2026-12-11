# SHIVA // WIRED — el escenario

Página: `/shiva` (`app/shiva/page.tsx`, componente `components/shiva/ShivaWired.tsx`).
Shiva todavía no está: esto es el lugar donde va a bailar. El arco de fuego del Nataraja (trenzado con cables) sobre un
altar de loto con el disco vacío, el Kailash dentro del arco, el cielo rojo de la Wired con una luna creciente y un tercer
ojo vertical cerrado, el Ganges que cae como datos del emblema de la cima al disco, postes de luz sobre un mar espejo y
los seis atributos (damaru, fuego, tridente, luna, serpiente, mala) orbitando sin dueño.

## Recetas

Python con numpy + manifold3d (`/opt/taller3d/bin/python`). Metros, z arriba, la cámara mira hacia +y.

| paso | archivo | qué hace |
|---|---|---|
| 1 | `s1_escenario.py CARPETA` | Construye las partes (altar, loto, surcos, trazas, anillo, llamas, lámparas, emblema, kailash y las reliquias `r_*`). Cada una va a `CARPETA/<parte>.npz` con V, T, C (lineal), E (emisión 0–1), MR (metal/rugosidad) y X (fase para animar). Escribe `escenario.json` con el arco (centro, radio, a0). |
| 2 | `s2_web.py CARPETA_s1 public/models/shiva/escenario` | Exporta a `NPX2` (el formato de Snake): posiciones u16 por parte, color sRGB + emisión en alfa, MR, fase u16 escalada, índices u16 en trozos de menos de 65 536 vértices. Sale `escenario.bin.gz` (~2,2 MB) y `escenario.json`. |
| 3 | `s3_render.py CARPETA_s1 SALIDA.png MUESTRAS ANCHO [ALTO]` | Arte clave en Cycles con la misma cámara que la web: mar espejo, postes y cables en catenaria, cielo carmesí, luna creciente, tercer ojo, columna del Ganges. Variables: `NIEBLA=1` (volumen), `OJO=0..1` (abre el ojo y enciende el cauce del Kailash), `CAM`, `MIRA`. |

Ejemplo completo:

```bash
P=/opt/taller3d/bin/python; T=/tmp/shiva
$P tools/3d/recetas/shiva/s1_escenario.py $T
$P tools/3d/recetas/shiva/s2_web.py $T public/models/shiva/escenario
NIEBLA=1 $P tools/3d/recetas/shiva/s3_render.py $T /tmp/shiva_cerrado.png 128 1920 1080
NIEBLA=1 OJO=1 $P tools/3d/recetas/shiva/s3_render.py $T /tmp/shiva_abierto.png 128 1920 1080
```

El póster de la página (`public/models/shiva/escenario-poster.jpg`) es una captura de la propia escena web a 1600×900
sin el HUD, así lo que se ve mientras carga coincide con lo que aparece después.

## La escena web (Babylon)

- Blender (x, y, z) → Babylon (x, z, y) en el lector; el sombreador da vuelta la normal hacia la cámara.
- Materiales por parte: `surcos` → GIRO (anillos que giran), `trazas` y `loto` → PULSO (late hacia afuera),
  `kailash` → FLUJO (el cauce baja sólo con el ojo abierto, más luz de luna de frente para la nieve, menos niebla),
  `lamparas` → CHISPA, `llamas` → LLAMAS (las lenguas se mueven y crecen con la energía).
- Fuego vivo: una banda aditiva detrás del arco con 46 lenguas y ruido fbm; crece con cada golpe.
- Cielo: gradiente, nubes, estática, luna creciente (a la derecha, lejos del título) y el tercer ojo vertical, centrado
  entre la cima del arco y el Kailash; con el ojo abierto hay rayos volumétricos (sólo escritorio).
- Ganges: cilindro con lluvia de glifos (cifras, signos y consonantes de शिव गङ्गा कैलास नटराज); los que la fuente del
  equipo no tiene se descartan comparando contra una cajita vacía.
- Mar: espejo (MirrorTexture) + retícula aditiva con las ondas de cada golpe del damaru.
- Encuadre: en vertical (teléfono) la cámara abre el campo y se aleja para que el arco entre entero; la deriva sola es
  corta para no desarmar el eje ojo → Kailash → Ganges → loto.
- Interacción: clic/toque o Espacio = damaru (+energía, ondas, sacudida); llena, o mantenida apretada, o tecla O, abre el
  tercer ojo (destello, «AÚN NO»). Sonido opcional con WebAudio: tanpura (Sa, Pa, Sa), damaru y el ojo.
- Calidad adaptable: si los primeros segundos van lentos baja resolución, grano, aberración, rayos y el espejo.
