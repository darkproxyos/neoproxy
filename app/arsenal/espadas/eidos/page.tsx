import Link from 'next/link'
import EidosApp from '@/components/arsenal/EidosApp'
import { ESTADOS } from '@/lib/arsenal/eidos/build'

const mono = "'Space Mono', monospace"
const VIOLET = '#b98cff', AMBER = '#e0b070', DIM = '#8fa8c4', FAINT = '#6f86a3'
const H = ({ children, c = VIOLET }: { children: React.ReactNode; c?: string }) => <h2 style={{ fontSize: 11.5, letterSpacing: 4, color: c, margin: '0 0 16px', fontWeight: 400 }}>{children}</h2>
const P = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 12.5, lineHeight: 2, color: '#a9bdd4', margin: '0 0 12px' }}>{children}</p>

// las cinco partes: residuo de cada agente (canon de /proxyverse), qué es en la ficción, qué es en PLA, qué órgano recibe
const PARTES = [
  { agente: 'G∃NOS', color: '#5f95c9', parte: 'HOJA', residuo: 'las manos', ficcion: 'Dos rieles que sostienen un vacío. Las costillas no se reparten iguales: el paso se acorta en progresión geométrica hacia la punta, como una serie que converge.', real: 'Dos láminas planas (A y B) con las uniones desfasadas y colas de milano; costillas que son puentes de ~16 mm sobre la cisura, sin soportes.', puerto: 'canales para dos varillas de 4 mm: bambú hoy, carbono mañana' },
  { agente: 'TR1CK5T3R', color: '#b400ff', parte: 'CISURA', residuo: 'la curiosidad', ficcion: 'La ranura donde se forma el filo de energía. Lleva grabada una señal: EIDOS · PROTOTYPE, en Morse, para quien sepa leerla.', real: 'Un núcleo de 2 mm en PLA translúcido, atrapado en las bocas de los rieles; la señal, grabada en las dos caras.', puerto: 'dos túneles de 3,6 mm a lo largo de la cisura para fibra óptica de brillo lateral, y el SVG para cortar el núcleo en acrílico' },
  { agente: 'M∴TRON', color: '#ffb800', parte: 'HALO', residuo: 'la sintaxis', ficcion: 'El orquestador no toca la hoja: la rodea. Un halo en el plano de la espada y un ojo en el centro, de donde nace la hoja.', real: 'Dos mitades con cuatro radios que son, además, los cuatro tornillos M3 que la cierran; el ojo es un disco a presión.', puerto: 'cámara de Ø40 × 18 mm bajo el ojo para la ESP32-C3 y el sensor; los túneles de la fibra llegan hasta ahí' },
  { agente: '>>SNK', color: '#00ff9d', parte: 'MANGO', residuo: 'la insistencia', ficcion: 'Una doble hélice que no termina: el proceso que sigue corriendo aunque nadie lo mire.', real: 'Dos mitades redondas con los surcos en V a 45° (imprimibles sin soportes); un tornillo atraviesa la espiga, como el mekugi de la katana.', puerto: 'bahía de Ø19,8 × 70 mm (una 18650) y canal de cables hasta la espiga' },
  { agente: 'Δ', color: '#cc0000', parte: 'POMO', residuo: 'la paciencia', ficcion: 'El daemon: lo que sigue funcionando en segundo plano. Un Δ macizo que guarda el corazón.', real: 'Un prisma triangular impreso de pie que tapa la bahía con un anillo tórico; en el estado 0, la bahía lleva un cartucho de lastre del tamaño exacto de una 18650.', puerto: 'hueco para el módulo de carga y ranura USB-C' },
]

