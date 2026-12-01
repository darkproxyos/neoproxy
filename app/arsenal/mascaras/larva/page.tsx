import Link from 'next/link'
import LarvaApp from '@/components/arsenal/LarvaApp'

const mono = "'Space Mono', monospace"
const RED = '#ff3b3b', AMBER = '#e0b070', DIM = '#8fa8c4', FAINT = '#6f86a3', GREEN = '#7cf0b0'
const H = ({ children, c = RED }: { children: React.ReactNode; c?: string }) => <h2 style={{ fontSize: 11.5, letterSpacing: 4, color: c, margin: '0 0 16px', fontWeight: 400 }}>{children}</h2>
const P = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 13, lineHeight: 2, color: '#c8daf0', margin: '0 0 14px', maxWidth: 980 }}>{children}</p>

// el protocolo: cada capa es un campo de distancia; se mallan juntas con dual contouring
const CAPAS: [string, string, string][] = [
  ['1 · Volumen', 'Un casco facetado: la envolvente convexa de puntos tomados de tu cara (frente, ceja, pómulo, mandíbula, mentón) y un hocico que avanza sobre la boca.', 'Arriba, abajo y atrás el casco sigue recto: los cortes no dejan techos ni pisos colgando. Donde la envolvente pasaría cerca de la piel, crece sola.'],
  ['2 · Cáscara', 'El volumen se ahueca con 2,6 mm de pared constante.', 'Pesa unos 160 g y la cara queda adentro con aire: nariz, labios y ojos con al menos 6 mm.'],
  ['3 · Relieves', 'Ceño en V sobre los ojos, cresta y placas de la frente, pómulos y mentón, quilla sobre la nariz, orejeras con cuatro tornillos, cabezas hexagonales.', 'Biseles de 32° hacia la cáscara: ningún borde cuelga al imprimir de pie.'],
  ['4 · Recortes', 'Cuencas de los ojos con piso plano, ranuras de los ojos, dientes en el hocico, ventilaciones en las sienes, los flancos y la mandíbula, ranuras de correas.', 'Las ventilaciones se cortan perpendiculares a su cara y sólo en el espesor de su pared; las ranuras de las correas terminan en punta.'],
  ['5 · Acentos', 'Insertos aparte (el Δ de D en la frente, los pómulos, el hocico, el mentón) y dos micas planas.', 'Se imprimen planos en otro color y entran en bolsillos con paredes a 45° y holgura de deslizar.'],
]

// las referencias leídas como lenguaje de diseño (no se copia ninguna)
const RASGOS: [string, string][] = [
  ['Superficies facetadas, pocas caras grandes', 'El casco es literalmente un poliedro: cada cara es un plano y cada canto es vivo.'],
  ['Placas en capas con biseles; la base asoma en las juntas', 'Placas en relieve sobre la cáscara; en el visor, en otro tono: es la guía para pintar.'],
  ['Ceño y mirada agresivos', 'Ceño en V que cae sobre la quilla; ranuras de ojos en cuña, más altas hacia la sien.'],
  ['Hocico con rejilla', 'Seis dientes verticales con la punta en V y ranuras inclinadas a 45° en los flancos.'],
  ['Insertos de color y tornillería a la vista', 'Insertos rojos (el color de D) en bolsillos; hexágonos y orejeras con tornillos.'],
]

const PROCESO: [string, string][] = [
  ['La cara manda', 'Antes de mallar, cada punto de la piel tiene que quedar a 8,6 mm de la envolvente; si no, se agrega un punto de control afuera, justo ahí. La máscara crece sólo donde hace falta.'],
  ['Cortes sin colgar', 'La envolvente convexa cierra la máscara por arriba, por abajo y por atrás con caras que, de pie, cuelgan. Se prolonga recta más allá de cada corte: después del corte quedan sólo paredes.'],
  ['Uniones francas', 'Si el hocico se apoyara casi paralelo al casco, la cáscara de la unión dejaría una aleta fina adentro (la comprobación de paredes la encontró). Ahora lo atraviesa con un ángulo franco.'],
  ['Micas planas de verdad', 'El piso de cada cuenca es un plano, y se corre hacia atrás hasta quedar 2 mm detrás del casco en todo el borde de la mica: por eso la mica es una placa plana que apoya entera.'],
  ['Puentes en paredes inclinadas', 'La comprobación de voladizos busca apoyo en 16 direcciones: un techo corto en una pared inclinada (la ranura de un ojo) es un puente, no un voladizo.'],
  ['Vista previa por la mitad', 'La máscara es simétrica: la vista previa malla la mitad derecha y la espeja. Al descargar se malla entera, a 0,4 mm.'],
]

