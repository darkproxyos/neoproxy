# Receta SNAKE · modo serpiente + su dominio (selva digital)

Snake en modo serpiente (pitón cyborg de ~10 m en el dominio) y su territorio, para el perfil `/proxyverse/snake`
(`components/proxyverse/SnakeDomain.tsx`). Todo procedural, sin IA de imagen a 3D. Requiere el entorno del taller
(`tools/3d/setup.sh`). Carpeta de trabajo: la de esta receta o cualquier otra con las mismas subcarpetas.

## Orden
| paso | script | qué hace |
|---|---|---|
| cabeza | `s1_cabeza.py partes 0.6` | cráneo triangular de pitón por campos de distancia; tabla blindada continua con costuras de luz (internasales, prefrontales, frontal, supraoculares, parietales), cuencas, fosas, 5 fosetas térmicas por lado como sensores, collar segmentado, monóculo táctico (guiño a las gafas del canon) con cable violeta; mandíbula, lengua bífida, colmillos y ojos de pupila vertical como piezas aparte; escamas por Voronoi sobre la superficie; color, emisión, metal y rugosidad por vértice |
| escamas | `s2_textura.py tex 1024` | textura que se repite sin costura (u alrededor, v a lo largo): panal dorsal con domos, escudos ventrales que se solapan, manchas de pitón con contorno de luz, escamas implante; color, normales (OpenGL), emisión y ORM |
| cuerpo | `s3_piezas_cuerpo.py cuerpo_p` | placa dorsal (escudo que sigue la sección elíptica, quilla y dos ranuras de luz) y conector de datos de la punta de la cola |
| | `cuerpo.py`, `armar.py` | tubo del cuerpo a lo largo de un camino (radio 21 → 34 → 4,2 mm; sección 1,12 r × 0,92 r con vientre plano) — el mismo algoritmo que la web — y armado de cabeza, placas y conector |
| pruebas | `s_render.py partes r/c 32 640 tres4,perfil`, `s4_pose.py r/p 32 960 tres4,cabeza` | renders de la cabeza y de la serpiente completa (cuello erguido que sale horizontal del collar) |
| dominio | `d1_selva.py selva` | selva en metros: terreno analítico (la web usa la misma fórmula), 45 árboles de cables trenzados con raíces que se abren y abrazaderas de luz, copas de hojas de borde luminoso, lianas, trazas de circuito en el suelo con la fase para los pulsos, monolitos con grabados, nido central; helechos, plantas y hongos como prototipos con matrices de instancia; obstáculos para la serpiente |
| render | `d2_render.py r/poster 96 1920 serpiente,vertical` | Cycles con niebla de distancia dentro de cada material; la serpiente (armada en mm, escalada ×0,006) enroscada en el nido, con el vientre sobre el terreno |
| web | `d3_web.py web` | formato `NPX2` (posiciones u16, color sRGB + emisión, fase de las trazas, prototipos con instancias, piezas de la serpiente decimadas en Blender conservando atributos) + `dominio.json` + escamas WebP |

## Lecciones
- La emisión por vértice se borronea al decimar: costuras de 0,5 mm a cada lado, no 0,75; en la web, la intensidad de las
  costuras queda bajo el umbral del bloom y el halo (GlowLayer) solo en ojos, fosetas y lente.
- Lo que brilla no debe además iluminarse: si el color base de una traza es verde vivo, la luz del nido la quema; el shader
  oscurece el albedo donde hay emisión.
- El cuello tiene que salir horizontal del collar (perfil smoothstep, pendiente 0 en s = 0) o la cabeza queda mirando al cielo.
- La serpiente se arma en mm (radios, placas, textura) y se escala al final; armarla directo en metros rompe el remuestreo.
