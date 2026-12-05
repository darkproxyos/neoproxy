import Link from 'next/link'
import VigiaApp from '@/components/arsenal/VigiaApp'

const mono = "'Space Mono', monospace"
const RED = '#ff3b3b', AMBER = '#e0b070', DIM = '#8fa8c4', FAINT = '#6f86a3', GREEN = '#7cf0b0'
const WA = 'https://wa.me/56993550010?text=' + encodeURIComponent('Hola, quiero la máscara NPX-M13 VIGÍA (o una edición de agente) impresa. ¿Me cotizas?')
const H = ({ children, c = RED }: { children: React.ReactNode; c?: string }) => <h2 style={{ fontSize: 11.5, letterSpacing: 4, color: c, margin: '0 0 16px', fontWeight: 400 }}>{children}</h2>
const P = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 13, lineHeight: 2, color: '#c8daf0', margin: '0 0 14px', maxWidth: 980 }}>{children}</p>
const th: React.CSSProperties = { textAlign: 'left', padding: '10px 12px', color: AMBER, fontWeight: 400, letterSpacing: 1.5, borderBottom: '1px solid #ffffff1a', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '10px 12px', borderBottom: '1px solid #ffffff0d', verticalAlign: 'top', lineHeight: 1.75 }

const FICHA: [string, string][] = [
  ['Pieza', 'Una sola pieza de la frente al mentón, con los ojos abiertos dentro; 13 insertos aparte en otro color'],
  ['Medidas', '174 × 113 × 201 mm (ancho × fondo × alto) con el sensor; cabe en camas de 220 mm o más. La edición Snake mide 220 mm de ancho por la capucha'],
  ['Material', '298 cm³ de pieza (unos 370 g de PLA maciza; menos con relleno parcial), 1,5 cm³ de insertos y 3,4 cm³ de lentes'],
  ['Ceja', 'Dos mitades con una junta central de 2,4 mm, cada una con su propio marco rebajado y sus propias caras: vuelve la ceja de M10, que en M12 era una placa corrida'],
  ['Pared y holgura', 'Pared de 3,4 mm; 3,6 mm de aire mínimo entre la cara y la máscara, medidos sobre la malla'],
  ['Ojos', 'Ventana angular con un escalón interior de 1,6 mm para pegar una mica de PET o acrílico de 0,5 a 1 mm'],
  ['Luz', 'Canal interior de 5 mm sobre cada ojo para una tira LED'],
  ['Respirador', 'Perforación pasante en tresbolillo, branquias inclinadas pasantes y dos filtros con disco insertable'],
  ['Correas', 'Dos hebillas en relieve por lado; ranura de 18 × 6,4 mm (elástico o cinta de hasta 16 mm)'],
  ['Malla', 'Dual contouring a 0,3 mm: cantos rectos y caras planas. 913 mil triángulos, un solo cuerpo cerrado, sin aristas dobles'],
  ['Juntas', 'Todas las juntas entre placas de frente miden 2,4 mm, también la del centro de la ceja: cada placa crece hasta su vecina y la junta se corta por la mitad'],
  ['Marcas', 'NPX en la frente, VIGIA en la ceja, M13 y 07 en la mandíbula, grabadas 0,5 a 0,6 mm con una tipografía de trazos propia'],
  ['Sensor', 'Cápsula asimétrica en la sien derecha: aletas, brida con dos tornillos y lente roja aparte (para LED)'],
  ['Acabado', 'Chaflán de 1,1 mm en el canto de cada placa y de 0,4 mm en ranuras, insertos y perforaciones (avellanadas); tornillos Allen de 4,6 mm en relieve'],
]

