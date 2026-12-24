// Estado de un local y sus estadísticas derivadas (capacidad, calidad, ambiente…), calculadas a partir
// del plano (objetos colocados) y de las mejoras por niveles.
//
// Los catálogos salen de la línea de negocio del local (datos/negocios.js) y las cuentas de capacidad y estadísticas
// las pone cada negocio con registrarCalculos. Las del restaurante están aquí y vienen ya registradas.
import { MEJORAS } from './datos/mejoras.js';
import { PLATOS } from './datos/platos.js';
import { IDS_PERFILES } from './datos/perfiles.js';
import { datosNegocio, idNegocio } from './datos/negocios.js';
import { analizarPlano, planoInicial, MAX_CAMARAS_UTILES } from './plano.js';
import { NIVEL_MAX_OBJETO } from './datos/objetos.js';
import { aparienciaInicial } from './datos/apariencia.js';
import { factorCostesPrestigio, valorPrestigio, bonoPrestigio, LINEA_RESTAURANTE } from './datos/prestigio.js';

export const DINERO_INICIAL = 2000; // 20 monedas
export const FAMA_INICIAL = 3;
export const DURACION_COMIDA = 35; // minutos de juego que ocupa una mesa
export { MAX_CAMARAS_UTILES };

// --- Economía por categoría ---------------------------------------------------------------------------
// Un local de más categoría cobra más por lo mismo (multiplicadorLocal), pero le cuesta casi otro tanto
// montarse (multiplicadorCostes) y sus clientes son más exigentes (exigenciaLocal, en clientes.js): cada
// categoría es más difícil y más larga que la anterior. Todos los multiplicadores van en tantos por cien. Las funciones aceptan el local (o
// cualquier objeto con `categoria` y, si no es un restaurante, `linea`); sin local, valen las cifras del bar de
// barrio (categoría 0).

function datosCategoria(local) {
  const { categorias } = datosNegocio(local);
  return categorias[local?.categoria ?? 0] ?? categorias[0];
}

/** Escala una cantidad en céntimos por un multiplicador en tantos por cien (entero, redondeado hacia abajo). */
export function escalar(centimos, multiplicador) {
  return Math.floor((centimos * multiplicador) / 100);
}

/** Cuánto más cobra (y paga en ingredientes) este local que un bar de barrio, en tantos por cien. */
export function multiplicadorLocal(local) {
  return datosCategoria(local).multiplicador;
}

/**
 * Escala de los precios de referencia y del coste de cada producto, en tantos por cien. En un restaurante es
 * multiplicadorLocal; una categoría con el campo `precios` los separa (allí se gana por vender más, no más caro).
 */
export function multiplicadorPrecios(local) {
  const cat = datosCategoria(local);
  return cat.precios ?? cat.multiplicador;
}

/**
 * Cuánto más le cuestan las mejoras, objetos, recetas, sueldos y estilos que a un bar, en tantos por cien. Con
 * prestigio (datos/prestigio.js), cada vuelta hecha lo encarece y los proveedores de confianza lo rebajan; sin
 * prestigio el factor es 100 y la cifra es exactamente la de la categoría.
 */
export function multiplicadorCostes(local) {
  return escalar(datosCategoria(local).costes, factorCostesPrestigio(local));
}

/** Lo exigentes que son los clientes de este local frente a los de un bar, en tantos por cien. */
export function exigenciaLocal(local) {
  return datosCategoria(local).exigencia;
}

/** Precio de referencia de un plato en este local (céntimos). */
export function precioReferencia(idPlato, local) {
  return escalar(PLATOS[idPlato].precioRef, multiplicadorPrecios(local));
}

/** Coste de los ingredientes de un plato en este local (céntimos por ración). */
export function costePlato(idPlato, local) {
  return escalar(PLATOS[idPlato].coste, multiplicadorPrecios(local));
}

/** Lo que cuesta investigar una receta en este local (céntimos). El recetario de la familia (prestigio) lo rebaja. */
export function costeInvestigacion(idPlato, local) {
  return escalar(escalar(PLATOS[idPlato].investigacion, multiplicadorCostes(local)), 100 - valorPrestigio(local, 'recetario'));
}

