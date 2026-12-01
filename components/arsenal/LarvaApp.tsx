'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import type { VCmd, VMsg, PartMsg } from '@/lib/arsenal/mascara/larva-worker'
import { specs, PALETAS, type Verification, type Spec } from '@/lib/arsenal/mascara/larva-build'
import { DEFAULTS, type LarvaOpts } from '@/lib/arsenal/mascara/larva'
import { TALLAS, RANGO, type Talla } from '@/lib/arsenal/mascara/model'
import { zipStore } from '@/lib/antesis/zip'
import { leerCalibraciones } from '@/lib/arsenal/holguras'
import type { SwordViewerApi, Finish } from './SwordViewer'

const SwordViewer = dynamic(() => import('./SwordViewer'), { ssr: false })

const mono = "'Space Mono', monospace"
const RED = '#ff3b3b', AMBER = '#e0b070', GREEN = '#7cf0b0', DIM = '#8fa8c4', FAINT = '#6f86a3', BAD = '#ff7a7a'
const mmc = (v: number) => v.toFixed(2).replace('.', ',')
const card: React.CSSProperties = { background: '#080c12', border: '1px solid #ffffff12', padding: '14px 16px' }

function Chip({ on, onClick, children, color = RED }: { on: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return <button type="button" className="press" aria-pressed={on} onClick={onClick} style={{ minHeight: 36, padding: '0 11px', flexShrink: 0, whiteSpace: 'nowrap', fontFamily: mono, fontSize: 11, letterSpacing: 1.1, cursor: 'pointer', background: on ? `${color}22` : 'transparent', border: `1px solid ${on ? color : '#ffffff26'}`, color: on ? color : '#9fb4cc' }}>{children}</button>
}
function Slider({ label, unit, value, min, max, step, onChange }: { label: string; unit?: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label style={{ display: 'grid', gap: 4 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, letterSpacing: 1.4, color: DIM }}><span>{label}</span><b style={{ color: '#fff', fontWeight: 400 }}>{value}{unit}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ width: '100%', accentColor: RED, minHeight: 28 }} />
    </label>
  )
}
const H = ({ children }: { children: React.ReactNode }) => <div style={{ fontSize: 11, letterSpacing: 3, color: RED, margin: '0 0 8px' }}>{children}</div>

const GROUPS: [string, string][] = [['mascara', 'CÁSCARA'], ['placas', 'PLACAS'], ['inserto', 'INSERTOS'], ['mica', 'MICAS'], ['correas', 'CORREAS'], ['cara', 'CARA']]
const FINISH: Record<string, Finish> = {
  mascara: { spec: 0.3, pow: 30, emis: 0.01, metal: 0.25, rough: 0.62 },
  placas: { spec: 0.6, pow: 60, emis: 0.02, metal: 0.55, rough: 0.34 },
  inserto: { spec: 0.4, pow: 40, emis: 0.08, metal: 0.1, rough: 0.4, wear: false },
  mica: { spec: 0.8, pow: 90, emis: 1.6, metal: 0, rough: 0.12, alpha: 0.88, wear: false },
  correas: { spec: 0.1, pow: 8, emis: 0.01, metal: 0, rough: 0.9, wear: false },
  cara: { spec: 0.1, pow: 10, emis: 0.02, metal: 0, rough: 0.9, alpha: 0.38, wear: false },
}
type Look = Record<string, { group: string; explode: [number, number, number] }>
type Got = Record<string, PartMsg>
function addToView(a: SwordViewerApi, p: PartMsg, look: Look) {
  const m = look[p.key]
  if (p.view && m) a.addPart({ key: p.key, group: m.group, explode: m.explode, view: p.view })
  for (const x of p.extra ?? []) a.addPart({ key: x.key, group: x.group, explode: m?.explode ?? [0, 0, 0], view: x.view })
}

