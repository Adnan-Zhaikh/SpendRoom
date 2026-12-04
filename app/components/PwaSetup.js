'use client';
import { useEffect, useState } from 'react';

export default function PwaSetup() {
  const [prompt, setPrompt] = useState(null);

  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const onPrompt = (e) => { e.preventDefault(); setPrompt(e); };
    const onInstalled = () => setPrompt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!prompt) return null;
  return (
    <button
      className="btn-p !px-3 !py-2"
      onClick={async () => { prompt.prompt(); await prompt.userChoice; setPrompt(null); }}
    >
      Install app
    </button>
  );
}
