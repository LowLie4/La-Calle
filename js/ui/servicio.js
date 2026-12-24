// Ciclo de servicio del interior: los clientes entran cuando hay mesas libres, leen la carta, llaman al
// camarero, él toma nota y la lleva al pase, la cocina prepara los platos, el camarero los sirve, los
// clientes comen y se van, y el camarero recoge y limpia la mesa. Mientras no hay nada que hacer los
// camareros esperan junto al pase.
//
// En cada viaje pueden encadenar mesas sin volver al pase: después de servir o de tomar nota, si hay cerca otra mesa
// llamando van directos (y si no, recogen una sucia, que cierra el viaje porque ya llevan la bandeja llena). Las notas
// se las guardan y entran todas juntas en la cocina al llegar al pase. Una vez por viaje todos; hasta cuatro con la
// «Ruta combinada» del árbol de prestigio (docs/arbol-prestigio.md, 4.4).
//
// Es solo decoración: la simulación (js/sim) cuenta clientes por intervalo y esto solo lo escenifica. La
// ocupación que da la simulación marca cuánta gente debería haber sentada; el resto (tiempos, grupos,
// qué mesa) es aleatorio. Lo comparten la vista 2D del interior y la 3D, que solo dibujan el estado.
//
// Coordenadas: casillas del plano {zona, x, y} (la casilla entera; las vistas suman 0,5 para el centro).
// La barra se sirve por taburetes: cada taburete es un puesto independiente con su cliente solo y su ciclo.
// Fuera del local se usan valores de y fuera de la zona (por ejemplo la acera, delante de la fachada).
import {
  crearCaminos, TABURETES_BARRA, geometriaTaburete, echarAAndar, andar, mirarA,
} from './caminos.js';
import { nivelPrestigio } from '../sim/datos/prestigio.js';

// Los caminos (crearCaminos, buscar, andar…) viven en caminos.js y los comparte la tienda; se reexportan por compatibilidad.
export { crearCaminos, TABURETES_BARRA };

// Tiempos en segundos reales [mínimo, máximo].
export const TIEMPOS = {
  carta: [4, 7], // leer la carta
  tomarNota: [1.6, 2.4],
  cocinar: [5, 9], // por comanda
  comer: [18, 30],
  limpiar: [2, 3],
  entreGrupos: [0.8, 2.2], // pausa entre la llegada de un grupo y el siguiente
  entregar: [0.6, 0.9], // dejar los platos en la mesa
};
export const VEL_CLIENTE = 2.1; // casillas por segundo
export const VEL_CAMARERO = 3; // casillas por segundo
export const MAX_PASO_ENCADENADO = 8; // casillas que se aleja un camarero, como mucho, para seguir con otra mesa

/** Mesas que un camarero puede encadenar en un viaje, además de la primera: 1 siempre y una más por nivel de «Ruta combinada». */
export const encadenesPorViaje = (local) => 1 + nivelPrestigio(local, 'ruta_combinada');


const entre = (aleatorio, [a, b]) => a + aleatorio() * (b - a);

// ---------- Servicio ----------

/**
 * Crea el servicio. aleatorio: función que da números en [0, 1) (Math.random por defecto; los tests pasan
 * una con semilla).
 *
 * actualizar(entrada, dt) con entrada = { local, zonas, analisis, ocupacion, camareros, cocineros,
 * maxComensales, especiales? } devuelve el estado para dibujar (especiales: los clientes especiales que están dentro,
 * [{ id, grupo, recien }]: ocupan la primera mesa libre y no la dejan hasta que desaparecen de la lista):
 *  - mesas: Map clave → { uid, asiento, estado, sentados, platos, sucia, aviso }. Cada mesa es un puesto con
 *    clave = uid (asiento null); cada taburete de una barra es un puesto propio con clave `${uid}:${asiento}`.
 *    estado ∈ libre | llegando | carta | llamando | pidiendo | esperando | comiendo | sucia.
 *    aviso: 'carta' | 'llamando' | 'esperando' | null.
 *  - clientes: [{ id, semilla, zona, x, y, dx, dy, andando, mesa (uid del mueble), asiento, sentado }]; los especiales, además,
 *    { especial (id del personaje), miembro (0 el primero del grupo), saliendo }
 *  - camareros: [{ zona, x, y, dx, dy, andando, bandeja, trabajando, visible }]
 *  - eventos: sucesos de este fotograma, { tipo: 'entra' | 'pago', uid, asiento, comensales } (cobro y campanilla).
 *  - cocinando: comandas que se están preparando ahora; platosEnPase: platos listos esperando al camarero.
 */
