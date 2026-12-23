// Los otros ocho efectos de los sabotajes en 3D (docs/sabotaje.md, 6.5 y S4): moscas, palomas, reservas fantasma, la furgoneta
// pinchada del proveedor, el apagón, la charanga, la inspección de sanidad y la reseña falsa. Todo por código, sin modelos ni
// imágenes. Mismo contrato que los constructores de constructoresSabotaje.js:
//
//   (kit, f, semilla, ctx) → { obj, fijarOpacidad(o), actualizar(t), dispose(), luz?(t) }
//
//   kit: lo compartido (geometrías y texturas) · f: la fachada ({ x0, ancho, xVentana0, xVentana1, xPuerta, yVentana0,
//   yVentana1 }, con la fachada en z = 0 y la acera hacia z positivas) · semilla: la del sabotaje.
//   ctx: { interior, mesas: [{ x, y, z }], terraza: [{ x, y, z }], techo, zBase } — dónde están las mesas de la sala y de la
//   terraza (en el mundo de quien dibuja: la calle o el interior), la altura del tejado (solo la calle) y cuánto hay que
//   mover hacia la calle lo que va pegado a la fachada (en el interior, la acera empieza en `zBase`).
//   luz(t): solo el apagón; de 0 a 1, cuánta luz le queda al local (la capa la mezcla con el fundido y se la da a quien dibuja).
//
// Presupuesto por local afectado: en torno a 12 llamadas de dibujo y 4000 triángulos como mucho; en calidad baja, la mitad de
// bichos y notas. Lo que se ve sale de la semilla (../sabotajeVisual.js usa lo mismo), así que todas las pantallas ven lo mismo.
import * as THREE from 'three';
import { crearPrng, mezclarSemilla } from '../../sim/prng.js';
import { material, limitar } from './constructoresSabotaje.js';

const entera = (semilla) => (Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0);
const generador = (semilla, sal) => crearPrng(mezclarSemilla(entera(semilla), sal));
const ACERA = 2.6; // lo que mide la acera (vistaCalle3d.js); solo para colocar la furgoneta junto al bordillo

/** Material con transparencia que recuerda su opacidad máxima, para el fundido. */
function opaco(opciones) {
  const m = material({ transparent: true, ...opciones });
  m.userData.base = opciones.opacity ?? 1;
  return m;
}
function sprite(mapa, color, opacidad = 1) {
  const m = new THREE.SpriteMaterial({ map: mapa, color, transparent: true, depthWrite: false, opacity: opacidad });
  m.userData.base = opacidad;
  return m;
}
/** fijarOpacidad estándar: todos los materiales a su opacidad máxima por `o`. */
const fundidoDe = (materiales) => (o) => { for (const m of materiales) m.opacity = o * (m.userData.base ?? 1); };
const liberar = (lista) => { for (const x of lista) x.dispose?.(); };

/** Dónde está cada cosa: las mesas que da el contexto o, si no hay, un hueco delante de la puerta. */
function mesasDe(lista, f, ctx, alto = 0.9) {
  if (Array.isArray(lista) && lista.length) return lista;
  return [{ x: f.xPuerta ?? f.x0 + f.ancho / 2, y: alto, z: (ctx.zBase ?? 0) + 0.45 }];
}

