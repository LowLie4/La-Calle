// Textos de los clientes especiales (docs/clientes-especiales.md): junta lo que dice la simulación (js/sim/especiales.js) con
// T.especiales. Sin DOM: lo usan los paneles, el registro, el álbum y «Mientras no estabas».
import { T } from '../textos.js';
import { ESPECIALES, IDS_ESPECIALES, especialesDe, ATRACCION_PROMO, DURA_PROMO, DURA_COMENTARIO, ESTRELLAS_BUENA } from '../sim/datos/especiales.js';
import { conocido, esFiel, franjaDeVisita, pasarPrueba, rachaParaFiel, visitasDelDia } from '../sim/especiales.js';
import { SECCIONES } from '../sim/datos/comercio/productos.js';
import { OBJETOS } from '../sim/datos/objetos.js';
import { idNegocio } from '../sim/datos/negocios.js';
import { diaDeIntervalo, textoHora } from '../sim/tiempo.js';
import { formatearMonedas, formatearEstrellas } from '../formato.js';
import { duracionReal } from './textosSabotajes.js';

const tx = T.especiales;
const elegir = (lista, id) => lista[Math.abs(Math.floor(id ?? 0)) % lista.length];
const estrellas = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const unir = (lista) => (lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} y ${lista.at(-1)}`);
const oUno = (lista) => (lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} o ${lista.at(-1)}`);
const varios = (p) => p.grupo > 1;

/** El personaje de ese id, o null si esta web no lo conoce (lo ha traído una más nueva). */
export const personajeDe = (id) => (Object.hasOwn(ESPECIALES, id ?? '') ? ESPECIALES[id] : null);

// ---------- Qué busca ----------

const nombreObjeto = (id) => OBJETOS[id]?.nombre.toLowerCase() ?? id;
const PRUEBAS = {
  plato: (p) => tx.pruebas.plato(p.cantidad, oUno(p.categorias.map((c) => tx.platos[c]))),
  seccion: (p) => tx.pruebas.seccion(oUno(p.secciones.map((s) => SECCIONES[s].nombre.toLowerCase()))),
  rapidez: (p) => tx.pruebas.rapidez(p.max),
  precio: (p) => tx.pruebas.precio(Math.round(p.max * 100)),
  fama: (p) => tx.pruebas.fama(formatearEstrellas(p.min)),
  mesa: (p) => tx.pruebas.mesa(p.plazas),
  limpieza: (p, linea) => tx.pruebas.limpieza(linea === 'comercio'),
  objeto: (p) => tx.pruebas.objeto(oUno(p.objetos.map(nombreObjeto))),
};

/** Lo que pide una entrada de `prueba`, en una frase corta. */
export function textoPrueba(p, linea = 'restaurante') {
  return PRUEBAS[p.tipo]?.(p, linea) ?? tx.pruebas[p.tipo]();
}

const pct = (valor, meta) => Math.min(99, Math.max(0, Math.floor((100 * valor) / meta)));
/** Cómo está el local frente a esa condición cuando no la cumple («tienes 1 de 2»); vacío si ya la cumple. */
export function textoAhora({ tipo, ok, valor, meta }) {
  if (ok) return '';
  const a = tx.ahora;
  if (tipo === 'plato') return a.cuenta(valor, meta);
  if (tipo === 'terraza') return a.mesa(0);
  if (tipo === 'objeto') return a.cuenta(0, 1);
  if (tipo === 'mesa') return a.mesa(valor);
  if (tipo === 'espera') return a.cola;
  if (valor === null) return a.nada;
  if (tipo === 'seccion') return a.balda(Math.floor(valor * 100));
  if (tipo === 'rapidez') return a.minutos(String(Math.ceil(valor)));
  if (tipo === 'precio') return a.precio(Math.ceil(valor * 100));
  if (tipo === 'fama') return a.fama(formatearEstrellas(valor));
  return a.nivel(pct(valor, meta));
}

/** Las tres cosas en que se fija un personaje y cómo está el local ahora para la hora de esa visita: [{ tipo, ok, texto, ahora }]. */
export function pruebaEnLocal(local, personaje, intervalo, stats) {
  return pasarPrueba(local, personaje, franjaDeVisita(intervalo), stats)
    .map((r, k) => ({ tipo: r.tipo, ok: r.ok, texto: textoPrueba(personaje.prueba[k], personaje.linea), ahora: textoAhora(r) }));
}

// ---------- Quién viene hoy ----------

/**
 * Los especiales de hoy en la línea del local que se juega, por orden de llegada:
 * [{ id, personaje, hora, situacion: 'vendra' | 'aqui' | 'otro' | 'pasado', donde (nombre del local o null), tuyo (viene fijo al tuyo),
 *    intervalo, fin (si está dentro) }]
 */
export function visitasDeHoy(estado) {
  if (!estado?.barrio?.especiales) return [];
  const local = estado.locales[estado.jugador];
  const { desde, enCurso } = estado.barrio.especiales;
  const visitas = visitasDelDia(estado, diaDeIntervalo(estado.intervalo), idNegocio(local)).filter((v) => v.intervalo >= desde);
  // Quien ha entrado y ya no sale en la lista de hoy (cambió la calle, o ha venido con el modo desarrollador).
  for (const v of enCurso) if (v.linea === idNegocio(local) && !visitas.some((x) => x.id === v.id)) visitas.push({ id: v.id, linea: v.linea, intervalo: v.desde });
  return visitas.filter((v) => personajeDe(v.id)).map((v) => {
    const dentro = enCurso.find((x) => x.id === v.id) ?? null;
    const situacion = dentro ? (dentro.local === estado.jugador ? 'aqui' : 'otro') : v.intervalo >= estado.intervalo ? 'vendra' : 'pasado';
    return {
      id: v.id, personaje: personajeDe(v.id), hora: textoHora(v.intervalo), situacion, intervalo: v.intervalo, fin: dentro?.fin ?? null,
      donde: dentro ? estado.locales[dentro.local]?.nombre ?? null : null,
      tuyo: Boolean(v.fijo) && esFiel(local, personajeDe(v.id)),
    };
  });
}

