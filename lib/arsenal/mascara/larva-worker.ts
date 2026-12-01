/// <reference lib="webworker" />
// NPX-L1 LARVA — hilo de cálculo (el protocolo de las espadas). Construye las piezas que se le piden o
// verifica la máscara con las mallas que ya calcularon los otros hilos. En la vista previa la máscara se
// malla por la mitad (es simétrica) y se espeja para mostrarla; al descargar, entera.
import { specs, makePart, rebuild, verify, paramsJson, printSize, mirrorHalf, esPlaca, type Verification } from './larva-build'
import { expandSmooth, creases, orient } from '../mesh'
import { meshToBinarySTL } from '../../specimens/stl'
import type { LarvaOpts } from './larva'

export type ViewData = { P: Float32Array; N: Float32Array; gP: Float32Array; gN: Float32Array; lines: Float32Array }
export type PartMsg = {
  type: 'part'; req: number; key: string; ms: number
  positions: Float32Array; indices: Uint32Array; raw: Float32Array | null; plate: { positions: Float32Array; indices: Uint32Array } | null
  view?: ViewData; extra?: { key: string; group: string; view: ViewData }[]; stl?: ArrayBuffer
  printMm: [number, number, number]; fits: boolean; triangles: number; dropped: number; mitad: boolean
}
export type VCmd =
  | { type: 'parts'; req: number; opts: Partial<LarvaOpts>; keys: string[]; mode: 'view' | 'export' }
  | { type: 'verify'; req: number; opts: Partial<LarvaOpts>; meshes: { key: string; positions: Float32Array; indices: Uint32Array; raw: Float32Array | null; plate: { positions: Float32Array; indices: Uint32Array } | null; dropped: number; printMm: [number, number, number]; mitad: boolean }[]; json: boolean }
export type VMsg =
  | PartMsg
  | { type: 'done'; req: number }
  | { type: 'verified'; req: number; v: Verification; json?: string; ms: number }
  | { type: 'error'; req: number; error: string }

const post = (m: VMsg, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t)
const empty = new Float32Array(0)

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
          plate: p.plate ? { positions: p.plate.positions, indices: p.plate.indices } : null,
          printMm: sz.map((v) => Math.round(v * 10) / 10) as [number, number, number], fits: Math.max(sz[0], sz[1]) <= D.o.maxPieza - 2,
          triangles: (p.mesh.indices.length / 3) * (p.mitad ? 2 : 1), dropped: p.dropped, mitad: !!p.mitad,
        }
        const tr: Transferable[] = []
        if (c.mode === 'view') {
          if (key === 'mascara') {
            // la máscara entera para mirar; las placas en relieve aparte (otro tono)
            const full = p.mitad ? mirrorHalf(p.mesh) : p.mesh, mark = esPlaca(D)(full)
            const ex = expandSmooth(full, 30, mark), lines = creases(full)
            msg.view = { P: ex.P, N: ex.N, gP: empty, gN: empty, lines }
            msg.extra = [{ key: 'placas', group: 'placas', view: { P: ex.gP, N: ex.gN, gP: empty, gN: empty, lines: empty } }]
            tr.push(ex.P.buffer, ex.N.buffer, ex.gP.buffer, ex.gN.buffer, lines.buffer)
          } else {
            const ex = expandSmooth(p.mesh, 30), lines = creases(p.mesh)
            msg.view = { ...ex, lines }
            tr.push(ex.P.buffer, ex.N.buffer, ex.gP.buffer, ex.gN.buffer, lines.buffer)
          }
        } else if (p.print) {
          msg.stl = meshToBinarySTL(p.plate ? orient(p.plate, null) : orient(p.mesh, p.rot))
          tr.push(msg.stl)
        }
        msg.ms = Date.now() - t0
        // la misma memoria no puede transferirse dos veces; los buffers de la malla se copian (los usa la verificación)
        post(msg, [...new Set(tr)])
      }
      post({ type: 'done', req: c.req })
    } else {
      const t0 = Date.now()
      const meshes: Record<string, { mesh: { positions: Float32Array; indices: Uint32Array }; raw: { positions: Float32Array; indices: Uint32Array } | null; plate: { positions: Float32Array; indices: Uint32Array } | null; dropped: number; printMm: [number, number, number]; mitad: boolean }> = {}
      for (const m of c.meshes) meshes[m.key] = { mesh: { positions: m.positions, indices: m.indices }, raw: m.raw ? { positions: m.raw, indices: new Uint32Array(0) } : null, plate: m.plate, dropped: m.dropped, printMm: m.printMm, mitad: m.mitad }
      const b = rebuild({ ...c.opts }, meshes), v = verify(b)
      post({ type: 'verified', req: c.req, v, json: c.json ? JSON.stringify(paramsJson(b, v), null, 2) : undefined, ms: Date.now() - t0 })
    }
  } catch (err) { post({ type: 'error', req: c.req, error: String(err instanceof Error ? err.message : err) }) }
}
