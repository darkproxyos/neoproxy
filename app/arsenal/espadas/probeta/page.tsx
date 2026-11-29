import Link from 'next/link'
import ProbetaApp from '@/components/arsenal/ProbetaApp'

const mono = "'Space Mono', monospace"
const AMBER = '#e0b070', FAINT = '#6f86a3'

export default function ProbetaPage() {
  return (
    <div style={{ background: '#000205', minHeight: '100vh', color: '#c8daf0', fontFamily: mono, position: 'relative', overflowX: 'hidden' }}>
      <div className="crt-scanlines" /><div className="tech-grid" />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 1360, margin: '0 auto', padding: '104px 20px 100px' }}>
        <div style={{ fontSize: 11, letterSpacing: 6, color: `${AMBER}cc`, marginBottom: 14 }}>
          <Link href="/arsenal/espadas" style={{ color: `${AMBER}cc` }}>ARSENAL · ESPADAS</Link>{' // CALIBRACIÓN'}
        </div>
        <h1 style={{ fontSize: 'clamp(30px, 7vw, 60px)', letterSpacing: 10, margin: '0 0 14px', lineHeight: 1.1, color: '#fff' }}>PROBETA DE HOLGURAS</h1>
        <p style={{ fontSize: 13, lineHeight: 2, color: '#c8daf0', margin: '0 0 12px', maxWidth: 980 }}>
          Cada impresora deja las piezas un poco más gordas o más flacas que el modelo. Los generadores usan holguras de una impresora típica; esta placa mide las de la tuya, en media hora, antes de gastar un kilo de filamento en una espada.
        </p>
        <p style={{ fontSize: 11.5, lineHeight: 1.9, color: FAINT, margin: '0 0 30px', maxWidth: 980 }}>
          No todos los encajes piden lo mismo. Una cola de milano tiene que <b style={{ color: '#fff', fontWeight: 400 }}>deslizar</b>; el ojo de EIDOS tiene que quedar firme a <b style={{ color: '#fff', fontWeight: 400 }}>presión</b>; un tornillo o la fibra óptica tienen que <b style={{ color: '#fff', fontWeight: 400 }}>pasar</b> sin trabarse. Por eso la placa mide tres holguras y los generadores aplican cada una donde corresponde.
        </p>
        <ProbetaApp />
        <p style={{ fontSize: 11, lineHeight: 1.9, color: FAINT, maxWidth: 980, marginTop: 30 }}>
          Las canaletas F se imprimen como los canales de las láminas: abiertas sobre la cama, con el techo en arco. Por eso miden lo mismo que van a medir los canales de la espada. <Link href="/arsenal/espadas" style={{ color: AMBER }}>← Volver al arsenal</Link>
        </p>
      </div>
    </div>
  )
}
