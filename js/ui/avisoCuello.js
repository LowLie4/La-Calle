// Aviso al colocar un mueble: «esta mesa empeora el cuello de botella». Solo visual: calcula la capacidad del local
// con el mueble ya puesto (sobre una copia, sin tocar el estado) y la compara con la de ahora. Las cifras son las de la
// pestaña Local (preparación media de 8 minutos), para que el jugador reconozca lo que lee.
import { analizarPlano } from '../sim/plano.js';
import { limitesCapacidad } from '../sim/local.js';
import { LINEA_COMERCIO } from '../sim/datos/prestigio.js';

/** Menos que esto no se avisa: es ruido de redondeo, no una pérdida real. */
export const PERDIDA_MINIMA = 0.05;
const PREPARACION = 8;

/** Copia barata del local con el plano cambiado (lo demás se comparte y no se toca). */
function copiaConPlano(local, objetos, siguienteUid = local.plano.siguienteUid) {
  return { ...local, plano: { ...local.plano, objetos, siguienteUid } };
}

function medir(local) {
  const analisis = analizarPlano(local);
  const lim = limitesCapacidad(local, PREPARACION, analisis);
  const partes = Object.keys(lim);
  let parte = partes[0];
  for (const k of partes) if (lim[k] < lim[parte]) parte = k;
  return { capacidad: lim[parte], parte, distancia: analisis.distanciaMedia };
}

/**
 * Qué pasa con la capacidad si el mueble queda en esa casilla. `uid` solo se da al mover uno que ya está puesto.
 * Devuelve null si no hay nada que avisar (la capacidad no baja, o el local es un comercio, que tiene otras cuentas);
 * si no, { antes, despues, parte, distAntes, distDespues }: capacidad de ahora y de después, la parte que frenaría
 * entonces (mesas, cocina, sala o fregado) y la distancia media al pase de ahora y de después.
 */
export function efectoDeColocar(local, { tipo, zona, x, y, rot, uid = null }) {
  if (local.linea === LINEA_COMERCIO) return null;
  const objetos = local.plano.objetos;
  let nuevos;
  if (uid !== null) {
    const o = objetos.find((obj) => obj.uid === uid);
    if (!o) return null;
    nuevos = objetos.map((obj) => (obj.uid === uid ? { ...obj, x, y, rot } : obj));
  } else {
    nuevos = [...objetos, { uid: local.plano.siguienteUid, tipo, zona, x, y, rot }];
  }
  const antes = medir(local);
  const despues = medir(copiaConPlano(local, nuevos, local.plano.siguienteUid + 1));
  if (despues.capacidad >= antes.capacidad - PERDIDA_MINIMA) return null;
  return {
    antes: antes.capacidad, despues: despues.capacidad, parte: despues.parte,
    distAntes: antes.distancia, distDespues: despues.distancia,
  };
}

/** Frase del aviso (o '' si no hay nada que avisar). `nombres`: los nombres de las partes (T.limites). */
export function textoAvisoCuello(efecto, nombres) {
  if (!efecto) return '';
  const de = efecto.antes.toFixed(1);
  const a = efecto.despues.toFixed(1);
  const lejos = efecto.distDespues > efecto.distAntes + 0.05;
  const distancia = lejos ? ` La distancia media al pase pasa de ${efecto.distAntes.toFixed(1)} a ${efecto.distDespues.toFixed(1)} casillas.` : '';
  const quien = efecto.parte === 'sala' ? 'Tus camareros ya frenan' : `Te frena: ${(nombres[efecto.parte] ?? efecto.parte).toLowerCase()}`;
  return `⚠️ ${quien}: así la capacidad pasaría de ${de} a ${a}.${distancia}`;
}
