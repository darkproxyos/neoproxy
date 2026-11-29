import Link from 'next/link'
import BrasaApp from '@/components/arsenal/BrasaApp'

const mono = "'Space Mono', monospace"
const EMBER = '#ff4d5e', AMBER = '#e0b070', DIM = '#8fa8c4', FAINT = '#6f86a3', GREEN = '#7cf0b0'
const H = ({ children, c = EMBER }: { children: React.ReactNode; c?: string }) => <h2 style={{ fontSize: 11.5, letterSpacing: 4, color: c, margin: '0 0 16px', fontWeight: 400 }}>{children}</h2>
const P = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 13, lineHeight: 2, color: '#c8daf0', margin: '0 0 14px', maxWidth: 980 }}>{children}</p>

// la referencia leída como lenguaje de diseño: rasgo → qué es en BRASA → cómo se imprime
const RASGOS: [string, string, string][] = [
  ['Un filo, lomo escalonado con un diente, punta facetada', 'Lomo en tres escalones (cuerpo, medio y frente) con un diente; punta tanto en dos facetas o curva de cuchillo', 'Láminas planas: el perfil es libre, la impresora no lo nota'],
  ['El filo brilla', 'Una tira translúcida de 2,4 mm encastrada en el filo, con una lengüeta que entra en una ranura; detrás, un canal para una tira LED lateral', 'Tramos planos en PETG translúcido; el canal queda en el plano de unión de las láminas'],
  ['Una ranura larga bajo el lomo', 'Ventana pasante que sigue el escalón, con puentes rebajados cada 78 mm: desde afuera es una sola ranura', 'Sin los puentes, la tira del lomo quedaría suelta en cada tramo; el generador lo detectó'],
  ['Base mecánica, pistón, tornillos', 'Un cuerpo de dos mitades que encierra la raíz de la hoja; el pistón queda atrapado en cunas; los tornillos M3 que se ven son los que cierran', 'Cuerpo con la cara de afuera sobre la cama (la cavidad queda arriba, sin puentes); pistón de pie'],
  ['Placas de color', 'Dos placas por cara en color de acento, en asientos de 1 mm', 'Piezas planas de 2 mm: el color sale del filamento, sin pintar'],
  ['Una manguera', 'Una manguera real de silicona de 6 mm que lleva los cables de la luz de la hoja al mango', 'Salidas de Ø6,4 mm en el lomo del cuerpo y del mango'],
  ['Mango de goma, ergonómico', 'Cuatro apoyos para los dedos, cuadriculado en las caras y una ranura de acento a lo largo; adentro, la batería', 'Dos mitades; el cuadriculado es un grabado de 0,6 mm'],
  ['Pomo de garra', 'Una garra que protege el puerto USB-C de carga, al fondo de la mandíbula', 'Parte del mango: misma pieza, mismos tornillos'],
  ['Metal gastado, reflejos de estudio, filo que encandila', 'Visor nuevo: materiales físicos (metal y rugosidad), desgaste generado, reflejos de un estudio dibujado por código y resplandor', 'En la pieza real: imprimaciones gris metal y pincel seco (ver abajo)'],
]

