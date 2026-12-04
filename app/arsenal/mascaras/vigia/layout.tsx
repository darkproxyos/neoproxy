import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'NPX-M10 VIGÍA // Arsenal // NeoProxy',
  description: 'Máscara táctica de cara completa en una sola pieza: placas gruesas sobre base hundida, ojos con mica, respirador perforado, filtros con disco insertable y mangueras. Diseño original de NeoProxy, en diez ciclos.',
  openGraph: { images: ['/arsenal/npx-m10/npx-m10-vigia.jpg'] },
}

export default function Layout({ children }: { children: React.ReactNode }) { return children }
