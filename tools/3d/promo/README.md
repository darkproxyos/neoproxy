# Promo NEOPROXY · ORGANISMO

Video de esencia de NeoProxy (60 s, 9:16, 1080×1920, 24 cps) armado con Blender/Cycles y un compositor propio en
Python que hace el trabajo de After Effects (capas, easing, paneles en perspectiva, parallax 2.5D, tipografía que se
decodifica, glitch en los cortes, HUD, bloom). Sonido sintetizado, sin muestras ajenas.

| Acto | Cuadros | Material | Texto |
|---|---|---|---|
| I · Señal | 0–119 | `g14_senal.py` (Blender): filamentos que nacen del ruido y forman la Δ | «toda señal empieza como ruido» |
| II · Organismo | 120–335 | capturas vivas de la web (`captura_web.js`) en paneles con HUD y latido | «el código aprendió a respirar» |
| III · Siete voces | 336–623 | arte canónico de los 7 agentes (`public/canon`), parallax y nombres de `components/proxyverse/agents.ts` | «siete voces · un solo sistema» |
| IV · La forja | 624–1007 | montaje a tempo de promos previas (arsenal, ANTESIS, CAPAS, CAOS 01, VIGÍA) y piezas físicas de `public/gallery` | «¿la forma existe antes que la materia?» / «la forma se vuelve materia» |
| V · Δ despierta | 1008–1295 | reel de Cycles de la máscara D7 (`recetas/npx-d4/g11_reel.py`) | «Δ despierta» |
| VI · Manifiesto | 1296–1439 | la Δ late (`g14_senal.py`) | «NEOPROXY · el software es un organismo vivo · neoproxy.art» |

Carpeta de trabajo `BASE` (p. ej. `SP/promo_np`): `senal/` (cuadros de Blender), `web/` (capturas), `clips/` (cortes
de video extraídos con ffmpeg + `forja.json` con duración, rótulo, zoom y encuadre de cada corte), `../reel/d7/`
(cuadros del reel D7) y `../reel/dl/` (tipografías Michroma, Rajdhani, Share Tech Mono de los paquetes npm
`@fontsource/*`, OFL; PIL lee .woff). Los glifos que no tienen (Δ, ∴, ∃, →) caen en DejaVu Sans.

```
python g14_senal.py BASE/senal 180 720 8          # Blender: 181 cuadros, solo emisión
node captura_web.js                               # con `next start -p 3311` corriendo
python g15_promo.py BASE BASE/cuadros [desde hasta]   # PREVIA=1: acto V con renders fijos mientras rinde el reel
python g16_banda.py BASE banda.wav
bash ensamblar.sh SP                              # reel D7 + promo, H.264 + AAC, loudnorm −14 LUFS
```
