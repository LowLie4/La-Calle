// El negocio del restaurante: su lógica dentro del motor. El contrato (qué es cada función) está en negocios/index.js
// y sus catálogos, en datos/negocios.js. La capacidad y las estadísticas están en local.js y el análisis del plano, en
// plano.js; aquí está lo demás: qué pide un cliente, cómo valora la comida, de qué se queja y en qué se fijan los
// vecinos automáticos.
//
// Los ganchos que no usa valen null y el motor se los salta: nada de multiplicar por 1 ni de sumar 0. El orden de las
// operaciones forma parte del resultado (coma flotante): no se reagrupan (herramientas/huella-motor.mjs lo comprueba).
import { DATOS_NEGOCIOS } from '../datos/negocios.js';
import { PLATOS, IDS_PLATOS, platoDisponibleEnFranja } from '../datos/platos.js';
import {
  limitesCapacidad, limitesRestaurante, estadisticasRestaurante, PARTES_RESTAURANTE, multiplicadorLocal,
} from '../local.js';
import { analizarPlanoRestaurante, costeSitioRestaurante } from '../plano.js';
import { holguraFregado } from '../eventos.js';

/** Pedido medio: media de los platos ponderada por gusto y por lo asequibles que resultan (pedidoMedio, clientes.js). */
function pedidoMedio(local, perfil, franja, calidadMult, conReparto) {
  const reparto = conReparto ? [] : null;
  let sw = 0, precio = 0, coste = 0, calidad = 0, valor = 0, gusto = 0, preparacion = 0;
  const mult = multiplicadorLocal(local) / 100; // precios y costes de referencia de esta categoría
  const presupuesto = perfil.presupuesto * mult;
  for (const id of IDS_PLATOS) {
    const estado = local.platos[id];
    if (!estado || !estado.desbloqueado || !estado.activo) continue;
    const p = PLATOS[id];
    if (!platoDisponibleEnFranja(p, franja)) continue;
    const g = perfil.gustos[p.categoria] ?? 0;
    const r = estado.precio <= presupuesto ? 1 : presupuesto / estado.precio;
    const w = (0.2 + g) * r * r;
    sw += w;
    precio += w * estado.precio;
    coste += w * p.coste * mult;
    calidad += w * p.calidad * calidadMult;
    valor += w * ((calidadMult * p.precioRef * mult) / estado.precio);
    gusto += w * g;
    preparacion += w * p.preparacion;
    if (reparto) reparto.push([id, w]);
  }
  if (sw === 0) return null;
  if (reparto) for (const r of reparto) r[1] /= sw;
  return {
    ...(reparto ? { reparto } : {}),
    precio: precio / sw,
    coste: coste / sw,
    calidad: calidad / sw,
    valor: valor / sw,
    gusto: gusto / sw,
    preparacion: preparacion / sw,
  };
}

/** Valoración (1–5) por la calidad, el ambiente y la espera. */
function valoracion(f, pedido, espera, factorEspera, extra) {
  const v = 1.5 + 1.1 * Math.min(f.calidad, 2.5) + 0.35 * Math.min(f.ambiente, 2.5) - 0.35 * factorEspera * Math.min(espera, 3) + extra;
  return Math.min(5, Math.max(1, v));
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
 * Falta de platos limpios (0–1): cuánto se queda el fregado por debajo del resto del local cuando hay más gente
 * de la que se puede atender. 0 si el fregado no es el cuello de botella.
 */
export function faltaLimpieza(local, preparacionMedia, analisis, saturacion) {
  const l = limitesCapacidad(local, preparacionMedia, analisis);
  const otros = Math.min(l.mesas, l.cocina, l.sala);
  if (otros <= 0 || l.fregado >= otros) return 0;
  return (1 - l.fregado / otros) * Math.min(1, saturacion);
}

// --- Vecinos automáticos -------------------------------------------------------------------------------

/** Qué compras alivian cada cuello de botella. */
const AYUDA = {
  mesas: new Set(['mesa_2', 'mesa_4', 'mesa_6', 'barra', 'mesa_terraza', 'ampliacion', 'terraza']),
  cocina: new Set(['fogon', 'cocinero', 'utensilios', 'paellera', 'horno', 'freidora', 'jefe']),
  sala: new Set(['camarero']),
  fregado: new Set(['fregadero', 'friegaplatos']),
};

/** Personal que no tendría con qué trabajar: cada cocinero necesita fuegos y cada friegaplatos, un fregadero. */
function sinTrabajo(local, id, analisis) {
  const n = local.niveles;
  if (id === 'cocinero' && 2 * (1 + n.cocinero) > analisis.fogones) return true;
  return id === 'friegaplatos' && n.friegaplatos >= analisis.fregaderos;
}

/** El personal que piden las misiones necesita con qué trabajar: añade a `ids` los fogones y fregaderos que faltan. */
function equipoDelPersonal(local, ids, analisis) {
  if (ids.has('cocinero') && 2 * (2 + local.niveles.cocinero) > analisis.fogones) ids.add('fogon');
  if (ids.has('friegaplatos') && local.niveles.friegaplatos >= analisis.fregaderos) ids.add('fregadero');
}

export const restaurante = {
  ...DATOS_NEGOCIOS.restaurante,
  estadoInicial: null,
  analizar: analizarPlanoRestaurante,
  costeSitio: costeSitioRestaurante,
  limites: limitesRestaurante,
  partesCapacidad: PARTES_RESTAURANTE,
  estadisticas: estadisticasRestaurante,
  alCerrarDia: null,
  alEmpezarIntervalo: null,
  pedidoMedio,
  factoresExtra: null,
  vender: null,
  valoracion,
  motivosQueja,
  falta: faltaLimpieza,
  holguraSanidad: holguraFregado,
  valorMision: null,
  textoMision: null,
  detalleResena: null,
  bots: { ayuda: AYUDA, objetosPlazas: ['mesa_2', 'mesa_4', 'barra'], sinTrabajo, equipoDelPersonal },
};