/**
 * Nivel máximo de la mejora `id` en este local: el límite de su categoría (datos/categorias.js) o, si la
 * categoría no la limita, su máximo real (datos/mejoras.js). Nunca pasa del máximo real.
 */
export function maxMejora(id, local) {
  const real = MEJORAS[id].max;
  const limite = datosCategoria(local).limites?.[id];
  return limite === undefined ? real : Math.min(limite, real);
}

/** ¿Está la mejora al máximo de este local? (Un nivel por encima del límite, de una partida antigua, también.) */
export function mejoraAlMaximo(id, local) {
  return local.niveles[id] >= maxMejora(id, local);
}

/** Nivel máximo al que se pueden mejorar los muebles en este local (`nivelMueble` de su categoría). */
export function maxNivelObjeto(local) {
  return Math.min(NIVEL_MAX_OBJETO, datosCategoria(local).nivelMueble ?? NIVEL_MAX_OBJETO);
}

/** Sueldo por día y por nivel de una mejora de personal en este local (céntimos; 0 si no es personal). */
export function sueldoMejora(id, local) {
  const sueldo = escalar(MEJORAS[id].sueldo, multiplicadorCostes(local));
  const rebaja = bonoPrestigio(local, 'sueldos');
  return rebaja > 0 ? escalar(sueldo, 100 - rebaja) : sueldo;
}

/** Dinero con el que se abre un local de esa categoría (y línea de negocio). */
export function dineroInicial(categoria = 0, linea = LINEA_RESTAURANTE) {
  return escalar(DINERO_INICIAL, multiplicadorCostes({ linea, categoria }));
}

/**
 * categoria: índice en las categorías de su línea (0 = bar de barrio). linea: línea de negocio
 * (datos/negocios.js). El prestigio no va aquí: es de la persona (crearEstado, el servidor y prestigiar lo ponen).
 */
export function crearLocal(nombre, categoria = 0, linea = LINEA_RESTAURANTE) {
  const cat = { linea, categoria };
  const { idsMejoras, idsProductos } = datosNegocio(cat);
  const niveles = Object.fromEntries(idsMejoras.map((id) => [id, 0]));
  const platos = Object.fromEntries(idsProductos.map((id) => {
    const p = PLATOS[id];
    return [id, { desbloqueado: p.inicial, activo: p.inicial, precio: precioReferencia(id, cat) }];
  }));
  const plano = planoInicial(cat);
  const poseidos = {};
  for (const o of plano.objetos) poseidos[o.tipo] = (poseidos[o.tipo] ?? 0) + 1;
  const local = {
    nombre,
    dinero: dineroInicial(categoria, linea),
    restoCentimos: 0,
    niveles,
    platos,
    plano,
    almacen: {}, // tipo → unidades guardadas sin colocar
    poseidos, // tipo → unidades que tienes (colocadas + almacén); encarece la siguiente
    estilo: 'taberna',
    apariencia: aparienciaInicial(), // aspecto cosmético (datos/apariencia.js); se cambia con la acción personalizar
    fama: FAMA_INICIAL,
    cola: Object.fromEntries(IDS_PERFILES.map((id) => [id, 0])),
    espera: 0,
    linea, // línea de negocio (datos/prestigio.js); el prestigio decide la del local siguiente
    categoria, // índice en las categorías de su línea; sube con la acción subirCategoria
    records: { mejorDiaClientes: 0, mejorDiaIngresos: 0, mejorFama: 0 }, // de este local (para las misiones)
    historial: [], // locales anteriores: { linea? (sin ella, un restaurante), categoria, clientes, ingresos, invertido }
    minijuegos: { dia: -1, hechos: 0, ultimo: null }, // límites de los minijuegos de ayuda (minijuegos.js)
  };
  const { estadoInicial } = calculosDe(local);
  if (estadoInicial) Object.assign(local, estadoInicial(local)); // campos propios de su línea (el restaurante no tiene)
  return local;
}

/**
 * ¿Se cumple el requisito de una receta (o de un proveedor)? Además de { objeto, cantidad } o { mejora, nivel }, un
 * producto de comercio pide un mueble de su sección que sirva ({ seccion }).
 */
