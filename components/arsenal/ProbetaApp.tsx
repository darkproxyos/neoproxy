'use client'

import { useEffect, useState } from 'react'
import { PROBETA as P } from '@/lib/arsenal/probeta'
import { PRUEBA, HOLGURAS_BASE, leerCalibraciones, guardarCalibracion, type Material, type Holguras, type Calibraciones } from '@/lib/arsenal/holguras'
import { zipStore } from '@/lib/antesis/zip'

const mono = "'Space Mono', monospace"
const AMBER = '#e0b070', GREEN = '#7cf0b0', RED = '#ff7a7a', DIM = '#8fa8c4', FAINT = '#6f86a3', CYAN = '#00d4ff'
const card: React.CSSProperties = { background: '#080c12', border: '1px solid #ffffff12', padding: '14px 16px' }
const MATS: [Material, string][] = [['pla', 'PLA'], ['petgcf', 'PETG-CF'], ['resina', 'RESINA']]
const ROWS: { k: keyof Holguras; letra: string; nombre: string; pieza: string; como: string; c: string }[] = [
  { k: 'desliza', letra: 'D', nombre: 'DESLIZANTE', pieza: 'la llave', como: 'la columna más apretada en la que la llave baja y sale con la mano, sin herramienta', c: AMBER },
  { k: 'presion', letra: 'P', nombre: 'PRESIÓN', pieza: 'el disco', como: 'la columna más apretada en la que el disco entra con el pulgar y no se cae al dar vuelta la placa', c: CYAN },
  { k: 'paso', letra: 'F', nombre: 'PASO', pieza: 'una varilla de 4 mm', como: 'la columna más apretada en la que la varilla se apoya en la canaleta, gira libre y no sobresale de la cara', c: GREEN },
]
const mm = (v: number) => v.toFixed(2).replace('.', ',')