const CICLOS: [string, string, string][] = [
  ['M1–M3', 'Esculpido por campos de distancia, tallado facetado, casco y faz en dos piezas.', 'La forma funciona, pero el facetado se ve como un modelo de pocos polígonos.'],
  ['M4–M5', 'Paneles automáticos (Voronoi sobre la superficie), juntas, escalones y chaflanes reales.', 'Mejor lectura, pero todas las placas se parecen: un caparazón de tortuga.'],
  ['M6', 'Silueta desde tres vistas y placas superpuestas en teja.', 'Empeoró la silueta. Se descartó.'],
  ['M7', 'Placas dibujadas una por una, como en una armadura hard surface hecha a mano.', 'El primer salto real: pocas placas grandes, gruesas y con intención.'],
  ['M8', 'Una sola pieza con los ojos dentro; respirador perforado, branquias, crítico de cobertura.', 'Se lee como una máscara de diseño, no como un casco.'],
  ['M9', 'Filtros redondos, mangueras corrugadas, marco de antiparras y canal LED.', 'El detalle funcional que pedían los costados.'],
  ['M10', 'Paneles con escalón interior, muescas, hebillas en relieve, esquema bicolor y plantilla de mica.', 'Lista para pintar, pero de cerca los cantos ondulaban y algunas placas se ablandaban.'],
  ['M11', 'Malla por dual contouring a 0,3 mm, placas facetadas (de 1 a 3 caras planas), chaflanes en todo detalle, tornillos Allen, filtro moleteado, sin costura central; cada detalle se apoya sobre su placa real.', 'Cantos vivos de cerca y al imprimir, pero las juntas entre placas iban de 2 a más de 10 mm.'],
  ['M12', 'Juntas parejas de 2,4 mm, sin muescas sueltas, marcas grabadas (NPX, VIGIA, M12), sensor asimétrico con lente roja, acentos rojos en el eje y lentes de ojo aparte.', 'Se lee como equipo terminado, pero la ceja corrida perdió la expresión de M10.'],
  ['M13', 'La ceja vuelve a ser dos mitades con su propio marco. La máscara pasa a ser un chasis: cada agente cambia silueta, ojos, boca, sien, superficie y color sin tocar el ajuste a la cara.', 'Esta versión, y tres ediciones de agente: Snake, G∃NOS y TR1CK5T3R.'],
]

const PROCESO: [string, string][] = [
  ['Forma base', 'Una cabeza de referencia hecha de volúmenes simples. Sobre ella se modela la forma de la máscara con 3 mm de aire y 3,4 mm de pared.'],
  ['Placas facetadas', 'Cada placa se dibuja como un polígono en una vista (frente o lado) y se proyecta sobre la forma. Su tapa no es un solo plano: se agrupan las normales de la superficie y salen de 1 a 3 caras planas, unidas en cumbrera o en valle según lo que mejor siga la cara. Lleva su propio grosor, de 1,8 a 3,6 mm, y un chaflán de 1,1 mm. La base queda 1,8 mm hundida: las juntas son sombras de verdad.'],
  ['Detalle anclado', 'Insertos, tornillos, ranuras, perforaciones y branquias se ubican con las coordenadas de la vista y se apoyan lanzando un rayo contra la placa real (con su escalón), orientados según la cara que tocan. Ninguno queda en el aire ni enterrado.'],
  ['Módulos', 'Filtro, manguera, hebillas y marco de los ojos son piezas paramétricas que se suman al final. La manguera sigue la superficie por cuatro puntos guía.'],
  ['Variantes de agente', 'Cada agente es un módulo aparte que actúa sobre el chasis ya armado: cambia insertos, graba patrones siguiendo la superficie (escamas, circuitos, la regla), suma o quita módulos (capucha, visor, engranajes, dado, naipe), tapa un ojo y abre otro, y corre franjas enteras. Nada entra en la holgura de la cara.'],
  ['Malla y verificación', 'Todo se calcula como campo de distancia a 0,3 mm y se malla por dual contouring: cada vértice va donde se cortan los planos del campo, así los cantos salen rectos. Se simplifica sin dar vuelta triángulos ni abrir la malla, y se comprueba que sea un solo cuerpo cerrado, con la holgura real medida y los dientes de sierra contados (0,27 % del área contra 2,47 % en M10).'],
]

