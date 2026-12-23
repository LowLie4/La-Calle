// Lógica pura del minijuego «Desmentir» (docs/sabotaje.md, 6.4): sin DOM ni reloj. Es el derecho de réplica: papeleo en lugar de
// reflejos. Tres variantes, todas con lo que sale de la semilla del sabotaje (los mismos datos en cualquier pantalla):
//   · `resena_falsa`: la reseña inventada cuenta seis cosas y tres son mentira respecto a TU carta (un plato que no sirves, un
//     precio que no es el tuyo). Se señalan las tres mentiras.
//   · `reserva_fantasma`: la libreta de reservas tiene nueve apuntes y cuatro son falsos (a nombre de nadie, sin teléfono). Se tachan.
//   · `inspeccion`: sanidad pide seis papeles en un orden; hay que entregarlos en ese orden.
// Sin límite de tiempo y sin forma de fallar: equivocarse solo marca el apunte como «cierto» (o el papel como «no es ese») y suma
// un fallo para el «perfecto» (menos de ~24 s de juego y como mucho un fallo).
//
// Todos los datos y ajustes están aquí para retocarlos tras probar a mano.
import { crearPrng, mezclarSemilla } from '../../../sim/prng.js';

export const DIFICULTAD = Object.freeze({
  resena_falsa: Object.freeze({ carta: 5, verdades: 3, mentiras: 3 }),
  reserva_fantasma: Object.freeze({ reservas: 9, falsas: 4 }),
  inspeccion: Object.freeze({ papeles: 6 }),
  perfectoSegundos: Object.freeze({ resena_falsa: 26, reserva_fantasma: 24, inspeccion: 24 }),
  fallosPerfecto: 1,
});

export const VARIANTES = Object.freeze(['resena_falsa', 'reserva_fantasma', 'inspeccion']);

/** Platos con los que se inventa la carta del local (nombre y precio en euros). */
export const PLATOS = Object.freeze([
  { nombre: 'Croquetas caseras', precio: 6 },
  { nombre: 'Tortilla de patatas', precio: 7 },
  { nombre: 'Paella mixta', precio: 14 },
  { nombre: 'Calamares a la romana', precio: 9 },
  { nombre: 'Ensalada de la casa', precio: 8 },
  { nombre: 'Flan con nata', precio: 4 },
  { nombre: 'Patatas bravas', precio: 5 },
  { nombre: 'Gazpacho', precio: 6 },
  { nombre: 'Albóndigas', precio: 8 },
  { nombre: 'Tarta de queso', precio: 5 },
].map((p) => Object.freeze(p)));

/** Platos que nadie ha visto nunca en tu carta (las mentiras de «plato que no sirves»). */
export const PLATOS_AJENOS = Object.freeze(['Sushi variado', 'Pizza cuatro quesos', 'Chuletón de 1 kg', 'Hamburguesa doble', 'Cuscús de cordero', 'Ramen picante']);

const FRASES_VERDAD = [
  (p) => `Pedí «${p.nombre}» y me cobraron ${p.precio} €.`,
  (p) => `«${p.nombre}» a ${p.precio} €: llegó caliente y en su punto.`,
  (p) => `Tomamos «${p.nombre}» (${p.precio} €) y no hubo ninguna queja.`,
];
const FRASES_PRECIO = [
  (p, falso) => `Me clavaron ${falso} € por «${p.nombre}».`,
  (p, falso) => `«${p.nombre}» a ${falso} €: un atraco a mano armada.`,
];
const FRASES_AJENO = [
  (n) => `Pedí «${n}» y me lo sirvieron crudo.`,
  (n) => `El «${n}» que me trajeron estaba frío y sin gracia.`,
  (n) => `Me cobraron «${n}» de más y ni lo pedí.`,
];

const APELLIDOS = ['García', 'Martín', 'López', 'Sánchez', 'Ruiz', 'Navarro', 'Torres', 'Molina', 'Ortega', 'Vega', 'Ramos', 'Gil'];
const NOMBRES_FALSOS = ['A nombre de nadie', 'Sr. Nadie', 'Don Fantasma', 'Fulano de Tal', 'Reserva sin nombre', 'Mengano', 'Sra. Humo', 'Sr. Invisible', 'Casper'];
const HORAS = ['13:30', '14:00', '14:30', '20:30', '21:00', '21:30', '22:00'];