export function cumpleRequisito(local, requiere, analisis = analizarPlano(local)) {
  if (!requiere) return true;
  if (requiere.seccion) {
    if (!(analisis.capacidadSeccion?.[requiere.seccion] > 0)) return false;
    if (!requiere.objeto && !requiere.mejora) return true;
  }
  if (requiere.objeto) return (analisis.colocados[requiere.objeto] ?? 0) >= requiere.cantidad;
  return local.niveles[requiere.mejora] >= requiere.nivel;
}

/**
 * Atractivo de la fachada: crece con rendimientos decrecientes (de 0,7 hasta 1,5). Con «Nombre conocido»
 * y otros nodos del árbol (prestigio) sube un tanto por cien; sin ellos la cuenta es la de siempre.
 */
export function visibilidad(local, franja) {
  const n = local.niveles;
  const luces = franja === 'cena' || franja === 'noche' ? n.luces * 2 : n.luces;
  const puntos = n.rotulo + n.toldo + n.escaparate + luces;
  const base = 0.7 + (0.8 * puntos) / (puntos + 10);
  const extra = valorPrestigio(local, 'nombre_conocido') + bonoPrestigio(local, 'atractivo');
  return extra > 0 ? base * (1 + extra / 100) : base;
}

/** Multiplicador de lo que paga cada cliente por las propinas y los demás ingresos del árbol del prestigio (1 sin ninguno). */
export function factorPropinasPrestigio(local) {
  const extra = valorPrestigio(local, 'propinas') + bonoPrestigio(local, 'ingresos');
  return extra > 0 ? 1 + extra / 100 : 1;
}

/** La distancia media del pase a las mesas frena a los camareros. */
export function factorDistancia(distanciaMedia) {
  return 1 / (1 + 0.05 * Math.max(0, distanciaMedia - 2));
}

/** Parte del tiempo de un viaje sin distancia extra que también es andar. */
export const PASEO_BASE = 0.3;

/**
 * Lo mismo que factorDistancia con la «Ruta combinada» del árbol: quien encadena recados se ahorra una fracción `r` (0–1) de
 * TODO el paseo, el extra por la distancia y el que ya va en el tiempo base. Nunca pasa de 1 / (1 − r) veces lo normal y rinde
 * más cuanto más lejos están las mesas (docs/arbol-prestigio.md, 4.2). Sin el nodo, la cuenta es la de siempre.
 */
export function factorRuta(distanciaMedia, r) {
  if (!(r > 0)) return factorDistancia(distanciaMedia);
  const paseo = 0.05 * Math.max(0, distanciaMedia - 2);
  return 1 / (1 + paseo - r * (PASEO_BASE + paseo));
}

/** `valor` con el tanto por cien que suma un canal del árbol; sin nodos de ese canal, el mismo valor, sin tocarlo. */
export function conBono(local, canal, valor) {
  const b = bonoPrestigio(local, canal);
  return b > 0 ? valor * (1 + b / 100) : valor;
}

/** Horas que sigue abierto el local sin su dueño, con las que ya le da su encargado de noche y las del árbol (24 como mucho). */
export function horasSinDueno(local, horas) {
  const b = bonoPrestigio(local, 'horas');
  return Math.min(24, b > 0 ? horas + b : horas);
}

// --- Capacidad y estadísticas de cada negocio ---------------------------------------------------------
// Cuentas de cada línea: id → { limites, partesCapacidad, estadisticas, estadoInicial } (el contrato, en
// negocios/index.js).
const calculos = new Map();

/** Registra las cuentas de los locales de una línea (lo llama negocios/index.js con cada negocio). */
export function registrarCalculos(linea, { limites, partesCapacidad, estadisticas, estadoInicial = null }) {
  calculos.set(linea, { limites, partesCapacidad, estadisticas, estadoInicial });
}

function calculosDe(local) {
  const linea = idNegocio(local);
  const c = calculos.get(linea);
  if (!c) throw new Error(`La línea de negocio «${linea}» no tiene cuentas de capacidad: falta importar js/sim/negocios/index.js.`);
  return c;
}

