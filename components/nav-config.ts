export type NavLeaf = {
  label: string
  href: string
  live: boolean
}

export type NavGroup = {
  label: string
  live: boolean
  items: NavEntry[]
}

export type NavEntry = NavLeaf | NavGroup

export function isGroup(entry: NavEntry): entry is NavGroup {
  return 'items' in entry
}

export const navConfig: NavEntry[] = [
  // HOME pasó de link directo a grupo a pedido explícito: ahora hay tres
  // home index reales (/home-3d, /home-grafico, /home-circulos, /home-senal) que "/"
  // elige al azar en cada visita -- ALEATORIO mantiene ese comportamiento
  // de siempre (mismo href, "/"), GALERÍA abre /home-galeria, la vista de
  // catálogo con las tres para entrar a cualquiera sin depender del azar.
  {
    label: 'HOME',
    live: true,
    items: [
      { label: 'Aleatorio', href: '/', live: true },
      { label: 'Galería', href: '/home-galeria', live: true },
    ],
  },
  { label: 'MANIFIESTO', href: '/manifesto', live: true },
  {
    label: 'FABRICACIÓN',
    live: true,
    items: [
      { label: 'Impresión 3D', href: '/fabrication', live: true },
      { label: 'Artefactos', href: '/artifacts', live: true },
      // ARSENAL · ESPADAS: sección de espadas imprimibles (catálogo con
      // versiones y bitácora en lib/arsenal/catalogo.ts); la katana cyborg
      // vive ahí adentro como NPX-01. La vieja galería /arsenal sigue oculta
      // del menú a pedido explícito (la página sigue viva).
      { label: 'Arsenal · espadas', href: '/arsenal/espadas', live: true },
      { label: 'Arsenal · máscaras', href: '/arsenal/mascaras/vigia', live: true },
    ],
  },
  // SUSTRATO: sección completa de electrónica/robótica pedida explícita
  // (Arduino, sensores/periféricos, Raspberry Pi, Jetson, STM32, FPGA) --
  // nombre elegido a propósito, no "Electrónica/Robótica" literal: el
  // sitio ya usa el lenguaje de "organismo vivo" (wetware, NeoProxy OS);
  // sustrato es la capa física real debajo de ese organismo. Leaf simple
  // a un hub propio (mismo patrón que EXPERIMENTAL/CODEX COGITO: una
  // página catálogo adentro reúne las sub-páginas, no un dropdown).
  { label: 'SUSTRATO', href: '/sustrato', live: true },
  // PRIMER CUERPO: generador real del Espécimen 001 (primer artefacto físico
  // de la marca) -- entrada propia a pedido explícito, antes de ESPECÍMENES.
  { label: 'PRIMER CUERPO', href: '/lab/primercuerpo', live: true },
  { label: 'ESPECÍMENES', href: '/especimenes', live: true },
  { label: 'GEOMETRÍAS', href: '/geometrias', live: true },
  // FENÓMENOS: hub de la serie de piezas nacidas de una ley de la naturaleza
  // (CAPAS, HUMO SÓLIDO, TRENZA, RESONANCIA…), agrupada a pedido explícito.
  // Mismo patrón que SUSTRATO: leaf a una página catálogo, no un dropdown; las
  // rutas de cada fenómeno siguen iguales (/capas, /humo, /trenza, /resonancia).
  // El menú entra a la Zona por el Umbral (/umbral): la primera vez en cada sesión se
  // cruza el umbral; después /umbral manda directo a /fenomenos (ver components/zona/Umbral.tsx).
  { label: 'FENÓMENOS', href: '/umbral', live: true },
  { label: 'PROXYGAMES', href: '/games', live: true },
  // AUDIO: oculto del menú a pedido explícito — la página sigue viva en
  // /audio, se vuelve a agregar acá cuando esté lista para mostrarse.
  { label: 'REALIDAD AUMENTADA', href: '/realidad-aumentada', live: true },
  { label: 'EXPERIMENTAL', href: '/experimental', live: true },
  // CONOCIMIENTO se renombró a CODEX COGITO a pedido explícito: ahora es la
  // sección madre que reúne la lista de conceptos/autores (ex-Conocimiento)
  // más los cuatro documentos de archivo (física, mente, lenguaje,
  // alimentación) — antes sueltos y sin link. Mismo href, /knowledge.
  { label: 'CODEX COGITO', href: '/knowledge', live: true },
  { label: 'PROXYVERSE', href: '/proxyverse', live: true },
]

// Rutas donde el SiteNav global no se monta: herramientas fullscreen con
// chrome propio (ar, draw/draw-synth, los canvas 3D de /lab) o vistas que no
// deben mostrar navegacion (login/admin/kernel). Wired, Planet y Spaceship
// son canvas/iframe a pantalla completa — el SiteNav global flotando encima
// choca con el HUD propio de cada juego. Los catálogos (/games, /experimental,
// /lab, /realidad-aumentada) sí lo muestran, por eso solo se ocultan las
// sub-rutas que son herramientas fullscreen de verdad (mascara y neocam).
// /lab/proxygenesis dejó de ser texto estático: ahora es un generador 3D
// con su propia barra superior — el SiteNav global se le superponía.
export const navHiddenPrefixes = ['/login', '/admin', '/kernel', '/radar', '/lab/atractores', '/lab/hemibrain', '/lab/sandbox', '/lab/proxygenesis', '/lab/primercuerpo', '/lab/codex', '/lab/wetware', '/games/wired', '/games/planet', '/games/spaceship', '/games/trickster', '/games/trickster-mirror', '/games/rap', '/games/rap-aprendizaje', '/games/digiz', '/games/shooter', '/games/mobius', '/games/mimos-vs-payasos', '/ar', '/realidad-aumentada/mascara', '/realidad-aumentada/neocam', '/realidad-aumentada/freestyle', '/draw', '/etereo']

export function isNavHidden(pathname: string): boolean {
  return navHiddenPrefixes.some((p) => pathname === p || pathname.startsWith(p + '/'))
}
