// Ciclo de servicio de una tienda (hermano de servicio.js, que es el del restaurante). Los clientes entran, cogen una cesta (o un
// carro en las tiendas grandes y los supermercados), paran de una a cuatro veces delante del género, hacen cola en la caja con
// menos gente, pagan y se van con su bolsa. Cada caja atendida tiene a su cajero detrás, escaneando; los reponedores van del
// pase al mueble que está más vacío con una caja en brazos, colocan y vuelven.
//
// Es solo decoración, como el servicio del restaurante: la simulación (js/sim) cuenta clientes y ventas por intervalo y esto lo
// escenifica a partir de lo que ya hay (`analisis`, `ocupacion`, `local.existencias`). No escribe en el estado.
//
// Coordenadas: casillas del plano {zona, x, y} (como servicio.js; las vistas suman 0,5 para el centro de la casilla).
import { crearCaminos, echarAAndar, andar } from './caminos.js';
import { IDS_SECCIONES } from '../sim/datos/comercio/productos.js';

export const TIEMPOS_TIENDA = {
  mirar: [3, 6], // parado delante del género, con el brazo estirado
  coger: [0.8, 1.3], // coger la cesta o el carro en la puerta
  entreClientes: [0.7, 2.2], // pausa entre la llegada de un cliente y el siguiente
  colocar: [3, 3], // el reponedor deja la caja en la balda
  descanso: [1, 2.2], // el reponedor, antes de buscar el siguiente mueble
  aviso: 1.8, // lo que dura el «❓» sobre un cliente que no encuentra nada
  porArticulo: 0.55, // escanear un artículo
  paga: [1.2, 4], // límites de lo que tarda en pagar
};
export const VEL_CLIENTE_TIENDA = 2.1; // casillas por segundo
export const VEL_REPONEDOR = 2.8;
export const UMBRAL_POCO_GENERO = 0.15; // por debajo, el mueble enseña «📦»
export const UMBRAL_REPONER = 0.85; // por encima, el reponedor no se molesta
const HUECOS_COLA = 6;

const entre = (aleatorio, [a, b]) => a + aleatorio() * (b - a);
const unoACero = (x) => (x > 0 ? Math.min(1, x) : 0);

/**
 * Lo llena que está cada sección (0..1) y la trastienda. Mismo cálculo que js/ui/escena.js (existencias entre lo que cabe en los
 * muebles usables); se repite aquí para que este módulo no dependa de la escena y los tests lo usen solos.
 * Devuelve { porSeccion, reservas, media, bajas }: `bajas`, las secciones con mueble y por debajo del umbral.
 */
export function llenadoDe(local, analisis) {
  const porSeccion = {};
  const abiertas = [];
  for (const s of IDS_SECCIONES) {
    const cabe = analisis.capacidadSeccion?.[s] ?? 0;
    porSeccion[s] = cabe > 0 ? unoACero((local.existencias?.[s] ?? 0) / cabe) : 0;
    if (cabe > 0) abiertas.push(s);
  }
  const cabeAlmacen = analisis.capacidadTrastienda ?? 0;
  return {
    porSeccion,
    reservas: cabeAlmacen > 0 ? unoACero((local.reservas ?? 0) / cabeAlmacen) : 0,
    media: abiertas.length ? abiertas.reduce((a, s) => a + porSeccion[s], 0) / abiertas.length : 0,
    bajas: abiertas.filter((s) => porSeccion[s] < UMBRAL_POCO_GENERO),
  };
}

/** Cuánta gente se dibuja a la vez como mucho, según el espacio libre de la tienda y el tope de la calidad gráfica. */
export function aforoVisual(analisis, maxClientes = 28) {
  return Math.max(2, Math.min(maxClientes, Math.max(4, Math.round((analisis.libresAccesibles ?? 12) / 3))));
}

