// ARSENAL — trazabilidad del JSON de fabricación: qué versión del generador lo hizo, con qué
// parámetros exactos (una huella corta para comparar dos exportaciones) y de dónde sale cada número.

// FNV-1a de 32 bits sobre el JSON de las opciones (sin la calidad de malla, que no cambia la pieza)
export function huella(o: object): string {
  const s = JSON.stringify({ ...o, quality: undefined })
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16).padStart(8, '0')
}

export const ORIGEN = {
  medidas: 'exactas: salen del modelo paramétrico',
  encajes: 'medidos sobre las mallas exportadas (holgura mínima entre piezas vecinas, con el margen de malla indicado)',
  holguras: 'las de la tabla por material o las de tu probeta (ver «holguras.fuente»)',
  masaYBalance: 'estimados: volumen real de cada malla × densidad del material × relleno supuesto (ver «laminador»); no medidos en una pieza impresa',
  dinamica: 'estimada con las mismas masas: inercia alrededor de la mano y centro de percusión',
} as const

// gramos de filamento por grupo de color, con el relleno supuesto (la lista de compras)
export function filamento(parts: { group: string; print: { count: number } | null; volumeCm3: number }[], dens: number, fill: Record<string, number>) {
  const g: Record<string, number> = {}
  for (const p of parts) if (p.print) g[p.group] = (g[p.group] ?? 0) + p.volumeCm3 * dens * (fill[p.group] ?? 1) * p.print.count
  return Object.entries(g).map(([grupo, x]) => ({ grupo, gramos: Math.round(x) }))
}
