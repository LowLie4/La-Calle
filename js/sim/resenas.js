// Reseñas de los clientes, al estilo de las de Google: sirven para saber qué falla en el local (precios,
// esperas, agobio, calidad, limpieza) o si todo va bien.
//
// Al final de cada intervalo, una pequeña parte de los clientes servidos deja una reseña (TASA × √clientes de
// media, como mucho MAX_POR_INTERVALO). Solo los locales de personas: los bots no llevan. Las estrellas y la causa salen de lo
// que la simulación ya calcula para ese intervalo (los factores de cada perfil, la espera, el agobio del plano y
// qué parte del local frena el servicio); aquí no se cambia ninguna fórmula de la simulación, solo se leen.
//
// Todo es determinista: el generador repetible se siembra con la semilla de la partida, el índice del local y el
// intervalo, así que el navegador y el servidor sacan exactamente las mismas reseñas, y no se toca ningún otro
// generador (la economía no cambia). Solo operaciones exactas (+ − × ÷).
//
// La simulación guarda ids, no textos (el estado se queda pequeño): `frase` y `autor` son enteros de 0 a
// VARIANTES − 1 que la interfaz (js/ui/textosResenas.js) convierte en una frase de la causa y un nombre.
//
// Estado (por local de persona):
//   local.opiniones = {
//     resenas: [{ intervalo, estrellas (1–5), causa, frase, autor, evento? }],  // las MAX_RESENAS últimas, la más nueva al final
//                                                         // (evento: id del evento de calle de ese día, si lo hubo)
//     causas: { precio, espera, agobio, calidad, limpieza, gracia, todoBien },  // reseñas acumuladas de cada causa
//     total, sumaEstrellas,  // acumulados (enteros)
//   }
// Las claves de las causas no se renombran nunca: se guardan.
import { crearPrng, mezclarSemilla } from './prng.js';
import { limitesCapacidad } from './local.js';

/** Causas de una reseña. Las cinco primeras son quejas; 'gracia' es una reseña graciosa y 'todoBien', contenta. */
export const CAUSAS = ['precio', 'espera', 'agobio', 'calidad', 'limpieza', 'gracia', 'todoBien'];
export const CAUSAS_QUEJA = ['precio', 'espera', 'agobio', 'calidad', 'limpieza'];

export const MAX_RESENAS = 30; // historial que se guarda
export const MAX_POR_INTERVALO = 3;
// Reseñas esperadas por intervalo: TASA × √clientes servidos. Con la raíz, un bar pequeño también recibe unas
// cuantas (≈ 10 al día) y uno lleno no se desborda (≈ 30 al día).
export const TASA = 0.06;
export const PROB_GRACIA = 0.07; // de vez en cuando alguien escribe algo gracioso
export const VARIANTES = 1000; // ids de frase y de autor: 0 … VARIANTES − 1

// Por debajo de esta puntuación una causa no da para quejarse.
const UMBRAL_QUEJA = 0.15;

/** ¿Lleva este local reseñas? (Solo los de personas.) */
export function llevaResenas(local) {
  return !local.bot;
}

export function opinionesVacias() {
  return { resenas: [], causas: Object.fromEntries(CAUSAS.map((c) => [c, 0])), total: 0, sumaEstrellas: 0 };
}

/** Si el local es de una persona y aún no tiene opiniones, se las crea vacías. */
export function asegurarOpiniones(local) {
  if (!llevaResenas(local)) return;
  if (!local.opiniones) local.opiniones = opinionesVacias();
}

/** Semilla de las reseñas de un local en un intervalo (distinta de la de las misiones diarias). */
export function semillaResenas(semilla, indice, intervalo) {
  return mezclarSemilla(mezclarSemilla((semilla ^ 0x5e5a5e5a) >>> 0, indice + 1), intervalo >>> 0);
}

const sensibilidad = (peso) => 0.5 + peso / 4; // un peso de 2 → ×1; el estudiante (precio 5) → ×1,75

/**
 * Qué motivos de queja tiene un cliente de un perfil y cuánto pesa cada uno (0 = ninguno).
 * muestra: { perfil, pedido (pedidoMedio de clientes.js), relacionPrecio }; ctx: { espera, agobio, limpieza }.
 */
export function motivosQueja(muestra, ctx) {
  const { perfil, pedido } = muestra;
  const w = perfil.pesos;
  const x = muestra.relacionPrecio; // precio pagado / presupuesto del perfil en este local
  // Calidad del plato sin contar el precio (la relación calidad-precio cuenta como queja de precio).
  const calidad = pedido.calidad / 50;
  return {
    precio: (Math.max(0, x - 1) * 2.5 + Math.max(0, 1 / pedido.valor - 1.15) * 2) * sensibilidad(w.precio),
    espera: Math.max(0, Math.min(ctx.espera, 3) - 0.25) * sensibilidad(w.rapidez)
      + Math.max(0, pedido.preparacion - 25) / 40,
    agobio: (1 - ctx.agobio) * 3 * sensibilidad(w.ambiente),
    calidad: Math.max(0, 1.05 - calidad) * 2 * sensibilidad(w.calidad),
    limpieza: ctx.limpieza * 2,
  };
}

/**
 * Estrellas (sin redondear) de un cliente: la valoración de la simulación (calidad, ambiente y espera) menos lo
 * que no entra en ella: lo caro que le ha parecido y la falta de platos limpios.
 */
