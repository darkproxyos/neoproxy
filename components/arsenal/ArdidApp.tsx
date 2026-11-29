'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import type { VCmd, VMsg, PartMsg } from '@/lib/arsenal/ardid/worker'
import { specs, PALETAS, LUCES, type Verification, type Spec } from '@/lib/arsenal/ardid/build'
import { DEFAULTS, anchoMin, type ArdidOpts, type Dims } from '@/lib/arsenal/ardid/model'
import { zipStore } from '@/lib/antesis/zip'
import { leerCalibraciones } from '@/lib/arsenal/holguras'
import type { SwordViewerApi, Finish } from './SwordViewer'

const SwordViewer = dynamic(() => import('./SwordViewer'), { ssr: false })

const mono = "'Space Mono', monospace"
const AMBER = '#e0b070', GREEN = '#7cf0b0', RED = '#ff7a7a', DIM = '#8fa8c4', FAINT = '#6f86a3', EMBER = '#b46bff'
const mmc = (v: number) => v.toFixed(2).replace('.', ',')
const card: React.CSSProperties = { background: '#080c12', border: '1px solid #ffffff12', padding: '14px 16px' }

function Chip({ on, onClick, children, color = EMBER }: { on: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return <button type="button" className="press" aria-pressed={on} onClick={onClick} style={{ minHeight: 36, padding: '0 11px', flexShrink: 0, whiteSpace: 'nowrap', fontFamily: mono, fontSize: 11, letterSpacing: 1.1, cursor: 'pointer', background: on ? `${color}22` : 'transparent', border: `1px solid ${on ? color : '#ffffff26'}`, color: on ? color : '#9fb4cc' }}>{children}</button>
}
function Slider({ label, unit, value, min, max, step, onChange }: { label: string; unit?: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label style={{ display: 'grid', gap: 4 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, letterSpacing: 1.4, color: DIM }}><span>{label}</span><b style={{ color: '#fff', fontWeight: 400 }}>{value}{unit}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ width: '100%', accentColor: EMBER, minHeight: 28 }} />
    </label>
  )
}
const H = ({ children }: { children: React.ReactNode }) => <div style={{ fontSize: 11, letterSpacing: 3, color: EMBER, margin: '0 0 8px' }}>{children}</div>
const Sub = ({ children }: { children: React.ReactNode }) => <div style={{ fontSize: 11, letterSpacing: 1.4, color: DIM, marginBottom: 6 }}>{children}</div>

const GROUPS: [string, string][] = [['hoja', 'HOJA'], ['filo', 'FILO DE LUZ'], ['lomo', 'LOMO DE LUZ'], ['aleta', 'ALETAS'], ['guarda', 'GUARDA'], ['ceramica', 'CERÁMICA'], ['ojo', 'OJO'], ['triangulo', 'TRIÁNGULOS'], ['gatillo', 'GATILLO'], ['mango', 'MANGO'], ['capsula', 'CÁPSULA'], ['borla', 'CORDÓN'], ['tornillos', 'TORNILLOS'], ['varilla', 'VARILLA'], ['fibra', 'FIBRA'], ['electronica', 'ELECTRÓNICA']]
const allowed = (g: string, estado: number) => (g === 'electronica' || g === 'fibra' ? estado === 1 : true)
const GLOW = ['filo', 'lomo', 'ojo', 'capsula', 'fibra']

