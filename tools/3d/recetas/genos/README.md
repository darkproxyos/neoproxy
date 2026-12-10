# Receta GENOS · el cyborg de miles de piezas + su taller

**v3 (actual, `/proxyverse/genos`, `components/proxyverse/GenosTaller.tsx`).** Genos no es un cuerpo de luz: es la
última evolución de un cyborg, un cuerpo mecánico hecho de miles de piezas (esqueleto, costillas, vértebras, pistones,
placas de blindaje con cortes diseñados, tornillos, placas de circuito, cobre, ventiladores, disipadores, mangueras y
cables), con media cara sintética y media mecánica (ojo lente, mandíbula con servos). Cuelga de los mazos de cables que
le salen de la espalda y de la nuca hasta un aro en el techo, en un cuarto cerrado: racks con LEDs, pilas de monitores CRT
con texto, un escritorio con tres pantallas y cables por el piso y el techo. En la web se arma pieza por pieza delante
tuyo y se despieza al hacer clic. Requiere el entorno del taller (`tools/3d/setup.sh`).

**v5 (actual, g21–g23).** El cuerpo de g7 se reemplazó por el cuerpo militar de película (meñique → mano → brazo →
torso y cabeza, más abajo); la v5 rehízo cabeza, cuello y proporciones con referencias (casco cerrado, cabeza chica,
hombros y pecho pesados, brazos blindados) y la v6 sumó mochila, abdomen en cheurón y rastas que no chocan: ~4.450 piezas, el mismo cuarto, el mismo formato `NPX3` y la misma web. Lo que
sigue de la v3 vale para el cuarto, el formato y `GenosTaller.tsx`; el orden está en «El cuerpo (g21–g23)».

## v3: orden
| paso | script | qué hace |
|---|---|---|
| cuerpo mecánico | `g7_mecanico.py m 1.2 todo` | parte de la anatomía de g1 (`torso_base`, `brazo`, cabeza sin costuras) y la vuelve máquina por capas. Torso: ventanas (núcleo, abdomen, columna, flancos, una herida en el pecho izquierdo) con interior de cavidades, blindaje por placas (cáscara entre la base y el espesor, menos ranuras donde los cortes diseñados valen menos que el hueco; Voronoi parecía escamas de reptil), tornillos por placa, hombreras de anillos, vértebras, costillas, placa de circuito, pistones laterales, ventilador y cobre en la herida, mangueras, disipadores, aro de cintura con 96 cables que cuelgan, 520 detalles chicos. Brazos: el derecho se arma (`bd_`) y el izquierdo se espeja (`bi_`). Cabeza (`cb_`): piel sintética hasta una frontera escalonada, interior oscuro con nervaduras y barras, cráneo blindado, ojo lente, mandíbula con servo y pistones, dientes, cuello mecánico, enchufes en la nuca, oído, engranajes. Cada pieza queda registrada con su centro, su orden de ensamble (0 → 1: estructura, órganos, placas, tornillos) y su número dentro del grupo; `mecanico.json` lleva el conteo y las **anclas**: dónde terminan los cables que el cuarto continúa |
| prueba | `g8_render.py m r 24 640 frente,tres4,cara,nuca [c2]` | Cycles: placas con anisotropía y rugosidad manchada (uso, grasa), tornillos hexagonales instanciados, piezas de g2 (núcleo, bisel, brasa, compuertas, ojo hexagrama). `EXPLOTA=k` separa las piezas para ver el despiece; `CUARTO=q` carga el cuarto (vistas `afiche`, `aficheH`, `cuarto`, `techo`) con texto procedural en las pantallas y LEDs con fase |
| cuarto | `g9_cuarto.py q m` | metros, z arriba (Genos ×0,0016, ojos a 2,75 m, techo a 4,6 m): piso de losetas con ranuras, muro de paneles, vigas, aro del techo con su luz; 13 racks con unidades y LEDs (fase de parpadeo por LED); siete pilas de CRT (frente, tubo y pantalla con UV y semilla) que dejan libre lo que queda detrás de Genos visto de frente; escritorio con tres monitores y teclado; cables por el piso desde los racks a Genos; mazos de catenarias en el techo (del lado de la cámara, altos); cortinas de cables que caen atrás y a los lados; los cables de Genos siguen desde sus anclas hasta el aro (`cables_nuca` aparte: en la web la cabeza gira y se rehacen); seis piezas que fabrica (engranaje, tuerca, chip, resorte, lente, placa) |
| web | `g11_web.py m c2 q web` | formato `NPX3` (abajo); deciman los grupos grandes en Blender y los parte en trozos de piezas enteras con menos de 65 536 vértices: ~2 160 piezas, ~3,9 MB comprimido |
| afiche | `CUARTO=q ASPECTO=0.625 g8_render.py m fin 96 1600 aficheH c2` | 1600×1000, llave fría, recortes azul y verde (las pantallas), el aro desde arriba |

