import './globals.css';

export const metadata = { title: 'SpendRoom', description: 'Shared family expense tracker' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
