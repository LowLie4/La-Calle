// Lo que las vistas 3D necesitan saber de los clientes especiales, sacado del estado (sin DOM ni three): quién está dentro de un
// local y quién va o viene por la acera. Todo depende del estado y de la hora: no guarda nada y al recargar se ve lo mismo.
import { ESPECIALES } from '../sim/datos/especiales.js';

/** Intervalos que tarda en llegar a la puerta por la acera, y en irse. */
export const PASEO = 1.4;
/** Hasta cuándo se considera recién llegado (entra andando en vez de aparecer ya sentado). */
const RECIEN = PASEO + 1;

const conocida = (id) => Object.hasOwn(ESPECIALES, id);

/**
 * Los que están dentro del local k. `ahora`: la hora en intervalos, con decimales. Cada uno: { id, grupo, icono, recien }.
 * Un especial que entra en el intervalo i se ve desde el i + 1 (la simulación ya lo ha pasado) y llega a la puerta PASEO después.
 */
export function especialesDentro(estado, k, ahora) {
  return (estado.barrio.especiales?.enCurso ?? [])
    .filter((v) => v.local === k && conocida(v.id) && ahora >= v.desde + 1)
    .map((v) => ({ id: v.id, grupo: ESPECIALES[v.id].grupo, icono: ESPECIALES[v.id].icono, recien: ahora < v.desde + 1 + RECIEN }));
}

/** Las estrellas que ha dejado ese personaje al irse del local k hace un momento, o null. */
export function estrellasAlSalir(estado, k, id) {
  for (let n = estado.registro.length - 1; n >= 0; n--) {
    const r = estado.registro[n];
    if (r.intervalo < estado.intervalo - 6) return null;
    if (r.tipo === 'especial' && r.local === k && r.id === id) return r.estrellas;
  }
  return null;
}

/** De qué lado de la calle viene (−1 o 1): siempre el mismo para la misma visita. */
const ladoDe = (id, desde) => ((id.length * 7 + id.charCodeAt(0) + desde) % 2 ? 1 : -1);

/**
 * Los que se ven en la acera: [{ clave, id, grupo, icono, local, lado, fase: 'llega' | 'sale', p (0–1), estrellas (al salir) }].
 */
export function especialesEnLaCalle(estado, ahora) {
  const lista = [];
  for (const v of estado.barrio.especiales?.enCurso ?? []) {
    const p = (ahora - (v.desde + 1)) / PASEO;
    if (!conocida(v.id) || p < 0 || p >= 1) continue;
    const { grupo, icono } = ESPECIALES[v.id];
    lista.push({ clave: `${v.id}:${v.desde}:llega`, id: v.id, grupo, icono, local: v.local, lado: ladoDe(v.id, v.desde), fase: 'llega', p, estrellas: null });
  }
  for (let n = estado.registro.length - 1; n >= 0 && estado.registro[n].intervalo > ahora - 6; n--) {
    const r = estado.registro[n];
    const p = (ahora - (r.intervalo + 1)) / PASEO;
    if (r.tipo !== 'especial' || !conocida(r.id) || p < 0 || p >= 1) continue;
    const { grupo, icono } = ESPECIALES[r.id];
    lista.push({ clave: `${r.id}:${r.intervalo}:sale`, id: r.id, grupo, icono, local: r.local, lado: ladoDe(r.id, r.intervalo), fase: 'sale', p, estrellas: r.estrellas });
  }
  return lista;
}

/** Cara con la que se va: contento, así así o enfadado. */
export const caraDe = (estrellas) => (estrellas >= 5 ? '😍' : estrellas >= 4 ? '😊' : estrellas >= 2 ? '😕' : '😡');
