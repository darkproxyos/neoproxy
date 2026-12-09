import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { agents, AGENT_IMAGES } from '@/components/proxyverse/agents'
import { entries } from '@/components/knowledge/entries'
import AgentChannel from '@/components/proxyverse/AgentChannel'
import Agent3DViewer, { type Agent3DConfig } from '@/components/proxyverse/Agent3DViewer'
import AgentFaceViewer, { type AgentFaceConfig } from '@/components/proxyverse/AgentFaceViewer'
import SnakeDomain, { type AgentDomainConfig } from '@/components/proxyverse/SnakeDomain'
import GenosTaller from '@/components/proxyverse/GenosTaller'
import PrototypeFragments from '@/components/proxyverse/PrototypeFragments'
import { db } from '@/src/db'
import { agentDiaryEntries } from '@/src/db/schema'
import { eq, desc } from 'drizzle-orm'

const mono = "'Space Mono', monospace"

// Modelo 3D por agente — si existe, el perfil muestra el visor en vivo
// (camina solo, animaciones al azar) en vez del retrato 2D. Mismo glTF que
// usa el juego de Trickster (public/models/trickster/trickzter.glb), con
// los nombres de AnimationGroup que ya trae ese rig de Mixamo. Agregar un
// agente nuevo acá es solo sumar su entrada con el modelo correspondiente —
// Agent3DViewer no necesita cambios.
const AGENT_MODELS: Record<string, Agent3DConfig> = {
  trickster: {
    path: '/models/trickster/',
    file: 'trickzter.glb',
    idleAnim: 'Idle',
    walkAnim: 'Run',
    actionAnims: ['FlyingKick', 'MagicAreaAttack'],
  },
}

// Rostro 3D en vivo — la máscara esculpida del agente (la misma de los STL de
// producción, aligerada para la web) con sus gestos: sigue al cursor, respira,
// frunce el ceño, ruge al tocarla. Tiene prioridad sobre el video y la imagen.
const AGENT_FACES: Record<string, AgentFaceConfig> = {
  d: { base: '/models/d/d8', poster: '/models/d/d8-poster.jpg', code: 'NPX-D8' },
}

// Expansión de dominio — el perfil entero como territorio del agente: la primera
// pantalla es su mundo en 3D (Snake: la selva digital donde la serpiente pasea e
// interactúa; Genos: su taller, donde se arma de miles de piezas colgado de los cables) y el resto
// del perfil sigue debajo. Reemplaza al retrato.
const AGENT_DOMAINS: Record<string, { config: AgentDomainConfig; Vista: typeof SnakeDomain }> = {
  snake: { config: { base: '/models/snake/dominio', poster: '/models/snake/dominio-poster.jpg' }, Vista: SnakeDomain },
  genos: { config: { base: '/models/genos/taller', poster: '/models/genos/taller-poster.jpg' }, Vista: GenosTaller },
}

// Retrato animado por agente — generado a partir del retrato canónico 2D
// (public/canon/*-v1.{png,jpg}), no reemplaza el canon, lo anima. Si un
// agente no tiene entrada acá, el perfil sigue usando la imagen estática.
const AGENT_VIDEOS: Record<string, string> = {
  metatron: '/canon/metatron-v1.mp4',
}

// Dónde se puede PROBAR en vivo, no solo leer, cada entrada de /knowledge
// que tiene relatedAgent — no todas tienen una (hay varias puramente
// conceptuales, como Bateson o Nietzsche, sin algoritmo que correr en
// ningún lado del sitio), y eso está bien: mejor un link de menos que uno
// inventado hacia una página que no usa de verdad esa idea.
const ENTRY_LIVE_LOCATIONS: Record<string, { label: string; href: string }[]> = {
  'runions-lane-prusinkiewicz': [
    { label: 'WORKBENCH', href: '/experimental/workbench' },
    { label: 'EVOLUCIÓN', href: '/experimental/evolucion' },
    { label: 'PROXYGENESIS', href: '/lab/proxygenesis' },
  ],
  raup: [
    { label: 'WORKBENCH', href: '/experimental/workbench' },
    { label: 'PROXYGENESIS', href: '/lab/proxygenesis' },
  ],
  reynolds: [{ label: 'ENJAMBRE', href: '/experimental/enjambre' }],
  dawkins: [{ label: 'EVOLUCIÓN', href: '/experimental/evolucion' }],
  holland: [{ label: 'EVOLUCIÓN', href: '/experimental/evolucion' }],
  alsing: [{ label: 'EVOLUCIÓN', href: '/experimental/evolucion' }],
  tononi: [{ label: 'DIALÉCTICA', href: '/experimental/dialectica' }],
  descartes: [{ label: 'DIALÉCTICA', href: '/experimental/dialectica' }],
  spinoza: [{ label: 'DIALÉCTICA', href: '/experimental/dialectica' }],
  haraway: [{ label: 'DIALÉCTICA', href: '/experimental/dialectica' }],
}