## NPX3
`NPX2` (el de Snake: posiciones u16, color sRGB + emisión en alfa × 4, metal/rugosidad, índices u16/u32) más:
- **flag 32 · piezas**: índice de pieza u16 por vértice + tabla f32 (centro xyz, orden). La web arma un atributo `pc`
  por vértice y la GPU mueve cada pieza entera: vuela desde afuera girando, encaja al rojo y se enfría; con el despiece se
  separa del centro de su zona, más lejos cuanto más tarde se arma (las placas quedan afuera, el esqueleto adentro).
- **flag 64 · UV** u16×2 (pantallas).
- El tercer byte del bloque metal/rugosidad lleva un escalar libre `X`: fase del LED o semilla de la pantalla.
- Decimar con colapso conserva el índice de pieza porque cada pieza es un componente suelto: las aristas nunca juntan
  dos piezas.

## La web (GenosTaller.tsx)
- Zonas colgadas de pivotes: torso fijo (así los mazos de la espalda siguen enchufados al aro), brazos en el hombro,
  cabeza en la base del cuello. La cabeza sigue al cursor y los cables de la nuca se rehacen (Bézier + tubo) cuando gira.
- Ensamble en el sombreador de vértices: `pc.w` es el inicio de cada pieza (orden × 0,8 + azar); al encajar, chispas y un
  golpe metálico (la CPU recorre la lista de llegadas ordenada). Apuntar se hace contra elipsoides invisibles por zona,
  no contra medio millón de triángulos; la pieza bajo el cursor se marca entera (distancia a su centro).
- Clic sobre él: despiece (otro clic lo arma); clic en el vacío: fabrica una pieza con un chorro de chispas desde la
  palma; clic en una pieza: la desarma; doble clic o mantener apretado: abre el pecho (la brasa del 0.01%). Botones
  `despiezar` y `rearmar`; teclado: Enter, X, R, Espacio, D.
- Pantallas: un lienzo de 4×4 baldosas con texto real (estado del ensamble, registro de piezas, osciloscopio, volcado
  hexadecimal, el hexagrama, barras, frases) que se reescribe unas veces por segundo; el sombreador le suma curvatura,
  líneas de barrido y parpadeo. LEDs: parpadeo por fase sin costo de CPU.
- Luz común del cuerpo y del cuarto: llave fría, el aro azul, relleno verde de las pantallas, reflejo de un cuarto falso
  en el metal y la brasa; haz del aro y polvo suspendido en GPU.
- Calidad que se adapta: bajo 32 cuadros sube la escala de render y apaga aberración y grano; bajo 22 apaga el polvo y el haz.

## Tercera vuelta (lo que no era Genos)
- La v2 (cuerpo de luz, merkaba, cuba de resina, Dr. Manhattan) iba más para Metatron. Genos es cyborg: metal, cables,
  mecánica, electrónica; la referencia de proceso es la máscara M11 (dual contouring nítido, piezas que encajan).
- Placas por Voronoi → escamas de reptil; cortes diseñados (sagitales, horizontales por costilla, contornos) → blindaje.
- Rayos que empezaban dentro del cuerpo escondían la placa de circuito, las vértebras y las costillas → marchar desde
  afuera hacia el punto (`por_rayo`).
- Media cara: el interior plateado parecía una segunda cara → interior oscuro con nervaduras y barras estructurales.
- El calor de las piezas en vuelo saturaba todo en blanco → tibias en vuelo, al rojo sólo al encajar.
- Cables colgando entre la cámara y Genos tapaban todo → sólo atrás y a los lados; del lado de la cámara, altos.

## El meñique (g12–g14): una pieza a nivel de película
La vara es la de ILM en Transformers: el Driller de *Dark of the Moon* (≈70.000 piezas, 288 h de render por cuadro),
Devastator (≈52.000 piezas, 72 h por cuadro en IMAX), Optimus (≈10.000). Lo que hace que esas máquinas se vean reales no
es la cantidad sino que **cada pieza es una pieza**: tiene función, se monta en un orden, tiene cantos biselados que
atrapan la luz, su material (pintura con laca, aluminio mecanizado, cromo, bronce, goma, Kapton) y su desgaste. El
meñique se hizo así, con el proceso de las máscaras M10 → M13: arcilla → crítica → ciclo.

