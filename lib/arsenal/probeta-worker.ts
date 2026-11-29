/// <reference lib="webworker" />
// Probeta de calibración: malla las tres piezas fuera del hilo de la página y devuelve los STL.
import { probetaParts } from './probeta'
import { meshToBinarySTL } from '../specimens/stl'

self.onmessage = () => {
  try {
    const parts = probetaParts().map((p) => ({ file: p.file, note: p.note, stl: meshToBinarySTL(p.mesh) }))
    ;(self as unknown as Worker).postMessage({ ok: true, parts }, parts.map((p) => p.stl))
  } catch (err) { (self as unknown as Worker).postMessage({ ok: false, error: String(err instanceof Error ? err.message : err) }) }
}
