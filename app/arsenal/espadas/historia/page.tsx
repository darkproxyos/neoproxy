import Link from 'next/link'
import SwordGlyph, { GlyphShape, extent } from '@/components/arsenal/historia/Glyph'
import { ESPADAS, REGIONES, HITOS, ERAS, MATERIALES, CULTURA, FICCION, ARQUETIPOS, MAPA, type Espada } from '@/lib/arsenal/historia'

const mono = "'Space Mono', monospace"
const CRIMSON = '#ff4d5e', AMBER = '#e0b070', CYAN = '#00d4ff', GREEN = '#7cf0b0', VIOLET = '#c792ff', DIM = '#8fa8c4', FAINT = '#6f86a3', INK = '#c8daf0'
const card: React.CSSProperties = { background: '#070b11', border: '1px solid #ffffff14', padding: '14px 16px' }
const H = ({ id, n, children, c = CRIMSON }: { id: string; n: string; children: React.ReactNode; c?: string }) => (
  <h2 id={id} style={{ fontSize: 12, letterSpacing: 4, color: c, margin: '0 0 18px', fontWeight: 400, scrollMarginTop: 90 }}>{n} · {children}</h2>
)
const P = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 13, lineHeight: 2, color: INK, margin: '0 0 14px', maxWidth: 980 }}>{children}</p>
const USO: Record<string, string> = { estocada: 'estocada', corte: 'corte', mixto: 'corte y estocada', ritual: 'ritual y arma' }
const regionColor = (r: string) => REGIONES.find((x) => x.id === r)?.color ?? DIM
const byId = (id: string) => ESPADAS.find((e) => e.id === id) as Espada

// ---------------------------------------------------------------- anatomía
function Anatomia() {
  const s = 6.8, ox = 100 + 13 * s, cy = 170, X = (cm: number) => ox + cm * s
  const g = byId('armar').g
  const lab = (x: number, y: number, t: string, sub: string, anchor: 'start' | 'middle' | 'end' = 'middle') => (
    <g>
      <text x={x} y={y} textAnchor={anchor} fontSize={12.5} fill="#fff">{t}</text>
      <text x={x} y={y + 15} textAnchor={anchor} fontSize={10.5} fill={DIM}>{sub}</text>
    </g>
  )
  return (
    <svg viewBox="0 0 760 350" role="img" aria-label="Anatomía de una espada de armar con los nombres de sus partes" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <g transform={`translate(${ox},${cy}) scale(${s})`}><GlyphShape g={g} id="anat" /></g>
      <line x1={X(-11)} y1={cy} x2={X(0)} y2={cy} stroke={AMBER} strokeWidth={1.2} strokeDasharray="4 3" />
      <g stroke="#ffffff55" strokeWidth={1} fill="none">
        <path d={`M${X(-5)} 48V${cy - 12}`} /><path d={`M${X(0)} 100V${cy - 66}`} /><path d={`M${X(28)} 48V${cy - 1}`} />
        <path d={`M${X(60)} 100V${cy - 14}`} /><path d={`M${X(77)} 48V${cy - 2}`} />
        <path d={`M${X(-12.4)} ${cy + 20}V218`} /><path d={`M${X(45)} ${cy + 13}V262`} />
      </g>
      {lab(X(-5), 22, 'Puño', 'y dentro, la espiga')}
      {lab(X(0) + 8, 76, 'Arriaz', 'cruz; brazos: gavilanes', 'start')}
      {lab(X(28), 22, 'Acanaladura', 'vaceo: aligera; no es «para la sangre»')}
      {lab(X(60), 76, 'Filo', 'dos en esta espada')}
      {lab(740, 22, 'Punta', 'aguda para estocar', 'end')}
      {lab(24, 234, 'Pomo', 'contrapeso; cierra la espiga', 'start')}
      <g>
        <path d={`M${X(12) - 7} ${cy + 34}L${X(12)} ${cy + 22}L${X(12) + 7} ${cy + 34}Z`} fill={GREEN} />
        <text x={X(12)} y={cy + 52} textAnchor="middle" fontSize={11} fill={GREEN}>punto de equilibrio</text>
        <text x={X(12)} y={cy + 66} textAnchor="middle" fontSize={10.5} fill={DIM}>≈ 10–15 cm del arriaz</text>
      </g>
      <g>
        <circle cx={X(52)} cy={cy} r={6} fill="none" stroke={CYAN} strokeWidth={1.5} /><circle cx={X(52)} cy={cy} r={1.8} fill={CYAN} />
        <text x={740} y={cy + 38} textAnchor="end" fontSize={11} fill={CYAN}>centro de percusión (zona aprox.)</text>
        <text x={740} y={cy + 52} textAnchor="end" fontSize={10.5} fill={DIM}>donde el golpe vibra menos en la mano</text>
      </g>
      {lab(X(45), 278, 'Hoja', 'fuerte junto al arriaz → débil (flaco) en la punta')}
      <g stroke="#ffffff33"><path d={`M${X(0)} 312H${X(26)}M${X(26)} 312H${X(52)}M${X(52)} 312H${X(78)}`} strokeWidth={6} /></g>
      <g fontSize={10.5} textAnchor="middle" fill={DIM}>
        <text x={X(13)} y={334}>tercio fuerte: parar</text><text x={X(39)} y={334}>medio</text><text x={X(65)} y={334}>tercio débil: cortar</text>
      </g>
    </svg>
  )
}

