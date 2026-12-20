// Reglas del texto de un mensaje del chat de calle. Las comparten el servidor (servidor/sync.js) y el navegador
// (js/red/chat.js), para que los dos digan lo mismo. Es JavaScript puro, sin dependencias.
export const MAX_MENSAJE = 280; // caracteres (los mismos que cuenta char_length en la base de datos)

/**
 * Limpia el texto de un mensaje: sin caracteres de control (los saltos de línea pasan a espacios), con los
 * espacios seguidos reducidos a uno y sin espacios a los lados. Devuelve { ok: true, texto } o { ok: false, error }.
 */
export function limpiarMensaje(entrada) {
  if (typeof entrada !== 'string') return { ok: false, error: 'Escribe un mensaje.' };
  if (typeof entrada.isWellFormed === 'function' && !entrada.isWellFormed()) return { ok: false, error: 'El mensaje tiene caracteres no válidos.' };
  const texto = entrada
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ') // control (incluye NUL, que Postgres no admite)
    .replace(/\s+/g, ' ')
    .trim();
  if (!texto) return { ok: false, error: 'Escribe un mensaje.' };
  if ([...texto].length > MAX_MENSAJE) return { ok: false, error: `El mensaje es demasiado largo (máximo ${MAX_MENSAJE} caracteres).` };
  return { ok: true, texto };
}
