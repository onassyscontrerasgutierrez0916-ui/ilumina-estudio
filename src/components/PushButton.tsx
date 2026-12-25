import { useEffect, useState } from 'react';
import { currentSubscription, enablePush, pushSupported } from '../lib/push';

export function PushButton() {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    currentSubscription().then((s) => setOn(Boolean(s) && Notification.permission === 'granted'));
  }, []);

  const activate = async () => {
    setMessage('');
    if (!pushSupported()) {
      setMessage('En iPhone: añade la web a la pantalla de inicio y ábrela desde ese icono.');
      return;
    }
    setBusy(true);
    try {
      await enablePush();
      setOn(true);
      setMessage('Listo: este teléfono recibirá los pedidos nuevos.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudieron activar los avisos.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={activate}
        disabled={busy}
        className="inline-flex h-10 items-center rounded-xl border border-[#2A354A] bg-[#182030] px-4 text-xs font-bold text-[#98FF00] hover:bg-[#232E44] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
      >
        {on ? 'Avisos activados' : 'Activar avisos'}
      </button>
      {message && <p role="status" className="max-w-[260px] text-[11px] text-[#94A3B8]">{message}</p>}
    </>
  );
}
