import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'NPX-M12 VIGÍA // Arsenal // NeoProxy',
  description: 'Máscara táctica de cara completa en una sola pieza: placas gruesas sobre base hundida, ojos con mica, respirador perforado, filtros con disco insertable y mangueras. Juntas parejas, cantos vivos de hard surface, marcas grabadas y sensor con lente roja. Diseño original de NeoProxy, en doce ciclos.',
  openGraph: { images: ['/arsenal/npx-m12/npx-m12-vigia.jpg'] },
}

export default function Layout({ children }: { children: React.ReactNode }) { return children }