const AGENTES: { id: string; nombre: string; rol: string; color: string; rasgos: string; pieza: string }[] = [
  { id: 'snake', nombre: 'SNAKE', rol: 'RUNTIME // SOBREVIVE', color: '#00ff9d', rasgos: 'Capucha de cobra a los costados; placas arrancadas en la frente con piel nueva de escama chica (muda); ojos de reptil con pupila vertical; tres fosetas térmicas a cada lado de la nariz; visor nocturno doble plegado; colmillos color hueso; serpiente en el mentón; escamas en los rebajes; marcas >>SNK y 12%.', pieza: '316 cm³ · 220 mm de ancho · 3,6 mm de aire' },
  { id: 'genos', nombre: 'G∃NOS', rol: 'GEOMETRÍA // FABRICACIÓN', color: '#5f95c9', rasgos: 'Ojo protésico: barril redondo con anillo de luz y retícula de hexagrama; cubo de Metatrón grabado en la frente; boca con cinco vástagos de pistón y abrazaderas; engranajes de 14 dientes y cables en lugar de filtros; pistas de circuito desde el ojo; del lado humano, una regla grabada y un solo inserto color hueso: el 0,01 % que queda.', pieza: '290 cm³ · 3,0 mm de aire' },
  { id: 'trickster', nombre: 'TR1CK5T3R', rol: 'EXPLORACIÓN // ROMPE', color: '#b400ff', rasgos: 'Un ojo angular con lente verde y otro en rombo de diamante con lente violeta; cinco franjas corridas hacia afuera como un cuadro mal decodificado; grieta grabada de la frente a la quijada; dado en la sien; naipe con un ? en una pinza; boca de agujeros al azar; palos de naipe como insertos; marcas TR1CK5T3R y ??.', pieza: '300 cm³ · 3,0 mm de aire' },
]
const AGENTES_JSON: [string, string][] = [['VIGÍA', 'npx-m13-vigia.json'], ['SNAKE', 'npx-m13-snake.json'], ['G∃NOS', 'npx-m13-genos.json'], ['TR1CK5T3R', 'npx-m13-trickster.json']]