// acabados físicos (modo PBR): metal y rugosidad de cada material
const FINISH: Record<string, Finish> = {
  hoja: { spec: 0.7, pow: 80, emis: 0.02, metal: 0.9, rough: 0.3 }, aleta: { spec: 0.4, pow: 40, emis: 0.02, metal: 0.55, rough: 0.5 },
  guarda: { spec: 0.6, pow: 60, emis: 0.02, metal: 0.85, rough: 0.38 }, ceramica: { spec: 0.5, pow: 50, emis: 0.03, metal: 0, rough: 0.28, wear: false },
  triangulo: { spec: 0.5, pow: 50, emis: 0.05, metal: 0, rough: 0.25, wear: false }, gatillo: { spec: 0.6, pow: 60, emis: 0.02, metal: 0.85, rough: 0.35 },
  filo: { spec: 0.4, pow: 40, emis: 2.4, metal: 0, rough: 0.3, alpha: 0.92, wear: false }, lomo: { spec: 0.4, pow: 40, emis: 2.2, metal: 0, rough: 0.3, alpha: 0.92, wear: false },
  ojo: { spec: 0.6, pow: 60, emis: 2.4, metal: 0, rough: 0.15, alpha: 0.95, wear: false }, capsula: { spec: 0.5, pow: 50, emis: 2.0, metal: 0, rough: 0.2, alpha: 0.9, wear: false },
  fibra: { spec: 0.3, pow: 30, emis: 1.8, metal: 0, rough: 0.4, alpha: 0.8, wear: false },
  mango: { spec: 0.15, pow: 10, emis: 0.01, metal: 0, rough: 0.85, wear: false }, borla: { spec: 0.2, pow: 15, emis: 0.05, metal: 0, rough: 0.8, wear: false },
  tornillos: { spec: 0.8, pow: 90, emis: 0.02, metal: 1, rough: 0.3 }, varilla: { spec: 0.4, pow: 40, emis: 0.01, metal: 0.2, rough: 0.5, wear: false },
  electronica: { spec: 0.3, pow: 20, emis: 0.3, metal: 0, rough: 0.5, alpha: 0.6, wear: false },
}

