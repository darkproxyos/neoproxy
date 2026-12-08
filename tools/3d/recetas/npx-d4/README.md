# Receta NPX-D4 · D — de dos IA de imagen a 3D a una máscara de cara imprimible

Reproduce la máscara de D: fusión de **TRELLIS** (diseño, textura) y **Hunyuan3D** (volumen), re-esculpida y llevada a
producción en 30 ciclos. Requiere el entorno del taller (`tools/3d/setup.sh`: Blender 5 como módulo, manifold3d, trimesh…).

Carpeta de trabajo `SP` (fuera del repo): `trellis_in/d_trellis.glb`, `hunyuan_in/d_hunyuan.glb`, `fusion/`, `faz/`
(opcional `npx5/anat/ref/referencia_d.jpg` para la lámina de comparación).

## Orden
| paso | script | qué hace |
|---|---|---|
| fusión | `f1_cargar.py SP`, `f2_alinear.py SP` | ejes glTF → taller, corte de base/poste, ICP con escala de TRELLIS sobre Hunyuan |
| | `f3_ojos.py SP` | rayos con textura: ojos y Δ con coordenadas exactas |
| | `f4_fundir.py SP 0.6 1200000` | Hunyuan cortado y suavizado + TRELLIS con Solidify → remesh por vóxel = unión |
| cara | `g1_sim.py SP` | simetría (cada mitad espejada); se usa `sim_izq` |
| | `g0_macizo.py SP` | rellena el cuenco abierto detrás de la cara |
| | `g2_calce.py SP`, `g2b_cortes.py SP s rot avance` | calce de máscara: ojos de D sobre los del usuario; cortes de control |
| | `g_tex.py SP` | muestras de textura TRELLIS con pasa-altos (pinceladas → relieve) |
| ciclos | `corre.sh SP 1 N "nota"` | forma → escultura → cortes → atributos → análisis (`bitacora.json`) |
| demonio | `g4d_demonio.py SP` (o `corre.sh SP 25 …`) | pliegues de gruñido, nasolabial, fosas y alas, ceño en V, cuencas, mandíbula ósea, enfoque en dos escalas; colmillos y encías como barridos cerrados de sección de lente; D8: gruñido de 7 pliegues, comisura y labio inferior marcados, 2 cuernos de carnero desde las sienes y corona orgánica de 5 púas (barridos Bézier de sección elíptica con quilla, raíz en el borde de la frente); remesh único volumétrico |
| micro | `g4e_micro.py SP` (o `corre.sh SP 26 …`) | D8: fibras Giger (campo de direcciones anatómico por tensores → integral de línea sobre ruido en dos escalas, atenuadas en paredes finas y junto a la boca; `CUERO=1` vuelve al cuero Voronoi), venas, anillos de cuerno, rejilla hex y rayones en la placa, estrías de colmillo, trenza de cable (0,1–1 mm) |
| ojos D7 | `g4f_ojos.py SP` (o `corre.sh SP 27 …`) | D7 cyborg: 8 ojos en racimo (2 de visión con domo transparente, 6 LED de 5 mm con iris calado), biseles de un solo perfil, carne que abraza el bisel (hinchazón, pliegues, manga con grietas de cuero), relleno de la cuenca vieja, ranuras para fibra óptica de brillo lateral; `ojos.json` |
| reel | `g11_reel.py SP salida muestras ancho todo` → `g12_post.py entrada salida` → `g13_sonido.py plan.json sonido.wav` | reel vertical 9:16: 5 planos, encendido de LEDs, barrido de luz, humo vivo, brasas junto al lente, arcos; posproducción (bloom, destello anamórfico, aberración, glitch en cortes, títulos que se decodifican) y sonido sintetizado sincronizado con `plan.json`. HDRI y tipografías: paquetes npm `@pmndrs/assets` (CC0) y `@fontsource/{michroma,rajdhani,share-tech-mono}` (OFL) desempacados en `SP/reel/dl` |
| | `diag_cruces.py malla.npz …` | autointersecciones por ojo/zona (BVH de Blender) |
| | `sanea.py entrada.npz salida.npz` | quita astillas sueltas que deja el simplify (g4c ya lo usa); el resto de sus funciones de reparación de pliegues quedan como registro: rellenar o alisar los pliegues de 0,1 mm creó más cruces de los que quitó |
| | `g6_empaque_d8.py SP` | ficha `npx-d8.json`, lámina contra la referencia, evolución D7 → D8, rúbrica, zip |
| web | `g18_web.py SP salida [caras] [tex]` | D para el perfil web (`/proxyverse/d`, `components/proxyverse/AgentFaceViewer.tsx`): malla de 100 k caras, UV cortado sobre una copia alisada, color / normales / metal-rugosidad horneados desde la malla de producción, gestos de `expresiones.py` como morph targets dispersos, piezas de ojo por ojo; binario `NPXD` + `d8.json` + WebP (2K y 1K) |
| | `g19_poster.py SP salida.png muestras ancho` | póster del perfil: rostro completo de frente en Cycles con el mismo encuadre que la cámara del visor |
| | `expresiones.py` | respira · ceño · gruñido · mandíbula · entrecierra como campos de desplazamiento en mm (los comparten la web y la animación) |
| | `g6_empaque_d7.py SP` | ficha `npx-d7.json`, lámina contra la referencia, evolución, rúbrica profesional, zip |
| FX | `g5_fx.py SP prefijo muestras ancho vistas` | luz real de LEDs, humo volumétrico, brasas, arcos en el halo, macros (`macro_boca`, `macro_ojo`, `macro_placa`, `macro_cuerno`), `ARCILLA=1`, `SIN_HUMO=1`, posproducción |
| | `g8_impresion.py`, `g9_soporte.py`, `g10_qa.py` | orientación y estimación de impresión, probeta, soporte y halo, control de calidad |
| | `g5_render.py SP prefijo muestras ancho vistas` | render de exhibición (vistas: heroe, frente, perfil, detalle, tres4, interior, giro) |
| | `g6_empaque.py SP` | ficha `npx-d4.json`, láminas, zip |