export function generateStaticParams() {
  return agents.map(a => ({ id: a.id }))
}

// Esta página es SSG (generateStaticParams) — sin esto, el HTML prerenderizado
// en el deploy nunca se enteraría de entradas nuevas de BITÁCORA (las
// escribe el cron de app/api/cron/agent-dreams, después del deploy). Esa
// route además llama a revalidatePath por cada agente apenas escribe, así
// que esto es el respaldo — para cuando algo más (un voto a Grietas, etc.)
// cambió algo en la página sin pasar por esa route.
export const revalidate = 3600

export default async function AgentProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const agent = agents.find(a => a.id === id)
  if (!agent) notFound()

  const image = AGENT_IMAGES[agent.id]
  const model3d = AGENT_MODELS[agent.id]
  const face3d = AGENT_FACES[agent.id]
  const domain = AGENT_DOMAINS[agent.id]
  const video = AGENT_VIDEOS[agent.id]
  const others = agents.filter(a => a.id !== agent.id)
  const relatedEntries = entries.filter(e => e.relatedAgent === agent.id)

  // darkproxy no tiene diario — no es un proceso de kernel, es el root. Si
  // la base no responde (sin credenciales Turso, por ejemplo) el perfil
  // sigue renderizando igual, sin esta sección.
  let diaryEntries: { dateKey: string; entry: string }[] = []
  if (agent.id !== 'darkproxy') {
    try {
      diaryEntries = await db.select({ dateKey: agentDiaryEntries.dateKey, entry: agentDiaryEntries.entry })
        .from(agentDiaryEntries)
        .where(eq(agentDiaryEntries.agentId, agent.id))
        .orderBy(desc(agentDiaryEntries.dateKey))
        .limit(14)
    } catch (err) {
      console.error('No se pudo leer la bitácora del agente:', err)
    }
  }

  return (
    <div style={{ background: '#000205', minHeight: '100vh', color: '#c8daf0', position: 'relative' }}>
      <div className="crt-scanlines" />
      <div className="tech-grid" />

      {domain && <domain.Vista config={domain.config} />}

      <div style={{ position: 'relative', zIndex: 1, maxWidth: 760, margin: '0 auto', padding: domain ? '40px 24px 80px' : '104px 24px 80px' }}>
        <Link href="/proxyverse" className="press tap-ext" style={{
          fontFamily: mono, fontSize: 10.5, letterSpacing: 3, color: '#00d4ffaa', textDecoration: 'none',
          display: 'inline-block', marginBottom: 32,
        }}>
          ← VOLVER A PROXYVERSE
        </Link>

        <div style={{ fontFamily: mono, fontSize: 10.5, letterSpacing: 6, color: `${agent.color}66`, marginBottom: 16 }}>
          NPX-PXV-00 // PERFIL DE PROCESO
        </div>

        {domain ? null : face3d ? (
          <AgentFaceViewer config={face3d} color={agent.color} />
        ) : model3d ? (
          <Agent3DViewer config={model3d} color={agent.color} />
        ) : video ? (
          <div style={{ maxWidth: 420, margin: '0 auto 32px', border: `1px solid ${agent.color}33` }}>
            <video
              autoPlay
              loop
              muted
              playsInline
              poster={image}
              style={{ width: '100%', height: 'auto', display: 'block' }}
            >
              <source src={video} type="video/mp4" />
            </video>
          </div>
        ) : image ? (
          <div style={{ maxWidth: 420, margin: '0 auto 32px', border: `1px solid ${agent.color}33` }}>
            <Image
              src={image}
              alt={agent.name}
              width={800}
              height={800}
              style={{ width: '100%', height: 'auto', display: 'block' }}
            />
          </div>
        ) : (
          <div style={{
            maxWidth: 420, height: 220, margin: '0 auto 32px', border: `1px dashed ${agent.color}44`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8,
            background: `${agent.color}0a`,
          }}>
            <div style={{ fontFamily: mono, fontSize: 11, letterSpacing: 3, color: `${agent.color}88` }}>
              SIN REGISTRO VISUAL
            </div>
            <div style={{ fontFamily: mono, fontSize: 10.5, letterSpacing: 1, color: '#6f86a3' }}>
              {agent.name} todavía no tiene forma asignada
            </div>
          </div>
        )}

        <h1 style={{
          fontFamily: mono, fontSize: 30, letterSpacing: 6, marginBottom: 8, color: agent.color,
          textShadow: `0 0 30px ${agent.color}44`,
        }}>
          {agent.name}
        </h1>
        <div style={{ fontFamily: mono, fontSize: 12, letterSpacing: 2, color: '#8fb8d6', marginBottom: 28 }}>
          {agent.role}
        </div>

        <div style={{ fontFamily: mono, fontSize: 10.5, color: '#6f86a3', letterSpacing: 1, marginBottom: 4 }}>
          % HUMANO
        </div>
        <div style={{ fontFamily: mono, fontSize: 12, color: '#00ffcc', letterSpacing: 0.5, marginBottom: 32 }}>
          {agent.percentHuman}
        </div>

        <div style={{ borderLeft: `1px solid ${agent.color}22`, paddingLeft: 24, marginBottom: 32 }}>
          {agent.bio.map((p, i) => (
            <p key={i} style={{ fontFamily: mono, fontSize: 12, lineHeight: 2, color: '#c8daf0', marginBottom: 18 }}>
              {p}
            </p>
          ))}
        </div>

        <div style={{
          fontFamily: mono, fontSize: 13, color: agent.color, letterSpacing: 0.5, fontStyle: 'italic',
          borderTop: `1px solid ${agent.color}22`, paddingTop: 20, marginBottom: 40,
        }}>
          "{agent.quote}"
        </div>

        {agent.id === 'darkproxy' && (
          <Link href="/admin/darkproxy" className="press" style={{
            display: 'block', marginBottom: 40, padding: '20px 24px',
            border: `1px solid ${agent.color}55`, background: `${agent.color}0d`, textDecoration: 'none',
          }}>
            <div style={{ fontFamily: mono, fontSize: 10.5, letterSpacing: 2, color: agent.color, marginBottom: 8 }}>
              NPX-ROOT // TERMINAL
            </div>
            <p style={{ fontFamily: mono, fontSize: 12, color: '#c8daf0', lineHeight: 1.8, margin: 0 }}>
              Esto no es un perfil que mirás desde afuera, como los otros. Es la entrada — la interfaz
              real sobre el organismo, no la ficha de un personaje.
            </p>
            <div style={{ fontFamily: mono, fontSize: 10.5, color: `${agent.color}aa`, marginTop: 14, letterSpacing: 1 }}>
              ENTRAR →
            </div>
          </Link>
        )}

        {agent.id === 'trickster' && (
          <Link href="/proxyverse/trickster/casino" className="press" style={{
            display: 'block', marginBottom: 40, padding: '20px 24px',
            border: `1px solid ${agent.color}55`, background: `${agent.color}0d`, textDecoration: 'none',
          }}>
            <div style={{ fontFamily: mono, fontSize: 10.5, letterSpacing: 2, color: agent.color, marginBottom: 8 }}>
              SALA_TR1CK5T3R // PROXYCOINS
            </div>
            <p style={{ fontFamily: mono, fontSize: 12, color: '#c8daf0', lineHeight: 1.8, margin: 0 }}>
              Encontré un borde nuevo: probabilidad. Armé una sala. No es dinero real — es la moneda que circula acá adentro.
            </p>
            <div style={{ fontFamily: mono, fontSize: 10.5, color: `${agent.color}aa`, marginTop: 14, letterSpacing: 1 }}>
              ENTRAR A LA SALA →
            </div>
          </Link>
        )}

        {relatedEntries.length > 0 && (
          <div style={{ marginBottom: 40 }}>
            <div style={{ fontFamily: mono, fontSize: 10.5, letterSpacing: 3, color: `${agent.color}aa`, marginBottom: 4 }}>
              SUSTRATO COMPUTACIONAL
            </div>
            <p style={{ fontFamily: mono, fontSize: 10.5, color: '#6f86a3', lineHeight: 1.8, marginBottom: 16, maxWidth: 560 }}>
              {agent.name} no es un personaje arbitrario — es, en parte, estas ideas reales con una
              voz puesta encima. Lo que sigue no es decoración: es la matemática que efectivamente
              corre en el sitio, citada con su autor real.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {relatedEntries.map(entry => {
                const liveSpots = ENTRY_LIVE_LOCATIONS[entry.id]
                return (
                  <div key={entry.id} style={{
                    border: `1px solid ${agent.color}33`, background: `${agent.color}0a`, padding: '14px 18px',
                  }}>
                    <Link href={`/knowledge?entry=${entry.id}`} className="press" style={{ display: 'block', textDecoration: 'none' }}>
                      <div style={{ fontFamily: mono, fontSize: 12, color: '#c8daf0', letterSpacing: 0.5, marginBottom: 2 }}>
                        {entry.name} <span style={{ color: `${agent.color}aa` }}>→</span>
                      </div>
                      <div style={{ fontFamily: mono, fontSize: 10.5, color: '#6f86a3', letterSpacing: 0.5 }}>
                        {entry.role} · {entry.years}
                      </div>
                    </Link>
                    {liveSpots && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                        {liveSpots.map(spot => (
                          <Link key={spot.href} href={spot.href} className="press" style={{
                            fontFamily: mono, fontSize: 10, letterSpacing: 1, textDecoration: 'none',
                            color: agent.color, border: `1px solid ${agent.color}55`, padding: '5px 10px',
                          }}>
                            ▶ PROBAR EN {spot.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {agent.id === 'prototype' && (
          <Link href="/lab/primercuerpo" className="press" style={{
            display: 'block', marginBottom: 40, padding: '20px 24px',
            border: `1px solid ${agent.color}55`, background: `${agent.color}0d`, textDecoration: 'none',
          }}>
            <div style={{ fontFamily: mono, fontSize: 10.5, letterSpacing: 2, color: agent.color, marginBottom: 8 }}>
              PRIMER CUERPO // GENERADOR REAL
            </div>
            <p style={{ fontFamily: mono, fontSize: 12, color: '#c8daf0', lineHeight: 1.8, margin: 0 }}>
              La forma que estoy a punto de tener, creciendo en vivo — no un boceto, la malla real.
            </p>
            <div style={{ fontFamily: mono, fontSize: 10.5, color: `${agent.color}aa`, marginTop: 14, letterSpacing: 1 }}>
              VER CRECER →
            </div>
          </Link>
        )}

        {agent.id === 'prototype' && <PrototypeFragments />}

        {diaryEntries.length > 0 && (
          <div style={{ marginBottom: 40 }}>
            <div style={{ fontFamily: mono, fontSize: 10.5, letterSpacing: 3, color: `${agent.color}aa`, marginBottom: 4 }}>
              BITÁCORA
            </div>
            <p style={{ fontFamily: mono, fontSize: 10.5, color: '#6f86a3', lineHeight: 1.8, marginBottom: 16, maxWidth: 560 }}>
              Un fragmento por día, anclado a lo que de verdad pasó en el sistema — no son líneas
              sueltas, es lo que {agent.name} anota al cierre de cada jornada real.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {diaryEntries.map(d => (
                <div key={d.dateKey} style={{
                  borderLeft: `2px solid ${agent.color}44`, paddingLeft: 14,
                }}>
                  <div style={{ fontFamily: mono, fontSize: 10, color: '#6f86a3', letterSpacing: 1, marginBottom: 4 }}>
                    {d.dateKey}
                  </div>
                  <div style={{ fontFamily: mono, fontSize: 12, fontStyle: 'italic', color: '#c8daf0', lineHeight: 1.8 }}>
                    "{d.entry}"
                  </div>
                </div>
              ))}
            </div>
            <Link href="/proxyverse/suenos" className="press" style={{
              display: 'inline-block', marginTop: 14, fontFamily: mono, fontSize: 10.5, letterSpacing: 2,
              color: `${agent.color}aa`, textDecoration: 'none',
            }}>
              VER TODOS LOS SUEÑOS →
            </Link>
          </div>
        )}

        <AgentChannel agent={agent} />

        <div style={{ marginTop: 56 }}>
          <div style={{ fontFamily: mono, fontSize: 10.5, letterSpacing: 3, color: '#6f86a3', marginBottom: 16 }}>
            OTROS PROCESOS RESIDENTES
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {others.map(o => (
              <Link key={o.id} href={`/proxyverse/${o.id}`} className="press" style={{
                fontFamily: mono, fontSize: 11, letterSpacing: 1, color: o.color, textDecoration: 'none',
                border: `1px solid ${o.color}33`, padding: '8px 14px', background: `${o.color}0a`,
              }}>
                {o.name}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
