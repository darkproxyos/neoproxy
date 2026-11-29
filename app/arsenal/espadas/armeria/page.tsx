import Link from 'next/link'
import ArmeriaApp from '@/components/arsenal/ArmeriaApp'

const mono = "'Space Mono', monospace"
const ACC = '#9fd0ff', AMBER = '#e0b070', DIM = '#8fa8c4', FAINT = '#6f86a3', GREEN = '#7cf0b0'
const H = ({ children, c = ACC }: { children: React.ReactNode; c?: string }) => <h2 style={{ fontSize: 11.5, letterSpacing: 4, color: c, margin: '0 0 16px', fontWeight: 400 }}>{children}</h2>
const P = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 13, lineHeight: 2, color: '#c8daf0', margin: '0 0 14px', maxWidth: 980 }}>{children}</p>

const MEDIDAS: [string, string, string][] = [
  ['Ricasso', '40 × 13 × 14 mm', 'el bloque al pie de toda hoja; asienta en la cara de adelante de cualquier guarda'],
  ['Espiga', '20 × 11 × 80 mm', 'atraviesa los 20 mm del buje de la guarda y entra 60 mm en el mango; adentro lleva una tuerca M5 cautiva'],
  ['Collar C1', '34 × 26 mm (elipse)', 'la cara de adelante de todo mango; la de atrás de toda guarda la cubre con 0,8 mm de reborde'],
  ['Collar C2', '31 × 25 mm (elipse)', 'la cara de atrás de todo mango y la de adelante de todo pomo, al ras'],
  ['Llave', '14 × 9 × 6 mm', 'macho en el pomo, hembra en el mango: el pomo no puede girar'],
  ['Varilla M5', 'de la espiga al pomo', 'una tuerca cautiva en la espiga y otra en el pomo, que se ajusta desde atrás con una llave de tubo de 8 mm'],
  ['Remate', 'tapón de Ø13 mm', 'entra a presión en el agujero de la tuerca; la cabeza (botón, domo, gema, púa, estrella, disco o cristal) es del pomo'],
]
const PASILLOS: [string, string][] = [
  ['La hoja', 'hasta 60 mm de la guarda, dentro de ±45 mm: ninguna guarda la toca, por ancha que sea'],
  ['La guarda', 'delante de su cara solo en |y| ≥ 47 mm; detrás del buje solo en |y| ≥ 24 mm y hasta 55 mm: deja lugar a la hoja y a la mano'],
  ['El mango', 'dentro de ±22 × ±17 mm, con los collares al ras'],
  ['El pomo', 'detrás de su cara; solo sus cuernos pueden adelantarse, por fuera del mango'],
]
const OFICIO: [string, string][] = [
  ['Biseles de verdad', 'Cada filo tiene su bisel principal y un microbisel en el último milímetro y medio: la línea brillante que separa el filo de la cara. Las secciones son planas, huecas, convexas, de rombo, hexagonales o con shinogi (la arista de las katanas).'],
  ['Superficie dura', 'Placas superpuestas con chaflán, líneas de panel en V, pernos hexagonales con ranura, calados con borde biselado, acanaladuras de fondo redondo, una línea de temple grabada en las hojas orientales.'],
  ['Color sin pintura', 'Las gemas, las incrustaciones de las hojas, los ornamentos del mango y los remates se imprimen aparte, en el color de acento, y entran a presión.'],
  ['Todo sin soportes', 'Las hojas, las guardas de barra, los mangos y los pomos van en mitades con la cara de corte sobre la cama; las tsubas, de cara; los remates, sobre su tapón. Una comprobación nueva mide lo que queda colgando a más de 45° y distingue un puente (con pared a los dos lados) de un voladizo.'],
  ['Hojas largas en cualquier cama', 'La hoja se corta en tramos con colas de milano, desfasados entre la lámina de arriba y la de abajo, y una varilla de carbono la recorre por adentro. El generador elige dónde cortar: nunca en un calado, una muesca, una placa, una incrustación ni la punta.'],
]

