// Registro de negocios: qué lógica usa el motor con cada local según su línea (local.linea): el restaurante
// y el comercio. Una línea nueva son sus datos (datos/negocios.js), un módulo con este contrato y su alta en NEGOCIOS.
//
// Contrato de cada negocio (los datos se describen en datos/negocios.js). «null»: el motor se salta ese gancho.
//  { ...datos,
//    estadoInicial(local) → campos propios que lleva un local recién abierto, o null
//    analizar(local) → análisis del plano, sin caché (la pone plano.js)
//    costeSitio(analisis) → lo que autocolocar intenta que sea lo menor posible
//    limites(local, preparacionMedia, analisis) → { parte: clientes por intervalo }
//    partesCapacidad: las partes de `limites` que topan el servicio (a igualdad, el cuello de botella es la primera)
//    estadisticas(local, analisis) → las de estadisticasLocal
//    alCerrarDia(local, dia): al empezar un día nuevo, con las stats del que acaba; muta el local; o null
//    alEmpezarIntervalo(local, i, stats): con el local abierto, antes de los pedidos; muta el local; o null
//    pedidoMedio(local, perfil, franja, calidad, conReparto, stats) → pedido, o null si no hay nada que comprar
//      (stats: las estadísticas del local; null si quien llama no las tiene)
//    factoresExtra(local, perfil, pedido, stats) → factores de atracción propios (pesan perfil.pesos[factor]), o null
//    vender(local, lineas, stats): lo servido en el intervalo, [{ id (perfil), s (clientes), pedido }], antes de cobrar.
//      Muta el local y puede cambiar el `pedido` de cada línea por lo que de verdad se vendió; o null
//    valoracion(factores, pedido, espera, factorEspera, extra, local) → 1–5
//    motivosQueja(muestra, ctx) → { causa: peso } con las causas de `causasQueja`
//    falta(local, preparacionMedia, analisis, saturacion) → 0–1, lo que va en ctx.limpieza de motivosQueja
//    holguraSanidad(limites, local, analisis) → holgura en la inspección de sanidad (eventos.js)
//    valorMision(local, mision, analisis) → valor actual de los tipos de misión propios (misiones.js), o null
//    textoMision(mision) → texto de una misión si aquí se dice de otra manera (o null), o null
//    detalleResena(muestra, causa) → campos de más para una reseña (sin gastar números del generador), o null
//    bots: { ayuda: { parte: Set de compras que la alivian }, objetosPlazas, sinTrabajo(local, id, analisis),
//            equipoDelPersonal(local, ids, analisis),
//            cuello?(local, analisis) → qué frena al local, si no basta con mirar partesCapacidad }
//      → en qué se fijan los vecinos automáticos (bots.js)
//  }
import { idNegocio } from '../datos/negocios.js';
import { registrarAnalizador } from '../plano.js';
import { registrarCalculos } from '../local.js';
import { restaurante } from './restaurante.js';
import { comercio } from './comercio.js';

/** Negocios por línea. El orden es el de recorrido de los mercados de la calle (intervalo.js). */
export const NEGOCIOS = { restaurante, comercio };

/** Negocio de un local (sin línea, o con una que no está registrada, el restaurante). */
export function negocioDe(local) {
  return NEGOCIOS[idNegocio(local)];
}

for (const [linea, negocio] of Object.entries(NEGOCIOS)) {
  registrarAnalizador(linea, negocio.analizar, negocio.costeSitio);
  registrarCalculos(linea, negocio);
}
