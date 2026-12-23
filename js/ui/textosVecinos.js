// Textos y lecturas de las acciones de buen vecino para la interfaz (docs/sabotaje.md, secciones 7.1 y 15). Sin DOM: solo
// devuelve textos y datos, así que se puede probar sin navegador. Las reglas están en js/sim/vecinos.js y js/sim/sabotajes.js.
import { T } from '../textos.js';
import { IDS_PLATOS, PLATOS } from '../sim/datos/platos.js';
import { admiteVecindad, alianzaDe, propuestaDe, sonAliados, recomendacionActiva } from '../sim/vecinos.js';
import { sabotajeActivo, sabotajesPermitidos } from '../sim/sabotajes.js';
import { datosUi, duracionReal } from './textosSabotajes.js';

const tx = T.vecinos;
const nombreDe = (estado, k) => estado.locales[k]?.nombre ?? tx.vecino;

/** ¿Se puede tratar con el local k desde esta partida? Solo con otra persona cuyo negocio lo admita. */
export function vecinoValido(estado, k) {
  return k !== estado.jugador && admiteVecindad(estado.locales[k]) && admiteVecindad(estado.locales[estado.jugador]);
}

/**
 * Cómo se relaciona el jugador con el local k ahora: { aliado, fin (intervalo en que acaba la alianza, o null), propone (él te
 * ha propuesto una), propuesta (tú a él), otraAlianza (tiene una con otro), sabotaje (el activo que podrías arreglarle) }.
 */
export function relacionCon(estado, k) {
  const i = estado.intervalo;
  const aliado = sonAliados(estado, estado.jugador, k, i);
  const alianza = alianzaDe(estado, k, i);
  return {
    aliado,
    fin: aliado ? alianza.fin : null,
    propone: propuestaDe(estado.locales[k], i) === estado.jugador,
    propuesta: propuestaDe(estado.locales[estado.jugador], i) === k,
    otraAlianza: !aliado && alianza !== null,
    sabotaje: sabotajesPermitidos(estado) ? sabotajeActivo(estado.locales[k]) : null,
  };
}

/** Texto del botón que abre «Buen vecino» para el local k: avisa de lo que hay pendiente con él. */
export function textoBoton(estado, k) {
  const r = relacionCon(estado, k);
  if (r.propone) return tx.botonPropone;
  if (r.sabotaje) return tx.botonAyuda;
  return tx.boton;
}

/** Etiquetas del local k en la pestaña Calle: [{ id, texto, titulo }] (sin escapar). */
export function etiquetasVecino(estado, k) {
  const l = estado.locales[k];
  const i = estado.intervalo;
  if (!admiteVecindad(l)) return [];
  const lista = [];
  const alianza = alianzaDe(estado, k, i);
  if (alianza) {
    const otro = nombreDe(estado, alianza.a === k ? alianza.b : alianza.a);
    lista.push({ id: 'alianza', texto: tx.etiquetas.alianza(otro), titulo: alianza.fin === null ? tx.etiquetas.alianzaTitulo : tx.etiquetas.alianzaAcaba(duracionReal(alianza.fin - i)) });
  }
  if (recomendacionActiva(l, i)) lista.push({ id: 'recomendado', texto: tx.etiquetas.recomendado, titulo: tx.etiquetas.recomendadoTitulo });
  const veces = l.vecindad?.mano?.veces ?? 0;
  if (veces > 0) lista.push({ id: 'mano', texto: tx.etiquetas.mano(veces), titulo: tx.etiquetas.manoTitulo(veces) });
  return lista;
}

/** Motivos que pone la interfaz antes de preguntarle al motor. */
export const MOTIVOS_VECINOS = { sinRed: tx.motivos.sinRed, servidorAntiguo: tx.motivos.servidorAntiguo };

/** Icono y ayuda de un motivo del motor (o de la interfaz): { icono, texto, ayuda }. */
export function explicarMotivoVecino(motivo) {
  const texto = String(motivo ?? '');
  if (texto === MOTIVOS_VECINOS.sinRed) return { icono: '📶', texto, ayuda: '' };
  if (/no se permiten sabotajes/.test(texto)) return { icono: '🕊️', texto, ayuda: tx.motivos.ayudaRegla };
  if (/no le hace falta ayuda/.test(texto)) return { icono: '✨', texto, ayuda: '' };
  if (/hace poco|espera/i.test(texto)) return { icono: '⏳', texto, ayuda: '' };
  return { icono: '🔒', texto, ayuda: '' };
}