export default function ArmeriaPage() {
  return (
    <div style={{ background: '#000205', minHeight: '100vh', color: '#c8daf0', fontFamily: mono, position: 'relative', overflowX: 'hidden' }}>
      <div className="crt-scanlines" /><div className="tech-grid" />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 1360, margin: '0 auto', padding: '104px 20px 100px' }}>
        <div style={{ fontSize: 11, letterSpacing: 6, color: `${ACC}cc`, marginBottom: 14 }}>
          <Link href="/arsenal/espadas" style={{ color: `${ACC}cc` }}>ARSENAL · ESPADAS</Link>{' // NPX-M · v1.0'}
        </div>
        <h1 style={{ fontSize: 'clamp(40px, 10vw, 84px)', letterSpacing: 16, margin: '0 0 12px', lineHeight: 1.05, background: `linear-gradient(90deg,${ACC},#ffffff 55%,#9aa0a8)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>ARMERÍA</h1>
        <div style={{ fontSize: 13, letterSpacing: 3, color: '#fff', marginBottom: 22 }}>30 hojas · 30 guardas · 30 mangos · 30 pomos. 810 000 espadas, y todas encajan.</div>
        <P>
          Una espada modular: cada pieza se imprime por separado y se cambia por cualquier otra de su riel. Elige una hoja, una guarda, un mango y un pomo; el visor la arma, el generador la verifica y la descarga trae cada pieza lista para imprimir. <b style={{ color: '#fff' }}>Todas cumplen el mismo estándar de acople</b>, así que una pieza que imprimas hoy entra en la espada que armes mañana.
        </P>
        <p style={{ fontSize: 11.5, lineHeight: 1.9, color: FAINT, margin: '0 0 30px', maxWidth: 980 }}>
          Diseños originales de NeoProxy, en el lenguaje de los props de juego y de los protagonistas de animé: siluetas fuertes, biseles nítidos, placas, pernos y piezas de color. Piezas de exhibición: filos y puntas romos.
        </p>

        <section style={{ marginBottom: 40 }}>
          <ArmeriaApp />
        </section>

        <section style={{ marginBottom: 44 }}>
          <H c={AMBER}>EL ESTÁNDAR DE ACOPLE NPX-A1</H>
          <P>Lo que hace que todo encaje es que las cuatro uniones tienen siempre las mismas medidas. Cada pieza se genera con el estándar recortado adentro (no puede no cumplirlo) y después se comprueba contra calibres: las piezas virtuales del estándar.</P>
          <div style={{ border: '1px solid #ffffff14', background: '#05080d', padding: 12, marginBottom: 16, overflowX: 'auto' }}>
            <svg viewBox="0 0 980 230" style={{ width: '100%', minWidth: 640, display: 'block' }} role="img" aria-label="Esquema del estándar: hoja con ricasso y espiga, guarda de 20 mm, mango entre los collares C1 y C2, pomo con llave, varilla M5 de la espiga al pomo">
              <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#9fd0ff33" strokeWidth="2" /></pattern></defs>
              <line x1="20" y1="115" x2="960" y2="115" stroke="#ffffff22" strokeDasharray="4 4" />
              {/* pomo */}
              <path d="M60 85 Q40 115 60 145 L118 140 L118 90 Z" fill="#1a2230" stroke={ACC} />
              <rect x="118" y="104" width="12" height="22" fill="url(#hatch)" stroke={ACC} />
              <circle cx="48" cy="115" r="9" fill="#3fe0ff33" stroke="#3fe0ff" />
              {/* mango */}
              <rect x="118" y="88" width="300" height="54" rx="10" fill="#0f141c" stroke={ACC} />
              <rect x="400" y="82" width="18" height="66" fill="#0f141c" stroke={ACC} />
              <rect x="118" y="85" width="16" height="60" fill="#0f141c" stroke={ACC} />
              {/* guarda */}
              <rect x="418" y="40" width="40" height="150" rx="4" fill="#1a2230" stroke={ACC} />
              {/* espiga y ricasso y hoja */}
              <rect x="298" y="104" width="160" height="22" fill="url(#hatch)" stroke={AMBER} />
              <rect x="458" y="95" width="28" height="40" fill="#1a2230" stroke={AMBER} />
              <path d="M486 100 L940 104 L960 115 L940 126 L486 130 Z" fill="#0f141c" stroke={AMBER} />
              {/* varilla */}
              <line x1="70" y1="115" x2="318" y2="115" stroke={GREEN} strokeWidth="3" />
              <rect x="312" y="108" width="8" height="14" fill={GREEN} /><rect x="66" y="108" width="8" height="14" fill={GREEN} />
              {/* rótulos */}
              <g fontFamily={mono} fontSize="11" fill="#c8daf0">
                <text x="20" y="30">POMO</text><text x="240" y="30">MANGO</text><text x="420" y="30">GUARDA</text><text x="700" y="30">HOJA</text>
                <text x="458" y="88" fill={AMBER}>ricasso 40×13</text>
                <text x="300" y="160" fill={AMBER}>espiga 20×11×80</text>
                <text x="400" y="205">buje 20 mm</text>
                <text x="365" y="76">C1 34×26</text><text x="120" y="76">C2 31×25</text>
                <text x="100" y="175">llave 14×9</text>
                <text x="150" y="132" fill={GREEN}>varilla M5 · tuercas en la espiga y en el pomo</text>
                <text x="22" y="185" fill="#3fe0ff">remate Ø13</text>
              </g>
            </svg>
          </div>
          <div style={{ overflowX: 'auto', border: '1px solid #ffffff14' }}>
            <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 11.5 }}>
              <thead><tr style={{ background: '#0b1018', color: FAINT, textAlign: 'left' }}>{['UNIÓN', 'MEDIDA', 'QUÉ RESUELVE'].map((h) => <th key={h} style={{ padding: '9px 10px', fontWeight: 400, letterSpacing: 1.4 }}>{h}</th>)}</tr></thead>
              <tbody>
                {MEDIDAS.map(([a, b, c]) => (
                  <tr key={a} style={{ borderTop: '1px solid #ffffff0d', verticalAlign: 'top' }}>
                    <td style={{ padding: '8px 10px', color: '#fff', width: '16%' }}>{a}</td>
                    <td style={{ padding: '8px 10px', color: AMBER, width: '22%' }}>{b}</td>
                    <td style={{ padding: '8px 10px', color: DIM, lineHeight: 1.7 }}>{c}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 22, marginBottom: 44 }}>
          <div>
            <H c={GREEN}>CÓMO SE PRUEBA QUE TODAS ENCAJAN</H>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0' }}>
              <li><b style={{ color: '#fff', fontWeight: 400 }}>Cada pieza, sola.</b> Las 120 piezas (y sus remates) se mallan y se comprueban: malla cerrada, un solo cuerpo, conforme a los calibres del estándar, sin paredes de menos de 0,9 mm y sin voladizos.</li>
              <li><b style={{ color: '#fff', fontWeight: 400 }}>Cada pareja que se toca.</b> En una espada solo se tocan la hoja con la guarda, la hoja con el mango (la espiga), la guarda con el mango y el mango con el pomo. Son 4 × 30 × 30 = 3600 parejas, y se miden todas sobre sus mallas: la holgura más chica fue de 0,16 mm en la espiga y 0,15 mm en la llave, para 0,2 mm pedidos con ±0,11 de margen de malla. Como nada más se toca, si encajan las 3600 parejas, encajan las 810 000 espadas.</li>
              <li><b style={{ color: '#fff', fontWeight: 400 }}>Tu espada, otra vez.</b> La combinación que eliges se vuelve a verificar entera en el visor, y al descargarla se mide de nuevo sobre las mallas de alta resolución (0,32 mm).</li>
            </ul>
            <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: '12px 0 0' }}>La prueba completa corre con <code style={{ color: DIM }}>npx tsx scripts/arsenal/check-armeria-catalogo.ts</code> (unos minutos), en vista previa y con las holguras de PLA por defecto.</p>
          </div>
          <div>
            <H c={AMBER}>LOS PASILLOS</H>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0' }}>
              {PASILLOS.map(([t, d]) => <li key={t}><b style={{ color: '#fff', fontWeight: 400 }}>{t}:</b> {d}</li>)}
            </ul>
            <p style={{ fontSize: 11, lineHeight: 1.8, color: FAINT, margin: '12px 0 0' }}>Además de las uniones, cada familia tiene su espacio reservado. Por eso una guarda con garras hacia la hoja nunca choca con una hoja ancha, ni una guarda con gavilanes hacia atrás con la mano.</p>
          </div>
        </section>

        <section style={{ marginBottom: 44 }}>
          <H>EL OFICIO</H>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0', maxWidth: 1060 }}>
            {OFICIO.map(([t, d]) => <li key={t}><b style={{ color: '#fff', fontWeight: 400 }}>{t}.</b> {d}</li>)}
          </ul>
        </section>

        <section style={{ marginBottom: 40 }}>
          <H c={AMBER}>CÓMO SE ARMA Y SE DESARMA</H>
          <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0', maxWidth: 1060 }}>
            <li>Hoja: pegar cada tramo de la lámina A con su B (las uniones quedan desfasadas), con la varilla de carbono en su canal y la tuerca M5 en su alojamiento de la espiga.</li>
            <li>Enroscar la varilla M5 en la tuerca de la espiga. Calzar la guarda hasta que el ricasso apoye en su cara.</li>
            <li>Pegar las mitades del mango (dos pasadores de filamento de 1,75 mm las alinean) y calzarlo sobre la espiga.</li>
            <li>Pegar las mitades del pomo, calzar su llave en el mango, poner arandela y tuerca desde atrás y ajustar. El remate tapa la tuerca a presión.</li>
            <li>Para cambiar una pieza: sacar el remate, aflojar la tuerca, desarmar, cambiar y volver a ajustar. Si el mango nuevo es de otro largo, la varilla también cambia (la página te dice de cuánto).</li>
          </ol>
        </section>

        <p style={{ fontSize: 11, lineHeight: 1.9, color: FAINT, maxWidth: 980 }}>
          Piezas de exhibición, no armas. Diseño original de NeoProxy. <Link href="/arsenal/espadas" style={{ color: AMBER }}>← Volver al arsenal</Link>
        </p>
      </div>
    </div>
  )
}
