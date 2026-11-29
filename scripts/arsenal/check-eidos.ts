// ARSENAL · NPX-03 EIDOS — comprobaciones y exportación de prueba (corre en Node, sin navegador).
//   npx tsx scripts/arsenal/check-eidos.ts                      vista previa
//   npx tsx scripts/arsenal/check-eidos.ts exportar [carpeta]   alta resolución (+ STL, JSON y SVG si se da carpeta)
//   opciones extra como clave=valor: largo=900 ancho=60 punta=aguja maxPieza=256 material=petgcf estado=2
import { specs, verify, paramsJson, makePart, coreSvg, type Built } from '../../lib/arsenal/eidos/build'
import { orient } from '../../lib/arsenal/mesh'
import { meshToBinarySTL } from '../../lib/specimens/stl'
import { writeFileSync, mkdirSync } from 'node:fs'

const args = process.argv.slice(2)
const modo = args.includes('exportar') ? 'exportar' : 'vista'
const dir = args.find((a) => a !== 'exportar' && !a.includes('='))
const extra: Record<string, unknown> = {}
for (const a of args.filter((x) => x.includes('='))) { const [k, v] = a.split('='); extra[k] = isNaN(Number(v)) ? v : Number(v) }
const t0 = Date.now()
const { D, list } = specs({ ...extra, quality: modo })
const parts = list.map((s) => { const t = Date.now(); const p = makePart(s); const ms = Date.now() - t; if (ms > 600) console.log(`  · ${s.key} ${ms} ms`); return p })
const b: Built = { opts: D.o, D, parts, ms: Date.now() - t0 }
console.log(`${parts.length} piezas (${modo}) en ${((Date.now() - t0) / 1000).toFixed(1)} s · ${D.bA.length - 1} tramos por lámina (desfase ${D.s.toFixed(0)}), núcleo en ${D.nK}, ${D.ribX.length} costillas, halo Ø${Math.round(2 * D.Ro)}`)
const v = verify(b)
for (const p of v.parts) console.log(`  ${p.key.padEnd(15)} ${String(p.triangles).padStart(7)} tri  ${p.closed ? 'cerrada ' : 'ABIERTA '} ${p.volumeCm3.toFixed(1).padStart(6)} cm³  ${p.printMm.join(' × ')} mm ${p.fits ? '' : '  NO CABE'}`)
for (const c of v.checks) console.log(`  ${c.ok ? 'ok  ' : 'FALLA'} ${c.name} — ${c.detail}`)
if (dir) {
  mkdirSync(dir, { recursive: true })
  for (const p of parts) if (p.print) writeFileSync(`${dir}/${p.print.file}`, Buffer.from(meshToBinarySTL(orient(p.mesh, p.rot))))
  writeFileSync(`${dir}/eidos-parametros.json`, JSON.stringify(paramsJson(b, v), null, 2))
  writeFileSync(`${dir}/eidos-nucleo-acrilico.svg`, coreSvg(D, 0.15))
  console.log(`STL, JSON y SVG en ${dir}`)
}
process.exit(v.ok ? 0 : 1)
