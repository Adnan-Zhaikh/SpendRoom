const icon = { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' };

export default function manifest() {
  return {
    id: '/',
    name: 'SpendRoom',
    short_name: 'SpendRoom',
    description: 'Shared family expense tracker',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f7f7f5',
    theme_color: '#4f46e5',
    icons: [
      { ...icon, purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    // Long-press the app icon on Android to jump straight in
    shortcuts: [
      { name: 'Add expense', short_name: 'Add', description: 'Log a new expense', url: '/?add=1', icons: [icon] },
      { name: 'This month', short_name: 'Month', description: 'See this month’s dashboard', url: '/?view=month', icons: [icon] },
    ],
  };
}
