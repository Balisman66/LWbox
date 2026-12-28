import type { Metadata, Viewport } from 'next'
import { Fredoka, Nunito } from 'next/font/google'
import { FirebaseProvider } from '@/components/game/FirebaseProvider'
import './globals.css'

const fredoka = Fredoka({ subsets: ['latin'], variable: '--font-fredoka' })
const nunito = Nunito({ subsets: ['latin'], variable: '--font-nunito' })

export const metadata: Metadata = {
  title: 'LEGAL WORLD — Obby 3D estilo Roblox con Lua',
  description:
    'Mundo 3D jugable en el navegador: avatar R6, cámara orbitaria, joystick táctil y la lógica del juego escrita en Lua. Recreación original inspirada en la plantilla extraída.',
  generator: 'v0.app',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#5fb4ee',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="es" className={`${fredoka.variable} ${nunito.variable} bg-sky`}>
      <body className="font-sans text-ink antialiased">
        <FirebaseProvider>{children}</FirebaseProvider>
      </body>
    </html>
  )
}