/** Texto de una novedad de buen vecino, o null si la entrada no es de esos tipos. `nombre` es el local de quien la hizo. */
export function textoNovedadVecinos(estado, r, nombre) {
  const otro = r?.nombreCon ?? nombreDe(estado, r?.con); // nombreCon: el de alguien que ya dejó la calle
  if (r?.tipo === 'mano') return tx.novedades.mano(nombre, otro, datosUi(r.id)?.nombre.toLowerCase() ?? null);
  if (r?.tipo === 'recomendacion') return tx.novedades.recomendacion(nombre, otro);
  if (r?.tipo === 'alianza') return tx.novedades.alianza(nombre, otro);
  if (r?.tipo === 'alianza_rota') return tx.novedades.alianzaRota(nombre, otro);
  return null;
}

/** Lo que lee quien acaba de hacer una de estas acciones (registro y aviso del diálogo), o null si no es de estas. */
export function textoHecho(accion, estado) {
  const nombre = nombreDe(estado, accion.objetivo);
  if (accion.tipo === 'recomendar') return tx.hechos.recomendar(nombre);
  if (accion.tipo === 'echarMano') return tx.hechos.mano(nombre);
  if (accion.tipo === 'alianza') return tx.hechos[accion.paso]?.(nombre) ?? null;
  return null;
}

/**
 * Lo que otros han hecho contigo y se te puede anunciar, sacado del estado: [{ clave, intervalo, texto, sonido }]. La clave es
 * siempre la misma para el mismo suceso: así se anuncia una sola vez aunque el estado se vuelva a recibir.
 */
export function avisosDeVecinos(estado) {
  const yo = estado.jugador;
  const mio = estado.locales[yo];
  if (!mio || mio.bot) return [];
  const i = estado.intervalo;
  const lista = [];
  for (const r of mio.sabotajes?.recibidos ?? []) {
    if (r.ayuda !== undefined) lista.push({ clave: `mano:${r.uid}:${r.fin}`, intervalo: r.fin, texto: tx.avisos.mano(nombreDe(estado, r.ayuda)), sonido: 'mision' });
  }
  const rec = mio.vecindad?.recomendado;
  if (rec && rec.por !== null) lista.push({ clave: `rec:${rec.por}:${rec.intervalo}`, intervalo: rec.intervalo, texto: tx.avisos.recomendado(nombreDe(estado, rec.por)), sonido: 'mision' });
  const no = mio.vecindad?.rechazo;
  if (no) lista.push({ clave: `no:${no.a}:${no.intervalo}`, intervalo: no.intervalo, texto: tx.avisos.rechazo(nombreDe(estado, no.a)), sonido: 'campanilla' });
  estado.locales.forEach((l, k) => {
    if (k === yo || propuestaDe(l, i) !== yo) return;
    const { intervalo } = l.vecindad.propuesta;
    lista.push({ clave: `prop:${k}:${intervalo}`, intervalo, texto: tx.avisos.propuesta(l.nombre), sonido: 'campanilla' });
  });
  for (const x of estado.barrio?.alianzas ?? []) {
    if (x.a === yo) lista.push({ clave: `si:${x.b}:${x.desde}`, intervalo: x.desde, texto: tx.avisos.aceptada(nombreDe(estado, x.b)), sonido: 'mision' });
    if ((x.a === yo || x.b === yo) && x.rompe !== undefined && x.rompe !== yo && i < x.fin) {
      lista.push({ clave: `rota:${x.rompe}:${x.fin}`, intervalo: x.fin, texto: tx.avisos.rota(nombreDe(estado, x.rompe), duracionReal(x.fin - i)), sonido: 'campanilla' });
    }
  }
  return lista;
}

/**
 * Espiar la carta: los platos que sirve ahora `otro` frente a los tuyos, en el orden de siempre.
 * { platos: [{ id, nombre, suyo (céntimos), mio (céntimos, o null si tú no lo sirves), diferencia (suyo − mío, o null) }],
 *   soloMios: [nombre], mediaSuya, mediaMia } (medias en céntimos; 0 sin platos)
 */
export function compararCartas(yo, otro) {
  const sirve = (l, id) => l?.platos?.[id]?.desbloqueado === true && l.platos[id].activo === true;
  const media = (l) => {
    const ids = IDS_PLATOS.filter((id) => sirve(l, id));
    return ids.length ? Math.round(ids.reduce((a, id) => a + l.platos[id].precio, 0) / ids.length) : 0;
  };
  const platos = IDS_PLATOS.filter((id) => sirve(otro, id)).map((id) => {
    const suyo = otro.platos[id].precio;
    const mio = sirve(yo, id) ? yo.platos[id].precio : null;
    return { id, nombre: PLATOS[id].nombre, suyo, mio, diferencia: mio === null ? null : suyo - mio };
  });
  const soloMios = IDS_PLATOS.filter((id) => sirve(yo, id) && !sirve(otro, id)).map((id) => PLATOS[id].nombre);
  return { platos, soloMios, mediaSuya: media(otro), mediaMia: media(yo) };
}
