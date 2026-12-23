// Capa 3D de los sabotajes en la vista de dentro del local (docs/sabotaje.md, 6.5). En esta vista el muro de la fachada se ve
// recortado hasta casi el suelo y por fuera no se ve a la altura de la pared, así que solo se dibuja lo que está a ras de
// suelo en la acera de delante del local: las salpicaduras de pintura, las bolsas y papeles de la basura y el vigilante. Los
// sabotajes de S4 que pasan dentro se ven sobre las mesas (moscas, reservas fantasma), en la terraza (palomas) o en la acera
// (la charanga y la inspección); el apagón baja la luz de todo el local (`luz()`). La furgoneta del proveedor y el globo de la
// reseña falsa están fuera de esta vista. (La cámara de seguridad y la alarma cuelgan de la fachada y solo se ven en la calle.)
//
// Es de solo lectura: recibe lo que da `visualDeLocal` (../sabotajeVisual.js) y no entra en la firma del interior (así que un
// sabotaje nuevo no reconstruye el local). Se reconstruye por su cuenta si cambia el sabotaje, el ancho o la calidad.
import * as THREE from 'three';
import { manchasDeSemilla } from '../sabotajeVisual.js';
import { crearKit, construirBasura, construirVigilante } from '../calle3d/constructoresSabotaje.js';
import { CONSTRUCTORES_CATALOGO, IDS_CON_INTERIOR } from '../calle3d/constructoresSabotajeCatalogo.js';

const SEGUNDOS_DE_FUNDIDO = 1.3;

