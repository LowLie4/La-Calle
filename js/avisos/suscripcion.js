// Suscripción del navegador a los avisos con el juego cerrado (PushManager). Diseño, en docs/avisos.md (sección 3).
import { deBase64Url, aBase64Url } from '../../servidor/webPush.js';

/** ¿Puede este navegador recibir avisos con el juego cerrado? */
export const admitePush = (ventana) => 'PushManager' in ventana && 'serviceWorker' in (ventana.navigator ?? {});

/** La suscripción que ya hubiera, en la forma que espera el servidor: { endpoint, p256dh, auth }, o null. */
export function datosDeSuscripcion(sub) {
  const { endpoint, keys } = sub?.toJSON?.() ?? {};
  return endpoint && keys?.p256dh && keys?.auth ? { endpoint, p256dh: keys.p256dh, auth: keys.auth } : null;
}

/** Suscribe este navegador con la clave pública VAPID o devuelve la suscripción que ya tenga con ella. Lanza si no se puede. */
export async function suscribir(registro, clavePublica) {
  const actual = await registro.pushManager.getSubscription();
  if (actual) {
    const suya = actual.options?.applicationServerKey;
    if (!suya || aBase64Url(suya) === clavePublica) return actual;
    await actual.unsubscribe(); // las claves del juego han cambiado: la vieja ya no sirve
  }
  return registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64Url(clavePublica) });
}
