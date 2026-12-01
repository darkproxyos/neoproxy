'use client'

// ARSENAL · ARMERÍA — el armador: cinco rieles (40 hojas, 40 guardas, 40 mangos, 40 pomos y 12 remates),
// el visor con la espada armada, el balance al instante (tabla de masas + lastre), la verificación de esa
// combinación y las descargas (la espada entera o una pieza sola). Las mallas se calculan en hilos aparte
// y se guardan: cambiar el pomo no vuelve a calcular la hoja.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import type { VCmd, VMsg, PartMsg } from '@/lib/arsenal/armeria/worker'
import { specs, CATALOGO, ACABADOS, ACENTOS, CLAVE, FAMILIAS, codigo, cleanOpts, balanceRapido, proporcion, remateSugerido, type ArmeriaOpts, type Verification, type Spec, type Sel, type Fam } from '@/lib/arsenal/armeria/build'
import type { Estilo } from '@/lib/arsenal/armeria/hojas'
import { zipStore } from '@/lib/antesis/zip'
import { leerCalibraciones } from '@/lib/arsenal/holguras'
import type { SwordViewerApi, Finish } from './SwordViewer'

const SwordViewer = dynamic(() => import('./SwordViewer'), { ssr: false })

const mono = "'Space Mono', monospace"
const AMBER = '#e0b070', GREEN = '#7cf0b0', RED = '#ff7a7a', DIM = '#8fa8c4', FAINT = '#6f86a3', ACC = '#9fd0ff'
const card: React.CSSProperties = { background: '#080c12', border: '1px solid #ffffff12', padding: '14px 16px' }
const pad2 = (n: number) => String(n).padStart(2, '0')

function Chip({ on, onClick, children, color = ACC, title }: { on: boolean; onClick: () => void; children: React.ReactNode; color?: string; title?: string }) {
  return <button type="button" className="press" aria-pressed={on} title={title} onClick={onClick} style={{ minHeight: 36, padding: '0 11px', flexShrink: 0, whiteSpace: 'nowrap', fontFamily: mono, fontSize: 11, letterSpacing: 1.1, cursor: 'pointer', background: on ? `${color}22` : 'transparent', border: `1px solid ${on ? color : '#ffffff26'}`, color: on ? color : '#9fb4cc' }}>{children}</button>
}
const H = ({ children, c = ACC }: { children: React.ReactNode; c?: string }) => <div style={{ fontSize: 11, letterSpacing: 3, color: c, margin: '0 0 8px' }}>{children}</div>

export const FAMS: { fam: Fam; nombre: string; letra: string }[] = [
  { fam: 'hoja', nombre: 'HOJA', letra: 'H' }, { fam: 'guarda', nombre: 'GUARDA', letra: 'G' }, { fam: 'mango', nombre: 'MANGO', letra: 'M' }, { fam: 'pomo', nombre: 'POMO', letra: 'P' }, { fam: 'remate', nombre: 'REMATE', letra: 'R' },
]
const selKey = CLAVE
// espadas firmadas: una por agente de NeoProxy y algunas más
export const FIRMADAS: { nombre: string; lema: string; sel: Sel; acabado: keyof typeof ACABADOS; acento: keyof typeof ACENTOS }[] = [
  { nombre: 'HÉROE', lema: 'la del protagonista', sel: { h: 22, g: 2, m: 12, p: 6, r: 5 }, acabado: 'acero', acento: 'cian' },
  { nombre: 'DARKPROXY', lema: 'la raíz', sel: { h: 25, g: 22, m: 5, p: 9, r: 7 }, acabado: 'negro', acento: 'rojo' },
  { nombre: 'METATRÓN', lema: 'el orquestador', sel: { h: 13, g: 9, m: 7, p: 4, r: 3 }, acabado: 'oro', acento: 'cian' },
  { nombre: 'D', lema: 'el daemon', sel: { h: 6, g: 14, m: 8, p: 12, r: 3 }, acabado: 'negro', acento: 'verde' },
  { nombre: 'SNAKE', lema: 'el intérprete', sel: { h: 9, g: 3, m: 21, p: 20, r: 5 }, acabado: 'acero', acento: 'verde' },
  { nombre: 'GENOS', lema: 'la fábrica', sel: { h: 5, g: 6, m: 10, p: 22, r: 7 }, acabado: 'acero', acento: 'rojo' },
  { nombre: 'TRICKSTER', lema: 'el engaño', sel: { h: 18, g: 16, m: 28, p: 8, r: 8 }, acabado: 'negro', acento: 'violeta' },
  { nombre: 'PROTOTYPE', lema: 'lo emergente', sel: { h: 17, g: 7, m: 30, p: 29, r: 8 }, acabado: 'hueso', acento: 'violeta' },
  { nombre: 'RONIN', lema: 'la clásica', sel: { h: 1, g: 19, m: 1, p: 1, r: 1 }, acabado: 'acero', acento: 'oro' },
  { nombre: 'CENTINELA', lema: 'la pesada', sel: { h: 29, g: 17, m: 22, p: 30, r: 6 }, acabado: 'oro', acento: 'rojo' },
  { nombre: 'VANGUARDIA', lema: 'la industrial', sel: { h: 31, g: 31, m: 34, p: 33, r: 11 }, acabado: 'acero', acento: 'rojo' },
  { nombre: 'ESPECTRO', lema: 'la del sigilo', sel: { h: 39, g: 36, m: 32, p: 31, r: 12 }, acabado: 'negro', acento: 'cian' },
  { nombre: 'TITÁN', lema: 'la de dos manos', sel: { h: 33, g: 35, m: 39, p: 38, r: 7 }, acabado: 'acero', acento: 'oro' },
]
const ESTILOS: [Estilo | 'todos', string][] = [['todos', 'TODOS'], ['oriental', 'ORIENTAL'], ['occidental', 'OCCIDENTAL'], ['tecno', 'TECNO'], ['organico', 'ORGÁNICO']]

