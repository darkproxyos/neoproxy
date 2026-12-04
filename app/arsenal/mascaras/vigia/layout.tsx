import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'NPX-M11 VIGÍA // Arsenal // NeoProxy',
  description: 'Máscara táctica de cara completa en una sola pieza: placas gruesas sobre base hundida, ojos con mica, respirador perforado, filtros con disco insertable y mangueras. Cantos vivos de hard surface, placas facetadas y tornillos Allen. Diseño original de NeoProxy, en once ciclos.',
  openGraph: { images: ['/arsenal/npx-m11/npx-m11-vigia.jpg'] },
}

export default function Layout({ children }: { children: React.ReactNode }) { return children }
