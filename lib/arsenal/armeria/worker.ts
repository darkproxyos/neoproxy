/// <reference lib="webworker" />
// ARSENAL · ARMERÍA — hilo de cálculo (el mismo protocolo que las otras espadas): construye las piezas
// que se le piden o verifica la espada entera con las mallas que ya calcularon los otros hilos.
import { specs, makePart, rebuild, verify, paramsJson, printSize, type ArmeriaOpts, type Verification } from './build'
import { expandSmooth, creases, orient, fitsBed } from '../mesh'
import { meshToBinarySTL } from '../../specimens/stl'

export type ViewData = { P: Float32Array; N: Float32Array; gP: Float32Array; gN: Float32Array; lines: Float32Array; bP?: Float32Array; bN?: Float32Array }
export type PartMsg = {
  type: 'part'; req: number; key: string; ms: number
  positions: Float32Array; indices: Uint32Array; raw: Float32Array | null
  view?: ViewData; stl?: ArrayBuffer; printMm: [number, number, number]; fits: boolean; triangles: number; dropped: number
}
export type VCmd =
  | { type: 'parts'; req: number; opts: Partial<ArmeriaOpts>; keys: string[]; mode: 'view' | 'export' }
  | { type: 'verify'; req: number; opts: Partial<ArmeriaOpts>; meshes: { key: string; positions: Float32Array; indices: Uint32Array; raw: Float32Array | null; dropped: number; printMm: [number, number, number] }[]; json: boolean }
export type VMsg =
  | PartMsg
  | { type: 'done'; req: number }
  | { type: 'verified'; req: number; v: Verification; json?: string; ms: number }
  | { type: 'error'; req: number; error: string }

const post = (m: VMsg, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t)

self.onmessage = (e: MessageEvent<VCmd>) => {
  const c = e.data
  try {
    if (c.type === 'parts') {
      const { D, list } = specs({ ...c.opts, quality: c.mode === 'export' ? 'exportar' : 'vista' })
      for (const key of c.keys) {
        const s = list.find((x) => x.key === key)
        if (!s) continue
        const t0 = Date.now(), p = makePart(s), sz = printSize(p)
        const msg: PartMsg = {
          type: 'part', req: c.req, key, ms: 0, positions: p.mesh.positions, indices: p.mesh.indices, raw: p.raw ? p.raw.positions : null,
          printMm: sz.map((v) => Math.round(v * 10) / 10) as [number, number, number], fits: fitsBed(sz, D.o.maxPieza), triangles: p.mesh.indices.length / 3, dropped: p.dropped,
        }
        const tr: Transferable[] = [msg.positions.buffer, msg.indices.buffer]
        if (msg.raw && msg.raw.buffer !== msg.positions.buffer) tr.push(msg.raw.buffer)
        if (c.mode === 'view') {
          // superficies pulidas (segundo material): se marcan por triángulo con el criterio de cada pieza
          let mark: Uint8Array | undefined
          if (s.brillo) {
            const P = p.mesh.positions, I = p.mesh.indices, nF = I.length / 3
            mark = new Uint8Array(nF)
            for (let f = 0; f < nF; f++) {
              const a = 3 * I[3 * f], b = 3 * I[3 * f + 1], cc = 3 * I[3 * f + 2]
              const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[cc] - P[a], wy = P[cc + 1] - P[a + 1], wz = P[cc + 2] - P[a + 2]
              const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, L = Math.hypot(nx, ny, nz) || 1
              mark[f] = s.brillo((P[a] + P[b] + P[cc]) / 3, (P[a + 1] + P[b + 1] + P[cc + 1]) / 3, (P[a + 2] + P[b + 2] + P[cc + 2]) / 3, nx / L, ny / L, nz / L) ? 1 : 0
            }
          }
          const ex = expandSmooth(p.mesh, 34, mark), lines = creases(p.mesh), none = new Float32Array(0)
          msg.view = { P: ex.P, N: ex.N, gP: none, gN: none, bP: ex.gP, bN: ex.gN, lines }
          tr.push(ex.P.buffer, ex.N.buffer, ex.gP.buffer, ex.gN.buffer, lines.buffer)
        } else if (p.print) {
          msg.stl = meshToBinarySTL(orient(p.mesh, p.rot))
          tr.push(msg.stl)
        }
        msg.ms = Date.now() - t0
        post(msg, [...new Set(tr)])
      }
      post({ type: 'done', req: c.req })
    } else {
      const t0 = Date.now()
      const meshes: Record<string, { mesh: { positions: Float32Array; indices: Uint32Array }; raw: { positions: Float32Array; indices: Uint32Array } | null; dropped: number; printMm: [number, number, number] }> = {}
      for (const m of c.meshes) meshes[m.key] = { mesh: { positions: m.positions, indices: m.indices }, raw: m.raw ? { positions: m.raw, indices: m.indices.length && m.raw.length === m.positions.length ? m.indices : new Uint32Array(0) } : null, dropped: m.dropped, printMm: m.printMm }
      const b = rebuild({ ...c.opts }, meshes), v = verify(b)
      post({ type: 'verified', req: c.req, v, json: c.json ? JSON.stringify(paramsJson(b, v), null, 2) : undefined, ms: Date.now() - t0 })
    }
  } catch (err) { post({ type: 'error', req: c.req, error: String(err instanceof Error ? err.message : err) }) }
}
