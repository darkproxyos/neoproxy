// ARSENAL · ESPADAS — catálogo de modelos y su bitácora. Cada modelo nuevo o cada versión nueva de
// uno existente se agrega acá: la página de la sección se arma sola con esto.

export type Version = { v: string; fecha: string; titulo: string; cambios: string[] }
export type Modelo = {
  codigo: string; nombre: string; href: string; tipo: string
  estado: 'imprimible' | 'en el taller'; version: string; imagen: string | null; acento: string
  resumen: string; ficha: [string, string][]; bitacora: Version[]
}

export const MODELOS: Modelo[] = [
  {
    codigo: 'NPX-M', nombre: 'ARMERÍA', href: '/arsenal/espadas/armeria', tipo: 'Espada modular · 30 hojas, 30 guardas, 30 mangos, 30 pomos',
    estado: 'imprimible', version: '1.0', imagen: '/arsenal/npx-m-armeria.jpg', acento: '#9fd0ff',
    resumen: 'Una espada que se arma con cuatro piezas de un catálogo de 120 y se imprime por partes. Todas cumplen el estándar de acople NPX-A1 (ricasso, espiga, collares, llave y una varilla M5 que lo aprieta todo), así que cualquier hoja entra en cualquier guarda y cualquier mango toma cualquier pomo: 810 000 espadas, comprobadas pareja por pareja.',
    ficha: [
      ['Piezas', '30 hojas (480–900 mm), 30 guardas (de barra y tsubas), 30 mangos (100–270 mm), 30 pomos con remate'],
      ['Combinaciones', '810 000; se comprueban las 3600 parejas que se tocan'],
      ['Impresión', 'sin soportes; la hoja en tramos con colas de milano para camas de 220, 256 o 300 mm'],
      ['Herrajes', 'varilla roscada M5, 2 tuercas, 1 arandela, varilla de carbono de 3 o 4 mm, filamento de 1,75 mm'],
    ],
    bitacora: [{
      v: '1.0', fecha: '2026-11-29', titulo: 'Primera versión: 120 piezas intercambiables y un estándar de acople',
      cambios: [
        'Estándar NPX-A1: ricasso de 40 × 13, espiga de 20 × 11 × 80, buje de 20 mm, collares C1 y C2, llave de 14 × 9 y varilla M5 con tuercas en la espiga y en el pomo. Cada familia tiene además un pasillo reservado.',
        'Generadores de hojas (9 puntas, 6 secciones, microbisel, acanaladuras, calados, sierra, muescas, placas, líneas de panel, incrustaciones), guardas de barra y tsubas, mangos con 9 texturas y pomos con 8 remates.',
        'Verificación nueva: conformidad con calibres, voladizos de impresión (distingue puentes de voladizos) y prueba de todo el catálogo: 120 piezas y 3600 parejas.',
        'Diez espadas firmadas, una por agente de NeoProxy y tres más.',
      ],
    }],
  },
  {
    codigo: 'NPX-05', nombre: 'ARDID', href: '/arsenal/espadas/ardid', tipo: 'La espada de Trickster · katana de alta tecnología',
    estado: 'imprimible', version: '1.0', imagen: '/arsenal/npx-05-ardid.jpg', acento: '#b46bff',
    resumen: 'Una katana curva con un filo de luz cuyo borde es un hamon en zigzag, un lomo blindado por diecisiete aletas graduadas que dejan escapar luz, una punta de aguja con contrafilo y una guarda mecánica: ojo a presión, dos garras, un gatillo que la enciende y tres triángulos que flotan sobre filamento.',
    ficha: [
      ['Largo', '~1 m (hoja de 640 a 860 mm, curva honda o suave)'],
      ['Piezas', '~28 archivos sin soportes (las 17 aletas en una bandeja); cama mínima de 220 mm'],
      ['Luz', 'tira LED lateral (filo), fibra de brillo lateral (lomo), LED en el ojo y en el pomo; se enciende con el gatillo'],
      ['Herrajes', 'varilla de carbono de 4 mm, 8 tornillos M3, 3 trozos de filamento de 1,75 mm, cordón de 4 mm'],
    ],
    bitacora: [{
      v: '1.0', fecha: '2026-11-29', titulo: 'Primera versión: de una imagen generada a una pieza que se arma, mejor que la imagen',
      cambios: [
        'Diseño a partir de una imagen generada en varias rondas; el generador resolvió lo que la imagen no pudo: la curva, la punta de aguja con contrafilo y las aletas graduadas.',
        'El hamon es el borde real del filo de luz (temple «togari», en zigzag irregular), no una línea pintada.',
        'Gatillo funcional (pulsador con enclavamiento), triángulos sobre pasadores de filamento, ojo a presión con LED.',
        'Proceso: índice de segmentos en el motor 2D (verificación de 16,9 a 1,4 s), comprobación de paredes finas, colas de milano que se adaptan al espacio, bandeja de impresión para piezas chicas, búsqueda de la varilla con comprobación de los cables.',
      ],
    }],
  },
  {
    codigo: 'NPX-04', nombre: 'BRASA', href: '/arsenal/espadas/brasa', tipo: 'La espada de Genos · herramienta industrial de un filo',
    estado: 'imprimible', version: '1.1', imagen: '/arsenal/npx-04-brasa.jpg', acento: '#ff4d5e',
    resumen: 'Lomo escalonado, un filo de luz translúcido encastrado e iluminado desde atrás, un cuerpo atornillado con un pistón a la vista, una manguera que lleva los cables y un pomo de garra que protege el USB-C. Cada detalle que parece decoración tiene una función. Con visor físico: metal, desgaste y reflejos de estudio.',
    ficha: [
      ['Largo', '~1 m (hoja de 560 a 900 mm)'],
      ['Piezas', '21 archivos, sin soportes; cama mínima de 220 mm'],
      ['Luz', 'tira LED lateral de 5 V detrás del filo, 18650 en el mango, carga USB-C'],
      ['Herrajes', 'varilla de 4 mm, 7 tornillos M3, manguera de silicona de 6 mm'],
      ['Puntas', 'tanto facetada, cuchillo curva'],
    ],
    bitacora: [{
      v: '1.1', fecha: '2026-11-29', titulo: 'Holguras medidas, piezas sueltas y cómo se siente',
      cambios: [
        'Tres holguras según la función (deslizante, de presión, de paso) en vez de una sola, y la probeta de calibración que mide las de tu impresora: los generadores las usan y lo anotan en el JSON.',
        'La verificación detecta cualquier parte que el mallado deje suelta (antes se descartaba en silencio).',
        'Inercia alrededor de la mano y centro de percusión, además de la masa y el balance.',
        'JSON con versión del generador, huella de los parámetros, origen de cada número, receta del laminador y gramos de filamento por color.',
        'La detección encontró una astilla de 21 mm³ en la punta: la ranura del filo de luz cortaba la lámina de lado a lado. Ahora el filo de luz termina donde la faceta todavía deja pared.',
        'Con la luz encendida, la masa ya no cuenta un lastre que no cabe: la bahía es de la batería.',
      ],
    }, {
      v: '1.0', fecha: '2026-11-29', titulo: 'Primera versión: de una referencia a una pieza que se arma',
      cambios: [
        'Diseño a partir del lenguaje de una imagen de referencia: cada rasgo traducido a una función y a una forma imprimible.',
        'Filo de luz: tira translúcida con lengüeta en una ranura entre las láminas y un canal para una tira LED lateral; el canal termina donde la punta le dejaría menos de 1,2 mm de pared.',
        'Ventana bajo el lomo con puentes rebajados: desde afuera es una ranura larga y cada tramo queda de una pieza.',
        'Cuerpo de dos mitades que encierra la raíz, con pistón atrapado en cunas, placas de color y 4 tornillos M3 reales.',
        'Mango ergonómico con apoyos para los dedos, cuadriculado, bahía de 18650 y garra que protege el puerto de carga.',
        'Visor nuevo (PBR): metal y rugosidad, desgaste generado, reflejos de estudio, resplandor y tonemapping.',
      ],
    }],
  },
  {
    codigo: 'NPX-03', nombre: 'EIDOS', href: '/arsenal/espadas/eidos', tipo: 'La espada de Prototype · concepto ontológico',
    estado: 'imprimible', version: '1.1', imagen: '/arsenal/npx-03-eidos.jpg', acento: '#b98cff',
    resumen: 'Forma antes que materia. Cada parte es el residuo de un agente: hoja de dos rieles (Genos), cisura con un núcleo translúcido (Trickster), halo atornillado con un ojo (Metatron), mango de doble hélice (Snake), pomo Δ (D). Se imprime hoy en PLA con todos sus puertos y crece por estados sin reimprimirse.',
    ficha: [
      ['Largo', '~1,2 m (hoja de 560 a 1000 mm)'],
      ['Estados', '0 latente (PLA) · 1 despierta (fibra óptica) · 2 consciente (ESP32 + IMU + 18650) · 3 madura (carbono)'],
      ['Puertos', 'túneles de fibra, cámara bajo el ojo, bahía 18650, USB-C, canales de varilla'],
      ['Balance', 'calculado con las piezas reales; el lastre va en un cartucho del tamaño de una 18650'],
    ],
    bitacora: [{
      v: '1.1', fecha: '2026-11-29', titulo: 'Holguras medidas, piezas sueltas y cómo se siente',
      cambios: [
        'Tres holguras según la función (deslizante, de presión, de paso) en vez de una sola, y la probeta de calibración que mide las de tu impresora: los generadores las usan y lo anotan en el JSON.',
        'La verificación detecta cualquier parte que el mallado deje suelta (antes se descartaba en silencio).',
        'Inercia alrededor de la mano y centro de percusión, además de la masa y el balance.',
        'JSON con versión del generador, huella de los parámetros, origen de cada número, receta del laminador y gramos de filamento por color.',
        'SVG del núcleo con compensación del corte del láser (kerf) a elección.',
        'MOSFET del estado 2: AO3400 (SOT-23, especificado a 2,5 V de gate) en vez de un TO-220 que no entra en la cámara.',
      ],
    }, {
      v: '1.0', fecha: '2026-11-28', titulo: 'Primera versión: de la ontología a la impresión',
      cambios: [
        'Concepto: la espada de Prototype, con cada parte como residuo de un agente del canon.',
        'Hoja de dos rieles con una cisura abierta, costillas en progresión geométrica y un núcleo translúcido grabado en Morse.',
        'Halo en el plano de la hoja, con un ojo removible sobre una cámara para la electrónica; sus cuatro radios son sus tornillos.',
        'Mango de doble hélice imprimible sin soportes; pomo Δ con anillo tórico y ranura USB-C.',
        'Estados 0 a 3: las mismas piezas aceptan fibra, ESP32, sensores, batería y carbono sin reimprimirse.',
        'Centro de masa calculado y lastre sugerido; SVG del núcleo para cortarlo en acrílico.',
      ],
    }],
  },
  {
    codigo: 'NPX-02', nombre: 'VÉRTICE', href: '/arsenal/espadas/vertice', tipo: 'Espada mecánica de mano y media',
    estado: 'imprimible', version: '2.0', imagen: '/arsenal/npx-02-vertice.jpg', acento: '#ff4d5e',
    resumen: 'Núcleo de dos láminas con las uniones desfasadas, filo biselado de otro color, blindajes que tapan y atan cada unión, guarda de garras con un dial de reactor que se enciende, y una varilla interior que se ve por las ventanas.',
    ficha: [
      ['Largo', '~1,1 m (hoja de 500 a 1000 mm)'],
      ['Piezas', '28 archivos, todas planas y sin soportes'],
      ['Colores', '6 filamentos, sin pintar'],
      ['Herrajes', 'varilla de 4 mm, clavijas de filamento, fibra óptica de 2 mm, LED y pila, manguera de 6 mm'],
      ['Puntas', 'cincel, tanto, espolón'],
    ],
    bitacora: [{
      v: '2.0', fecha: '2026-11-28', titulo: 'Primera versión: aristas vivas y estructura en capas',
      cambios: [
        'Mallas con dual contouring y normales exactas del campo: caras planas y cantos vivos (la v1 salía redondeada).',
        'Simplificación por métricas de error cuadrático: una cara plana queda en pocos triángulos; STL livianos.',
        'Núcleo en dos láminas con las uniones de A y B desfasadas; cada unión, una cola de milano en el plano.',
        'Filo de otro color, biselado hasta 1,2 mm, encajado con colas de milano chicas.',
        'Blindajes sobre cada par de uniones, atados con clavijas de filamento; placa de matrícula grabada.',
        'Varilla de 4 mm de la punta al pomo, a la vista por las ventanas.',
        'Guarda con compartimento para pila y LED bajo un dial a presión; fibra óptica de brillo lateral por cada cara.',
        'Rótulo de armado grabado en la cara de corte de cada pieza (A1, B2, FA1…).',
        'Cálculo repartido en varios hilos y verificación de encajes en un hilo aparte.',
      ],
    }],
  },
  {
    codigo: 'NPX-01', nombre: 'KATANA CYBORG', href: '/katana', tipo: 'Katana industrial',
    estado: 'imprimible', version: '1.1', imagen: '/arsenal/npx-01-katana.jpg', acento: '#00d4ff',
    resumen: 'Hoja curva con aletas disipadoras en el lomo, ventilas y un canal de luz con trazado de circuito; abrazaderas con tornillos sobre cada unión, tsuba de engranaje y un mango con hueco para electrónica.',
    ficha: [
      ['Largo', 'hoja de 300 a 900 mm'],
      ['Piezas', 'hoja en mitades y segmentos, tsuba, fuchi, mango, remate'],
      ['Malla', 'surface nets (cantos redondeados)'],
      ['Extras', 'hueco para ESP32-C3 y batería'],
    ],
    bitacora: [
      {
        v: '1.1', fecha: '2026-11-28', titulo: 'Mitades A y B en la descarga',
        cambios: ['Cada pieza partida en dos se descarga como dos archivos: la mitad A y su espejo, la B. Antes venía un solo archivo ×2 y había que espejar la segunda copia en el laminador.'],
      },
      {
        v: '1.0', fecha: '2026-11-28', titulo: 'Primera versión',
        cambios: ['Hoja curva paramétrica en segmentos con espiga y perno, abrazaderas, tsuba, fuchi, mango, remate y sensores; verificación de holguras.'],
      },
    ],
  },
]