| paso | script | qué hace |
|---|---|---|
| modelo | `g12_menique.py m.blend` | ~280 piezas reales en CSG (manifold3d) con bisel por pieza y rig: metacarpo (carcasa octogonal, tren de engranajes que engrana, disipador, motorreductor del tendón en abrazaderas, conector, pasacables, yugo de abducción), tres falanges con placas laterales mecanizadas (bolsillos, rebajes, separadores roscados), articulaciones con perno chavetado, bujes de bronce, arandelas, anillo E, resorte de torsión y encoder (disco ranurado + cabezal), actuadores lineales en MCP y PIP (motor, cuerpo, prensaestopa, vástago cromado, horquilla, pernos con anillo E) apuntados por el rig, amortiguador con resorte en la DIP, tendón en funda Bowden con topes, ojal y anclaje, blindaje en conchas pintadas con avellanados, remaches, rejillas, placa de identificación, cúpulas de nudillo, uña que cierra sobre la pulpa, sensor de 20 taxeles bajo silicona, LED, PCB con QFN, SOT-23, cristal, pasivos 0402 y conector JST, mazo de 6 hilos con precintos, cinta de Kapton que cruza las articulaciones, calcos (G∃NOS, NPX-G05, 0.01%, franjas, marcas de torque). `.json` con el conteo por tipo |
| cables | `g_cables.py` | cada cable es una ruta de puntos anclados a marcos distintos (base, p1, p2, p3, actuadores); se rehace en cada pose (Catmull-Rom + tubo o cinta plana) |
| fotos | `MODO=final POSE=8,16,10,0 PISO=-30 g13_menique_render.py m.blend f 64 1440 heroe,radial,pip,yema,palmar,base` | estudio oscuro: HDRI sólo en reflejos, llave fría, recortes azul y ámbar, piso negro brillante, lente macro con profundidad de campo física (1 unidad = 1 mm). `MODO=arcilla|alambre`, `DESPIECE=k` |
| animación | `g13_menique_render.py m.blend anim/c 24 960 anim` | 8 s: despiece → cada pieza vuelve por su dirección de montaje en orden (estructura, articulaciones, actuadores, electrónica, blindaje, tornillos, calcos), los cables aparecen cuando su recorrido existe → flexión con actuadores y tendón → reposo |
| video | `g14_menique_video.py m.blend anim/ meñique.mp4` | sonido sintetizado al cuadro (un clic por pieza que encaja, golpes graves en las grandes, servos y engranajes en la flexión, pitido del LED), 1080p, rótulo |

### Ciclos
1. Arcilla: la mecánica se arma pero no se lee como dedo (base como caja de motor, guardas que salían como alas, punta
   de cuchilla) → metacarpo octogonal que se angosta, cúpulas elipsoidales con junta de panel contra cada placa.
2. Cables, tendón, Kapton y calcos; materiales.
3. La pintura parecía metal pulido y el aluminio hormigón → pintura azul acero oscura con laca, rayas finas, desgaste
   sólo en los cantos; uña que cierra sobre una pulpa redondeada.
4. Manchas tipo camuflaje → el desgaste se calculaba en toda la placa (ver lecciones).
5. Las "ruedas" de la punta eran las placas laterales de P3 asomando → terminan dentro de la pulpa.

### Lecciones
- El nodo Bevel comparado con la normal real no sirve como máscara de cantos en cáscaras curvas: se activa en toda la
  superficie. Tampoco el ángulo entre caras: el CSG deja triángulos casi degenerados con normales arbitrarias.
- Lo exacto: el modificador Bevel asigna su propio índice de material a las caras que crea (`b.material = 1`); al
  hornear se marca 'canto' **por esquina de cara** (dominio CORNER) y se devuelve todo al material 0. Por vértice, el
  valor se interpola por triángulos enormes y mancha la placa.
- Las cáscaras curvas no se disuelven a n-gonos (`dissolve_limit` arma n-gonos no planos que el bisel corta mal):
  quedan en triángulos, sólo sin degenerados.
- Las luces de área se esconden de la cámara (`visible_camera = False`) y una luz baja se refleja en el piso brillante.
- El rig no deforma nada: los marcos giran, los actuadores se apuntan con Damped Track, el resorte del amortiguador se
  escala con un driver por distancia y los cables se rehacen desde sus anclas.

## La mano (g15–g17): cinco dedos que son el mismo dedo
Como haría un fabricante, los cinco dedos son el módulo del meñique (g12) a distinta escala: índice ×1,10, medio
×1,20, anular ×1,14, meñique ×1,00 y el pulgar ×1,15, montado de costado: su carcasa es el motor de la CMC y su P1 el
metacarpo. g12 hornea cada malla una sola vez y `instanciar(pref, escala, código)` arma un dedo completo (marcos, rig,
resorte, cables y calcos con prefijo) que comparte esas mallas: la escena de ~1.580 piezas se arma en 5 s.