// ---------- Moscas ----------
/** Un enjambre de moscas que zumban sobre las mesas, y un bote de cristal volcado en la primera. */
export function construirMoscas(kit, f, semilla, ctx = {}) {
  const r = generador(semilla, 0x30c5);
  const n = kit.calidad === 'baja' ? 12 : 24;
  const centros = mesasDe(ctx.mesas, f, ctx, 0.95);
  const grupo = new THREE.Group();
  grupo.name = 'moscas';
  const matMosca = opaco({ color: '#1b1b1f', roughness: 0.5 });
  const moscas = new THREE.InstancedMesh(kit.geo.esferaBaja, matMosca, n);
  moscas.frustumCulled = false; // se mueven por todo el local: que no desaparezcan al borde
  const datos = Array.from({ length: n }, (_, i) => ({
    c: centros[i % centros.length],
    fx: 2.2 + r() * 2.4, fy: 3 + r() * 3, fz: 1.6 + r() * 2.2,
    ph: r() * 6.28, ph2: r() * 6.28, ph3: r() * 6.28,
    rx: 0.22 + r() * 0.28, rz: 0.16 + r() * 0.22, alto: 0.16 + r() * 0.28,
  }));
  grupo.add(moscas);
  const matBote = opaco({ color: '#d7ecd0', roughness: 0.15, opacity: 0.45 });
  const bote = new THREE.Mesh(kit.geo.cilindro, matBote);
  const c0 = centros[0];
  bote.scale.set(0.09, 0.15, 0.09);
  bote.rotation.z = 1.35;
  bote.position.set(c0.x + 0.1, c0.y + 0.05, c0.z + 0.05);
  grupo.add(bote);

  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const esc = new THREE.Vector3();
  const q = new THREE.Quaternion();
  let o = 1;
  function colocar(t) {
    const huida = 1 - o; // al arreglarlo, las moscas salen volando hacia arriba
    const tam = 0.05 * (0.2 + 0.8 * o);
    datos.forEach((d, i) => {
      pos.set(
        d.c.x + Math.sin(t * d.fx + d.ph) * d.rx + huida * (d.ph - 3) * 0.3,
        d.c.y + d.alto + Math.sin(t * d.fy + d.ph2) * 0.1 + huida * 2.2,
        d.c.z + Math.cos(t * d.fz + d.ph3) * d.rz,
      );
      moscas.setMatrixAt(i, m4.compose(pos, q, esc.set(tam, tam * 0.8, tam)));
    });
    moscas.instanceMatrix.needsUpdate = true;
  }
  colocar(0);
  return {
    obj: grupo,
    fijarOpacidad(valor) { o = valor; fundidoDe([matMosca, matBote])(valor); },
    actualizar: colocar,
    dispose() { liberar([matMosca, matBote, moscas]); },
  };
}

// ---------- Palomas ----------
/** Palomas picoteando el pan de la terraza: unas sobre las mesas y otras en el suelo. Al arreglarlo, levantan el vuelo. */
export function construirPalomas(kit, f, semilla, ctx = {}) {
  const r = generador(semilla, 0x9a10);
  const n = kit.calidad === 'baja' ? 4 : 8;
  const mesas = Array.isArray(ctx.terraza) ? ctx.terraza : [];
  const zb = ctx.zBase ?? 0;
  const sitios = [];
  for (let i = 0; i < n; i++) {
    if (mesas.length) {
      const m = mesas[i % mesas.length];
      const encima = i < mesas.length;
      sitios.push(encima
        ? { x: m.x + (r() - 0.5) * 0.4, y: m.y + 0.04, z: m.z + (r() - 0.5) * 0.3 }
        : { x: m.x + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.5), y: 0.05, z: m.z + (r() - 0.5) * 0.9 });
    } else { // sin terraza (solo desde el modo desarrollador): en la acera, delante del local
      sitios.push({ x: f.x0 + 0.6 + r() * Math.max(0.5, f.ancho - 1.2), y: 0.05, z: zb + 0.6 + r() * 0.9 });
    }
  }
  const grupo = new THREE.Group();
  grupo.name = 'palomas';
  const matCuerpo = opaco({ color: '#ffffff', roughness: 0.8 });
  const cuerpos = new THREE.InstancedMesh(kit.geo.esferaBaja, matCuerpo, n);
  const cabezas = new THREE.InstancedMesh(kit.geo.esferaBaja, matCuerpo, n);
  cuerpos.frustumCulled = false;
  cabezas.frustumCulled = false;
  const tonos = ['#8d93a0', '#7a8090', '#a4a9b4', '#6f7585', '#b9bcc4'];
  const datos = sitios.map((s, i) => {
    const d = { ...s, mira: r() < 0.5 ? -1 : 1, ph: r() * 6.28, ritmo: 2.4 + r() * 1.8, giro: (r() - 0.5) * 0.6 };
    const c = new THREE.Color(tonos[Math.floor(r() * tonos.length)]);
    cuerpos.setColorAt(i, c);
    cabezas.setColorAt(i, c.clone().multiplyScalar(0.75));
    return d;
  });
  grupo.add(cuerpos, cabezas);

  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const esc = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  let o = 1;
  function colocar(t) {
    const v = 1 - o; // 0 posadas, 1 ya se han ido
    datos.forEach((d, i) => {
      const pica = Math.max(0, Math.sin(t * d.ritmo + d.ph)) ** 3; // 0 a 1: el picotazo
      const aleteo = v > 0.02 ? Math.sin(t * 30 + d.ph) * 0.35 : 0;
      const x = d.x + d.mira * v * v * 3;
      const y = d.y + 0.1 + v * v * 3.2 + Math.abs(aleteo) * 0.05;
      q.setFromEuler(e.set(0, d.giro + (d.mira > 0 ? 0 : Math.PI), 0));
      cuerpos.setMatrixAt(i, m4.compose(pos.set(x, y, d.z), q, esc.set(0.3, 0.19 * (1 + aleteo), 0.19)));
      const px = x + d.mira * (0.15 + pica * 0.05);
      cabezas.setMatrixAt(i, m4.compose(pos.set(px, y + 0.1 - pica * 0.13, d.z), q, esc.set(0.1, 0.1, 0.1)));
    });
    cuerpos.instanceMatrix.needsUpdate = true;
    cabezas.instanceMatrix.needsUpdate = true;
    if (cuerpos.instanceColor) cuerpos.instanceColor.needsUpdate = true;
    if (cabezas.instanceColor) cabezas.instanceColor.needsUpdate = true;
  }
  colocar(0);
  return {
    obj: grupo,
    fijarOpacidad(valor) { o = valor; matCuerpo.opacity = Math.min(1, valor * 1.8); },
    actualizar: colocar,
    dispose() { liberar([matCuerpo, cuerpos, cabezas]); },
  };
}

