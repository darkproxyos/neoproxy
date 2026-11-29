// ARSENAL · ARMERÍA — las 30 guardas (18 de barra, 12 de plato). Diseños originales de NeoProxy.
// Coordenadas en el plano de la hoja: x hacia la punta (la cara de adelante del buje es x = 0),
// y hacia el lomo (+) o el filo (−). Las de plato se dibujan de frente, en (y, z).

import type { GuardaDef } from './guardas'

const BUJE = { hyF: 22.5, hzF: 9, hyB: 19.5, hzB: 14.8 }
const BUJE_ANCHO = { hyF: 26, hzF: 10.5, hyB: 22, hzB: 15.2 }

export const GUARDAS: GuardaDef[] = [
  { id: 1, nombre: 'CRUZ', lema: 'Cruz recta de brazos redondos con remates de bola', estilo: ['occidental'], tipo: 'barra', buje: BUJE,
    brazos: [{ path: [[-10, 15], [-10, 55], [-10, 90]], w: [19, 13], hz: [9.5, 7.5], perfil: 'redondo', remate: { tipo: 'bola', r: 9.5 }, espejo: true }] },
  { id: 2, nombre: 'ALAS', lema: 'Alas barridas hacia la hoja, placas superpuestas y pernos', estilo: ['tecno'], tipo: 'barra', buje: BUJE_ANCHO,
    brazos: [{ path: [[-12, 15], [-6, 45], [10, 70], [30, 86]], w: [24, 6], hz: [9, 4.5], perfil: 'plano', linea: true, espejo: true }],
    placas: [{ pts: [[-20, 18], [-3, 18], [6, 38], [-6, 54], [-20, 42]], hz: 10.5, espejo: true, borde: true }],
    pernos: [{ x: -13, y: 33, espejo: true }], gemas: [{ x: -10, y: 0, r: 5 }] },
  { id: 3, nombre: 'MEDIALUNA', lema: 'Media luna: los brazos se curvan hacia la punta', estilo: ['occidental', 'organico'], tipo: 'barra', buje: BUJE,
    brazos: [{ path: [[-14, 15], [-14, 50], [0, 76], [26, 90]], w: [22, 4], hz: [9.5, 4], perfil: 'cresta', linea: true, espejo: true }] },
  { id: 4, nombre: 'GANCHO', lema: 'Asimétrica: un gancho del lado del filo y un bloque del lado del lomo', estilo: ['tecno'], tipo: 'barra', buje: BUJE_ANCHO,
    brazos: [
      { path: [[-12, -15], [-12, -52], [0, -72], [18, -76]], w: [18, 8], hz: [8.5, 6], perfil: 'plano', linea: true, remate: { tipo: 'gancho', r: 9 } },
      { path: [[-12, 15], [-12, 32]], w: [22, 20], hz: [10, 9.5], perfil: 'plano', remate: { tipo: 'bloque', r: 10 } },
    ], pernos: [{ x: -12, y: 36 }], ventilas: { x0: -17, x1: -3, y: 0, n: 5 } },
  { id: 5, nombre: 'ANCLA', lema: 'Brazos que se curvan hacia la mano y rematan en rombo', estilo: ['occidental'], tipo: 'barra', buje: BUJE,
    brazos: [{ path: [[-8, 15], [-8, 48], [-20, 70], [-40, 78]], w: [19, 8], hz: [9, 6], perfil: 'cresta', remate: { tipo: 'rombo', r: 9 }, espejo: true }] },
  { id: 6, nombre: 'BLOQUE', lema: 'Bloque mecánico: placas, ventilas, pernos y una gema', estilo: ['tecno'], tipo: 'barra', buje: BUJE_ANCHO,
    placas: [{ pts: [[-20, -36], [0, -36], [0, 36], [-20, 36]], hz: 13, borde: true }],
    brazos: [{ path: [[-10, 30], [-10, 46]], w: [20, 20], hz: [11, 11], perfil: 'plano', remate: { tipo: 'bloque', r: 10 }, espejo: true }],
    ventilas: { x0: -16, x1: -4, y: 27, n: 4, espejo: true }, pernos: [{ x: -4, y: 44, espejo: true }], gemas: [{ x: -10, y: 0, r: 5.5 }] },
  { id: 7, nombre: 'CORNAMENTA', lema: 'Ramas de asta: orgánica y afilada', estilo: ['organico'], tipo: 'barra', buje: BUJE,
    brazos: [
      { path: [[-10, 15], [-10, 40], [4, 62], [24, 78]], w: [16, 5], hz: [8.5, 4], perfil: 'redondo', espejo: true },
      { path: [[-9, 42], [-22, 58], [-36, 64]], w: [8, 3], hz: [5.5, 3], perfil: 'redondo', espejo: true },
      { path: [[2, 58], [4, 76], [-2, 92]], w: [7, 2.5], hz: [5, 2.5], perfil: 'redondo', espejo: true },
    ] },
  { id: 8, nombre: 'ALETA', lema: 'Una aleta grande barrida hacia atrás del lado del lomo', estilo: ['tecno'], tipo: 'barra', buje: BUJE_ANCHO,
    placas: [{ pts: [[-20, 18], [0, 18], [-6, 34], [-24, 60], [-46, 70], [-40, 46], [-26, 26]], hz: 7.5, borde: true }],
    brazos: [{ path: [[-10, -15], [-10, -36]], w: [16, 12], hz: [8.5, 7], perfil: 'plano', remate: { tipo: 'disco', r: 9 } }],
    pernos: [{ x: -22, y: 40 }] },
  { id: 9, nombre: 'CRUCERO', lema: 'Cruz de discos con un rombo central y su gema', estilo: ['occidental'], tipo: 'barra', buje: BUJE,
    brazos: [{ path: [[-10, 15], [-10, 60]], w: [12, 10], hz: [7, 6], perfil: 'plano', linea: true, remate: { tipo: 'disco', r: 12 }, espejo: true }],
    placas: [{ pts: [[-20, 0], [-10, 30], [0, 0], [-10, -30]], hz: 11.5, borde: true }], gemas: [{ x: -10, y: 0, r: 5 }] },
  { id: 10, nombre: 'ESE', lema: 'Un brazo hacia la punta y el otro hacia la mano', estilo: ['occidental'], tipo: 'barra', buje: BUJE,
    brazos: [
      { path: [[-10, 15], [-10, 40], [6, 58], [24, 62]], w: [17, 10], hz: [8.5, 6.5], perfil: 'redondo', remate: { tipo: 'bola', r: 7.5 } },
      { path: [[-10, -15], [-10, -40], [-26, -58], [-44, -62]], w: [17, 10], hz: [8.5, 6.5], perfil: 'redondo', remate: { tipo: 'bola', r: 7.5 } },
    ] },
  { id: 11, nombre: 'GARRAS', lema: 'Garras hacia la punta y espolones hacia la mano', estilo: ['organico', 'tecno'], tipo: 'barra', buje: BUJE_ANCHO,
    brazos: [
      { path: [[-14, 16], [-6, 40], [14, 56], [38, 58]], w: [24, 3], hz: [10, 4], perfil: 'cresta', linea: true, espejo: true },
      { path: [[-16, 22], [-30, 34], [-42, 36]], w: [10, 2.5], hz: [6, 3], perfil: 'cresta', espejo: true },
    ] },
  { id: 12, nombre: 'ESCUDO', lema: 'Placa ancha como un escudo, con dos gemas', estilo: ['occidental', 'tecno'], tipo: 'barra', buje: BUJE_ANCHO,
    brazos: [],
    placas: [{ pts: [[-20, -24], [-28, -34], [-24, -52], [-6, -58], [0, -47], [0, 47], [-6, 58], [-24, 52], [-28, 34], [-20, 24]], hz: 9.5, borde: true }],
    gemas: [{ x: -9, y: 38, r: 4.5, espejo: true }], pernos: [{ x: -17, y: 47, espejo: true }] },
  { id: 13, nombre: 'PÉTALO', lema: 'Brazos en hoja de laurel, con nervio central', estilo: ['organico'], tipo: 'barra', buje: BUJE,
    brazos: [{ path: [[-10, 15], [-6, 50], [2, 84]], w: [30, 2.5], hz: [9, 3], perfil: 'cresta', linea: true, espejo: true }] },
  { id: 14, nombre: 'RAYO', lema: 'Brazos en zigzag con línea de panel', estilo: ['tecno'], tipo: 'barra', buje: BUJE,
    brazos: [{ path: [[-10, 15], [-10, 38], [4, 46], [-8, 62], [8, 76]], w: [15, 8], hz: [8.5, 6], perfil: 'plano', linea: true, recto: true, espejo: true }] },
  { id: 15, nombre: 'CORONA', lema: 'Tres púas por lado, abiertas como una corona', estilo: ['organico'], tipo: 'barra', buje: BUJE,
    brazos: [
      { path: [[-10, 18], [-10, 56]], w: [12, 2], hz: [8, 3], perfil: 'cresta', espejo: true },
      { path: [[-10, 20], [-24, 50]], w: [11, 2], hz: [7, 3], perfil: 'cresta', espejo: true },
      { path: [[-9, 20], [-3, 54]], w: [11, 2], hz: [7, 3], perfil: 'cresta', espejo: true },
    ] },
  { id: 16, nombre: 'MARIPOSA', lema: 'Dos lóbulos por lado, hacia la punta y hacia la mano', estilo: ['oriental'], tipo: 'barra', buje: BUJE,
    brazos: [],
    placas: [
      { pts: [[-4, 18], [-1, 49], [14, 62], [12, 80], [-6, 70], [-13, 40]], hz: 7, espejo: true, borde: true },
      { pts: [[-16, 22], [-30, 40], [-44, 60], [-36, 74], [-20, 58], [-12, 36]], hz: 6.5, espejo: true, borde: true },
    ] },
  { id: 17, nombre: 'YUNQUE', lema: 'Escalonada y pesada, con bloques en las puntas', estilo: ['tecno'], tipo: 'barra', buje: BUJE_ANCHO,
    placas: [
      { pts: [[-20, -40], [-4, -40], [0, -30], [0, 30], [-4, 40], [-20, 40]], hz: 10, borde: true },
      { pts: [[-18, -32], [-2, -28], [-2, 28], [-18, 32]], hz: 12.8 },
    ],
    brazos: [{ path: [[-10, 40], [-10, 60]], w: [22, 24], hz: [9, 9], perfil: 'plano', remate: { tipo: 'bloque', r: 12 }, espejo: true }],
    pernos: [{ x: -14, y: 22, espejo: true }, { x: -6, y: 22, espejo: true }] },
  { id: 18, nombre: 'ESPOLÓN', lema: 'Gavilanes largos y finos barridos hacia la mano', estilo: ['occidental'], tipo: 'barra', buje: BUJE,
    brazos: [{ path: [[-10, 15], [-10, 40], [-20, 80], [-34, 116]], w: [13, 5.5], hz: [7.5, 4.5], perfil: 'redondo', remate: { tipo: 'bola', r: 5.5 }, espejo: true }] },

  // ---- platos (tsuba): se imprimen de cara
  { id: 19, nombre: 'MARU', lema: 'Tsuba redonda de borde alto y anillo grabado', estilo: ['oriental'], tipo: 'plato', forma: 'circulo', R: 40, t: 7, borde: { w: 4, h: 2 }, anillos: [29] },
  { id: 20, nombre: 'MOKKO', lema: 'Cuatro lóbulos y cuatro pétalos calados', estilo: ['oriental'], tipo: 'plato', forma: 'mokko', R: 42, Rz: 36, n: 4, t: 7, calados: 'petalos', borde: { w: 3, h: 1.6 } },
  { id: 21, nombre: 'KAKU', lema: 'Cuadrada de esquinas cortadas con cuatro ventanas', estilo: ['oriental'], tipo: 'plato', forma: 'cuadrado', R: 38, Rz: 34, t: 7, calados: 'ventanas', borde: { w: 3, h: 1.5 } },
  { id: 22, nombre: 'ENGRANAJE', lema: 'Rueda dentada con rayos y pernos', estilo: ['tecno'], tipo: 'plato', forma: 'engranaje', R: 44, n: 14, t: 8, rayos: 8, calados: 'radial', pernos: { n: 4, r: 29 } },
  { id: 23, nombre: 'HEXÁGONO', lema: 'Placa hexagonal con anillos y dos gemas', estilo: ['tecno'], tipo: 'plato', forma: 'poligono', n: 6, R: 40, t: 8, borde: { w: 4, h: 2 }, anillos: [24], gemas: { n: 2, r: 31, rg: 4.5 } },
  { id: 24, nombre: 'SOL', lema: 'Redonda con ocho rayos calados', estilo: ['oriental', 'organico'], tipo: 'plato', forma: 'circulo', R: 44, t: 6.5, n: 8, calados: 'radial', borde: { w: 4, h: 1.8 } },
  { id: 25, nombre: 'ESTRELLA', lema: 'Estrella de seis puntas con nervios', estilo: ['tecno'], tipo: 'plato', forma: 'estrella', n: 6, R: 46, t: 7, rayos: 6 },
  { id: 26, nombre: 'LUNA', lema: 'Dos medias lunas caladas', estilo: ['oriental'], tipo: 'plato', forma: 'circulo', R: 42, t: 7, calados: 'media-luna', borde: { w: 3, h: 1.6 } },
  { id: 27, nombre: 'RUEDA', lema: 'Rueda abierta: llanta, cubo y rayos', estilo: ['tecno', 'organico'], tipo: 'plato', forma: 'circulo', R: 44, n: 8, t: 6, borde: { w: 6, h: 2.5 }, calados: 'radial', anillos: [22] },
  { id: 28, nombre: 'ÓVALO', lema: 'Óvalo con borde y una gema a cada lado', estilo: ['occidental'], tipo: 'plato', forma: 'circulo', R: 42, Rz: 31, t: 8, borde: { w: 3, h: 1.6 }, gemas: { n: 2, r: 31, rg: 4.5, a0: 0 } },
  { id: 29, nombre: 'DISCO', lema: 'Disco grueso de borde alto y seis pernos', estilo: ['tecno'], tipo: 'plato', forma: 'circulo', R: 38, t: 10, borde: { w: 5, h: 2.5 }, pernos: { n: 6, r: 28 }, anillos: [22] },
  { id: 30, nombre: 'FLOR', lema: 'Ocho pétalos de contorno y ocho calados', estilo: ['oriental', 'organico'], tipo: 'plato', forma: 'flor', n: 8, R: 44, t: 6.5, calados: 'petalos', anillos: [24] },
]
