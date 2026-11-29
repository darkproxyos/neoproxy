import Link from 'next/link'
import ArdidApp from '@/components/arsenal/ArdidApp'

const mono = "'Space Mono', monospace"
const VIOLET = '#b46bff', AMBER = '#e0b070', DIM = '#8fa8c4', FAINT = '#6f86a3', GREEN = '#7cf0b0'
const H = ({ children, c = VIOLET }: { children: React.ReactNode; c?: string }) => <h2 style={{ fontSize: 11.5, letterSpacing: 4, color: c, margin: '0 0 16px', fontWeight: 400 }}>{children}</h2>
const P = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 13, lineHeight: 2, color: '#c8daf0', margin: '0 0 14px', maxWidth: 980 }}>{children}</p>

// la imagen generada leída como lenguaje de diseño: rasgo → qué es en ARDID → dónde la supera el generador
const RASGOS: [string, string, string][] = [
  ['Hoja de katana, larga y afilada', 'Hoja curva de verdad: el sori se calcula (honda o suave) y el ancho se afina hacia la punta', 'La imagen nunca logró la curva: el generador la tiene por construcción'],
  ['Un filo que brilla blanco y una línea violeta ondulada encima', 'Una sola pieza: la tira translúcida del filo, cuyo borde de arriba es un hamon en zigzag (temple «togari»)', 'El hamon no está pintado: es el borde real de la tira, y la luz sale por él'],
  ['Bloques negros sobre el lomo, con luz entre ellos', 'Diecisiete aletas que van de mayor a menor, inclinadas hacia atrás como aletas de tiburón; entre ellas asoma el lomo de luz', 'En la imagen eran bloques iguales; acá son graduadas y van impresas aparte, en negro, en una sola bandeja'],
  ['Punta cuadrada', 'Punta de aguja con un diente en gancho y un contrafilo cóncavo que baja hasta ella', 'La única parte que la imagen no resolvió; se diseñó desde cero'],
  ['Una ranura violeta junto a la guarda', 'Una ventana por la que se ve la fibra de brillo lateral que enciende el lomo', 'La ranura es funcional: es el camino de la luz'],
  ['Guarda redonda con un ojo, cerámica blanca y dos garras', 'Disco con un ojo translúcido a presión, dos sectores de cerámica, dos garras curvas y un buje que recibe el mango', 'El ojo usa la holgura de presión de la probeta; adentro hay un LED'],
  ['Un gatillo con una franja roja', 'Un gatillo que gira sobre un tornillo M3 y aprieta un pulsador con enclavamiento: enciende y apaga la espada', 'En la imagen era adorno; acá es el interruptor'],
  ['Tres triángulos blancos flotando', 'Tres triángulos en arco sobre el ojo, cada uno sobre un trozo de filamento de 1,75 mm clavado en el borde del disco', 'Flotan de verdad; en la imagen estaban amontonados'],
  ['Mango con rombos violetas y una pantalla; pomo con una cápsula de luz y un cordón', 'Mango ovalado de dos manos con rombos y pantalla grabados, bahía de la 18650, pomo octogonal con la cápsula translúcida, el puerto USB-C y la anilla del cordón', 'Cada detalle aloja algo: la batería, la carga, un LED'],
]

const PROCESO: [string, string][] = [
  ['Índice de segmentos', 'Las distancias 2D (la base de todas las piezas) ahora buscan solo los segmentos cercanos: la verificación de ARDID pasó de 16,9 s a 1,4 s y el mallado de todas las espadas se acelera. El resultado es exactamente el mismo (120 000 consultas comparadas, error 0).'],
  ['Paredes finas', 'Una comprobación nueva mide por rayos el espesor dentro de cada pieza, solo donde la superficie es plana y solo entre caras opuestas (junto a una arista el rayo mediría el ángulo del bisel, no una pared). En ARDID encontró quince problemas reales antes de publicar (un canal de cables que no llegaba al de la luz, un tornillo que pisaba el ojo, una cuña entre la fibra y el lomo, una cola de milano sobre el canal del LED, una mortaja que por la curva de la hoja quedaba a 0,7 mm de ese canal, entre otros); en BRASA, que el cuadriculado del mango rayaba la cara de corte.'],
  ['Colas de milano que se adaptan', 'Donde la hoja se angosta, la cola de milano se achica (de 10 a 6 mm) en vez de pisar un canal; donde ni así entra, no se pone una unión. Como la hoja es curva, el espacio se mide en todo el largo de la cola, y una comprobación aparte mide en el plano la pared entre cada mortaja y los canales (al menos 0,9 mm, a cualquier resolución). Las uniones de las láminas A y B nunca coinciden.'],
  ['Bandeja de impresión', 'Las piezas chicas (17 aletas) salen en un solo STL, acomodadas en la cama; cada una se malla por separado, así que ninguna se pierde.'],
  ['Varilla que se busca su lugar', 'El generador busca el largo y la altura de la varilla para que pase entre la ventana de la fibra y el canal de la luz, y comprueba que los cables no la crucen. Si no encuentra lugar, lo dice: ya no usa un valor por defecto sin comprobar.'],
]