/** Clientes por intervalo que permite cada parte del local: el mínimo es el cuello de botella. */
export function limitesCapacidad(local, preparacionMedia = 8, analisis = analizarPlano(local)) {
  return calculosDe(local).limites(local, preparacionMedia, analisis);
}

/** Capacidad de servicio por intervalo según el tiempo medio de preparación de lo que se pide. */
export function capacidad(local, preparacionMedia = 8, analisis = analizarPlano(local)) {
  const { limites, partesCapacidad } = calculosDe(local);
  const l = limites(local, preparacionMedia, analisis);
  return Math.min(...partesCapacidad.map((parte) => l[parte]));
}

/** Estadísticas del local: capacidad, calidad, ambiente, sueldos… */
export function estadisticasLocal(local, analisis = analizarPlano(local)) {
  return calculosDe(local).estadisticas(local, analisis);
}

/** Lo que cobra al día todo el personal del local (céntimos). */
export function sueldosDelDia(local) {
  let total = 0;
  for (const id of datosNegocio(local).idsMejoras) total += sueldoMejora(id, local) * local.niveles[id];
  return total;
}

// --- Restaurante ---------------------------------------------------------------------------------------

/** Las partes de un restaurante que frenan el servicio (las de limitesRestaurante). */
export const PARTES_RESTAURANTE = ['mesas', 'cocina', 'sala', 'fregado'];

function estadisticasBase(local, analisis) {
  const n = local.niveles;
  return {
    asientos: analisis.plazas,
    rotacion: conBono(local, 'aforo', (analisis.plazas * 5) / DURACION_COMIDA),
    // Los fuegos mejorados (factorFogones, 1 sin mejoras) cocinan más rápido.
    velocidad: conBono(local, 'produccion', (1 + 0.1 * n.utensilios) * (1 + 0.1 * n.jefe) * analisis.factorFogones),
    fogones: analisis.fogones,
    cocineros: 1 + n.cocinero, // el dueño también cocina
    sala: conBono(local, 'servicio', (1 + n.camarero) * 1.2 * factorRuta(analisis.distanciaMedia, bonoPrestigio(local, 'ruta') / 100)),
    fregado: (1.5 * analisis.fregaderos + 2.5 * Math.min(n.friegaplatos, analisis.fregaderos)) * analisis.factorFregado,
  };
}

export function limitesRestaurante(local, preparacionMedia, analisis) {
  const e = estadisticasBase(local, analisis);
  const cocina = (Math.min(e.fogones, e.cocineros * 2) * 5 * e.velocidad) / Math.max(1, preparacionMedia);
  return { mesas: e.rotacion, cocina, sala: e.sala, fregado: e.fregado };
}

export function estadisticasRestaurante(local, analisis) {
  const n = local.niveles;
  const base = estadisticasBase(local, analisis);
  const propinaPrestigio = factorPropinasPrestigio(local);
  return {
    ...base,
    analisis,
    mesas: analisis.mesas.filter((m) => m.usable).length,
    capacidad: capacidad(local, 8, analisis),
    calidad: (1 + 0.06 * Math.min(analisis.camaras, MAX_CAMARAS_UTILES) * analisis.factorCamaras) * (1 + 0.1 * n.jefe) * (1 + 0.03 * n.manteles),
    ambiente: (20 + conBono(local, 'ambiente', analisis.ambienteObjetos) + 3 * n.manteles) * analisis.agobio,
    visibilidad: visibilidad(local, 'comida'),
    sueldoDia: sueldosDelDia(local),
    limiteHoras: horasSinDueno(local, 4 + 2 * n.turno_noche),
    // Multiplica lo que paga cada cliente: mesas mejoradas y propinas del prestigio (1 sin ninguna de las dos).
    propina: propinaPrestigio === 1 ? analisis.propina : analisis.propina * propinaPrestigio,
  };
}

registrarCalculos(LINEA_RESTAURANTE, {
  limites: limitesRestaurante, partesCapacidad: PARTES_RESTAURANTE, estadisticas: estadisticasRestaurante,
});
