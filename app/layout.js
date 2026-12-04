import './globals.css';
import ThemeToggle from './components/ThemeToggle';
import PwaSetup from './components/PwaSetup';

export const metadata = {
  title: 'SpendRoom',
  description: 'Shared family expense tracker',
  applicationName: 'SpendRoom',
  appleWebApp: { capable: true, title: 'SpendRoom', statusBarStyle: 'default' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f7f5' },
    { media: '(prefers-color-scheme: dark)', color: '#0f1115' },
  ],
};

// Applies the saved theme before first paint to avoid a flash
const themeScript = `try{var t=localStorage.getItem('sr_theme');if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <main className="mx-auto max-w-3xl px-4 py-6">
          <div className="mb-4 flex items-center justify-end gap-2">
            <PwaSetup />
            <ThemeToggle />
          </div>
          {children}
        </main>
      </body>
    </html>
  );
}