/** «🌟 Hoy se esperan por la calle: …», o null si hoy no viene nadie más. */
export function textoInicioEspeciales(estado) {
  const quedan = visitasDeHoy(estado).filter((v) => v.situacion === 'vendra');
  return quedan.length ? tx.inicioDia(unir(quedan.map((v) => `${v.personaje.icono} ${v.personaje.nombre} (${tx.aEsoDe(v.hora)})`))) : null;
}

// ---------- Avisos, novedades y reseñas ----------

export const textoLlegada = (p) => tx.llegaTuLocal(p.icono, p.nombre, varios(p));
export const tituloFicha = (p) => tx.fichaTitulo(p.nombre, varios(p));
export const textoFiel = (p) => tx.nuevoFiel(p.icono, p.nombre, varios(p));
/** Al irse de tu local: la nota y, si la hay, la propina. `r`: la entrada del registro. */
export const textoDespedida = (p, r) => `${tx.seVa(p.icono, p.nombre, estrellas(r.estrellas), varios(p))}${r.propina ? `. ${tx.propina(formatearMonedas(r.propina))}` : '.'}`;

/** Lo que deja además de la propina: gente que viene por él (Luna) o que se hable de tu local (la crítica…). null si nada. */
export function textoEfecto(p, n) {
  if (n >= ESTRELLAS_BUENA && p.promo) return tx.promo(Math.round((ATRACCION_PROMO - 1) * 100), duracionReal(DURA_PROMO));
  const puntos = n < ESTRELLAS_BUENA ? -p.famaMal : n >= 5 ? p.fama : p.fama / 2;
  if (!puntos) return null;
  const cifra = `${puntos > 0 ? '+' : '−'}${String(Math.round(Math.abs(puntos) * 100) / 100).replace('.', ',')}`;
  return `${p.icono} ${tx.comentado(cifra, duracionReal(DURA_COMENTARIO))}`;
}

/** Novedad de la calle: «Doña Rosario, la crítica, ha estado en La Ola: ★★★★★.»; null si la entrada no es de un especial. */
export function textoNovedadEspecial(r, nombreLocal) {
  if (r?.tipo !== 'especial') return null;
  const p = personajeDe(r.id);
  const quien = p ? `${p.nombre}, ${tx.personajes[p.id].quien},` : tx.causa;
  return tx.novedad(quien, nombreLocal, estrellas(Math.max(1, Math.min(5, r.estrellas))), Boolean(p) && varios(p));
}

export const iconoNovedadEspecial = (r) => (r?.tipo === 'especial' ? personajeDe(r.id)?.icono ?? '🌟' : '');

/** Lo que escribe un especial en su reseña (con lo que le ha fallado, si algo). null si no es de un especial conocido. */
export function textoResenaEspecial(r) {
  const p = personajeDe(r?.especial);
  if (!p) return null;
  const t = tx.personajes[p.id];
  const texto = elegir(r.estrellas >= 4 ? t.bien : t.mal, r.frase);
  const falta = Object.hasOwn(tx.faltas, r.falta ?? '') ? tx.faltas[r.falta] : '';
  return r.estrellas >= 4 || !falta ? texto : `${texto} ${falta}`;
}

/** Frase de «Mientras no estabas» con los que vinieron (resumen.especiales de avanzar); null si no vino nadie. */
export function textoEspecialesAusencia(resumen) {
  const lista = (resumen?.especiales ?? []).filter((v) => personajeDe(v.id));
  if (!lista.length) return null;
  const propina = lista.reduce((a, v) => a + v.propina, 0);
  const ultimos = lista.slice(-4).map((v) => `${personajeDe(v.id).icono} ${personajeDe(v.id).nombre} ${estrellas(v.estrellas)}`);
  return tx.ausencia(lista.length, `${lista.length > 4 ? '… ' : ''}${unir(ultimos)}`, propina > 0 ? formatearMonedas(propina) : '');
}

// ---------- Álbum ----------

/** Cuántos ha conocido ese local de todos los que hay: { n, total }. */
export function cuentaAlbum(local) {
  return { n: IDS_ESPECIALES.filter((id) => conocido(local, id)).length, total: IDS_ESPECIALES.length };
}

const horaDe = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

/** Los personajes de una línea para el álbum; de los que no se conocen, solo la pista y la hora. */
export function fichasAlbum(local, linea) {
  return especialesDe(linea).map((p) => {
    const c = conocido(local, p.id);
    const t = tx.personajes[p.id];
    const hora = tx.album.suele(horaDe(p.horas[0]), horaDe(p.horas[1]));
    if (!c) return { id: p.id, conocido: false, nombre: tx.album.desconocido, texto: t.pista, hora };
    const falta = rachaParaFiel(p) - c.racha;
    return {
      id: p.id, conocido: true, icono: p.icono, nombre: p.nombre, quien: t.quien, texto: t.historia, hora, busca: p.prueba.map((x) => textoPrueba(x, linea)),
      cuenta: [tx.album.veces(c.veces), tx.album.mejor(estrellas(c.mejor)), ...(c.veces > 1 ? [tx.album.ultima(estrellas(c.estrellas))] : [])].join(' · '),
      fiel: falta <= 0, estadoFiel: falta <= 0 ? tx.album.fiel : tx.album.haciaFiel(falta), corazones: Math.min(c.racha, rachaParaFiel(p)), metaFiel: rachaParaFiel(p),
    };
  });
}
