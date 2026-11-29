import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Probeta de holguras // Arsenal // NeoProxy',
  description: 'Una placa de calibración que mide las holguras reales de tu impresora (deslizante, de presión y de paso) para que las espadas del arsenal encajen a la primera.',
}

export default function Layout({ children }: { children: React.ReactNode }) { return children }