export default function LarvaPage() {
  return (
    <div style={{ background: '#000205', minHeight: '100vh', color: '#c8daf0', fontFamily: mono, position: 'relative', overflowX: 'hidden' }}>
      <div className="crt-scanlines" /><div className="tech-grid" />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 1360, margin: '0 auto', padding: '104px 20px 100px' }}>
        <div style={{ fontSize: 11, letterSpacing: 6, color: `${RED}cc`, marginBottom: 14 }}>
          <Link href="/arsenal/espadas" style={{ color: `${RED}cc` }}>ARSENAL</Link>{' // MÁSCARAS // NPX-L1 · v1.0'}
        </div>
        <h1 style={{ fontSize: 'clamp(40px, 10vw, 84px)', letterSpacing: 18, margin: '0 0 12px', lineHeight: 1.05, background: `linear-gradient(90deg,${RED},#ffffff 55%,#9aa0a8)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>LARVA</h1>
        <div style={{ fontSize: 13, letterSpacing: 3, color: '#fff', marginBottom: 22 }}>La máscara de D. «No me invocaste. Yo ya estaba corriendo.»</div>
        <P>
          D es el daemon: el proceso que corre en segundo plano, sin cuerpo ni rostro. En latín, <i>larva</i> es la máscara y también el espectro. Es una máscara de cara completa, facetada como una armadura, que se genera a la medida de tu cara con tres medidas. <b style={{ color: '#fff' }}>Se imprime en una sola pieza, de pie y sin soportes</b>, y antes de descargarla se comprueba que entra, que se ve y que respira.
        </P>
        <p style={{ fontSize: 11.5, lineHeight: 1.9, color: FAINT, margin: '0 0 34px', maxWidth: 980 }}>
          Nació de un conjunto de referencias de máscaras cyberpunk. No se copió ninguna: se leyeron como un lenguaje de diseño (facetado, placas en capas, ceño, hocico con rejilla, insertos de color) y se construyó desde cero, con el mismo método de las espadas del arsenal. Pieza de exhibición: no protege ni filtra.
        </p>

        <section style={{ marginBottom: 36 }}>
          <LarvaApp />
        </section>

        <section style={{ marginBottom: 44 }}>
          <H c={AMBER}>EL PROTOCOLO · CINCO CAPAS</H>
          <div style={{ overflowX: 'auto', border: '1px solid #ffffff14' }}>
            <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse', fontSize: 11.5 }}>
              <thead><tr style={{ background: '#0b1018', color: FAINT, textAlign: 'left' }}>{['CAPA', 'QUÉ ES', 'CÓMO SE IMPRIME SIN SOPORTES'].map((h) => <th key={h} style={{ padding: '9px 10px', fontWeight: 400, letterSpacing: 1.4 }}>{h}</th>)}</tr></thead>
              <tbody>
                {CAPAS.map(([a, b, c]) => (
                  <tr key={a} style={{ borderTop: '1px solid #ffffff0d', verticalAlign: 'top' }}>
                    <td style={{ padding: '8px 10px', color: '#fff', width: '14%' }}>{a}</td>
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
            <H>DE LAS REFERENCIAS A LARVA</H>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0' }}>
              {RASGOS.map(([t, d]) => <li key={t}><b style={{ color: '#fff', fontWeight: 400 }}>{t}.</b> {d}</li>)}
            </ul>
          </div>
          <div>
            <H c={GREEN}>QUÉ MEJORÓ EN EL PROCESO</H>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0' }}>
              {PROCESO.map(([t, d]) => <li key={t}><b style={{ color: '#fff', fontWeight: 400 }}>{t}.</b> {d}</li>)}
            </ul>
          </div>
        </section>

        <section style={{ marginBottom: 40 }}>
          <H c={AMBER}>PARA QUE LA PIEZA REAL SE PAREZCA AL RENDER</H>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.85, color: '#c8daf0', maxWidth: 980 }}>
            <li>Imprime la cáscara en negro o gris oscuro mate, con 4 perímetros y capa de 0,2 mm. Lija las juntas y aplica imprimación.</li>
            <li>Enmascara las juntas y pinta las placas en relieve del segundo tono (gris acero o hueso); un lavado oscuro en los biseles los marca.</li>
            <li>Insertos en PLA rojo, sin pintar; micas en PETG translúcido rojo o acrílico ahumado de 1,5 mm (un LED rojo detrás de cada mica las enciende).</li>
            <li>Espuma de EVA en la frente, los pómulos y el mentón: el espesor de cada una está en la verificación.</li>
          </ul>
        </section>

        <p style={{ fontSize: 11, lineHeight: 1.9, color: FAINT, maxWidth: 980 }}>
          Pieza de exhibición, no un casco ni un respirador. Diseño original de NeoProxy. <Link href="/arsenal/espadas" style={{ color: AMBER }}>← Volver al arsenal</Link>
        </p>
      </div>
    </div>
  )
}
