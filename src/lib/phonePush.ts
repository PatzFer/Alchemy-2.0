/** Browser side of phone notifications (web push). */

export type PhonePushStatus = 'unsupported' | 'blocked' | 'off' | 'on' | 'not_configured';

export function isPhonePushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!isPhonePushSupported()) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
  ]);
}

async function postJson(url: string, body: unknown): Promise<any> {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Dat lukte even niet. Probeer zo nog eens.');
  return data;
}

export async function getPhonePushStatus(): Promise<PhonePushStatus> {
  if (!isPhonePushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

export async function enablePhonePush(): Promise<PhonePushStatus> {
  if (!isPhonePushSupported()) return 'unsupported';
  const keyRes = await fetch('/api/push/public-key', { credentials: 'include' });
  const keyData = await keyRes.json().catch(() => ({}));
  if (!keyRes.ok || !keyData?.publicKey) return 'not_configured';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const reg = await getRegistration();
  if (!reg) throw new Error('De app is nog aan het laden. Probeer het over een paar tellen nog eens.');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(keyData.publicKey) as BufferSource,
    });
  }
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Brussels';
  await postJson('/api/push/subscribe', { subscription: sub.toJSON(), timeZone });
  return 'on';
}

export async function disablePhonePush(): Promise<PhonePushStatus> {
  const reg = await getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await postJson('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  }
  return 'off';
}

export async function sendPhonePushTest(): Promise<void> {
  await postJson('/api/push/test', {});
}
