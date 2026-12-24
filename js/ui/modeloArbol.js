// El árbol de habilidades del prestigio como datos y textos, sin HTML ni DOM (docs/arbol-prestigio.md, 8): en qué estado está cada
// nodo, qué cambia en TU local si lo compras, qué te frena ahora mismo y el resumen de lo que llevas. Lo pinta js/ui/arbol.js y lo
// aprovechan los consejos de paneles.js. Todas las cuentas son las del motor: aquí no se calcula nada del juego.
import {
  LINEA_COMERCIO, MEJORAS_PRESTIGIO, IDS_ARBOL, IDS_MEJORAS_PRESTIGIO, RAMAS, COSTE_ARBOL, prestigioDe, nivelPrestigio, valorPrestigio,
  bonoPrestigio, costeNodo, estrellasGastadas, textosMejoraPrestigio, valoresNodo,
} from '../sim/datos/prestigio.js';
import { costeMejoraPrestigio, motivoNoMejorar, motivoBloqueado, motivoNoReiniciar, modoReinicio } from '../sim/prestigio.js';
import { datosNegocio } from '../sim/datos/negocios.js';
import { OBJETOS, IDS_OBJETOS_PRESTIGIO } from '../sim/datos/objetos.js';
import { CATALOGO_APARIENCIA } from '../sim/datos/apariencia.js';
import { estadisticasLocal, limitesCapacidad, maxMejora, sueldosDelDia, visibilidad, factorPropinasPrestigio, FAMA_INICIAL } from '../sim/local.js';
import { analizarPlano } from '../sim/plano.js';
import { pedidoMedio } from '../sim/clientes.js';
import { cuelloComercio, preparacionTipica } from '../sim/negocios/comercio.js';
import { costeObjeto } from '../sim/acciones.js';
import { costeDefensa } from '../sim/sabotajes.js';
import { recompensaMinijuego } from '../sim/minijuegos.js';
import { FACTOR_AUSENCIA } from '../sim/ausencia.js';
import { MALA_FAMA_SUMA } from '../sim/datos/sabotajes.js';
import { formatearMonedas, formatearEstrellas } from '../formato.js';
import { T } from '../textos.js';
import { idLinea, nombreCampoAspecto } from './negocio.js';

const esTienda = (local) => idLinea(local) === LINEA_COMERCIO;
/** A partir de este precio, comprar pide un segundo toque («¿Seguro?»). */
export const COSTE_CON_CONFIRMACION = 3;

// ---------- Textos de lo que da un nodo ----------

/** Lo que da un nodo con un valor de su catálogo (datos/prestigio.js: valores). */
export function textoValorPrestigio(id, v, linea = 'restaurante') {
  const comercio = linea === LINEA_COMERCIO;
  switch (id) {
    case 'ahorros': return v ? `+🪙 ${formatearMonedas(v)} al abrir (en ${comercio ? 'una tienda de barrio' : 'un bar'}; más en las categorías altas)` : 'Sin ahorros';
    case 'fama_inicial': return `abres con ${formatearEstrellas(FAMA_INICIAL + v / 100)} de fama`;
    case 'propinas': return v ? `+${v} % de lo que cobras` : 'sin propina extra';
    case 'sin_conexion': return `sin ti ganas el ${FACTOR_AUSENCIA + v} %`;
    case 'proveedores': return v ? `−${v} % en mejoras, muebles, ${comercio ? 'proveedores' : 'recetas'} y sueldos` : 'precios de siempre';
    case 'diarias': return v ? `+${v} % de premio en las misiones diarias` : 'premios de siempre';
    case 'recetario':
      if (comercio) return v ? `fichar proveedores −${v} % y abres con el de pasta y arroz` : 'proveedores a precio normal';
      return v ? `recetas −${v} % y abres con el guiso de lentejas` : 'recetas a precio normal';
    case 'nombre_conocido': return v ? `+${v} % de atractivo de la fachada` : 'atractivo de siempre';
    default: {
      const texto = (comercio && T.arbol.valoresComercio[id]) || T.arbol.valores[id];
      if (!texto) return String(v);
      return v ? texto(id === 'buen_trato' ? String(v / 100).replace('.', ',') : v) : T.arbol.sinNada;
    }
  }
}