// Lo que viene: cada punto es una iteración concreta, no una promesa vaga.
export const EN_EL_TALLER: { titulo: string; texto: string }[] = [
  { titulo: 'Impresión de prueba de la v2', texto: 'Imprimir una VÉRTICE completa, medir cada encaje con calibre y ajustar holguras y espesores en la 2.1 con lo que se mida, no con lo que se supone.' },
  { titulo: 'Vaina', texto: 'Una vaina impresa en tramos para cada modelo, con cierre magnético y un enganche para la espalda.' },
  { titulo: 'Dial que enciende', texto: 'Que girar el dial del reactor encienda el LED: un interruptor rotativo dentro del compartimento de la guarda.' },
  { titulo: 'ARMERÍA 1.1', texto: 'Imprimir tres espadas mezclando piezas y medir cada unión con calibre; sumar piezas al catálogo (vainas y una segunda guarda de lazo) sin cambiar el estándar.' },
  { titulo: 'ARDID 1.1', texto: 'Imprimir una ARDID y medir: si el gatillo y el pulsador se sienten bien, y si el hamon difunde la luz pareja. También una versión de la guarda en dos colores.' },
  { titulo: 'BRASA 1.2', texto: 'Calcomanías y textos pintados como los de la referencia, mango en TPU y una versión de la garra que se imprime aparte en otro color.' },
  { titulo: 'EIDOS despierta', texto: 'Llevar una EIDOS impresa al estado 1 y 2 de verdad: fibra en los túneles, ESP32-C3 con IMU en la cámara del ojo, y el código que hace reaccionar la luz al gesto.' },
  { titulo: 'HÁLITO', texto: 'Un respirador de media cara para el arsenal de máscaras: faldón a la medida de la cara sobre un estándar de unión, frente facetado, rejilla de lamas y filtros a presión. El generador ya pasa su verificación; falta su página.' },
  { titulo: 'VIGÍA 1.1', texto: 'Imprimir la máscara en la Ender 3 V3 Plus y definir la orientación y los soportes con lo que se mida; probar la mica en el escalón y una tira LED en el canal de los ojos.' },
  { titulo: 'LARVA 1.1', texto: 'Imprimir una LARVA en talla M y medir: cómo apoya, cuánta espuma pide cada almohadilla y cómo se ve a través de las micas. También micas con LED rojo detrás.' },
  { titulo: 'Exhibidor', texto: 'Un soporte de pared o de mesa que se imprime aparte y toma la espada por la guarda.' },
]