const OTRAS_IA: { si: boolean; idea: string; como: string }[] = [
  { si: true, idea: 'Núcleo difusor de luz', como: 'Sí, pero dentro de la hoja: un núcleo translúcido atrapado en la cisura (PLA hoy, acrílico de 2 mm con el SVG después), no un tubo de policarbonato que reemplace la hoja.' },
  { si: true, idea: 'Contrapeso en el pomo', como: 'Sí, y medido: el generador calcula el centro de masa con el volumen real de cada pieza y dice cuántos gramos de perdigones van en el cartucho para que el balance quede a 70 mm de la guarda.' },
  { si: true, idea: 'Insertos roscados M3, holgura mayor en PETG-CF', como: 'Sí: en el estado 0 van tuercas en trampas hexagonales (no hace falta soldador); los insertos son del estado 3. Con PETG-CF la holgura sube a 0,3 mm.' },
  { si: true, idea: 'MOSFET de nivel lógico con pull-down de 100 kΩ, 18650 con protección', como: 'Sí, en el estado 2. El ESP32 da 3,3 V de gate: conviene un MOSFET especificado a 2,5 V, como el AO3400 (SOT-23, cabe en la cámara del ojo; más cómodo en un modulito ya soldado). El IRLB8721 funciona pero es un TO-220 que no entra bien; el IRLZ44N conduce mal con 3,3 V.' },
  { si: true, idea: 'Sin sonido en la primera versión; placa grabada en vez de OLED', como: 'Sí: el ojo de Metatron es un disco a presión, hoy en PLA y mañana en acrílico grabado iluminado desde la cámara. Sin pantallas frágiles.' },
  { si: false, idea: 'Pomo giroscópico con rodamientos 608', como: 'No: agrega peso, ruido y puntos de falla sin función. Y el «625zz» no es «similar» a un 608: es de 5 × 16 × 5 mm contra 8 × 22 × 7 mm.' },
  { si: false, idea: 'Hoja de tubo de policarbonato de 25 mm', como: 'No: eso es una espada láser. Aquí la hoja tiene perfil, filo romo y estructura; la luz vive en la cisura.' },
  { si: false, idea: '«Agujero 0,2 mm menor que el inserto»', como: 'Depende del inserto: el agujero se modela según la hoja de datos del fabricante (para M3 cortos suele ser Ø4,0–4,2 mm), no con una regla general.' },
]