// miniaturas: una lámina por familia, 8 columnas de 240 × 120
const SHEET = { tw: 240, th: 120, cols: 8 }
const CW = 132, CH = 66

const FINISH: Record<string, Finish> = {
  // satinado en las caras, pulido en biseles, chaflanes y collares (el visor recibe las dos superficies por separado)
  hoja: { spec: 0.6, pow: 60, emis: 0.02, metal: 0.78, rough: 0.5 }, 'hoja-pulido': { spec: 0.9, pow: 120, emis: 0.02, metal: 0.96, rough: 0.17 },
  guarda: { spec: 0.6, pow: 60, emis: 0.02, metal: 0.86, rough: 0.46 }, 'guarda-pulido': { spec: 0.85, pow: 110, emis: 0.02, metal: 0.95, rough: 0.2 },
  mango: { spec: 0.15, pow: 10, emis: 0.01, metal: 0.05, rough: 0.82, wear: false }, 'mango-pulido': { spec: 0.8, pow: 100, emis: 0.02, metal: 0.92, rough: 0.26 },
  pomo: { spec: 0.6, pow: 60, emis: 0.02, metal: 0.88, rough: 0.36 }, 'pomo-pulido': { spec: 0.85, pow: 110, emis: 0.02, metal: 0.95, rough: 0.18 },
  separador: { spec: 0.2, pow: 20, emis: 0.01, metal: 0.05, rough: 0.7, wear: false }, lastre: { spec: 0.6, pow: 60, emis: 0.02, metal: 1, rough: 0.3 },
  incrustacion: { spec: 0.5, pow: 50, emis: 0.35, metal: 0.1, rough: 0.3, wear: false }, gema: { spec: 0.6, pow: 60, emis: 0.45, metal: 0.1, rough: 0.15, wear: false },
  menuki: { spec: 0.6, pow: 60, emis: 0.1, metal: 0.9, rough: 0.3 }, remate: { spec: 0.6, pow: 60, emis: 0.35, metal: 0.2, rough: 0.25, wear: false },
  varilla: { spec: 0.6, pow: 60, emis: 0.02, metal: 1, rough: 0.35 }, tuercas: { spec: 0.6, pow: 60, emis: 0.02, metal: 1, rough: 0.3 }, carbono: { spec: 0.3, pow: 30, emis: 0.01, metal: 0.2, rough: 0.5, wear: false },
}
// las piezas de color no emiten luz (son filamento de color): solo un poco de brillo propio para que se lean
const GLOW: string[] = []

type Look = Record<string, { group: string; explode: [number, number, number] }>
type Meta = ReturnType<typeof specs>
type Job = { req: number; mode: 'view' | 'export'; want: string[]; got: Record<string, PartMsg>; pending: number; done: number; look: Look; fam: Fam | null; M: Meta; opts: ArmeriaOpts }

function cacheKey(s: Spec, o: ArmeriaOpts, c: { c: number; cP: number; cF: number }, Lg: number, Lp: number): string {
  // el pomo depende del largo del mango; el remate, además, del largo del pomo; el separador del lastre, de todo
  const id = s.fam && s.group !== 'separador' ? `${s.fam[0]}${o.sel[selKey[s.fam]]}${s.fam === 'pomo' ? `L${Lg}` : s.fam === 'remate' ? `L${Lg + Lp}` : ''}` : `x${codigo(o.sel)}`
  return `${id}|${o.maxPieza}|${c.c},${c.cP},${c.cF}|${s.key}`
}

