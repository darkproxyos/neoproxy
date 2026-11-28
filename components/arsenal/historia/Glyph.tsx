// HISTORIA DE LA ESPADA — siluetas paramétricas dibujadas en SVG (unidades: centímetros).
// Cada tipo de espada se describe con unos pocos números (largo, ancho, curvatura, punta, guarda,
// puño, pomo, material) y este módulo dibuja su silueta. Con la escala fija, todas las siluetas son
// comparables entre sí: un montante es de verdad tres veces más largo que una espada de Arslantepe.

export type Glyph = {
  L: number                // largo de la hoja (cm)
  W: number                // ancho en la base (cm)
  taper?: number           // ancho al empezar la punta, relativo a W (más de 1: la hoja se ensancha)
  curva?: 'recta' | 'arco' | 'sable' | 'recurva'
  sag?: number             // flecha de la curvatura (cm)
  filos?: 1 | 2
  punta?: number           // largo de la punta (cm)
  perfil?: 'hoja'          // hoja de laurel: se ensancha hacia los dos tercios
  ondas?: number           // ondas de la hoja (kris, flamígera)
  fuller?: boolean         // acanaladura
  invertida?: boolean      // filo en el lomo (sakabatō)
  guarda?: 'cruz' | 'tsuba' | 'taza' | 'cesta' | 'arco' | 'placa' | 'ninguna'
  gw?: number              // ancho de la guarda (cm)
  grip: number             // largo del puño (cm)
  pomo?: 'disco' | 'bola' | 'lobulado' | 'anillo' | 'talwar' | 'pistola' | 'cabeza' | 'ninguno'
  mat?: 'bronce' | 'hierro' | 'acero' | 'madera' | 'energia'
  especial?: 'khopesh' | 'shotel' | 'macuahuitl' | 'laser' | 'mecanismo' | 'vibra' | 'runas'
}

const MAT = { bronce: '#c98d4a', hierro: '#8e99a6', acero: '#c3d1e0', madera: '#7a5233', energia: '#7fe9ff' }
const HILT = '#3b302a', METAL = '#8a909b', BRONZE_DARK = '#9a6630'
const f = (v: number) => Math.round(v * 100) / 100

type Pts = [number, number][]
const path = (p: Pts, close = true) => 'M' + p.map(([x, y]) => `${f(x)},${f(y)}`).join(' L') + (close ? ' Z' : '')

// contorno de la hoja: borde superior (lomo) de la base a la punta y borde inferior (filo) de vuelta
function blade(g: Glyph): { outline: string; edge: string; fuller: string | null; tipX: number; tipY: number } {
  const { L, W } = g, taper = g.taper ?? 0.6, punta = Math.min(g.punta ?? W * 1.3, L * 0.6), sag = g.sag ?? 0
  const one = (g.filos ?? 2) === 1, n = 60, tp = 1 - punta / L
  const yc = (t: number) => {
    let y = 0
    if (g.curva === 'arco') y = -sag * t * t
    else if (g.curva === 'sable') y = -sag * Math.pow(t, 1.6)
    else if (g.curva === 'recurva') y = sag * Math.sin(Math.PI * t * 0.95)
    if (g.ondas) y += W * 0.32 * Math.sin(g.ondas * 2 * Math.PI * t) * (t < 0.9 ? 1 : (1 - t) / 0.1)
    return y
  }
  const half = (t: number) => {
    let w = g.perfil === 'hoja' ? W * (0.78 + 0.42 * Math.sin(Math.PI * Math.min(1, t / tp) * 0.8)) : W * (1 + (taper - 1) * Math.min(1, t / tp))
    if (g.perfil === 'hoja' && t > tp) w = W * (0.78 + 0.42 * Math.sin(Math.PI * 0.8))
    return w / 2
  }
  const top: Pts = [], bot: Pts = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = t * L, c = yc(t), h = half(t)
    let a = h, b = h
    if (t > tp) {
      const s = (t - tp) / (1 - tp)
      if (one) { a = h * (1 - Math.pow(s, 3)); b = h * (1 - Math.pow(s, 1.25)) } else { a = b = h * (1 - Math.pow(s, 1.5)) }
      if (g.invertida) [a, b] = [b, a]
    }
    top.push([x, c - a]); bot.push([x, c + b])
  }
  const outline = path([...top, ...bot.reverse()])
  // el filo: una línea clara por el lado que corta
  const edgePts = one ? (g.invertida ? top : [...bot].reverse()) : [...top, ...bot]
  const edge = one ? path(edgePts.map(([x, y]) => [x, y] as [number, number]), false) : path(top, false) + ' ' + path([...bot], false)
  let fuller: string | null = null
  if (g.fuller) {
    const fp: Pts = []
    for (let i = 2; i <= n * 0.62; i++) { const t = i / n; fp.push([t * L, yc(t) - (one ? half(t) * 0.35 : 0)]) }
    fuller = path(fp, false)
  }
  return { outline, edge, fuller, tipX: L, tipY: yc(1) }
}