export default function ArdidPage() {
  return (
    <div style={{ background: '#000205', minHeight: '100vh', color: '#c8daf0', fontFamily: mono, position: 'relative', overflowX: 'hidden' }}>
      <div className="crt-scanlines" /><div className="tech-grid" />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 1360, margin: '0 auto', padding: '104px 20px 100px' }}>
        <div style={{ fontSize: 11, letterSpacing: 6, color: `${VIOLET}cc`, marginBottom: 14 }}>
          <Link href="/arsenal/espadas" style={{ color: `${VIOLET}cc` }}>ARSENAL · ESPADAS</Link>{' // NPX-05 · v1.0'}
        </div>
        <h1 style={{ fontSize: 'clamp(40px, 10vw, 84px)', letterSpacing: 18, margin: '0 0 12px', lineHeight: 1.05, background: `linear-gradient(90deg,${VIOLET},#ffffff 55%,#9aa0a8)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>ARDID</h1>
        <div style={{ fontSize: 13, letterSpacing: 3, color: '#fff', marginBottom: 22 }}>La espada de Trickster. Nada en ella es lo que parece: todo funciona.</div>
        <P>
          Trickster es el agente de la exploración y del engaño. Su espada es una katana de alta tecnología: un filo de luz cuyo borde es un hamon, un lomo blindado por aletas que dejan escapar luz, una punta de aguja y una guarda mecánica con un ojo. <b style={{ color: '#fff' }}>Cada adorno esconde una función</b>: el gatillo la enciende, los triángulos flotan sobre filamento, la ranura es el camino de la luz.
        </P>
        <p style={{ fontSize: 11.5, lineHeight: 1.9, color: FAINT, margin: '0 0 34px', maxWidth: 980 }}>
          Nació de una imagen generada después de varias rondas. La imagen no se copió: se leyó como un lenguaje de diseño y el generador resolvió lo que la imagen no pudo (la curva, la punta, las aletas graduadas). Pieza de exhibición: el filo y la aguja son romos.
        </p>

        <section style={{ marginBottom: 36 }}>
          <ArdidApp />
        </section>

        <section style={{ marginBottom: 44 }}>
          <H c={AMBER}>DE LA IMAGEN AL GENERADOR · RASGO POR RASGO</H>
          <div style={{ overflowX: 'auto', border: '1px solid #ffffff14' }}>
            <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse', fontSize: 11.5 }}>
              <thead><tr style={{ background: '#0b1018', color: FAINT, textAlign: 'left' }}>{['EN LA IMAGEN', 'EN ARDID', 'DÓNDE LA SUPERA'].map((h) => <th key={h} style={{ padding: '9px 10px', fontWeight: 400, letterSpacing: 1.4 }}>{h}</th>)}</tr></thead>
              <tbody>
                {RASGOS.map(([a, b, c]) => (
                  <tr key={a} style={{ borderTop: '1px solid #ffffff0d', verticalAlign: 'top' }}>
                    <td style={{ padding: '8px 10px', color: '#fff', width: '24%' }}>{a}</td>
                    <td style={{ padding: '8px 10px', color: '#c8daf0', lineHeight: 1.7 }}>{b}</td>
                    <td style={{ padding: '8px 10px', color: DIM, lineHeight: 1.7 }}>{c}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 22, marginBottom: 44 }}>
          <div>
            <H>QUÉ MEJORÓ EN EL PROCESO</H>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0' }}>
              {PROCESO.map(([t, d]) => <li key={t}><b style={{ color: '#fff', fontWeight: 400 }}>{t}.</b> {d}</li>)}
            </ul>
          </div>
          <div>
            <H c={GREEN}>LA LUZ · CIRCUITO</H>
            <pre style={{ margin: '0 0 12px', fontFamily: mono, fontSize: 10.5, lineHeight: 1.7, color: '#a9bdd4', background: '#05080d', border: '1px solid #ffffff12', padding: '10px 12px', overflowX: 'auto' }}>{`18650 protegida (bahía del mango)
  └─ módulo de carga USB-C + elevador 5 V (pomo)
       └─ pulsador con enclavamiento 8 × 8 mm
          (lo aprieta la cola del gatillo)
            ├─ tira LED lateral → filo de luz (hamon)
            ├─ LED 5 mm → fibra 3 mm → lomo de luz
            ├─ LED 5 mm → cámara del ojo (los dos ojos)
            └─ LED 5 mm → cápsula del pomo
GND común · cada LED con su resistencia`}</pre>
            <p style={{ fontSize: 11.5, lineHeight: 1.85, color: DIM, margin: 0 }}>Los cables bajan por la espiga hasta el cuello y suben a la fibra y al ojo antes de que empiece la varilla: el generador comprueba que no la crucen.</p>
          </div>
        </section>

        <section style={{ marginBottom: 40 }}>
          <H c={AMBER}>PARA QUE LA PIEZA REAL SE PAREZCA AL RENDER</H>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0', maxWidth: 980 }}>
            <li>Hoja en PLA gris claro o plata; lijado, imprimación y cromo o plata metalizada. La guarda y el gatillo en gris metal oscuro; la franja del cuello, en rojo.</li>
            <li>Aletas en PLA negro mate; cerámica y triángulos en blanco (PETG blanco da el brillo de la cerámica).</li>
            <li>Filo de luz, lomo de luz, ojos y cápsula en PETG translúcido del color de la luz, sin pintar; lijado fino para difuminar los LED.</li>
            <li>Mango en negro mate; los rombos y la pantalla grabados, pintados del color de la luz (o con vinilo).</li>
          </ul>
        </section>

        <p style={{ fontSize: 11, lineHeight: 1.9, color: FAINT, maxWidth: 980 }}>
          Pieza de exhibición, no un arma. Diseño original de NeoProxy. <Link href="/arsenal/espadas" style={{ color: AMBER }}>← Volver al arsenal</Link>
        </p>
      </div>
    </div>
  )
}