// ---------- Qué te frena ----------

/**
 * Minutos que tarda de media en prepararse lo que se pide en este local (en una tienda, los de caja). Es la cuenta del motor con la
 * carta y los precios de ahora, repartida entre los clientes de cada franja; las cifras de capacidad de la interfaz la usan en vez
 * de un número fijo: con una carta lenta frena la cocina aunque la sala parezca justa.
 */
export function preparacionMedia(local, stats = estadisticasLocal(local)) {
  if (esTienda(local)) return preparacionTipica(local);
  const { perfiles, mezclaPorFranja } = datosNegocio(local);
  let suma = 0, peso = 0;
  for (const franja of ['comida', 'cena']) {
    for (const [id, parte] of Object.entries(mezclaPorFranja[franja])) {
      const pedido = parte > 0 ? pedidoMedio(local, perfiles[id], franja, stats.calidad, false, stats) : null;
      if (!pedido) continue;
      suma += parte * pedido.preparacion;
      peso += parte;
    }
  }
  return peso > 0 ? suma / peso : 8; // sin carta: lo que supone el motor
}

/** Qué canales del árbol alivian cada freno. Los que no salen (platos limpios, trastienda) se arreglan con muebles y personal. */
const ALIVIO = {
  sala: ['servicio', 'ruta'], cocina: ['produccion'], mesas: ['aforo'],
  cajas: ['servicio'], pasillos: ['aforo'], reposicion: ['ruta', 'produccion'],
  clientela: ['atractivo', 'trato'],
};
const POCOS_PERDIDOS = 0.02; // con menos de esto marchándose, no frena la capacidad: falta gente

/**
 * Qué frena al local: { id, nombre, nodos }. `id` es una parte de limitesCapacidad, «clientela» si casi nadie se va sin ser
 * atendido (entonces faltan clientes, no sitio) o, en una tienda, lo que diga cuelloComercio. `nodos`: los del árbol que lo alivian.
 */
export function loQueFrena(local, stats = estadisticasLocal(local)) {
  let id;
  if (esTienda(local)) {
    id = cuelloComercio(local, stats.analisis);
    if (!T.arbol.frenos[id]) id = 'reposicion'; // una sección concreta sin género
  } else {
    const lim = limitesCapacidad(local, preparacionMedia(local, stats), stats.analisis);
    id = Object.keys(lim).reduce((a, k) => (lim[k] < lim[a] ? k : a));
    const dia = local.stats?.ayer ?? local.stats?.hoy;
    if (dia?.clientes > 0 && dia.perdidos / (dia.clientes + dia.perdidos) < POCOS_PERDIDOS) id = 'clientela';
  }
  const canales = ALIVIO[id] ?? [];
  const nodos = IDS_ARBOL.filter((n) => {
    const m = MEJORAS_PRESTIGIO[n];
    if (m.listo === false || nivelPrestigio(local, n) >= m.max) return false;
    return m.canales.some((c) => canales.includes(c)) || (id === 'clientela' && n === 'nombre_conocido');
  });
  return { id, nombre: T.arbol.frenos[id], nodos };
}

// ---------- Qué cambia en tu local ----------

const cifra = (v) => (Number.isFinite(v) ? v.toFixed(v < 10 ? 2 : 1).replace('.', ',') : '∞'); // en un local pequeño, un 5 % son centésimas
const por = (v) => `×${v.toFixed(2).replace('.', ',')}`;
const dinero = (v) => `🪙 ${formatearMonedas(v)}`;