export default function LarvaApp() {
  const [o, setO] = useState<LarvaOpts>({ ...DEFAULTS })
  const [got, setGot] = useState<Record<string, { printMm: [number, number, number]; fits: boolean; triangles: number }>>({})
  const [v, setV] = useState<Verification | null>(null)
  const [busy, setBusy] = useState('GENERANDO…'), [err, setErr] = useState(''), [prog, setProg] = useState<[number, number]>([0, 0])
  const [explode, setExplode] = useState(0), [glow, setGlow] = useState(true), [spin, setSpin] = useState(true), [lines, setLines] = useState(false)
  const [hidden, setHidden] = useState<string[]>(['cara', 'correas'])
  const api = useRef<SwordViewerApi | null>(null), pool = useRef<Worker[]>([]), verifier = useRef<Worker | null>(null), req = useRef(0)
  const optsRef = useRef(o), job = useRef<{ req: number; mode: 'view' | 'export'; total: number; got: Got; done: number; look: Look } | null>(null)
  optsRef.current = o // eslint-disable-line react-hooks/refs -- espejo para los hilos (se lee solo desde manejadores)

  // la geometría no depende de los colores
  const geomKey = JSON.stringify({ ...o, paleta: undefined })
  const meta = useMemo(() => { const g = JSON.parse(geomKey) as LarvaOpts; return specs({ ...g, quality: 'vista' }) }, [geomKey])
  const metaRef = useRef(meta), hiddenRef = useRef(hidden)
  useEffect(() => { metaRef.current = meta }, [meta])
  useEffect(() => { hiddenRef.current = hidden }, [hidden])
  const center = useMemo<[number, number, number]>(() => [0, (meta.D.yBed + meta.D.yTop) / 2, 0], [meta])
  const centerRef = useRef(center)
  useEffect(() => { centerRef.current = center }, [center])

  const applyState = useCallback((a: SwordViewerApi, op: LarvaOpts) => {
    const pal = PALETAS[op.paleta]
    a.setPalette({ mascara: pal.mascara, placas: pal.placas, inserto: pal.inserto, mica: '#ff2222', correas: '#141518', cara: '#a89a8c', luz: '#ff2222' })
    a.setGlowGroups(['mica'])
    for (const [g] of GROUPS) a.setVisible(g, !hiddenRef.current.includes(g))
  }, [])

  const onReady = useCallback((a: SwordViewerApi | null) => {
    api.current = a
    if (!a) return
    applyState(a, optsRef.current)
    a.setLines(false)
    const j = job.current
    if (j && j.mode === 'view') { a.begin(centerRef.current, 165); for (const p of Object.values(j.got)) addToView(a, p, j.look) }
  }, [applyState])

  const verifyNow = useCallback((mode: 'view' | 'export') => {
    const j = job.current
    if (!j) return
    const meshes = Object.values(j.got).map((p) => ({ key: p.key, positions: p.positions, indices: p.indices, raw: p.raw, plate: p.plate, dropped: p.dropped, printMm: p.printMm, mitad: p.mitad }))
    verifier.current?.postMessage({ type: 'verify', req: j.req, opts: { ...optsRef.current, quality: mode === 'export' ? 'exportar' : 'vista' }, meshes, json: mode === 'export' } satisfies VCmd)
  }, [])

  const finishExport = useCallback((m: Extract<VMsg, { type: 'verified' }>) => {
    const j = job.current
    if (!j) return
    const files: { name: string; data: Uint8Array }[] = []
    for (const s of metaRef.current.list) { const p = j.got[s.key]; if (s.print && p?.stl) files.push({ name: s.print.file, data: new Uint8Array(p.stl) }) }
    files.push({ name: 'larva-parametros.json', data: new TextEncoder().encode(m.json ?? '{}') })
    files.push({ name: 'LEEME.txt', data: new TextEncoder().encode(readme(m.json ?? '{}')) })
    const zip = zipStore(files)
    const a = document.createElement('a'); a.href = URL.createObjectURL(zip); a.download = `npx-l1-larva-${optsRef.current.talla === 'medida' ? `${optsRef.current.largo}x${optsRef.current.ancho}` : optsRef.current.talla}.zip`; a.click()
  }, [])

  useEffect(() => {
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
    // la máscara va sola en un hilo; el resto en el otro
    pool.current = Array.from({ length: 2 }, () => { const w = new Worker(new URL('../../lib/arsenal/mascara/larva-worker.ts', import.meta.url), { type: 'module' }); w.onmessage = onMsg; return w })
    const vw = new Worker(new URL('../../lib/arsenal/mascara/larva-worker.ts', import.meta.url), { type: 'module' }); vw.onmessage = onMsg; verifier.current = vw
    return () => { for (const w of pool.current) w.terminate(); vw.terminate(); pool.current = []; verifier.current = null }
  }, [finishExport, verifyNow, applyState])

  const run = useCallback((mode: 'view' | 'export') => {
    const id = ++req.current, M = metaRef.current
    const list: Spec[] = M.list.filter((s) => mode === 'view' || s.print)
    const look: Look = {}
    for (const s of M.list) look[s.key] = { group: s.group, explode: s.explode }
    job.current = { req: id, mode, total: list.length, got: {}, done: 0, look }
    setProg([0, list.length]); setErr('')
    if (mode === 'view') { setGot({}); setV(null); api.current?.begin(centerRef.current, 165) }
    const a = list.filter((s) => s.key === 'mascara').map((s) => s.key), b = list.filter((s) => s.key !== 'mascara').map((s) => s.key)
    pool.current[0]?.postMessage({ type: 'parts', req: id, opts: optsRef.current, keys: a, mode } satisfies VCmd)
    pool.current[1]?.postMessage({ type: 'parts', req: id, opts: optsRef.current, keys: b, mode } satisfies VCmd)
  }, [])

  useEffect(() => {
    const t = setTimeout(() => { setBusy('GENERANDO…'); run('view') }, 280)
    return () => clearTimeout(t)
  }, [geomKey, run])
  useEffect(() => { if (api.current) applyState(api.current, optsRef.current) }, [o.paleta, applyState])
  useEffect(() => { api.current?.setExplode(explode) }, [explode])
  useEffect(() => { api.current?.setGlow(glow) }, [glow])
  useEffect(() => { api.current?.setLines(lines) }, [lines])
  useEffect(() => { api.current?.setSpin(spin) }, [spin])
  useEffect(() => {
    const c = leerCalibraciones()[o.material]
    setO((p) => ({ ...p, cal: c ? { desliza: c.desliza, presion: c.presion, paso: c.paso } : null })) // eslint-disable-line react-hooks/set-state-in-effect -- localStorage solo existe en el cliente
  }, [o.material])

  const set = <K extends keyof LarvaOpts>(k: K, val: LarvaOpts[K]) => setO((p) => ({ ...p, [k]: val }))
  const setTalla = (t: Talla) => setO((p) => (t === 'medida' ? { ...p, talla: t } : { ...p, talla: t, ...TALLAS[t] }))
  const toggleGroup = (g: string) => {
    const on = hidden.includes(g)
    setHidden((h) => (on ? h.filter((x) => x !== g) : [...h, g]))
    api.current?.setVisible(g, on)
  }
  const exporting = busy.startsWith('PREPARANDO') || busy.includes('ALTA')
  const exportAll = () => { setBusy('PREPARANDO STL EN ALTA RESOLUCIÓN…'); setV(null); run('export') }
  const D = meta.D, pal = PALETAS[o.paleta]
  const printed = meta.list.filter((s) => s.print)

  return (
    <div className="ar-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(300px, 1fr)', gap: 18, alignItems: 'start' }}>
      <div className="ar-view" style={{ position: 'sticky', top: 84, display: 'grid', gap: 10 }}>
        <div style={{ position: 'relative', height: 'min(66vh, 640px)', minHeight: 340, background: 'radial-gradient(circle at 50% 40%, #1a1214 0%, #030405 78%)', border: '1px solid #ffffff14' }}>
          <SwordViewer onReady={onReady} finish={FINISH} look="pbr" initialAlpha={Math.PI / 2 - 0.55} />
          <div style={{ position: 'absolute', left: 10, top: 10, fontSize: 10.5, letterSpacing: 1.6, color: busy ? AMBER : GREEN, background: 'rgba(3,6,10,.72)', padding: '5px 9px', border: '1px solid #ffffff1e' }} role="status">
            {busy ? `● ${busy}${prog[1] && prog[0] < prog[1] ? ` ${prog[0]}/${prog[1]}` : ''}` : '● LISTO'}
          </div>
        </div>
        <label style={{ display: 'grid', gap: 4 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, letterSpacing: 1.4, color: DIM }}><span>EXPLOSIÓN · cómo se arma</span><b style={{ color: '#fff', fontWeight: 400 }}>{Math.round(explode * 100)}%</b></span>
          <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(Number(e.target.value))} style={{ width: '100%', accentColor: RED, minHeight: 28 }} />
        </label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>VISTA</span>
          {([['frente', 'FRENTE', Math.PI / 2, 1.45], ['tres', '3/4', Math.PI / 2 - 0.55, 1.36], ['perfil', 'PERFIL', 0.02, 1.45], ['adentro', 'ADENTRO', -Math.PI / 2 + 0.5, 1.3]] as const).map(([k, l, a, b]) => (
            <Chip key={k} on={false} onClick={() => { api.current?.view(a, b); api.current?.focus(center, 330) }}>{l}</Chip>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {GROUPS.map(([g, l]) => <Chip key={g} on={!hidden.includes(g)} onClick={() => toggleGroup(g)} color={AMBER}>{l}</Chip>)}
          <Chip on={glow} onClick={() => setGlow((x) => !x)} color={GREEN}>OJOS</Chip>
          <Chip on={lines} onClick={() => setLines((x) => !x)} color={GREEN}>TRAZOS</Chip>
          <Chip on={spin} onClick={() => setSpin((x) => !x)} color={GREEN}>GIRO</Chip>
        </div>
      </div>

      <div style={{ display: 'grid', gap: 14 }}>
        <section style={{ ...card, display: 'grid', gap: 12 }}>
          <H>TU CARA</H>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(['S', 'M', 'L', 'medida'] as Talla[]).map((t) => <Chip key={t} on={o.talla === t} onClick={() => setTalla(t)}>{t === 'medida' ? 'A MEDIDA' : `TALLA ${t}`}</Chip>)}
          </div>
          {o.talla === 'medida' ? (
            <>
              <Slider label="LARGO: MENTÓN → RAÍZ DE LA NARIZ" unit=" mm" value={o.largo} min={RANGO.largo[0]} max={RANGO.largo[1]} step={1} onChange={(x) => set('largo', x)} />
              <Slider label="ANCHO ENTRE PÓMULOS" unit=" mm" value={o.ancho} min={RANGO.ancho[0]} max={RANGO.ancho[1]} step={1} onChange={(x) => set('ancho', x)} />
              <Slider label="NARIZ (DE LA BASE A LA PUNTA)" unit=" mm" value={o.nariz} min={RANGO.nariz[0]} max={RANGO.nariz[1]} step={1} onChange={(x) => set('nariz', x)} />
            </>
          ) : (
            <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>Talla {o.talla}: {o.largo} mm del mentón a la raíz de la nariz, {o.ancho} mm entre pómulos, nariz de {o.nariz} mm. Con «a medida» pones tus tres medidas (una regla y un espejo alcanzan).</p>
          )}
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>La cara es un modelo paramétrico, no un escaneo: la máscara la envuelve con aire y se apoya en tres almohadillas de espuma cuyo espesor te da la verificación.</p>
        </section>

        <section style={{ ...card, display: 'grid', gap: 12 }}>
          <H>COLORES</H>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(Object.keys(PALETAS) as (keyof typeof PALETAS)[]).map((k) => (
              <button key={k} type="button" className="press" aria-pressed={o.paleta === k} onClick={() => set('paleta', k)} style={{ minHeight: 40, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 8, fontFamily: mono, fontSize: 11, letterSpacing: 1.1, cursor: 'pointer', background: o.paleta === k ? '#ffffff10' : 'transparent', border: `1px solid ${o.paleta === k ? '#ffffffaa' : '#ffffff26'}`, color: '#dce8f6' }}>
                <span style={{ display: 'flex' }}>{(['mascara', 'placas', 'inserto'] as const).map((g) => <i key={g} style={{ width: 9, height: 18, background: PALETAS[k][g], display: 'block' }} />)}</span>
                {PALETAS[k].nombre.toUpperCase()}
              </button>
            ))}
          </div>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>La máscara se imprime en el color de la cáscara; las placas en relieve se pintan del segundo tono (las juntas quedan oscuras). Los insertos van impresos aparte en {o.paleta === 'daemon' ? 'el rojo de D' : 'rojo'}; las micas, en PETG translúcido o acrílico ahumado.</p>
        </section>

        <section style={{ ...card, display: 'grid', gap: 12 }}>
          <H>MATERIAL E IMPRESORA</H>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {([['pla', 'PLA'], ['petgcf', 'PETG-CF']] as const).map(([k, l]) => <Chip key={k} on={o.material === k} onClick={() => set('material', k)}>{l}</Chip>)}
            {[220, 256, 300].map((b) => <Chip key={b} on={o.maxPieza === b} onClick={() => set('maxPieza', b)}>CAMA {b}</Chip>)}
          </div>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>Se imprime de pie, apoyada en el corte de abajo del mentón, sin soportes: ~{Math.round(D.yTop - D.yBed)} mm de alto. Holgura de los insertos {D.hol.fuente === 'calibrada' ? <b style={{ color: GREEN, fontWeight: 400 }}>calibrada con tu probeta</b> : 'por defecto'}: {mmc(D.c)} mm. <Link href="/arsenal/espadas/probeta" style={{ color: AMBER }}>{D.hol.fuente === 'calibrada' ? 'Recalibrar' : 'Medir la de tu impresora'} →</Link></p>
        </section>

        <section style={{ ...card, display: 'grid', gap: 8 }}>
          <H>PIEZAS A IMPRIMIR</H>
          <div style={{ display: 'grid', gap: 2 }}>
            {printed.map((s) => {
              const g = got[s.key], col = s.group === 'mascara' ? pal.mascara : s.group === 'mica' ? '#5a1010' : pal.inserto
              return (
                <div key={s.key} style={{ display: 'grid', gridTemplateColumns: '10px 1fr auto', gap: 8, alignItems: 'center', fontSize: 11.5, color: '#c8daf0', padding: '3px 0', borderBottom: '1px solid #ffffff0d' }}>
                  <i style={{ width: 10, height: 10, background: col, display: 'block', border: '1px solid #ffffff30' }} />
                  <span>{s.name}</span>
                  <span style={{ color: !g ? FAINT : g.fits ? GREEN : BAD }}>{g ? `${g.printMm[0]}×${g.printMm[1]}×${g.printMm[2]}` : '…'}</span>
                </div>
              )
            })}
          </div>
        </section>

        <section style={{ ...card, display: 'grid', gap: 8 }}>
          <H>VERIFICACIÓN</H>
          {!v && <div style={{ fontSize: 11.5, color: FAINT }}>{busy ? 'Calculando la máscara y midiendo…' : '—'}</div>}
          {v && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))', gap: 6, marginBottom: 4 }}>
              {[['PESO', `${v.masaG} g`], ['NARIZ', `${v.cara.narizMm} mm`], ['LABIOS', `${v.cara.labiosMm} mm`], ['VOLADIZO', `${Math.max(...v.voladizos.map((x) => x.mm2))} mm²`]].map(([k, x]) => (
                <div key={k} style={{ border: '1px solid #ffffff14', padding: '8px 10px' }}><div style={{ fontSize: 10, letterSpacing: 1.5, color: FAINT }}>{k}</div><div style={{ fontSize: 16, color: '#fff' }}>{x}</div></div>
              ))}
            </div>
          )}
          {v && <div style={{ fontSize: 10.5, lineHeight: 1.7, color: v.definitive ? GREEN : AMBER }}>{v.definitive ? `Medido sobre las mallas que se descargaron (resolución ${v.resolutionMm} mm).` : `Vista previa con malla de ${v.resolutionMm} mm: al descargar se vuelve a medir con una de 0,4 mm.`}</div>}
          {v && v.checks.map((c) => (
            <div key={c.name} style={{ fontSize: 11.5, lineHeight: 1.7, color: c.ok ? '#c8daf0' : BAD }}>
              <span style={{ color: c.ok ? GREEN : BAD }}>{c.ok ? '●' : '✕'}</span> <b style={{ fontWeight: 400, color: '#fff' }}>{c.name}</b> <span style={{ color: DIM }}>— {c.detail}</span>
            </div>
          ))}
          <button type="button" className="press" onClick={exportAll} disabled={!!busy} style={{ minHeight: 48, marginTop: 6, background: 'linear-gradient(90deg,#7a0000,#ff2b2b)', color: '#140303', border: 'none', fontFamily: mono, fontWeight: 700, fontSize: 12, letterSpacing: 1.5, cursor: busy ? 'default' : 'pointer', opacity: busy && !exporting ? 0.5 : 1 }}>
            {exporting ? `${busy}${prog[1] && prog[0] < prog[1] ? ` ${prog[0]}/${prog[1]}` : ''}` : 'DESCARGAR TODO (STL + JSON) · ~1–2 MIN'}
          </button>
          <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>
            El ZIP trae la máscara entera (de pie, lista para el laminador), la bandeja de insertos, la de las micas, el JSON con las medidas de tu cara, la receta de impresión, la guía de pintura y esta verificación, y un LEEME con el armado.
          </p>
          {err && <div style={{ fontSize: 11.5, color: BAD }}>{err}</div>}
        </section>
      </div>
      <style>{`@media (max-width: 900px) { .ar-grid { grid-template-columns: 1fr !important; } .ar-view { position: static !important; } }`}</style>
    </div>
  )
}

