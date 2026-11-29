'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import type { VCmd, VMsg, PartMsg } from '@/lib/arsenal/eidos/worker'
import { specs, PALETAS, ESTADOS, coreSvg, type Verification, type Spec } from '@/lib/arsenal/eidos/build'
import { DEFAULTS, type EidosOpts, type Dims, type Estado } from '@/lib/arsenal/eidos/model'
import { zipStore } from '@/lib/antesis/zip'
import { leerCalibraciones } from '@/lib/arsenal/holguras'
import type { SwordViewerApi, Finish } from './SwordViewer'

const SwordViewer = dynamic(() => import('./SwordViewer'), { ssr: false })

const mono = "'Space Mono', monospace"
const AMBER = '#e0b070', GREEN = '#7cf0b0', RED = '#ff7a7a', DIM = '#8fa8c4', FAINT = '#6f86a3', VIOLET = '#b98cff'
const mmc = (v: number) => v.toFixed(2).replace('.', ',')
const card: React.CSSProperties = { background: '#080c12', border: '1px solid #ffffff12', padding: '14px 16px' }

function Chip({ on, onClick, children, color = VIOLET }: { on: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return <button type="button" className="press" aria-pressed={on} onClick={onClick} style={{ minHeight: 36, padding: '0 11px', flexShrink: 0, whiteSpace: 'nowrap', fontFamily: mono, fontSize: 11, letterSpacing: 1.1, cursor: 'pointer', background: on ? `${color}22` : 'transparent', border: `1px solid ${on ? color : '#ffffff26'}`, color: on ? color : '#9fb4cc' }}>{children}</button>
}
function Slider({ label, unit, value, min, max, step, onChange }: { label: string; unit?: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label style={{ display: 'grid', gap: 4 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, letterSpacing: 1.4, color: DIM }}><span>{label}</span><b style={{ color: '#fff', fontWeight: 400 }}>{value}{unit}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ width: '100%', accentColor: VIOLET, minHeight: 28 }} />
    </label>
  )
}
const H = ({ children }: { children: React.ReactNode }) => <div style={{ fontSize: 11, letterSpacing: 3, color: `${VIOLET}`, margin: '0 0 8px' }}>{children}</div>
const Sub = ({ children }: { children: React.ReactNode }) => <div style={{ fontSize: 11, letterSpacing: 1.4, color: DIM, marginBottom: 6 }}>{children}</div>

const GROUPS: [string, string][] = [['hoja', 'HOJA'], ['nucleo', 'NÚCLEO'], ['guarda', 'HALO'], ['ojo', 'OJO'], ['mango', 'MANGO'], ['pomo', 'POMO'], ['cartucho', 'LASTRE'], ['varilla', 'VARILLAS'], ['fibra', 'FIBRA'], ['electronica', 'ELECTRÓNICA']]
// qué órganos existen en cada estado (la forma es la misma; cambian los órganos)
const allowed = (g: string, e: Estado) => (g === 'fibra' ? e >= 1 : g === 'electronica' ? e >= 2 : g === 'cartucho' ? e < 2 : true)

const FINISH: Record<string, Finish> = {
  hoja: { spec: 0.62, pow: 60, emis: 0.04 }, nucleo: { spec: 0.9, pow: 120, emis: 0.1, alpha: 0.8 }, guarda: { spec: 0.5, pow: 42, emis: 0.04 },
  ojo: { spec: 0.75, pow: 90, emis: 0.12 }, mango: { spec: 0.2, pow: 12, emis: 0.03 }, pomo: { spec: 0.6, pow: 56, emis: 0.05 },
  cartucho: { spec: 0.4, pow: 30, emis: 0.03 }, varilla: { spec: 0.5, pow: 40, emis: 0.03 }, fibra: { spec: 0.2, pow: 10, emis: 0.5 },
  electronica: { spec: 0.3, pow: 20, emis: 0.3, alpha: 0.5 },
}

