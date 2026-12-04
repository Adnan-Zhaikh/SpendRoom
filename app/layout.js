import './globals.css';
import ThemeToggle from './components/ThemeToggle';

export const metadata = { title: 'SpendRoom', description: 'Shared family expense tracker' };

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
          <div className="mb-4 flex justify-end"><ThemeToggle /></div>
          {children}
        </main>
      </body>
    </html>
  );
}