export default function VigiaPage() {
  return (
    <div style={{ background: '#000205', minHeight: '100vh', color: '#c8daf0', fontFamily: mono, position: 'relative', overflowX: 'hidden' }}>
      <div className="crt-scanlines" /><div className="tech-grid" />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 1360, margin: '0 auto', padding: '104px 20px 100px' }}>
        <div style={{ fontSize: 11, letterSpacing: 6, color: `${RED}cc`, marginBottom: 14 }}>
          <Link href="/arsenal/espadas" style={{ color: `${RED}cc` }}>ARSENAL</Link>{' // MÁSCARAS // NPX-M13 · v1.3'}
        </div>
        <h1 style={{ fontSize: 'clamp(40px, 10vw, 84px)', letterSpacing: 18, margin: '0 0 12px', lineHeight: 1.05, background: `linear-gradient(90deg,#ffffff,#c9ccd2 55%,${RED})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>VIGÍA</h1>
        <div style={{ fontSize: 13, letterSpacing: 3, color: '#fff', marginBottom: 22 }}>Máscara táctica de placas · una sola pieza, de la frente al mentón · tres ediciones de agente</div>
        <P>
          Una máscara de cara completa armada con placas gruesas y facetadas sobre una base hundida, con ceja en V, ojos angulares con mica, respirador perforado, filtros redondos con disco insertable y mangueras corrugadas. <b style={{ color: '#fff' }}>Se imprime en una sola pieza y los insertos van aparte en otro color.</b> En blanco y negro, las placas se pintan claras y la base oscura.
        </P>
        <p style={{ fontSize: 11.5, lineHeight: 1.9, color: FAINT, margin: '0 0 34px', maxWidth: 980 }}>
          Nació de un conjunto de referencias de máscaras cyberpunk y tácticas. No se copió ninguna: se tomó su lenguaje (placas en capas, ceja en V, respirador perforado, insertos de color) y se construyó desde cero en trece ciclos. Pieza de exhibición y cosplay: no protege ni filtra.
        </p>

        <section style={{ marginBottom: 40 }}>
          <VigiaApp />
        </section>

        <section style={{ marginBottom: 44 }}>
          <H c={AMBER}>FICHA</H>
          <div style={{ overflowX: 'auto', border: '1px solid #ffffff14' }}>
            <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 11.5 }}>
              <tbody>{FICHA.map(([k, v]) => <tr key={k}><td style={{ ...td, color: AMBER, whiteSpace: 'nowrap', width: 170 }}>{k}</td><td style={td}>{v}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section style={{ marginBottom: 44 }}>
          <H c={GREEN}>TRES EDICIONES DE AGENTE</H>
          <P>Sobre el mismo chasis, cada agente del Proxyverso cambia su silueta, sus ojos, su boca, la sien, la superficie y el color, sin tocar el ajuste a la cara. Se eligen arriba, en el visor.</P>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
            {AGENTES.map((a) => (
              <div key={a.id} style={{ background: '#080c12', border: '1px solid #ffffff12', borderTop: `2px solid ${a.color}`, padding: '14px 16px' }}>
                <div style={{ fontSize: 13, letterSpacing: 3, color: a.color, marginBottom: 4 }}>VIGÍA · {a.nombre}</div>
                <div style={{ fontSize: 10.5, letterSpacing: 2, color: FAINT, marginBottom: 10 }}>{a.rol}</div>
                <div style={{ fontSize: 12, lineHeight: 1.85, marginBottom: 10 }}>{a.rasgos}</div>
                <div style={{ fontSize: 11, color: DIM, marginBottom: 8 }}>{a.pieza}</div>
                <Link href={`/proxyverse/${a.id}`} style={{ fontSize: 11, letterSpacing: 1.5, color: a.color }}>PERFIL DEL AGENTE ▸</Link>
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginBottom: 44 }}>
          <H>TRECE CICLOS HASTA LA VIGÍA</H>
          <div style={{ overflowX: 'auto', border: '1px solid #ffffff14' }}>
            <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse', fontSize: 11.5 }}>
              <thead><tr><th style={th}>VERSIÓN</th><th style={th}>QUÉ SE PROBÓ</th><th style={th}>QUÉ QUEDÓ</th></tr></thead>
              <tbody>{CICLOS.map(([v, a, b]) => <tr key={v}><td style={{ ...td, color: v === 'M13' ? GREEN : '#fff', whiteSpace: 'nowrap' }}>{v}</td><td style={td}>{a}</td><td style={{ ...td, color: DIM }}>{b}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section style={{ marginBottom: 44 }}>
          <H c={AMBER}>CÓMO SE HACE</H>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
            {PROCESO.map(([t, x], i) => (
              <div key={t} style={{ background: '#080c12', border: '1px solid #ffffff12', padding: '14px 16px' }}>
                <div style={{ fontSize: 11, letterSpacing: 2.5, color: RED, marginBottom: 8 }}>{i + 1} · {t.toUpperCase()}</div>
                <div style={{ fontSize: 12, lineHeight: 1.85 }}>{x}</div>
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginBottom: 44 }}>
          <H c={GREEN}>ARCHIVOS Y PEDIDOS</H>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <a className="press" href={WA} target="_blank" rel="noopener noreferrer" style={{ padding: '12px 16px', border: `1px solid ${GREEN}`, color: GREEN, textDecoration: 'none', fontSize: 12, letterSpacing: 1.5 }}>PEDIR LA MÁSCARA IMPRESA O EL STL ▸</a>
            <a className="press" href="/arsenal/npx-m13/npx-m13-mica-ojos.svg" download style={{ padding: '12px 16px', border: '1px solid #ffffff33', color: '#c8daf0', textDecoration: 'none', fontSize: 12, letterSpacing: 1.5 }}>PLANTILLA DE MICA (SVG 1:1)</a>
            {AGENTES_JSON.map(([n, f]) => <a key={f} className="press" href={`/arsenal/npx-m13/${f}`} download style={{ padding: '12px 16px', border: '1px solid #ffffff33', color: '#c8daf0', textDecoration: 'none', fontSize: 12, letterSpacing: 1.5 }}>FICHA {n} (JSON)</a>)}
          </div>
          <p style={{ fontSize: 11.5, lineHeight: 1.9, color: FAINT, margin: '14px 0 0', maxWidth: 980 }}>
            La plantilla de mica es el contorno de los ojos visto de frente, con 1,4 mm de margen para apoyar en el escalón; se corta y se ajusta al calce porque el borde real es curvo. La ficha JSON guarda los parámetros de la pieza: placas, ojos, canal LED, filtro, manguera y hebillas. Las micas de Snake y TR1CK5T3R siguen esta plantilla en el ojo angular; el ojo protésico de G∃NOS y el rombo de TR1CK5T3R llevan lente impresa. Cada edición de agente tiene su propia ficha, con los parámetros de sus módulos. La orientación de impresión y los soportes se definen con la impresión de prueba (VIGÍA 1.4).
          </p>
        </section>
      </div>
    </div>
  )
}
