'use client'

// NPX-M13 VIGÍA — visor de la máscara y de sus tres ediciones de agente (Snake, G∃NOS, TR1CK5T3R). La malla se
// genera fuera de la web (campos de distancia en Python, dual contouring y simplificación por error cuadrático que
// fija los bordes entre colores) y llega como un binario compacto por variante: posiciones en 16 bits y triángulos
// indexados, una parte por grupo de color.
// Acá se calculan las normales con quiebre en las aristas vivas.

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { SwordViewerApi, Finish } from './SwordViewer'

const SwordViewer = dynamic(() => import('./SwordViewer'), { ssr: false })

const mono = "'Space Mono', monospace"
const RED = '#ff3b3b', GREEN = '#7cf0b0', AMBER = '#e0b070', DIM = '#8fa8c4', FAINT = '#6f86a3'
const BASE = '/arsenal/npx-m13/'

// variantes: el mismo chasis (VIGÍA) y tres ediciones de agente; cada una trae sus partes, sus acabados y qué brilla
type Variante = 'vigia' | 'snake' | 'genos' | 'trickster'
type Paleta = Record<string, string>
type Def = { nombre: string; color: string; mb: string; texto: string; glow: string[]; adelante: string[]; atras: string[]; acabados: Record<string, { nombre: string; paleta: Paleta }>; fin: Record<string, Finish> }
const LISO: Finish = { spec: 0.3, pow: 30, emis: 0.0, metal: 0.02, rough: 0.55, wear: false }
const HUNDIDO: Finish = { spec: 0.25, pow: 20, emis: 0.02, metal: 0.04, rough: 0.55, wear: false }
const METAL: Finish = { spec: 0.6, pow: 70, emis: 0.0, metal: 0.85, rough: 0.32, wear: false }
const INSERTO: Finish = { spec: 0.45, pow: 44, emis: 0.03, metal: 0.35, rough: 0.36, wear: false }
const LENTE: Finish = { spec: 0.9, pow: 120, emis: 0.0, metal: 0.0, rough: 0.06, wear: false }
const LUZ: Finish = { spec: 0.6, pow: 80, emis: 1.8, metal: 0.0, rough: 0.2, wear: false }
const gris = (p: Paleta, claros: string[] = [], oscuros: string[] = []): Paleta =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, oscuros.includes(k) ? '#20242c' : claros.includes(k) ? '#eeeeee' : k in GLOW_KEEP ? v : '#80848b']))
const GLOW_KEEP: Record<string, true> = { sensor: true, iris: true, visor_lentes: true, fosetas: true, circuito: true, luz: true, eje: true, ojo_lente: true, lente_verde: true, lente_violeta: true, grieta: true, signo: true, pips: true }

const VIGIA_P: Paleta = { placas: '#b9bcc0', base: '#16171a', insertos: '#3b3e44', acentos: '#c81e1e', lentes: '#0b0d12', sensor: '#ff2a1a' }
const SNAKE_P: Paleta = { placas: '#284a2e', surco: '#0b0e0b', base: '#111312', visor: '#17191b', manguera: '#5d1a92', capucha: '#3a5230', piel_nueva: '#4f8f33', fosetas: '#00ff9d', colmillos: '#d9d0b5', serpiente: '#00ff9d', acentos: '#00ff9d', insertos: '#17191b', visor_lentes: '#00ff9d', iris: '#c6ff2a', pupila: '#050605' }
const GENOS_P: Paleta = { placas: '#b3b9c2', base: '#121316', ojo: '#3c424c', circuito: '#4aa3ff', regla: '#ececec', pistones: '#4b515b', engranaje: '#4b515b', eje: '#4aa3ff', cables: '#1b2b4d', luz: '#4aa3ff', hueso: '#d9d0b5', insertos: '#4b515b', ojo_lente: '#4aa3ff', sensor: '#4aa3ff', lentes: '#0c1420' }
const TRICK_P: Paleta = { placas: '#4c1f90', falla: '#2bff6a', grieta: '#00ff9d', base: '#121014', manguera: '#121014', dado: '#eeeeee', pips: '#00ff9d', marco: '#2bff6a', pinza: '#151317', naipes: '#00ff9d', carta: '#efefef', signo: '#00ff9d', acentos: '#2bff6a', insertos: '#151317', lente_verde: '#00ff9d', lente_violeta: '#b400ff' }