/** Las cifras del local que enseña la ficha, por canal: { canal: [[qué, texto]] }. */
function cifras(local) {
  const analisis = analizarPlano(local);
  const stats = estadisticasLocal(local, analisis);
  const lim = limitesCapacidad(local, preparacionMedia(local, stats), analisis);
  const parte = (k) => [T.limites[k], cifra(lim[k]), T.arbol.unidad];
  const tienda = esTienda(local);
  const siguienteExclusivo = IDS_OBJETOS_PRESTIGIO.find((id) => !local.poseidos?.[id]) ?? IDS_OBJETOS_PRESTIGIO[0];
  const juego = datosNegocio(local).idsMinijuegos[0];
  return {
    servicio: [parte(tienda ? 'cajas' : 'sala')],
    ruta: [parte(tienda ? 'reposicion' : 'sala')],
    produccion: [parte(tienda ? 'reposicion' : 'cocina')],
    aforo: [parte(tienda ? 'pasillos' : 'mesas')],
    ingresos: [[T.arbol.cifras.ingresos, por(factorPropinasPrestigio(local))]],
    sueldos: [[T.arbol.cifras.sueldos, dinero(sueldosDelDia(local))]],
    atractivo: [[T.arbol.cifras.atractivo, por(visibilidad(local, 'comida'))]],
    ambiente: [[T.arbol.cifras.ambiente, cifra(stats.ambiente)]],
    decoracion: [[OBJETOS.planta.nombre, dinero(costeObjeto('planta', local.poseidos?.planta ?? 0, local))]],
    exclusivos: [[OBJETOS[siguienteExclusivo].nombre, dinero(costeObjeto(siguienteExclusivo, local.poseidos?.[siguienteExclusivo] ?? 0, local))]],
    minijuegos: [[T.arbol.cifras.minijuegos, dinero(recompensaMinijuego(local, juego, 'perfecto'))]],
    horas: [[T.arbol.cifras.horas, `${stats.limiteHoras} h`]],
    defensas: [[T.arbol.cifras.defensas, dinero(costeDefensa('alarma', local))]],
    mala_fama: [[T.arbol.cifras.malaFama, `+${MALA_FAMA_SUMA - bonoPrestigio(local, 'mala_fama')}`]],
  };
}

/** Un local igual con otro nivel de un nodo: para comparar, no se guarda. */
const conNivel = (local, id, nivel) => {
  const p = prestigioDe(local);
  return { ...local, prestigio: { ...p, mejoras: { ...p.mejoras, [id]: nivel } } };
};

/** Lo que cambia en este local al subir un nivel del nodo: [{ que, antes, despues, unidad? }]; vacío si no se puede medir. */
export function efectoEnTuLocal(local, id) {
  const m = MEJORAS_PRESTIGIO[id];
  const nivel = nivelPrestigio(local, id);
  if (nivel >= m.max) return [];
  const canales = id === 'propinas' ? ['ingresos'] : id === 'nombre_conocido' ? ['atractivo'] : id === 'proveedores' ? ['sueldos'] : m.canales;
  const a = cifras(local), b = cifras(conNivel(local, id, nivel + 1));
  return canales.flatMap((c) => (a[c] ?? []).map(([que, antes, unidad], k) => ({ que, antes, despues: b[c][k][1], unidad })))
    .filter((x) => x.antes !== x.despues);
}

// ---------- Los nodos ----------

/**
 * Cómo está un nodo: { id, icono, nombre, descripcion, rama, columna, fila, final, nivel, max, coste, estado, comprable, faltan, motivo,
 * ahora, siguiente, sabotajes, otraCifra (en una tienda da menos que en un restaurante) }. estado: 'maximo' · 'bloqueado' (falta un requisito, aún no se vende o el servidor no lo conoce) ·
 * 'empezado' · 'libre'. `comprable`: se puede comprar ya. `faltan`: estrellas que faltan (0 si llega o no viene al caso).
 */
export function modeloNodo(local, id, { sinServidor = false } = {}) {
  const linea = idLinea(local);
  const m = MEJORAS_PRESTIGIO[id];
  const valores = valoresNodo(id, linea);
  const nivel = nivelPrestigio(local, id);
  const alMaximo = nivel >= m.max;
  const coste = alMaximo ? null : costeMejoraPrestigio(id, nivel);
  const servidor = sinServidor && !IDS_MEJORAS_PRESTIGIO.includes(id) ? T.arbol.servidorViejo : null;
  const bloqueo = alMaximo ? null : servidor ?? motivoBloqueado(local, id);
  const faltan = alMaximo || bloqueo ? 0 : Math.max(0, coste - prestigioDe(local).estrellas);
  return {
    id, ...textosMejoraPrestigio(id, linea), rama: m.rama, columna: m.columna, fila: m.fila, final: Boolean(m.enRama), exige: m.exige ?? null,
    nivel, max: m.max, coste,
    estado: alMaximo ? 'maximo' : bloqueo ? 'bloqueado' : nivel > 0 ? 'empezado' : 'libre',
    comprable: !servidor && motivoNoMejorar(local, id) === null,
    faltan,
    motivo: bloqueo ?? (faltan ? T.arbol.faltan(faltan) : null),
    ahora: textoValorPrestigio(id, valores[nivel], linea),
    siguiente: alMaximo ? null : textoValorPrestigio(id, valores[nivel + 1], linea),
    sabotajes: Boolean(m.sabotajes), otraCifra: valores !== m.valores,
  };
}

