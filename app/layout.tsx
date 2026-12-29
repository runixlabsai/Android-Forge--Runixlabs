import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#020502',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export const metadata: Metadata = {
  title: 'Runix Forge',
  description:
    'Autonomous bare-metal systems engineering, Android automation bridge, self-healing telemetry, and AI governance engine for Android Termux and Ubuntu Linux.',
  applicationName: 'Runix Forge',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'RunixForge',
  },
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
  icons: {
    icon: [
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'Runix Forge',
    description:
      'Autonomous bare-metal systems engineering, Android automation bridge, self-healing telemetry, and AI governance engine for Android Termux and Ubuntu Linux.',
    type: 'website',
    images: [
      {
        url: '/pwa-512x512.png',
        width: 512,
        height: 512,
        alt: 'Runix Forge Sigil & Brand Emblem',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Runix Forge',
    description:
      'Autonomous bare-metal systems engineering, Android automation bridge, self-healing telemetry, and AI governance engine for Android Termux and Ubuntu Linux.',
    images: ['/pwa-512x512.png'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body
        suppressHydrationWarning
        className="bg-[#000000] text-[#d1fae5] antialiased overscroll-y-contain"
      >
        {children}
      </body>
    </html>
  );
}