// Sentido en el que mira el frente de un mueble (la cara por la que se le atiende) según su giro: el modelo mira a +z y, girado
// 90 grados, a +x (vista3d.js rota el grupo con rotation.y = π/2).
const frente = (objeto) => (objeto.rot ? { x: 1, y: 0 } : { x: 0, y: 1 });

/**
 * Crea el servicio. aleatorio: números en [0, 1) (Math.random por defecto; los tests pasan uno con semilla).
 *
 * actualizar(entrada, dt) con entrada = { local, zonas, analisis, ocupacion, cajeros, reponedores, maxClientes, llenado }:
 *   cajeros      cuántas cajas están atendidas (las de autoservicio van aparte, sin cajero)
 *   reponedores  cuántos reponedores se dibujan
 *   llenado      { sección: 0..1 } (si falta, se calcula con llenadoDe)
 *   especiales   [{ id }] clientes especiales que están dentro (opcional): recorren la tienda hasta que salen de la lista y entonces se van
 * y devuelve lo que hay que dibujar:
 *   clientes     [{ id, semilla, zona, x, y, dx, dy, andando, pose ('buscar' | 'empujar' | null), cesta ('cesta' | 'carro' | null),
 *                   bolsa, aviso ('❓' | null), especial?, saliendo? }]
 *   cajeros      [{ uid, zona, x, y, dx, dy, pose ('escanear' | null) }]
 *   reponedores  [{ zona, x, y, dx, dy, andando, bandeja, pose ('colocar' | null), objetivo (uid del mueble) }]
 *   cajas        Map uid → { atendida, cola (personas esperando o pagando) }
 *   eventos      de este fotograma: { tipo: 'entra', uid } | { tipo: 'pago', uid (de la caja), articulos } |
 *                { tipo: 'escaner', uid } (un artículo escaneado) | { tipo: 'reponer', uid } | { tipo: 'carrito' } (coge un carro)
 *   avisos       [{ uid, seccion, tipo: 'poco' }] muebles con poco género: encima se dibuja «📦»
 */
