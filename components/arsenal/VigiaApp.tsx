'use client'

// NPX-M12 VIGÍA — visor de la máscara. La malla se genera fuera de la web (campos de distancia en Python,
// dual contouring y simplificación por error cuadrático sin vueltas de triángulos) y llega como un binario
// compacto: posiciones en 16 bits y triángulos indexados, en seis partes (placas, base hundida, insertos,
// acentos rojos, lentes de los ojos y lente del sensor, que brilla).
// Acá se calculan las normales con quiebre en las aristas vivas.

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { SwordViewerApi, Finish } from './SwordViewer'

const SwordViewer = dynamic(() => import('./SwordViewer'), { ssr: false })

const mono = "'Space Mono', monospace"
const RED = '#ff3b3b', GREEN = '#7cf0b0', AMBER = '#e0b070', DIM = '#8fa8c4', FAINT = '#6f86a3'
const SRC = '/arsenal/npx-m12/m12.bin'

// acabados de cada parte en el modo PBR
const FINISH: Record<string, Finish> = {
  placas: { spec: 0.3, pow: 30, emis: 0.0, metal: 0.02, rough: 0.55, wear: false },
  base: { spec: 0.25, pow: 20, emis: 0.02, metal: 0.04, rough: 0.55, wear: false },
  insertos: { spec: 0.45, pow: 44, emis: 0.03, metal: 0.35, rough: 0.36, wear: false },
  acentos: { spec: 0.4, pow: 40, emis: 0.06, metal: 0.1, rough: 0.4, wear: false },
  lentes: { spec: 0.9, pow: 120, emis: 0.0, metal: 0.0, rough: 0.06, wear: false },
  sensor: { spec: 0.6, pow: 80, emis: 1.8, metal: 0.0, rough: 0.2, wear: false },
}
const ACABADOS = {
  bicolor: { nombre: 'BLANCO Y NEGRO', paleta: { placas: '#b9bcc0', base: '#16171a', insertos: '#3b3e44', acentos: '#c81e1e', lentes: '#0b0d12', sensor: '#ff2a1a' } },
  gris: { nombre: 'GRIS DE IMPRESIÓN', paleta: { placas: '#80848b', base: '#80848b', insertos: '#eeeeee', acentos: '#eeeeee', lentes: '#20242c', sensor: '#ff2a1a' } },
  negro: { nombre: 'NEGRO MATE', paleta: { placas: '#222327', base: '#18191c', insertos: '#e6e6e6', acentos: '#c81e1e', lentes: '#0b0d12', sensor: '#ff2a1a' } },
} as const
type Acabado = keyof typeof ACABADOS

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

export default function VigiaApp() {
  const api = useRef<SwordViewerApi | null>(null)
  const data = useRef<{ parts: Record<string, { P: Float32Array; N: Float32Array }>; c: [number, number, number]; r: number } | null>(null)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando')
  const [acabado, setAcabado] = useState<Acabado>('bicolor')
  const [spin, setSpin] = useState(true)
  const [sep, setSep] = useState(false)
  const [tris, setTris] = useState(0)

  const show = useCallback(() => {
    const a = api.current, d = data.current
    if (!a || !d) return
    a.begin(d.c, d.r)
    for (const [k, v] of Object.entries(d.parts)) {
      a.addPart({ key: k, group: k, explode: k === 'insertos' || k === 'acentos' ? [0, 0, -1] : k === 'lentes' ? [0, 0, 1] : [0, 0, 0], view: { P: v.P, N: v.N, gP: new Float32Array(0), gN: new Float32Array(0), lines: new Float32Array(0) } })
    }
    a.setPalette(ACABADOS[acabado].paleta); a.setGlowGroups(['sensor']); a.setGlow(true); a.setSpin(spin); a.setExplode(sep ? 0.6 : 0)
  }, [acabado, spin, sep])

  useEffect(() => {
    let vivo = true
    fetch(SRC).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer() }).then((buf) => {
      if (!vivo) return
      const raw = parse(buf), parts: Record<string, { P: Float32Array; N: Float32Array }> = {}
      let n = 0
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
      for (const [k, r] of Object.entries(raw)) {
        parts[k] = soup(r); n += r.T.length / 3
        for (let i = 0; i < r.V.length; i++) { const ax = i % 3; lo[ax] = Math.min(lo[ax], r.V[i]); hi[ax] = Math.max(hi[ax], r.V[i]) }
      }
      const c: [number, number, number] = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
      data.current = { parts, c, r: 0.5 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) }
      setTris(n); setEstado('listo'); show()
    }).catch(() => { if (vivo) setEstado('error') })
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- se carga una sola vez
  }, [])

  const onReady = useCallback((a: SwordViewerApi | null) => { api.current = a; if (a && data.current) show() }, [show])
  useEffect(() => { api.current?.setPalette(ACABADOS[acabado].paleta) }, [acabado])
  useEffect(() => { api.current?.setSpin(spin) }, [spin])
  useEffect(() => { api.current?.setExplode(sep ? 0.6 : 0) }, [sep])

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ position: 'relative', height: 'min(72vh, 680px)', minHeight: 360, background: 'radial-gradient(circle at 50% 42%, #1a1c21 0%, #030405 78%)', border: '1px solid #ffffff14' }}>
        <SwordViewer onReady={onReady} finish={FINISH} look="pbr" initialAlpha={FRONT + 0.75} />
        <div role="status" style={{ position: 'absolute', left: 10, top: 10, fontSize: 10.5, letterSpacing: 1.6, color: estado === 'listo' ? GREEN : estado === 'error' ? RED : AMBER, background: 'rgba(3,6,10,.72)', padding: '5px 9px', border: '1px solid #ffffff1e' }}>
          {estado === 'cargando' ? '● CARGANDO MALLA · 4,7 MB' : estado === 'error' ? '● NO SE PUDO CARGAR LA MALLA' : `● ${(tris / 1000).toFixed(0)} MIL TRIÁNGULOS · VISTA LIVIANA`}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>ACABADO</span>
        {(Object.keys(ACABADOS) as Acabado[]).map((k) => <Chip key={k} on={acabado === k} onClick={() => setAcabado(k)}>{ACABADOS[k].nombre}</Chip>)}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 10.5, letterSpacing: 1.5, color: FAINT }}>VISTA</span>
        {VISTAS.map(([l, a, b]) => <Chip key={l} on={false} color={AMBER} onClick={() => { setSpin(false); api.current?.view(a, b) }}>{l}</Chip>)}
        <Chip on={spin} onClick={() => setSpin((x) => !x)} color={GREEN}>GIRO</Chip>
        <Chip on={sep} onClick={() => setSep((x) => !x)} color={GREEN}>SEPARAR INSERTOS</Chip>
      </div>
      <p style={{ fontSize: 11, lineHeight: 1.8, color: DIM, margin: 0 }}>
        La vista es una versión liviana de la malla de impresión (914 mil triángulos), reducida para el navegador sin redondear los cantos. En blanco y negro, lo blanco son las placas y lo negro la base hundida: es también la guía para enmascarar al pintar.
      </p>
    </div>
  )
}
