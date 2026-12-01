// ARSENAL · ARMERÍA — comprobaciones (corre en Node, sin navegador).
//   npx tsx scripts/arsenal/check-armeria.ts H01-G19-M01-P01-R01            una espada, vista previa
//   npx tsx scripts/arsenal/check-armeria.ts H01-G19-M01-P01-R01 exportar   alta resolución
//   (sin -Rnn, el remate que el pomo trae de fábrica)
//   opciones: maxPieza=256 material=petgcf
import { specs, verify, makePart, type Built, type Sel } from '../../lib/arsenal/armeria/build'

const args = process.argv.slice(2)
const code = args.find((a) => /^H\d+-G\d+-M\d+-P\d+(-R\d+)?$/i.test(a)) ?? 'H01-G19-M01-P01'
const [h, g, m, p, r] = code.match(/\d+/g)!.map(Number)
const sel = { h, g, m, p, r } as Sel
const extra: Record<string, unknown> = {}
for (const a of args.filter((x) => x.includes('='))) { const [k, v] = a.split('='); extra[k] = isNaN(Number(v)) ? v : Number(v) }
const modo = args.includes('exportar') ? 'exportar' : 'vista'
const t0 = Date.now()
const { D, list } = specs({ ...extra, sel, quality: modo })
const parts = list.map((s) => { const t = Date.now(); const pp = makePart(s); const ms = Date.now() - t; if (ms > 1500) console.log(`  · ${s.key} ${ms} ms`); return pp })
const b: Built = { opts: D.o, D, parts }
console.log(`${D.codigo}: ${D.hd.nombre} · ${D.gd.nombre} · ${D.md.nombre} · ${D.pd.nombre} · ${D.rd.nombre} — ${parts.length} piezas (${modo}) en ${((Date.now() - t0) / 1000).toFixed(1)} s; largo total ${D.total} mm`)
const tv = Date.now(), v = verify(b)
console.log(`verificación en ${((Date.now() - tv) / 1000).toFixed(1)} s`)
for (const c of v.checks) console.log(`  ${c.ok ? 'ok  ' : 'FALLA'} ${c.name} — ${c.detail}`)
if (args.includes('detalle')) { console.log(v.voladizos.filter((x) => x.mm2 > 0)); console.log(v.paredes) }
process.exit(v.ok ? 0 : 1)
