// Migraciones del estado guardado entre versiones. Nunca se renombran claves: se convierten.
import { crearLocal } from './local.js';
import { autocolocar, insertarObjeto } from './plano.js';
import { IDS_MEJORAS } from './datos/mejoras.js';

/** v1 → v2: las mejoras por niveles de mesas y cocina pasan a ser objetos colocados en el plano. */
function migrarLocalV1(viejo) {
  const n = viejo.niveles ?? {};
  const nuevo = crearLocal(viejo.nombre);
  for (const id of IDS_MEJORAS) {
    if (Number.isInteger(n[id])) nuevo.niveles[id] = n[id];
  }
  nuevo.niveles.terraza = Math.min(3, n.terraza ?? 0);
  nuevo.niveles.ampliacion = Math.min(8, n.ampliacion ?? 0);
  // Objetos que tenía como niveles (además de lo que trae el local inicial).
  const objetos = [
    ['fogon', n.fogon ?? 0], ['mesa_2', n.mesas ?? 0], ['barra', n.barra ?? 0], ['planta', n.decoracion ?? 0],
    ['freidora', n.freidora ?? 0], ['horno', n.horno ?? 0], ['camara', n.camara ?? 0], ['paellera', n.paellera ?? 0],
    ['mesa_terraza', n.terraza ?? 0],
  ];
  for (const [tipo, cantidad] of objetos) {
    for (let k = 0; k < cantidad; k++) {
      nuevo.poseidos[tipo] = (nuevo.poseidos[tipo] ?? 0) + 1;
      const p = autocolocar(nuevo, tipo);
      if (p) insertarObjeto(nuevo, tipo, p.zona, p.x, p.y, p.rot);
      else nuevo.almacen[tipo] = (nuevo.almacen[tipo] ?? 0) + 1;
    }
  }
  for (const clave of ['dinero', 'restoCentimos', 'platos', 'estilo', 'fama', 'cola', 'espera', 'stats']) {
    if (viejo[clave] !== undefined) nuevo[clave] = viejo[clave];
  }
  return nuevo;
}

export function migrarEstado(version, estado) {
  let e = estado;
  let v = version;
  if (v === 1) {
    e = { ...e, version: 2, locales: e.locales.map(migrarLocalV1) };
    if (e.inicio === undefined) e.inicio = e.intervalo;
    v = 2;
  }
  return v === 2 ? e : null;
}