export function crearServicio({ aleatorio = Math.random } = {}) {
  let firma = '';
  let caminos = null;
  let mesas = new Map(); // clave del puesto (uid, o `${uid}:${asiento}` en la barra) → puesto
  let clientes = [];
  let camareros = [];
  let comandas = []; // { clave, falta }
  let listos = []; // claves de los puestos con los platos en el pase
  let espera = 0; // hasta la llegada del siguiente grupo
  let siguienteId = 1;
  // Al abrir la vista el local ya está en marcha: en los primeros segundos (la ocupación puede tardar un
  // fotograma en llegar) se reparte gente ya sentada.
  let arranque = 2;
  let eventos = []; // sucesos de este fotograma para los efectos: { tipo: 'entra' | 'pago', uid, asiento, comensales }
  let precalentando = false;
  let encadenes = 1; // mesas de más por viaje (encadenesPorViaje)
  const mesaDeEspecial = new Map(); // id del personaje → su puesto

  function reiniciar(local, zonas, analisis) {
    caminos = crearCaminos(local, zonas);
    mesas = new Map();
    for (const m of analisis.mesas) {
      if (!m.usable || m.plazas <= 0) continue;
      const objeto = local.plano.objetos.find((o) => o.uid === m.uid);
      if (!objeto || objeto.zona === 'cocina') continue;
      if (objeto.tipo === 'barra') { // un puesto por taburete, cada uno con su cliente solo
        for (let a = 0; a < Math.min(m.plazas, TABURETES_BARRA.length); a++) {
          const clave = `${m.uid}:${a}`;
          const punto = geometriaTaburete(objeto, a).asiento;
          mesas.set(clave, { clave, uid: m.uid, asiento: a, punto, objeto, plazas: 1, estado: 'libre', grupo: [], reloj: 0, camarero: null });
        }
        continue;
      }
      mesas.set(m.uid, { clave: m.uid, uid: m.uid, asiento: null, punto: null, objeto, plazas: m.plazas, estado: 'libre', grupo: [], reloj: 0, camarero: null });
    }
    clientes = [];
    camareros = [];
    comandas = [];
    listos = [];
    espera = 0;
    arranque = 2;
    eventos = [];
    mesaDeEspecial.clear();
  }

  /** Al empezar, sienta grupos en fases variadas del servicio hasta la ocupación que toca. */
  function precalentar(objetivo) {
    let dentro = 0;
    const libres = [...mesas.values()].filter((m) => m.estado === 'libre'); // todas, salvo la de un especial
    while (dentro < objetivo && libres.length) {
      const mesa = libres.splice(Math.floor(aleatorio() * libres.length), 1)[0];
      const tope = Math.min(mesa.plazas, objetivo - dentro, 4);
      precalentando = true;
      llegaGrupo(mesa, 1 + Math.floor(aleatorio() * tope));
      precalentando = false;
      for (const c of mesa.grupo) {
        const fin = c.camino.at(-1);
        c.zona = fin.zona; c.x = fin.x; c.y = fin.y; c.camino = null; c.retraso = 0; c.sentado = true;
      }
      dentro += mesa.grupo.length;
      const r = aleatorio();
      if (r < 0.2) { mesa.estado = 'carta'; mesa.reloj = entre(aleatorio, TIEMPOS.carta); }
      else if (r < 0.35) { mesa.estado = 'llamando'; mesa.reloj = 0; }
      else if (r < 0.55) {
        mesa.estado = 'esperando';
        comandas.push({ clave: mesa.clave, falta: entre(aleatorio, TIEMPOS.cocinar) });
      } else { mesa.estado = 'comiendo'; mesa.reloj = entre(aleatorio, TIEMPOS.comer) * (0.2 + aleatorio() * 0.8); }
    }
  }

  /** Llega un grupo nuevo a una mesa libre (`especial`: el id del personaje, si lo es). */
  function llegaGrupo(mesa, tam, especial = null) {
    const lado = aleatorio() < 0.5 ? -1 : 1;
    const camino = caminos.calleAMesa(mesa.objeto, lado, mesa.asiento);
    mesa.estado = 'llegando';
    mesa.grupo = [];
    for (let i = 0; i < tam; i++) {
      const id = siguienteId++;
      const c = { id, semilla: mesa.uid * 13 + i + id * 101, mesa: mesa.uid, asiento: mesa.asiento ?? i, sentado: false,
        zona: 'sala', x: 0, y: 0, dx: 0, dy: -1, camino: null, i: 0, retraso: i * 0.45, saliendo: false };
      if (especial) { c.especial = especial; c.miembro = i; }
      // Cada uno sale un poco detrás del anterior, en fila.
      echarAAndar(c, camino.map((q) => ({ ...q })));
      clientes.push(c);
      mesa.grupo.push(c);
    }
    if (!precalentando) eventos.push({ tipo: 'entra', uid: mesa.uid, asiento: mesa.asiento, comensales: tam });
  }

  function terminaGrupo(mesa) {
    const lado = aleatorio() < 0.5 ? -1 : 1;
    const camino = caminos.calleAMesa(mesa.objeto, lado, mesa.asiento).slice().reverse();
    if (mesa.grupo[0]?.especial) eventos.push({ tipo: 'especial_sale', uid: mesa.uid, asiento: mesa.asiento, id: mesa.grupo[0].especial });
    else eventos.push({ tipo: 'pago', uid: mesa.uid, asiento: mesa.asiento, comensales: mesa.grupo.length }); // pagan y se van
    mesa.grupo.forEach((c, i) => {
      c.sentado = false;
      c.saliendo = true;
      c.retraso = i * 0.35;
      echarAAndar(c, camino.map((q) => ({ ...q })));
    });
    mesa.grupo = [];
    mesa.estado = 'sucia';
  }

  /**
   * Clientes especiales: da mesa a los que han llegado (la más justa en la que quepan; si no cabe el grupo entero, la mayor) y
   * despide a los que ya no están en la lista. Devuelve si alguno sigue de pie esperando mesa: entonces no entra nadie más.
   */
  function atenderEspeciales(lista) {
    let sinMesa = false;
    for (const { id, grupo, recien } of lista) {
      if (mesaDeEspecial.has(id)) continue;
      const libres = [...mesas.values()].filter((m) => m.estado === 'libre');
      if (!libres.length) { sinMesa ||= mesas.size > 0; continue; }
      const falta = (m) => (m.plazas >= grupo ? m.plazas - grupo : 100 - m.plazas);
      const mesa = libres.reduce((a, b) => (falta(b) < falta(a) ? b : a));
      const yaDentro = arranque > 0 && !recien; // al abrir la vista: lleva un rato sentado
      precalentando = yaDentro;
      llegaGrupo(mesa, Math.min(grupo, mesa.plazas), id);
      precalentando = false;
      if (yaDentro) {
        for (const c of mesa.grupo) {
          const fin = c.camino.at(-1);
          c.zona = fin.zona; c.x = fin.x; c.y = fin.y; c.camino = null; c.retraso = 0; c.sentado = true;
        }
        mesa.estado = 'comiendo';
        mesa.reloj = 0;
      }
      mesaDeEspecial.set(id, mesa);
    }
    for (const [id, mesa] of mesaDeEspecial) {
      // Se va cuando el camarero que le atiende termina lo que hacía y con todos ya sentados.
      if (lista.some((x) => x.id === id) || mesa.camarero || mesa.estado === 'llegando') continue;
      comandas = comandas.filter((c) => c.clave !== mesa.clave);
      listos = listos.filter((c) => c !== mesa.clave);
      terminaGrupo(mesa);
      mesaDeEspecial.delete(id);
    }
    return sinMesa;
  }

  /** Tareas pendientes para los camareros, por prioridad: servir, tomar nota, limpiar. */
  function siguienteTarea() {
    for (const clave of listos) {
      const m = mesas.get(clave);
      if (m && !m.camarero) return { tipo: 'servir', mesa: m };
    }
    let mejor = null;
    for (const m of mesas.values()) {
      if (m.camarero) continue;
      if (m.estado === 'llamando' && (!mejor || mejor.tipo !== 'nota' || m.reloj > mejor.mesa.reloj)) mejor = { tipo: 'nota', mesa: m };
    }
    if (mejor) return mejor;
    for (const m of mesas.values()) if (!m.camarero && m.estado === 'sucia') return { tipo: 'limpiar', mesa: m };
    return null;
  }

  /** Mesa más cercana en ese estado, sin camarero y a mano desde donde está `c`: { mesa, camino } o null. */
  function masCercana(c, estadoMesa) {
    let mejor = null;
    for (const m of mesas.values()) {
      if (m.camarero || m.estado !== estadoMesa) continue;
      const camino = caminos.entreMesas(c, m.objeto, m.asiento);
      if (!camino || camino.length - 2 > MAX_PASO_ENCADENADO) continue; // (los dos primeros puntos son donde está)
      if (!mejor || camino.length < mejor.camino.length) mejor = { mesa: m, camino };
    }
    return mejor;
  }

  /** Terminada una mesa, sigue con otra de camino si puede. Devuelve true si se ha puesto en marcha. */
  function encadenar(c) {
    if (c.encadenes <= 0) return false;
    let tipo = 'nota';
    let otra = masCercana(c, 'llamando');
    if (!otra) { tipo = 'limpiar'; otra = masCercana(c, 'sucia'); }
    if (!otra) return false;
    const { tipo: hecha, mesa: m } = c.tarea;
    if (hecha !== 'nota') m.camarero = null; // la servida ya está atendida; la de la nota sigue suya hasta el pase
    c.encadenes--;
    c.tarea = { tipo, mesa: otra.mesa };
    otra.mesa.camarero = c;
    c.vuelta = null; // volverá por el camino más corto desde donde acabe
    echarAAndar(c, otra.camino);
    c.fase = 'ida';
    return true;
  }

  function actualizarCamarero(c, i, dt, esperas) {
    switch (c.fase) {
      case 'libre': {
        const tarea = siguienteTarea();
        if (tarea) {
          c.tarea = tarea;
          tarea.mesa.camarero = c;
          if (tarea.tipo === 'servir') listos.splice(listos.indexOf(tarea.mesa.clave), 1);
          // Desde su sitio de espera vuelve al pase y de allí a la mesa.
          const ida = caminos.paseAMesa(tarea.mesa.objeto, tarea.mesa.asiento);
          const desdeEspera = { zona: c.zona, x: c.x, y: c.y };
          echarAAndar(c, [desdeEspera, ...ida]);
          c.bandeja = tarea.tipo === 'servir';
          c.vuelta = ida;
          c.notas = [];
          c.encadenes = tarea.tipo === 'limpiar' ? 0 : encadenes; // con la bandeja llena de platos sucios se va derecho al pase
          c.fase = 'ida';
        } else {
          // Espera quieto junto al pase, mirando a la sala.
          const sitio = esperas[i];
          if (Math.abs(c.x - sitio.x) + Math.abs(c.y - sitio.y) > 0.01 || c.zona !== sitio.zona) {
            if (!c.camino) echarAAndar(c, [{ zona: c.zona, x: c.x, y: c.y }, sitio]);
            andar(c, VEL_CAMARERO, dt);
          } else { c.dx = 0.3; c.dy = 1; c.camino = null; }
        }
        break;
      }
      case 'ida':
        if (andar(c, VEL_CAMARERO, dt)) {
          const m = c.tarea.mesa;
          mirarA(c, m.objeto, m.punto);
          c.fase = 'trabajo';
          c.reloj = entre(aleatorio, c.tarea.tipo === 'servir' ? TIEMPOS.entregar
            : c.tarea.tipo === 'nota' ? TIEMPOS.tomarNota : TIEMPOS.limpiar);
          if (c.tarea.tipo === 'nota') m.estado = 'pidiendo';
        }
        break;
      case 'trabajo': {
        c.reloj -= dt;
        if (c.reloj > 0) break;
        const { tipo, mesa: m } = c.tarea;
        if (tipo === 'servir') {
          m.estado = 'comiendo';
          m.reloj = entre(aleatorio, TIEMPOS.comer);
          c.bandeja = false;
        } else if (tipo === 'nota') {
          c.notas.push(m);
        } else if (tipo === 'limpiar') {
          c.bandeja = true; // se lleva los platos sucios
        }
        if (tipo !== 'limpiar' && encadenar(c)) break;
        echarAAndar(c, c.vuelta ? c.vuelta.slice().reverse() : [{ zona: c.zona, x: c.x, y: c.y }, ...caminos.alPase(c)]);
        c.fase = 'vuelta';
        break;
      }
      case 'vuelta':
        if (andar(c, VEL_CAMARERO, dt)) {
          const { tipo, mesa: m } = c.tarea;
          for (const anotada of c.notas) { // deja en la cocina todas las notas del viaje
            anotada.estado = 'esperando';
            anotada.camarero = null;
            comandas.push({ clave: anotada.clave, falta: entre(aleatorio, TIEMPOS.cocinar) });
          }
          c.notas = [];
          if (tipo === 'limpiar') m.estado = 'libre';
          m.camarero = null;
          c.tarea = null;
          c.bandeja = false;
          c.fase = 'libre';
        }
        break;
      default:
        c.fase = 'libre';
    }
  }

  function actualizar(entrada, dt) {
    const { local, zonas, analisis } = entrada;
    dt = Math.min(dt, 0.25); // si la pestaña estuvo en segundo plano no se salta medio servicio
    const nuevaFirma = JSON.stringify(local.plano.objetos) + zonas.sala.ancho + zonas.sala.alto + zonas.terraza.alto;
    if (nuevaFirma !== firma) { firma = nuevaFirma; reiniciar(local, zonas, analisis); }

    // Camareros: tantos como diga el juego; los nuevos empiezan en el pase.
    const numCamareros = mesas.size ? entrada.camareros : 0;
    const esperas = caminos.esperas(Math.max(1, numCamareros));
    while (camareros.length < numCamareros) {
      const { zona, x, y } = caminos.pase;
      camareros.push({ zona, x, y, dx: 0, dy: 1, camino: null, i: 0, fase: 'libre', tarea: null, bandeja: false, reloj: 0, notas: [], encadenes: 0 });
    }
    // Si sobran, se quitan los que están libres; los ocupados acaban lo que hacían.
    for (let k = camareros.length - 1; k >= 0 && camareros.length > numCamareros; k--) {
      if (camareros[k].fase === 'libre') camareros.splice(k, 1);
    }
    encadenes = encadenesPorViaje(local);
    camareros.forEach((c, i) => actualizarCamarero(c, i, dt, esperas));

    // Llegadas: mientras haya menos gente de la que marca la ocupación, entran grupos a mesas libres.
    const plazas = [...mesas.values()].reduce((s, m) => s + m.plazas, 0);
    const objetivo = Math.min(entrada.maxComensales ?? Infinity, Math.round(plazas * entrada.ocupacion));
    const esperanMesa = entrada.especiales || mesaDeEspecial.size ? atenderEspeciales(entrada.especiales ?? []) : false;
    if (arranque > 0) {
      arranque -= dt;
      if (numCamareros > 0 && objetivo > 0) { arranque = 0; precalentar(objetivo); }
    }
    let dentro = 0;
    for (const m of mesas.values()) dentro += m.grupo.length;
    espera -= dt;
    if (espera <= 0 && dentro < objetivo && numCamareros > 0 && !esperanMesa) {
      const libres = [...mesas.values()].filter((m) => m.estado === 'libre');
      if (libres.length) {
        const mesa = libres[Math.floor(aleatorio() * libres.length)];
        const max = Math.min(mesa.plazas, objetivo - dentro);
        // Grupos de 1 a 4 (cada taburete de la barra tiene plazas = 1, así que allí viene uno solo).
        const tope = Math.min(max, 4);
        llegaGrupo(mesa, 1 + Math.floor(aleatorio() * tope));
        espera = entre(aleatorio, TIEMPOS.entreGrupos);
      }
    }

    // Clientes.
    for (let k = clientes.length - 1; k >= 0; k--) {
      const c = clientes[k];
      if (c.retraso > 0) { c.retraso -= dt; continue; }
      if (c.sentado) continue;
      if (andar(c, VEL_CLIENTE, dt)) {
        if (c.saliendo) { clientes.splice(k, 1); continue; }
        c.sentado = true;
      }
    }

    // Mesas.
    for (const m of mesas.values()) {
      if (m.estado === 'llegando' && m.grupo.every((c) => c.sentado)) {
        m.estado = 'carta';
        m.reloj = entre(aleatorio, TIEMPOS.carta);
      } else if (m.estado === 'carta') {
        m.reloj -= dt;
        if (m.reloj <= 0) { m.estado = 'llamando'; m.reloj = 0; }
      } else if (m.estado === 'llamando') {
        m.reloj += dt; // cuánto llevan esperando (los que más, primero)
      } else if (m.estado === 'comiendo') {
        m.reloj -= dt;
        if (m.reloj <= 0 && !m.grupo[0]?.especial) terminaGrupo(m); // un especial se queda hasta que acaba su visita
      }
    }

    // Cocina: cada cocinero prepara una comanda a la vez.
    const fogones = Math.max(1, entrada.cocineros ?? 1);
    let cocinando = 0;
    for (let k = 0; k < comandas.length && cocinando < fogones; k++, cocinando++) {
      comandas[k].falta -= dt;
    }
    for (let k = comandas.length - 1; k >= 0; k--) {
      if (comandas[k].falta > 0) continue;
      listos.push(comandas[k].clave);
      comandas.splice(k, 1);
    }

    return estado(cocinando);
  }

  const AVISOS = { carta: 'carta', llamando: 'llamando', pidiendo: 'llamando', esperando: 'esperando' };

  function estado(cocinando) {
    const anotadas = new Set(camareros.flatMap((c) => c.notas)); // ya han pedido: el aviso pasa de «llamando» a «esperando»
    const vistaMesas = new Map();
    for (const m of mesas.values()) {
      vistaMesas.set(m.clave, {
        uid: m.uid,
        asiento: m.asiento,
        estado: m.estado,
        sentados: m.grupo.filter((c) => c.sentado).length,
        platos: m.estado === 'comiendo' ? m.grupo.length : 0,
        sucia: m.estado === 'sucia',
        aviso: anotadas.has(m) ? 'esperando' : AVISOS[m.estado] ?? null,
      });
    }
    const sucesos = eventos;
    eventos = [];
    return {
      eventos: sucesos,
      mesas: vistaMesas,
      clientes: clientes.filter((c) => c.retraso <= 0).map((c) => ({
        id: c.id, semilla: c.semilla, zona: c.zona, x: c.x, y: c.y, dx: c.dx, dy: c.dy,
        andando: !c.sentado, mesa: c.mesa, asiento: c.asiento, sentado: c.sentado,
        ...(c.especial ? { especial: c.especial, miembro: c.miembro, saliendo: c.saliendo } : {}),
      })),
      camareros: camareros.map((c) => ({
        zona: c.zona, x: c.x, y: c.y, dx: c.dx, dy: c.dy, visible: true,
        andando: Boolean(c.camino), bandeja: c.bandeja, trabajando: c.fase === 'trabajo',
        tarea: c.tarea?.tipo ?? null,
      })),
      cocinando,
      platosEnPase: listos.length,
    };
  }

  return { actualizar };
}