// ---------------------------------------------------------------- comparación a escala
function Comparacion() {
  const ids = ['arslantepe', 'kris', 'gladius', 'katana', 'vikinga', 'shamshir', 'ropera', 'larga', 'macuahuitl', 'montante']
  let y = 6
  const rows = ids.map((id) => { const e = byId(id), [, y0, , y1] = extent(e.g), cyRow = y + 8 - y0; y = cyRow + y1 + 2; return { e, cy: cyRow, top: cyRow + y0 } })
  const H0 = y + 16, xs = [-40, -20, 0, 20, 40, 60, 80, 100, 120]
  return (
    <svg viewBox={`-62 0 200 ${H0}`} role="img" aria-label="Diez espadas de distintas épocas dibujadas a la misma escala, alineadas en la guarda" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <line x1={0} y1={0} x2={0} y2={H0 - 12} stroke="#ffffff22" strokeWidth={0.3} strokeDasharray="1.5 1.5" />
      {rows.map(({ e, cy, top }) => (
        <g key={e.id}>
          <g transform={`translate(0,${cy})`}><GlyphShape g={e.g} id={`cmp-${e.id}`} /></g>
          <text x={2} y={top - 1} fontSize={3.4} fill="#fff">{e.nombre} <tspan fill={DIM} fontSize={2.8}>· {e.epoca}</tspan></text>
        </g>
      ))}
      <g transform={`translate(0,${H0 - 10})`}>
        <line x1={-40} y1={0} x2={120} y2={0} stroke={DIM} strokeWidth={0.3} />
        {xs.map((x) => <g key={x}><line x1={x} y1={-1.5} x2={x} y2={1.5} stroke={DIM} strokeWidth={0.3} /><text x={x} y={5.5} fontSize={2.8} textAnchor="middle" fill={DIM}>{x} cm</text></g>)}
      </g>
    </svg>
  )
}