| paso | script | qué hace |
|---|---|---|
| modelo | `g15_mano.py h.blend` | los cinco dedos + la palma (~170 piezas): travesaño de nudillos con ventanas para los conectores y separadores tubulares con su perno hasta la brida de cada dedo, rieles que se angostan hacia la muñeca, espina, puente y cruces; placa de control (SoC con disipador, 5 drivers, capacitores, inductores, conectores de los mazos), barras de cobre; dorso en una placa carpiana y cuatro de metacarpo que convergen con 1,6 mm de junta (nervio en relieve, rejillas, avellanados, placa de identificación con sus calcos); placa palmar con almohadillas abombadas y el emisor hexagrama (copa, lente, hexagrama de luz, bisel con seis tornillos); soporte en ángulo del pulgar; muñeca (brida, rodamiento, disco de acople con 12 pernos, dos conectores circulares con tuerca moleteada, prensaestopas y bota); mazos trenzados de cada dedo a la placa y el grueso que sale por la muñeca y cae al piso con dos cables de potencia. `.json` con el conteo por tipo |
| fotos | `POSE=relajada g16_mano_render.py h.blend f 64 1600 heroe,dorso,palma,pulgar,nudillos,emisor,muneca` | el estudio de g13 alejado 2,4 veces (energía ×2,4²); luz desde abajo sólo en las vistas de la palma; poses `abierta`, `extendida`, `relajada`, `puno`, `senala`, `garra`; `MODO=arcilla|alambre`, `DESPIECE=k` |
| animación | `g16_mano_render.py h.blend anim/c 16 1120 anim` | 12 s: despiece → se arma la palma y después cada dedo del meñique al pulgar → el emisor arranca → ola de dedos → puño → abre |
| video | `g17_mano_video.py h.blend anim/ mano.mp4` | lluvia de clics (uno por pieza, más bajos por la densidad), un soplido por dedo, chispazos y tono del emisor, servos de la ola, acorde de cinco servos con traqueteo y golpe al cerrar el puño, silbido al abrir; 1080p y rótulo |

### Ciclos
1. Arcilla: se lee como mano, pero el pulgar colgaba bajo y paralelo a los dedos, el dorso era una tapa de caja, la
   palma una losa y la muñeca terminaba en una varilla (el mazo recto).
2. Dorso en placas de metacarpo que convergen, con juntas que dejan ver la mecánica; almohadillas abombadas; el mazo
   pasa por un prensaestopas y cae al piso con los cables de potencia.
3. Pulgar definido por vectores (hacia dónde apunta y hacia dónde mira la uña) en lugar de ángulos de Euler: con la uña
   hacia afuera su flexión lo cruza por debajo de la palma (oposición); menos caído; soporte en ángulo al riel.
4. Material: los calcos se leían al revés desde el lado del pulgar. El meñique se diseñó con su lado radial en +x: es
   un meñique izquierdo. La mano pasó a ser la izquierda (ver lecciones). El charco de luz del emisor en el piso se
   veía como mancha desde arriba (se atenúa en las vistas del dorso y en la animación arranca al terminar el
   ensamble); el piso se vuelve satinado lejos para que los reflejos de las luces no dibujen rectángulos; el soporte
   del pulgar pasó a anodizado (el aluminio se quemaba a blanco).

### Lecciones
- Reflejar una colocación sin reflejar la pieza: Sx·R·Sx sigue siendo una rotación. La palma se arma como derecha y se
  refleja entera (`Manifold.mirror`); los dedos no (sus calcos quedarían en espejo): se colocan con x y abducción
  invertidas, y el render refleja vistas, luces y abducción con `scene['espejo']`.
- La orientación de un texto se verifica con una vista ortográfica cenital, no a ojo en una de 3/4: girarlo 180° para
  "arreglarlo" lo dejó al revés justo en las vistas que importan.
- manifold3d sólo rellena polígonos antihorarios: `pol()` los orienta antes de extruir.
- Una malla horneada por pieza, compartida por todas las instancias: cinco dedos cuestan lo mismo que uno.

## El brazo (g18–g20): estilo militar
Pedido: más agresivo y militar, con el lenguaje de Metal Gear Rising y del cyborg de One Punch Man. Se toma como
dirección de arte, no como copia: placas angulares en capas con cantos gastados, hidráulica a la vista, costuras de luz
ámbar, rejillas de calor, marcas de esténcil y franjas de peligro. La identidad sigue siendo NPX-G05 (sin marcas ni
diseños de esas obras).

- **Estilo** (`ESTILO=militar|azul`, militar por defecto en g15/g18): en g12 las cáscaras salen con facetas de ~20° y
  las cúpulas y la uña son poliedros; pintura pavonada casi negra, satinada y casi sin laca; LED ámbar. En la mano las
  placas de metacarpo terminan en cheurón hacia cada dedo y bajo cada junta hay una costura de luz ámbar; el emisor de
  la palma pasa a ámbar. `PINTURAS` admite `(color, escala)`: las del brazo (`pintura_b`, `pintura_titanio_b`) agrandan
  desgaste, rayas y manchas ×6 para que en placas de 200 mm no se vuelvan un granulado gris.
