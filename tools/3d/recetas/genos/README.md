# Receta GENOS · la última evolución de un cyborg + su Forja

Genos como ser trascendente: un cuerpo de luz azul con costuras que brillan, una retícula celular bajo la piel, ojos de luz
sin pupila (el derecho con el hexagrama) y el núcleo del pecho con el hexagrama y, detrás de dos compuertas, la brasa
cálida del 0.01%: lo único que no es azul. Flota sobre la cuba de resina de su taller, dentro de una merkaba (el hexagrama
en 3D), y fabrica materia en el aire; los brazos robóticos duermen porque ya no los necesita. Para el perfil
`/proxyverse/genos` (`components/proxyverse/GenosForja.tsx`). Requiere el entorno del taller (`tools/3d/setup.sh`).

La cara parte de la malla canónica de rostro de MediaPipe (Apache 2.0), que ya viene en `node_modules/mind-ar`: se
subdivide y se vuelve un campo implícito; el resto (cráneo, cuello, torso, piezas, taller) es procedural.

## Orden
| paso | script | qué hace |
|---|---|---|
| cuerpo | `g1_cuerpo.py c1 0.8 1.6 0.8` | cara de puntos orientados (media de distancias punto-plano con peso de soporte compacto: sin saltos al cambiar de vecinos) recortada por su contorno frontal, cráneo y occipital, cuello con esternocleidomastoideos, arco superciliar, pómulos planos y mentón esculpidos encima, módulos de oído como discos al ras, ojos abiertos en almendra; torso atlético liso hasta la cadera (pectorales anchos y planos, serratos, oblicuos, abdominales sutiles, cintura que se angosta, pelvis); brazos aparte (giran en el hombro) con la mano abierta, palma arriba: palma ahuecada, cuatro dedos de tres falanges con curva creciente, pulgar que se cierra hacia el índice; pocas costuras que siguen la anatomía (sagital desde la coronilla, trazas de las sienes, lágrimas bajo los ojos, conducto núcleo → axila, deltoides, cadera, esternón, columna, articulaciones del brazo); alojamiento del núcleo en el esternón |
| arcilla | `ARCILLA=1 ASPECTO=1 g_render.py c1 r/a 24 640 frente,tres4,perfil,caraf,cara,carap` | renders grises para juzgar la forma (derivado de `snake/s_render.py`) |
| detalle | `g2_detalle.py c1 c2` | color y emisión por vértice (las costuras de g1 pasan a ser líneas de luz), anillo de luz en los oídos; en los brazos, un conducto de luz pegado a la superficie (polilínea que se proyecta y alisa sobre la malla) del hombro a la palma, el hexagrama en cada palma y las yemas tibias; ojos con el hexagrama grabado en el derecho; núcleo (disco, hexagrama en relieve luminoso, abertura), bisel, brasa, dos compuertas, collar con línea de luz |
| prueba | `g3_render.py c2 r/a 32 640 frente,tres4,cara,pecho,ojo` | Cycles: piel con subsuperficie azul, borde y retícula Voronoi que brillan (`RIMK`, `RETK`, `RETW`), resplandor en posproducción |
| Forja | `g4_forja.py forja` | metros, z arriba: losetas hexagonales con seis canales de luz hacia la cuba, cuba con pared, costillas y luces, superficie de resina en anillos, cuatro brazos robóticos dormidos con franjas apagadas, anillo de diez pilares con franjas, vigas y cables, merkaba de eje vertical (de frente se ve el hexagrama), tres órbitas y siete fragmentos (tetra, octa, cubo, ico, dodeca, engranaje, retícula impresa) con aristas de luz |
| póster | `g5_poster.py c2 forja poster.png 96 1600` | Genos ×2,4 (ojos a 3,1 m) sobre la cuba; la cintura se deshace en luz (ruido + altura, borde que brilla); polvo de luz que cae a la cuba; haz cenital falso; `ABRIR=1` abre el pecho; `CAM`, `MIRA`, `LENTE` |
| web | `g6_web.py c2 forja web` | formato `NPX2` (el de Snake): Genos en mm con color + emisión (alfa × 4) + metal/rugosidad, decimado en Blender conservando atributos; la Forja en metros; `forja.json` con la escala, la altura, el núcleo y los fragmentos |

## La web (GenosForja.tsx)
- Piel en un sombreador propio: luz desde adentro + borde, retícula celular 3D (F2 − F1) en mm locales, escaneo donde
  apunta el cursor, onda por la retícula al hacer clic, disolución de la cadera (sólo el torso; la misma fórmula que el
  póster), la luz cálida de la brasa y, en los brazos, un pulso que baja del hombro a la palma al fabricar.
- Los brazos giran en el hombro: se mecen, el del lado del objetivo se estira hacia donde fabrica y se abren al abrir el
  pecho. La materia nace de las palmas y un orbe de partículas gira entre las manos. Las piezas usan el mismo sombreador sin retícula; todo se arma con ruido al cargar mientras la
  materia sube de la cuba.
- Partículas en GPU: cuadros que miran a la cámara; el polvo cae en espiral en bucle sin costo de CPU y los vuelos
  (fabricar, desarmar, rearmar, chispas) se programan escribiendo origen, control, destino y tiempos.
- Ecos: copias de cabeza y torso que comparten la geometría con un material aditivo: él en varios tiempos a la vez.
- Calidad que se adapta: bajo 32 cuadros por segundo sube la escala de render y apaga aberración y grano; bajo 22 apaga
  la retícula y los ecos.

## Segunda vuelta (lo que lo hacía ver ridículo)
- Busto cortado con muñones flotando → cuerpo hasta la cadera, brazos con manos abiertas que sostienen la materia, y la
  disolución empieza en la cadera.
- Gorro de natación y audífonos → sin el contorno de la placa facial, módulos de oído al ras, sin cables.
- Costuras en cuadrícula (TRON) → pocas líneas que siguen la anatomía y conducen la luz del núcleo a las manos.
- Merkaba que tapaba → líneas más finas y tenues que se apagan cerca de la cámara; ningún fragmento delante del pecho.

## Lecciones
- Al escalar el busto (mm → m × 0,0024) la subsuperficie también se escala: 8 mm son `8 × escala`, no 8 unidades. Con 8 m
  el cuerpo se vuelve un fantasma pálido.
- El campo de la cara con vecinos más cercanos y peso gaussiano deja motas (saltos al cambiar el conjunto de vecinos):
  peso de soporte compacto (1 − (d/R)²)³ con k suficiente.
- La placa de la cara se extiende tangente fuera del borde de la malla: recortarla con el contorno frontal (elipse en xz)
  o arma una caja alrededor del rostro.
- Los pectorales como elipsoides salientes parecen pechos; anchos, planos y con suavizado grande se leen como atleta.
- La merkaba con un vértice hacia la cámara cruza el cuerpo con líneas; con el eje vertical, de frente es el hexagrama.
- A 1 cm la brasa no se ve: al abrir el pecho crece, late, suma un halo cálido y chispas, las costuras se apagan y la
  cámara se acerca.
- En el navegador de pruebas sin GPU (2–3 cuadros por segundo, dt tope 0,1 s) el tiempo simulado va ~4 veces más lento:
  esperar el estado, no segundos fijos; y la calidad adaptativa apaga retícula y ecos.
