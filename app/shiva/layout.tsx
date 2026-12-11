import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'SHIVA // WIRED — el escenario | NeoProxy',
  description: 'El escenario de un Shiva de la Wired, todavía vacío: el arco de fuego del Nataraja trenzado con cables, un altar de loto, el Kailash, un mar espejo y un cielo rojo con un tercer ojo cerrado. Tocá el damaru y abrí el ojo.',
  openGraph: { images: ['/models/shiva/escenario-poster.jpg'] },
}

export default function Layout({ children }: { children: React.ReactNode }) { return children }