/** Salpicaduras de pintura sobre la acera (cuatro, repartidas a lo ancho). Mismo contrato que los constructores de la calle. */
function construirPintadaSuelo(kit, ancho, zBase, semilla) {
  const grupo = new THREE.Group();
  grupo.name = 'pintada';
  const materiales = [];
  manchasDeSemilla(semilla).forEach((m, k) => {
    const mat = new THREE.MeshStandardMaterial({
      map: kit.texturas.pintada(m.forma, m.color, kit.tamTextura), transparent: true, depthWrite: false, roughness: 0.35,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    materiales.push(mat);
    const malla = new THREE.Mesh(kit.geo.plano, mat);
    const tam = Math.min(1.5, Math.max(0.8, ancho * 0.2)) * m.escala;
    malla.scale.set(tam, tam, 1);
    malla.rotation.set(-Math.PI / 2, 0, m.giro, 'YXZ');
    malla.position.set(((m.sitio + 0.5) / 4) * ancho + m.dx * tam, 0.022 + k * 0.0006, zBase + 0.1 + (0.2 + m.dy + 0.5) * 0.45);
    malla.renderOrder = 2;
    grupo.add(malla);
  });
  return {
    obj: grupo,
    fijarOpacidad(o) { for (const mat of materiales) mat.opacity = o; },
    actualizar() {},
    dispose() { for (const mat of materiales) mat.dispose(); },
  };
}

/**
 * escena: la escena de three del interior.
 * Devuelve { actualizar({ visual, ancho, finTerraza, mesas, terraza, t, dt, calidad }), luz(), info(), dispose() }.
 * mesas y terraza: [{ x, y, z }] con la superficie de cada mesa de la sala y de la terraza, en el mundo del interior.
 */
export function crearCapaSabotajeInterior(escena) {
  const raiz = new THREE.Group();
  raiz.name = 'capa-sabotajes-interior';
  escena.add(raiz);
  let kit = null;
  let kitCalidad = null;
  let sitio = ''; // ancho y fondo con los que se construyó lo que hay
  let sab = null; // { uid, id, item, o }
  const saliendo = [];
  let vigilante = null;
  let luzActual = 1; // lo que dejó el apagón en el último fotograma

  function quitar(item) {
    if (!item) return;
    item.obj.parent?.remove(item.obj);
    item.dispose();
  }
  function vaciar() {
    quitar(sab?.item);
    sab = null;
    for (const s of saliendo) quitar(s.item);
    saliendo.length = 0;
    quitar(vigilante);
    vigilante = null;
  }

  function actualizar({ visual = null, ancho = 6, finTerraza = 0, mesas = [], terraza = [], t = 0, dt = 0, calidad = 'media' } = {}) {
    const puestos = [...mesas, ...terraza].map((m) => `${Math.round(m.x * 10)},${Math.round(m.z * 10)}`).join(';'); // si se mueve una mesa, lo de encima se recoloca
    const lugar = `${Math.round(ancho * 10)}|${Math.round(finTerraza * 10)}|${puestos}`;
    const reciente = lugar !== sitio || calidad !== kitCalidad || !kit;
    if (reciente) {
      vaciar();
      if (kit && calidad !== kitCalidad) { kit.dispose(); kit = null; }
      kit ??= crearKit(calidad);
      kitCalidad = calidad;
      sitio = lugar;
    }
    const f = { x0: 0, ancho, xPuerta: ancho * 0.8, xVentana0: 0, xVentana1: ancho, yVentana0: 0, yVentana1: 1 };
    const paso = Math.min(0.1, Math.max(0, dt)) / SEGUNDOS_DE_FUNDIDO;

    const quiere = visual?.sabotaje && (visual.sabotaje.id === 'mancha' || visual.sabotaje.id === 'basura' || IDS_CON_INTERIOR.includes(visual.sabotaje.id)) ? visual.sabotaje : null;
    if (sab && (!quiere || sab.uid !== quiere.uid)) { saliendo.push(sab); sab = null; }
    if (quiere && !sab) {
      // Lo que va pegado a la fachada se construye como en la calle (fachada en z = 0) y se baja a la acera de aquí.
      const ctx = { interior: true, mesas, terraza, techo: null, zBase: finTerraza - 0.3 };
      const item = quiere.id === 'basura'
        ? construirBasura(kit, f, quiere.semilla, { centro: ancho / 2, ancho: Math.min(ancho - 1, 5), minX: 0.4, maxX: ancho - 0.4, z0: finTerraza + 0.15, fondo: 0.8 })
        : quiere.id === 'mancha' ? construirPintadaSuelo(kit, ancho, finTerraza, quiere.semilla)
          : CONSTRUCTORES_CATALOGO[quiere.id](kit, f, quiere.semilla, ctx);
      sab = { uid: quiere.uid, id: quiere.id, item, o: reciente ? 1 : 0 };
      item.fijarOpacidad(sab.o);
      raiz.add(item.obj);
    }
    if (sab) {
      if (sab.o < 1) { sab.o = Math.min(1, sab.o + paso); sab.item.fijarOpacidad(sab.o); }
      sab.item.actualizar(t);
    }
    for (let i = saliendo.length - 1; i >= 0; i--) {
      const s = saliendo[i];
      s.o = Math.max(0, s.o - paso);
      s.item.fijarOpacidad(s.o);
      if (s.o <= 0) { quitar(s.item); saliendo.splice(i, 1); } else s.item.actualizar(t);
    }

    const hayVigilante = visual?.defensas?.vigilante === true;
    if (hayVigilante && !vigilante) {
      vigilante = construirVigilante(kit, f, 11, finTerraza + 0.45);
      raiz.add(vigilante.obj);
    } else if (!hayVigilante && vigilante) {
      quitar(vigilante);
      vigilante = null;
    }
    vigilante?.actualizar(t);

    // La luz que le queda al local (solo la baja el apagón; al arreglarlo, sube con el fundido).
    let luz = 1;
    for (const s of [sab, ...saliendo]) if (s?.item.luz) luz = Math.min(luz, 1 - s.o * (1 - s.item.luz(t)));
    luzActual = luz;
  }

  /**
   * Cuánta luz queda dentro (de 0 a 1). Quien dibuja el interior se la aplica a la luz ambiente, al sol y a las lámparas, y
   * por su cuenta la deja en un mínimo (con el local a oscuras no se podría jugar).
   */
  function luz() { return luzActual; }

  function info() {
    return { sabotaje: sab?.id ?? null, luz: luzActual, saliendo: saliendo.length, vigilante: Boolean(vigilante), texturas: kit?.texturas.info() ?? null };
  }

  function dispose() {
    vaciar();
    escena.remove(raiz);
    kit?.dispose();
    kit = null;
  }

  return { actualizar, luz, info, dispose };
}