type Focus = Record<string, { c: [number, number, number]; r: number }>
function framing(D: Dims): { center: [number, number, number]; radius: number; focus: Focus } {
  const x0 = D.x0P, x1 = D.L, cx = (x0 + x1) / 2, r = (x1 - x0) / 2
  return {
    center: [cx, 0, 0], radius: r,
    focus: {
      halo: { c: [D.xh + 10, 0, 0], r: 260 },
      ojo: { c: [D.xh, 0, D.Gz], r: 95 },
      cisura: { c: [(D.xs0 + D.xs1) / 2 - 120, 0, 0], r: 230 },
      punta: { c: [D.L - 0.8 * D.W, 0, 0], r: Math.max(180, 2.2 * D.W) },
      mango: { c: [D.xGf - D.Lgw / 2, 0, 0], r: Math.max(230, D.Lgw * 0.95) },
      pomo: { c: [D.x0P + 20, 4, 0], r: 120 },
    },
  }
}
function assign(list: Spec[], n: number): string[][] {
  const load = Array(n).fill(0), out: string[][] = Array.from({ length: n }, () => [])
  for (const s of [...list].sort((a, b) => b.cost - a.cost)) { const i = load.indexOf(Math.min(...load)); out[i].push(s.key); load[i] += s.cost }
  return out
}
type Look = Record<string, { group: string; explode: [number, number, number] }>
type Got = Record<string, PartMsg>
function addToView(a: SwordViewerApi, p: PartMsg, look: Look) { const m = look[p.key]; if (p.view && m) a.addPart({ key: p.key, group: m.group, explode: m.explode, view: p.view }) }