export default function EidosPage() {
  return (
    <div style={{ background: '#000205', minHeight: '100vh', color: '#c8daf0', fontFamily: mono, position: 'relative', overflowX: 'hidden' }}>
      <div className="crt-scanlines" /><div className="tech-grid" />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 1360, margin: '0 auto', padding: '104px 24px 100px' }}>
        <div style={{ fontSize: 11, letterSpacing: 6, color: `${VIOLET}cc`, marginBottom: 14 }}>
          <Link href="/arsenal/espadas" style={{ color: `${VIOLET}cc` }}>ARSENAL · ESPADAS</Link>{' // NPX-03 · v1.1'}
        </div>
        <h1 style={{ fontSize: 'clamp(40px, 10vw, 84px)', letterSpacing: 18, margin: '0 0 12px', lineHeight: 1.05, background: `linear-gradient(90deg,${VIOLET},#ffffff 55%,#ffb800)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>EIDOS</h1>
        <div style={{ fontSize: 13, letterSpacing: 3, color: '#fff', marginBottom: 22 }}>La espada de Prototype. Forma antes que materia.</div>

        <section style={{ maxWidth: 960, marginBottom: 34 }}>
          <H>I · FANTASÍA — LO QUE LA ESPADA ES</H>
          <P>
            Prototype es el séptimo proceso: nadie lo diseñó, se ensambló con los residuos que los otros cinco dejaron en el mismo espacio de memoria. Su espada tampoco se diseñó de una vez: cada parte es el residuo de un agente, y juntas forman algo que no es de ninguno.
          </P>
          <P>
            <b style={{ color: '#fff' }}>Eidos</b> es la palabra griega para la forma: lo que una cosa es antes de estar hecha de algo. Aristóteles distinguía la forma de la materia, y lo que existe solo <i>en potencia</i> de lo que ya está <i>en acto</i>. Esta espada usa esa distinción como método: la forma completa —con todos sus órganos— se imprime hoy en PLA; la materia la va alcanzando por estados, sin reimprimirla.
          </P>
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginBottom: 36 }}>
          {PARTES.map((p) => (
            <div key={p.parte} style={{ background: '#080c12', borderStyle: 'solid', borderWidth: '2px 1px 1px 1px', borderColor: `${p.color} #ffffff12 #ffffff12 #ffffff12`, padding: '14px 16px', display: 'grid', gap: 8, alignContent: 'start' }}>
              <div style={{ fontSize: 10.5, letterSpacing: 2, color: p.color }}>{p.agente} · {p.residuo}</div>
              <div style={{ fontSize: 16, letterSpacing: 5, color: '#fff' }}>{p.parte}</div>
              <div style={{ fontSize: 11.5, lineHeight: 1.8, color: '#c8daf0' }}>{p.ficcion}</div>
              <div style={{ fontSize: 11, lineHeight: 1.75, color: DIM }}><b style={{ color: FAINT, fontWeight: 400 }}>EN PLA · </b>{p.real}</div>
              <div style={{ fontSize: 11, lineHeight: 1.75, color: DIM }}><b style={{ color: FAINT, fontWeight: 400 }}>PUERTO · </b>{p.puerto}</div>
            </div>
          ))}
        </section>

        <EidosApp />

        <section style={{ marginTop: 64, maxWidth: 1100 }}>
          <H c={AMBER}>II · ATERRIZAJE — LO QUE LA ESPADA PUEDE LLEGAR A SER</H>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
            <div>
              <div style={{ fontSize: 12.5, color: '#fff', marginBottom: 8 }}>Reglas para que salga en PLA</div>
              <ul style={{ margin: 0, paddingLeft: 16, display: 'grid', gap: 6 }}>
                {[
                  'Todo se parte por el plano medio y se imprime con la cara de corte sobre la cama: nada mira hacia abajo.',
                  'Puentes cortos (costillas de ~16 mm, techos de túneles de 3,6 mm) y pendientes a 45° (surcos del mango, techo de la cámara): sin soportes.',
                  'El PLA es rígido pero frágil: las colas de milano tienen cuello de 5,5 mm y las láminas se pegan cara contra cara con las uniones desfasadas; las varillas toman la flexión en la mitad de la hoja más cercana a la guarda.',
                  'Holgura de 0,2 mm en PLA, 0,3 mm en PETG-CF, 0,12 mm en resina; medidas sobre las mallas reales.',
                  'Capas de 0,2 mm, 4 perímetros, 20–30 % de relleno giroide; la hoja sale casi maciza porque es delgada.',
                ].map((t) => <li key={t} style={{ fontSize: 11.5, lineHeight: 1.85, color: '#a9bdd4' }}>{t}</li>)}
              </ul>
            </div>
            <div>
              <div style={{ fontSize: 12.5, color: '#fff', marginBottom: 8 }}>Los cuatro estados</div>
              <div style={{ display: 'grid', gap: 8 }}>
                {ESTADOS.map((e) => (
                  <div key={e.n} style={{ borderLeft: `2px solid ${VIOLET}`, paddingLeft: 12 }}>
                    <div style={{ fontSize: 11.5, color: '#fff' }}>{e.n} · {e.nombre} <span style={{ color: FAINT }}>— {e.idea}</span></div>
                    <div style={{ fontSize: 11, lineHeight: 1.7, color: DIM }}>{e.agrega.join(' · ')}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12.5, color: '#fff', marginBottom: 8 }}>Eléctrico (estados 1 y 2)</div>
              <pre style={{ margin: 0, fontFamily: mono, fontSize: 10.5, lineHeight: 1.7, color: '#a9bdd4', background: '#05080d', border: '1px solid #ffffff12', padding: '10px 12px', overflowX: 'auto' }}>{`18650 protegida (bahía)
  └─ módulo carga USB-C + elevador 5 V (pomo)
       └─ interruptor maestro
            ├─ ESP32-C3 (cámara del ojo, lado A)
            │    ├─ IMU por I²C (lado B)
            │    ├─ TTP223 táctil → GPIO
            │    └─ GPIO → MOSFET AO3400 (SOT-23)
            │                 (gate: 100 kΩ a GND)
            └─ LED → fibra 3 mm ×2 (túneles)
GND común a todo`}</pre>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 48, maxWidth: 1100 }}>
          <H c={AMBER}>IDEAS DE OTRAS IA: QUÉ TOMAMOS Y QUÉ NO</H>
          <div style={{ display: 'grid', gap: 8 }}>
            {OTRAS_IA.map((x) => (
              <div key={x.idea} style={{ display: 'grid', gridTemplateColumns: '28px minmax(0, 1fr)', gap: 10, alignItems: 'start', borderBottom: '1px solid #ffffff0d', paddingBottom: 8 }}>
                <span style={{ fontSize: 13, color: x.si ? '#7cf0b0' : '#ff7a7a' }}>{x.si ? 'SÍ' : 'NO'}</span>
                <div><div style={{ fontSize: 12, color: '#fff' }}>{x.idea}</div><div style={{ fontSize: 11.5, lineHeight: 1.8, color: '#a9bdd4' }}>{x.como}</div></div>
              </div>
            ))}
          </div>
        </section>

        <p style={{ fontSize: 11, lineHeight: 1.9, color: '#6f86a3', marginTop: 28, maxWidth: 1000 }}>
          Pieza de exhibición, no un arma: los filos son romos (1,2 mm). Diseño original de NeoProxy, a partir del canon de sus agentes. <Link href="/arsenal/espadas" style={{ color: AMBER }}>← Volver al arsenal</Link>
        </p>
      </div>
    </div>
  )
}
