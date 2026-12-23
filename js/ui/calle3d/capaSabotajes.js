// Capa 3D de los sabotajes y las defensas en la fachada de la calle (docs/sabotaje.md, 6.5). Solo se ve en la vista 3D.
//
// Lee de cada local lo que da `visualDeLocal` (../sabotajeVisual.js): el sabotaje activo (`sabotaje`: { uid, id, semilla }) y
// las defensas que se ven (`defensas`: { camara, alarma, vigilante }). No entra en la firma de la calle: cambiar de
// sabotaje no reconstruye la calle, solo esta capa. Cuando `construir` crea edificios nuevos (el arreglo `edificios` cambia),
// la capa vuelve a colocarlo todo sin fundido; cuando cambia el sabotaje de un local, el nuevo aparece y el viejo se desvanece
// (la pintada se «limpia» poco a poco).
//
// Los diez sabotajes tienen su efecto (mancha y basura en constructoresSabotaje.js; el resto en
// constructoresSabotajeCatalogo.js). Un id que no esté en el registro se ignora sin error.
//
// Apagón: además de dibujar su caja de fusibles, el apagón da `luzDe(indice)` (de 0 a 1): la calle se lo aplica a las luces
// de ESE local (sala, rótulo, puerta, bombillas) y a ninguna otra, ni a las farolas.
import * as THREE from 'three';
import { crearKit, construirPintada, construirBasura, construirCamara, construirAlarma, construirVigilante } from './constructoresSabotaje.js';
import { CONSTRUCTORES_CATALOGO } from './constructoresSabotajeCatalogo.js';

const SEGUNDOS_DE_FUNDIDO = 1.3;
export const CONSTRUCTORES_DE_SABOTAJE = Object.freeze({ mancha: construirPintada, basura: construirBasura, ...CONSTRUCTORES_CATALOGO });

/**
 * escena: la escena de three de la calle. calidad: 'baja' | 'media' | 'alta' (con la baja, la mitad de papeles y vaho y
 * texturas más pequeñas).
 * Devuelve { actualizar(edificios, locales, t, dt), fijarCalidad(c), luzDe(indice), info(), dispose() }.
 */