- **g15 es módulo**: `construir(cables_sueltos)` arma la mano y devuelve sus marcos; montada en el brazo, el mazo de la
  muñeca no cae al piso: sigue por el cardán.

| paso | script | qué hace |
|---|---|---|
| modelo | `g18_brazo.py b.blend` | ~310 piezas + la mano (~1.900 en total). Banco de pruebas (placa con anclajes, columna con cartelas y franja de peligro detrás del hombro, pluma cajón). Hombro: placa de montaje, carcasa medial con nervios, motor lateral pintado con ranuras, corona dentada a la vista, tapa con anillo de luz y 16 tornillos, cubo, rodamientos, raíz del brazo, rodamiento de rotación; hombrera de sección facetada en cheurón con dos ranuras de luz, cresta, dos láminas con remaches, esténcil G∃NOS y franjas, dos escapes con brasa. Brazo: brida, viga del húmero alivianada, collar, deltoides, placas lateral (esténcil NPX-G05), medial, frontal (tapa la mitad alta de los bíceps) y posterior, músculos artificiales, bloque hidráulico, conductos de luz. Codo: horquilla, eje, dos tambores de motor de eje hueco con tapa, anillo de luz y prensaestopas, cubo, palancas de bíceps y del olécranon, espolón facetado. Antebrazo: rodamiento de pronación, brida, largueros que se angostan, mamparos, bomba y bloque hidráulico, intercambiador de calor (cobre, brasa, aletas, caños de calor) bajo una rejilla, caja de empalme, placa dorsal facetada con nervio, placas laterales. Muñeca: cardán hueco (anillo, horquillas, pernos con tapa). Cinco cilindros hidráulicos (dos bíceps, tríceps, dos de muñeca) apuntados con Damped Track, con collar, racor, vástago cromado y horquilla; mangueras, cables de potencia y el mazo trenzado que sube por el centro del cardán, cruza el codo por el eje hueco del motor, da la vuelta por fuera del brazo, entra al hombro por el eje del motor lateral y baja por el banco al piso |
| fotos | `POSE=guardia g19_brazo_render.py b.blend f 40 1600 heroe,hombro,codo,antebrazo,muneca,mano,lateral` | estudio de g16 ×5 (energía ×25), piso que se vuelve satinado lejos; poses `guardia`, `canon` (palma al frente, emisor cargado y una luz ámbar delante), `recto`; `MODO=arcilla|alambre`, `DESPIECE=k` |
| animación | `g19_brazo_render.py b.blend anim/c 16 1120 anim` | 12 s: se arma por secciones (banco → hombro → brazo → codo → antebrazo → muñeca → palma → dedos) → golpe → vuelve a la guardia → abre la mano, la palma al frente, el emisor carga y destella. Escribe `c_linea.json` con la llegada de cada pieza y los tiempos de cada evento |
| video | `g20_brazo_video.py anim/ anim/c_linea.json PIEZAS brazo.mp4` | sonido desde esa línea de tiempo: golpes graves y lluvia de clics del ensamble, silbido hidráulico, golpe seco y eco del puñetazo, servos, zumbido de carga y estampido del destello; 1080p y rótulo |

### Ciclos
1. Arcilla: la columna del banco quedaba detrás del brazo y mandaba en el cuadro; la hombrera poliédrica con los dos
   escapes hacia arriba se leía como una cabeza con orejas; el brazo superior, flaco al lado del hombro.
2. Banco detrás del hombro con la pluma a lo largo de y; hombrera de sección facetada (como una placa de chapa) con
   láminas debajo; escapes cortos, atrás y casi horizontales.
3. Material: la pintura se veía gris y brillante y las rayas, pensadas para un dedo de 30 mm, granulaban las placas
   grandes → más oscura, casi sin laca y con escala de textura por pintura. Antebrazo y brazo más anchos, placa frontal
   sobre los bíceps, cuatro músculos por lado, hombrera en cheurón.
4. La rejilla tapaba el intercambiador → lamas oscuras a 45° y brasa más fuerte; en la pose cañón, luz ámbar delante
   de la palma.

### Lecciones
- `bpy.data.objects.new` puede fallar con `MemoryError: couldn't create BPy_rna object` con un nombre que acaba de
  liberarse (los `_h_` del horneado): crear con otro nombre y renombrar (`objeto()` en g18).
- Un `np.int64` dentro de una lista guardada como propiedad de objeto no queda como número: convertir a `float`.
- Una cáscara extruida con escala distinta en x y z tuerce sus facetas; con escala uniforme quedan planas y se puede
  calcular la faceta exacta para tornillos y calcos (`faceta()`).
