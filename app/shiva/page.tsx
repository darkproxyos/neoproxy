import ShivaWired from '@/components/shiva/ShivaWired'

const mono = "'Space Mono', monospace"
const ROJO = '#ff5a4a', AZUL = '#9fc8ff'
const Item = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <div style={{ borderTop: `1px solid ${ROJO}33`, padding: '14px 0 4px' }}>
    <div style={{ fontSize: 11, letterSpacing: 3, color: `${ROJO}cc`, marginBottom: 6 }}>{t}</div>
    <p style={{ fontSize: 12.5, lineHeight: 1.95, color: '#c9b8b6', margin: 0 }}>{children}</p>
  </div>
)

export default function ShivaPage() {
  return (
    <div style={{ background: '#050001', minHeight: '100vh', color: '#e8d6d2', fontFamily: mono }}>
      <ShivaWired config={{ base: '/models/shiva/escenario', poster: '/models/shiva/escenario-poster.jpg' }} />
      <section style={{ maxWidth: 980, margin: '0 auto', padding: '56px 24px 100px' }}>
        <div style={{ fontSize: 11, letterSpacing: 6, color: `${AZUL}aa`, marginBottom: 12 }}>EL ESCENARIO · TODAVÍA VACÍO</div>
        <p style={{ fontSize: 13.5, lineHeight: 2, maxWidth: 820, margin: '0 0 28px' }}>
          Un Shiva de la Wired va a bailar acá. Todavía no llegó: el fuego ya arde, el río ya cae, sus atributos ya giran alrededor del lugar vacío.
          La danza que destruye para que algo nazca empieza con un tambor; tocalo y el escenario lo recuerda.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '6px 28px' }}>
          <Item t="EL ARCO DE FUEGO">El prabhamandala del Nataraja: un arco de cables trenzados (alma negra, tres hebras, una roja) con tríos de lenguas de fuego hacia afuera y llamitas hacia adentro. En la cima, una lámpara con forma de ojo bajo la llama mayor.</Item>
          <Item t="EL ALTAR">Tres gradas octogonales de piedra oscura con surcos de luz y trazas de circuito que laten hacia afuera; en el frente, el tripundra y el bindu. Arriba, un loto de dieciséis pétalos abiertos y el disco donde va a estar.</Item>
          <Item t="EL KAILASH">La montaña piramidal se ve por dentro del arco, con la nieve que apenas brilla y un cauce oscuro en su cara sur que se enciende cuando el tercer ojo se abre.</Item>
          <Item t="EL GANGES">Baja del emblema de la cima como datos —cifras y consonantes— sobre el disco vacío, y salpica. Arriba, en el cielo, el tercer ojo vertical espera cerrado.</Item>
          <Item t="LA WIRED">Un cielo rojo con estática, una luna creciente con líneas de barrido, postes de luz que cruzan un mar espejo hacia el horizonte y ceniza que cae.</Item>
          <Item t="LOS ATRIBUTOS">El damaru, el fuego, el tridente, la luna, la serpiente y la mala de 108 cuentas orbitan esperando a quien los lleve; giran más rápido cuando la danza junta energía.</Item>
        </div>
        <div style={{ marginTop: 34, fontSize: 11.5, lineHeight: 2, color: '#a08f8c' }}>
          Clic o Espacio: el damaru suena, el fuego crece y el mar ondula. Con la energía llena —o manteniendo apretado, o con la tecla O— se abre el tercer ojo.
          El botón de abajo enciende el sonido (una tanpura y el tambor, sintetizados en el navegador).
        </div>
      </section>
    </div>
  )
}