/** Papeles que puede pedir sanidad (id estable, icono y nombre). */
export const PAPELES = Object.freeze([
  { id: 'licencia', icono: '🪪', nombre: 'Licencia de apertura' },
  { id: 'temperaturas', icono: '🌡️', nombre: 'Registro de temperaturas' },
  { id: 'manipulador', icono: '🧼', nombre: 'Carnet de manipulador' },
  { id: 'plagas', icono: '🐀', nombre: 'Control de plagas' },
  { id: 'alergenos', icono: '📋', nombre: 'Hoja de alérgenos' },
  { id: 'extintor', icono: '🧯', nombre: 'Revisión del extintor' },
  { id: 'proveedores', icono: '🧾', nombre: 'Facturas de proveedores' },
  { id: 'camara', icono: '🧊', nombre: 'Limpieza de la cámara' },
].map((p) => Object.freeze(p)));

const VERSION_GUARDADO = 1;

function barajar(r, lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const elegir = (r, lista) => lista[Math.floor(r() * lista.length) % lista.length];
const cifras = (r, n) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');

// ---------- Datos de cada variante (puros: dependen solo de la semilla) ----------

/** La reseña falsa: tu carta (platos y precios) y seis afirmaciones, de las que tres son mentira, ya mezcladas. */
export function datosResena(semilla) {
  const D = DIFICULTAD.resena_falsa;
  const r = crearPrng(mezclarSemilla(semilla >>> 0, 0xd35e));
  const mezclados = barajar(r, PLATOS);
  const carta = mezclados.slice(0, D.carta);
  const afuera = mezclados.slice(D.carta);
  const afirmaciones = [];
  carta.slice(0, D.verdades).forEach((p) => afirmaciones.push({ texto: elegir(r, FRASES_VERDAD)(p), mentira: false }));
  // Una mentira de precio (un plato de la carta con otro precio) y el resto, platos que no sirves.
  const pp = carta[D.verdades];
  afirmaciones.push({ texto: elegir(r, FRASES_PRECIO)(pp, pp.precio * 3), mentira: true });
  const ajenos = barajar(r, [...PLATOS_AJENOS, ...afuera.map((p) => p.nombre)]);
  for (let k = 0; k < D.mentiras - 1; k++) afirmaciones.push({ texto: elegir(r, FRASES_AJENO)(ajenos[k]), mentira: true });
  return { carta: carta.map((p) => ({ nombre: p.nombre, precio: p.precio })), afirmaciones: barajar(r, afirmaciones) };
}

/** La libreta de reservas: nueve apuntes y cuatro falsos, mezclados. Los falsos van «a nombre de nadie» y sin teléfono. */
export function datosReservas(semilla) {
  const D = DIFICULTAD.reserva_fantasma;
  const r = crearPrng(mezclarSemilla(semilla >>> 0, 0x7e5e));
  const apellidos = barajar(r, APELLIDOS);
  const falsos = barajar(r, NOMBRES_FALSOS);
  const reales = D.reservas - D.falsas;
  const lista = [];
  for (let k = 0; k < reales; k++) {
    lista.push({ nombre: `Familia ${apellidos[k]}`, hora: elegir(r, HORAS), personas: 2 + Math.floor(r() * 5), telefono: `6${cifras(r, 2)} ${cifras(r, 3)} ${cifras(r, 3)}`, falsa: false });
  }
  for (let k = 0; k < D.falsas; k++) {
    lista.push({ nombre: falsos[k], hora: elegir(r, HORAS), personas: 6 + Math.floor(r() * 8), telefono: r() < 0.5 ? '—' : '000 000 000', falsa: true });
  }
  return { reservas: barajar(r, lista) };
}

/** Los papeles de sanidad: los que hay en la mesa (mezclados) y el orden en el que los pide el inspector. */
export function datosInspeccion(semilla) {
  const D = DIFICULTAD.inspeccion;
  const r = crearPrng(mezclarSemilla(semilla >>> 0, 0x5a41));
  const usados = barajar(r, PAPELES).slice(0, D.papeles);
  const orden = barajar(r, usados);
  const mesa = barajar(r, usados);
  return { mesa: mesa.map((p) => ({ ...p })), orden: orden.map((p) => p.id) };
}

/**
 * Crea una partida.
 *   variante: 'resena_falsa' | 'reserva_fantasma' | 'inspeccion' · semilla: la del sabotaje
 *   progreso: lo que devolvió `guardar()` de una partida anterior del MISMO sabotaje (si no encaja, se empieza de cero).
 * `elementos` son lo que se ve y se pulsa (afirmaciones, apuntes o papeles). `pulsar(k)` devuelve 'bien' (era una mentira, un
 * apunte falso, o el papel que tocaba), 'mal' (se equivoca: suma un fallo) o 'ya' (ya estaba hecho o se ha acabado: no hace nada).
 */
export function crearJuego({ variante = 'resena_falsa', semilla = 0, progreso = null } = {}) {
  const vari = VARIANTES.includes(variante) ? variante : 'resena_falsa';
  const sem = Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0;
  let datos;
  let elementos;
  let objetivos; // cuántas cosas hay que encontrar
  let orden = null; // inspeccion: ids en el orden en que se piden
  if (vari === 'resena_falsa') {
    datos = datosResena(sem);
    elementos = datos.afirmaciones.map((a, k) => ({ k, texto: a.texto, objetivo: a.mentira }));
    objetivos = elementos.filter((e) => e.objetivo).length;
  } else if (vari === 'reserva_fantasma') {
    datos = datosReservas(sem);
    elementos = datos.reservas.map((x, k) => ({ k, ...x, objetivo: x.falsa }));
    objetivos = elementos.filter((e) => e.objetivo).length;
  } else {
    datos = datosInspeccion(sem);
    orden = datos.orden;
    elementos = datos.mesa.map((p, k) => ({ k, ...p, objetivo: true }));
    objetivos = elementos.length;
  }
  // marca de cada elemento: 0 sin tocar · 1 acertado (en inspección: 1 + su posición en el orden) · 2 equivocado (queda como «cierto»)
  const marcas = new Array(elementos.length).fill(0);
  let siguiente = 0; // inspeccion: cuántos papeles se han entregado ya
  let hechos = 0;
  let fallos = 0;
  let t = 0;
  let empezado = false;
  let acabado = false;

  function restaurar(p) {
    if (!p || typeof p !== 'object' || p.v !== VERSION_GUARDADO) return false;
    if (p.variante !== vari || p.semilla !== sem) return false;
    if (!Number.isFinite(p.t) || p.t < 0 || !Number.isInteger(p.fallos) || p.fallos < 0) return false;
    if (!Array.isArray(p.marcas) || p.marcas.length !== marcas.length) return false;
    if (!p.marcas.every((m) => Number.isInteger(m) && m >= 0 && m <= (vari === 'inspeccion' ? elementos.length + 1 : 2))) return false;
    p.marcas.forEach((m, k) => { marcas[k] = m; });
    if (vari === 'inspeccion') {
      siguiente = marcas.filter((m) => m >= 1).length;
      // Los papeles entregados tienen que ser los primeros del orden.
      const bien = orden.every((id, i) => (i < siguiente) === elementos.some((e, k) => e.id === id && marcas[k] === i + 1));
      if (!bien) { marcas.fill(0); siguiente = 0; return false; }
    }
    hechos = marcas.filter((m) => m === 1 || (vari === 'inspeccion' && m >= 1)).length;
    t = p.t;
    fallos = p.fallos;
    empezado = true;
    return true;
  }
  const retomado = restaurar(progreso);
  if (!retomado) { marcas.fill(0); siguiente = 0; hechos = 0; fallos = 0; t = 0; empezado = false; }

  function pulsar(k) {
    if (acabado || !Number.isInteger(k) || k < 0 || k >= elementos.length || marcas[k] !== 0) return 'ya';
    empezado = true;
    const e = elementos[k];
    if (vari === 'inspeccion') {
      if (e.id !== orden[siguiente]) { fallos += 1; return 'mal'; } // «no es ese»: se queda sin marcar para poder entregarlo luego
      siguiente += 1;
      marcas[k] = siguiente;
      hechos += 1;
    } else if (e.objetivo) {
      marcas[k] = 1;
      hechos += 1;
    } else {
      marcas[k] = 2;
      fallos += 1;
      return 'mal';
    }
    if (hechos >= objetivos) acabado = true;
    return 'bien';
  }

  /** Hace pasar `dt` segundos (el tiempo de juego solo corre con la partida empezada y sin acabar). */
  function avanzar(dt) {
    if (acabado || !empezado || !(dt > 0)) return;
    t += dt;
  }

  const fraccion = () => (acabado ? 1 : Math.min(0.99, hechos / Math.max(1, objetivos)));

  function guardar() {
    if (!empezado || acabado) return null;
    return { v: VERSION_GUARDADO, variante: vari, semilla: sem, t, fallos, fraccion: fraccion(), marcas: [...marcas] };
  }

  return {
    variante: vari,
    datos,
    elementos,
    pulsar,
    avanzar,
    guardar,
    fraccion,
    marca: (k) => marcas[k] ?? 0,
    get orden() { return orden ? [...orden] : null; },
    get siguiente() { return orden ? orden[siguiente] ?? null : null; },
    get hechos() { return hechos; },
    get objetivos() { return objetivos; },
    get pendientes() { return objetivos - hechos; },
    get terminado() { return acabado; },
    get segundos() { return t; },
    get empezado() { return empezado; },
    get retomado() { return retomado; },
    get fallos() { return fallos; },
    /** 'perfecto' si has tardado poco y te has equivocado como mucho una vez; si no, 'bien'. Nunca falla. */
    resultado() { return t <= DIFICULTAD.perfectoSegundos[vari] && fallos <= DIFICULTAD.fallosPerfecto ? 'perfecto' : 'bien'; },
  };
}