// ---------------------------------------------------------------- mapa de diseño (curvatura × uso)
function Mapa() {
  const X = (v: number) => 90 + v * 610, Y = (v: number) => 56 + v * 360
  return (
    <svg viewBox="0 0 760 470" role="img" aria-label="Mapa de diseño: curvatura de la hoja frente a uso, de estocada a corte" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <rect x={X(0)} y={Y(0)} width={X(1) - X(0)} height={Y(1) - Y(0)} fill="none" stroke="#ffffff22" />
      <line x1={X(0.5)} y1={Y(0)} x2={X(0.5)} y2={Y(1)} stroke="#ffffff14" strokeDasharray="4 4" />
      <line x1={X(0)} y1={Y(0.5)} x2={X(1)} y2={Y(0.5)} stroke="#ffffff14" strokeDasharray="4 4" />
      <text x={X(0.75)} y={Y(0.06)} textAnchor="middle" fontSize={11} fill={FAINT}>casi vacío: una hoja curva estoca mal…</text>
      <text x={X(0.75)} y={Y(0.06) + 15} textAnchor="middle" fontSize={11} fill={FAINT}>salvo rodeando el escudo (shotel)</text>
      <text x={X(0.75)} y={Y(0.56)} textAnchor="middle" fontSize={11} fill={FAINT}>corte deslizante: caballería</text>
      <text x={X(0.3)} y={Y(0.04)} textAnchor="middle" fontSize={11} fill={FAINT}>duelo y armadura</text>
      {MAPA.map((m) => {
        const e = byId(m.id), cx = X(m.x), cy = Y(m.y), izq = m.lado === 'izq'
        return (
          <g key={m.id}>
            <circle cx={cx} cy={cy} r={5} fill={regionColor(e.region)} />
            <text x={izq ? cx - 9 : cx + 9} y={cy + 4} textAnchor={izq ? 'end' : 'start'} fontSize={11.5} fill="#fff">{m.nombre}</text>
          </g>
        )
      })}
      <text x={X(0)} y={Y(1) + 24} fontSize={11.5} fill={DIM}>recta</text>
      <text x={X(1)} y={Y(1) + 24} textAnchor="end" fontSize={11.5} fill={DIM}>muy curva</text>
      <text x={X(0.5)} y={Y(1) + 24} textAnchor="middle" fontSize={11.5} fill="#fff">CURVATURA →</text>
      <g transform={`translate(${X(0) - 20},${Y(0.5)}) rotate(-90)`}><text textAnchor="middle" fontSize={11.5} fill="#fff">ESTOCADA ← USO → CORTE</text></g>
      <text x={24} y={28} fontSize={13} fill="#fff">Cuanto más curva la hoja, más se especializa en el tajo</text>
    </svg>
  )
}

// ---------------------------------------------------------------- secciones transversales
function Secciones() {
  const items: { d: string; extra?: React.ReactNode; t: string; a: string; b: string }[] = [
    { d: 'M-45,0 Q0,-17 45,0 Q0,17 -45,0 Z', t: 'Lenticular', a: 'corte; simple', b: 'de forjar' },
    { d: 'M-45,0 L0,-12 L45,0 L0,12 Z', t: 'Rombo', a: 'nervio central:', b: 'rígida para estocar' },
    { d: 'M-45,0 L-22,-10 L22,-10 L45,0 L22,10 L-22,10 Z', t: 'Hexagonal', a: 'caras planas:', b: 'rigidez y tajo' },
    { d: 'M-45,0 Q-32,-11 -18,-11 Q0,-3 18,-11 Q32,-11 45,0 Q32,11 18,11 Q0,3 -18,11 Q-32,11 -45,0 Z', t: 'Con acanaladura', a: 'menos peso, igual', b: 'rigidez (viga en I)' },
    { d: 'M-34,12 Q0,6 34,12 Q12,-2 0,-20 Q-12,-2 -34,12 Z', t: 'Triangular hueca', a: 'espadín: muy', b: 'rígida y liviana' },
    { d: 'M-45,-5 L-42,-8 L-8,-9 L45,0 L-8,9 L-42,8 L-45,5 Z', extra: <path d="M14,-5.6 Q20,-2 16,0 Q20,2 14,5.6 L45,0 Z" fill="#ffffff" fillOpacity={0.55} />, t: 'Shinogi-zukuri', a: 'lomo blando, filo', b: 'duro (hamon)' },
  ]
  return (
    <svg viewBox="0 0 760 170" role="img" aria-label="Seis secciones transversales de hoja y para qué sirve cada una" style={{ width: '100%', height: 'auto', display: 'block' }}>
      {items.map((it, i) => {
        const cx = 66 + i * 126
        return (
          <g key={it.t}>
            <g transform={`translate(${cx},56)`}><path d={it.d} fill="#9fb2c8" stroke="#fff" strokeOpacity={0.5} strokeWidth={0.8} />{it.extra}</g>
            <text x={cx} y={104} textAnchor="middle" fontSize={12} fill="#fff">{it.t}</text>
            <text x={cx} y={122} textAnchor="middle" fontSize={10.5} fill={DIM}>{it.a}</text>
            <text x={cx} y={137} textAnchor="middle" fontSize={10.5} fill={DIM}>{it.b}</text>
          </g>
        )
      })}
      <text x={10} y={162} fontSize={10} fill={FAINT}>Espesor exagerado para que se vea la forma. En la shinogi-zukuri, la zona clara es el filo templado.</text>
    </svg>
  )
}