export function crearServicioTienda({ aleatorio = Math.random } = {}) {
  let firma = '';
  let caminos = null;
  let muebles = []; // { uid, objeto, seccion, zona, tipo }
  let cajas = []; // { uid, objeto, tipo, auto, atendida, celdaCajero, celdaPago, cola: [], cajero: {…}|null, hueco: [] }
  let clientes = [];
  let reponedores = [];
  let siguienteId = 1;
  let espera = 0;
  let arranque = 2;
  let eventos = [];
  let t = 0;
  let precalentando = false;
  let zonas0 = null;
  let llenadoActual = {};
  let local0 = null;
  let dentroEspeciales = new Set(); // ids de los clientes especiales que están de visita

  // ---------- Preparar el local ----------

  function celdaLibre(zona, x, y) {
    const { ancho, alto } = zonas0[zona];
    return x >= 0 && y >= 0 && x < ancho && y < alto && caminos.libres[zona][y * ancho + x];
  }

  /** Casillas junto a una caja para el cajero (detrás, o a un lado) y para el cliente (delante), y los huecos de la cola. */
  function prepararCaja(objeto, tipo, atendida) {
    const f = frente(objeto);
    const cx = objeto.x, cy = objeto.y;
    const atras = [cx - f.x, cy - f.y];
    const lados = [[cx + f.y, cy + f.x], [cx - f.y, cy - f.x]];
    const delante = [cx + f.x, cy + f.y];
    const libre = ([x, y]) => celdaLibre('sala', x, y);
    // Primero la casilla de los clientes (delante, o al lado, o detrás si no hay otra) y luego, de las que queden, la del cajero.
    const celdaPago = [delante, ...lados, atras].find(libre) ?? null;
    const otra = (c) => libre(c) && (!celdaPago || c[0] !== celdaPago[0] || c[1] !== celdaPago[1]);
    const celdaCajero = [atras, ...lados, delante].find(otra) ?? null;
    // La cola: casillas libres por orden de cercanía a la de pago (sin la del cajero).
    const huecos = [];
    if (celdaPago) {
      const { ancho, alto } = zonas0.sala;
      const vistas = new Set([celdaPago[1] * ancho + celdaPago[0]]);
      if (celdaCajero) vistas.add(celdaCajero[1] * ancho + celdaCajero[0]); // la cola no se mete en el sitio del cajero
      const cola = [celdaPago];
      for (let i = 0; i < cola.length && huecos.length < HUECOS_COLA; i++) {
        const [x, y] = cola[i];
        huecos.push(cola[i]);
        // La cola crece hacia fuera (en el sentido del frente de la caja) y se abre a los lados.
        for (const [nx, ny] of [[x + f.x, y + f.y], [x + f.y, y + f.x], [x - f.y, y - f.x]]) {
          const c = ny * ancho + nx;
          if (nx < 0 || ny < 0 || nx >= ancho || ny >= alto || vistas.has(c) || !caminos.libres.sala[c]) continue;
          vistas.add(c);
          cola.push([nx, ny]);
        }
      }
    }
    return { objeto, tipo, auto: tipo === 'caja_auto', atendida, celdaCajero, celdaPago, huecos, cola: [], cajero: null };
  }

  function reiniciar(local, zonas, analisis) {
    caminos = crearCaminos(local, zonas);
    zonas0 = zonas;
    muebles = [];
    cajas = [];
    const porUid = new Map(local.plano.objetos.map((o) => [o.uid, o]));
    for (const p of analisis.puestos ?? []) {
      const objeto = porUid.get(p.uid);
      if (!p.usable || !objeto) continue;
      if (p.seccion) muebles.push({ uid: p.uid, objeto, seccion: p.seccion, zona: objeto.zona, tipo: p.tipo });
    }
    for (const p of analisis.puestos ?? []) {
      const objeto = porUid.get(p.uid);
      if (!p.usable || !objeto || !p.caja) continue;
      const c = prepararCaja(objeto, p.tipo, p.caja === 'auto');
      c.uid = p.uid;
      if (c.celdaPago) cajas.push(c);
    }
    clientes = [];
    reponedores = [];
    espera = 0;
    arranque = 2;
    eventos = [];
  }

  // ---------- Clientes ----------

  const lado = () => (aleatorio() < 0.5 ? -1 : 1);
  const punto = (zona, x, y) => ({ zona, x, y });

  /** Elige hasta cuatro muebles que visitar (sin repetir sección seguida). */
  function elegirParadas() {
    if (!muebles.length) return [];
    const n = 1 + Math.floor(aleatorio() * 4);
    const paradas = [];
    for (let i = 0; i < n; i++) {
      let m = muebles[Math.floor(aleatorio() * muebles.length)];
      if (muebles.length > 1 && paradas.at(-1) === m) m = muebles[(muebles.indexOf(m) + 1) % muebles.length];
      paradas.push(m);
    }
    return paradas;
  }

  function llega() {
    const id = siguienteId++;
    const grande = (local0.categoria ?? 0) >= 2;
    const c = {
      id, semilla: id * 101 + 17, zona: 'sala', x: 0, y: 0, dx: 0, dy: -1, camino: null, i: 0, estado: 'entrando',
      paradas: elegirParadas(), parada: 0, reloj: 0, cesta: grande ? 'carro' : 'cesta', bolsa: false, aviso: null, avisoReloj: 0,
      articulos: 0, caja: null, hueco: -1, pose: null,
    };
    echarAAndar(c, caminos.desdeCalle(lado()).map((q) => ({ ...q })));
    clientes.push(c);
    if (!precalentando) eventos.push({ tipo: 'entra', uid: c.id });
    return c;
  }

  function irAParada(c) {
    const m = c.paradas[c.parada];
    c.estado = 'yendo';
    echarAAndar(c, caminos.desdeHasta(punto(c.zona, c.x, c.y), m.objeto).map((q) => ({ ...q })));
  }

  /** La caja con menos gente (las rápidas, solo para quien lleva poco). Null si no hay ninguna abierta. */
  function elegirCaja(c) {
    let mejor = null;
    for (const k of cajas) {
      if (!k.atendida) continue;
      if (k.tipo === 'caja_rapida' && c.articulos > 3) continue;
      if (!mejor || k.cola.length < mejor.cola.length) mejor = k;
    }
    return mejor;
  }

  function irACaja(c) {
    const k = elegirCaja(c);
    if (!k) { irse(c); return; }
    c.caja = k;
    k.cola.push(c);
    c.hueco = Math.min(k.cola.length - 1, k.huecos.length - 1);
    c.estado = 'colaYendo';
    const [hx, hy] = k.huecos[c.hueco];
    echarAAndar(c, caminos.hastaCasilla('sala', caminos.celda(c.zona, c), [hx, hy]).map((q) => ({ ...q })));
  }

  function irse(c) {
    if (c.caja) { c.caja.cola = c.caja.cola.filter((o) => o !== c); c.caja = null; }
    c.estado = 'saliendo';
    c.pose = null;
    echarAAndar(c, caminos.haciaCalle(punto(c.zona, c.x, c.y), lado()).map((q) => ({ ...q })));
  }

  /** Acaba la visita de un cliente especial: se va con su bolsa sin hacer cola (la cuenta la ha llevado ya la simulación). */
  function despedirEspecial(c) {
    c.bolsa = c.articulos > 0;
    c.cesta = null;
    irse(c);
  }

  /**
   * Cada uno avanza al hueco libre más cercano a la caja (si el de delante ya pagó, la cola se mueve). Se mira en cada fotograma
   * y también a quien aún va andando hacia su hueco: si el de delante pagaba justo mientras él llegaba, se quedaba en un hueco
   * lejano para siempre, el primero sin llegar a la caja y toda la cola parada detrás.
   */
  function avanzarCola(k) {
    k.cola.forEach((c, pos) => {
      const quiere = Math.min(pos, k.huecos.length - 1);
      if ((c.estado === 'cola' || c.estado === 'colaYendo') && quiere < c.hueco) {
        c.hueco = quiere;
        c.estado = 'colaYendo';
        const [hx, hy] = k.huecos[quiere];
        echarAAndar(c, caminos.hastaCasilla('sala', caminos.celda(c.zona, c), [hx, hy]).map((q) => ({ ...q })));
      }
    });
  }

  function actualizarCliente(c, dt) {
    c.pose = null;
    if (c.avisoReloj > 0) { c.avisoReloj -= dt; if (c.avisoReloj <= 0) c.aviso = null; }
    switch (c.estado) {
      case 'entrando':
        if (andar(c, VEL_CLIENTE_TIENDA, dt)) {
          c.estado = 'cogiendo';
          c.reloj = entre(aleatorio, TIEMPOS_TIENDA.coger);
          if (!precalentando && c.cesta === 'carro') eventos.push({ tipo: 'carrito', uid: c.id });
        }
        break;
      case 'cogiendo':
        c.reloj -= dt;
        if (c.reloj <= 0) {
          if (c.especial && !c.paradas.length && dentroEspeciales.has(c.especial)) c.reloj = 1; // aún no hay baldas: espera junto a la puerta
          else if (c.especial && !dentroEspeciales.has(c.especial)) despedirEspecial(c);
          else if (c.paradas.length) irAParada(c);
          else irACaja(c);
        }
        break;
      case 'yendo':
        c.pose = c.cesta === 'carro' ? 'empujar' : null;
        if (andar(c, VEL_CLIENTE_TIENDA, dt)) {
          c.estado = 'mirando';
          c.reloj = entre(aleatorio, TIEMPOS_TIENDA.mirar);
          const m = c.paradas[c.parada].objeto;
          mirarAlMueble(c, m);
        }
        break;
      case 'mirando': {
        c.pose = 'buscar';
        c.reloj -= dt;
        if (c.reloj <= 0) {
          const m = c.paradas[c.parada];
          if ((llenadoActual[m.seccion] ?? 0) > 0.02) c.articulos++;
          else { c.aviso = '❓'; c.avisoReloj = TIEMPOS_TIENDA.aviso; }
          c.parada++;
          if (c.especial && dentroEspeciales.has(c.especial)) { c.parada %= c.paradas.length; c.articulos = Math.min(c.articulos, 4); irAParada(c); } // da otra vuelta
          else if (c.especial) despedirEspecial(c);
          else if (c.parada < c.paradas.length) irAParada(c);
          else irACaja(c);
        }
        break;
      }
      case 'colaYendo':
        c.pose = c.cesta === 'carro' ? 'empujar' : null;
        if (andar(c, VEL_CLIENTE_TIENDA, dt)) c.estado = 'cola';
        break;
      case 'cola': {
        const k = c.caja;
        if (k && k.cola[0] === c && c.hueco === 0 && !k.ocupada) {
          k.ocupada = c;
          c.estado = 'pagando';
          c.reloj = Math.max(TIEMPOS_TIENDA.paga[0], Math.min(TIEMPOS_TIENDA.paga[1], (c.articulos || 1) * TIEMPOS_TIENDA.porArticulo + 0.6));
          c.total = c.reloj;
          c.escaneados = 0;
          mirarAlMueble(c, k.objeto, 1, 1);
        }
        break;
      }
      case 'pagando': {
        const k = c.caja;
        c.reloj -= dt;
        // Un pitido por artículo, repartidos por el tiempo que dura el cobro.
        const hechos = Math.min(c.articulos, Math.floor((1 - Math.max(0, c.reloj) / c.total) * c.articulos));
        while (c.escaneados < hechos) { c.escaneados++; if (!precalentando) eventos.push({ tipo: 'escaner', uid: k.uid }); }
        if (c.reloj <= 0) {
          if (c.articulos > 0) {
            eventos.push({ tipo: 'pago', uid: k.uid, articulos: c.articulos });
            c.bolsa = true;
          }
          c.cesta = null;
          k.cola = k.cola.filter((o) => o !== c);
          k.ocupada = null;
          avanzarCola(k);
          c.caja = null;
          irse(c);
        }
        break;
      }
      case 'saliendo':
        if (andar(c, VEL_CLIENTE_TIENDA, dt)) c.fuera = true;
        break;
      default:
        break;
    }
  }

  /** Gira a quien sea hacia el centro de un mueble (w y h: su huella ya girada; por defecto la de la planta). */
  function mirarAlMueble(c, objeto, w = objeto.rot ? 1 : 2, h = objeto.rot ? 2 : 1) {
    const dx = objeto.x + (w - 1) / 2 - c.x, dy = objeto.y + (h - 1) / 2 - c.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.001) { c.dx = dx / d; c.dy = dy / d; }
  }

  // ---------- Reponedores ----------

  function nuevoReponedor(i) {
    const p = caminos.pase;
    return { i, zona: p.zona, x: p.x, y: p.y, dx: 0, dy: 1, camino: null, estado: 'espera', reloj: entre(aleatorio, TIEMPOS_TIENDA.descanso) + i * 0.7, bandeja: false, objetivo: null, pose: null };
  }

  /** El mueble más vacío al que nadie va (si queda por debajo del umbral). */
  function elegirMueble() {
    let mejor = null, nivel = UMBRAL_REPONER;
    for (const m of muebles) {
      const f = llenadoActual[m.seccion] ?? 0;
      if (f >= nivel) continue;
      if (reponedores.some((r) => r.objetivo === m.uid)) continue;
      mejor = m; nivel = f;
    }
    return mejor;
  }

  function actualizarReponedor(r, dt) {
    r.pose = null;
    switch (r.estado) {
      case 'espera': {
        r.reloj -= dt;
        if (r.reloj > 0) break;
        const m = elegirMueble();
        if (!m) { r.reloj = entre(aleatorio, TIEMPOS_TIENDA.descanso); break; }
        r.objetivo = m.uid;
        r.bandeja = true;
        r.estado = 'yendo';
        echarAAndar(r, caminos.desdeHasta(punto(r.zona, r.x, r.y), m.objeto).map((q) => ({ ...q })));
        r.mueble = m;
        break;
      }
      case 'yendo':
        if (andar(r, VEL_REPONEDOR, dt)) {
          r.estado = 'colocando';
          r.reloj = TIEMPOS_TIENDA.colocar[0];
          mirarAlMueble(r, r.mueble.objeto);
        }
        break;
      case 'colocando':
        r.pose = 'colocar';
        r.reloj -= dt;
        if (r.reloj <= 0) {
          r.bandeja = false;
          eventos.push({ tipo: 'reponer', uid: r.objetivo });
          r.estado = 'volviendo';
          echarAAndar(r, caminos.alPase(punto(r.zona, r.x, r.y)).map((q) => ({ ...q })));
        }
        break;
      case 'volviendo':
        if (andar(r, VEL_REPONEDOR, dt)) {
          r.objetivo = null;
          r.mueble = null;
          r.estado = 'espera';
          r.reloj = entre(aleatorio, TIEMPOS_TIENDA.descanso);
        }
        break;
      default:
        break;
    }
  }

  // ---------- Fotograma ----------

  /** Al abrir la vista el local ya está en marcha: reparte gente a medias de su recorrido. */
  function precalentar(objetivo) {
    precalentando = true;
    for (let i = 0; i < objetivo; i++) {
      const c = llega();
      const m = c.paradas[0];
      c.camino = null;
      if (m && aleatorio() < 0.7) { // mirando el género de su primera parada
        const fin = caminos.desdeHasta(caminos.puerta, m.objeto).at(-1);
        c.zona = fin.zona; c.x = fin.x; c.y = fin.y;
        c.estado = 'mirando';
        c.reloj = entre(aleatorio, TIEMPOS_TIENDA.mirar) * aleatorio();
        mirarAlMueble(c, m.objeto);
      } else { // ya con su compra, camino de la caja
        c.zona = caminos.puerta.zona; c.x = caminos.puerta.x; c.y = caminos.puerta.y;
        c.parada = c.paradas.length;
        c.articulos = c.paradas.filter((m) => (llenadoActual[m.seccion] ?? 0) > 0.02).length; // solo se lleva lo que había
        irACaja(c);
      }
    }
    precalentando = false;
  }

  function actualizar(entrada, dt) {
    const { local, zonas, analisis, ocupacion = 0, cajeros = 0, reponedores: nRepo = 0, maxClientes = 28 } = entrada;
    t += dt;
    const nueva = `${local.plano.objetos.map((o) => `${o.uid}${o.tipo}${o.zona}${o.x},${o.y}${o.rot ? 'r' : ''}`).join(';')}|${local.categoria ?? 0}`;
    if (nueva !== firma) {
      firma = nueva;
      local0 = local;
      local0 = local;
      reiniciar(local, zonas, analisis);
    }
    local0 = local;
    let sinAtender = cajeros; // las primeras cajas tienen cajero (el dueño atiende una); las de autoservicio, ninguno
    for (const k of cajas) {
      k.atendida = k.auto || sinAtender > 0;
      if (!k.auto && sinAtender > 0) sinAtender--;
    }
    const lleno = entrada.llenado ?? llenadoDe(local, analisis).porSeccion;
    llenadoActual = lleno;
    eventos = [];

    const aforo = aforoVisual(analisis, maxClientes);
    const objetivo = ocupacion > 0 && cajas.length + muebles.length > 0 ? Math.min(aforo, Math.max(1, Math.round(ocupacion * aforo))) : 0;
    if (arranque > 0) {
      arranque -= dt;
      if (objetivo > 0) { precalentar(Math.ceil(objetivo * 0.7)); arranque = 0; }
    }

    // Clientes especiales: el que acaba de llegar entra por la puerta como los demás.
    if (entrada.especiales || dentroEspeciales.size) {
      dentroEspeciales = new Set((entrada.especiales ?? []).map((x) => x.id));
      for (const id of dentroEspeciales) if (!clientes.some((c) => c.especial === id)) llega().especial = id;
    }

    // Llegadas.
    espera -= dt;
    const dentro = clientes.filter((c) => c.estado !== 'saliendo').length;
    if (espera <= 0 && dentro < objetivo) {
      llega();
      espera = entre(aleatorio, TIEMPOS_TIENDA.entreClientes);
    }

    for (const c of clientes) actualizarCliente(c, dt);
    clientes = clientes.filter((c) => !c.fuera);
    for (const k of cajas) avanzarCola(k);

    // Reponedores: los que sobren desaparecen, los que falten salen del pase.
    // El dueño también repone (a media jornada, REPOSICION_DUENO): se dibuja uno más aunque no haya contratados, o la trastienda parecería vacía.
    const quiere = Math.min(6, Math.max(0, nRepo) + 1) * (muebles.length ? 1 : 0);
    while (reponedores.length < quiere) reponedores.push(nuevoReponedor(reponedores.length));
    while (reponedores.length > quiere) reponedores.pop();
    for (const r of reponedores) actualizarReponedor(r, dt);

    // Cajeros: uno detrás de cada caja atendida (no automática), escaneando mientras alguien paga.
    for (const k of cajas) {
      const necesita = k.atendida && !k.auto && k.celdaCajero;
      if (necesita && !k.cajero) {
        const [x, y] = k.celdaCajero;
        k.cajero = { uid: k.uid, zona: 'sala', x, y, dx: k.objeto.x - x, dy: k.objeto.y - y, pose: null };
        const d = Math.hypot(k.cajero.dx, k.cajero.dy) || 1;
        k.cajero.dx /= d; k.cajero.dy /= d;
      } else if (!necesita) k.cajero = null;
      if (k.cajero) k.cajero.pose = k.ocupada ? 'escanear' : null;
    }

    return estado(analisis, local);
  }

  function estado(analisis, local) {
    const cuenta = new Map();
    for (const k of cajas) cuenta.set(k.uid, { atendida: k.atendida, cola: k.cola.length });
    const avisos = [];
    for (const m of muebles) if ((llenadoActual[m.seccion] ?? 0) < UMBRAL_POCO_GENERO) avisos.push({ uid: m.uid, seccion: m.seccion, tipo: 'poco' });
    return {
      clientes: clientes.map((c) => ({
        id: c.id, semilla: c.semilla, zona: c.zona, x: c.x, y: c.y, dx: c.dx, dy: c.dy,
        andando: c.camino !== null,
        pose: c.pose, cesta: c.cesta, bolsa: c.bolsa, aviso: c.aviso, estado: c.estado,
        ...(c.especial ? { especial: c.especial, saliendo: c.estado === 'saliendo' } : {}),
      })),
      cajeros: cajas.filter((k) => k.cajero).map((k) => k.cajero),
      reponedores: reponedores.map((r) => ({
        zona: r.zona, x: r.x, y: r.y, dx: r.dx, dy: r.dy, andando: r.camino !== null, bandeja: r.bandeja, pose: r.pose, objetivo: r.objetivo,
      })),
      cajas: cuenta,
      eventos,
      avisos,
      llenado: llenadoActual,
    };
  }

  return { actualizar, reiniciar: () => { firma = ''; } };
}