export default function EidosApp() {
  const [o, setO] = useState<EidosOpts>({ ...DEFAULTS })
  const [got, setGot] = useState<Record<string, { printMm: [number, number, number]; fits: boolean; triangles: number }>>({})
  const [v, setV] = useState<Verification | null>(null)
  const [busy, setBusy] = useState('GENERANDO…'), [err, setErr] = useState(''), [prog, setProg] = useState<[number, number]>([0, 0])
  const [explode, setExplode] = useState(0), [glow, setGlow] = useState(true), [spin, setSpin] = useState(true), [lines, setLines] = useState(true)
  const [hidden, setHidden] = useState<string[]>([])
  const [kerf, setKerf] = useState(0.15)                       // ancho de corte del láser para el SVG del núcleo (0,15 mm: CO₂ típico en acrílico de 2 mm)
  const kerfRef = useRef(kerf)
  kerfRef.current = kerf // eslint-disable-line react-hooks/refs -- se lee solo al exportar
  const api = useRef<SwordViewerApi | null>(null), pool = useRef<Worker[]>([]), verifier = useRef<Worker | null>(null), req = useRef(0)
  const optsRef = useRef(o), job = useRef<{ req: number; mode: 'view' | 'export'; total: number; got: Got; done: number; look: Look } | null>(null)
  optsRef.current = o // eslint-disable-line react-hooks/refs -- espejo para los hilos (se lee solo desde manejadores)

  // la geometría no depende del estado ni de los colores: cambiarlos no recalcula la espada
  const geomKey = JSON.stringify({ ...o, paleta: undefined, estado: undefined })
  const meta = useMemo(() => { const g = JSON.parse(geomKey) as EidosOpts; return specs({ ...g, quality: 'vista' }) }, [geomKey])
  const frame = useMemo(() => framing(meta.D), [meta])
  const frameRef = useRef(frame), metaRef = useRef(meta), hiddenRef = useRef(hidden)
  useEffect(() => { frameRef.current = frame }, [frame])
  useEffect(() => { metaRef.current = meta }, [meta])
  useEffect(() => { hiddenRef.current = hidden }, [hidden])

  const palette = useCallback((op: EidosOpts) => ({ ...PALETAS[op.paleta], varilla: op.estado === 3 ? '#15171b' : PALETAS[op.paleta].varilla }), [])
  const applyState = useCallback((a: SwordViewerApi, op: EidosOpts) => {
    a.setPalette(palette(op))
    a.setGlowGroups(op.estado >= 1 ? ['ojo', 'nucleo', 'fibra'] : [])
    for (const [g] of GROUPS) a.setVisible(g, allowed(g, op.estado) && !hiddenRef.current.includes(g))
  }, [palette])

  const onReady = useCallback((a: SwordViewerApi | null) => {
    api.current = a
    if (!a) return
    applyState(a, optsRef.current)
    const j = job.current
    if (j && j.mode === 'view') { a.begin(frameRef.current.center, frameRef.current.radius); for (const p of Object.values(j.got)) addToView(a, p, j.look) }
  }, [applyState])

  const verifyNow = useCallback((mode: 'view' | 'export') => {
    const j = job.current
    if (!j) return
    const meshes = Object.values(j.got).map((p) => ({ key: p.key, positions: p.positions, indices: p.indices, raw: p.raw, dropped: p.dropped }))
    verifier.current?.postMessage({ type: 'verify', req: j.req, opts: { ...optsRef.current, quality: mode === 'export' ? 'exportar' : 'vista' }, meshes, json: mode === 'export' } satisfies VCmd)
  }, [])

  const finishExport = useCallback((m: Extract<VMsg, { type: 'verified' }>) => {
    const j = job.current
    if (!j) return
    const files: { name: string; data: Uint8Array }[] = []
    for (const s of metaRef.current.list) { const p = j.got[s.key]; if (s.print && p?.stl) files.push({ name: s.print.file.replace('.stl', s.print.count > 1 ? `-x${s.print.count}.stl` : '.stl'), data: new Uint8Array(p.stl) }) }
    files.push({ name: 'eidos-parametros.json', data: new TextEncoder().encode(m.json ?? '{}') })
    files.push({ name: 'eidos-nucleo-acrilico.svg', data: new TextEncoder().encode(coreSvg(metaRef.current.D, kerfRef.current)) })
    files.push({ name: 'LEEME.txt', data: new TextEncoder().encode(readme(m.json ?? '{}')) })
    const zip = zipStore(files)
    const a = document.createElement('a'); a.href = URL.createObjectURL(zip); a.download = `npx-03-eidos-${optsRef.current.largo}mm-estado${optsRef.current.estado}.zip`; a.click()
  }, [])

  useEffect(() => {
    const n = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1))
    const onMsg = (e: MessageEvent<VMsg>) => {
      const m = e.data, j = job.current
      if (!j || m.req !== j.req) return
      if (m.type === 'error') { setBusy(''); setErr(m.error); return }
      if (m.type === 'part') {
        j.got[m.key] = m
        setGot((g) => ({ ...g, [m.key]: { printMm: m.printMm, fits: m.fits, triangles: m.triangles } }))
        setProg([Object.keys(j.got).length, j.total])
        if (j.mode === 'view' && api.current) { addToView(api.current, m, j.look); applyState(api.current, optsRef.current) }
      } else if (m.type === 'done') {
        j.done++
        if (j.done === pool.current.length) { setBusy(j.mode === 'view' ? 'VERIFICANDO…' : 'VERIFICANDO EN ALTA RESOLUCIÓN…'); verifyNow(j.mode) }
      } else if (m.type === 'verified') {
        setV(m.v); setBusy('')
        if (j.mode === 'export') finishExport(m)
      }
    }
    pool.current = Array.from({ length: n }, () => { const w = new Worker(new URL('../../lib/arsenal/eidos/worker.ts', import.meta.url), { type: 'module' }); w.onmessage = onMsg; return w })
    const vw = new Worker(new URL('../../lib/arsenal/eidos/worker.ts', import.meta.url), { type: 'module' }); vw.onmessage = onMsg; verifier.current = vw
    return () => { for (const w of pool.current) w.terminate(); vw.terminate(); pool.current = []; verifier.current = null }
  }, [finishExport, verifyNow, applyState])

  const run = useCallback((mode: 'view' | 'export') => {
    const id = ++req.current, M = metaRef.current
    const list = M.list.filter((s) => mode === 'view' || s.print)
    const look: Look = {}
    for (const s of M.list) look[s.key] = { group: s.group, explode: s.explode }
    job.current = { req: id, mode, total: list.length, got: {}, done: 0, look }
    setProg([0, list.length]); setErr('')
    if (mode === 'view') { setGot({}); setV(null); api.current?.begin(frameRef.current.center, frameRef.current.radius) }
    const parts = assign(list, pool.current.length)
    pool.current.forEach((w, i) => w.postMessage({ type: 'parts', req: id, opts: optsRef.current, keys: parts[i], mode } satisfies VCmd))
  }, [])

  useEffect(() => {
    const t = setTimeout(() => { setBusy('GENERANDO…'); run('view') }, 280)
    return () => clearTimeout(t)
  }, [geomKey, run])
  // el estado y los colores: solo la vista y el balance (se vuelve a verificar con las mismas mallas)
  useEffect(() => { if (api.current) applyState(api.current, optsRef.current) }, [o.paleta, applyState])
  useEffect(() => {
    if (api.current) applyState(api.current, optsRef.current)
    const j = job.current
    if (j && j.mode === 'view' && j.done === pool.current.length && j.done > 0) verifyNow('view')
  }, [o.estado, applyState, verifyNow])
  useEffect(() => { api.current?.setExplode(explode) }, [explode])
  useEffect(() => { api.current?.setGlow(glow) }, [glow])
  useEffect(() => { api.current?.setLines(lines) }, [lines])
  useEffect(() => { api.current?.setSpin(spin) }, [spin])

  // holguras calibradas con la probeta para este material (se guardan en el navegador)
  useEffect(() => {
    const c = leerCalibraciones()[o.material]
    setO((p) => ({ ...p, cal: c ? { desliza: c.desliza, presion: c.presion, paso: c.paso } : null })) // eslint-disable-line react-hooks/set-state-in-effect -- localStorage solo existe en el cliente
  }, [o.material])

  const set = <K extends keyof EidosOpts>(k: K, val: EidosOpts[K]) => setO((p) => ({ ...p, [k]: val }))
  const toggleGroup = (g: string) => {
    const on = hidden.includes(g)
    setHidden((h) => (on ? h.filter((x) => x !== g) : [...h, g]))
    api.current?.setVisible(g, on && allowed(g, o.estado))
  }
  const exporting = busy.startsWith('PREPARANDO') || busy.includes('ALTA')
  const exportAll = () => { setBusy('PREPARANDO STL EN ALTA RESOLUCIÓN…'); setV(null); run('export') }
  const D = meta.D, pal = PALETAS[o.paleta], est = ESTADOS[o.estado]
  const printed = meta.list.filter((s) => s.print)
  const nPieces = printed.reduce((s, p) => s + (p.print?.count ?? 0), 0)

  return (
    <div className="ar-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(300px, 1fr)', gap: 18, alignItems: 'start' }}>
      <div className="ar-view" style={{ position: 'sticky', top: 84, display: 'grid', gap: 10 }}>
        <div style={{ position: 'relative', height: 'min(64vh, 620px)', minHeight: 320, background: 'radial-gradient(circle at 50% 40%, #0f0d18 0%, #020408 75%)', border: '1px solid #ffffff14' }}>
          <SwordViewer onReady={onReady} finish={FINISH} />
          <div style={{ position: 'absolute', left: 10, top: 10, fontSize: 10.5, letterSpacing: 1.6, color: busy ? AMBER : GREEN, background: 'rgba(3,6,10,.72)', padding: '5px 9px', border: '1px solid #ffffff1e' }} role="status">
            {busy ? `● ${busy}${prog[1] && prog[0] < prog[1] ? ` ${prog[0]}/${prog[1]}` : ''}` : '● LISTO'}
          </div>
          <div style={{ position: 'absolute', left: 10, bottom: 10, fontSize: 10.5, letterSpacing: 1.6, color: VIOLET, background: 'rgba(3,6,10,.72)', padding: '5px 9px', border: `1px solid ${VIOLET}44` }}>ESTADO {o.estado} · {est.nombre}</div>
        </div>
        <label style={{ display: 'grid', gap: 4 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, letterSpacing: 1.4, color: DIM }}><span>EXPLOSIÓN · cómo se arma</span><b style={{ color: '#fff', fontWeight: 400 }}>{Math.round(explode * 100)}%</b></span>
          <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(Number(e.target.value))} style={{ width: '100%', accentColor: VIOLET, minHeight: 28 }} />
        </label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>ENCUADRE</span>
          {([['todo', 'TODO'], ['halo', 'HALO'], ['ojo', 'OJO'], ['cisura', 'CISURA'], ['punta', 'PUNTA'], ['mango', 'MANGO'], ['pomo', 'POMO']] as const).map(([k, l]) => (
            <Chip key={k} on={false} onClick={() => { if (k === 'todo') api.current?.resetView(); else { const f = frame.focus[k]; api.current?.focus(f.c, f.r) } }}>{l}</Chip>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {GROUPS.filter(([g]) => allowed(g, o.estado)).map(([g, l]) => <Chip key={g} on={!hidden.includes(g)} onClick={() => toggleGroup(g)} color={AMBER}>{l}</Chip>)}
          <Chip on={glow} onClick={() => setGlow((x) => !x)} color={GREEN}>BRILLO</Chip>
          <Chip on={lines} onClick={() => setLines((x) => !x)} color={GREEN}>TRAZOS</Chip>
          <Chip on={spin} onClick={() => setSpin((x) => !x)} color={GREEN}>GIRO</Chip>
        </div>
      </div>

      <div style={{ display: 'grid', gap: 14 }}>
        <section style={{ ...card, display: 'grid', gap: 10 }}>
          <H>ESTADO · DE LA POTENCIA AL ACTO</H>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            {ESTADOS.map((e) => (
              <button key={e.n} type="button" className="press" aria-pressed={o.estado === e.n} onClick={() => set('estado', e.n as Estado)} style={{ minHeight: 52, padding: '6px 4px', fontFamily: mono, fontSize: 10.5, letterSpacing: 1, cursor: 'pointer', background: o.estado === e.n ? `${VIOLET}22` : 'transparent', border: `1px solid ${o.estado === e.n ? VIOLET : '#ffffff26'}`, color: o.estado === e.n ? '#fff' : '#9fb4cc', display: 'grid', gap: 2 }}>
                <b style={{ fontSize: 15, fontWeight: 400, color: o.estado === e.n ? VIOLET : '#c8daf0' }}>{e.n}</b>{e.nombre}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 11.5, lineHeight: 1.8, color: '#c8daf0' }}><i style={{ color: VIOLET, fontStyle: 'normal' }}>{est.idea}.</i></div>
          <ul style={{ margin: 0, paddingLeft: 16, display: 'grid', gap: 3 }}>
            {est.agrega.map((x) => <li key={x} style={{ fontSize: 11, lineHeight: 1.7, color: DIM }}>{x}</li>)}
          </ul>
          <p style={{ fontSize: 10.5, lineHeight: 1.8, color: FAINT, margin: 0 }}>Las piezas impresas son las mismas en los cuatro estados: los puertos ya están desde el 0.</p>
        </section>

        <section style={{ ...card, display: 'grid', gap: 12 }}>
          <H>FORMA</H>
          <Slider label="LARGO DE LA HOJA (DESDE EL OJO)" unit=" mm" value={o.largo} min={560} max={1000} step={10} onChange={(x) => set('largo', x)} />
          <Slider label="ANCHO DE LA HOJA" unit=" mm" value={o.ancho} min={44} max={70} step={1} onChange={(x) => set('ancho', x)} />
          <Slider label="COSTILLAS (PASO GEOMÉTRICO)" value={o.costillas} min={5} max={21} step={1} onChange={(x) => set('costillas', x)} />
          <div>
            <Sub>PUNTA</Sub>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {([['ojival', 'OJIVAL'], ['aguja', 'AGUJA']] as const).map(([k, l]) => <Chip key={k} on={o.punta === k} onClick={() => set('punta', k)}>{l}</Chip>)}
            </div>
          </div>
        </section>

        <section style={{ ...card, display: 'grid', gap: 12 }}>
          <H>COLORES</H>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(Object.keys(PALETAS) as (keyof typeof PALETAS)[]).map((k) => (
              <button key={k} type="button" className="press" aria-pressed={o.paleta === k} onClick={() => set('paleta', k)} style={{ minHeight: 40, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 8, fontFamily: mono, fontSize: 11, letterSpacing: 1.1, cursor: 'pointer', background: o.paleta === k ? '#ffffff10' : 'transparent', border: `1px solid ${o.paleta === k ? '#ffffffaa' : '#ffffff26'}`, color: '#dce8f6' }}>
                <span style={{ display: 'flex' }}>{(['hoja', 'nucleo', 'ojo', 'mango', 'pomo'] as const).map((g) => <i key={g} style={{ width: 9, height: 18, background: PALETAS[k][g], display: 'block' }} />)}</span>
                {PALETAS[k].nombre.toUpperCase()}
              </button>
            ))}
          </div>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>En «Canon» cada parte lleva el color de su agente: Genos la hoja, Trickster el núcleo, Metatron el ojo, Snake el mango, D el pomo.</p>
        </section>

        <section style={{ ...card, display: 'grid', gap: 12 }}>
          <H>MATERIAL E IMPRESORA</H>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {([['pla', 'PLA'], ['petgcf', 'PETG-CF'], ['resina', 'RESINA']] as const).map(([k, l]) => <Chip key={k} on={o.material === k} onClick={() => set('material', k)}>{l}</Chip>)}
          </div>
          <div>
            <Sub>CAMA DE IMPRESIÓN (LADO)</Sub>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[180, 220, 256, 300].map((b) => <Chip key={b} on={o.maxPieza === b} onClick={() => set('maxPieza', b)}>{b} mm</Chip>)}
            </div>
          </div>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>Holguras {D.hol.fuente === 'calibrada' ? <b style={{ color: GREEN, fontWeight: 400 }}>calibradas con tu probeta</b> : 'por defecto'}: desliza {mmc(D.c)} · presión {mmc(D.cP)} · paso {mmc(D.cF)} mm. <Link href="/arsenal/espadas/probeta" style={{ color: AMBER }}>{D.hol.fuente === 'calibrada' ? 'Recalibrar' : 'Medir las de tu impresora'} →</Link> PETG-CF es rígido: se astilla si entra forzado.</p>
        </section>

        <section style={{ ...card, display: 'grid', gap: 8 }}>
          <H>PIEZAS A IMPRIMIR</H>
          <div style={{ fontSize: 11.5, color: DIM, lineHeight: 1.8 }}>
            Largo total {Math.round(D.L - D.x0P)} mm · halo de Ø{Math.round(2 * D.Ro)} mm · {D.bA.length - 1} tramos por lámina · núcleo en {D.nK} · {D.ribX.length} costillas · {printed.length} archivos, {nPieces} piezas.
          </div>
          <div style={{ display: 'grid', gap: 2 }}>
            {printed.map((s) => {
              const g = got[s.key]
              return (
                <div key={s.key} style={{ display: 'grid', gridTemplateColumns: '10px 1fr auto', gap: 8, alignItems: 'center', fontSize: 11.5, color: '#c8daf0', padding: '3px 0', borderBottom: '1px solid #ffffff0d' }}>
                  <i style={{ width: 10, height: 10, background: pal[s.group as keyof typeof pal] as string, display: 'block', border: '1px solid #ffffff30' }} />
                  <span>{s.name}{(s.print?.count ?? 1) > 1 && <b style={{ color: AMBER, fontWeight: 400 }}> ×{s.print?.count}</b>}</span>
                  <span style={{ color: !g ? FAINT : g.fits ? GREEN : RED }}>{g ? `${g.printMm[0]}×${g.printMm[1]}×${g.printMm[2]}` : '…'}</span>
                </div>
              )
            })}
          </div>
        </section>

        <section style={{ ...card, display: 'grid', gap: 8 }}>
          <H>VERIFICACIÓN Y BALANCE</H>
          {!v && <div style={{ fontSize: 11.5, color: FAINT }}>{busy ? 'Calculando piezas y midiendo encajes…' : '—'}</div>}
          {v && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))', gap: 6, marginBottom: 4 }}>
              {[['MASA', `${v.balance.masaG} g`], ['BALANCE', `${v.balance.puntoMm} mm`], ['LASTRE', `${v.balance.lastreG} g`], ['INERCIA', `${v.balance.dinamica.inerciaKgCm2} kg·cm²`], ['PERCUSIÓN', `${v.balance.dinamica.percusionMm} mm`]].map(([k, x]) => (
                <div key={k} style={{ border: '1px solid #ffffff14', padding: '8px 10px' }}><div style={{ fontSize: 10, letterSpacing: 1.5, color: FAINT }}>{k}</div><div style={{ fontSize: 16, color: '#fff' }}>{x}</div></div>
              ))}
            </div>
          )}
          {v && <div style={{ fontSize: 10.5, lineHeight: 1.7, color: v.definitive ? GREEN : AMBER }}>{v.definitive ? `Medido sobre las mallas que se descargaron (resolución ${v.resolutionMm} mm).` : `Vista previa con malla de ${v.resolutionMm} mm: al descargar se vuelve a medir con una de 0,4 mm. Balance: medido desde la cara del halo, con PLA al ~90 % en la hoja y ~60 % en el resto.`}</div>}
          {v && v.checks.map((c) => (
            <div key={c.name} style={{ fontSize: 11.5, lineHeight: 1.7, color: c.ok ? '#c8daf0' : RED }}>
              <span style={{ color: c.ok ? GREEN : RED }}>{c.ok ? '●' : '✕'}</span> <b style={{ fontWeight: 400, color: '#fff' }}>{c.name}</b> <span style={{ color: DIM }}>— {c.detail}</span>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 4 }}>
            <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>SVG · KERF DEL LÁSER</span>
            {[0, 0.1, 0.15, 0.2].map((k) => <Chip key={k} on={kerf === k} onClick={() => setKerf(k)}>{k ? `${k.toFixed(2).replace('.', ',')} mm` : 'SIN COMPENSAR'}</Chip>)}
          </div>
          <button type="button" className="press" onClick={exportAll} disabled={!!busy} style={{ minHeight: 48, marginTop: 6, background: `linear-gradient(90deg,#8a5cff,${VIOLET})`, color: '#0a0414', border: 'none', fontFamily: mono, fontWeight: 700, fontSize: 12, letterSpacing: 1.5, cursor: busy ? 'default' : 'pointer', opacity: busy && !exporting ? 0.5 : 1 }}>
            {exporting ? `${busy}${prog[1] && prog[0] < prog[1] ? ` ${prog[0]}/${prog[1]}` : ''}` : 'DESCARGAR TODO (STL + JSON + SVG)'}
          </button>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>
            El ZIP trae un STL por pieza (orientado para imprimir sin soportes, con su rótulo de armado), el JSON con la ontología, las medidas, los puertos, lo que agrega cada estado, el balance y esta verificación, el SVG del núcleo para cortarlo en acrílico y un LEEME.
          </p>
          {err && <div style={{ fontSize: 11.5, color: RED }}>{err}</div>}
        </section>
      </div>
      <style>{`@media (max-width: 900px) { .ar-grid { grid-template-columns: 1fr !important; } .ar-view { position: static !important; } }`}</style>
    </div>
  )
}

