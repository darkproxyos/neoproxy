// ARSENAL · ARMERÍA — los 12 remates. Todos entran en el avellanado de cualquier pomo (tapón Ø13 a
// presión) y viven dentro de la misma envolvente, así que se combinan con los 40 pomos. Diseños
// originales de NeoProxy.

import type { RemateTipo } from './pomos'
import type { Estilo } from './hojas'

export type RemateDef = { id: number; nombre: string; lema: string; tipo: RemateTipo; estilo: Estilo[] }

export const REMATES: RemateDef[] = [
  { id: 1, nombre: 'BOTÓN', lema: 'Botón bajo con un anillo grabado', tipo: 'boton', estilo: ['oriental'] },
  { id: 2, nombre: 'DOMO', lema: 'Casquete esférico liso', tipo: 'domo', estilo: ['occidental', 'organico'] },
  { id: 3, nombre: 'GEMA', lema: 'Gema octogonal tallada', tipo: 'gema', estilo: ['occidental'] },
  { id: 4, nombre: 'AGUJA', lema: 'Punta octogonal de 17 mm', tipo: 'punta', estilo: ['tecno', 'occidental'] },
  { id: 5, nombre: 'PICO', lema: 'Púa hexagonal larga sobre un disco', tipo: 'pico', estilo: ['organico', 'tecno'] },
  { id: 6, nombre: 'ESTRELLA', lema: 'Estrella de seis puntas romas', tipo: 'estrella', estilo: ['occidental'] },
  { id: 7, nombre: 'DISCO', lema: 'Disco con un anillo grabado', tipo: 'disco', estilo: ['tecno'] },
  { id: 8, nombre: 'CRISTAL', lema: 'Cristal facetado alto', tipo: 'cristal', estilo: ['organico'] },
  { id: 9, nombre: 'CORONA', lema: 'Seis puntas alrededor de un domo', tipo: 'corona', estilo: ['occidental', 'organico'] },
  { id: 10, nombre: 'ANILLA', lema: 'Ojal para el cordón, con hueco en rombo', tipo: 'anilla', estilo: ['oriental', 'tecno'] },
  { id: 11, nombre: 'TUERCA', lema: 'Cabeza hexagonal con chaflán y hueco Allen', tipo: 'tuerca', estilo: ['tecno'] },
  { id: 12, nombre: 'TURBINA', lema: 'Disco con nueve álabes curvos', tipo: 'turbina', estilo: ['tecno'] },
]
// el remate sugerido de cada pomo (el que traía cuando el remate era parte del pomo)
export const remateDeTipo = (t: RemateTipo) => REMATES.find((r) => r.tipo === t)?.id ?? 1