function readme(json: string): string {
  try {
    const j = JSON.parse(json)
    const L: string[] = ['NPX-L1 LARVA · la máscara de D · NeoProxy Arsenal', '', j.aviso, '', `Cara: talla ${j.cara.talla} · ${j.cara.largoMentonRaizNarizMm} mm mentón–raíz de la nariz · ${j.cara.anchoPomulosMm} mm entre pómulos · nariz de ${j.cara.narizMm} mm`, '', 'PIEZAS']
    for (const p of j.piezas) L.push(`  ${p.archivo} — ${p.nombre} · ${p.color} · ${p.nota}`)
    L.push('', 'IMPRESIÓN', `  ${j.impresion.orientacion}; capa ${j.impresion.capaMm} mm, ${j.impresion.perimetros} perímetros, relleno ${j.impresion.relleno}.`, `  Micas: ${j.impresion.micas}. Insertos: ${j.impresion.insertos}.`)
    L.push('', 'PINTURA', `  ${j.pintura.guia}.`)
    L.push('', 'HERRAJES')
    for (const x of j.herrajes) L.push(`  · ${x}`)
    L.push('', 'ARMADO',
      '  1. Lija el corte del mentón y las juntas entre placas; imprimación y el color de la cáscara.',
      '  2. Enmascara las juntas y pinta las placas en relieve del segundo tono.',
      '  3. Pega cada inserto en su bolsillo (entran a mano: las paredes son a 45°).',
      '  4. Pega las micas por dentro, en el piso plano de cada cuenca.',
      '  5. Pega las almohadillas de espuma (frente, pómulos, mentón) con el espesor que indica la verificación.',
      '  6. Pasa las correas por las ranuras de los costados.')
    L.push('', `Verificación: ${j.verificacion?.ok ? 'todo en orden' : 'revisar'}`)
    for (const c of j.verificacion?.comprobaciones ?? []) L.push(`  ${c.ok ? '[ok]' : '[!!]'} ${c.name} — ${c.detail}`)
    L.push('', 'Pieza de exhibición. Diseño original de NeoProxy.')
    return L.join('\n')
  } catch { return 'NPX-L1 LARVA — ver larva-parametros.json' }
}