function readme(json: string): string {
  try {
    const j = JSON.parse(json)
    const L: string[] = ['NPX-03 EIDOS · la espada de Prototype · NeoProxy Arsenal', '', j.aviso, '', j.ontologia.idea, '', `Largo total ${j.medidas.largoTotalMm} mm · holgura ${j.medidas.holguraMm} mm · estado ${j.estadoActual.n} (${j.estadoActual.nombre})`, '', 'PIEZAS']
    for (const p of j.piezas) L.push(`  ${p.archivo}${p.copias > 1 ? ` (×${p.copias})` : ''} — ${p.nombre} · ${p.color} · ${p.nota}`)
    L.push('', 'eidos-nucleo-acrilico.svg — el núcleo para cortar en acrílico de 2 mm, en los mismos tramos que los STL del núcleo (de arriba abajo: de la guarda a la punta). Rojo: corte; azul: grabado (la señal en Morse). La línea de corte ya está corrida la mitad del kerf elegido (lo dice el título del SVG): se corta sobre la línea.')
    L.push('', 'PUERTOS (ya impresos desde el estado 0)')
    for (const x of j.puertos) L.push(`  · ${x}`)
    L.push('', 'ESTADOS')
    for (const e of j.estados) { L.push(`  ${e.n} ${e.nombre} — ${e.idea}`); for (const a of e.agrega) L.push(`      + ${a}`) }
    L.push('', 'ELÉCTRICO')
    for (const x of j.electrico) L.push(`  · ${x}`)
    if (j.balance) L.push('', `BALANCE: ${j.balance.masaG} g; ${j.balance.nota}.`, `DINÁMICA: inercia alrededor de la mano ${j.balance.dinamica.inerciaKgCm2} kg·cm²; centro de percusión a ${j.balance.dinamica.percusionMm} mm (${j.balance.dinamica.percusionPct} % de la hoja).`)
    L.push('', `Verificación: ${j.verificacion?.ok ? 'todo encaja' : 'revisar'}`)
    for (const c of j.verificacion?.comprobaciones ?? []) L.push(`  ${c.ok ? '[ok]' : '[!!]'} ${c.name} — ${c.detail}`)
    return L.join('\n') + '\n'
  } catch { return 'NPX-03 EIDOS\n' }
}