/** Cuántos nodos se pueden comprar ahora mismo (el punto del botón 🌟 y de la pestaña Misiones). */
export function nodosComprables(local, { sinServidor = false } = {}) {
  return (sinServidor ? IDS_MEJORAS_PRESTIGIO : IDS_ARBOL).filter((id) => motivoNoMejorar(local, id) === null).length;
}

/** Los hitos gratis de la rama Aspecto: los exclusivos (por estrellas ganadas) y las opciones del aspecto (por vueltas). */
export function hitosGratis(local) {
  const p = prestigioDe(local);
  const objetos = IDS_OBJETOS_PRESTIGIO.map((id) => ({
    id, icono: OBJETOS[id].icono, nombre: OBJETOS[id].nombre, conseguido: p.total >= OBJETOS[id].requierePrestigio,
    pide: T.prestigio.conEstrellas(OBJETOS[id].requierePrestigio),
  }));
  const opciones = Object.entries(CATALOGO_APARIENCIA).flatMap(([campo, lista]) => lista.filter((o) => o.requiereVueltas).map((o) => ({
    id: `${campo}-${o.id}`, icono: '🎨', nombre: `${nombreCampoAspecto(campo, local)}: ${o.nombre}`, conseguido: p.vueltas >= o.requiereVueltas,
    pide: T.prestigio.conVueltas(o.requiereVueltas),
  })));
  return [...objetos, ...opciones];
}

/** Lo que llevas comprado, en frases cortas: «🛎️ +17 % camareros». Vacío sin nodos. */
export function resumenBonos(local) {
  const t = T.arbol.resumen;
  const b = (canal, id = null) => bonoPrestigio(local, canal) + (id ? valorPrestigio(local, id) : 0);
  const tienda = esTienda(local);
  const cosas = [
    [b('servicio'), tienda ? t.cajas : t.sala], [b('ruta'), tienda ? t.rutaTienda : t.ruta], [b('produccion'), tienda ? t.reposicion : t.cocina],
    [b('aforo'), tienda ? t.pasillos : t.mesas], [b('ingresos', 'propinas'), t.ingresos], [b('genero'), tienda ? t.mercancia : t.genero],
    [valorPrestigio(local, 'proveedores'), t.costes], [b('sueldos'), t.sueldos], [b('atractivo', 'nombre_conocido'), t.atractivo],
    [b('trato') / 100, t.trato], [b('ambiente'), t.ambiente], [b('decoracion'), t.decoracion], [b('minijuegos'), t.minijuegos], [b('horas'), t.horas],
  ];
  return cosas.filter(([v]) => v > 0).map(([v, texto]) => texto(String(v).replace('.', ',')));
}

/** Todo lo que enseña el diálogo. `sinServidor`: el servidor de la calle aún no conoce el árbol. */
export function modeloArbol(local, opciones = {}) {
  const p = prestigioDe(local);
  const frena = loQueFrena(local);
  const nodos = IDS_ARBOL.map((id) => ({ ...modeloNodo(local, id, opciones), alivia: frena.nodos.includes(id) }));
  const motivoReinicio = opciones.sinServidor ? T.arbol.servidorViejo : motivoNoReiniciar(local);
  return {
    estrellas: p.estrellas, gastadas: estrellasGastadas(local), coste: COSTE_ARBOL,
    ramas: RAMAS.map((r) => {
      const suyos = nodos.filter((n) => n.rama === r.id);
      return {
        id: r.id, icono: r.icono, nombre: r.nombre, gastadas: estrellasGastadas(local, r.id), coste: suyos.reduce((t, n) => t + costeNodo(n.id), 0),
        nodos: suyos, filas: Math.max(...suyos.map((n) => n.fila)), hitos: r.id === 'aspecto' ? hitosGratis(local) : [],
      };
    }),
    nodos, frena, resumen: resumenBonos(local),
    reinicio: { motivo: motivoReinicio, modo: motivoReinicio ? null : modoReinicio(local) },
  };
}

