import { useEffect, useState, type ChangeEvent } from 'react';
import { currentSubscription, disablePush, enablePush, pushSupported, sendTestPush } from '../lib/push';

/** Interruptor de avisos de pedidos en Ajustes. */
export function PushSetting() {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  const test = async () => {
    setError('');
    setSent('');
    setBusy(true);
    try {
      await sendTestPush();
      setSent('Enviado. Debe aparecer en unos segundos.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo enviar.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    currentSubscription().then((s) => setOn(Boolean(s) && Notification.permission === 'granted'));
  }, []);

  const toggle = async (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.checked;
    setError('');
    setSent('');
    if (!pushSupported()) {
      setError('En iPhone: añade la web a la pantalla de inicio y ábrela desde ese icono.');
      return;
    }
    // El interruptor responde al instante; si falla, vuelve atrás.
    setOn(next);
    setBusy(true);
    try {
      await (next ? enablePush() : disablePush());
    } catch (cause) {
      setOn(!next);
      setError(cause instanceof Error ? cause.message : 'No se pudo cambiar. Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] px-5 py-4 sm:px-6">
      <label className="flex min-h-11 items-center justify-between gap-4 cursor-pointer">
        <span>
          <span className="block text-sm font-bold text-white">Avisos de pedidos</span>
          <span className="block text-xs text-[#94A3B8]">Notificación en este teléfono cuando entre un pedido.</span>
        </span>
        <input type="checkbox" role="switch" checked={on} disabled={busy} onChange={toggle} className="peer sr-only" />
        <span
          aria-hidden="true"
          className="relative h-8 w-13 shrink-0 rounded-full bg-[#2A354A] transition-colors duration-200 after:absolute after:left-1 after:top-1 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-transform after:duration-200 after:ease-out peer-checked:bg-[#34C759] peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-white motion-reduce:after:transition-none"
        />
      </label>
      {on && (
        <button
          type="button"
          onClick={test}
          disabled={busy}
          className="mt-3 h-11 w-full rounded-xl border border-[#2A354A] bg-[#182030] text-xs font-bold text-white transition-transform duration-100 ease-out active:scale-[0.98] disabled:opacity-60 cursor-pointer"
        >
          Enviar notificación de prueba
        </button>
      )}
      {sent && <p role="status" className="mt-2 text-xs text-[#98FF00]">{sent}</p>}
      {error && <p role="alert" className="mt-2 text-xs text-[#FBBF24]">{error}</p>}
    </div>
  );
}
