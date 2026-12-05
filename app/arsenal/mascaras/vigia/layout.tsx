import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'NPX-M13 VIGÍA // Arsenal // NeoProxy',
  description: 'Máscara táctica de cara completa en una sola pieza: placas gruesas sobre base hundida, ojos con mica, respirador perforado, filtros con disco insertable y mangueras. Juntas parejas, ceja en dos mitades y cantos vivos de hard surface, con tres ediciones de agente: Snake, G∃NOS y TR1CK5T3R. Diseño original de NeoProxy, en trece ciclos.',
  openGraph: { images: ['/arsenal/npx-m13/npx-m13-vigia.jpg'] },
}

export default function Layout({ children }: { children: React.ReactNode }) { return children }
