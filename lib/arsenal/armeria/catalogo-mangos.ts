// ARSENAL · ARMERÍA — los 30 mangos: de una mano (100–130 mm), de mano y media (150–200) y de dos
// manos (220–270). Diseños originales de NeoProxy.

import type { MangoDef } from './mangos'

export const MANGOS: MangoDef[] = [
  { id: 1, nombre: 'TSUKA', lema: 'Envoltura de cintas cruzadas en rombos, dos manos', estilo: ['oriental'], Lg: 250, a: 16, b: 12.4, perfil: 'cintura', textura: 'tsukaito', paso: 26, prof: 1.3, virola: 'doble' },
  { id: 2, nombre: 'TSUKA CORTA', lema: 'La misma envoltura en largo de una mano', estilo: ['oriental'], Lg: 130, a: 15.5, b: 12, textura: 'tsukaito', paso: 24, prof: 1.2, virola: 'doble' },
  { id: 3, nombre: 'CUERO', lema: 'Tira de cuero en espiral, mano y media', estilo: ['occidental'], Lg: 180, a: 15.5, b: 12.2, perfil: 'barril', textura: 'espiral', paso: 14, prof: 0.9 },
  { id: 4, nombre: 'ANILLOS', lema: 'Anillos en relieve a lo largo', estilo: ['tecno', 'occidental'], Lg: 200, a: 15.2, b: 12, textura: 'anillos', paso: 12, prof: 1.2, virola: 'escalon' },
  { id: 5, nombre: 'SEGMENTOS', lema: 'Segmentos tecnológicos con líneas de panel', estilo: ['tecno'], Lg: 220, a: 16, b: 12.5, seccion: 'octogono', textura: 'segmentos', paso: 30, virola: 'escalon' },
  { id: 6, nombre: 'GARRA', lema: 'Cuatro dedos marcados y comba en la palma', estilo: ['organico', 'tecno'], Lg: 120, a: 16.5, b: 12.6, perfil: 'bulbo', textura: 'dedos', paso: 21, prof: 1.4 },
  { id: 7, nombre: 'ESTRÍAS', lema: 'Doce estrías a lo largo, como una columna', estilo: ['occidental'], Lg: 160, a: 15.5, b: 12.4, textura: 'estrias', n: 12, prof: 1.0, virola: 'doble' },
  { id: 8, nombre: 'REJILLA', lema: 'Moleteado en rombos finos', estilo: ['tecno'], Lg: 150, a: 15.8, b: 12.4, textura: 'rejilla', prof: 0.7, virola: 'escalon' },
  { id: 9, nombre: 'TRENZA', lema: 'Cordón cruzado en almohadillas', estilo: ['organico', 'occidental'], Lg: 190, a: 16, b: 12.6, perfil: 'cintura', textura: 'cuero', paso: 18, prof: 1.2 },
  { id: 10, nombre: 'PLACAS', lema: 'Placas atornilladas con juntas a lo largo', estilo: ['tecno'], Lg: 240, a: 16.4, b: 12.6, seccion: 'octogono', textura: 'placas', paso: 40, virola: 'escalon' },
  { id: 11, nombre: 'LISO', lema: 'Liso y octogonal: la forma desnuda', estilo: ['oriental', 'tecno'], Lg: 210, a: 15.6, b: 12.3, seccion: 'octogono', textura: 'liso', virola: 'doble' },
  { id: 12, nombre: 'TSUKA LARGA', lema: 'Cintas en rombos para una hoja de campo', estilo: ['oriental'], Lg: 270, a: 16.2, b: 12.6, perfil: 'cintura', textura: 'tsukaito', paso: 28, prof: 1.3, virola: 'doble' },
  { id: 13, nombre: 'MANDOBLE', lema: 'Cuero en espiral para dos manos', estilo: ['occidental'], Lg: 260, a: 16, b: 12.6, perfil: 'cintura', textura: 'espiral', paso: 16, prof: 1.0, virola: 'doble' },
  { id: 14, nombre: 'BASTÓN', lema: 'Anillos anchos, un mango de una mano', estilo: ['occidental'], Lg: 110, a: 15.4, b: 12.2, perfil: 'barril', textura: 'anillos', paso: 15, prof: 1.4 },
  { id: 15, nombre: 'NÚCLEO', lema: 'Segmentos cortos: un mango de una mano', estilo: ['tecno'], Lg: 125, a: 16, b: 12.4, textura: 'segmentos', paso: 20, virola: 'escalon' },
  { id: 16, nombre: 'CUÑA', lema: 'Se afina hacia el pomo, con estrías', estilo: ['tecno'], Lg: 180, a: 16, b: 12.6, perfil: 'cuna', textura: 'estrias', n: 8, prof: 1.1, virola: 'escalon' },
  { id: 17, nombre: 'COLUMNA', lema: 'Dieciséis estrías y doble virola, dos manos', estilo: ['occidental'], Lg: 230, a: 15.8, b: 12.6, textura: 'estrias', n: 16, prof: 0.8, virola: 'doble' },
  { id: 18, nombre: 'REJILLA LARGA', lema: 'Moleteado para dos manos', estilo: ['tecno'], Lg: 240, a: 16, b: 12.5, perfil: 'cintura', textura: 'rejilla', prof: 0.7, virola: 'escalon' },
  { id: 19, nombre: 'TRENZA CORTA', lema: 'Cordón cruzado, una mano', estilo: ['organico'], Lg: 115, a: 15.8, b: 12.4, perfil: 'barril', textura: 'cuero', paso: 16, prof: 1.2 },
  { id: 20, nombre: 'PILOTO', lema: 'Dedos y comba, mano y media', estilo: ['tecno'], Lg: 160, a: 16.5, b: 12.8, perfil: 'bulbo', textura: 'dedos', paso: 22, prof: 1.4, virola: 'escalon' },
  { id: 21, nombre: 'SERPIENTE', lema: 'Espiral cerrada, como escamas', estilo: ['organico'], Lg: 200, a: 15.6, b: 12.2, textura: 'espiral', paso: 9, prof: 0.8 },
  { id: 22, nombre: 'ARMADURA', lema: 'Placas octogonales en tramos cortos', estilo: ['tecno'], Lg: 190, a: 16.6, b: 12.8, seccion: 'octogono', textura: 'placas', paso: 24, virola: 'escalon' },
  { id: 23, nombre: 'SAMURÁI', lema: 'Cintas en rombos, mano y media', estilo: ['oriental'], Lg: 190, a: 15.8, b: 12.4, perfil: 'cintura', textura: 'tsukaito', paso: 24, prof: 1.25, virola: 'doble' },
  { id: 24, nombre: 'BARRIL', lema: 'Liso y abombado, una mano', estilo: ['occidental'], Lg: 105, a: 15.4, b: 12.2, perfil: 'barril', textura: 'liso', virola: 'doble' },
  { id: 25, nombre: 'TURBINA', lema: 'Anillos finos y apretados', estilo: ['tecno'], Lg: 170, a: 15.6, b: 12.3, textura: 'anillos', paso: 7, prof: 0.9, virola: 'escalon' },
  { id: 26, nombre: 'HUESO', lema: 'Cintura marcada y estrías suaves', estilo: ['organico'], Lg: 210, a: 16.2, b: 12.8, perfil: 'cintura', textura: 'estrias', n: 6, prof: 1.3 },
  { id: 27, nombre: 'GUERRERO', lema: 'Cuero en espiral de una mano, con comba', estilo: ['occidental'], Lg: 125, a: 16, b: 12.6, perfil: 'bulbo', textura: 'espiral', paso: 12, prof: 0.9, virola: 'doble' },
  { id: 28, nombre: 'RITUAL', lema: 'Cintas en rombos con ornamentos de color', estilo: ['oriental'], Lg: 230, a: 16, b: 12.5, perfil: 'cintura', textura: 'tsukaito', paso: 26, prof: 1.3, virola: 'doble', menuki: true },
  { id: 29, nombre: 'TÁCTICO', lema: 'Segmentos con ornamento de color, mano y media', estilo: ['tecno'], Lg: 170, a: 16, b: 12.5, seccion: 'octogono', textura: 'segmentos', paso: 26, virola: 'escalon', menuki: true },
  { id: 30, nombre: 'RAÍZ', lema: 'Cordón cruzado de dos manos con ornamentos', estilo: ['organico'], Lg: 220, a: 16, b: 12.6, perfil: 'cintura', textura: 'cuero', paso: 20, prof: 1.2, menuki: true },
]