function guard(g: Glyph, c: string) {
  const gw = g.gw ?? g.W * 2.2, grip = g.grip
  switch (g.guarda) {
    case 'cruz': return <rect x={-0.9} y={-gw / 2} width={1.8} height={gw} rx={0.6} fill={c} />
    case 'tsuba': return <ellipse cx={-0.4} cy={0} rx={0.7} ry={gw / 2} fill={c} />
    case 'placa': return <rect x={-1.2} y={-gw / 2} width={1.6} height={gw} rx={0.8} fill={c} />
    case 'taza': return (
      <g fill="none" stroke={c} strokeWidth={0.9}>
        <path d={`M0,${-gw / 2} Q-4,0 0,${gw / 2}`} fill={c} fillOpacity={0.55} />
        <path d={`M0.4,${-gw * 0.85} L0.4,${gw * 0.85}`} strokeWidth={1.1} />
        <path d={`M-1,${gw / 2} Q${-grip / 2},${gw * 0.75} ${-grip - 1},1.2`} />
      </g>
    )
    case 'cesta': return (
      <g fill="none" stroke={c} strokeWidth={0.8}>
        <path d={`M0,${-gw / 2} L0,${gw / 2}`} strokeWidth={1.4} />
        <path d={`M0,${gw / 2} Q${-grip / 2},${gw / 2 + 1.5} ${-grip - 0.5},1.4`} />
        <path d={`M0,${-gw / 2} Q${-grip / 2},${-gw / 2 - 1.5} ${-grip - 0.5},-1.4`} />
        <path d={`M-0.3,${gw / 4} L${-grip * 0.7},${gw / 2 + 0.4}`} />
      </g>
    )
    case 'arco': return (
      <g fill="none" stroke={c} strokeWidth={0.9}>
        <rect x={-0.7} y={-gw / 4} width={1.4} height={gw * 0.75} rx={0.5} fill={c} stroke="none" />
        <path d={`M0,${gw / 2} Q${-grip / 2},${gw / 2 + 2.2} ${-grip - 0.6},1.3`} />
      </g>
    )
    default: return null
  }
}

function pommel(g: Glyph, c: string) {
  const x = -g.grip
  switch (g.pomo) {
    case 'disco': return <ellipse cx={x - 1.2} cy={0} rx={1.3} ry={2.6} fill={c} />
    case 'bola': return <circle cx={x - 1.6} cy={0} r={1.9} fill={c} />
    case 'lobulado': return <path d={`M${x},-2.4 Q${x - 3.4},-2.6 ${x - 2.6},-0.8 Q${x - 3.6},0 ${x - 2.6},0.8 Q${x - 3.4},2.6 ${x},2.4 Z`} fill={c} />
    case 'anillo': return <circle cx={x - 2.4} cy={0} r={2.2} fill="none" stroke={c} strokeWidth={0.9} />
    case 'talwar': return <g fill={c}><ellipse cx={x - 0.6} cy={0} rx={0.7} ry={3.1} /><circle cx={x - 1.8} cy={0} r={0.7} /></g>
    case 'pistola': return <path d={`M${x + 0.5},-1.5 Q${x - 2.5},-1.6 ${x - 3.2},1.2 L${x - 2},3.2 Q${x - 0.6},1.6 ${x + 0.5},1.5 Z`} fill={c} />
    case 'cabeza': return <rect x={x - 1.4} y={-1.9} width={1.8} height={3.8} rx={0.8} fill={c} />
    default: return null
  }
}