const VAR: Record<Variante, Def> = {
  vigia: {
    nombre: 'VIGÍA', color: '#ff3b3b', mb: '5,4', glow: ['sensor'], adelante: ['insertos', 'acentos'], atras: ['lentes'],
    texto: 'El chasis: placas facetadas con juntas de 2,4 mm y la ceja otra vez en dos mitades, como en M10. En blanco y negro, lo blanco son las placas y lo negro la base hundida: es también la guía para enmascarar al pintar.',
    acabados: {
      bicolor: { nombre: 'BLANCO Y NEGRO', paleta: VIGIA_P },
      gris: { nombre: 'GRIS DE IMPRESIÓN', paleta: { placas: '#80848b', base: '#80848b', insertos: '#eeeeee', acentos: '#eeeeee', lentes: '#20242c', sensor: '#ff2a1a' } },
      negro: { nombre: 'NEGRO MATE', paleta: { placas: '#222327', base: '#18191c', insertos: '#e6e6e6', acentos: '#c81e1e', lentes: '#0b0d12', sensor: '#ff2a1a' } },
    },
    fin: { placas: LISO, base: HUNDIDO, insertos: INSERTO, acentos: { ...INSERTO, emis: 0.06, metal: 0.1, rough: 0.4 }, lentes: LENTE, sensor: LUZ },
  },
  snake: {
    nombre: 'SNAKE', color: '#00ff9d', mb: '8,6', glow: ['iris', 'visor_lentes', 'fosetas', 'serpiente', 'acentos'], adelante: ['insertos', 'acentos', 'colmillos', 'serpiente', 'visor_lentes'], atras: ['iris', 'pupila'],
    texto: 'RUNTIME // SOBREVIVE. Capucha de cobra a los costados, placas arrancadas en la frente con piel nueva de escama chica debajo, ojos de reptil con pupila vertical, fosetas térmicas junto a la nariz, visor nocturno doble, colmillos y la serpiente en el mentón.',
    acabados: { canon: { nombre: 'CANON', paleta: SNAKE_P }, gris: { nombre: 'GRIS DE IMPRESIÓN', paleta: gris(SNAKE_P, ['colmillos', 'serpiente', 'acentos', 'insertos'], ['pupila', 'visor']) } },
    fin: { placas: LISO, surco: HUNDIDO, base: HUNDIDO, visor: { ...METAL, metal: 0.4, rough: 0.45 }, manguera: { ...LISO, rough: 0.4 }, capucha: LISO, piel_nueva: { ...LISO, rough: 0.4 }, fosetas: LUZ, colmillos: INSERTO, serpiente: LUZ, acentos: LUZ, insertos: INSERTO, visor_lentes: LUZ, iris: { ...LUZ, emis: 1.2 }, pupila: LENTE },
  },
  genos: {
    nombre: 'G∃NOS', color: '#5f95c9', mb: '5,5', glow: ['circuito', 'luz', 'ojo_lente', 'sensor', 'eje'], adelante: ['luz', 'hueso', 'insertos'], atras: ['lentes', 'ojo_lente'],
    texto: 'GEOMETRÍA // FABRICACIÓN. Ojo protésico con retícula de hexagrama, cubo de Metatrón encendido en la frente, boca de pistones a la vista, engranajes y cables en lugar de filtros, pistas de circuito; del lado humano, una regla y un solo inserto color hueso: el 0,01 % que queda.',
    acabados: { canon: { nombre: 'CANON', paleta: GENOS_P }, gris: { nombre: 'GRIS DE IMPRESIÓN', paleta: gris(GENOS_P, ['hueso', 'insertos', 'regla'], ['lentes']) } },
    fin: { placas: { ...METAL, metal: 0.55, rough: 0.46 }, base: HUNDIDO, ojo: METAL, circuito: LUZ, regla: LISO, pistones: METAL, engranaje: METAL, eje: LUZ, cables: { ...LISO, rough: 0.3 }, luz: LUZ, hueso: LISO, insertos: METAL, ojo_lente: LUZ, sensor: LUZ, lentes: LENTE },
  },
  trickster: {
    nombre: 'TR1CK5T3R', color: '#b400ff', mb: '6,9', glow: ['lente_verde', 'lente_violeta', 'grieta', 'signo', 'pips'], adelante: ['naipes', 'carta', 'signo', 'acentos', 'insertos'], atras: ['lente_verde', 'lente_violeta'],
    texto: 'EXPLORACIÓN // ROMPE. Un ojo angular y otro en rombo de diamante, franjas de la máscara corridas como un cuadro mal decodificado, una grieta grabada, un dado en la sien, un naipe con un ? en una pinza y una boca de agujeros al azar.',
    acabados: { canon: { nombre: 'CANON', paleta: TRICK_P }, gris: { nombre: 'GRIS DE IMPRESIÓN', paleta: gris(TRICK_P, ['dado', 'carta', 'naipes', 'acentos', 'insertos']) } },
    fin: { placas: LISO, falla: LISO, grieta: LUZ, base: HUNDIDO, manguera: HUNDIDO, dado: LISO, pips: LUZ, marco: LISO, pinza: HUNDIDO, naipes: INSERTO, carta: LISO, signo: LUZ, acentos: INSERTO, insertos: INSERTO, lente_verde: { ...LUZ, emis: 1.2 }, lente_violeta: { ...LUZ, emis: 1.2 } },
  },
}
// el visor guarda un material por grupo: cada variante usa sus propios nombres de grupo (vigia/placas, genos/placas…)
const FINISH: Record<string, Finish> = Object.fromEntries((Object.keys(VAR) as Variante[]).flatMap((v) => Object.entries(VAR[v].fin).map(([k, f]) => [`${v}/${k}`, f])))
const pref = (v: Variante, p: Paleta): Paleta => Object.fromEntries(Object.entries(p).map(([k, c]) => [`${v}/${k}`, c]))