export default function ArmeriaApp() {
  const [o, setO] = useState<ArmeriaOpts>(() => cleanOpts({ sel: FIRMADAS[0].sel }))
  const [acabado, setAcabado] = useState<keyof typeof ACABADOS>('acero'), [acento, setAcento] = useState<keyof typeof ACENTOS>('cian')
  const [estilo, setEstilo] = useState<Estilo | 'todos'>('todos')
  const [v, setV] = useState<Verification | null>(null)
  const [busy, setBusy] = useState('ARMANDO…'), [err, setErr] = useState(''), [prog, setProg] = useState<[number, number]>([0, 0])
  const [explode, setExplode] = useState(0), [spin, setSpin] = useState(true), [copiado, setCopiado] = useState(false)
  const [candado, setCandado] = useState<Record<Fam, boolean>>({ hoja: false, guarda: false, mango: false, pomo: false, remate: false })
  const rails = useRef<Partial<Record<Fam, HTMLDivElement | null>>>({})
  const api = useRef<SwordViewerApi | null>(null), pool = useRef<Worker[]>([]), verifier = useRef<Worker | null>(null), req = useRef(0)
  const cache = useRef(new Map<string, PartMsg>()), shown = useRef(new Set<string>())
  const optsRef = useRef(o), job = useRef<Job | null>(null), palRef = useRef({ acabado, acento })
  optsRef.current = o // eslint-disable-line react-hooks/refs -- espejo para los hilos (se lee solo desde manejadores)
  palRef.current = { acabado, acento } // eslint-disable-line react-hooks/refs -- ídem

  const geomKey = JSON.stringify({ sel: o.sel, maxPieza: o.maxPieza, material: o.material, cal: o.cal })
  const meta = useMemo(() => { const g = JSON.parse(geomKey) as ArmeriaOpts; return specs({ ...g, quality: 'vista' }) }, [geomKey])
  const metaRef = useRef(meta)
  useEffect(() => { metaRef.current = meta }, [meta])
  const D = meta.D
  const frame = useMemo(() => {
    const x0 = D.GP.xRemate - 30, x1 = D.L
    return { center: [(x0 + x1) / 2, 0, 0] as [number, number, number], radius: (x1 - x0) / 2, focus: { guarda: { c: [-10, 0, 0] as [number, number, number], r: 170 }, punta: { c: [D.L - 70, D.GH.yc(D.L - 70), 0] as [number, number, number], r: 160 }, pomo: { c: [D.GP.xRemate + 20, 0, 0] as [number, number, number], r: 120 }, mango: { c: [D.xE / 2 - 10, 0, 0] as [number, number, number], r: Math.max(150, D.md.Lg) } } }
  }, [D])
  const frameRef = useRef(frame)
  useEffect(() => { frameRef.current = frame }, [frame])

  const paint = useCallback((a: SwordViewerApi) => {
    const A = ACABADOS[palRef.current.acabado], ac = ACENTOS[palRef.current.acento].color
    a.setPalette({ hoja: A.hoja, guarda: A.guarda, mango: A.mango, 'mango-pulido': A.guarda, pomo: A.pomo, incrustacion: ac, gema: ac, remate: ac, menuki: palRef.current.acabado === 'oro' ? '#d9b25a' : '#b58a35', varilla: '#9aa0a8', tuercas: '#c0c4ca', carbono: '#26282c', separador: '#5a5e66', lastre: '#c0c4ca', luz: ac })
    a.setGlowGroups(GLOW)
  }, [])

  const show = useCallback((a: SwordViewerApi, p: PartMsg, look: Look) => { const m = look[p.key]; if (p.view && m) { a.addPart({ key: p.key, group: m.group, explode: m.explode, view: p.view }); shown.current.add(p.key) } }, [])

  const onReady = useCallback((a: SwordViewerApi | null) => {
    api.current = a
    if (!a) return
    paint(a); a.setLines(false)
    const j = job.current
    a.begin(frameRef.current.center, frameRef.current.radius)
    shown.current.clear()
    if (j && j.mode === 'view') for (const p of Object.values(j.got)) show(a, p, j.look)
  }, [paint, show])

  const verifyNow = useCallback((mode: 'view' | 'export') => {
    const j = job.current
    if (!j) return
    const meshes = Object.values(j.got).map((p) => ({ key: p.key, positions: p.positions, indices: p.indices, raw: p.raw, dropped: p.dropped, printMm: p.printMm }))
    verifier.current?.postMessage({ type: 'verify', req: j.req, opts: { ...j.opts, quality: mode === 'export' ? 'exportar' : 'vista' }, meshes, json: mode === 'export' } satisfies VCmd)
  }, [])

  const finishExport = useCallback((json: string | undefined) => {
    const j = job.current
    if (!j) return
    const files: { name: string; data: Uint8Array }[] = []
    for (const s of j.M.list) { const p = j.got[s.key]; if (s.print && p?.stl) files.push({ name: s.print.file.replace('.stl', s.print.count > 1 ? `-x${s.print.count}.stl` : '.stl'), data: new Uint8Array(p.stl) }) }
    const cod = codigo(j.opts.sel)
    const nombre = j.fam ? `${FAMS.find((f) => f.fam === j.fam)!.letra}${pad2(j.opts.sel[selKey[j.fam]])}` : cod
    if (json) files.push({ name: `${cod}-parametros.json`, data: new TextEncoder().encode(json) })
    files.push({ name: 'LEEME.txt', data: new TextEncoder().encode(leeme(json, j.fam, nombre)) })
    const zip = zipStore(files)
    const a = document.createElement('a'); a.href = URL.createObjectURL(zip); a.download = `npx-armeria-${nombre.toLowerCase()}.zip`; a.click()
    setBusy('')
  }, [])

  const tryFinish = useCallback(() => {
    const j = job.current
    if (!j || j.pending > 0) return
    if (j.mode === 'view') {
      if (api.current) for (const k of [...shown.current]) if (!j.look[k]) { api.current.removePart(k); shown.current.delete(k) }
      setBusy('VERIFICANDO…'); verifyNow('view')
    } else if (j.fam) finishExport(undefined)
    else { setBusy('VERIFICANDO EN ALTA RESOLUCIÓN…'); verifyNow('export') }
  }, [verifyNow, finishExport])

  useEffect(() => {
    const n = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1))
    const onMsg = (e: MessageEvent<VMsg>) => {
      const m = e.data, j = job.current
      if (!j || m.req !== j.req) return
      if (m.type === 'error') { setBusy(''); setErr(m.error); return }
      if (m.type === 'part') {
        j.got[m.key] = m; j.pending--
        if (j.mode === 'view') {
          const s = j.M.list.find((q) => q.key === m.key)
          if (s) { cache.current.set(cacheKey(s, j.opts, j.M.D.K, j.M.D.md.Lg, j.M.D.pd.L), m); if (cache.current.size > 90) cache.current.delete(cache.current.keys().next().value as string) }
          if (api.current) { show(api.current, m, j.look); paint(api.current) }
        }
        setProg([j.want.length - j.pending, j.want.length])
      } else if (m.type === 'done') {
        j.done++
        if (j.done === pool.current.length) tryFinish()
      } else if (m.type === 'verified') {
        setV(m.v)
        if (j.mode === 'export') finishExport(m.json); else setBusy('')
      }
    }
    pool.current = Array.from({ length: n }, () => { const w = new Worker(new URL('../../lib/arsenal/armeria/worker.ts', import.meta.url), { type: 'module' }); w.onmessage = onMsg; return w })
    const vw = new Worker(new URL('../../lib/arsenal/armeria/worker.ts', import.meta.url), { type: 'module' }); vw.onmessage = onMsg; verifier.current = vw
    return () => { for (const w of pool.current) w.terminate(); vw.terminate(); pool.current = []; verifier.current = null }
  }, [tryFinish, finishExport, show, paint])

  const run = useCallback((mode: 'view' | 'export', fam: Fam | null = null) => {
    const id = ++req.current, M = metaRef.current, K = M.D.K
    const look: Look = {}
    for (const s of M.list) look[s.key] = { group: s.group, explode: s.explode }
    const list = M.list.filter((s) => (mode === 'view' ? true : !!s.print && (!fam || s.fam === fam)))
    const got: Record<string, PartMsg> = {}, need: Spec[] = []
    for (const s of list) { const c = mode === 'view' ? cache.current.get(cacheKey(s, optsRef.current, K, M.D.md.Lg, M.D.pd.L)) : undefined; if (c) got[s.key] = c; else need.push(s) }
    job.current = { req: id, mode, want: list.map((s) => s.key), got, pending: need.length, done: 0, look, fam, M, opts: optsRef.current }
    setProg([list.length - need.length, list.length]); setErr('')
    if (mode === 'view') { setV(null); if (api.current) { for (const p of Object.values(got)) show(api.current, p, look); paint(api.current) } }
    // reparto por costo entre los hilos
    const load = pool.current.map(() => 0), parts: string[][] = pool.current.map(() => [])
    for (const s of [...need].sort((a, b) => b.cost - a.cost)) { const i = load.indexOf(Math.min(...load)); parts[i].push(s.key); load[i] += s.cost }
    pool.current.forEach((w, i) => w.postMessage({ type: 'parts', req: id, opts: M.D.o, keys: parts[i], mode } satisfies VCmd))
  }, [show, paint])

  // la combinación vive en la dirección (#H22-G02-M12-P06-R05): se puede compartir. Sin remate (enlaces de
  // la versión 1), el que el pomo trae de fábrica
  useEffect(() => {
    const m = location.hash.match(/H(\d+)-G(\d+)-M(\d+)-P(\d+)(?:-R(\d+))?/i)
    if (m) setO((p) => cleanOpts({ ...p, sel: { h: +m[1], g: +m[2], m: +m[3], p: +m[4], r: m[5] ? +m[5] : remateSugerido(+m[4]) } })) // eslint-disable-line react-hooks/set-state-in-effect -- la dirección solo existe en el cliente
  }, [])
  useEffect(() => { history.replaceState(null, '', `#${codigo(o.sel)}`) }, [o.sel])
  // cada riel se corre hasta dejar a la vista la pieza elegida (al azar, firmadas, enlaces)
  useEffect(() => {
    for (const f of FAMILIAS) {
      const rail = rails.current[f], btn = rail?.querySelector<HTMLElement>(`[data-id="${o.sel[selKey[f]]}"]`)
      if (rail && btn) { const left = btn.offsetLeft - (rail.clientWidth - btn.clientWidth) / 2; if (Math.abs(rail.scrollLeft - left) > btn.clientWidth) rail.scrollTo({ left: Math.max(0, left), behavior: 'smooth' }) }
    }
  }, [o.sel])
  useEffect(() => {
    const t = setTimeout(() => { setBusy('ARMANDO…'); run('view') }, 200)
    return () => clearTimeout(t)
  }, [geomKey, run])
  useEffect(() => { if (api.current) paint(api.current) }, [acabado, acento, paint])
  useEffect(() => { api.current?.setExplode(explode) }, [explode])
  useEffect(() => { api.current?.setSpin(spin) }, [spin])
  useEffect(() => { const c = leerCalibraciones()[o.material]; setO((p) => ({ ...p, cal: c ? { desliza: c.desliza, presion: c.presion, paso: c.paso } : null })) }, [o.material]) // eslint-disable-line react-hooks/set-state-in-effect -- localStorage solo existe en el cliente

  const pick = (fam: Fam, id: number) => setO((p) => ({ ...p, sel: { ...p.sel, [selKey[fam]]: id } }))
  // al azar: respeta los rieles con candado y el estilo; entre 400 combinaciones se queda con una que quede
  // bien balanceada (60–125 mm de la guarda, con su lastre) y en proporción; si no hay, con la mejor
  const azar = () => {
    const pool = (fam: Fam) => (CATALOGO[fam] as { id: number; estilo: Estilo[] }[]).filter((x) => estilo === 'todos' || x.estilo.includes(estilo))
    const r = (fam: Fam) => { const all = pool(fam).length ? pool(fam) : (CATALOGO[fam] as { id: number }[]); return all[Math.floor(Math.random() * all.length)].id }
    const cur = o.sel, buenas: Sel[] = []
    let mejor: { s: Sel; score: number } | null = null
    for (let i = 0; i < 400 && buenas.length < 40; i++) {
      const s = { ...cur }
      for (const f of FAMILIAS) if (!candado[f]) s[selKey[f]] = r(f)
      if (!candado.remate && Math.random() < 0.5) s.r = remateSugerido(s.p)
      const b = balanceRapido(s, o.material), pr = proporcion(s)
      if (!b) { mejor = { s, score: 0 }; break }
      const score = Math.abs(b.puntoMm - 95) + (pr.ok ? 0 : 150)
      if (pr.ok && b.puntoMm >= 60 && b.puntoMm <= 125) buenas.push(s)
      if (!mejor || score < mejor.score) mejor = { s, score }
    }
    const elegida = buenas.length ? buenas[Math.floor(Math.random() * buenas.length)] : mejor!.s
    setO((p) => ({ ...p, sel: elegida }))
    const acs = Object.keys(ACENTOS) as (keyof typeof ACENTOS)[]; setAcento(acs[Math.floor(Math.random() * acs.length)])
  }
  const exporting = busy.startsWith('PREPARANDO') || busy.includes('ALTA')
  const cod = codigo(o.sel)
  const printed = meta.list.filter((s) => s.print)
  const nPieces = printed.reduce((s, p) => s + (p.print?.count ?? 0), 0)
  const partes: [Fam, { id: number; nombre: string; lema: string; estilo: Estilo[] }][] = [['hoja', D.hd], ['guarda', D.gd], ['mango', D.md], ['pomo', D.pd], ['remate', D.rd]]
  const rapido = D.rapido, prop = proporcion(o.sel)

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, minWidth: 0 }}>
      <div className="ar-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(300px, 1fr)', gap: 16, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ position: 'relative', height: 'min(58vh, 560px)', minHeight: 300, background: 'radial-gradient(circle at 50% 40%, #16181d 0%, #030405 78%)', border: '1px solid #ffffff14' }}>
            <SwordViewer onReady={onReady} finish={FINISH} look="pbr" initialAlpha={Math.PI / 2 - 0.38} />
            <div style={{ position: 'absolute', left: 10, top: 10, fontSize: 10.5, letterSpacing: 1.6, color: busy ? AMBER : GREEN, background: 'rgba(3,6,10,.72)', padding: '5px 9px', border: '1px solid #ffffff1e' }} role="status">
              {busy ? `● ${busy}${prog[1] && prog[0] < prog[1] ? ` ${prog[0]}/${prog[1]}` : ''}` : '● LISTA'}
            </div>
            <div style={{ position: 'absolute', left: 10, bottom: 10, fontSize: 12, letterSpacing: 2.4, color: '#fff', background: 'rgba(3,6,10,.72)', padding: '5px 9px', border: `1px solid ${ACENTOS[acento].color}66` }}>{cod}</div>
          </div>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, letterSpacing: 1.4, color: DIM }}><span>EXPLOSIÓN · cómo se arma</span><b style={{ color: '#fff', fontWeight: 400 }}>{Math.round(explode * 100)}%</b></span>
            <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(Number(e.target.value))} style={{ width: '100%', accentColor: ACC, minHeight: 28 }} />
          </label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>ENCUADRE</span>
            {([['todo', 'TODO'], ['guarda', 'GUARDA'], ['mango', 'MANGO'], ['pomo', 'POMO'], ['punta', 'PUNTA']] as const).map(([k, l]) => (
              <Chip key={k} on={false} onClick={() => { if (k === 'todo') api.current?.resetView(); else { const f = frame.focus[k]; api.current?.focus(f.c, f.r) } }}>{l}</Chip>
            ))}
            <Chip on={spin} onClick={() => setSpin((x) => !x)} color={GREEN}>GIRO</Chip>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 12 }}>
          <section style={{ ...card, display: 'grid', gap: 10 }}>
            <H>TU ESPADA</H>
            <div style={{ fontSize: 22, letterSpacing: 4, color: '#fff' }}>{cod}</div>
            <div style={{ display: 'grid', gap: 6 }}>
              {partes.map(([fam, d]) => (
                <div key={fam} style={{ fontSize: 11.5, lineHeight: 1.6, color: DIM }}>
                  <b style={{ color: ACC, fontWeight: 400 }}>{FAMS.find((f) => f.fam === fam)!.letra}{pad2(d.id)} {d.nombre}</b> · {d.lema}
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11.5, color: DIM, lineHeight: 1.8 }}>Largo total {D.total} mm · hoja {D.L} mm · mango {D.md.Lg} mm · {printed.length} archivos, {nPieces} piezas · varilla M5 de {Math.round(D.varillaX[1] - D.varillaX[0])} mm · carbono hasta el {Math.round((100 * D.GH.rodFin) / D.L)} % de la hoja</div>
            {rapido && (
              <div data-testid="balance-rapido" style={{ fontSize: 11.5, lineHeight: 1.7, color: '#c8daf0', borderLeft: `2px solid ${rapido.puntoMm <= 140 ? GREEN : AMBER}`, paddingLeft: 9 }}>
                <b style={{ color: '#fff', fontWeight: 400 }}>{rapido.masaG} g · balance a {rapido.puntoMm} mm de la guarda</b>
                {rapido.lastre.n > 0 ? ` con ${rapido.lastre.n} arandelas M5 de lastre en el mango (${rapido.lastre.gramos} g; sin ellas, ${rapido.lastre.puntoSin} mm)` : ' sin lastre'}
                <span style={{ display: 'block', color: prop.ok ? FAINT : AMBER }}>{prop.ok ? 'Proporción hoja–mango equilibrada.' : `Ojo: ${prop.nota}.`}</span>
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="press" onClick={azar} disabled={exporting} style={{ minHeight: 40, padding: '0 14px', background: `linear-gradient(90deg,#1f6fd0,${ACC})`, color: '#04101c', border: 'none', fontFamily: mono, fontWeight: 700, fontSize: 11.5, letterSpacing: 1.4, cursor: 'pointer' }}>AL AZAR</button>
              <Chip on={copiado} onClick={() => { navigator.clipboard?.writeText(location.href).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1600) }).catch(() => {}) }} color={GREEN}>{copiado ? 'ENLACE COPIADO' : 'COPIAR ENLACE'}</Chip>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {ESTILOS.map(([k, l]) => <Chip key={k} on={estilo === k} onClick={() => setEstilo(k)} color={AMBER} title="al azar dentro de un estilo; también marca las piezas de ese estilo">{l}</Chip>)}
            </div>
          </section>

          <section style={{ ...card, display: 'grid', gap: 10 }}>
            <H>ESPADAS FIRMADAS</H>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {FIRMADAS.map((f) => {
                const on = codigo(f.sel) === cod
                return <Chip key={f.nombre} on={on} title={f.lema} onClick={() => { setO((p) => ({ ...p, sel: f.sel })); setAcabado(f.acabado); setAcento(f.acento) }} color={ACENTOS[f.acento].color}>{f.nombre}</Chip>
              })}
            </div>
            <p style={{ fontSize: 11, lineHeight: 1.7, color: FAINT, margin: 0 }}>Una por agente de NeoProxy, y seis más. Son solo cinco códigos: cualquier pieza se cambia por otra del mismo riel.</p>
          </section>

          <section style={{ ...card, display: 'grid', gap: 10 }}>
            <H>ACABADO Y ACENTO</H>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(Object.keys(ACABADOS) as (keyof typeof ACABADOS)[]).map((k) => (
                <button key={k} type="button" className="press" aria-pressed={acabado === k} onClick={() => setAcabado(k)} style={{ minHeight: 38, padding: '0 11px', display: 'flex', alignItems: 'center', gap: 8, fontFamily: mono, fontSize: 11, letterSpacing: 1.1, cursor: 'pointer', background: acabado === k ? '#ffffff10' : 'transparent', border: `1px solid ${acabado === k ? '#ffffffaa' : '#ffffff26'}`, color: '#dce8f6' }}>
                  <span style={{ display: 'flex' }}>{(['hoja', 'guarda', 'mango', 'pomo'] as const).map((g) => <i key={g} style={{ width: 8, height: 18, background: ACABADOS[k][g], display: 'block' }} />)}</span>
                  {ACABADOS[k].nombre.toUpperCase()}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(Object.keys(ACENTOS) as (keyof typeof ACENTOS)[]).map((k) => <Chip key={k} on={acento === k} onClick={() => setAcento(k)} color={ACENTOS[k].color}>{ACENTOS[k].nombre.toUpperCase()}</Chip>)}
            </div>
            <p style={{ fontSize: 11, lineHeight: 1.7, color: FAINT, margin: 0 }}>El acento es el color de las piezas que se imprimen aparte: remate, gemas e incrustaciones. Los ornamentos del mango van en dorado.</p>
          </section>
        </div>
      </div>

      {/* rieles: 40 piezas por familia y 12 remates */}
      {FAMS.map(({ fam, nombre, letra }) => {
        const items = CATALOGO[fam] as { id: number; nombre: string; lema: string; estilo: Estilo[] }[]
        const cur = o.sel[selKey[fam]], n = items.length, rows = Math.ceil(n / SHEET.cols)
        return (
          <section key={fam} style={{ ...card, padding: '12px 12px 6px', minWidth: 0 }} aria-label={`Riel de ${nombre.toLowerCase()}s`}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
              <H>{nombre} · {n}</H>
              <div style={{ display: 'flex', gap: 6 }}>
                <Chip on={candado[fam]} onClick={() => setCandado((c) => ({ ...c, [fam]: !c[fam] }))} color={AMBER} title="con candado, «al azar» no cambia esta pieza">{candado[fam] ? 'FIJA' : 'LIBRE'}</Chip>
                <Chip on={false} onClick={() => pick(fam, cur === 1 ? n : cur - 1)}>◀</Chip>
                <span style={{ fontSize: 11.5, color: '#fff', alignSelf: 'center', minWidth: 150, textAlign: 'center' }}>{letra}{pad2(cur)} {items[cur - 1].nombre}</span>
                <Chip on={false} onClick={() => pick(fam, cur === n ? 1 : cur + 1)}>▶</Chip>
              </div>
            </div>
            <div className="ar-rail" ref={(el) => { rails.current[fam] = el }} style={{ position: 'relative', display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 8, scrollSnapType: 'x proximity', minWidth: 0 }}>
              {items.map((it) => {
                const on = it.id === cur, fit = estilo === 'todos' || it.estilo.includes(estilo), k = it.id - 1
                return (
                  <button key={it.id} type="button" className="press" data-id={it.id} aria-pressed={on} title={it.lema} onClick={() => pick(fam, it.id)}
                    style={{ flex: `0 0 ${CW}px`, scrollSnapAlign: 'start', padding: 0, background: on ? '#ffffff0e' : '#05080d', border: `1px solid ${on ? ACENTOS[acento].color : '#ffffff18'}`, cursor: 'pointer', opacity: fit ? 1 : 0.38, textAlign: 'left' }}>
                    <span aria-hidden style={{ display: 'block', width: CW, height: CH, backgroundImage: `url(/arsenal/armeria/${fam}s.jpg)`, backgroundSize: `${SHEET.cols * CW}px ${rows * CH}px`, backgroundPosition: `-${(k % SHEET.cols) * CW}px -${Math.floor(k / SHEET.cols) * CH}px`, backgroundColor: '#05080d' }} />
                    <span style={{ display: 'block', padding: '4px 6px 6px', fontFamily: mono, fontSize: 10, letterSpacing: 0.8, color: on ? '#fff' : '#9fb4cc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{letra}{pad2(it.id)} {it.nombre}</span>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}

      <div className="ar-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(300px, 1fr)', gap: 16, alignItems: 'start' }}>
        <section style={{ ...card, display: 'grid', gap: 8 }}>
          <H>VERIFICACIÓN DE ESTA ESPADA</H>
          {!v && <div style={{ fontSize: 11.5, color: FAINT }}>{busy ? 'Calculando piezas y midiendo encajes…' : '—'}</div>}
          {v && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))', gap: 6, marginBottom: 4 }}>
              {[['MASA', `${v.balance.masaG} g`], ['BALANCE', `${v.balance.puntoMm} mm`], ['LASTRE', v.balance.lastre && v.balance.lastre.n ? `${v.balance.lastre.n} arand.` : 'no lleva'], ['INERCIA', `${v.balance.dinamica.inerciaKgCm2} kg·cm²`], ['PERCUSIÓN', `${v.balance.dinamica.percusionMm} mm`]].map(([k, x]) => (
                <div key={k} style={{ border: '1px solid #ffffff14', padding: '8px 10px' }}><div style={{ fontSize: 10, letterSpacing: 1.5, color: FAINT }}>{k}</div><div style={{ fontSize: 16, color: '#fff' }}>{x}</div></div>
              ))}
            </div>
          )}
          {v && <div style={{ fontSize: 10.5, lineHeight: 1.7, color: v.definitive ? GREEN : AMBER }}>{v.definitive ? `Medido sobre las mallas que se descargaron (resolución ${v.resolutionMm} mm).` : `Vista previa con malla de ${v.resolutionMm} mm: al descargar se vuelve a medir con una de 0,32 mm. Balance desde la cara de adelante de la guarda.`}</div>}
          {v && v.checks.map((c) => (
            <div key={c.name} style={{ fontSize: 11.5, lineHeight: 1.7, color: c.ok ? '#c8daf0' : RED }}>
              <span style={{ color: c.ok ? GREEN : RED }}>{c.ok ? '●' : '✕'}</span> <b style={{ fontWeight: 400, color: '#fff' }}>{c.name}</b> <span style={{ color: DIM }}>— {c.detail}</span>
            </div>
          ))}
          {err && <div style={{ fontSize: 11.5, color: RED }}>{err}</div>}
        </section>

        <div style={{ display: 'grid', gap: 12 }}>
          <section style={{ ...card, display: 'grid', gap: 10 }}>
            <H>DESCARGAR</H>
            <button type="button" className="press" onClick={() => { setBusy('PREPARANDO STL EN ALTA RESOLUCIÓN…'); setV(null); run('export') }} disabled={!!busy} style={{ minHeight: 48, background: `linear-gradient(90deg,#1f6fd0,${ACC})`, color: '#04101c', border: 'none', fontFamily: mono, fontWeight: 700, fontSize: 12, letterSpacing: 1.5, cursor: busy ? 'default' : 'pointer', opacity: busy && !exporting ? 0.5 : 1 }}>
              {exporting ? `${busy}${prog[1] && prog[0] < prog[1] ? ` ${prog[0]}/${prog[1]}` : ''}` : 'LA ESPADA ENTERA (STL + JSON)'}
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 6 }}>
              {partes.map(([fam, d]) => (
                <button key={fam} type="button" className="press" disabled={!!busy} onClick={() => { setBusy('PREPARANDO STL EN ALTA RESOLUCIÓN…'); run('export', fam) }} style={{ minHeight: 40, background: 'transparent', border: '1px solid #ffffff30', color: '#dce8f6', fontFamily: mono, fontSize: 10.5, letterSpacing: 1, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.5 : 1 }}>
                  SOLO {FAMS.find((f) => f.fam === fam)!.letra}{pad2(d.id)}
                </button>
              ))}
            </div>
            <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>La espada entera trae cada pieza orientada para imprimir sin soportes, el JSON con medidas, holguras, herrajes y esta verificación medida otra vez en alta resolución, y un LEEME con el armado. «Solo» baja una pieza para cambiarla en una espada que ya tienes: todas cumplen el mismo estándar.</p>
          </section>
          <section style={{ ...card, display: 'grid', gap: 10 }}>
            <H>MATERIAL E IMPRESORA</H>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {([['pla', 'PLA'], ['petgcf', 'PETG-CF']] as const).map(([k, l]) => <Chip key={k} on={o.material === k} onClick={() => setO((p) => ({ ...p, material: k }))}>{l}</Chip>)}
              {[220, 256, 300].map((b) => <Chip key={b} on={o.maxPieza === b} onClick={() => setO((p) => ({ ...p, maxPieza: b }))}>CAMA {b}</Chip>)}
            </div>
            <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: 0 }}>Holguras {D.K.hol.fuente === 'calibrada' ? <b style={{ color: GREEN, fontWeight: 400 }}>calibradas con tu probeta</b> : 'por defecto'}: desliza {D.K.c} · presión {D.K.cP} · paso {D.K.cF} mm. <Link href="/arsenal/espadas/probeta" style={{ color: AMBER }}>{D.K.hol.fuente === 'calibrada' ? 'Recalibrar' : 'Medir las de tu impresora'} →</Link> La hoja se corta en {D.TR.bA.length - 1} tramos por lámina para esta cama.</p>
          </section>
        </div>
      </div>
      <style>{`@media (max-width: 900px) { .ar-grid { grid-template-columns: 1fr !important; } } .ar-rail::-webkit-scrollbar { height: 6px } .ar-rail::-webkit-scrollbar-thumb { background: #ffffff22 }`}</style>
    </div>
  )
}

function leeme(json: string | undefined, fam: Fam | null, nombre: string): string {
  if (!json) {
    return [`NeoProxy · Arsenal · Armería — pieza ${nombre}`, '',
      'Una sola pieza del catálogo, en alta resolución, orientada para imprimir sin soportes.',
      'Cumple el estándar de acople NPX-A1: entra en cualquier espada de la armería. Para cambiarla: sacar el remate,',
      'aflojar la tuerca M5 del pomo, desarmar, cambiar la pieza y volver a ajustar.',
      fam === 'hoja' ? 'Hoja: pegar cada tramo A con su B, con la varilla de carbono en su canal y la tuerca M5 en la espiga.' : fam === 'pomo' ? 'Pomo: si el mango es de otro largo, la varilla M5 cambia de largo (ver la página).' : '',
      '', 'Pieza de exhibición. Diseño original de NeoProxy.'].join('\n')
  }
  try {
    const j = JSON.parse(json)
    const L: string[] = [j.proyecto, '', j.aviso, '', `Largo total ${j.medidas.largoTotalMm} mm · holguras ${j.holguras.deslizaMm} / ${j.holguras.presionMm} / ${j.holguras.pasoMm} mm (${j.holguras.fuente}) · estándar ${j.estandar}`, '', 'PIEZAS']
    for (const p of j.piezas) L.push(`  ${p.archivo}${p.copias > 1 ? ` (×${p.copias})` : ''} — ${p.nombre} · ${p.nota}`)
    L.push('', 'HERRAJES'); for (const x of j.herrajes) L.push(`  · ${x}`)
    L.push('', 'ARMADO'); j.armado.forEach((x: string, i: number) => L.push(`  ${i + 1}. ${x}`))
    if (j.balance) L.push('', `BALANCE: ${j.balance.masaG} g; punto de balance a ${j.balance.puntoMm} mm de la guarda (${j.balance.nota}).`)
    L.push('', `Verificación: ${j.verificacion?.ok ? 'todo encaja' : 'revisar'}`)
    for (const c of j.verificacion?.comprobaciones ?? []) L.push(`  ${c.ok ? '[ok]' : '[!!]'} ${c.name} — ${c.detail}`)
    L.push('', 'Pieza de exhibición. Diseño original de NeoProxy.')
    return L.join('\n')
  } catch { return 'NeoProxy · Armería — ver el JSON' }
}