// la silueta completa como grupo (para componer varias en un mismo dibujo)
export function GlyphShape({ g, id }: { g: Glyph; id: string }) {
  const mat = g.mat ?? 'acero', col = MAT[mat], gc = mat === 'bronce' ? BRONZE_DARK : METAL
  if (g.especial === 'khopesh') return (
    <g>
      <rect x={-g.grip} y={-1.5} width={g.grip} height={3} rx={1} fill={HILT} />
      <path d="M0,-1.6 L20,-1.8 C26,-2 30,-11 40,-12 C48,-12.6 54,-7 55,-1 C50,-7 42,-7 36,-3.6 C31,-0.8 27,1.8 20,1.8 L0,1.6 Z" fill={col} />
      <path d="M55,-1 C50,-7 42,-7 36,-3.6 C31,-0.8 27,1.8 20,1.8" fill="none" stroke="#ffe2b8" strokeWidth={0.35} />
    </g>
  )
  if (g.especial === 'shotel') return (
    <g>
      <rect x={-g.grip} y={-1.4} width={g.grip} height={2.8} rx={1} fill={HILT} />
      <path d="M0,-1.2 C24,-30 62,-30 78,-6 L79,-4 C62,-25 25,-25 0,1.2 Z" fill={col} />
    </g>
  )
  if (g.especial === 'macuahuitl') {
    const teeth: string[] = []
    for (let x = 4; x < 66; x += 5.2) { teeth.push(`M${x},-4 L${x + 2.2},-6.4 L${x + 4.4},-4 Z`); teeth.push(`M${x},4 L${x + 2.2},6.4 L${x + 4.4},4 Z`) }
    return (
      <g>
        <rect x={-g.grip} y={-1.8} width={g.grip + 2} height={3.6} rx={1.2} fill={MAT.madera} />
        <path d="M0,-4.2 L66,-4.2 Q72,-4.2 72,0 Q72,4.2 66,4.2 L0,4.2 Z" fill={MAT.madera} />
        <path d={teeth.join(' ')} fill="#24242c" stroke="#9aa4b4" strokeWidth={0.25} />
      </g>
    )
  }
  if (g.especial === 'laser') return (
    <g>
      <defs><filter id={`${id}-glow`} x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="1.4" /></filter></defs>
      <rect x={0} y={-1.6} width={g.L} height={3.2} rx={1.6} fill={MAT.energia} filter={`url(#${id}-glow)`} opacity={0.9} />
      <rect x={0} y={-0.7} width={g.L - 1} height={1.4} rx={0.7} fill="#f2fdff" />
      <rect x={-g.grip} y={-1.9} width={g.grip} height={3.8} rx={0.6} fill="#5d6673" />
      <rect x={-3} y={-2.3} width={3.4} height={4.6} rx={0.5} fill="#8a939f" />
      {[0.2, 0.4, 0.6].map((k) => <rect key={k} x={-g.grip * (1 - k)} y={-1.9} width={1.2} height={3.8} fill="#2b3038" />)}
    </g>
  )
  const b = blade(g)
  return (
    <g>
      <rect x={-g.grip} y={-1.5} width={g.grip} height={3} rx={0.9} fill={HILT} />
      {pommel(g, gc)}
      <path d={b.outline} fill={col} />
      <path d={b.edge} fill="none" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={0.3} />
      {b.fuller && <path d={b.fuller} fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={0.7} strokeLinecap="round" />}
      {guard(g, gc)}
      {g.especial === 'mecanismo' && (
        <g>
          <rect x={-0.5} y={-3.6} width={7} height={6} rx={1.2} fill="#5d6673" />
          <circle cx={3} cy={-0.6} r={1.9} fill="#2b3038" />
          <path d={`M-4,1.5 q1,3 3,3`} fill="none" stroke="#8a939f" strokeWidth={0.6} />
        </g>
      )}
      {g.especial === 'vibra' && [6, 22, 38, 54].map((x) => (
        <path key={x} d={`M${x},${-g.W - 1.4} q2,-1 4,0 t4,0 M${x},${g.W + 1.4} q2,1 4,0 t4,0`} fill="none" stroke={MAT.energia} strokeWidth={0.35} />
      ))}
      {g.especial === 'runas' && [12, 20, 28, 36, 44, 52].map((x) => (
        <path key={x} d={`M${x},-0.9 l1,1.8 l1,-1.8`} fill="none" stroke="#7fe9ff" strokeWidth={0.35} />
      ))}
    </g>
  )
}

// extensión (cm) que ocupa una silueta, para encuadrar las que no van a escala
export function extent(g: Glyph): [number, number, number, number] {
  const x0 = -g.grip - 4, x1 = g.L + 1
  if (g.especial === 'shotel') return [x0, -26, 82, 4]
  if (g.especial === 'khopesh') return [x0, -14, 57, 4]
  const sag = g.sag ?? 0, w = Math.max(g.W * (g.taper && g.taper > 1 ? g.taper : 1), g.gw ?? 0) / 2 + 1.5
  const up = g.curva === 'recurva' ? w : w + sag, dn = g.curva === 'recurva' ? w + sag : w
  return [x0, -up - 1, x1, dn + (g.guarda === 'arco' || g.guarda === 'taza' || g.guarda === 'cesta' ? 3 : 1)]
}

// a escala: todas comparten el mismo marco (−55 a 145 cm de largo, 36 cm de alto)
export const SCALE_BOX = { x: -55, y: -18, w: 200, h: 36 }

export default function SwordGlyph({ g, id, scale = true, label }: { g: Glyph; id: string; scale?: boolean; label: string }) {
  let vb = `${SCALE_BOX.x} ${SCALE_BOX.y} ${SCALE_BOX.w} ${SCALE_BOX.h}`
  if (!scale) { const [x0, y0, x1, y1] = extent(g); const pad = 2; vb = `${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}` }
  return (
    <svg viewBox={vb} role="img" aria-label={label} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <GlyphShape g={g} id={id} />
    </svg>
  )
}
