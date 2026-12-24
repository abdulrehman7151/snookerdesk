import './globals.css';
export const metadata = {
  title: 'SnookerDesk — Snooker Club Software',
  description: 'QR table timers, auto billing, canteen and khata for snooker clubs. No register.',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-icon', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/favicon.svg'],
  },
  manifest: '/manifest.webmanifest',
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#16a34a' };
export default function RootLayout({ children }) { return <html lang="en"><body>{children}</body></html>; }