// ---------- Moverse con las flechas ----------

const indiceRama = (id) => RAMAS.findIndex((r) => r.id === MEJORAS_PRESTIGIO[id].rama);
/** Los nodos como se leen: por rama, fila y columna. */
export const ORDEN_NODOS = [...IDS_ARBOL].sort((a, b) => {
  const x = MEJORAS_PRESTIGIO[a], y = MEJORAS_PRESTIGIO[b];
  return indiceRama(a) - indiceRama(b) || x.fila - y.fila || x.columna - y.columna;
});

/**
 * Nodo al que se llega desde `id` con una tecla (o el mismo si no hay más allá). ← y → siguen la rama: primero el requisito o lo que
 * abre, y si no, la columna de al lado más cerca; ↑ y ↓, la fila de al lado, también de una rama a otra; Inicio y Fin, los extremos de la rama.
 */
export function nodoVecino(id, tecla) {
  const m = MEJORAS_PRESTIGIO[id];
  const deRama = ORDEN_NODOS.filter((x) => MEJORAS_PRESTIGIO[x].rama === m.rama);
  if (tecla === 'Home') return deRama[0];
  if (tecla === 'End') return deRama.reduce((a, x) => (MEJORAS_PRESTIGIO[x].columna > MEJORAS_PRESTIGIO[a].columna ? x : a));
  const cerca = (lista, distancia) => lista.reduce((a, x) => (a === null || distancia(x) < distancia(a) ? x : a), null);
  if (tecla === 'ArrowLeft' || tecla === 'ArrowRight') {
    const derecha = tecla === 'ArrowRight';
    const unido = derecha ? deRama.filter((x) => MEJORAS_PRESTIGIO[x].exige?.[0] === id) : m.exige ? [m.exige[0]] : [];
    const lado = deRama.filter((x) => (derecha ? MEJORAS_PRESTIGIO[x].columna > m.columna : MEJORAS_PRESTIGIO[x].columna < m.columna));
    const distancia = (x) => Math.abs(MEJORAS_PRESTIGIO[x].fila - m.fila) * 10 + Math.abs(MEJORAS_PRESTIGIO[x].columna - m.columna);
    return cerca(unido.length ? unido : lado, distancia) ?? id;
  }
  if (tecla === 'ArrowUp' || tecla === 'ArrowDown') {
    const paso = tecla === 'ArrowDown' ? 1 : -1;
    const filas = [];
    for (const x of ORDEN_NODOS) { // las filas del árbol entero, de arriba abajo
      const clave = `${MEJORAS_PRESTIGIO[x].rama} ${MEJORAS_PRESTIGIO[x].fila}`;
      if (filas.at(-1)?.clave !== clave) filas.push({ clave, nodos: [] });
      filas.at(-1).nodos.push(x);
    }
    const k = filas.findIndex((f) => f.nodos.includes(id));
    return cerca(filas[k + paso]?.nodos ?? [], (x) => Math.abs(MEJORAS_PRESTIGIO[x].columna - m.columna)) ?? id;
  }
  return id;
}

// ---------- Consejos con la plantilla al máximo ----------

const PERSONAL_DE = { sala: 'camarero', cocina: 'cocinero', cajas: 'cajero' };

/** Consejo contra la espera cuando ya no se puede contratar a nadie más de lo que frena, o null si aún se puede. */
export function consejoAlMaximo(local, cuello) {
  const mejora = PERSONAL_DE[cuello];
  if (!mejora || local.niveles[mejora] < maxMejora(mejora, local)) return null;
  const nodos = IDS_ARBOL.filter((id) => ALIVIO[cuello].some((c) => MEJORAS_PRESTIGIO[id].canales.includes(c))
    && MEJORAS_PRESTIGIO[id].columna < 4 && nivelPrestigio(local, id) < MEJORAS_PRESTIGIO[id].max);
  const nombres = nodos.map((id) => `«${textosMejoraPrestigio(id, idLinea(local)).nombre}»`).join(' o ');
  return T.arbol.alMaximo[cuello](nombres);
}