// ---------------------------------------------------------------- barra de eras
function Eras() {
  const w = 760 / ERAS.length
  return (
    <svg viewBox="0 0 760 74" role="img" aria-label="Las seis eras de la espada, del bronce a la ficción" style={{ width: '100%', height: 'auto', display: 'block' }}>
      {ERAS.map((e, i) => (
        <g key={e.nombre}>
          <rect x={i * w + 1} y={8} width={w - 2} height={30} fill={e.color} fillOpacity={0.2} stroke={e.color} strokeWidth={1} />
          <text x={i * w + w / 2} y={28} textAnchor="middle" fontSize={11.5} fill="#fff">{e.nombre}</text>
          <text x={i * w + w / 2} y={56} textAnchor="middle" fontSize={9.5} fill={DIM}>{e.desde}</text>
          <text x={i * w + w / 2} y={69} textAnchor="middle" fontSize={9.5} fill={FAINT}>→ {e.hasta}</text>
        </g>
      ))}
    </svg>
  )
}

const PRINCIPIOS: { t: string; x: string }[] = [
  { t: 'Corte o estocada', x: 'Una hoja recta lleva toda la fuerza a la punta: estoca. Una curva hace que el filo resbale sobre el blanco y corte en vez de rebotar: por eso la caballería eligió sables. Casi todas las espadas son un compromiso entre las dos cosas.' },
  { t: 'La armadura decide', x: 'Contra telas y malla, tajos anchos. Contra la armadura de placas, puntas agudas y la espada larga tomada por la hoja (media espada) para meterla en las juntas. Cuando la pólvora retira la armadura, ganan el estoque y el espadín.' },
  { t: 'El largo depende de la táctica', x: 'En formación cerrada, hojas cortas que no estorban al compañero (gladius). A caballo, hojas largas para alcanzar abajo (spatha, sable). Con las dos manos y espacio, el montante.' },
  { t: 'Rigidez contra peso', x: 'La sección decide cuánto se dobla la hoja por cada gramo. El rombo y la triangular estocan sin flexionar; la acanaladura quita metal donde menos trabaja, como el alma de una viga.' },
  { t: 'Estrechamiento distal', x: 'Invisible en la silueta: la hoja es más gruesa junto a la mano y adelgaza hacia la punta. Así el peso queda cerca de la mano y la punta se mueve rápido.' },
  { t: 'Equilibrio y pomo', x: 'En una espada de una mano típica el punto de equilibrio queda a unos 10–15 cm del arriaz. El pomo no es un adorno: es el contrapeso que lo deja ahí.' },
  { t: 'La guarda crece cuando se va el escudo', x: 'Con escudo, basta una cruz. Sin escudo ni guantelete, en el duelo civil, la mano necesita lazos, taza o cesta. En Japón, la tsuba protege y además frena la mano en la estocada.' },
  { t: 'Dureza contra tenacidad', x: 'Un acero muy duro guarda el filo pero se quiebra; uno blando se dobla pero no se rompe. Toda la historia de la metalurgia de la espada es poner cada propiedad donde hace falta: temple diferencial, soldadura en patrón, núcleo blando y filo duro.' },
]

