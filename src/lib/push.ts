import { supabase } from './supabase';

const PUBLIC_KEY = 'BC13Bx7MpcmrbZXIGSCw7q1RW7f1CYd06K-KFH6NYyPeoG6CLi_-HB22JLiotQEmJIel54mWXjbVoa-fSahEJ0A';

export const pushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const keyBytes = () => {
  const raw = atob(PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/') + '=');
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration('./');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Debe llamarse desde un toque del usuario (lo exige el iPhone). */
export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('No diste permiso. Actívalo en los ajustes de tu teléfono.');
  }
  await navigator.serviceWorker.register('./sw.js');
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes() }));
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ endpoint: subscription.endpoint, subscription: subscription.toJSON() });
  if (error) throw new Error('No se pudo guardar. Cierra sesión, entra otra vez e inténtalo.');
}

export async function disablePush() {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
  await subscription.unsubscribe();
}

/** Pone el logo oficial como icono al añadir la web a la pantalla de inicio. */
export function setHomeScreenIcon(logoUrl: string | null | undefined) {
  if (!logoUrl) return;
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 512, 512);
    const scale = Math.min(440 / image.width, 440 / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    ctx.drawImage(image, (512 - w) / 2, (512 - h) / 2, w, h);
    let link = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'apple-touch-icon';
      document.head.appendChild(link);
    }
    link.href = canvas.toDataURL('image/png');
  };
  image.src = logoUrl;
}

/** Pide al servidor un aviso de prueba solo para este dispositivo. */
export async function sendTestPush() {
  const subscription = await currentSubscription();
  if (!subscription) throw new Error('Este teléfono no está registrado. Apaga y enciende los avisos.');
  const { data, error } = await supabase.functions.invoke('avisar-pedido', {
    body: { endpoint: subscription.endpoint },
  });
  if (error) throw new Error('No se pudo enviar. Cierra sesión, entra otra vez e inténtalo.');
  if (!data?.sent) throw new Error('El registro venció. Apaga y enciende los avisos.');
}