// ---------- Reserva fantasma ----------
/** Tarjetas «Reservado» en las mesas, un fantasma flotando sobre la primera y, desde la calle, un cartel en la puerta. */
export function construirReservaFantasma(kit, f, semilla, ctx = {}) {
  const r = generador(semilla, 0x7e5e);
  const escala = kit.calidad === 'baja' ? 0.5 : 1;
  const grupo = new THREE.Group();
  grupo.name = 'reserva_fantasma';
  const mesas = Array.isArray(ctx.mesas) ? ctx.mesas.slice(0, kit.calidad === 'baja' ? 4 : 8) : [];
  const propios = [];
  const materiales = [];
  if (mesas.length) {
    const mapa = kit.texturas.cartel('RESERVADO', { fondo: '#fff8e0', tinta: '#b3261e', borde: '#b3261e', ancho: 192, alto: 112, escala });
    const mat = opaco({ map: mapa, side: THREE.DoubleSide, roughness: 0.6 });
    const tarjetas = new THREE.InstancedMesh(kit.geo.plano, mat, mesas.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    mesas.forEach((m, i) => {
      q.setFromEuler(e.set(-0.3, (r() - 0.5) * 0.5, 0));
      tarjetas.setMatrixAt(i, m4.compose(new THREE.Vector3(m.x, m.y + 0.09, m.z), q, new THREE.Vector3(0.3, 0.18, 1)));
    });
    tarjetas.instanceMatrix.needsUpdate = true;
    grupo.add(tarjetas);
    materiales.push(mat);
    propios.push(mat, tarjetas);
  }
  // El fantasma que ha hecho la reserva, flotando sobre la primera mesa.
  const c0 = mesas[0] ?? mesasDe(null, f, ctx, 0.9)[0];
  const matFantasma = sprite(kit.texturas.simbolo('👻', 96), '#ffffff', 0.9);
  const fantasma = new THREE.Sprite(matFantasma);
  fantasma.scale.set(0.42, 0.42, 1);
  grupo.add(fantasma);
  materiales.push(matFantasma);
  propios.push(matFantasma);
  // Cartel en la puerta (solo desde la calle: en el interior no se ve la fachada).
  if (!ctx.interior) {
    const mapa = kit.texturas.cartel('RESERVADO\nA NOMBRE DE NADIE', { fondo: '#fff8e0', tinta: '#b3261e', borde: '#b3261e', ancho: 256, alto: 128, escala });
    const mat = opaco({ map: mapa, roughness: 0.6 });
    const cartel = new THREE.Mesh(kit.geo.plano, mat);
    cartel.scale.set(0.5, 0.25, 1);
    cartel.position.set(f.xPuerta, 1.1, -0.15 + 0.02); // sobre la puerta, que está algo hundida (vistaCalle3d.js)
    grupo.add(cartel);
    materiales.push(mat);
    propios.push(mat);
  }
  const base = new THREE.Vector3(c0.x, c0.y + 0.55, c0.z);
  return {
    obj: grupo,
    fijarOpacidad: fundidoDe(materiales),
    actualizar(t) {
      fantasma.position.set(base.x + Math.sin(t * 0.8) * 0.15, base.y + Math.sin(t * 1.7) * 0.06, base.z);
    },
    dispose() { liberar(propios); },
  };
}

// ---------- Proveedor ----------
/** La furgoneta del proveedor junto al bordillo, ladeada por la rueda pinchada, con su triángulo de aviso y un intermitente. */
export function construirProveedor(kit, f) {
  const grupo = new THREE.Group();
  grupo.name = 'proveedor';
  const materiales = [];
  const propios = [];
  const pieza = (geo, opciones, escala, posicion, padre) => {
    const m = opaco(opciones);
    const malla = new THREE.Mesh(geo, m);
    malla.scale.set(...escala);
    malla.position.set(...posicion);
    malla.castShadow = true;
    padre.add(malla);
    materiales.push(m);
    propios.push(m);
    return malla;
  };
  const van = new THREE.Group();
  van.rotation.set(0.05, 0, -0.045); // ladeada hacia la acera y con el morro caído
  pieza(kit.geo.caja, { color: '#f2f2ee', roughness: 0.55 }, [1.7, 0.95, 0.95], [0, 0.75, 0], van); // la caja
  pieza(kit.geo.caja, { color: '#2f6fa8', roughness: 0.55 }, [1.7, 0.16, 0.96], [0, 0.55, 0], van); // la franja del proveedor
  pieza(kit.geo.caja, { color: '#e7e7e2', roughness: 0.55 }, [0.7, 0.72, 0.95], [1.2, 0.63, 0], van); // la cabina
  pieza(kit.geo.caja, { color: '#9bc4de', roughness: 0.2 }, [0.04, 0.34, 0.8], [1.56, 0.75, 0], van); // el parabrisas
  // Las cuatro ruedas (x, z): la pinchada es la de delante del lado del bordillo, que queda en z negativas hacia la acera.
  [[-0.5, 0.5], [1.15, 0.5], [-0.5, -0.5], [1.15, -0.5]].forEach(([x, z], i) => {
    const pinchada = i === 3;
    const m = pieza(kit.geo.cilindro, { color: '#1d1e21', roughness: 0.9 }, [pinchada ? 0.52 : 0.46, 0.2, pinchada ? 0.34 : 0.46], [x, pinchada ? 0.17 : 0.23, z], van);
    m.rotation.x = Math.PI / 2;
  });
  van.position.set(f.x0 + f.ancho * 0.3, 0.02, f.acera ?? ACERA + 0.5);
  grupo.add(van);
  // El triángulo de aviso, delante de la furgoneta.
  const tri = pieza(kit.geo.prisma, { color: '#d8323a', roughness: 0.5 }, [0.34, 0.03, 0.3], [van.position.x + 1.9, 0.03, van.position.z + 0.15], grupo);
  tri.rotation.set(0, Math.PI / 2, 0);
  // El intermitente.
  const matLuz = sprite(kit.texturas.halo(), '#ffa21a', 0);
  const luz = new THREE.Sprite(matLuz);
  luz.scale.set(0.6, 0.6, 1);
  luz.position.set(van.position.x, 1.5, van.position.z);
  grupo.add(luz);
  materiales.push(matLuz);
  propios.push(matLuz);
  let o = 1;
  const fundido = fundidoDe(materiales);
  return {
    obj: grupo,
    fijarOpacidad(valor) { o = valor; fundido(valor); },
    actualizar(t) { matLuz.opacity = ((t % 1.1) < 0.5 ? 0.85 : 0.1) * o; },
    dispose() { liberar(propios); },
  };
}

// ---------- Apagón ----------
/** Cuánta luz queda durante un apagón (de 0 a 1): casi nada, con algún parpadeo. */
export function luzDeApagon(t) {
  const chispa = Math.max(0, Math.sin(t * 9.1) * Math.sin(t * 2.3 + 1));
  return 0.05 + 0.13 * chispa * chispa;
}

/**
 * La caja de fusibles abierta con chispas y un velo oscuro sobre el escaparate. Lo importante es `luz(t)`: la capa se la da
 * a quien dibuja la calle (o el interior) para apagar las luces de ESE local, y solo de ese.
 */
export function construirApagon(kit, f, semilla, ctx = {}) {
  const grupo = new THREE.Group();
  grupo.name = 'apagon';
  const materiales = [];
  const propios = [];
  let chispas = [];
  if (!ctx.interior) {
    const velo = opaco({ color: '#04060c', opacity: 0.42, depthWrite: false, roughness: 1 });
    const cristal = new THREE.Mesh(kit.geo.plano, velo);
    cristal.scale.set(f.xVentana1 - f.xVentana0, f.yVentana1 - f.yVentana0, 1);
    cristal.position.set((f.xVentana0 + f.xVentana1) / 2, (f.yVentana0 + f.yVentana1) / 2, 0.056);
    cristal.renderOrder = 2;
    grupo.add(cristal);
    materiales.push(velo);
    propios.push(velo);

    const caja = opaco({ color: '#7d8590', roughness: 0.5, metalness: 0.3 });
    const cuerpo = new THREE.Mesh(kit.geo.caja, caja);
    cuerpo.scale.set(0.2, 0.26, 0.07);
    const puerta = new THREE.Mesh(kit.geo.plano, caja);
    puerta.scale.set(0.16, 0.24, 1);
    puerta.rotation.y = -1.1; // abierta
    const cx = f.x0 + 0.22;
    cuerpo.position.set(cx, 0.62, 0.045);
    puerta.position.set(cx - 0.14, 0.62, 0.12);
    grupo.add(cuerpo, puerta);
    materiales.push(caja);
    propios.push(caja);
    for (let i = 0; i < 2; i++) {
      const m = sprite(kit.texturas.halo(), i === 0 ? '#ffe46b' : '#9ad8ff', 0);
      const s = new THREE.Sprite(m);
      s.scale.set(0.3, 0.3, 1);
      s.position.set(cx + (i - 0.5) * 0.08, 0.7 + i * 0.05, 0.11);
      s.userData.fase = i * 0.7;
      grupo.add(s);
      materiales.push(m);
      propios.push(m);
      chispas.push(s);
    }
  }
  let o = 1;
  const fundido = fundidoDe(materiales);
  return {
    obj: grupo,
    fijarOpacidad(valor) {
      o = valor;
      fundido(valor);
      for (const s of chispas) s.material.opacity = 0; // las chispas las lleva actualizar()
    },
    actualizar(t) {
      for (const s of chispas) {
        const destello = Math.max(0, Math.sin(t * 13 + s.userData.fase * 9) * Math.sin(t * 3.1 + s.userData.fase)) > 0.55;
        s.material.opacity = destello ? 0.95 * o : 0;
      }
    },
    luz: luzDeApagon,
    dispose() { liberar(propios); chispas = []; },
  };
}

// ---------- Ruido ----------
/** Un altavoz enorme en la acera, delante de la puerta, que vibra y suelta notas musicales. */
export function construirRuido(kit, f, semilla, ctx = {}) {
  const r = generador(semilla, 0x7a1d);
  const zb = ctx.zBase ?? 0;
  const grupo = new THREE.Group();
  grupo.name = 'ruido';
  const materiales = [];
  const propios = [];
  const altavoz = new THREE.Group();
  const negro = opaco({ color: '#16181d', roughness: 0.6 });
  const cono = opaco({ color: '#3a3d46', roughness: 0.5 });
  const anillo = opaco({ color: '#b9bdc4', roughness: 0.4, metalness: 0.4 });
  const cuerpo = new THREE.Mesh(kit.geo.caja, negro);
  cuerpo.scale.set(0.5, 0.78, 0.42);
  cuerpo.position.y = 0.39;
  cuerpo.castShadow = true;
  const grande = new THREE.Mesh(kit.geo.cilindro, cono);
  grande.scale.set(0.34, 0.05, 0.34);
  grande.rotation.x = Math.PI / 2;
  grande.position.set(0, 0.28, 0.22);
  const chico = new THREE.Mesh(kit.geo.cilindro, anillo);
  chico.scale.set(0.16, 0.05, 0.16);
  chico.rotation.x = Math.PI / 2;
  chico.position.set(0, 0.6, 0.22);
  altavoz.add(cuerpo, grande, chico);
  const x = limitar(f.xPuerta + 1.15, f.x0 + 0.5, f.x0 + f.ancho - 0.5);
  altavoz.position.set(x, 0, zb + 1.0);
  grupo.add(altavoz);
  materiales.push(negro, cono, anillo);
  propios.push(negro, cono, anillo);

  const notas = [];
  const n = kit.calidad === 'baja' ? 2 : 4;
  const colores = ['#ffd24a', '#ff7aa8', '#7ad0ff', '#9be37a'];
  for (let i = 0; i < n; i++) {
    const m = sprite(kit.texturas.simbolo(i % 2 ? '♫' : '♪', 64), colores[i % colores.length], 0);
    const s = new THREE.Sprite(m);
    s.userData = { fase: i / n, dx: (r() - 0.5) * 0.8, vuelta: r() * 2 };
    grupo.add(s);
    materiales.push(m);
    propios.push(m);
    notas.push(s);
  }
  let o = 1;
  const fundido = fundidoDe(materiales);
  return {
    obj: grupo,
    fijarOpacidad(valor) { o = valor; fundido(valor); for (const s of notas) s.material.opacity = 0; },
    actualizar(t) {
      const golpe = Math.max(0, Math.sin(t * 15)) ** 2;
      altavoz.scale.set(1 + golpe * 0.04, 1 + golpe * 0.025, 1 + golpe * 0.04);
      grande.scale.setScalar(0.34 + golpe * 0.025);
      grande.scale.y = 0.05;
      for (const s of notas) {
        const c = (t * 0.45 + s.userData.fase) % 1;
        const tam = 0.26 + c * 0.14;
        s.position.set(altavoz.position.x + s.userData.dx * c + Math.sin(c * 8 + s.userData.vuelta) * 0.12, 0.9 + c * 1.1, altavoz.position.z + 0.2);
        s.scale.set(tam, tam, 1);
        s.material.opacity = Math.sin(c * Math.PI) * 0.95 * o;
      }
    },
    dispose() { liberar(propios); },
  };
}

// ---------- Inspección ----------
/** Dos conos, una cinta de «no pasar» delante de la puerta y un cartel de «Inspección en curso, aforo limitado». */
export function construirInspeccion(kit, f, semilla, ctx = {}) {
  const zb = ctx.zBase ?? 0;
  const escala = kit.calidad === 'baja' ? 0.5 : 1;
  const grupo = new THREE.Group();
  grupo.name = 'inspeccion';
  const materiales = [];
  const propios = [];
  const x0 = limitar(f.xPuerta - 0.95, f.x0 + 0.4, f.x0 + f.ancho - 1.6);
  const x1 = limitar(f.xPuerta + 1.1, x0 + 1.2, f.x0 + f.ancho - 0.4);
  const z = zb + 0.9;

  const matCono = opaco({ color: '#ee6a1c', roughness: 0.55 });
  const matBase = opaco({ color: '#26282c', roughness: 0.7 });
  const conos = new THREE.InstancedMesh(kit.geo.cono, matCono, 2);
  const bases = new THREE.InstancedMesh(kit.geo.caja, matBase, 2);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  [x0, x1].forEach((x, i) => {
    conos.setMatrixAt(i, m4.compose(new THREE.Vector3(x, 0.3, z), q, new THREE.Vector3(0.26, 0.56, 0.26)));
    bases.setMatrixAt(i, m4.compose(new THREE.Vector3(x, 0.02, z), q, new THREE.Vector3(0.34, 0.04, 0.34)));
  });
  conos.instanceMatrix.needsUpdate = true;
  bases.instanceMatrix.needsUpdate = true;
  conos.castShadow = true;
  grupo.add(conos, bases);

  const matCinta = opaco({ map: kit.texturas.cinta(), side: THREE.DoubleSide, roughness: 0.8 });
  const cinta = new THREE.Mesh(kit.geo.plano, matCinta);
  cinta.scale.set(x1 - x0, 0.06, 1);
  cinta.position.set((x0 + x1) / 2, 0.48, z);
  grupo.add(cinta);

  const mapaCartel = kit.texturas.cartel('INSPECCIÓN EN CURSO\nAforo limitado', { fondo: '#fff8e0', tinta: '#1d3a63', borde: '#1d3a63', ancho: 256, alto: 144, escala });
  const matCartel = opaco({ map: mapaCartel, side: THREE.DoubleSide, roughness: 0.6 });
  const cartel = new THREE.Mesh(kit.geo.plano, matCartel);
  cartel.scale.set(0.66, 0.37, 1);
  cartel.position.set((x0 + x1) / 2, 0.82, z + 0.03);
  const matPoste = opaco({ color: '#6b4a2a', roughness: 0.8 });
  const poste = new THREE.Mesh(kit.geo.caja, matPoste);
  poste.scale.set(0.04, 0.5, 0.04);
  poste.position.set((x0 + x1) / 2, 0.27, z);
  grupo.add(cartel, poste);
  materiales.push(matCono, matBase, matCinta, matCartel, matPoste);
  propios.push(matCono, matBase, matCinta, matCartel, matPoste, conos, bases);
  return {
    obj: grupo,
    fijarOpacidad: fundidoDe(materiales),
    actualizar(t) { cartel.rotation.z = Math.sin(t * 1.6) * 0.025; }, // se mece un poco con el aire
    dispose() { liberar(propios); },
  };
}

// ---------- Reseña falsa ----------
/** Un globo con «★☆☆☆☆» flotando sobre el tejado del local, atado a la azotea. Solo se ve desde la calle. */
export function construirResenaFalsa(kit, f, semilla, ctx = {}) {
  const escala = kit.calidad === 'baja' ? 0.5 : 1;
  const grupo = new THREE.Group();
  grupo.name = 'resena_falsa';
  const techo = Number.isFinite(ctx.techo) ? ctx.techo : 4;
  const x = f.x0 + f.ancho * 0.72;
  const matGlobo = sprite(kit.texturas.cartel('★☆☆☆☆', { fondo: '#d8323a', tinta: '#ffffff', borde: '#8a1c22', ancho: 256, alto: 128, escala, redondeo: 56 }), '#ffffff', 1);
  const globo = new THREE.Sprite(matGlobo);
  globo.scale.set(1.5, 0.75, 1);
  const matCuerda = opaco({ color: '#6b6b6b', roughness: 0.9 });
  const cuerda = new THREE.Mesh(kit.geo.caja, matCuerda);
  cuerda.scale.set(0.012, 0.6, 0.012);
  grupo.add(globo, cuerda);
  const materiales = [matGlobo, matCuerda];
  const fundido = fundidoDe(materiales);
  let o = 1;
  const colocar = (t) => {
    const sube = (1 - o) * 1.8; // al desmentirla, el globo se va hacia arriba
    const bob = Math.sin(t * 1.3) * 0.06;
    globo.position.set(x + Math.sin(t * 0.7) * 0.08, techo + 1.15 + bob + sube, 0.25);
    cuerda.position.set(x + Math.sin(t * 0.7) * 0.04, techo + 0.62 + bob / 2 + sube / 2, 0.25);
    cuerda.scale.y = 0.6 + sube;
  };
  colocar(0);
  return {
    obj: grupo,
    fijarOpacidad(valor) { o = valor; fundido(valor); },
    actualizar: colocar,
    dispose() { liberar(materiales); },
  };
}

/** Los constructores de cada sabotaje que se ve desde la calle (el id del catálogo es la clave). */
export const CONSTRUCTORES_CATALOGO = Object.freeze({
  moscas: construirMoscas,
  palomas: construirPalomas,
  reserva_fantasma: construirReservaFantasma,
  proveedor: construirProveedor,
  apagon: construirApagon,
  ruido: construirRuido,
  inspeccion: construirInspeccion,
  resena_falsa: construirResenaFalsa,
});

/** Los que además se ven desde dentro del local (sin la furgoneta, que está lejos, ni el globo del tejado). */
export const IDS_CON_INTERIOR = Object.freeze(['moscas', 'palomas', 'reserva_fantasma', 'apagon', 'ruido', 'inspeccion']);