- Un cable que cruza una articulación por un punto de su eje no se estira al girarla: el mazo pasa por el eje hueco
  del codo y del hombro.

## El cuerpo (g21–g23): torso, cabeza y la v4 de la web
Pedido: seguir igual con el torso y la cabeza completos y reemplazar a Genos en su perfil. Mismo proceso que el meñique
(piezas funcionales reales en CSG, arcilla → alambre → material → fotos) y mismo estilo que el brazo.

- **Brazos**: el izquierdo es el de g18 sin banco (`SIN_BANCO=1`: el mazo trenzado termina adentro del hombro). g21 lo
  agrega dos veces desde el .blend; el derecho cuelga de un vacío con escala (−1, 1, 1) y se le ocultan los esténciles
  (se leerían al revés). Las rutas de los cables se renombran a los marcos de cada copia.
- **Torso**: envolvente de secciones superelípticas por altura (ancho, frente, espalda; hombros a ±290 mm). Cada placa
  es un parche de la envolvente: casco convexo de la grilla de afuera y la de la envolvente, menos el cono hacia el eje
  → cáscara facetada con cantos radiales. El núcleo hexagrama (vaso, bisel, seis tornillos, vidrio, dos compuertas,
  brasa) recorta su ventana en el pecho, el esternón, el abdomen y el casco interior.
- **Cabeza**: la media cara sintética es el campo de g1 (malla canónica de MediaPipe) ×1,4, cacheado en
  `cabeza_campos_v2.npz`; la media máscara facetada es esa misma piel reflejada, decimada a ~700 triángulos y partida en
  paneles (frente, ceja, pómulo, quijada) con huecos para el ojo lente y la boca. El marco `cabeza` va ×1,12.
- **Mazos**: cada enchufe de la espalda y de la nuca sale como tres cables gruesos; el JSON los expande a 24 anclas.

| paso | script | qué hace |
|---|---|---|
| brazo | `SIN_BANCO=1 g18_brazo.py brazo_cuerpo.blend` | ~1.870 piezas, sin banco |
| modelo | `g21_cuerpo.py brazo_cuerpo.blend k.blend` | v5: ~470 piezas propias + los dos brazos (~4.460), pose `cuelga` (`POSE_CUERPO`). Casco: cráneo oscuro por placas (corona, frontal, sienes, nuca, occipital, quijadas) sobre un núcleo, cresta, ceja color hueso en V con quilla, visor hundido con banda ámbar en V, iris hexagrama (ojo derecho) y pupila, pico de cuatro placas hueso (dos niveles, ranuras), mentón oscuro con rejilla, articulación de la mandíbula con cilindro, ventilaciones, sensor redondo con antena (derecha), óptica lateral (izquierda), 12 rastas de cable con enchufe y casquillos, dos enchufes de los mazos del techo. Cuello: columna con anillos, gola de tres anillos sobre el yugo, cuatro cilindros, dos mangueras al mentón, mazo de la nuca. Torso: envolvente con quilla, yugo de tres placas por lado con juntas de luz, pecho en dos capas, esternón, abdomen central saliente, costados hundidos, flancos, escápulas, lumbares, cadera, cinturón con cuatro cartucheras y hebilla, mangueras con abrazaderas, columna, costillas, mamparos, núcleo. Brazos: brazales del húmero (frente, lado, atrás) y del antebrazo, guardas del hombro. Calcos proyectados (05, G05, Δ, NPX, código de barras, franjas). Seis mazos de cinco cables en la cintura. Escribe `k.json` |
| fotos | `g22_cuerpo_render.py k.blend f 96 1600 heroe,cara,pecho,frente,tres4,perfil_cara,espalda` | estudio de g19 llevado a ~2 m (×8); poses `cuelga` (la de la web), `ofrece`, `guardia`, `canon`; `CABEZA=yaw,pitch` (por defecto 0,−6: la cabeza un poco baja), `MODO=arcilla\|alambre`, `DESPIECE=k` |
| cuarto | `EG=0.001 g9_cuarto.py q5 m5` | el mismo cuarto con este cuerpo (×0,001: los ojos siguen a 2,75 m); `m5/mecanico.json` es `{"anclas": k.json.anclas}` |
| web | `g23_web.py k.blend q4 web4` | `NPX3` v4: zona por ancestro (`raiz_brazo_d` → bd, `raiz_brazo_i` → bi, `cabeza` → cb, el resto to); brasa, compuertas y visor (con el iris) como partes `g_*` (el visor late cuando fabrica); el vidrio no se exporta (opaco taparía el hexagrama); decimado por zona (`T_TO` 240k, `T_BRAZO` 210k cada uno, `T_CB` 110k triángulos): v5 ~4.400 piezas, 5,4 MB comprimido; `MEDIR` sólo cuenta. El manifiesto suma `cuello` (pivote de la cabeza), `palma` y `normal_palma` (de dónde salen las chispas) y `version: 4` |