`cav.py` es la cavidad compartida (cabeza + 5 mm con alivio). `CICLOS.py` lista los 30 ciclos y `GUIA.md` es la guía de
impresión, electrónica, armado y pintura.

## Lecciones (ver también el skill taller-3d)
- Microdetalle: aplicarlo después del remesh fino (0,2 mm) y sin volver a remallar; < 0,4 mm se ablanda en FDM 0,4 (mejor
  boquilla 0,2 o resina). El espesor medido baja un poco en las grietas: mirar los grupos, no el porcentaje.
- FX: las emisiones fuertes saturan a blanco con AgX (brasas, arcos): emisión baja y tamaño mayor para que el
  desenfoque haga bokeh; humo con densidad ~5e-5 por mm, más denso aplana el contraste.
- Piezas nuevas que envuelven a las viejas casi tocándolas (dientes nuevos sobre los de la IA): la booleana deja cientos
  de astillas (346). Unir en Blender y hacer un único remesh por vóxel (0,24 mm) las deja limpias (2) y conserva filos.
- Dientes: sección de lente (vesica) barrida a lo largo de una Bézier, cerrada con tapas = aristas cortantes reales; el
  perfil (1 − t^1,6)(1 − t)^0,35 da cuerpo cónico y punta, no aguja. Revisar siempre en arcilla con luz rasante.
- Cortadores que se tocan cara con cara (agujero + túnel, ventana + bolsillo) dejan astillas y autointersecciones:
  solaparlos 0,3 mm. Restar una superficie casi coincidente (cavidad re-mallada) también: hacerlo solo donde hace falta.
- `Manifold.simplify(0.005)` limpia astillas de booleanas sin perder estanqueidad.
- El espesor medido por rayos junto a bordes redondeados es chico por definición: mirar los grupos, no solo el porcentaje.
- Los LED se colocan con rayo frontal; un rayo radial cae en superficies rasantes cerca de las ventanas.
- Cortadores coincidentes en piezas nuevas (bisel con la misma abertura que la perforación, chaflán unido cara con cara,
  tornillos a 0,02 mm de un borde) dejan vértices duplicados que se tocan: 4004 "cruces" en el QA. Un solo perfil de
  revolución por bisel y que la perforación defina la abertura → 0.
- Las mallas de campo (contorno dual) pueden traer cruces propios con astillas de 0,05 mm; una unión los hereda.
  Comprobar con BVH y regenerar con otra grilla (desfase/resolución) hasta que salgan limpias.
- Un relleno recortado por la cavidad necesita una caja de recorte que cubra todo el relleno: con la caja corta la cola
  quedó dentro de la cara (holgura −9 mm). Mirar siempre `holgura_min_mm` después de tocar el interior.
- La visión se mide como cono continuo desde la pupila; contar rayos sueltos por cualquier abertura infla el número.
- La manga de carne con ruido de senos periódicos parece tela; ruido irregular + grietas de la misma escala que la piel
  la funden con la escultura.
- Web (D8): smart project sobre la malla con relieve hace una isla por triángulo (textura inútil, costuras por todos lados);
  cortar el UV en una copia muy alisada de la misma malla y devolver la forma real antes de hornear da islas grandes y
  baja los vértices partidos de 111 k a 61 k. En Babylon con `useRightHandedSystem` las caras salen al revés con el
  orden antihorario de trimesh/Blender: el visor invierte el orden al leer. Normales horneadas por Blender (OpenGL) con
  tangentes MikkTSpace exportadas: sin invertir X ni Y.
- Pliegues de 0,1 mm que dejan las booleanas (pares cruzados): no rellenar ni alisar a ciegas — en zonas estrechas
  (comisura, surcos de fibra) ambos arreglos juntan las dos caras y crean más cruces. Un slicer los ignora; se dejan
  anotados en el QA.
