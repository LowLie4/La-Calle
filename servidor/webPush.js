// Web Push con WebCrypto y sin dependencias: cifrado del contenido (RFC 8291, aes128gcm de RFC 8188) y firma VAPID (RFC 8292).
// Funciona igual en Deno (la función Edge) y en Node (los tests, que comprueban el ejemplo del RFC 8291).
// Por qué no `npm:web-push`: docs/avisos.md, sección 3.2.

const texto = new TextEncoder();

export function aBase64Url(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function deBase64Url(cadena) {
  const s = atob(String(cadena).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

function unir(...partes) {
  const salida = new Uint8Array(partes.reduce((a, p) => a + p.length, 0));
  let n = 0;
  for (const p of partes) { salida.set(p, n); n += p.length; }
  return salida;
}

async function hkdf(sal, material, info, largo) {
  const clave = await crypto.subtle.importKey('raw', material, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, clave, largo * 8));
}

/**
 * Cifra `contenido` (texto) para una suscripción { p256dh, auth } (base64url). Devuelve el cuerpo de la petición.
 * `par` (claves efímeras) y `sal` solo se indican en los tests: en cada envío tienen que ser nuevas.
 */
export async function cifrar(contenido, { p256dh, auth }, { par = null, sal = null } = {}) {
  const curva = { name: 'ECDH', namedCurve: 'P-256' };
  const suya = deBase64Url(p256dh);
  const secreto = deBase64Url(auth);
  const efimeras = par ?? await crypto.subtle.generateKey(curva, true, ['deriveBits']);
  const mia = new Uint8Array(await crypto.subtle.exportKey('raw', efimeras.publicKey));
  const publicaSuya = await crypto.subtle.importKey('raw', suya, curva, false, []);
  const compartido = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: publicaSuya }, efimeras.privateKey, 256));
  const material = await hkdf(secreto, compartido, unir(texto.encode('WebPush: info\0'), suya, mia), 32);
  const salt = sal ?? crypto.getRandomValues(new Uint8Array(16));
  const claveContenido = await hkdf(salt, material, texto.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, material, texto.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', claveContenido, 'AES-GCM', false, ['encrypt']);
  const claro = unir(texto.encode(contenido), new Uint8Array([2])); // 2: último (y único) registro
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, claro));
  // Cabecera: sal (16), tamaño de registro (4096, en 4 bytes), largo de la clave (65) y clave pública efímera.
  return unir(salt, new Uint8Array([0, 0, 16, 0, mia.length]), mia, cifrado);
}

/** Claves VAPID (base64url, como las da `web-push generate-vapid-keys`) listas para firmar. Lanza si no son válidas. */
export async function importarClavesVapid(publica, privada) {
  const punto = deBase64Url(publica);
  if (punto.length !== 65 || punto[0] !== 4) throw new Error('VAPID_PUBLICA no es una clave pública válida.');
  if (deBase64Url(privada).length !== 32) throw new Error('VAPID_PRIVADA no es una clave privada válida.');
  const limpia = (c) => String(c).replace(/=+$/, '');
  const firma = await crypto.subtle.importKey('jwk', {
    kty: 'EC', crv: 'P-256', d: limpia(privada), x: aBase64Url(punto.slice(1, 33)), y: aBase64Url(punto.slice(33)), ext: true,
  }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return { publica: limpia(publica), firma };
}

/** Cabecera Authorization de un envío a `endpoint` (vale 12 horas como mucho; aquí, para uno solo). */
export async function cabeceraVapid(endpoint, claves, contacto, ahoraMs) {
  const json = (o) => aBase64Url(texto.encode(JSON.stringify(o)));
  const cuerpo = `${json({ typ: 'JWT', alg: 'ES256' })}.${json({
    aud: new URL(endpoint).origin, exp: Math.floor(ahoraMs / 1000) + 12 * 3600, sub: contacto,
  })}`;
  const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, claves.firma, texto.encode(cuerpo));
  return `vapid t=${cuerpo}.${aBase64Url(firma)}, k=${claves.publica}`;
}

const ESPERA_ENVIO_MS = 8000;

/**
 * Manda `contenido` (texto) a una suscripción { endpoint, p256dh, auth } y devuelve el código HTTP del servicio de push (201: aceptado;
 * 404 o 410: esa suscripción ya no existe). vida: segundos que lo guarda si el aparato no está; tema: uno nuevo con el mismo
 * tema sustituye al que aún no se haya entregado. Lanza si no hay red.
 */
export async function enviarPush(suscripcion, contenido, { claves, contacto, ahoraMs, vida = 3600, tema = null, pedir = fetch }) {
  const r = await pedir(suscripcion.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await cabeceraVapid(suscripcion.endpoint, claves, contacto, ahoraMs),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(vida),
      Urgency: 'normal',
      ...(tema ? { Topic: tema } : {}),
    },
    body: await cifrar(contenido, suscripcion),
    redirect: 'manual', // el endpoint se ha comprobado; adonde redirija, no
    signal: AbortSignal.timeout(ESPERA_ENVIO_MS),
  });
  await r.body?.cancel?.();
  return r.status;
}