function Chip({ on, onClick, children, color = AMBER }: { on: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return <button type="button" className="press" aria-pressed={on} onClick={onClick} style={{ minHeight: 36, padding: '0 11px', flexShrink: 0, whiteSpace: 'nowrap', fontFamily: mono, fontSize: 11, letterSpacing: 1.1, cursor: 'pointer', background: on ? `${color}22` : 'transparent', border: `1px solid ${on ? color : '#ffffff26'}`, color: on ? color : '#9fb4cc' }}>{children}</button>
}

// vista de arriba de la placa, con las mismas medidas que el modelo
function Plano() {
  const s = 6, W = P.W * s, H = P.H * s, Y = (y: number) => H - y * s
  const tail = (xc: number, g: number) => [[xc - P.dd.neck / 2 - g, 0], [xc - P.dd.head / 2 - g, P.dd.depth + g], [xc + P.dd.head / 2 + g, P.dd.depth + g], [xc + P.dd.neck / 2 + g, 0]].map(([x, y]) => `${x * s},${Y(y)}`).join(' ')
  return (
    <svg viewBox={`-30 -14 ${W + 44} ${H + 40}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Plano de la probeta vista desde arriba: tres filas de cinco columnas">
      <rect x={0} y={0} width={W} height={H} fill="#0d131b" stroke="#ffffff40" />
      {P.cols.map((x, i) => (
        <g key={x}>
          <polygon points={tail(x, PRUEBA.desliza[i])} fill="#000" stroke={AMBER} strokeWidth={1.2} />
          <circle cx={x * s} cy={Y(P.yP)} r={(P.rP + PRUEBA.presion[i]) * s} fill="#05080d" stroke={CYAN} strokeWidth={1.2} />
          <rect x={(x - P.rod - PRUEBA.paso[i]) * s} y={0} width={2 * (P.rod + PRUEBA.paso[i]) * s} height={(P.H - P.yF0) * s} fill="none" stroke={GREEN} strokeWidth={1.2} strokeDasharray="5 4" />
          {Array.from({ length: i + 1 }, (_, k) => <circle key={k} cx={(x + (k - i / 2) * 2.4) * s} cy={Y(P.yDots)} r={3} fill="#ffffff90" />)}
          <text x={x * s} y={H + 18} fill={DIM} fontSize={13} textAnchor="middle" fontFamily={mono}>{i + 1}</text>
        </g>
      ))}
      {([['D', 4.5, AMBER], ['P', P.yP, CYAN], ['F', P.yF0 + 8, GREEN]] as const).map(([l, y, c]) => <text key={l} x={-16} y={Y(y) + 5} fill={c} fontSize={15} textAnchor="middle" fontFamily={mono}>{l}</text>)}
      <text x={W - 4} y={-3} fill={FAINT} fontSize={11} textAnchor="end" fontFamily={mono}>{P.W} × {P.H} × {P.T} mm · canaletas F en la cara de abajo</text>
    </svg>
  )
}

export default function ProbetaApp() {
  const [mat, setMat] = useState<Material>('pla')
  const [cal, setCal] = useState<Calibraciones>({})
  const [pick, setPick] = useState<Record<keyof Holguras, number | null>>({ desliza: null, presion: null, paso: null })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { setCal(leerCalibraciones()) }, []) // eslint-disable-line react-hooks/set-state-in-effect -- localStorage solo existe en el cliente
  const saved = cal[mat]

  const download = () => {
    setBusy(true); setErr('')
    const w = new Worker(new URL('../../lib/arsenal/probeta-worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<{ ok: boolean; error?: string; parts?: { file: string; note: string; stl: ArrayBuffer }[] }>) => {
      w.terminate(); setBusy(false)
      if (!e.data.ok || !e.data.parts) { setErr(e.data.error ?? 'no se pudo generar'); return }
      const files = e.data.parts.map((p) => ({ name: p.file, data: new Uint8Array(p.stl) }))
      files.push({ name: 'LEEME.txt', data: new TextEncoder().encode(leeme(e.data.parts)) })
      const a = document.createElement('a'); a.href = URL.createObjectURL(zipStore(files)); a.download = 'npx-probeta-holguras.zip'; a.click()
    }
    w.postMessage(null)
  }
  const ready = ROWS.every((r) => pick[r.k] !== null)
  const save = () => {
    if (!ready) return
    const h = { desliza: PRUEBA.desliza[pick.desliza as number], presion: PRUEBA.presion[pick.presion as number], paso: PRUEBA.paso[pick.paso as number] }
    setCal(guardarCalibracion(mat, h))
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 18, alignItems: 'start' }}>
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ ...card, padding: 12 }}><Plano /></div>
        <section style={{ ...card, display: 'grid', gap: 10 }}>
          <div style={{ fontSize: 11, letterSpacing: 3, color: AMBER }}>1 · IMPRIMIR</div>
          <p style={{ fontSize: 11.5, lineHeight: 1.85, color: '#c8daf0', margin: 0 }}>Tres piezas: la placa (unos 22 cm³, menos de una hora), la llave y el disco. Imprímelas con el mismo filamento, la misma boquilla y el mismo perfil que vas a usar para la espada: la probeta mide esa combinación, no la impresora en abstracto.</p>
          <button type="button" className="press" onClick={download} disabled={busy} style={{ minHeight: 44, fontFamily: mono, fontSize: 12, letterSpacing: 2, cursor: busy ? 'wait' : 'pointer', background: `${AMBER}22`, border: `1px solid ${AMBER}`, color: AMBER }}>
            {busy ? 'GENERANDO LAS MALLAS…' : 'DESCARGAR LA PROBETA (ZIP · 3 STL)'}
          </button>
          {err && <div style={{ fontSize: 11, color: RED }}>{err}</div>}
        </section>
      </div>

      <div style={{ display: 'grid', gap: 12 }}>
        <section style={{ ...card, display: 'grid', gap: 12 }}>
          <div style={{ fontSize: 11, letterSpacing: 3, color: AMBER }}>2 · PROBAR Y ANOTAR</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>MATERIAL</span>
            {MATS.map(([k, l]) => <Chip key={k} on={mat === k} onClick={() => setMat(k)}>{l}</Chip>)}
          </div>
          {ROWS.map((r) => (
            <div key={r.k} style={{ display: 'grid', gap: 6 }}>
              <div style={{ fontSize: 11, letterSpacing: 1.4, color: r.c }}>{r.letra} · {r.nombre} <span style={{ color: FAINT }}>— con {r.pieza}</span></div>
              <div style={{ fontSize: 11, lineHeight: 1.7, color: DIM }}>Elige {r.como}.</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {PRUEBA[r.k].map((v, i) => <Chip key={i} on={pick[r.k] === i} onClick={() => setPick((p) => ({ ...p, [r.k]: i }))} color={r.c}>{i + 1} · {mm(v)}</Chip>)}
              </div>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="press" onClick={save} disabled={!ready} style={{ minHeight: 40, padding: '0 14px', fontFamily: mono, fontSize: 11, letterSpacing: 1.6, cursor: ready ? 'pointer' : 'not-allowed', background: ready ? `${GREEN}22` : 'transparent', border: `1px solid ${ready ? GREEN : '#ffffff26'}`, color: ready ? GREEN : FAINT }}>GUARDAR PARA {MATS.find(([k]) => k === mat)?.[1]}</button>
            {saved && <button type="button" className="press" onClick={() => setCal(guardarCalibracion(mat, null))} style={{ minHeight: 40, padding: '0 14px', fontFamily: mono, fontSize: 11, letterSpacing: 1.6, cursor: 'pointer', background: 'transparent', border: '1px solid #ffffff26', color: '#9fb4cc' }}>VOLVER A LOS VALORES POR DEFECTO</button>}
          </div>
          <p style={{ fontSize: 10.5, lineHeight: 1.8, color: FAINT, margin: 0 }}>Si ninguna columna sirve (todas flojas o todas duras), la impresora está fuera del rango: revisa el flujo y la compensación de tamaño del laminador antes de seguir.</p>
        </section>
        <section style={{ ...card, display: 'grid', gap: 8 }}>
          <div style={{ fontSize: 11, letterSpacing: 3, color: AMBER }}>3 · LO QUE USAN LOS GENERADORES</div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
            <thead><tr style={{ color: FAINT, textAlign: 'left' }}>{['MATERIAL', 'DESLIZA', 'PRESIÓN', 'PASO', 'FUENTE'].map((h) => <th key={h} style={{ padding: '4px 4px', fontWeight: 400, letterSpacing: 1 }}>{h}</th>)}</tr></thead>
            <tbody>
              {MATS.map(([k, l]) => { const c = cal[k], v = c ?? HOLGURAS_BASE[k]; return (
                <tr key={k} style={{ borderTop: '1px solid #ffffff0d', color: k === mat ? '#fff' : '#c8daf0' }}>
                  <td style={{ padding: '5px 4px' }}>{l}</td><td>{mm(v.desliza)}</td><td>{mm(v.presion)}</td><td>{mm(v.paso)}</td>
                  <td style={{ color: c ? GREEN : FAINT }}>{c ? `calibrada ${c.fecha}` : 'por defecto'}</td>
                </tr>
              ) })}
            </tbody>
          </table>
          <p style={{ fontSize: 10.5, lineHeight: 1.8, color: FAINT, margin: 0 }}>Se guardan en este navegador. EIDOS y BRASA las leen al abrir: rehacen las piezas con tus holguras y lo anotan en el JSON de fabricación.</p>
        </section>
      </div>
    </div>
  )
}

function leeme(parts: { file: string; note: string }[]): string {
  return `NeoProxy · Arsenal — PROBETA DE HOLGURAS

Mide las holguras reales de tu impresora con tu filamento, para que las espadas encajen a la primera.

PIEZAS
${parts.map((p) => `  ${p.file} — ${p.note}`).join('\n')}

LA PLACA: tres filas de cinco columnas, de la más apretada (1 punto) a la más floja (5 puntos)
  D  colas de milano, la misma de BRASA ......... holgura ${PRUEBA.desliza.map(mm).join(' / ')} mm
  P  asientos de Ø16 mm, 1,8 mm de hondo ........ holgura ${PRUEBA.presion.map(mm).join(' / ')} mm
  F  canaletas en la cara de abajo (varilla 4 mm) holgura ${PRUEBA.paso.map(mm).join(' / ')} mm

CÓMO LEERLA
  D  la columna más apretada en la que la llave baja y sale con la mano, sin herramienta
  P  la columna más apretada en la que el disco entra con el pulgar y no se cae al dar vuelta la placa
  F  la columna más apretada en la que la varilla se apoya en la canaleta, gira libre y no sobresale de la cara

Anota las tres en neoproxy.art/arsenal/espadas/probeta: EIDOS y BRASA las usan desde ese momento.
`
}