type Raw = { V: Float32Array; T: Uint32Array }

// binario 'NPX1': u32 partes; por parte: nombre, nv, nt, caja, posiciones u16, índices u32
function parse(buf: ArrayBuffer): Record<string, Raw> {
  const dv = new DataView(buf), out: Record<string, Raw> = {}
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'NPX1') throw new Error('formato')
  const n = dv.getUint32(4, true); let o = 8
  for (let p = 0; p < n; p++) {
    const len = dv.getUint32(o, true); o += 4
    const name = new TextDecoder().decode(new Uint8Array(buf, o, len)); o += len + ((4 - (len % 4)) % 4)
    const nv = dv.getUint32(o, true), nt = dv.getUint32(o + 4, true); o += 8
    const lo = [0, 1, 2].map((i) => dv.getFloat32(o + 4 * i, true)), hi = [0, 1, 2].map((i) => dv.getFloat32(o + 12 + 4 * i, true)); o += 24
    const q = new Uint16Array(buf, o, nv * 3); o += nv * 6 + ((4 - ((nv * 6) % 4)) % 4)
    const T = new Uint32Array(buf, o, nt * 3); o += nt * 12
    // ejes de la máscara (x derecha, y adelante, z arriba) a los de la escena (y arriba): (x, z, -y)
    const V = new Float32Array(nv * 3)
    for (let i = 0; i < nv; i++) {
      const x = lo[0] + (q[3 * i] / 65535) * (hi[0] - lo[0]), y = lo[1] + (q[3 * i + 1] / 65535) * (hi[1] - lo[1]), z = lo[2] + (q[3 * i + 2] / 65535) * (hi[2] - lo[2])
      V[3 * i] = x; V[3 * i + 1] = z; V[3 * i + 2] = -y
    }
    out[name] = { V, T }
  }
  return out
}