export default function HistoriaPage() {
  const eraOf = (a: number) => (a < -1200 ? 0 : a < 500 ? 1 : a < 1450 ? 2 : a < 1800 ? 3 : a < 1900 ? 4 : 5)
  type Item = { anio: number; fecha: string; titulo?: string; texto: string; color: string; tag: string }
  const items: Item[] = [
    ...ESPADAS.map((e) => ({ anio: e.anio, fecha: e.epoca, titulo: e.nombre, texto: `${e.donde}. ${e.diseno}`, color: regionColor(e.region), tag: 'espada' })),
    ...HITOS.map((h) => ({ anio: h.anio, fecha: h.fecha, texto: h.texto, color: h.tipo === 'ficcion' ? VIOLET : h.tipo === 'neoproxy' ? CRIMSON : h.tipo === 'mito' ? AMBER : h.tipo === 'ley' ? '#ff9f6e' : h.tipo === 'arte' ? GREEN : '#9fb2c8', tag: h.tipo === 'metal' ? 'metal' : h.tipo === 'arte' ? 'arte y técnica' : h.tipo })),
  ].sort((a, b) => a.anio - b.anio)
  const arqNombre = (id: string) => ARQUETIPOS.find((a) => a.id === id)?.nombre ?? id

  return (
    <div style={{ background: '#000205', minHeight: '100vh', color: INK, fontFamily: mono, position: 'relative', overflowX: 'hidden' }}>
      <div className="crt-scanlines" /><div className="tech-grid" />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 1240, margin: '0 auto', padding: '104px 20px 100px' }}>
        <div style={{ fontSize: 11, letterSpacing: 6, color: `${CRIMSON}cc`, marginBottom: 14 }}>
          <Link href="/arsenal/espadas" style={{ color: `${CRIMSON}cc` }}>ARSENAL · ESPADAS</Link>{' // ESTUDIO'}
        </div>
        <h1 style={{ fontSize: 'clamp(30px, 7.5vw, 64px)', letterSpacing: 10, margin: '0 0 16px', lineHeight: 1.08, background: `linear-gradient(90deg,${AMBER},#ffffff 55%,${CRIMSON})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
          HISTORIA DE LA ESPADA
        </h1>
        <P>
          Cinco mil trescientos años de una misma idea: una hoja larga con un mango. Desde el cobre de Anatolia hasta la espada láser, cada forma responde a algo concreto: el metal disponible, la armadura del enemigo, el caballo, el duelo, la ley, el mito. Este estudio recorre <b style={{ color: '#fff' }}>{ESPADAS.length} tipos de espada de siete regiones</b>, sus materiales, los principios de su diseño, su lugar en la cultura y lo que la ficción hizo con ella.
        </P>
        <p style={{ fontSize: 11.5, lineHeight: 1.9, color: FAINT, margin: '0 0 28px', maxWidth: 980 }}>
          Las siluetas son dibujos esquemáticos hechos por NeoProxy a partir de medidas típicas, todos a la misma escala. Las medidas y fechas son aproximadas: cada tipo varió mucho según la época y el taller.
        </p>
        <nav aria-label="Índice" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 46 }}>
          {[['anatomia', 'Anatomía'], ['linea', 'Línea de tiempo'], ['atlas', 'Atlas a escala'], ['escala', 'Comparación'], ['diseno', 'Estudio de diseño'], ['metal', 'Materiales'], ['cultura', 'Cultura'], ['ficcion', 'Anime, juegos y ciencia ficción'], ['arsenal', 'Lo que aprende el Arsenal']].map(([id, t], i) => (
            <a key={id} href={`#${id}`} className="press" style={{ fontSize: 11, letterSpacing: 1.4, color: '#dce8f6', border: '1px solid #ffffff26', padding: '8px 11px', textDecoration: 'none', minHeight: 36, display: 'inline-flex', alignItems: 'center' }}>{String(i + 1).padStart(2, '0')} {t}</a>
          ))}
        </nav>

        <section style={{ marginBottom: 60 }}>
          <H id="anatomia" n="01">ANATOMÍA DE UNA ESPADA</H>
          <P>Los nombres de las partes, en castellano de armero, sobre una espada de armar europea (siglos XI–XV), dibujada a escala. Casi todas las espadas del mundo tienen estas mismas partes con otras proporciones; las grandes de dos manos suman un recazo, un tramo sin filo junto al arriaz para tomar la hoja.</P>
          <div style={{ ...card, padding: '10px 6px' }}><Anatomia /></div>
        </section>

        <section style={{ marginBottom: 60 }}>
          <H id="linea" n="02" c={AMBER}>LÍNEA DE TIEMPO · 3300 a.C. → HOY</H>
          <P>Seis eras. Cada una cambia la espada por una razón material o táctica, no estética: la estética viene después.</P>
          <div style={{ marginBottom: 18 }}><Eras /></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 8, marginBottom: 24 }}>
            {ERAS.map((e) => <div key={e.nombre} style={{ ...card, borderLeft: `3px solid ${e.color}`, fontSize: 12, lineHeight: 1.8 }}><b style={{ color: '#fff', fontWeight: 400 }}>{e.nombre}.</b> <span style={{ color: DIM }}>{e.idea}</span></div>)}
          </div>
          {ERAS.map((era, ei) => {
            const its = items.filter((it) => eraOf(it.anio) === ei)
            if (!its.length) return null
            return (
              <div key={era.nombre} style={{ marginBottom: 22 }}>
                <div style={{ fontSize: 11, letterSpacing: 3, color: era.color, margin: '0 0 8px' }}>{era.nombre.toUpperCase()} · {era.desde} → {era.hasta}</div>
                <ol style={{ listStyle: 'none', margin: 0, padding: 0, borderLeft: `1px solid ${era.color}55` }}>
                  {its.map((it, i) => (
                    <li key={i} style={{ position: 'relative', padding: '8px 0 8px 22px' }}>
                      <span style={{ position: 'absolute', left: -5, top: 15, width: 9, height: 9, borderRadius: it.tag === 'espada' ? 0 : 9, background: it.color }} />
                      <div style={{ fontSize: 11, color: FAINT, letterSpacing: 1 }}>{it.fecha} · <span style={{ color: it.color }}>{it.tag.toUpperCase()}</span></div>
                      <div style={{ fontSize: 12.5, lineHeight: 1.8, color: INK, maxWidth: 980 }}>{it.titulo && <b style={{ color: '#fff', fontWeight: 400 }}>{it.titulo}. </b>}{it.texto}</div>
                    </li>
                  ))}
                </ol>
              </div>
            )
          })}
        </section>

        <section style={{ marginBottom: 60 }}>
          <H id="atlas" n="03" c={CYAN}>ATLAS A ESCALA · {ESPADAS.length} ESPADAS, 7 REGIONES</H>
          <P>Todas las siluetas comparten la misma escala (el marco de cada tarjeta mide 2 m de ancho), así que el tamaño que ves es el tamaño relativo real. La línea clara marca el filo.</P>
          {REGIONES.map((r) => (
            <div key={r.id} style={{ marginBottom: 26 }}>
              <div style={{ fontSize: 11.5, letterSpacing: 3, color: r.color, margin: '0 0 10px' }}>{r.nombre.toUpperCase()}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 330px), 1fr))', gap: 10 }}>
                {ESPADAS.filter((e) => e.region === r.id).map((e) => (
                  <article key={e.id} style={{ ...card, borderTop: `2px solid ${r.color}`, display: 'grid', gap: 8, alignContent: 'start' }}>
                    <div style={{ background: 'radial-gradient(circle at 50% 50%, #0e131b, #04070b)', border: '1px solid #ffffff0d', padding: '2px 0' }}>
                      <SwordGlyph g={e.g} id={`at-${e.id}`} label={`Silueta a escala: ${e.nombre}`} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
                      <h3 style={{ margin: 0, fontSize: 15, letterSpacing: 2, color: '#fff', fontWeight: 400 }}>{e.nombre}</h3>
                      <span style={{ fontSize: 10.5, color: FAINT }}>{e.epoca}</span>
                    </div>
                    <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 10px', fontSize: 11 }}>
                      <dt style={{ color: FAINT }}>DÓNDE</dt><dd style={{ margin: 0 }}>{e.donde}</dd>
                      <dt style={{ color: FAINT }}>LARGO</dt><dd style={{ margin: 0 }}>{e.largo}{e.peso ? ` · ${e.peso}` : ''}</dd>
                      <dt style={{ color: FAINT }}>USO</dt><dd style={{ margin: 0 }}>{USO[e.uso]}</dd>
                      <dt style={{ color: FAINT }}>MATERIAL</dt><dd style={{ margin: 0 }}>{e.material}</dd>
                    </dl>
                    <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.8, color: '#a9bdd4' }}>{e.texto}</p>
                    <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.8, color: INK }}><span style={{ color: r.color }}>DISEÑO ▸ </span>{e.diseno}</p>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section style={{ marginBottom: 60 }}>
          <H id="escala" n="04" c={GREEN}>COMPARACIÓN A ESCALA</H>
          <P>Diez espadas alineadas en la guarda (la línea de puntos). Del cobre de Arslantepe al montante hay casi cuatro veces de largo: el material y la táctica mandan sobre la forma.</P>
          <div style={{ ...card, padding: '12px 8px' }}><Comparacion /></div>
        </section>

        <section style={{ marginBottom: 60 }}>
          <H id="diseno" n="05" c={CRIMSON}>ESTUDIO DE DISEÑO · FORMA, FUNCIÓN, IMPORTANCIA</H>
          <P>Ocho principios explican casi cualquier espada. Ninguno es estético: la belleza de una buena espada es la de una herramienta resuelta.</P>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 10, marginBottom: 22 }}>
            {PRINCIPIOS.map((p, i) => (
              <div key={p.t} style={{ ...card, display: 'grid', gap: 6, alignContent: 'start' }}>
                <div style={{ fontSize: 10.5, color: CRIMSON, letterSpacing: 2 }}>{String(i + 1).padStart(2, '0')}</div>
                <div style={{ fontSize: 13.5, color: '#fff', letterSpacing: 1 }}>{p.t}</div>
                <div style={{ fontSize: 11.5, lineHeight: 1.85, color: '#a9bdd4' }}>{p.x}</div>
              </div>
            ))}
          </div>
          <div style={{ ...card, padding: '10px 6px', marginBottom: 10 }}><Mapa /></div>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: '0 0 22px' }}>Mapa cualitativo: la posición resume el uso principal de cada tipo, no una medida. El color indica la región, como en el atlas.</p>
          <div style={{ ...card, padding: '10px 6px' }}><Secciones /></div>
        </section>

        <section style={{ marginBottom: 60 }}>
          <H id="metal" n="06" c={AMBER}>MATERIALES Y METALURGIA</H>
          <P>La forma de una espada es, ante todo, lo que su metal permite. Cada salto técnico abrió formas nuevas.</P>
          <div style={{ display: 'grid', gap: 8 }}>
            {MATERIALES.map((m, i) => (
              <div key={m.nombre} style={{ ...card, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: '6px 18px', borderLeft: `3px solid ${['#c98d4a', '#8e99a6', '#c3d1e0', '#9fb2c8', '#e0b070', '#ff4d5e', '#7cf0b0'][i]}` }}>
                <div><div style={{ fontSize: 13.5, color: '#fff' }}>{m.nombre}</div><div style={{ fontSize: 11, color: FAINT, marginTop: 3 }}>{m.cuando}</div></div>
                <div style={{ fontSize: 11.5, lineHeight: 1.8, color: '#a9bdd4' }}>{m.como}</div>
                <div style={{ fontSize: 11.5, lineHeight: 1.8, color: INK }}><span style={{ color: AMBER }}>▸ </span>{m.consecuencia}</div>
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginBottom: 60 }}>
          <H id="cultura" n="07" c={GREEN}>IMPORTANCIA CULTURAL</H>
          <P>Ninguna otra arma acumuló tanto significado. La lanza y el arco mataron más; la espada representó más.</P>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 10 }}>
            {CULTURA.map((c) => (
              <div key={c.titulo} style={{ ...card, display: 'grid', gap: 6, alignContent: 'start' }}>
                <div style={{ fontSize: 13.5, color: '#fff' }}>{c.titulo}</div>
                <div style={{ fontSize: 11.5, lineHeight: 1.85, color: '#a9bdd4' }}>{c.texto}</div>
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginBottom: 60 }}>
          <H id="ficcion" n="08" c={VIOLET}>ANIME, VIDEOJUEGOS Y CIENCIA FICCIÓN</H>
          <P>Liberada de la guerra, la espada de ficción no tiene que funcionar: tiene que <b style={{ color: '#fff' }}>significar</b>. Exagera una sola idea de diseño hasta volverla imposible. Casi todas caen en seis arquetipos. Las siluetas son esquemas de cada arquetipo, no copias de ninguna espada de una obra.</P>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 330px), 1fr))', gap: 10, marginBottom: 22 }}>
            {ARQUETIPOS.map((a) => (
              <article key={a.id} style={{ ...card, borderTop: `2px solid ${VIOLET}`, display: 'grid', gap: 8, alignContent: 'start' }}>
                <div style={{ background: 'radial-gradient(circle at 50% 50%, #120c1b, #05030a)', border: '1px solid #ffffff0d', padding: '8px 10px', height: 92, display: 'flex', alignItems: 'center' }}>
                  <SwordGlyph g={a.g} id={`ar-${a.id}`} scale={false} label={`Esquema del arquetipo: ${a.nombre}`} />
                </div>
                <h3 style={{ margin: 0, fontSize: 15, letterSpacing: 2, color: '#fff', fontWeight: 400 }}>{a.nombre}</h3>
                <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.8, color: '#a9bdd4' }}>{a.idea}</p>
                <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.8, color: INK }}><span style={{ color: VIOLET }}>¿ES POSIBLE? ▸ </span>{a.fisica}</p>
                <div style={{ fontSize: 10.5, color: FAINT, lineHeight: 1.7 }}>{FICCION.filter((f) => f.arquetipo === a.id).map((f) => `${f.espada} (${f.anio})`).join(' · ')}</div>
              </article>
            ))}
          </div>
          <div style={{ overflowX: 'auto', border: '1px solid #ffffff14' }}>
            <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse', fontSize: 11.5 }}>
              <thead>
                <tr style={{ background: '#0b1018', color: FAINT, textAlign: 'left' }}>
                  {['AÑO', 'OBRA', 'MEDIO', 'ESPADA', 'LA IDEA DE DISEÑO', 'ARQUETIPO'].map((h) => <th key={h} style={{ padding: '9px 10px', fontWeight: 400, letterSpacing: 1.4 }}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {FICCION.map((f) => (
                  <tr key={f.obra} style={{ borderTop: '1px solid #ffffff0d' }}>
                    <td style={{ padding: '8px 10px', color: VIOLET }}>{f.anio}</td>
                    <td style={{ padding: '8px 10px', color: '#fff' }}>{f.obra}</td>
                    <td style={{ padding: '8px 10px', color: DIM }}>{f.medio}</td>
                    <td style={{ padding: '8px 10px' }}>{f.espada}</td>
                    <td style={{ padding: '8px 10px', color: '#a9bdd4', lineHeight: 1.7 }}>{f.idea}</td>
                    <td style={{ padding: '8px 10px', color: DIM }}>{arqNombre(f.arquetipo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: '10px 0 0' }}>Los nombres de obras y personajes pertenecen a sus autores; se citan para comentar su diseño.</p>
        </section>

        <section style={{ marginBottom: 40 }}>
          <H id="arsenal" n="09" c={CRIMSON}>LO QUE APRENDE EL ARSENAL NEOPROXY</H>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: 10 }}>
            {[
              ['Capas desfasadas', 'La soldadura en patrón juntaba materiales distintos para que cada uno trabajara donde servía. VÉRTICE y EIDOS se imprimen en dos láminas con las uniones desfasadas: cada unión queda tapada por una pieza entera del otro lado.', '/arsenal/espadas/vertice', 'VÉRTICE'],
              ['El pomo como contrapeso', 'Como en la espada de armar, el balance no se deja al azar: EIDOS calcula su centro de masa y lleva el lastre en un cartucho en el mango para dejar el equilibrio a 70 mm de la guarda.', '/arsenal/espadas/eidos', 'EIDOS'],
              ['La guarda en el plano', 'La tsuba japonesa es un disco en el plano del puño. El halo de EIDOS toma esa idea y la lleva al plano de la hoja, para imprimirlo plano y sin soportes.', '/arsenal/espadas/eidos', 'EIDOS'],
              ['La espada con nombre', 'La ficción heredó del mito la espada que es un personaje. Cada modelo del Arsenal tiene código, nombre, versiones y bitácora: una historia propia.', '/arsenal/espadas', 'ARSENAL'],
            ].map(([t, x, href, l]) => (
              <div key={t} style={{ ...card, display: 'grid', gap: 8, alignContent: 'start' }}>
                <div style={{ fontSize: 13.5, color: '#fff' }}>{t}</div>
                <div style={{ fontSize: 11.5, lineHeight: 1.85, color: '#a9bdd4' }}>{x}</div>
                <Link href={href} style={{ fontSize: 11, color: CRIMSON, letterSpacing: 1.5 }}>VER {l} →</Link>
              </div>
            ))}
          </div>
        </section>

        <p style={{ fontSize: 11, lineHeight: 1.9, color: FAINT, maxWidth: 980 }}>
          Estudio divulgativo de NeoProxy. Fechas, medidas y pesos son valores típicos y aproximados; la variación real entre piezas de un mismo tipo es grande. <Link href="/arsenal/espadas" style={{ color: AMBER }}>← Volver al arsenal</Link>
        </p>
      </div>
    </div>
  )
}