type Focus = Record<string, { c: [number, number, number]; r: number }>
function framing(D: Dims): { center: [number, number, number]; radius: number; focus: Focus } {
  const x0 = D.xG1 - 20, x1 = D.L, cx = (x0 + x1) / 2
  const xa = (D.xL0 + D.xL1) / 2, xh = 0.42 * D.L
  return {
    center: [cx, D.yc(D.L) / 3, 0], radius: (x1 - x0) / 2,
    focus: {
      guarda: { c: [D.xg + 5, D.yg - 8, 0], r: 190 }, ojo: { c: [D.xg, D.yg + 8, 0], r: 95 },
      aletas: { c: [xa, D.ySpine(xa), 0], r: 300 }, hamon: { c: [xh, D.yEdge(xh) + 6, 0], r: 170 },
      punta: { c: [D.L - 0.08 * D.L, D.yc(D.L) - 4, 0], r: 200 }, pomo: { c: [D.xG1 + 22, -6, 0], r: 110 },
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

export default function ArdidApp() {
  const [o, setO] = useState<ArdidOpts>({ ...DEFAULTS })
  const [got, setGot] = useState<Record<string, { printMm: [number, number, number]; fits: boolean; triangles: number }>>({})
  const [v, setV] = useState<Verification | null>(null)
  const [busy, setBusy] = useState('GENERANDO…'), [err, setErr] = useState(''), [prog, setProg] = useState<[number, number]>([0, 0])
  const [explode, setExplode] = useState(0), [glow, setGlow] = useState(true), [spin, setSpin] = useState(true), [lines, setLines] = useState(false)
  const [hidden, setHidden] = useState<string[]>([])
  const api = useRef<SwordViewerApi | null>(null), pool = useRef<Worker[]>([]), verifier = useRef<Worker | null>(null), req = useRef(0)
  const optsRef = useRef(o), job = useRef<{ req: number; mode: 'view' | 'export'; total: number; got: Got; done: number; look: Look } | null>(null)
  optsRef.current = o // eslint-disable-line react-hooks/refs -- espejo para los hilos (se lee solo desde manejadores)

  // la geometría no depende de los colores, de la luz ni de si está encendida
  const geomKey = JSON.stringify({ ...o, paleta: undefined, luz: undefined, estado: undefined })
  const meta = useMemo(() => { const g = JSON.parse(geomKey) as ArdidOpts; return specs({ ...g, quality: 'vista' }) }, [geomKey])
  const frame = useMemo(() => framing(meta.D), [meta])
  const frameRef = useRef(frame), metaRef = useRef(meta), hiddenRef = useRef(hidden)
  useEffect(() => { frameRef.current = frame }, [frame])
  useEffect(() => { metaRef.current = meta }, [meta])
  useEffect(() => { hiddenRef.current = hidden }, [hidden])

  const applyState = useCallback((a: SwordViewerApi, op: ArdidOpts) => {
    const luz = LUCES[op.luz].color
    const dim = '#3a2a4a'
    a.setPalette({ ...PALETAS[op.paleta], filo: op.estado === 1 ? luz : dim, lomo: op.estado === 1 ? luz : dim, ojo: op.estado === 1 ? luz : dim, capsula: op.estado === 1 ? luz : dim, fibra: luz, luz })
    a.setGlowGroups(op.estado === 1 ? GLOW : [])
    for (const [g] of GROUPS) a.setVisible(g, allowed(g, op.estado) && !hiddenRef.current.includes(g))
  }, [])

  const onReady = useCallback((a: SwordViewerApi | null) => {
    api.current = a
    if (!a) return
    applyState(a, optsRef.current)
    a.setLines(false)
    const j = job.current
    if (j && j.mode === 'view') { a.begin(frameRef.current.center, frameRef.current.radius); for (const p of Object.values(j.got)) addToView(a, p, j.look) }
  }, [applyState])

  const verifyNow = useCallback((mode: 'view' | 'export') => {
    const j = job.current
    if (!j) return
    const meshes = Object.values(j.got).map((p) => ({ key: p.key, positions: p.positions, indices: p.indices, raw: p.raw, dropped: p.dropped, printMm: p.printMm }))
    verifier.current?.postMessage({ type: 'verify', req: j.req, opts: { ...optsRef.current, quality: mode === 'export' ? 'exportar' : 'vista' }, meshes, json: mode === 'export' } satisfies VCmd)
  }, [])

  const finishExport = useCallback((m: Extract<VMsg, { type: 'verified' }>) => {
    const j = job.current
    if (!j) return
    const files: { name: string; data: Uint8Array }[] = []
    for (const s of metaRef.current.list) { const p = j.got[s.key]; if (s.print && p?.stl) files.push({ name: s.print.file.replace('.stl', s.print.count > 1 ? `-x${s.print.count}.stl` : '.stl'), data: new Uint8Array(p.stl) }) }
    files.push({ name: 'ardid-parametros.json', data: new TextEncoder().encode(m.json ?? '{}') })
    files.push({ name: 'LEEME.txt', data: new TextEncoder().encode(readme(m.json ?? '{}')) })
    const zip = zipStore(files)
    const a = document.createElement('a'); a.href = URL.createObjectURL(zip); a.download = `npx-05-ardid-${optsRef.current.largo}mm-${optsRef.current.curva}.zip`; a.click()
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
    pool.current = Array.from({ length: n }, () => { const w = new Worker(new URL('../../lib/arsenal/ardid/worker.ts', import.meta.url), { type: 'module' }); w.onmessage = onMsg; return w })
    const vw = new Worker(new URL('../../lib/arsenal/ardid/worker.ts', import.meta.url), { type: 'module' }); vw.onmessage = onMsg; verifier.current = vw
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
  useEffect(() => { if (api.current) applyState(api.current, optsRef.current) }, [o.paleta, o.luz, o.estado, applyState])
  useEffect(() => {
    const j = job.current
    if (j && j.mode === 'view' && j.done === pool.current.length && j.done > 0) verifyNow('view')
  }, [o.estado, verifyNow])
  useEffect(() => { api.current?.setExplode(explode) }, [explode])
  useEffect(() => { api.current?.setGlow(glow) }, [glow])
  useEffect(() => { api.current?.setLines(lines) }, [lines])
  useEffect(() => { api.current?.setSpin(spin) }, [spin])

  // holguras calibradas con la probeta para este material (se guardan en el navegador)
  useEffect(() => {
    const c = leerCalibraciones()[o.material]
    setO((p) => ({ ...p, cal: c ? { desliza: c.desliza, presion: c.presion, paso: c.paso } : null })) // eslint-disable-line react-hooks/set-state-in-effect -- localStorage solo existe en el cliente
  }, [o.material])

  const set = <K extends keyof ArdidOpts>(k: K, val: ArdidOpts[K]) => setO((p) => ({ ...p, [k]: val }))
  const toggleGroup = (g: string) => {
    const on = hidden.includes(g)
    setHidden((h) => (on ? h.filter((x) => x !== g) : [...h, g]))
    api.current?.setVisible(g, on && allowed(g, o.estado))
  }
  const exporting = busy.startsWith('PREPARANDO') || busy.includes('ALTA')
  const exportAll = () => { setBusy('PREPARANDO STL EN ALTA RESOLUCIÓN…'); setV(null); run('export') }
  const D = meta.D, pal = PALETAS[o.paleta]
  const printed = meta.list.filter((s) => s.print)
  const nPieces = printed.reduce((s, p) => s + (p.print?.count ?? 0), 0)
  const colorOf = (g: string) => (GLOW.includes(g) ? LUCES[o.luz].color : (pal as Record<string, string>)[g] ?? '#888')

  return (
    <div className="ar-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(300px, 1fr)', gap: 18, alignItems: 'start' }}>
      <div className="ar-view" style={{ position: 'sticky', top: 84, display: 'grid', gap: 10 }}>
        <div style={{ position: 'relative', height: 'min(64vh, 620px)', minHeight: 320, background: 'radial-gradient(circle at 50% 40%, #16181d 0%, #030405 78%)', border: '1px solid #ffffff14' }}>
          <SwordViewer onReady={onReady} finish={FINISH} look="pbr" initialAlpha={Math.PI / 2 - 0.42} />
          <div style={{ position: 'absolute', left: 10, top: 10, fontSize: 10.5, letterSpacing: 1.6, color: busy ? AMBER : GREEN, background: 'rgba(3,6,10,.72)', padding: '5px 9px', border: '1px solid #ffffff1e' }} role="status">
            {busy ? `● ${busy}${prog[1] && prog[0] < prog[1] ? ` ${prog[0]}/${prog[1]}` : ''}` : '● LISTO'}
          </div>
          <div style={{ position: 'absolute', left: 10, bottom: 10, fontSize: 10.5, letterSpacing: 1.6, color: LUCES[o.luz].color, background: 'rgba(3,6,10,.72)', padding: '5px 9px', border: `1px solid ${LUCES[o.luz].color}55` }}>{o.estado === 1 ? `● LUZ ${LUCES[o.luz].nombre.toUpperCase()}` : '○ APAGADA'}</div>
        </div>
        <label style={{ display: 'grid', gap: 4 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, letterSpacing: 1.4, color: DIM }}><span>EXPLOSIÓN · cómo se arma</span><b style={{ color: '#fff', fontWeight: 400 }}>{Math.round(explode * 100)}%</b></span>
          <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(Number(e.target.value))} style={{ width: '100%', accentColor: EMBER, minHeight: 28 }} />
        </label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>ENCUADRE</span>
          {([['todo', 'TODO'], ['guarda', 'GUARDA'], ['ojo', 'OJO'], ['aletas', 'ALETAS'], ['hamon', 'HAMON'], ['punta', 'PUNTA'], ['pomo', 'POMO']] as const).map(([k, l]) => (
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
          <H>LUZ</H>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Chip on={o.estado === 1} onClick={() => set('estado', 1)}>ENCENDIDA</Chip>
            <Chip on={o.estado === 0} onClick={() => set('estado', 0)}>APAGADA</Chip>
            {(Object.keys(LUCES) as (keyof typeof LUCES)[]).map((k) => (
              <Chip key={k} on={o.luz === k} onClick={() => set('luz', k as ArdidOpts['luz'])} color={LUCES[k].color}>{LUCES[k].nombre.toUpperCase()}</Chip>
            ))}
          </div>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>El filo es una tira translúcida cuyo borde es el hamon; el lomo de luz asoma entre las aletas. Encendida: una tira LED lateral detrás del filo, una fibra de brillo lateral bajo el lomo y un LED en el ojo y otro en la cápsula del pomo. Se enciende con el gatillo.</p>
        </section>

        <section style={{ ...card, display: 'grid', gap: 12 }}>
          <H>FORMA</H>
          <Slider label="LARGO DE LA HOJA" unit=" mm" value={o.largo} min={640} max={860} step={10} onChange={(x) => setO((p) => ({ ...p, largo: x, ancho: Math.max(p.ancho, anchoMin(x)) }))} />
          <Slider label="ANCHO DE LA HOJA (EN EL CUELLO)" unit=" mm" value={o.ancho} min={anchoMin(o.largo)} max={60} step={1} onChange={(x) => set('ancho', x)} />
          <div>
            <Sub>CURVA (SORI)</Sub>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {([['honda', 'HONDA'], ['suave', 'SUAVE']] as const).map(([k, l]) => <Chip key={k} on={o.curva === k} onClick={() => set('curva', k)}>{l}</Chip>)}
            </div>
          </div>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>Curva de {Math.round(D.S)} mm · {D.fins.length} aletas de {Math.round(D.fins[0].x1 - D.fins[0].x0)} a {Math.round(D.fins[D.fins.length - 1].x1 - D.fins[D.fins.length - 1].x0)} mm · una hoja más larga pide más ancho (mínimo {anchoMin(o.largo)} mm): si no, la varilla, el canal de la luz y la fibra no entran juntos.</p>
        </section>

        <section style={{ ...card, display: 'grid', gap: 12 }}>
          <H>COLORES</H>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(Object.keys(PALETAS) as (keyof typeof PALETAS)[]).map((k) => (
              <button key={k} type="button" className="press" aria-pressed={o.paleta === k} onClick={() => set('paleta', k)} style={{ minHeight: 40, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 8, fontFamily: mono, fontSize: 11, letterSpacing: 1.1, cursor: 'pointer', background: o.paleta === k ? '#ffffff10' : 'transparent', border: `1px solid ${o.paleta === k ? '#ffffffaa' : '#ffffff26'}`, color: '#dce8f6' }}>
                <span style={{ display: 'flex' }}>{(['hoja', 'aleta', 'guarda', 'ceramica', 'mango'] as const).map((g) => <i key={g} style={{ width: 9, height: 18, background: PALETAS[k][g], display: 'block' }} />)}</span>
                {PALETAS[k].nombre.toUpperCase()}
              </button>
            ))}
          </div>
        </section>

        <section style={{ ...card, display: 'grid', gap: 12 }}>
          <H>MATERIAL E IMPRESORA</H>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {([['pla', 'PLA'], ['petgcf', 'PETG-CF']] as const).map(([k, l]) => <Chip key={k} on={o.material === k} onClick={() => set('material', k)}>{l}</Chip>)}
          </div>
          <div>
            <Sub>CAMA DE IMPRESIÓN (LADO)</Sub>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[220, 256, 300].map((b) => <Chip key={b} on={o.maxPieza === b} onClick={() => set('maxPieza', b)}>{b} mm</Chip>)}
            </div>
          </div>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>Holguras {D.hol.fuente === 'calibrada' ? <b style={{ color: GREEN, fontWeight: 400 }}>calibradas con tu probeta</b> : 'por defecto'}: desliza {mmc(D.c)} · presión {mmc(D.cP)} · paso {mmc(D.cF)} mm. <Link href="/arsenal/espadas/probeta" style={{ color: AMBER }}>{D.hol.fuente === 'calibrada' ? 'Recalibrar' : 'Medir las de tu impresora'} →</Link> El filo y el lomo de luz, el ojo y la cápsula van en PETG translúcido; las aletas en negro; la cerámica y los triángulos en blanco.</p>
        </section>

        <section style={{ ...card, display: 'grid', gap: 8 }}>
          <H>PIEZAS A IMPRIMIR</H>
          <div style={{ fontSize: 11.5, color: DIM, lineHeight: 1.8 }}>
            Largo total {Math.round(D.L - D.xG1)} mm · {D.bA.length - 1} tramos por lámina · filo de luz en {D.nI}, lomo de luz en {D.nL} · {D.fins.length} aletas en una bandeja · {printed.length} archivos, {nPieces} piezas.
          </div>
          <div style={{ display: 'grid', gap: 2 }}>
            {printed.map((s) => {
              const g = got[s.key]
              return (
                <div key={s.key} style={{ display: 'grid', gridTemplateColumns: '10px 1fr auto', gap: 8, alignItems: 'center', fontSize: 11.5, color: '#c8daf0', padding: '3px 0', borderBottom: '1px solid #ffffff0d' }}>
                  <i style={{ width: 10, height: 10, background: colorOf(s.group), display: 'block', border: '1px solid #ffffff30' }} />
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
              {[['MASA', `${v.balance.masaG} g`], ['BALANCE', `${v.balance.puntoMm} mm`], ['INERCIA', `${v.balance.dinamica.inerciaKgCm2} kg·cm²`], ['PERCUSIÓN', `${v.balance.dinamica.percusionMm} mm`]].map(([k, x]) => (
                <div key={k} style={{ border: '1px solid #ffffff14', padding: '8px 10px' }}><div style={{ fontSize: 10, letterSpacing: 1.5, color: FAINT }}>{k}</div><div style={{ fontSize: 16, color: '#fff' }}>{x}</div></div>
              ))}
            </div>
          )}
          {v && <div style={{ fontSize: 10.5, lineHeight: 1.7, color: v.definitive ? GREEN : AMBER }}>{v.definitive ? `Medido sobre las mallas que se descargaron (resolución ${v.resolutionMm} mm).` : `Vista previa con malla de ${v.resolutionMm} mm: al descargar se vuelve a medir con una de 0,32 mm. Balance desde la cara de adelante del cuello, con relleno giroide de ~20 %.`}</div>}
          {v && v.checks.map((c) => (
            <div key={c.name} style={{ fontSize: 11.5, lineHeight: 1.7, color: c.ok ? '#c8daf0' : RED }}>
              <span style={{ color: c.ok ? GREEN : RED }}>{c.ok ? '●' : '✕'}</span> <b style={{ fontWeight: 400, color: '#fff' }}>{c.name}</b> <span style={{ color: DIM }}>— {c.detail}</span>
            </div>
          ))}
          <button type="button" className="press" onClick={exportAll} disabled={!!busy} style={{ minHeight: 48, marginTop: 6, background: `linear-gradient(90deg,#6a1fd0,${EMBER})`, color: '#0b0414', border: 'none', fontFamily: mono, fontWeight: 700, fontSize: 12, letterSpacing: 1.5, cursor: busy ? 'default' : 'pointer', opacity: busy && !exporting ? 0.5 : 1 }}>
            {exporting ? `${busy}${prog[1] && prog[0] < prog[1] ? ` ${prog[0]}/${prog[1]}` : ''}` : 'DESCARGAR TODO (STL + JSON)'}
          </button>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>
            El ZIP trae un STL por pieza, orientado para imprimir sin soportes (los tramos de la hoja con su rótulo de armado grabado; las aletas, todas en una bandeja), el JSON con las medidas, las holguras, los herrajes, el circuito, el balance y esta verificación, y un LEEME con el armado.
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
    const L: string[] = ['NPX-05 ARDID · la espada de Trickster · NeoProxy Arsenal', '', j.aviso, '', `Hoja ${j.medidas.largoHojaMm} mm (curva de ${j.medidas.curvaMm} mm) · largo total ${j.medidas.largoTotalMm} mm · holguras ${j.holguras.deslizaMm} / ${j.holguras.presionMm} / ${j.holguras.pasoMm} mm (${j.holguras.fuente})`, '', 'PIEZAS']
    for (const p of j.piezas) L.push(`  ${p.archivo}${p.copias > 1 ? ` (×${p.copias})` : ''} — ${p.nombre} · ${p.color} · ${p.nota}`)
    L.push('', 'HERRAJES')
    for (const x of j.herrajes) L.push(`  · ${x}`)
    L.push('', 'ARMADO',
      '  1. Láminas: pegar cada A con su B (las uniones quedan desfasadas), con la varilla en su canal, el filo de luz en su ranura, el lomo de luz en la suya y la fibra debajo, pasando por la ventana del cuello.',
      '  2. Aletas: de mayor a menor desde el cuello; cada una monta sobre el lomo de luz por su muesca y se pega al lomo.',
      '  3. Guarda: el LED del ojo en su cámara, el pulsador en su alojamiento, el gatillo entre las dos mitades; cerrar con 4 tornillos M3 sobre la raíz y el M3 del gatillo como eje. Ojos a presión, cerámica pegada.',
      '  4. Triángulos: tres trozos de filamento de 1,75 mm en los agujeros del borde del disco; un triángulo en cada uno.',
      '  5. Mango: la 18650 en la bahía, el módulo de carga en el pomo, la cápsula con su LED; cerrar sobre la espiga con 3 tornillos M3. Pasar el cordón por la anilla.')
    L.push('', `LUZ (${j.luz.color}, ${j.luz.encendida ? 'encendida' : 'apagada'})`)
    for (const x of j.electrico) L.push(`  · ${x}`)
    if (j.balance) L.push('', `BALANCE: ${j.balance.masaG} g; ${j.balance.nota}.`, `DINÁMICA: inercia alrededor de la mano ${j.balance.dinamica.inerciaKgCm2} kg·cm²; centro de percusión a ${j.balance.dinamica.percusionMm} mm (${j.balance.dinamica.percusionPct} % de la hoja).`)
    L.push('', `Verificación: ${j.verificacion?.ok ? 'todo encaja' : 'revisar'}`)
    for (const c of j.verificacion?.comprobaciones ?? []) L.push(`  ${c.ok ? '[ok]' : '[!!]'} ${c.name} — ${c.detail}`)
    L.push('', 'Pieza de exhibición. Diseño original de NeoProxy.')
    return L.join('\n')
  } catch { return 'NPX-05 ARDID — ver ardid-parametros.json' }
}