// triángulos sueltos con una normal por esquina: promedia sólo las caras vecinas a menos de 38°
function soup({ V, T }: Raw, crease = 38) {
  const nt = T.length / 3, nv = V.length / 3, cos = Math.cos((crease * Math.PI) / 180)
  const FN = new Float32Array(nt * 3)
  for (let f = 0; f < nt; f++) {
    const a = 3 * T[3 * f], b = 3 * T[3 * f + 1], c = 3 * T[3 * f + 2]
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2]
    FN[3 * f] = uy * vz - uz * vy; FN[3 * f + 1] = uz * vx - ux * vz; FN[3 * f + 2] = ux * vy - uy * vx   // con área
  }
  const deg = new Uint32Array(nv + 1)
  for (let i = 0; i < T.length; i++) deg[T[i] + 1]++
  for (let i = 0; i < nv; i++) deg[i + 1] += deg[i]
  const adj = new Uint32Array(T.length), fill = deg.slice(0, nv)
  for (let i = 0; i < T.length; i++) adj[fill[T[i]]++] = (i / 3) | 0
  const unit = (f: number) => { const x = FN[3 * f], y = FN[3 * f + 1], z = FN[3 * f + 2], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l] }
  const UN = new Float32Array(nt * 3)
  for (let f = 0; f < nt; f++) { const u = unit(f); UN[3 * f] = u[0]; UN[3 * f + 1] = u[1]; UN[3 * f + 2] = u[2] }
  const P = new Float32Array(nt * 9), N = new Float32Array(nt * 9)
  for (let f = 0; f < nt; f++) {
    for (let k = 0; k < 3; k++) {
      const v = T[3 * f + k]
      let sx = 0, sy = 0, sz = 0
      for (let j = deg[v]; j < deg[v + 1]; j++) {
        const g = adj[j]
        if (UN[3 * g] * UN[3 * f] + UN[3 * g + 1] * UN[3 * f + 1] + UN[3 * g + 2] * UN[3 * f + 2] >= cos) { sx += FN[3 * g]; sy += FN[3 * g + 1]; sz += FN[3 * g + 2] }
      }
      const l = Math.hypot(sx, sy, sz) || 1, o = 9 * f + 3 * k
      P[o] = V[3 * v]; P[o + 1] = V[3 * v + 1]; P[o + 2] = V[3 * v + 2]
      N[o] = sx / l; N[o + 1] = sy / l; N[o + 2] = sz / l
    }
  }
  return { P, N }
}

