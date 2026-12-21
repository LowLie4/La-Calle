// Estado de un restaurante y sus estadísticas derivadas (capacidad, calidad, ambiente…), calculadas a partir
// del plano (objetos colocados) y de las mejoras por niveles.
import { IDS_MEJORAS, MEJORAS } from './datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from './datos/platos.js';
import { IDS_PERFILES } from './datos/perfiles.js';
import { CATEGORIAS } from './datos/categorias.js';
import { analizarPlano, planoInicial, MAX_CAMARAS_UTILES } from './plano.js';
import { NIVEL_MAX_OBJETO } from './datos/objetos.js';
import { aparienciaInicial } from './datos/apariencia.js';
import { factorCostesPrestigio, valorPrestigio, LINEA_RESTAURANTE } from './datos/prestigio.js';

export const DINERO_INICIAL = 2000; // 20 monedas
export const FAMA_INICIAL = 3;
export const DURACION_COMIDA = 35; // minutos de juego que ocupa una mesa
export { MAX_CAMARAS_UTILES };

// --- Economía por categoría ---------------------------------------------------------------------------
// Un local de más categoría cobra más por lo mismo (multiplicadorLocal), pero le cuesta casi otro tanto
// montarse (multiplicadorCostes) y sus clientes son más exigentes (exigenciaLocal, en clientes.js): cada
// categoría es más difícil y más larga que la anterior. Todos los multiplicadores van en tantos por cien. Las funciones aceptan el local (o
// cualquier objeto con `categoria`); sin local, valen las cifras del bar de barrio (categoría 0).

function datosCategoria(local) {
  return CATEGORIAS[local?.categoria ?? 0] ?? CATEGORIAS[0];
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
  return escalar(PLATOS[idPlato].precioRef, multiplicadorLocal(local));
}

/** Coste de los ingredientes de un plato en este local (céntimos por ración). */
export function costePlato(idPlato, local) {
  return escalar(PLATOS[idPlato].coste, multiplicadorLocal(local));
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
  return escalar(MEJORAS[id].sueldo, multiplicadorCostes(local));
}

/** Dinero con el que se abre un local de esa categoría. */
export function dineroInicial(categoria = 0) {
  return escalar(DINERO_INICIAL, multiplicadorCostes({ categoria }));
}

/**
 * categoria: índice en datos/categorias.js (0 = bar de barrio). linea: línea de negocio (datos/prestigio.js; hoy
 * solo 'restaurante'). El prestigio no va aquí: es de la persona (crearEstado, el servidor y prestigiar lo ponen).
 */
export function crearLocal(nombre, categoria = 0, linea = LINEA_RESTAURANTE) {
  const cat = { categoria };
  const niveles = Object.fromEntries(IDS_MEJORAS.map((id) => [id, 0]));
  const platos = Object.fromEntries(IDS_PLATOS.map((id) => {
    const p = PLATOS[id];
    return [id, { desbloqueado: p.inicial, activo: p.inicial, precio: precioReferencia(id, cat) }];
  }));
  const plano = planoInicial();
  const poseidos = {};
  for (const o of plano.objetos) poseidos[o.tipo] = (poseidos[o.tipo] ?? 0) + 1;
  return {
    nombre,
    dinero: dineroInicial(categoria),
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
    categoria, // índice en CATEGORIAS; sube con la acción subirCategoria
    records: { mejorDiaClientes: 0, mejorDiaIngresos: 0, mejorFama: 0 }, // de este local (para las misiones)
    historial: [], // locales anteriores: { categoria, clientes, ingresos, invertido }
    minijuegos: { dia: -1, hechos: 0, ultimo: null }, // límites de los minijuegos de ayuda (minijuegos.js)
  };
}

/** ¿Se cumple el requisito de una receta? */
export function cumpleRequisito(local, requiere, analisis = analizarPlano(local)) {
  if (!requiere) return true;
  if (requiere.objeto) return (analisis.colocados[requiere.objeto] ?? 0) >= requiere.cantidad;
  return local.niveles[requiere.mejora] >= requiere.nivel;
}