En `GenosTaller.tsx` la v4 sólo cambió dos cosas: el pivote de la cabeza sale de `genos.cuello` y las compuertas del
pecho se corren 30 mm (13 en la v3). La escala del cuerpo ya venía del cuarto (`escala_cuerpo`).

### Ciclos
1. Arcilla: torso angosto de títere al lado de los hombros del brazo → envolvente más ancha, hombros a ±290.
2. Placas del cráneo como cajas que flotaban → parches ajustados al elipsoide, más delgadas; estrías más finas.
3. Media máscara de cascos convexos (cuadrada) → la piel reflejada, decimada y partida en paneles. Mazos flacos → tres
   cables gruesos por enchufe. Cabeza chica para el cuerpo → ×1,12.
4. El núcleo se veía apagado: el casco interior tapaba la ventana → recortarla también ahí.
5. Web: el cuerpo se veía plateado → el desgaste de cantos horneado por vértice aclaraba placas enteras (pocas caras por
   placa); se sacó.

### Lecciones
- `bpy.data.libraries.load`: pasarle a `dst.objects` una copia (`list(nombres)`); Blender reemplaza la lista en el
  lugar por los objetos y la lista original deja de tener nombres.
- El desgaste por vértice sólo funciona con mallas densas; en la web, sin él.
- Un brazo reflejado con un vacío de escala negativa conserva el rig y los cables; lo único que hay que tocar son los
  textos.

### v5: rediseño con referencias
Crítica: «el concepto va bien pero el diseño es pésimo, casi ridículo, con ese rostro y proporciones», con cinco
referencias de cyborgs militares (casco cerrado con visor, cables como rastas, hombros masivos, estarcidos). Se toman como
dirección de arte, no se copian: sin sus marcas, números ni logotipos; los estarcidos son de Genos (05, G05, NPX, Δ).
- La media cara de maniquí y la máscara facetada (papel arrugado) → casco cerrado. Primero, una máscara convexa que
  seguía el cráneo: un huevo blanco con una ranura. Después, piezas macizas definidas por su planta: ceja pesada en V con
  quilla, visor hundido, pico angosto de cuatro placas, mentón oscuro, articulación de la mandíbula; corona oscura, así el
  hueso queda sólo en la cara.
- Cabeza enorme (×1,4 y ×1,12) sobre un cuello largo y flaco → casco de ~170 × 250 mm, torso 40 mm más alto, cuello corto
  con gola a la vista sobre el yugo.
- Torso barril con los motores del hombro como orejeras → yugo de tres placas que sube del hombro al cuello, quilla en el
  esternón, pecho en dos capas, cintura más angosta, abdomen central saliente con los costados hundidos, guardas del
  hombro delante y detrás de los motores.
- Brazos esqueléticos al lado del torso → brazales del húmero y del antebrazo (en los marcos de cada copia del brazo).
- La cruz de luz del abdomen y la falda de cables de colores → luz sólo en el visor, el núcleo, las juntas del yugo y la
  hebilla; mazos de cables negros con alguno ámbar.
- Pose: colgado con los brazos caídos y las manos a medio cerrar (`cuelga`); la cabeza un poco baja en las fotos.

Lecciones de la v5:
- `CrossSection` de manifold3d con el polígono en sentido horario queda vacío (regla de relleno positiva): el visor no
  cortaba nada. Los polígonos, antihorarios.
- Para quien lo mira de frente, la derecha de la pantalla es −x: los calcos se orientan con eso (si no, salen al revés).
- Un calco plano sobre placas facetadas flota en las aristas: proyectar cada vértice sobre la pieza con un rayo
  (`BVHTree`) y levantarlo 0,35 mm.
- Una máscara que sigue una superficie redonda se lee como un huevo; la agresividad sale de la planta (quilla, V) y de
  piezas separadas con juntas, no de la superficie.

### v6: siguientes ciclos
- Espalda: la columna se veía como un cierre → mochila de energía entre las escápulas (carcasa, tapa con rejilla, luz
  vertical, tornillos); los cuatro mazos del techo salen de su lomo (las anclas `techo` ya no están en las escápulas) y
  suben hacia atrás. Bajo la mochila, el espinazo en placas segmentadas.
- Abdomen: la grilla de rectángulos se leía como una heladera → bandas en cheurón (`parche(..., v=16)` baja el borde
  hacia el centro del frente) y una pelvis delantera que cierra el hueco sobre el cinturón.