export default function BrasaPage() {
  return (
    <div style={{ background: '#000205', minHeight: '100vh', color: '#c8daf0', fontFamily: mono, position: 'relative', overflowX: 'hidden' }}>
      <div className="crt-scanlines" /><div className="tech-grid" />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 1360, margin: '0 auto', padding: '104px 20px 100px' }}>
        <div style={{ fontSize: 11, letterSpacing: 6, color: `${EMBER}cc`, marginBottom: 14 }}>
          <Link href="/arsenal/espadas" style={{ color: `${EMBER}cc` }}>ARSENAL · ESPADAS</Link>{' // NPX-04 · v1.1'}
        </div>
        <h1 style={{ fontSize: 'clamp(40px, 10vw, 84px)', letterSpacing: 18, margin: '0 0 12px', lineHeight: 1.05, background: `linear-gradient(90deg,${EMBER},#ffffff 55%,#9aa0a8)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>BRASA</h1>
        <div style={{ fontSize: 13, letterSpacing: 3, color: '#fff', marginBottom: 22 }}>La espada de Genos. Una herramienta que corta con luz.</div>
        <P>
          Genos es el agente de la geometría y la fabricación: «las manos». Su espada es una herramienta industrial de un filo, con un filo de luz encastrado, un cuerpo atornillado con un pistón a la vista, una manguera que lleva los cables y un pomo de garra. <b style={{ color: '#fff' }}>Cada detalle que parece decoración cumple una función</b>: los tornillos cierran, el pistón traba, la manguera conduce, la garra protege el puerto de carga.
        </P>
        <p style={{ fontSize: 11.5, lineHeight: 1.9, color: FAINT, margin: '0 0 34px', maxWidth: 980 }}>
          Nació de una imagen de referencia. No es una copia: la referencia se leyó como un lenguaje de diseño y cada rasgo se tradujo a algo que se puede imprimir y armar. Pieza de exhibición: el filo de luz es romo.
        </p>

        <section style={{ marginBottom: 36 }}>
          <BrasaApp />
        </section>

        <section style={{ marginBottom: 44 }}>
          <H c={AMBER}>DE LA REFERENCIA AL GENERADOR · RASGO POR RASGO</H>
          <div style={{ overflowX: 'auto', border: '1px solid #ffffff14' }}>
            <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse', fontSize: 11.5 }}>
              <thead><tr style={{ background: '#0b1018', color: FAINT, textAlign: 'left' }}>{['EN LA REFERENCIA', 'EN BRASA', 'CÓMO SE IMPRIME'].map((h) => <th key={h} style={{ padding: '9px 10px', fontWeight: 400, letterSpacing: 1.4 }}>{h}</th>)}</tr></thead>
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
            <H>QUÉ MEJORÓ EN EL GENERADOR</H>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0' }}>
              <li><b style={{ color: '#fff', fontWeight: 400 }}>Visor físico (PBR).</b> Metal y rugosidad por material, desgaste cepillado y rayones generados por código, reflejos de un estudio de luz dibujado en el momento, tonemapping cinematográfico y resplandor. Sin descargar texturas.</li>
              <li><b style={{ color: '#fff', fontWeight: 400 }}>Resolución de exportación de 0,32 mm</b> (antes 0,4): las líneas grabadas de 0,9 mm salen nítidas.</li>
              <li><b style={{ color: '#fff', fontWeight: 400 }}>Piezas sueltas detectadas.</b> El mallado conserva solo la parte conectada más grande; un tramo que medía 40 mm de alto en vez de 57 delató que la ventana dejaba suelta la tira del lomo (la solución fueron los puentes rebajados). Desde la v1.1 es una comprobación automática: el mallado informa el volumen que descarta, y así apareció una astilla de 21 mm³ en la punta que la ranura del filo de luz dejaba suelta.</li>
              <li><b style={{ color: '#fff', fontWeight: 400 }}>Holguras medidas, no supuestas (v1.1).</b> Deslizante, de presión y de paso, con la <Link href="/arsenal/espadas/probeta" style={{ color: AMBER }}>probeta de calibración</Link>; y además del balance, la inercia alrededor de la mano y el centro de percusión.</li>
              <li><b style={{ color: '#fff', fontWeight: 400 }}>La primera unión, escondida.</b> El cuerpo encierra la raíz: la unión de la lámina queda tapada.</li>
              <li><b style={{ color: '#fff', fontWeight: 400 }}>Nuevas comprobaciones:</b> el canal de la luz libre de punta a punta, el pistón en sus cunas, las placas en sus asientos, el filo de luz en su ranura.</li>
            </ul>
          </div>
          <div>
            <H c={GREEN}>LA LUZ · CIRCUITO</H>
            <pre style={{ margin: '0 0 12px', fontFamily: mono, fontSize: 10.5, lineHeight: 1.7, color: '#a9bdd4', background: '#05080d', border: '1px solid #ffffff12', padding: '10px 12px', overflowX: 'auto' }}>{`18650 protegida (bahía del mango)
  └─ módulo de carga USB-C + elevador 5 V
     (al fondo de la garra)
       └─ botón de enclavamiento Ø7 (lomo del mango)
            └─ manguera de silicona → raíz de la hoja
                 └─ tira LED lateral 5 V, 8 × 2,2 mm
                    (canal detrás del filo de luz)
GND común`}</pre>
            <p style={{ fontSize: 11.5, lineHeight: 1.85, color: DIM, margin: 0 }}>La tira LED lateral emite por su canto: acostada en el plano de unión, su luz entra por la lengüeta y sale por todo el filo. En lugar de la tira sirve una fibra óptica de brillo lateral de 3 mm con un LED en la raíz (menos brillo, menos cables).</p>
          </div>
        </section>

        <section style={{ marginBottom: 40 }}>
          <H c={AMBER}>PARA QUE LA PIEZA REAL SE PAREZCA AL RENDER</H>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0', maxWidth: 980 }}>
            <li>Hoja y cuerpo en PLA gris oscuro; lijado suave, imprimación y gris metal (gunmetal). Pincel seco plateado en los cantos para el desgaste, y un lavado negro en las líneas grabadas.</li>
            <li>Filo de luz en PETG translúcido del color de la luz, sin pintar; lijado fino en la cara de afuera para difuminar los LED.</li>
            <li>Pistón en PLA plata o pintado cromo; las placas y la ranura del mango en el color de acento.</li>
            <li>Lo que todavía no está: calcomanías y textos pintados como los de la referencia, y un mango de TPU. Son los próximos pasos de la v1.2.</li>
          </ul>
        </section>

        <p style={{ fontSize: 11, lineHeight: 1.9, color: FAINT, maxWidth: 980 }}>
          Pieza de exhibición, no un arma. Diseño original de NeoProxy a partir del lenguaje de una referencia. <Link href="/arsenal/espadas" style={{ color: AMBER }}>← Volver al arsenal</Link>
        </p>
      </div>
    </div>
  )
}