/**
 * Atractivo de la fachada: crece con rendimientos decrecientes (de 0,7 hasta 1,5). Con «Nombre conocido»
 * (prestigio) sube un tanto por cien; sin esa mejora la cuenta es la de siempre.
 */
export function visibilidad(local, franja) {
  const n = local.niveles;
  const luces = franja === 'cena' || franja === 'noche' ? n.luces * 2 : n.luces;
  const puntos = n.rotulo + n.toldo + n.escaparate + luces;
  const base = 0.7 + (0.8 * puntos) / (puntos + 10);
  const extra = valorPrestigio(local, 'nombre_conocido');
  return extra > 0 ? base * (1 + extra / 100) : base;
}

/** Multiplicador de lo que paga cada cliente por las propinas del prestigio (1 sin la mejora). */
export function factorPropinasPrestigio(local) {
  const extra = valorPrestigio(local, 'propinas');
  return extra > 0 ? 1 + extra / 100 : 1;
}

/** La distancia media del pase a las mesas frena a los camareros. */
export function factorDistancia(distanciaMedia) {
  return 1 / (1 + 0.05 * Math.max(0, distanciaMedia - 2));
}

function estadisticasBase(local, analisis) {
  const n = local.niveles;
  return {
    asientos: analisis.plazas,
    rotacion: (analisis.plazas * 5) / DURACION_COMIDA,
    // Los fuegos mejorados (factorFogones, 1 sin mejoras) cocinan más rápido.
    velocidad: (1 + 0.1 * n.utensilios) * (1 + 0.1 * n.jefe) * analisis.factorFogones,
    fogones: analisis.fogones,
    cocineros: 1 + n.cocinero, // el dueño también cocina
    sala: (1 + n.camarero) * 1.2 * factorDistancia(analisis.distanciaMedia),
    fregado: (1.5 * analisis.fregaderos + 2.5 * Math.min(n.friegaplatos, analisis.fregaderos)) * analisis.factorFregado,
  };
}

/** Clientes por intervalo que permite cada parte del local: el mínimo es el cuello de botella. */
export function limitesCapacidad(local, preparacionMedia = 8, analisis = analizarPlano(local)) {
  const e = estadisticasBase(local, analisis);
  const cocina = (Math.min(e.fogones, e.cocineros * 2) * 5 * e.velocidad) / Math.max(1, preparacionMedia);
  return { mesas: e.rotacion, cocina, sala: e.sala, fregado: e.fregado };
}

/** Capacidad de servicio por intervalo según el tiempo medio de preparación de lo que se pide. */
export function capacidad(local, preparacionMedia = 8, analisis = analizarPlano(local)) {
  const l = limitesCapacidad(local, preparacionMedia, analisis);
  return Math.min(l.mesas, l.cocina, l.sala, l.fregado);
}

export function estadisticasLocal(local, analisis = analizarPlano(local)) {
  const n = local.niveles;
  const base = estadisticasBase(local, analisis);
  let sueldoDia = 0;
  for (const id of IDS_MEJORAS) sueldoDia += sueldoMejora(id, local) * n[id];
  const propinaPrestigio = factorPropinasPrestigio(local);
  return {
    ...base,
    analisis,
    mesas: analisis.mesas.filter((m) => m.usable).length,
    capacidad: capacidad(local, 8, analisis),
    calidad: (1 + 0.06 * Math.min(analisis.camaras, MAX_CAMARAS_UTILES) * analisis.factorCamaras) * (1 + 0.1 * n.jefe) * (1 + 0.03 * n.manteles),
    ambiente: (20 + analisis.ambienteObjetos + 3 * n.manteles) * analisis.agobio,
    visibilidad: visibilidad(local, 'comida'),
    sueldoDia,
    limiteHoras: Math.min(24, 4 + 2 * n.turno_noche),
    // Multiplica lo que paga cada cliente: mesas mejoradas y propinas del prestigio (1 sin ninguna de las dos).
    propina: propinaPrestigio === 1 ? analisis.propina : analisis.propina * propinaPrestigio,
  };
}