export function crearCapaSabotajes(escena, { calidad = 'media' } = {}) {
  const raiz = new THREE.Group();
  raiz.name = 'capa-sabotajes';
  escena.add(raiz);
  let kit = crearKit(calidad);
  let calidadActual = calidad;
  let anclaje = null; // el arreglo `edificios` con el que se colocó todo
  let rehacer = false;
  const entradas = new Map(); // índice del local → { raiz, sab, saliendo: [], camara, alarma, vigilante, luz }

  function crearEntrada() {
    const g = new THREE.Group();
    raiz.add(g);
    return { raiz: g, sab: null, saliendo: [], camara: null, alarma: null, vigilante: null, luz: 1 };
  }

  function quitar(item) {
    if (!item) return;
    item.obj.parent?.remove(item.obj);
    item.dispose();
  }

  function vaciarEntrada(entrada) {
    quitar(entrada.sab);
    for (const s of entrada.saliendo) quitar(s);
    quitar(entrada.camara);
    quitar(entrada.alarma);
    quitar(entrada.vigilante);
    raiz.remove(entrada.raiz);
  }

  function vaciarTodo() {
    for (const e of entradas.values()) vaciarEntrada(e);
    entradas.clear();
  }

  /** Pone o quita una defensa (sin fundido). */
  function conmutar(entrada, clave, quiere, construir) {
    if (quiere && !entrada[clave]) {
      entrada[clave] = construir();
      entrada.raiz.add(entrada[clave].obj);
    } else if (!quiere && entrada[clave]) {
      quitar(entrada[clave]);
      entrada[clave] = null;
    }
  }

  function actualizar(edificios, locales, t, dt) {
    if (!Array.isArray(edificios)) return;
    // Edificios nuevos (o cambio de calidad): todo se vuelve a colocar, sin fundidos.
    const reciente = edificios !== anclaje || rehacer;
    if (reciente) {
      vaciarTodo();
      if (rehacer) { kit.dispose(); kit = crearKit(calidadActual); rehacer = false; }
      anclaje = edificios;
    }
    const paso = Math.min(0.1, Math.max(0, dt)) / SEGUNDOS_DE_FUNDIDO;
    for (const ed of edificios) {
      const f = ed.fachada;
      if (!f) continue;
      const vis = locales?.[ed.indice]?.visual ?? null;
      let entrada = entradas.get(ed.indice);
      if (!entrada) {
        entrada = crearEntrada();
        entradas.set(ed.indice, entrada);
      }

      // --- El sabotaje de este local ---
      const quiere = vis?.sabotaje && CONSTRUCTORES_DE_SABOTAJE[vis.sabotaje.id] ? vis.sabotaje : null;
      if (entrada.sab && (!quiere || entrada.sab.uid !== quiere.uid)) {
        entrada.saliendo.push(entrada.sab);
        entrada.sab = null;
      }
      if (quiere && !entrada.sab) {
        const item = CONSTRUCTORES_DE_SABOTAJE[quiere.id](kit, f, quiere.semilla, { interior: false, mesas: f.mesas ?? [], terraza: f.terraza ?? [], techo: f.techo ?? null, zBase: 0 });
        item.uid = quiere.uid;
        item.o = reciente ? 1 : 0;
        item.fijarOpacidad(item.o);
        entrada.raiz.add(item.obj);
        entrada.sab = item;
      }
      if (entrada.sab) {
        const s = entrada.sab;
        if (s.o < 1) { s.o = Math.min(1, s.o + paso); s.fijarOpacidad(s.o); }
        s.actualizar(t);
      }
      for (let i = entrada.saliendo.length - 1; i >= 0; i--) {
        const s = entrada.saliendo[i];
        s.o = Math.max(0, s.o - paso);
        s.fijarOpacidad(s.o);
        if (s.o <= 0) { quitar(s); entrada.saliendo.splice(i, 1); } else s.actualizar(t);
      }

      // --- La luz que le queda al local (solo el apagón la baja; al arreglarlo, sube con el fundido) ---
      let luz = 1;
      for (const s of [entrada.sab, ...entrada.saliendo]) if (s?.luz) luz = Math.min(luz, 1 - s.o * (1 - s.luz(t)));
      entrada.luz = luz;

      // --- Las defensas que se ven ---
      const d = vis?.defensas ?? {};
      conmutar(entrada, 'camara', d.camara === true, () => construirCamara(kit, f));
      conmutar(entrada, 'alarma', d.alarma === true, () => construirAlarma(kit, f));
      conmutar(entrada, 'vigilante', d.vigilante === true, () => construirVigilante(kit, f, ed.indice * 31 + 7));
      entrada.camara?.actualizar(t);
      entrada.alarma?.actualizar(t);
      entrada.vigilante?.actualizar(t);
    }
  }

  function fijarCalidad(nueva) {
    if (nueva === calidadActual) return;
    calidadActual = nueva;
    rehacer = true;
  }

  /** Cuánta luz le queda al local `indice` (1: normal; un apagón la baja casi a 0). Los índices que no conoce, 1. */
  function luzDe(indice) {
    return entradas.get(indice)?.luz ?? 1;
  }

  function info() {
    let pintadas = 0, basuras = 0, saliendo = 0, camaras = 0, alarmas = 0, vigilantes = 0;
    const porSabotaje = {}; // nombre del efecto (el id del sabotaje, salvo 'pintada' que es la mancha) → cuántos hay
    for (const e of entradas.values()) {
      if (e.sab?.obj.name === 'pintada') pintadas++;
      if (e.sab?.obj.name === 'basura') basuras++;
      if (e.sab) porSabotaje[e.sab.obj.name] = (porSabotaje[e.sab.obj.name] ?? 0) + 1;
      saliendo += e.saliendo.length;
      if (e.camara) camaras++;
      if (e.alarma) alarmas++;
      if (e.vigilante) vigilantes++;
    }
    return { calidad: calidadActual, locales: entradas.size, pintadas, basuras, porSabotaje, saliendo, camaras, alarmas, vigilantes, texturas: kit.texturas.info() };
  }

  function dispose() {
    vaciarTodo();
    escena.remove(raiz);
    kit.dispose();
    anclaje = null;
  }

  return { actualizar, fijarCalidad, luzDe, info, dispose };
}