function Chip({ on, onClick, children, color = RED }: { on: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return <button type="button" className="press" aria-pressed={on} onClick={onClick} style={{ minHeight: 36, padding: '0 11px', flexShrink: 0, whiteSpace: 'nowrap', fontFamily: mono, fontSize: 11, letterSpacing: 1.1, cursor: 'pointer', background: on ? `${color}22` : 'transparent', border: `1px solid ${on ? color : '#ffffff26'}`, color: on ? color : '#9fb4cc' }}>{children}</button>
}

const FRONT = -Math.PI / 2   // frente de la máscara (medido en el visor)
const VISTAS: [string, number, number][] = [['FRENTE', FRONT, 1.42], ['TRES CUARTOS', FRONT + 0.75, 1.36], ['PERFIL', FRONT + 1.5, 1.45], ['DESDE ABAJO', FRONT + 0.35, 1.95]]

type Parts = Record<string, { P: Float32Array; N: Float32Array }>
type Carga = { parts: Parts; c: [number, number, number]; r: number; tris: number }

export default function VigiaApp() {
  const api = useRef<SwordViewerApi | null>(null)
  const cache = useRef<Partial<Record<Variante, Carga>>>({})
  const [variante, setVariante] = useState<Variante>('vigia')
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando')
  const [acabado, setAcabado] = useState<string>('bicolor')
  const [spin, setSpin] = useState(true)
  const [sep, setSep] = useState(false)
  const [tris, setTris] = useState(0)
  const def = VAR[variante]
  const paleta = pref(variante, (def.acabados[acabado] ?? Object.values(def.acabados)[0]).paleta)

  const show = useCallback(() => {
    const a = api.current, d = cache.current[variante]
    if (!a || !d) return
    a.begin(d.c, d.r)
    for (const [k, v] of Object.entries(d.parts)) {
      const ex: [number, number, number] = def.adelante.includes(k) ? [0, 0, -1] : def.atras.includes(k) ? [0, 0, 1] : [0, 0, 0]
      a.addPart({ key: k, group: `${variante}/${k}`, explode: ex, view: { P: v.P, N: v.N, gP: new Float32Array(0), gN: new Float32Array(0), lines: new Float32Array(0) } })
    }
    a.setPalette(paleta); a.setGlowGroups(def.glow.map((g) => `${variante}/${g}`)); a.setGlow(true); a.setSpin(spin); a.setExplode(sep ? 0.6 : 0)
  }, [variante, def, paleta, spin, sep])

  // carga la variante elegida (una sola vez por variante) y la muestra
  useEffect(() => {
    let vivo = true
    const listo = (d: Carga) => { if (!vivo) return; setTris(d.tris); setEstado('listo'); show() }
    const hay = cache.current[variante]
    if (hay) { listo(hay); return () => { vivo = false } }
    setEstado('cargando')
    fetch(`${BASE}${variante}.bin`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer() }).then((buf) => {
      const raw = parse(buf), parts: Parts = {}
      let n = 0
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
      for (const [k, r] of Object.entries(raw)) {
        parts[k] = soup(r); n += r.T.length / 3
        for (let i = 0; i < r.V.length; i++) { const ax = i % 3; lo[ax] = Math.min(lo[ax], r.V[i]); hi[ax] = Math.max(hi[ax], r.V[i]) }
      }
      const d: Carga = { parts, c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], r: 0.5 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1]), tris: n }
      cache.current[variante] = d; listo(d)
    }).catch(() => { if (vivo) setEstado('error') })
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- se recarga solo al cambiar de variante
  }, [variante])

  const onReady = useCallback((a: SwordViewerApi | null) => { api.current = a; if (a && cache.current[variante]) show() }, [show, variante])
  useEffect(() => { api.current?.setPalette(paleta) // eslint-disable-next-line react-hooks/exhaustive-deps -- la paleta depende de la variante y el acabado
  }, [acabado, variante])
  useEffect(() => { api.current?.setSpin(spin) }, [spin])
  useEffect(() => { api.current?.setExplode(sep ? 0.6 : 0) }, [sep])

  const elegir = (v: Variante) => {
    if (v === variante) return
    const hay = cache.current[v]
    if (hay) setTris(hay.tris); else setEstado('cargando')
    setAcabado(Object.keys(VAR[v].acabados)[0]); setVariante(v)
  }

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div role="group" aria-label="Variante" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>VARIANTE</span>
        {(Object.keys(VAR) as Variante[]).map((v) => <Chip key={v} on={variante === v} color={VAR[v].color} onClick={() => elegir(v)}>{v === 'vigia' ? 'VIGÍA' : `VIGÍA · ${VAR[v].nombre}`}</Chip>)}
      </div>
      <div style={{ position: 'relative', height: 'min(72vh, 680px)', minHeight: 360, background: 'radial-gradient(circle at 50% 42%, #1a1c21 0%, #030405 78%)', border: '1px solid #ffffff14' }}>
        <SwordViewer onReady={onReady} finish={FINISH} look="pbr" initialAlpha={FRONT + 0.75} />
        <div role="status" style={{ position: 'absolute', left: 10, top: 10, fontSize: 10.5, letterSpacing: 1.6, color: estado === 'listo' ? GREEN : estado === 'error' ? RED : AMBER, background: 'rgba(3,6,10,.72)', padding: '5px 9px', border: '1px solid #ffffff1e' }}>
          {estado === 'cargando' ? `● CARGANDO ${def.nombre} · ${def.mb} MB` : estado === 'error' ? '● NO SE PUDO CARGAR LA MALLA' : `● ${def.nombre} · ${(tris / 1000).toFixed(0)} MIL TRIÁNGULOS · VISTA LIVIANA`}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>ACABADO</span>
        {Object.entries(def.acabados).map(([k, a]) => <Chip key={k} on={acabado === k} onClick={() => setAcabado(k)}>{a.nombre}</Chip>)}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>VISTA</span>
        {VISTAS.map(([l, a, b]) => <Chip key={l} on={false} color={AMBER} onClick={() => { setSpin(false); api.current?.view(a, b) }}>{l}</Chip>)}
        <Chip on={spin} onClick={() => setSpin((x) => !x)} color={GREEN}>GIRO</Chip>
        <Chip on={sep} onClick={() => setSep((x) => !x)} color={GREEN}>SEPARAR INSERTOS</Chip>
      </div>
      <p style={{ fontSize: 11, lineHeight: 1.8, color: DIM, margin: 0 }}>
        <b style={{ color: def.color, fontWeight: 400 }}>{variante === 'vigia' ? 'VIGÍA' : `VIGÍA · ${def.nombre}`}.</b> {def.texto} La vista es una versión liviana de la malla de impresión, reducida para el navegador sin redondear los cantos.
      </p>
    </div>
  )
}
