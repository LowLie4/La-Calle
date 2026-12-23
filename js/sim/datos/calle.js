// Tamaño de una calle. Lo comparten el servidor (servidor/sync.js) y la interfaz; la simulación no lo necesita: sus cuentas
// salen de cuántos locales hay (intervalo.js), así que una calle de 6 da lo mismo sea cual sea este límite.
//
// 8 es también el tope de la base de datos (`miembros.indice`, de 0 a 7, en la migración 20261217120000): para pasar de 8
// hace falta otra migración. Los números de por qué 8 están en docs/supabase.md, «Calles de 8 locales».

/** Locales de una calle con amigos, como mucho. Nace con el tuyo y de 0 a BOTS_POR_CALLE vecinos (datos/bots.js) y crece con cada amigo. */
export const MAX_LOCALES = 8;