- Casco: cresta en seis aletas que crecen hacia la nuca, Δ ámbar en la ceja, tornillos en la ceja y el pico.
- Rastas: con el giro de la web (±0,32 rad y ±0,3 de inclinación, pivote en el cuello) atravesaban la espalda hasta 87 mm.
  `g24_rastas_check.py k.blend` (BVH del torso, distancia con signo de cada vértice de las rastas en los nueve extremos) → rastas rígidas
  y cortas que caen hacia atrás por encima del yugo y la mochila: en el peor caso quedan a 28 mm.

## Historia: v1 y v2 (cuerpo de luz y la Forja)
Genos como ser trascendente: un cuerpo de luz azul con costuras que brillan, una retícula celular bajo la piel, ojos de luz
sin pupila (el derecho con el hexagrama) y el núcleo del pecho con el hexagrama y, detrás de dos compuertas, la brasa
cálida del 0.01%: lo único que no es azul. Flotaba sobre la cuba de resina de su taller, dentro de una merkaba. El
componente de esa versión (`GenosForja.tsx`) y sus datos se reemplazaron por la v3; g1 y g2 siguen siendo la base de la
v3 (anatomía, núcleo, brasa, compuertas, ojo hexagrama) y g3–g6 quedan como receta de la v2.

La cara parte de la malla canónica de rostro de MediaPipe (Apache 2.0), que ya viene en `node_modules/mind-ar`: se
subdivide y se vuelve un campo implícito; el resto (cráneo, cuello, torso, piezas, taller) es procedural.

## v1–v2: orden
| paso | script | qué hace |
|---|---|---|
| cuerpo | `g1_cuerpo.py c1 0.8 1.6 0.8` | cara de puntos orientados (media de distancias punto-plano con peso de soporte compacto: sin saltos al cambiar de vecinos) recortada por su contorno frontal, cráneo y occipital, cuello con esternocleidomastoideos, arco superciliar, pómulos planos y mentón esculpidos encima, módulos de oído como discos al ras, ojos abiertos en almendra; torso atlético liso hasta la cadera (pectorales anchos y planos, serratos, oblicuos, abdominales sutiles, cintura que se angosta, pelvis); brazos aparte (giran en el hombro) con la mano abierta, palma arriba: palma ahuecada, cuatro dedos de tres falanges con curva creciente, pulgar que se cierra hacia el índice; pocas costuras que siguen la anatomía (sagital desde la coronilla, trazas de las sienes, lágrimas bajo los ojos, conducto núcleo → axila, deltoides, cadera, esternón, columna, articulaciones del brazo); alojamiento del núcleo en el esternón |
| arcilla | `ARCILLA=1 ASPECTO=1 g_render.py c1 r/a 24 640 frente,tres4,perfil,caraf,cara,carap` | renders grises para juzgar la forma (derivado de `snake/s_render.py`) |
| detalle | `g2_detalle.py c1 c2` | color y emisión por vértice (las costuras de g1 pasan a ser líneas de luz), anillo de luz en los oídos; en los brazos, un conducto de luz pegado a la superficie (polilínea que se proyecta y alisa sobre la malla) del hombro a la palma, el hexagrama en cada palma y las yemas tibias; ojos con el hexagrama grabado en el derecho; núcleo (disco, hexagrama en relieve luminoso, abertura), bisel, brasa, dos compuertas, collar con línea de luz |
| prueba | `g3_render.py c2 r/a 32 640 frente,tres4,cara,pecho,ojo` | Cycles: piel con subsuperficie azul, borde y retícula Voronoi que brillan (`RIMK`, `RETK`, `RETW`), resplandor en posproducción |
| Forja | `g4_forja.py forja` | metros, z arriba: losetas hexagonales con seis canales de luz hacia la cuba, cuba con pared, costillas y luces, superficie de resina en anillos, cuatro brazos robóticos dormidos con franjas apagadas, anillo de diez pilares con franjas, vigas y cables, merkaba de eje vertical (de frente se ve el hexagrama), tres órbitas y siete fragmentos (tetra, octa, cubo, ico, dodeca, engranaje, retícula impresa) con aristas de luz |
| póster | `g5_poster.py c2 forja poster.png 96 1600` | Genos ×2,4 (ojos a 3,1 m) sobre la cuba; la cintura se deshace en luz (ruido + altura, borde que brilla); polvo de luz que cae a la cuba; haz cenital falso; `ABRIR=1` abre el pecho; `CAM`, `MIRA`, `LENTE` |
| web | `g6_web.py c2 forja web` | formato `NPX2` (el de Snake): Genos en mm con color + emisión (alfa × 4) + metal/rugosidad, decimado en Blender conservando atributos; la Forja en metros; `forja.json` con la escala, la altura, el núcleo y los fragmentos |

## La web de la v2 (GenosForja.tsx, reemplazada)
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