export function estrellasBase(valoracion, motivos) {
  return valoracion - Math.min(2, motivos.precio * 0.6) - Math.min(1, motivos.limpieza * 0.5);
}

/** Elige la causa de una reseña de `estrellas` con estos motivos; `azar` es un número de [0, 1). */
export function elegirCausa(estrellas, motivos, azar) {
  if (estrellas >= 4) return 'todoBien';
  let total = 0;
  for (const c of CAUSAS_QUEJA) if (motivos[c] >= UMBRAL_QUEJA) total += motivos[c];
  if (total <= 0) return estrellas >= 3 ? 'todoBien' : 'calidad'; // sin motivo claro: «normalito» o «no me gustó»
  let r = azar * total;
  for (const c of CAUSAS_QUEJA) {
    if (motivos[c] < UMBRAL_QUEJA) continue;
    r -= motivos[c];
    if (r < 0) return c;
  }
  return CAUSAS_QUEJA.filter((c) => motivos[c] >= UMBRAL_QUEJA).pop();
}

/**
 * Falta de platos limpios (0–1): cuánto se queda el fregado por debajo del resto del local cuando hay más gente
 * de la que se puede atender. 0 si el fregado no es el cuello de botella.
 */
export function faltaLimpieza(local, preparacionMedia, analisis, saturacion) {
  const l = limitesCapacidad(local, preparacionMedia, analisis);
  const otros = Math.min(l.mesas, l.cocina, l.sala);
  if (otros <= 0 || l.fregado >= otros) return 0;
  return (1 - l.fregado / otros) * Math.min(1, saturacion);
}

/**
 * Reseñas de un local en un intervalo (lo llama simularIntervalo con lo servido). No muta nada; devuelve la lista.
 * muestras: [{ perfil, s (clientes servidos), pedido, f, relacionPrecio, valoracion }].
 * ctx: { semilla, indice, intervalo, espera, agobio, limpieza, evento? (id del evento de calle del día) }.
 */
export function generarResenas(muestras, ctx) {
  let clientes = 0;
  for (const m of muestras) clientes += m.s;
  if (clientes <= 0) return [];
  const prng = crearPrng(semillaResenas(ctx.semilla, ctx.indice, ctx.intervalo));
  const n = Math.min(MAX_POR_INTERVALO, Math.floor(TASA * Math.sqrt(clientes) + prng()));
  const resenas = [];
  for (let k = 0; k < n; k++) {
    // Quién escribe: un cliente al azar de los servidos (más probable el perfil que más ha venido).
    let r = prng() * clientes;
    let m = muestras[muestras.length - 1];
    for (const x of muestras) { r -= x.s; if (r < 0) { m = x; break; } }
    const motivos = motivosQueja(m, ctx);
    const bruto = estrellasBase(m.valoracion, motivos) + (prng() - 0.5) * 1.2;
    const estrellas = Math.min(5, Math.max(1, Math.round(bruto)));
    const gracia = prng() < PROB_GRACIA;
    const azar = prng();
    resenas.push({
      intervalo: ctx.intervalo,
      estrellas,
      causa: gracia ? 'gracia' : elegirCausa(estrellas, motivos, azar),
      frase: Math.floor(prng() * VARIANTES),
      autor: Math.floor(prng() * VARIANTES),
      ...(ctx.evento ? { evento: ctx.evento } : {}), // evento de calle de ese día (la interfaz puede mencionarlo)
    });
  }
  return resenas;
}

/** Apunta las reseñas nuevas en local.opiniones (historial acotado y contadores). */
export function anotarResenas(local, nuevas) {
  if (!nuevas.length) return;
  asegurarOpiniones(local);
  const o = local.opiniones;
  for (const r of nuevas) {
    o.resenas.push(r);
    o.causas[r.causa] = (o.causas[r.causa] ?? 0) + 1;
    o.total += 1;
    o.sumaEstrellas += r.estrellas;
  }
  if (o.resenas.length > MAX_RESENAS) o.resenas.splice(0, o.resenas.length - MAX_RESENAS);
}

/** Nota media de un local (de todas sus reseñas) o null si aún no tiene. */
export function notaMedia(opiniones) {
  return opiniones && opiniones.total > 0 ? opiniones.sumaEstrellas / opiniones.total : null;
}

/**
 * Diagnóstico de las reseñas recientes (las del historial): qué parte se queja de cada cosa y cuál es el problema
 * principal. dominante: la queja más repetida si llega al 20 % (y a 2 reseñas); null si los clientes están contentos.
 */
export function diagnostico(opiniones) {
  const recientes = opiniones?.resenas ?? [];
  const n = recientes.length;
  const cuenta = Object.fromEntries(CAUSAS.map((c) => [c, 0]));
  let suma = 0;
  for (const r of recientes) { cuenta[r.causa] = (cuenta[r.causa] ?? 0) + 1; suma += r.estrellas; }
  const porcentaje = Object.fromEntries(CAUSAS.map((c) => [c, n > 0 ? Math.round((100 * cuenta[c]) / n) : 0]));
  let dominante = null;
  for (const c of CAUSAS_QUEJA) {
    if (cuenta[c] >= 2 && porcentaje[c] >= 20 && (!dominante || cuenta[c] > cuenta[dominante])) dominante = c;
  }
  return { recientes: n, mediaReciente: n > 0 ? suma / n : null, cuenta, porcentaje, dominante };
}
